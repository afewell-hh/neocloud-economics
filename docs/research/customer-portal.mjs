// Run with node docs/research/customer-portal.mjs. Synthetic USD.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const file=new URL('../../economy/releases/2026-12-21.1.json',import.meta.url);
const p=engine.params(JSON.parse(readFileSync(file)),{});
const fleet=engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,fleet.rows.length],
  [32,8,85,12,0,0,36]);
const plans={
  assisted:{setup:0,start:7,hours:0.75,fixed:0,licensed:false},
  basic:{setup:12000,start:7,hours:0.50,fixed:700,licensed:true},
  self:{setup:40000,start:9,hours:0.18,fixed:1500,licensed:true},
  developer:{setup:90000,start:11,hours:0.12,fixed:3500,licensed:false}
};
const teams=12;
assert.ok(teams*2<=p.nodes);
const discount=m=>1.12**(-m/12);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`);

function cohort(rate) {
  // Apply the license floor separately at each possible renewed team count.
  let mean=0,license=0,total=0,choose=1;
  for (let n=0;n<=teams;n++) {
    const mass=choose*rate**n*(1-rate)**(teams-n);
    total+=mass;
    mean+=mass*n;
    license+=mass*Math.max(500,50*n);
    choose*= (teams-n)/(n+1);
  }
  close(total,1);
  close(mean,teams*rate);
  return {mean,license};
}

function evaluate(name,{requests=8,renewal=0.75,committed=false,delay=0,fee=0}={}) {
  const plan=plans[name];
  const start=plan.start+delay;
  const initial=cohort(1),renewed=cohort(renewal),ordinary=cohort(0.75);
  let delta=0,npv=0,contract=0,contractPV=0,low=fleet.q.cash,payback=null;
  function monthly(option,group) {
    const labor=committed?teams*8*80*plans.assisted.hours:group.mean*requests*80*option.hours;
    return group.mean*4000-labor-option.fixed-(option.licensed?group.license:0);
  }
  for (const {m,cash} of fleet.rows) {
    const base=m<7?0:monthly(plans.assisted,m<19?initial:ordinary);
    const group=m<19?initial:renewed;
    const flow=m===3?-plan.setup:m<start?0:monthly(plan,group)+fee*group.mean-base;
    contract+=base+flow;
    contractPV+=(base+flow)*discount(m);
    delta+=flow;
    npv+=flow*discount(m);
    low=Math.min(low,cash+contract);
    if (m>=start && delta>=0 && name!=='assisted') payback??=m;
  }
  return {delta,npv,payback,low,cash:fleet.cash+contract,profit:fleet.profit+contract,
    projectNPV:fleet.npv+contractPV};
}

function first(max,works) {
  if (!works(max)) return null;
  let lo=0,hi=max;
  while (lo<hi) {
    const mid=Math.floor((lo+hi)/2);
    if (works(mid)) hi=mid;
    else lo=mid+1;
  }
  assert.ok(works(lo) && (!lo || !works(lo-1)));
  return lo;
}

const names=Object.keys(plans);
const table=inputs=>Object.fromEntries(names.map(name=>[name,evaluate(name,inputs)]));
const base=table({});
const hurdle=base.self.npv;
close(base.assisted.cash,20649294.819);
close(cohort(0.75).license,509.502905607);
close(base.basic.npv,-1845.88961);
close(base.self.npv,-1121.688453);
close(base.developer.npv,-76356.502169);
assert.equal(base.self.payback,32);
assert.equal(base.basic.payback,null);
assert.equal(base.developer.payback,null);
assert.ok(evaluate('self',{requests:9}).npv>evaluate('basic',{requests:9}).npv);
for (const row of Object.values(base)) {
  close(row.cash-base.assisted.cash,row.delta);
  close(row.profit-base.assisted.profit,row.delta);
  close(row.projectNPV-base.assisted.projectNPV,row.npv);
}
console.table(base);
console.log('Expected monthly license after renewal',cohort(0.75).license);
for (const name of names.slice(1)) {
  const requests=first(100,n=>evaluate(name,{requests:n}).npv>=0);
  assert.equal(requests,name==='developer'?16:9);
  close(evaluate(name,{committed:true}).npv,evaluate(name,{requests:0}).npv);
  assert.ok(evaluate(name,{delay:3}).npv<base[name].npv);
  console.log(name,{requests,committedNPV:evaluate(name,{committed:true}).npv,
    delayedNPV:evaluate(name,{delay:3}).npv});
}
for (const requests of [0,4,8,9,12,20]) {
  const rows=table({requests});
  console.log('Requests per team',requests,names.map(name=>[name,rows[name].npv]));
}
const renewalBP=first(10000,n=>evaluate('developer',{renewal:n/10000}).npv>=hurdle);
const feeCents=first(1000000,n=>evaluate('developer',{fee:n/100}).npv>=hurdle);
console.log('Developer vs self-service',{renewalBP,feeCents});
for (const renewal of [0.75,0.80,0.85,1]) {
  console.log('Developer renewal',renewal,evaluate('developer',{renewal}).npv-hurdle);
}
close(cohort(0).license,500);
close(cohort(1).license,600);

// A pairwise comparison can miss the cheaper option of continuing with tickets.
const best=Math.max(...names.filter(n=>n!=='developer').map(n=>base[n].npv));
const beatBestBP=first(10000,n=>evaluate('developer',{renewal:n/10000}).npv>=best);
const beatBestCents=first(1000000,n=>evaluate('developer',{fee:n/100}).npv>=best);
assert.deepEqual([renewalBP,feeCents,beatBestBP,beatBestCents],[8650,36027,8667,36564]);
console.log('Developer vs best alternative',{beatBestBP,beatBestCents});
for (const name of names.slice(1)) {
  const plan=plans[name];
  const monthly=group=>group.mean*8*80*(plans.assisted.hours-plan.hours)
    -plan.fixed-(plan.licensed?group.license:0);
  console.log(name,{beforeRenewal:monthly(cohort(1)),afterRenewal:monthly(cohort(0.75)),
    nine:evaluate(name,{requests:9}).npv,
    setupCeiling:plan.setup+base[name].npv/discount(3)});
}

// Newly retained teams would otherwise leave, so there is no ticket cost to avoid.
const annuity=(start,end)=>fleet.rows.filter(r=>r.m>=start && r.m<=end)
  .reduce((sum,r)=>sum+discount(r.m),0);
const slope=12*(4000-8*0.12*80)*annuity(19,36);
close(evaluate('developer',{renewal:1}).npv-base.developer.npv,0.25*slope);
assert.equal(Math.ceil(7500+10000*(hurdle-base.developer.npv)/slope),renewalBP);

// Compare the two paths at each realized renewal count, using the same teams.
let chance=0;
for (let n=0;n<=12;n++) {
  const gain=-40000*discount(3)+2277.6*annuity(9,18)
    +(364.8*n-1500-Math.max(500,50*n))*annuity(19,36);
  assert.equal(gain>0,n>=10);
  if (gain>0) chance+=[66,12,1][n-10]*0.75**n*0.25**(12-n);
}
close(chance,0.3906750083);
console.log('Probability self-service beats assisted',chance);
