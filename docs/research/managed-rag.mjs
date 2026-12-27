// Synthetic USD assumptions. Run with node docs/research/managed-rag.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const book=JSON.parse(readFileSync(new URL('../../economy/releases/2026-12-21.1.json',import.meta.url)));
const p=engine.params(book,{}),fleet=engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,engine.hours,fleet.rows.length],
 [32,8,85,12,0,0,730,36]);
const tenants=2, chunks=tenants*10e6, maxQueries=tenants*300*3600*3;
const discount=m=>(1+p.hurdle/100)**(-m/12);
const ingest=count=>count*100/1e6 + count*500*0.10/1e6;
const initial=ingest(chunks);
assert.equal(initial,3000);
assert.equal(maxQueries,6480000);

// Reconstruct the dedicated option from model-hosting.mjs once for all paths.
function endpointFlow(r) {
 if (r.m===3) return -48000;
 if (r.m<6) return 0;
 const extraPower=p.power*(1-p.idle/100)*p.pue*engine.hours*p.energy*(1-r.occupancy);
 return tenants*(42000-r.sales/p.nodes-extraPower)-10000;
}

// Launch, platform hours, reliability hours, monthly staffing, infrastructure,
// monthly supplier minimum, supplier charge per thousand retrievals.
const plans={
 hosting:null,
 license:[8,200,100,3000,1000,5000,4],
 combine:[10,450,225,4000,2000,2000,1],
 build:[12,800,400,5000,2000,0,0]
};

function compare({queries=2e6,refresh=10,fee=9000,qualified=true,extraSupport=0}={}) {
 assert.ok(Number.isInteger(queries) && queries>=0 && queries<=maxQueries);
 assert.ok(refresh>=0 && refresh<=100 && fee>=0 && extraSupport>=0);
 const results={};
 for (const [name,plan] of Object.entries(plans)) {
  if (plan && !qualified) continue;
  const [launch,platform,reliability,staff,infra,minimum,perK]=plan??[Infinity,0,0,0,0,0,0];
  const setup=120*platform+160*reliability;
  const supplier=Math.max(minimum,queries/1000*perK);
  const common=ingest(chunks*refresh/100)+queries*50*0.10/1e6+queries/1000*0.50+200+100;
  const cost=plan?staff+infra+supplier+common+extraSupport:0;
  const margin=plan?tenants*fee-cost:0;
  let delta=0,npv=0,project=fleet.npv,cash=fleet.q.cash,profit=fleet.profit;
  let gap=0,low=fleet.q.cash,payback=null,weight=0;
  for (const r of fleet.rows) {
   const added=(r.m>=launch?margin:0)-(r.m===6?setup:0)-(r.m===launch-1?initial:0);
   const net=endpointFlow(r)+added;
   delta+=added;
   npv+=added*discount(r.m);
   project+=net*discount(r.m);
   cash+=r.net+net;
   profit+=net;
   gap=Math.min(gap,delta);
   low=Math.min(low,cash);
   if (r.m>=launch) {
    weight+=discount(r.m);
    if (delta>=0 && payback===null) payback=r.m;
   }
  }
  const floor=plan?Math.ceil(fee-npv/(tenants*weight)-1e-8):null;
  results[name]={setup,supplier,cost,margin,delta,gap,payback,npv,floor,cash,profit,low,project};
 }
 return results;
}

const paths=['license','combine','build'];
const round=rows=>Object.fromEntries(Object.entries(rows).map(([name,row])=>
 [name,Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v===null?null:Math.round(v)]))]));
const base=compare();
console.table(round(base));
for (const test of [{queries:0},{queries:1e6},{queries:4e6},{queries:maxQueries},
                    {refresh:100},{extraSupport:5000},{fee:6000},{fee:0}]) {
 const rows=compare(test);
 console.log(test,paths.map(name=>[name,Math.round(rows[name].npv),rows[name].floor]));
}
for (const queries of [0,1e6,2e6,4e6,maxQueries]) {
 const rows=compare({queries});
 for (const name of paths) {
  const {floor,delta,npv,cash,profit,project}=rows[name];
  assert.ok(compare({queries,fee:floor})[name].npv>=0);
  assert.ok(compare({queries,fee:floor-1})[name].npv<0);
  assert.ok(Math.abs(cash-base.hosting.cash-delta)<1e-5);
  assert.ok(Math.abs(profit-base.hosting.profit-delta)<1e-5);
  assert.ok(Math.abs(project-base.hosting.project-npv)<1e-5);
 }
}
assert.deepEqual(Object.keys(compare({qualified:false})),['hosting']);
assert.throws(()=>compare({queries:maxQueries+1}));

// On each interval between supplier minimums, the NPV difference is linear.
// Locate and verify the first integer request at which the challenger wins.
function switchAt(before,after,lo,hi) {
 const wins=queries=>{
  const rows=compare({queries});
  return rows[after].npv>rows[before].npv;
 };
 assert.ok(!wins(lo) && wins(hi));
 while (hi-lo>1) {
  const mid=Math.floor((lo+hi)/2);
  if (wins(mid)) hi=mid;
  else lo=mid;
 }
 const leader=queries=>Object.entries(compare({queries})).sort((a,b)=>b[1].npv-a[1].npv)[0][0];
 assert.equal(leader(hi-1),before);
 assert.equal(leader(hi),after);
 console.log(before,'to',after,hi);
 return hi;
}
assert.equal(switchAt('license','combine',1250000,2000000),1666333);
assert.equal(switchAt('combine','build',2000000,5000000),4700744);
assert.equal(switchAt('build','hosting',5000000,maxQueries),5339215);

assert.deepEqual(Object.values(round(base)).map(r=>r.npv),[0,63145,94998,33686]);
assert.equal(round(base).hosting.cash,20064798);
assert.equal(round(base).hosting.profit,-4935202);
assert.equal(round(base).hosting.project,-7683803);
assert.equal(round(base).combine.payback,21);
const allowance=2e6;
const maximum=compare({queries:maxQueries});
for (const [name,expected] of Object.entries({license:4.505,combine:1.505,build:0.505})) {
 const marginal=(maximum[name].cost-base[name].cost)/((maxQueries-allowance)/1000);
 assert.ok(Math.abs(marginal-expected)<1e-8);
 console.log(name,'marginal USD per 1,000 above allowance',marginal.toFixed(3));
}
