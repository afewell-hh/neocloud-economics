// Run with node docs/research/spare-capacity.mjs. All contract terms are hypothetical.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const snapshot = new URL('../../economy/releases/2026-12-21.1.json',import.meta.url);
const p = engine.params(JSON.parse(readFileSync(snapshot)),{});
const base = engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,base.q.delay,base.rows.length],
  [32,8,85,12,0,0,2,36]);
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`);
const operating = base.rows.filter(r=>r.m>base.q.delay);
const discount = m => (1+p.hurdle/100)**(-m/12);
const reserve = r => r.sales/p.nodes -
  p.power*(1-p.idle/100)*r.occupancy*p.pue*engine.hours*p.energy;
const weight = operating.reduce((sum,r)=>sum+discount(r.m),0);
const reservePV = operating.reduce((sum,r)=>sum+reserve(r)*discount(r.m),0);
const equivalent = reservePV/weight;
for (const r of operating) {
  const price=6.30*0.9**Math.floor((r.m-3)/12);
  close(reserve(r),8*730*0.85*price-15*0.65*0.85*730*1.25*0.1007);
}
close(reservePV,791534.3834644752);
console.log({weight,reservePV,equivalent});

// Two failures per tenant. Alternate first access in the two simultaneous pairs.
// A group ends and all stock is replenished before the next group.
const schedules = [
  [[0],[1],[0],[1]],
  [[0,1],[0],[1]],
  [[0,1],[1,0]]
];
function dispatch(pairs,local,external) {
  let calls=0, misses=0;
  const hours=[0,0];
  for (const group of schedules[pairs]) {
    for (const [i,tenant] of group.entries()) {
      if (i<local) hours[tenant]+=4;
      else if (i<local+external) { calls++; hours[tenant]+=4; }
      else { misses++; hours[tenant]+=24; }
    }
  }
  const credits=hours.reduce((sum,h)=>sum+Math.min(6000,500*h),0);
  return {calls,misses,hours,credits};
}

function compare(pairs,external,fee=16000) {
  const plans=[external ? 'On demand' : 'Repair only','Shared','Dedicated'].map((name,local)=>{
    const {calls,misses,hours,credits}=dispatch(pairs,local,external);
    const monthly=calls*fee+credits;
    let cost=0,pv=0,low=base.q.cash;
    for (const r of base.rows) {
      const outlay=r.m<=base.q.delay ? 0 : local*reserve(r)+monthly;
      cost+=outlay;
      pv+=outlay*discount(r.m);
      low=Math.min(low,r.cash-cost);
    }
    close(pv,local*reservePV+monthly*weight);
    close(cost,local*940449.92746875+34*monthly);
    close(low,2294098.73);
    assert.equal(misses===0,local+external>=(pairs ? 2 : 1));
    if (!misses) {
      assert.equal(calls,[4,pairs,0][local]);
      assert.equal(credits,8000);
    }
    return {name,calls,misses,hours:hours.join('/'),credits,low,
      cash:base.cash-cost,profit:base.profit-cost,npv:base.npv-pv};
  });
  const best=Math.max(...plans.filter(r=>!r.misses).map(r=>r.npv));
  const winners=plans.filter(r=>!r.misses && best-r.npv<1e-5).map(r=>r.name);
  return {plans,winners};
}

for (const pairs of [0,1,2]) {
  for (const external of [0,1,2]) {
    const {plans,winners}=compare(pairs,external);
    console.log({pairs,external,winners});
    console.table(plans);
    const needTwo=pairs===2 || (external===0 && pairs>0);
    assert.deepEqual(winners,[needTwo ? 'Dedicated' : 'Shared']);
    if (external===2) {
      const [onDemand,shared,dedicated]=plans;
      for (const plan of [shared,dedicated]) {
        const addedNPV=plan.npv-onDemand.npv;
        const addedCash=plan.cash-onDemand.cash;
        close(addedCash,plan.profit-onDemand.profit);
        console.log(plan.name,'vs on demand',{addedCash,addedNPV});
      }
    }
  }
  // With guaranteed coverage the credit bill cancels. Test both sides and ties.
  const first=equivalent/(4-pairs);
  const second=pairs ? equivalent/pairs : Infinity;
  console.log('External fee thresholds',pairs,first,second);
  const win=fee=>compare(pairs,2,fee).winners;
  assert.deepEqual(win(8000),[pairs===0 ? 'Shared' : 'On demand']);
  assert.deepEqual(win(first-0.01),['On demand']);
  assert.deepEqual(win(first),pairs===2 ? ['On demand','Shared','Dedicated'] : ['On demand','Shared']);
  assert.deepEqual(win(first+0.01),[pairs===2?'Dedicated':'Shared']);
  if (pairs===1) {
    assert.deepEqual(win(second-0.01),['Shared']);
    assert.deepEqual(win(second),['Shared','Dedicated']);
    assert.deepEqual(win(second+0.01),['Dedicated']);
  }
}
assert.deepEqual(dispatch(0,0,0),{calls:0,misses:4,hours:[48,48],credits:12000});
assert.deepEqual(dispatch(1,1,0),{calls:0,misses:1,hours:[8,28],credits:10000});
assert.deepEqual(dispatch(2,0,1),{calls:2,misses:2,hours:[28,28],credits:12000});
