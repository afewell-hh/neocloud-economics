// Run with node docs/research/enterprise-identity.mjs. Synthetic monthly USD.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const book=JSON.parse(readFileSync(new URL('../../economy/releases/2026-12-21.1.json',import.meta.url)));
const p=engine.params(book,{}),fleet=engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,engine.hours,fleet.rows.length],
 [32,8,85,12,0,0,730,36]);
const discount=m=>(1+p.hurdle/100)**(-m/12);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5);

// First operating month, platform hours, assurance hours, operations,
// supplier minimum per month, supplier price per active organization.
const plans={
 sso:[6,200,100,2000,1000,500],
 suite:[9,400,200,3000,5000,1500],
 combine:[11,700,350,4000,1000,500],
 build:[14,1200,600,5000,0,0]
};
const defaults={basic:2,delegated:2,capacity:4,cutoff:14,fee:40000,extraOps:0};
function evaluate(name,changes={}) {
 const {basic,delegated,capacity,cutoff,fee,extraOps}={...defaults,...changes};
 assert.ok([basic,delegated,capacity,cutoff].every(n=>Number.isInteger(n) && n>=0));
 assert.ok(capacity<=p.nodes && cutoff<=14 && fee>=0 && extraOps>=0);
 const [ready,platform,assurance,ops,minimum,perOrg]=plans[name];
 const setup=120*platform+160*assurance;
 const onTime=ready<=cutoff;
 // Counts are conditional awards, never probabilities or raw bid counts.
 const served=onTime?Math.min(capacity,basic+(name==='sso'?0:delegated)):0;
 const supplier=Math.max(minimum,perOrg*served);
 let delta=0,npv=0,gap=0,low=fleet.q.cash,launchMargin;
 const cumulative=[];
 for (const r of fleet.rows) {
  const live=r.m>=15 && r.m<=32;
  const power=p.power*(1-p.idle/100)*p.pue*engine.hours*p.energy*(1-r.occupancy);
  const perNode=fee-2000-r.sales/p.nodes-power;
  const flow=r.m===3?-setup:r.m<ready?0:
   (live?served*perNode-supplier:-minimum)-ops-extraOps;
  if (r.m===15) launchMargin=flow;
  delta+=flow;
  npv+=flow*discount(r.m);
  gap=Math.min(gap,delta);
  low=Math.min(low,r.cash+delta);
  cumulative.push(delta);
 }
 // Costs continue after contracts expire. Require recovery through month 36.
 const payback=delta<0?null:cumulative.findLastIndex(n=>n<0)+2;
 return {onTime,served,setup,supplier,launchMargin,delta,npv,gap,low,payback,
  cash:fleet.cash+delta,profit:fleet.profit+delta,project:fleet.npv+npv};
}

function first(limit,score) {
 if (score(0)>=0) return 0;
 if (score(limit)<0) return null;
 let lo=0,hi=limit;
 while (hi-lo>1) {
  const mid=Math.floor((lo+hi)/2);
  if (score(mid)>=0) hi=mid;
  else lo=mid;
 }
 assert.ok(score(hi-1)<0 && score(hi)>=0);
 return hi;
}
const names=Object.keys(plans);
const base=Object.fromEntries(names.map(name=>[name,evaluate(name)]));
const rounded=row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v==='number'?Math.round(v):v]));
const report={};
for (const name of names) {
 const r=base[name];
 const contracts=first(4,basic=>evaluate(name,{basic,delegated:0}).npv);
 const fee=first(100000,fee=>evaluate(name,{fee}).npv);
 const extra=name==='sso'?null:first(2,delegated=>evaluate(name,{delegated}).npv-base.sso.npv);
 report[name]={...rounded(r),contracts,fee,extra};
 close(r.cash-fleet.cash,r.delta);
 close(r.profit-fleet.profit,r.delta);
 close(r.project-fleet.npv,r.npv);
}
console.table(report);
for (const changes of [{basic:0,delegated:0},{delegated:0},{delegated:1},{capacity:2},
 {capacity:1},{capacity:3},{cutoff:13},{cutoff:10},{cutoff:8},{fee:38000},{extraOps:3000}]) {
 const npvs={wholesale:0};
 for (const name of names) {
  const r=evaluate(name,changes);
  npvs[name]=r.onTime?Math.round(r.npv):'missed';
 }
 console.log(changes,npvs);
}

// Hold the two basic contracts at their original fee. Reprice just one
// additional organization using its own discounted node-months.
const weight=fleet.rows.filter(r=>r.m>=15 && r.m<=32).reduce((sum,r)=>sum+discount(r.m),0);
const thirdFees=[];
for (const name of names.slice(1)) {
 const three=evaluate(name,{delegated:1});
 const priceAgainst=target=>first(100000,fee=>three.npv-target+(fee-defaults.fee)*weight);
 const two=evaluate(name,{delegated:0});
 const fourth=first(100000,fee=>base[name].npv-three.npv+(fee-defaults.fee)*weight);
 console.log(name,'third vs wholesale',priceAgainst(0),'third vs two',priceAgainst(two.npv),'fourth vs three',fourth);
 const needed=priceAgainst(base.sso.npv);
 thirdFees.push(needed);
 console.log(name,'third contract USD/month vs SSO',needed);
}
console.log('month 15 to 32 weight',weight);
assert.deepEqual(thirdFees,[39370,38558,43865]);
assert.deepEqual(names.map(n=>report[n].contracts),[1,2,2,3]);
assert.deepEqual(names.map(n=>report[n].extra),[null,1,1,2]);
assert.deepEqual(names.map(n=>report[n].npv),[190744,338491,357427,288048]);
assert.deepEqual(names.map(n=>report[n].fee),[33393,34138,33810,35012]);
assert.deepEqual(names.map(n=>report[n].payback),[19,19,19,22]);
assert.equal(evaluate('sso',{basic:0,delegated:4}).served,0);
assert.equal(evaluate('combine',{cutoff:10}).served,0);
assert.equal(evaluate('combine',{cutoff:11}).served,4);
assert.equal(evaluate('combine',{capacity:2}).npv,evaluate('combine',{delegated:0}).npv);
assert.ok(evaluate('combine',{capacity:2}).npv<base.sso.npv);
assert.ok(evaluate('combine',{capacity:3}).npv>base.sso.npv);
assert.ok(names.every(n=>evaluate(n,{basic:0,delegated:0}).npv<0));
assert.equal(evaluate('suite',{basic:0,delegated:0}).supplier,5000);
assert.equal(evaluate('suite',{capacity:3}).supplier,5000);
assert.equal(evaluate('suite',{capacity:4}).supplier,6000);
for (const delegated of [0,1]) {
 const difference=evaluate('combine',{delegated}).npv-base.sso.npv;
 console.log('Combine vs SSO with',delegated,'additional awards',difference);
 assert.equal(Math.round(difference),delegated?20815:-125052);
}
