// Run with node docs/research/managed-orchestration.mjs. Hypothetical USD.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const snapshot = new URL('../../economy/releases/2026-12-21.1.json',import.meta.url);
const p = engine.params(JSON.parse(readFileSync(snapshot)),{});
const base = engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,base.rows.length],
  [32,8,85,12,0,0,36]);
const plans = {
  integrate: {setup:40000, launch:6, fixed:9000},
  build: {setup:160000, launch:10, fixed:13000}
};
const discount = m => (1+p.hurdle/100)**(-m/12);
const counts = Array.from({length:17},(_,n)=>n);

function evaluate(plan,n,fee=4000,fleet=false,delay=0) {
  assert.ok(counts.includes(n));
  const {setup,fixed} = plans[plan];
  const launch = plans[plan].launch+delay;
  const licensed = (fleet ? p.nodes : n)*p.perNode;
  const license = plan==='build' ? 0 : Math.max(8000,140*licensed);
  const margin = fee*n-fixed-license;
  let delta=0, npv=0, gap=0, low=base.q.cash, payback=null, weight=0;
  for (const {m,cash} of base.rows) {
    const flow = m===3 ? -setup : m>=launch ? margin : 0;
    if (m>=launch) weight += discount(m);
    delta += flow;
    npv += flow*discount(m);
    gap = Math.min(gap,delta);
    low = Math.min(low,cash+delta);
    if (m>=launch && delta>=0) payback ??= m;
  }
  const floor = n ? (fixed+license+setup*discount(3)/weight)/n : null;
  return {plan,n,fee,fleet,license,margin,delta,npv,floor,payback,gap,low,
    cash:base.cash+delta,profit:base.profit+delta,projectNPV:base.npv+npv};
}

const close = (a,b) => assert.ok(Math.abs(a-b)<1e-5);
for (const fleet of [false,true]) {
  for (const n of counts) {
    const cases = Object.keys(plans).map(plan=>evaluate(plan,n,4000,fleet));
    const [buy,build] = cases;
    const best = Math.max(0,buy.npv,build.npv);
    assert.equal(buy.npv>0,n>=(fleet ? 12 : 5));
    assert.equal(build.npv>0,n>=6);
    assert.equal(best,fleet ? (n<6 ? 0 : build.npv) :
      n<5 ? 0 : n<=12 ? buy.npv : build.npv);
    console.log(fleet?'installed':'managed',n,Math.round(buy.npv),Math.round(build.npv),
      best===0?'defer':best===buy.npv?'integrate':'build');
    for (const r of cases) {
      // Reconcile with a geometric series and a separate undiscounted ledger.
      const months = r===buy ? 31 : 27;
      const outlay = r===buy ? 40000 : 160000;
      const v = 1.12**(-1/12);
      close(r.npv,r.margin*v**(37-months)*(1-v**months)/(1-v)-outlay*v**3);
      close(r.delta,months*r.margin-outlay);
      close(r.low,2294098.73);
      const elapsed = Math.ceil(outlay/r.margin);
      assert.equal(r.payback,r.margin>0 && elapsed<=months ? 36-months+elapsed : null);
      if (n) close(evaluate(r.plan,n,r.floor,fleet).npv,0);
      const free = evaluate(r.plan,n,0,fleet);
      assert.ok(free.npv<0);
      if (n===8 && (!fleet || r===buy)) console.log(r,'no fee NPV',free.npv);
    }
  }
}
const delayed = evaluate('build',13,4000,false,1);
assert.ok(delayed.npv<evaluate('integrate',13).npv);
console.log('Build launching month 11 at 13 workspaces, incremental NPV',delayed.npv);
const five = evaluate('build',5);
const lateFive = evaluate('build',5,4000,false,1);
assert.ok(lateFive.npv<five.npv && five.npv<0);
console.log('Five workspaces, build on time and one month late',five.npv,lateFive.npv);
