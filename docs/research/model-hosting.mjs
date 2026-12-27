// Synthetic two-tenant contracts. Run with node docs/research/model-hosting.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const book=JSON.parse(readFileSync(new URL('../../economy/releases/2026-12-21.1.json',import.meta.url)));
const p=engine.params(book,{}),fleet=engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,engine.hours,fleet.rows.length],
 [32,8,85,12,0,0,730,36]);

// Setup hours (platform, reliability), launch month, monthly license and other operations.
const plans={
 dedicated:[240,120,6,0,10000],
 license:[300,150,6,6000,8000],
 hybrid:[500,250,7,2000,8000],
 build:[900,450,9,0,8000]
};
const wholesale={npv:0,project:fleet.npv,cash:fleet.cash,profit:fleet.profit,
 low:Math.min(fleet.q.cash,...fleet.rows.map(r=>r.cash))};

function compare({overlap=0,rate=4,fee=32000,extraOps=0,delay=0,allowed=true}={}) {
 assert.ok(overlap>=0 && overlap<=300 && rate>=0 && fee>=0);
 const results={wholesale};
 if (rate<3) return results;
 for (const [name,[platform,reliability,start,license,ops]] of Object.entries(plans)) {
  const shared=name!=='dedicated';
  if (shared && !allowed) continue;
  // A partial overlap still needs the peak capacity for a full billing month.
  const nodes=shared && (overlap===0 || rate>=6)?1:2;
  const setup=platform*120+reliability*160;
  const launch=start+(shared?delay:0);
  const revenue=2*(shared?fee:42000);
  let delta=0,npv=0,low=fleet.q.cash,gap=0,payback=null,firstMargin;
  for (const r of fleet.rows) {
   const power=p.power*(1-p.idle/100)*p.pue*engine.hours*p.energy*(1-r.occupancy);
   const margin=revenue-ops-license-(shared?extraOps:0)-nodes*(r.sales/p.nodes+power);
   const flow=r.m===3?-setup:r.m>=launch?margin:0;
   if (r.m===launch) firstMargin=margin;
   delta+=flow;
   npv+=flow/(1+p.hurdle/100)**(r.m/12);
   low=Math.min(low,r.cash+delta);
   gap=Math.min(gap,delta);
   if (r.m>=launch && delta>=0 && payback===null) payback=r.m;
  }
  results[name]={nodes,setup,launch,firstMargin,delta,gap,payback,npv,low,
   cash:fleet.cash+delta,profit:fleet.profit+delta,project:fleet.npv+npv};
 }
 return results;
}

const pooled=['license','hybrid','build'];
function firstDollar(score) {
 let lo=0,hi=100000;
 assert.ok(score(lo)<0 && score(hi)>=0);
 while (hi-lo>1) {
  const mid=Math.floor((lo+hi)/2);
  if (score(mid)>=0) hi=mid;
  else lo=mid;
 }
 assert.ok(score(hi-1)<0 && score(hi)>=0);
 return hi;
}
function thresholds(overlap) {
 return Object.fromEntries(pooled.map(name=>{
  const floor=target=>firstDollar(fee=>{
   const rows=compare({overlap,fee});
   return rows[name].npv-rows[target].npv;
  });
  return [name,[floor('wholesale'),floor('dedicated')]];
 }));
}
const base=compare(),peak=compare({overlap:1});
assert.deepEqual(peak,compare({overlap:300}));
assert.deepEqual(base,compare({overlap:300,rate:6}));
assert.deepEqual(Object.keys(compare({allowed:false})),['wholesale','dedicated']);
assert.deepEqual(compare({rate:2.99}),{wholesale});
assert.deepEqual(base.dedicated,peak.dedicated);
for (const name of pooled) {
 assert.equal(base[name].nodes,1);
 assert.equal(peak[name].nodes,2);
 assert.ok(peak[name].npv<0);
 assert.ok(Math.abs(base[name].profit-wholesale.profit-base[name].delta)<1e-6);
}
const rounded=rows=>Object.fromEntries(Object.entries(rows).map(([name,row])=>
 [name,Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v===null?null:Math.round(v)]))]));
console.table(rounded(base));
console.table(rounded(peak));
console.log('USD per tenant vs wholesale and dedicated',thresholds(0),thresholds(1));
for (const changes of [{extraOps:5000},{delay:3},{fee:30000}]) {
 const rows=rounded(compare(changes));
 console.log(changes,pooled.map(name=>[name,rows[name].npv]));
}

assert.deepEqual(thresholds(0).hybrid,[21154,29068]);
assert.deepEqual(thresholds(1).hybrid,[35330,43244]);
assert.deepEqual([base,peak].map(r=>Math.round(r.hybrid.npv)),[532953,-163618]);
assert.equal(Math.round(base.dedicated.npv),388879);
assert.equal(Math.round(base.hybrid.cash),20246894);
assert.equal(base.hybrid.payback,11);
