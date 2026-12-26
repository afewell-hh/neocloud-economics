// Run with node docs/research/managed-inference.mjs. Required rates only.
// No measured performance or supplier pricing is encoded here.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const snapshot = new URL('../../economy/releases/2026-12-21.1.json',import.meta.url);
const book = JSON.parse(readFileSync(snapshot));
const decision = 3, launch = 6, setup = 40000, operations = 7000, fixed = 44000;
const input = 2000, output = 500, inputPrice = 2, outputPrice = 8;
const bill = (requests,price=outputPrice) =>
  requests*input/1e6*inputPrice + requests*output/1e6*price;
const requiredRate = (requests,busy) => requests/(engine.hours*3600*busy);
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`);

function comparison(fill) {
  const p = engine.params(book,{fill});
  const base = engine.project(p,'sx');
  assert.deepEqual([p.nodes,p.perNode,p.debt,p.resale,p.hurdle,base.q.delay,base.rows.length],
    [32,8,0,0,12,2,36]);
  // Keep the original node's idle draw and shared overhead in the fleet.
  // Budget full power for the dedicated node, charging only the difference.
  const extra = p.power*(1-p.idle/100)*(1-fill/100)*p.pue*engine.hours*p.energy;
  function host(revenue) {
    let delta=0, deltaNPV=0, low=base.q.cash, gap=0, payback=null;
    const flows = base.rows.map(({m,cash,sales})=>{
      const flow = m===decision ? -setup : m<launch ? 0 :
        revenue-operations-extra-sales/p.nodes;
      delta += flow;
      deltaNPV += flow/(1+p.hurdle/100)**(m/12);
      low = Math.min(low,cash+delta);
      gap = Math.min(gap,delta);
      if (m>=launch && payback===null && delta>=0) payback=m;
      return flow;
    });
    return {flows,delta,deltaNPV,gap,payback,low,ending:base.cash+delta,
      profit:base.profit+delta,projectNPV:base.npv+deltaNPV};
  }
  return {base,extra,host};
}

// For a linear increasing NPV, test the first qualifying discrete unit and
// its predecessor against the month-by-month calculation before reporting it.
function firstUnit(score,step) {
  let lo=0, hi=step;
  if (score(lo)>=0) return 0;
  while (score(hi)<0) {
    hi *= 2;
    assert.ok(Number.isSafeInteger(hi));
  }
  while (hi-lo>1) {
    const mid = Math.floor((hi+lo)/2);
    if (score(mid)>=0) hi=mid;
    else lo=mid;
  }
  assert.ok(score(hi)>=0 && score(hi-1)<0);
  return hi;
}

const thresholds = [60,85,100].map(fill=>{
  const {host,extra} = comparison(fill);
  const monthly = firstUnit(cents=>host(cents/100).deltaNPV,1e6)/100;
  const requests = firstUnit(n=>host(bill(n)).deltaNPV,1e6);
  const outputFloor = firstUnit(cents=>host(bill(6e6,cents/100)).deltaNPV,100)/100;
  return {fill,extra,monthly,requests,outputFloor,requiredAt80:requiredRate(requests,0.8),
    fixedNPV:Math.round(host(fixed).deltaNPV)};
});
console.table(thresholds);

const {base,host} = comparison(85);
const tie = firstUnit(n=>host(bill(n)).deltaNPV-host(fixed).deltaNPV,1e6);
console.log('Requests matching fixed fee',tie);
console.table([4e6,tie,6e6].map(requests=>({
  requests,inputUSD:requests*input/1e6*inputPrice,outputUSD:requests*output/1e6*outputPrice,
  rate50:requiredRate(requests,0.5),rate80:requiredRate(requests,0.8),rate100:requiredRate(requests,1)
})));
console.table([0,bill(4e6),fixed,bill(6e6)].map(revenue=>{
  const {flows,payback,...result} = host(revenue);
  close(result.ending,25000000+result.profit);
  close(result.delta,result.ending-base.cash);
  close(result.deltaNPV,result.projectNPV-base.npv);
  const rounded = Object.fromEntries(Object.entries(result).map(([k,v])=>[k,Math.round(v)]));
  return {revenue,m6:flows[5],m15:flows[14],m27:flows[26],payback,...rounded};
}));

// Separate pricing decisions. Matching wholesale can still lose to a signed fee.
assert.equal(tie,5500000);
assert.equal(bill(tie),fixed);
assert.ok(bill(tie+1)>fixed);
assert.equal(Math.ceil(1000*thresholds[1].requiredAt80),2200);
assert.equal(firstUnit(cents=>bill(6e6,cents/100)-fixed,100),667);
assert.deepEqual(thresholds.map(r=>[r.monthly,r.requests,r.outputFloor]),
  [[28880.22,3610027,1.63],[36988.69,4623586,4.33],[41853.77,5231721,5.96]]);
assert.equal(bill(0),0);
close(requiredRate(6e6,0.5)*0.5*730*3600,6e6);

// Recompute the switch directly from the stated inputs, independently of fleet rows.
for (const fill of [60,85,100]) {
  const u = fill/100;
  const scenario = comparison(fill);
  for (const [revenue,month] of [[0,null],[32000,null],[44000,13],[48000,10]]) {
    const r = scenario.host(revenue);
    let amount=0, pv=0;
    for (let m=1;m<=36;m++) {
      const rate = m<=14 ? 6.30 : m<=26 ? 5.67 : 5.103;
      const power = (15-15*(0.35+0.65*u))*1.25*730*0.1007;
      const flow = m===3 ? -40000 : m<6 ? 0 : revenue-7000-power-5840*u*rate;
      close(r.flows[m-1],flow);
      amount += flow;
      pv += flow/1.12**(m/12);
    }
    close(r.delta,amount);
    close(r.deltaNPV,pv);
    if (fill===85) {
      assert.equal(r.payback,month);
      close(r.low,2294098.73);
      close(r.gap,Math.min(-40000,amount));
    }
  }
}
