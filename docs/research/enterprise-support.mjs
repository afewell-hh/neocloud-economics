// Run with node docs/research/enterprise-support.mjs. Synthetic USD, hours and minutes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const book=JSON.parse(readFileSync(new URL('../../economy/releases/2026-12-21.1.json',import.meta.url)));
const p=engine.params(book,{}),fleet=engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,engine.hours,fleet.rows.length],
 [32,8,85,12,0,0,730,36]);
const discount=m=>(1+p.hurdle/100)**(-m/12);
const weight=fleet.rows.filter(r=>r.m>=9).reduce((sum,r)=>sum+discount(r.m),0);
const limit=24;
// Integration hours, readiness hours, local seats, partner seats, fixed ops,
// monthly partner minimum and price per incident routed to the partner.
const plans={
 outsource:[200,100,0,1,4000,24000,3000],
 hybrid:[400,200,1,1,5000,8000,1200],
 internal:[800,400,2,0,7000,0,0]
};
const defaults={accounts:20,fee:6000,batch:1,pairedGroups:null,guaranteed:1,response:30,resolution:240,
 duration:120,productive:128,wage:8500,partnerAllowed:true};

function support(name,changes={}) {
 const v={...defaults,...changes};
 const [integration,readiness,local,partner,ops,minimum,perCall]=plans[name];
 const seats=local+partner;
 assert.ok([v.accounts,v.batch,v.guaranteed].every(Number.isInteger));
 assert.ok(v.accounts>=0 && v.accounts<=limit && v.batch>=1 && v.batch<=limit);
 assert.ok(v.pairedGroups===null || (Number.isInteger(v.pairedGroups) && v.pairedGroups>=0 && v.batch===2));
 assert.ok(v.guaranteed>=1 && v.guaranteed<=limit && v.productive>0 && v.fee>=0);
 assert.ok(v.duration>=10 && Math.ceil(v.batch/seats)*v.duration<=1440);
 const setup=120*integration+160*readiness;
 const staff=local*Math.ceil(engine.hours/v.productive);
 // One uninterrupted case per seat. Both clocks start at incident submission.
 function clocks(i) {
  const start=Math.floor(i/seats)*v.duration;
  return {reply:start+10,finish:start+v.duration};
 }
 const last=clocks(v.guaranteed-1);
 const eligible=(!partner || v.partnerAllowed) && last.reply<=v.response && last.finish<=v.resolution;
 let calls=0,lateReply=0,lateFinish=0,creditPct=0;
 for (let i=0;i<v.accounts;i++) {
  // With a pair limit, group up to that many pairs, then send singletons.
  const place=v.pairedGroups!==null && i>=2*v.pairedGroups?0:i%v.batch;
  const {reply,finish}=clocks(place);
  if (place%seats>=local) calls++;
  const slow=reply>v.response,unresolved=finish>v.resolution;
  lateReply+=Number(slow);
  lateFinish+=Number(unresolved);
  // One incident per distinct account each month. Cap applies per account.
  creditPct+=Math.min(25,(slow?10:0)+(unresolved?20:0));
 }
 const supplier=Math.max(minimum,perCall*calls);
 const cost=staff*v.wage+ops+supplier+150*v.accounts;
 const credits=v.fee*creditPct/100;
 const margin=v.accounts*v.fee-credits-cost;
 let delta=0,npv=0,low=fleet.q.cash,gap=0,payback=null;
 for (const r of fleet.rows) {
  const flow=r.m===3?-setup:r.m>=9?margin:0;
  delta+=flow;
  npv+=flow*discount(r.m);
  gap=Math.min(gap,delta);
  low=Math.min(low,r.cash+delta);
  if (r.m>=9 && delta>=0 && payback===null) payback=r.m;
 }
 const units=v.accounts-creditPct/100;
 const floor=eligible && units>0?Math.ceil((cost+setup*discount(3)/weight)/units-1e-8):null;
 return {eligible,staff,setup,calls,supplier,lateReply,lateFinish,credits,cost,margin,
  delta,npv,low,gap,payback,floor,cash:fleet.cash+delta,profit:fleet.profit+delta,project:fleet.npv+npv};
}

