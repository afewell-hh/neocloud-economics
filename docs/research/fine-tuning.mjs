// Run with node docs/research/fine-tuning.mjs. Synthetic USD and elapsed minutes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const book=JSON.parse(readFileSync(new URL('../../economy/releases/2026-12-21.1.json',import.meta.url)));
const p=engine.params(book,{}),fleet=engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,engine.hours,fleet.rows.length],
 [32,8,85,12,0,0,730,36]);
const discount=m=>(1+p.hurdle/100)**(-m/12);
const days=30,fullMinutes=720;
assert.equal(engine.hours-days*24,10);

// Launch, platform hours, reliability hours, fixed operations, license minimum, revenue share.
const plans={
 license:[6,200,100,4000,6000,0.15],
 combine:[8,450,225,5000,3000,0.05],
 build:[10,800,400,7000,0,0]
};
const defaults={window:1440,minutes:360,adapters:8,full:1,lanes:4,adapterFee:130,fullFee:1050,extraOps:0};
function plan(name,changes={}) {
 const {window,minutes,adapters,full,lanes,adapterFee,fullFee,extraOps}={...defaults,...changes};
 assert.ok(Number.isInteger(window) && window>=fullMinutes && days*window<=engine.hours*60);
 assert.ok(Number.isInteger(minutes) && minutes>0 && [1,2,4].includes(lanes));
 assert.ok(Number.isInteger(adapters) && adapters>=0 && [0,1].includes(full));
 assert.ok(adapterFee>=0 && fullFee>=0 && extraOps>=0);
 const [launch,platform,reliability,fixed,minimum,share]=plans[name];
 const setup=120*platform+160*reliability;
 // Compare repeated daily booking templates. No accepted order can roll over.
 let best;
 for (let f=0;f<=full;f++) {
  const limit=Math.min(adapters,lanes*Math.floor((window-f*fullMinutes)/minutes));
  for (let a=0;a<=limit;a++) {
   const elapsed=f*fullMinutes+Math.ceil(a/lanes)*minutes;
   assert.ok(elapsed<=window);
   const revenue=days*(a*adapterFee+f*fullFee);
   const variable=days*(a*30+f*200);
   const supplier=Math.max(minimum,revenue*share);
   const contribution=revenue-variable-supplier-fixed-extraOps;
   if (!best || contribution>best.contribution)
    best={a,f,elapsed,revenue,variable,supplier,contribution};
  }
 }
 const gpuHours=days*(best.a*2*minutes+best.f*8*fullMinutes)/60;
 assert.ok(gpuHours<=days*window*8/60);
 let delta=0,npv=0,gap=0,low=fleet.q.cash,payback=null,launchMargin;
 for (const r of fleet.rows) {
  const power=p.power*(1-p.idle/100)*p.pue*engine.hours*p.energy*(1-r.occupancy);
  const margin=best.contribution-r.sales/p.nodes-power;
  const flow=r.m===3?-setup:r.m>=launch?margin:0;
  if (r.m===launch) launchMargin=margin;
  delta+=flow;
  npv+=flow*discount(r.m);
  gap=Math.min(gap,delta);
  low=Math.min(low,r.cash+delta);
  if (r.m>=launch && delta>=0 && payback===null) payback=r.m;
 }
 return {...best,gpuHours,setup,launchMargin,delta,npv,gap,low,payback,
  cash:fleet.cash+delta,profit:fleet.profit+delta,project:fleet.npv+npv};
}

// Re-optimize the schedule at each fee. Each feasible template has nondecreasing NPV.
function floor(name,key,changes) {
 const score=fee=>plan(name,{...changes,[key]:fee}).npv;
 if (score(0)>=0) return 0;
 let lo=0,hi=10000;
 assert.ok(score(hi)>=0);
 while (hi-lo>1) {
  const mid=Math.floor((hi+lo)/2);
  if (score(mid)>=0) hi=mid;
  else lo=mid;
 }
 assert.ok(score(hi-1)<0 && score(hi)>=0);
 return hi;
}
const scenarios=[{},{minutes:361},{minutes:361,window:1442},{minutes:361,fullFee:600},{adapters:4},{full:0},
 {adapters:0},{lanes:1},{extraOps:5000}];
for (const changes of scenarios) {
 console.log(changes);
 const report={};
 for (const name of Object.keys(plans)) {
  const r=plan(name,changes);
  const {a,f,npv}=r;
  const fields=Object.keys(changes).length===0?r:{a,f,npv};
  report[name]=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v===null?null:Math.round(v)]));
  if (Object.keys(changes).every(k=>k==='minutes')) {
   report[name].adapterFloor=floor(name,'adapterFee',changes);
   report[name].fullFloor=floor(name,'fullFee',changes);
  }
 }
 console.table(report);
}

const base=plan('combine'),late=plan('combine',{minutes:361});
const flexible=plan('combine',{minutes:361,window:1442});
assert.deepEqual([base.a,base.f,base.elapsed,base.gpuHours,base.payback],[8,1,1440,5760,16]);
assert.deepEqual([late.a,late.f,late.elapsed,late.gpuHours],[4,1,1081,4324]);
assert.deepEqual([flexible.a,flexible.elapsed,flexible.gpuHours],[8,1442,5768]);
assert.equal(flexible.npv,base.npv);
assert.equal(plan('combine',{minutes:361,window:1441}).npv,late.npv);
assert.equal(plan('combine',{minutes:361,fullFee:600}).f,0);
assert.equal(plan('combine',{minutes:361,fullFee:601}).f,1);
assert.equal(Math.round(base.npv),222923);
assert.equal(Math.round(late.npv),-57483);
assert.equal(Math.round(base.cash),19867887);
assert.equal(Math.round(base.profit),-5132113);
assert.equal(Math.round(base.project),-7849760);
assert.throws(()=>plan('combine',{window:1461}));
