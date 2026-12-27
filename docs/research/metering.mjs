// Run with node docs/research/metering.mjs. Illustrative USD only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const snapshot=new URL('../../economy/releases/2026-12-21.1.json',import.meta.url);
const p=engine.params(JSON.parse(readFileSync(snapshot)),{});
const fleet=engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,engine.hours,p.fill,p.hurdle,p.debt,p.resale,fleet.q.delay,fleet.rows.length],
  [32,8,730,85,12,0,0,2,36]);
const capacity=4*p.perNode*engine.hours;
const discount=m=>1.12**(-m/12);
const weight=fleet.rows.filter(r=>r.m>=9).reduce((s,r)=>s+discount(r.m),0);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`);
const meters={
  manual:{setup:6000,monthly:4000,loss:0.04},
  license:{setup:30000,monthly:2500,loss:0.01},
  build:{setup:100000,monthly:3000,loss:0.0025}
};
const split=[8000,20000],even=[14000,14000];
const fixed=240000;

function invoice(method,minimum,{hours=split,loss=meters[method].loss,rate=minimum?8:9}={}) {
  assert.ok(hours.length===2 && hours.every(h=>h>=0 && h<=capacity));
  assert.ok(loss>=0 && loss<=1 && rate>=0);
  const floor=minimum?12000:0;
  const captured=hours.map(h=>h*(1-loss));
  const price=counts=>rate*counts.reduce((s,h)=>s+Math.max(floor,h),0);
  const gross=price(captured);
  const billing=meters[method].monthly+(method==='license'?Math.max(1500,0.01*gross):0);
  return {gross,leak:price(hours)-gross,billing,margin:gross-billing-fixed};
}

// Relative to fixed rent, physical costs cancel. Put them back in the project.
function ledger(hours,setup,margin,start=9) {
  const active=hours[0]+hours[1];
  const powerPerHour=p.power*(1-p.idle/100)*p.pue*p.energy/p.perNode;
  let delta=0,npv=0,payback=null,adjustment=0,projectNPV=fleet.npv,low=fleet.q.cash;
  for (const r of fleet.rows) {
    const change=r.m===3?-setup:r.m>=start?margin:0;
    const displaced=r.sales*8/p.nodes;
    const energy=(active-2*capacity*r.occupancy)*powerPerHour;
    const flow=change+(r.m>=9?fixed-displaced-energy:0);
    delta+=change;
    npv+=change*discount(r.m);
    adjustment+=flow;
    projectNPV+=flow*discount(r.m);
    low=Math.min(low,r.cash+adjustment);
    if (setup && r.m>=start && delta>=0) payback??=r.m;
  }
  close(delta,(37-start)*margin-setup);
  const missed=fleet.rows.filter(r=>r.m>=9 && r.m<start).reduce((s,r)=>s+discount(r.m),0);
  close(npv,(weight-missed)*margin-discount(3)*setup);
  return {delta,npv,payback,low,cash:fleet.cash+adjustment,profit:fleet.profit+adjustment,projectNPV};
}

function compare(hours,perfect=false) {
  const rent=ledger(hours,0,0);
  const rows={fixed:rent};
  for (const method of Object.keys(meters)) {
    for (const minimum of [false,true]) {
      const bill=invoice(method,minimum,perfect?{hours,loss:0}:{hours});
      const result=ledger(hours,meters[method].setup,bill.margin);
      close(result.cash-rent.cash,result.delta);
      close(result.profit-rent.profit,result.delta);
      close(result.projectNPV-rent.projectNPV,result.npv);
      rows[method+(minimum?' minimum':' usage')]={...bill,...result};
    }
  }
  return rows;
}

// Search whole cents or basis points. Verify the neighboring losing step.
function first(high,works) {
  let low=0;
  if (!works(high)) return null;
  while (low<high) {
    const mid=Math.floor((low+high)/2);
    if (works(mid)) high=mid;
    else low=mid+1;
  }
  assert.ok(works(low) && (!low || !works(low-1)));
  return low;
}
function added(method,minimum,inputs) {
  return weight*invoice(method,minimum,inputs).margin-discount(3)*meters[method].setup;
}

const main=compare(split),balanced=compare(even),perfect=compare(split,true);
console.log('Discounted service months',weight);
console.table(main);
for (const [key,r] of Object.entries(main)) {
  console.log(key,{balancedNPV:balanced[key].npv,perfectNPV:perfect[key].npv});
  if (key.endsWith('usage')) close(r.npv,balanced[key].npv);
}
for (const method of Object.keys(meters)) {
  const cents=first(2000,c=>added(method,false,{rate:c/100})>=0);
  const perfectCents=first(2000,c=>added(method,false,{rate:c/100,loss:0})>=0);
  assert.equal(perfectCents,{manual:873,license:880,build:884}[method]);
  const firstLoss=first(10000,bp=>added(method,false,{loss:bp/10000})<0);
  assert.deepEqual([cents,firstLoss-1],{manual:[909,307],license:[889,228],build:[886,187]}[method]);
  console.log(method,{cents,perfectCents,maxLossBP:firstLoss-1});
}
for (const method of ['license','build']) {
  const crossover=first(6000,x=>added(method,false,{})>=
    added(method,true,{hours:[8000+x,20000-x]}));
  assert.equal(crossover,method==='build'?531:622);
  console.log(method,'First transfer favoring usage',crossover);
}
const build=main['build minimum'],licensed=main['license minimum'];
const late=ledger(split,meters.build.setup,build.margin,10);
const headroom=(build.npv-licensed.npv)/discount(3);
console.log('One month late',late.npv,'Extra setup to tie license',headroom);
close(build.npv,188886.81303164);
close(licensed.npv,183273.70646205);
close(main.fixed.cash,20112862.092);
assert.equal(build.payback,16);
assert.equal(licensed.payback,12);
assert.ok(build.npv>licensed.npv && late.npv<licensed.npv);
close(balanced['build minimum'].npv,-541332.41718538);
close(perfect['manual minimum'].npv,266637.46949583);
close(invoice('license',false,{loss:1}).billing,4000);
close(invoice('build',true,{hours:[0,0]}).gross,192000);
assert.throws(()=>invoice('license',false,{hours:[capacity+1,0]}));

const choice=split.reduce((sum,h)=>sum+Math.min(fixed/2,9*h,8*Math.max(h,12000)),0);
close(choice,192000);
console.log('Monthly receipts if each tenant takes its cheapest offer before loss',choice);

// Only the lighter tenant uses the meter. The complete build is still required.
const mixedReceipts=fixed/2+split[0]*9*(1-meters.build.loss);
const mixed=ledger(split,meters.build.setup,mixedReceipts-meters.build.monthly-fixed);
close(mixedReceipts,191820);
close(mixed.delta,-1533040);
assert.equal(mixed.payback,null);
console.log('Tenant choice with in-house meter',mixed);