const names=Object.keys(plans);
function compare(changes) {
 const rows=Object.fromEntries(names.map(name=>{
  const row=support(name,changes);
  if (row.floor!==null) {
   assert.ok(support(name,{...changes,fee:row.floor-1}).npv<0);
   assert.ok(support(name,{...changes,fee:row.floor}).npv>=0);
  }
  const counts=Array.from({length:limit+1},(_,accounts)=>support(name,{...changes,accounts}));
  const first=counts.findIndex(r=>r.eligible && r.npv>=0);
  return [name,{...row,accountsNeeded:first<0?null:first}];
 }));
 const winner=names.reduce((best,name)=>rows[name].eligible && rows[name].npv>(rows[best]?.npv??0)?name:best,'standard');
 return {rows,winner};
}
for (const changes of [{},{batch:2},{batch:4},{batch:2,guaranteed:2},{batch:2,resolution:180},
 {guaranteed:3},{partnerAllowed:false},{productive:150},{accounts:0},{accounts:24},{fee:4000}]) {
 const {rows,winner}=compare(changes);
 console.log(changes,winner);
 if (Object.keys(changes).length===0 || changes.batch===2 && Object.keys(changes).length===1) {
  console.table(Object.fromEntries(names.map(name=>[name,Object.fromEntries(
   Object.entries(rows[name]).map(([k,v])=>[k,typeof v==='number'?Math.round(v):v]))])));
 } else console.log(names.map(n=>[n,rows[n].eligible,Math.round(rows[n].npv),rows[n].accountsNeeded]));
}

for (let pairedGroups=0;pairedGroups<=10;pairedGroups++) {
 const {rows,winner}=compare({batch:2,pairedGroups});
 const difference=rows.hybrid.npv-rows.outsource.npv;
 console.log('Pairs',pairedGroups,'hybrid minus outsourced NPV',Math.round(difference),winner);
 assert.equal(winner,pairedGroups>=3?'hybrid':'outsource');
 assert.equal(rows.outsource.credits,600*pairedGroups);
 assert.equal(rows.hybrid.calls,pairedGroups);
}
const base=compare({}).rows;
assert.deepEqual(names.map(n=>base[n].accountsNeeded),[6,12,20]);
assert.deepEqual(names.map(n=>base[n].floor),[3436,3522,5943]);
assert.deepEqual(names.map(n=>base[n].payback),[9,10,28]);
assert.deepEqual(names.map(n=>Math.round(base[n].npv)),[1164526,1125643,26116]);
for (const r of Object.values(base)) {
 assert.ok(Math.abs(r.npv-(r.margin*weight-r.setup*discount(3)))<1e-6);
 assert.equal(r.delta,28*r.margin-r.setup);
}
const pairs=compare({batch:2}).rows;
assert.deepEqual(names.map(n=>pairs[n].floor),[3617,3722,5943]);
assert.deepEqual([pairs.outsource.lateReply,pairs.outsource.lateFinish],[10,0]);
const tighter=support('outsource',{batch:2,resolution:180});
assert.deepEqual([tighter.lateReply,tighter.lateFinish,tighter.credits],[10,10,15000]);
assert.equal(support('outsource',{batch:2,guaranteed:2}).eligible,false);
assert.equal(compare({guaranteed:3}).winner,'standard');
assert.equal(compare({partnerAllowed:false}).winner,'internal');
assert.equal(compare({accounts:0}).winner,'standard');
assert.equal(support('hybrid',{productive:145}).staff,6);
assert.equal(support('hybrid',{productive:146}).staff,5);

// Same twenty covered accounts and separate incidents regardless of packaging.
for (const name of names) {
 const bundled=support(name,{fee:0});
 assert.equal(bundled.cost,base[name].cost);
 assert.equal(bundled.delta,-bundled.setup-28*bundled.cost);
 assert.equal(bundled.credits,0);
 console.log(name,'unchanged rent',bundled.delta,Math.round(bundled.npv));
}
const desk=support('outsource',{fee:0});
const required=desk.cost+desk.setup*discount(3)/weight;
const committedRecovery=10*4000;
for (const hours of [100000,75000]) {
 const cents=Math.ceil(100*(required-committedRecovery)/hours);
 const value=c=>desk.npv+(committedRecovery+hours*c/100)*weight;
 assert.ok(value(cents)>=0 && value(cents-1)<0);
 console.log(hours,'billed GPU-hours, cents needed',cents);
}
