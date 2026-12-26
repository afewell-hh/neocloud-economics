// Run from the repository root with node docs/research/server-setup.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const book = JSON.parse(readFileSync(new URL('../../economy/releases/2026-12-21.1.json', import.meta.url)));
const p = engine.params(book);
const base = engine.project(p, 'sx');
const decision = 2;
const wage = 75;
const jobs = 12;
const fee = 250;
const paths = [
  {name:'Self',    startup:0,     first:Infinity, fixed:0,    hours:0},
  {name:'Manual',  startup:1200,  first:3,        fixed:0,    hours:2},
  {name:'License', startup:4500,  first:4,        fixed:1000, hours:0.5},
  {name:'Build',   startup:30000, first:5,        fixed:500,  hours:0.25}
];
const [self, manual, license, build] = paths;
const discount = m => (1 + p.hurdle / 100) ** (-m / 12);
const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-6, `${a} differs from ${b}`);
assert.deepEqual([p.nodes, p.debt, p.hurdle, base.q.delay, base.rows.length], [32,0,12,2,36]);

function evaluate(path, volume=jobs, price=fee, deliveryWage=wage) {
  const monthly = path === self ? 0 : volume * (price - deliveryWage * path.hours) - path.fixed;
  let delta = 0, minimum = 0, npv = 0, projectLow = base.q.cash, payback = null;
  for (const {m,cash} of base.rows) {
    const flow = (m >= path.first ? monthly : 0) - (m === decision ? path.startup : 0);
    delta += flow;
    npv += flow * discount(m);
    minimum = Math.min(minimum,delta);
    projectLow = Math.min(projectLow,cash + delta);
    if (m >= path.first && delta >= 0 && payback === null) payback = m;
  }
  return {monthly,delta,minimum,npv,projectLow,payback};
}

// Solve the monthly annuity separately and test both sides against the ledger.
function feeFloor(path) {
  const count = base.rows.length - path.first + 1;
  const annuity = discount(path.first) * (1 - discount(count)) / (1 - discount(1));
  const required = path.startup * discount(decision) / annuity;
  const cents = Math.ceil(100 * (wage * path.hours + (path.fixed + required) / jobs));
  assert.ok(evaluate(path,jobs,cents/100).npv >= 0);
  assert.ok(evaluate(path,jobs,(cents-1)/100).npv < 0);
  return cents/100;
}

const volumes = Array.from({length:p.nodes+1}, (_,n) => n);
function firstToMatch(path, alternative) {
  return volumes.find(n => evaluate(path,n).npv >= evaluate(alternative,n).npv) ?? null;
}
const winners = volumes.map(n => paths.reduce((best,path) =>
  evaluate(path,n).npv > evaluate(best,n).npv ? path : best));
const thresholds = paths.slice(1).map(path => ({
  path:path.name, fee:feeFloor(path), versusSelf:firstToMatch(path,self),
  versusManual:path === manual ? null : firstToMatch(path,manual)
}));
console.table(thresholds);
console.table(paths.map(path => ({path:path.name, volumes:volumes.filter(n=>winners[n]===path).join(',')})));
for (const price of [fee,0]) {
  console.log('USD per job',price);
  console.table(paths.map(path => {
    const {monthly,delta,minimum,npv,projectLow,payback} = evaluate(path,jobs,price);
    close(base.cash + delta, p.budget + base.profit + delta);
    close(projectLow,base.rows[decision-1].cash - path.startup);
    if (!price && path !== self) assert.ok(npv < 0 && payback === null);
    return {path:path.name, monthly, delta, minimum, payback, npv:Math.round(npv),
      projectNPV:Math.round(base.npv+npv), projectLow:Math.round(projectLow),
      endingCash:Math.round(base.cash+delta), profit:Math.round(base.profit+delta)};
  }));
}

// Guard the worked example and test an extra recurring cost on the licensed offer.
assert.deepEqual(thresholds.map(t=>[t.fee,t.versusSelf,t.versusManual]),
  [[153.46,1,null],[134.25,6,11],[153.11,7,13]]);
assert.deepEqual(winners, [self,...Array(10).fill(manual),...Array(22).fill(license)]);
const expected = [
  [0,0,0,null,0,2294099],
  [1200,39600,32906,3,-52303,2292899],
  [1550,46650,38102,6,-44190,2289599],
  [2275,42800,30776,18,-48628,2264099]
];
paths.forEach((path,i) => {
  const r = evaluate(path);
  assert.deepEqual([r.monthly,r.delta,Math.round(r.npv),r.payback,
    Math.round(evaluate(path,jobs,0).npv),Math.round(r.projectLow)],expected[i]);
  close(r.minimum,-path.startup);
});
const higherCost = evaluate({...license,fixed:license.fixed+200});
assert.ok(higherCost.npv < evaluate(manual).npv);
assert.ok(evaluate(manual).npv > evaluate(build).npv);
console.log('License NPV with another $200/month of support', Math.round(higherCost.npv));

// Hold prepaid work constant. Check adjacent cents on each side of the switch.
for (const extra of [189.42,189.43]) {
  const difference = evaluate({...license,fixed:license.fixed+extra}).npv - evaluate(manual).npv;
  assert.equal(Math.sign(difference),extra === 189.42 ? 1 : -1);
}
for (const rate of [64.95,64.96]) {
  const atRate = path => evaluate(path,jobs,fee,rate).npv;
  const winner = rate === 64.95 ? manual : license;
  for (const other of paths.filter(path=>path!==winner)) assert.ok(atRate(winner) > atRate(other));
}
