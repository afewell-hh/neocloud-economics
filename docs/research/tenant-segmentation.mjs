// Run with node docs/research/tenant-segmentation.mjs. All service terms are hypothetical.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const snapshot = new URL('../../economy/releases/2026-12-21.1.json', import.meta.url);
const p = engine.params(JSON.parse(readFileSync(snapshot)));
const base = engine.project(p,'sx');
const decision = 2;
const handoffs = 8;
const gpuHours = 4 * p.perNode * 3;
const energyCost = p.power * (1 - p.idle/100) * p.pue * p.energy / p.perNode;
const paths = [
  {name:'Templates', first:Infinity, startup:0, fixed:0, hours:3},
  {name:'License', first:4, startup:12000, fixed:1600, hours:0.5},
  {name:'Build', first:6, startup:40000, fixed:600, hours:0.25}
];
const [templates,license,build] = paths;
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-6, `${a} differs from ${b}`);
assert.deepEqual([p.nodes,base.q.gpus,p.hurdle,p.debt,base.q.delay,base.rows.length],
  [32,256,12,0,2,36]);

// Add handoff costs to every project, including templates. Delta always compares
// against templates at the same turnover and avoidable hourly cost.
function evaluate(path,n,share,wage=80) {
  assert.ok(Number.isInteger(n) && n>=0 && n<=32 && share>=0 && share<=1);
  let change=0, npv=0, delta=0, deltaNPV=0, low=base.q.cash, deltaLow=0;
  let payback=null;
  const months=[];
  for (const {m,rate,cash,volume} of base.rows) {
    const count = m>decision ? n : 0;
    const live = m>=path.first;
    const active = live ? path : templates;
    const sold = live ? count*gpuHours*share : 0;
    assert.ok(sold + volume <= base.q.gpus*engine.hours);
    const templateCost = count*templates.hours*wage;
    const margin = sold*(rate-energyCost) - count*active.hours*wage - active.fixed;
    const flow = margin - (m===decision ? path.startup : 0);
    const discount = (1+p.hurdle/100)**(-m/12);
    change += flow;
    npv += flow*discount;
    delta += flow+templateCost;
    deltaNPV += (flow+templateCost)*discount;
    low = Math.min(low,cash+change);
    deltaLow = Math.min(deltaLow,delta);
    if (live && delta>=0 && payback===null) payback=m;
    months.push({sold,addedMargin:margin+templateCost,delta});
  }
  return {months,delta,deltaNPV,deltaLow,payback,low,ending:base.cash+change,
    profit:base.profit+change,projectNPV:base.npv+npv};
}

function winner(n,share,wage=80) {
  return paths.reduce((best,path) =>
    evaluate(path,n,share,wage).deltaNPV > evaluate(best,n,share,wage).deltaNPV ? path : best);
}

// The cap never binds on this grid. Discounted contribution is linear in sold hours.
function minimumShare(path,wage) {
  const at = share => evaluate(path,handoffs,share,wage).deltaNPV;
  const zero = at(0), full = at(1);
  if (zero>=0) return 0;
  if (full<0) return null;
  const share = -zero/(full-zero);
  close(at(share),0);
  const hundredths = Math.ceil(share*10000);
  assert.ok(at(hundredths/10000)>=0 && at((hundredths-1)/10000)<0);
  return hundredths/100;
}

const counts = Array.from({length:33},(_,i)=>i);
for (const share of [0,0.5,1]) {
  console.log('Share of saved time sold',share);
  const leaders = counts.map(n=>winner(n,share));
  console.table(paths.map(path=>({
    path:path.name,
    wins:counts.filter(n=>leaders[n]===path).join(','),
    matchesTemplates:path===templates ? null : counts.find(n=>evaluate(path,n,share).deltaNPV>=0) ?? null
  })));
  const reference = evaluate(templates,handoffs,share);
  close(reference.ending,base.cash-34*handoffs*240);
  close(reference.projectNPV,base.npv-handoffs*240*
    Array.from({length:34},(_,i)=>1.12**(-(i+3)/12)).reduce((a,b)=>a+b));
  console.table(paths.map(path=>{
    const r = evaluate(path,handoffs,share);
    close(r.projectNPV-reference.projectNPV,r.deltaNPV);
    close(r.ending-reference.ending,r.delta);
    close(r.profit-reference.profit,r.delta);
    close(r.ending,p.budget+r.profit);
    const {months,payback,...values} = r;
    const rounded = Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Math.round(v)]));
    return {path:path.name,marginM6:months[5].addedMargin,payback,...rounded};
  }));
}
for (const wage of [80,0]) {
  for (const path of [license,build]) {
    console.log(path.name,'avoidable $/h',wage,'required share (%)',minimumShare(path,wage));
  }
}
console.log('energy cost',energyCost);

// Full volume sweep and adjacent share checks for the published examples.
for (const n of counts) {
  assert.equal(winner(n,0),n<10 ? templates : build);
  assert.equal(winner(n,0.5),n<5 ? templates : license);
  assert.equal(winner(n,1),n<3 ? templates : license);
}
for (const [wage,expected] of [[80,[9.99,8.88]],[0,[47.23,50.14]]]) {
  assert.deepEqual([license,build].map(path=>minimumShare(path,wage)),expected);
  assert.equal(winner(8,0,wage),templates);
}
assert.equal(winner(8,0.4722,0),templates);
assert.equal(winner(8,0.4723,0),license);
for (const [bp,path] of [[887,templates],[888,build],[2343,build],[2344,license]]) {
  assert.equal(winner(8,bp/10000),path);
}
console.log('At eight handoffs, build first leads at 8.88%, license at 23.44% (0.01 point grid).');

// Independent contribution and discount checks using the paper assumptions.
for (const [path,start,investment,fixed,laborSaving] of [
  [license,4,12000,1600,200],[build,6,40000,600,220]
]) {
  for (const share of [0,0.5,1]) {
    const result = evaluate(path,8,share);
    let expected = -investment / 1.12**(2/12);
    for (let m=3;m<=36;m++) {
      const price = m<=14 ? 6.30 : m<=26 ? 5.67 : 5.103;
      const sold = m<start ? 0 : 768*share;
      const margin = m<start ? 0 : 8*laborSaving-fixed+sold*(price-0.15341015625);
      close(result.months[m-1].sold,sold);
      close(result.months[m-1].addedMargin,margin);
      expected += margin / 1.12**(m/12);
    }
    close(result.deltaNPV,expected);
    close(result.low,base.lowest-investment);
    close(result.deltaLow,-investment);
    assert.equal(result.payback,share===0 ? null : path===license ? (share===1 ? 6 : 9) : (share===1 ? 12 : 17));
  }
}
