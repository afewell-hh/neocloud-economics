// Run with node docs/research/recognition.mjs. Generic hypothetical USD only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const snapshot=new URL('../../economy/releases/2026-12-21.1.json',import.meta.url);
const p=engine.params(JSON.parse(readFileSync(snapshot)),{});
const fleet=engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,fleet.q.delay,fleet.rows.length],
  [32,8,85,12,0,0,2,36]);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`);
const discount=m=>1.12**(-m/12);
const proof=12000,monthly=3000;
const weight=fleet.rows.filter(r=>r.m>=6 && r.m<=17).reduce((s,r)=>s+discount(r.m),0);

// Build the acceptance distribution for each disjoint group, then cap their sum.
function distribution(n,probability) {
  let masses=[1];
  for (let i=0;i<n;i++) {
    const next=Array(i+2).fill(0);
    masses.forEach((mass,k)=>{
      next[k]+=mass*(1-probability);
      next[k+1]+=mass*probability;
    });
    masses=next;
  }
  close(masses.reduce((a,b)=>a+b),1);
  return masses;
}

function served({shortlist=0.5,accept=0.4,unlocked=0},slots) {
  const open=distribution(20,shortlist*accept);
  const newlyEligible=distribution(unlocked,0.25);
  let result=0;
  open.forEach((a,i)=>newlyEligible.forEach((b,j)=>{
    result+=a*b*Math.min(i+j,slots);
  }));
  return result;
}

function ledger(inputs,slots,spend) {
  const deals=served(inputs,slots);
  let adjustment=0,pv=0,low=fleet.q.cash;
  for (const {m,cash} of fleet.rows) {
    const flow=m===3 ? -spend : m>=6 && m<=17 ? monthly*deals : 0;
    adjustment+=flow;
    pv+=flow*discount(m);
    low=Math.min(low,cash+adjustment);
  }
  close(adjustment,12*monthly*deals-spend);
  close(pv,weight*monthly*deals-discount(3)*spend);
  close(low,2294098.73);
  return {deals,low,cash:fleet.cash+adjustment,profit:fleet.profit+adjustment,npv:fleet.npv+pv};
}

function study(slots) {
  const baseline=ledger({},slots,0);
  const required=proof*discount(3)/(weight*monthly);
  function evaluate(inputs={}) {
    const plan=ledger(inputs,slots,proof);
    const gain=plan.deals-baseline.deals;
    const addedNPV=plan.npv-baseline.npv;
    const addedCash=plan.cash-baseline.cash;
    close(addedNPV,(gain-required)*weight*monthly);
    close(addedCash,plan.profit-baseline.profit);
    const elapsed=gain>0?Math.ceil(proof/(gain*monthly)):Infinity;
    return {...plan,addedNPV,addedCash,payback:elapsed<=12?5+elapsed:null};
  }
  // Search rates in hundredths of a percentage point, opportunities in whole units.
  function first(key,low,high,scale) {
    const viable=x=>served({[key]:x/scale},slots)-baseline.deals>=required;
    if (!viable(high)) return null;
    while (low<high) {
      const mid=Math.floor((low+high)/2);
      if (viable(mid)) high=mid;
      else low=mid+1;
    }
    assert.ok(viable(low) && !viable(low-1));
    return low;
  }
  const thresholds=[first('shortlist',5000,10000,10000),first('accept',4000,10000,10000),
    first('unlocked',0,20,1)];
  const cases={unchanged:evaluate(),adverse:evaluate({shortlist:0.45}),
    shortlist:evaluate({shortlist:0.6}),conversion:evaluate({accept:0.48}),
    both:evaluate({shortlist:0.6,accept:0.48}),gate:evaluate({unlocked:4})};
  close(cases.unchanged.addedNPV,-proof*discount(3));
  close(cases.shortlist.addedNPV,cases.conversion.addedNPV);
  assert.ok(cases.adverse.addedNPV<cases.unchanged.addedNPV);
  console.log({slots,weight,required,baseline,thresholds});
  console.table(cases);
  return {cases,thresholds};
}

const main=study(6);
const tight=study(1);
close(tight.cases.gate.deals,1-0.8**20*0.75**4);
assert.deepEqual(tight.thresholds,[null,null,null]);
assert.ok(Object.values(tight.cases).every(r=>r.addedNPV<0));
close(served({unlocked:4},24),5);
close(served({unlocked:4},0),0);
assert.deepEqual(main.thresholds,[5563,4450,2]);
close(main.cases.unchanged.deals,3.86790586441026);
close(main.cases.gate.addedNPV,12124.75493575);
close(main.cases.both.addedNPV,27365.96109766);
