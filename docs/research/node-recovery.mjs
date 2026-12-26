// Run with node docs/research/node-recovery.mjs. All incident terms are hypothetical.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const snapshot = new URL('../../economy/releases/2026-12-21.1.json',import.meta.url);
const p = engine.params(JSON.parse(readFileSync(snapshot)),{});
const base = engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,base.q.delay,base.rows.length],
  [32,8,85,12,0,0,2,36]);
const plans = [
  {name:'Manual',setup:0,first:3,monthly:0,hours:4},
  {name:'Integrate',setup:12000,first:6,monthly:1800,hours:1},
  {name:'Build',setup:50000,first:10,monthly:900,hours:0.5}
];
const discount = m => 1.12**(-m/12);
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`);
// Reserve one installed node. Keep idle power, capex and all shared expenses.
const reserve = base.rows.map(r=>r.sales/p.nodes -
  p.power*(1-p.idle/100)*r.occupancy*p.pue*engine.hours*p.energy);
const credit = (n,hours,cap) => Math.min(cap,n*hours*500);

function evaluate(plan,n,cap) {
  const {name,setup,first,monthly,hours} = plan;
  const manual = credit(n,4,cap);
  const bill = credit(n,hours,cap);
  const margin = manual-bill-monthly;
  let delta=0, npv=0, gap=0, payback=null, low=base.q.cash;
  let cumulative=0, projectNPV=base.npv;
  for (const [i,r] of base.rows.entries()) {
    const change = (r.m>=first ? margin : 0) - (r.m===3 ? setup : 0);
    const adjustment = change-reserve[i]-(r.m>=3 ? manual : 0);
    delta += change;
    npv += change*discount(r.m);
    gap = Math.min(gap,delta);
    if (setup && r.m>=first && delta>=0) payback ??= r.m;
    cumulative += adjustment;
    projectNPV += adjustment*discount(r.m);
    low = Math.min(low,r.cash+cumulative);
  }
  return {name,bill,margin,hoursSaved:n*(4-hours)*(37-first),delta,npv,gap,payback,
    low,cash:base.cash+cumulative,profit:base.profit+cumulative,projectNPV};
}

// Reconstruct lost contribution from the stated units and operating anniversaries.
for (let m=1;m<=36;m++) {
  const rate=6.30*0.9**Math.floor((m-3)/12);
  close(reserve[m-1],m<3 ? 0 : 8*730*0.85*rate-15*0.65*0.85*1.25*730*0.1007);
}
console.log('Reserve cost per month at each price', [2,14,26].map(i=>reserve[i]));
console.log('Total reserve cost',reserve.reduce((a,b)=>a+b,0));
console.log('Reserve PV',reserve.reduce((sum,c,i)=>sum+c*discount(i+1),0));

for (const cap of [6000,Infinity,0]) {
  const winners=[];
  for (let n=0;n<=16;n++) {
    const cases=plans.map(plan=>evaluate(plan,n,cap));
    const [manual,buy,build]=cases;
    const winner=cases.reduce((a,b)=>b.npv>a.npv ? b : a);
    winners.push(winner.name);
    const expected = cap===0 || n<2 ? 'Manual' : cap===Infinity || n<=4 ? 'Integrate' :
      n<=11 ? 'Build' : 'Manual';
    assert.equal(winner.name,expected);
    if (n===3 && cap===6000) {
      assert.deepEqual(cases.map(r=>Math.round(r.projectNPV)),[-9034634,-8977411,-8988463]);
      assert.deepEqual(cases.map(r=>r.hoursSaved),[0,279,283.5]);
    }
    console.log(cap,n,Math.round(buy.npv),Math.round(build.npv),winner.name);
    if (n===3) console.table(cases);
    for (const [i,r] of cases.entries()) {
      const {first,setup}=plans[i];
      const v=1.12**(-1/12);
      close(r.npv,r.margin*v**first*(1-v**(37-first))/(1-v)-setup*v**3);
      close(r.delta,(37-first)*r.margin-setup);
      close(r.cash-manual.cash,r.delta);
      close(r.profit-manual.profit,r.delta);
      close(r.projectNPV-manual.projectNPV,r.npv);
      close(r.low,2294098.73);
      const elapsed=Math.ceil(setup/r.margin);
      assert.equal(r.payback,setup && r.margin>0 && elapsed<=37-first ? first+elapsed-1 : null);
    }
  }
  console.log(cap,winners.join(' '));
}

// Same 102 events over 34 operating months. Credits reset every month.
for (const plan of plans.slice(1)) {
  for (const sixOnOdd of [true,false]) {
    let total=0, npv=-plan.setup*discount(3);
    for (let m=3;m<=36;m++) {
      const n=(m%2===1)===sixOnOdd ? 6 : 0;
      total += n;
      if (m>=plan.first) {
        const saved=credit(n,4,6000)-credit(n,plan.hours,6000);
        npv += (saved-plan.monthly)*discount(m);
      }
    }
    assert.equal(total,102);
    console.log(plan.name,sixOnOdd?'6 then 0':'0 then 6',npv);
    assert.ok(npv<0);
  }
}
