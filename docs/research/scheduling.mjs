// Run with node docs/research/scheduling.mjs. Synthetic inputs, nominal USD.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const file=new URL('../../economy/releases/2026-12-21.1.json',import.meta.url);
const p=engine.params(JSON.parse(readFileSync(file)),{});
const fleet=engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,engine.hours,fleet.rows.length],
  [32,8,85,12,0,0,730,36]);
const nodes=4,gpus=nodes*p.perNode,released=160,rent=120000;
const power=p.power*(1-p.idle/100)*p.pue*p.energy/p.perNode;
const discount=m=>1.12**(-m/12);
const weight=fleet.rows.filter(r=>r.m>=9).reduce((s,r)=>s+discount(r.m),0);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`);
const plans={
  dedicated:{slots:0,setup:0,monthly:0},
  whole:{slots:1,setup:12000,monthly:1500},
  license:{slots:2,setup:36000,monthly:3000},
  build:{slots:2,setup:100000,monthly:1200}
};

// No work crosses a boundary. Use integer minutes for exact-fit decisions.
function pack(slots,{windows=10,demand=1400,fractionMinutes=300,returnMinutes=60,
                     releasedByTenant=true,qualified=true}={}) {
  assert.ok(Number.isInteger(demand) && demand>=0);
  assert.ok(Number.isInteger(windows) && windows>0 && (released*60)%windows===0);
  assert.ok(Number.isInteger(fractionMinutes) && fractionMinutes>0);
  assert.ok(Number.isInteger(returnMinutes) && returnMinutes>=0);
  const width=released*60/windows;
  const duration=slots===1?240:fractionMinutes;
  const enabled=slots>0 && releasedByTenant && (slots===1 || qualified);
  let jobs=0,used=0,work=0;
  for (let w=0;enabled && w<windows && jobs<demand;w++) {
    let elapsed=0;
    while (jobs<demand && elapsed+duration+returnMinutes<=width) {
      const wave=Math.min(gpus*slots,demand-jobs);
      work+=Math.ceil(wave/slots)*duration;
      elapsed+=duration;
      jobs+=wave;
    }
    if (elapsed) {
      assert.ok(elapsed+returnMinutes<=width);
      used++;
    }
  }
  const active=(work+used*returnMinutes*gpus)/60;
  assert.ok(active<=released*gpus && jobs<=demand);
  return {jobs,used,work:work/60,active};
}

function economics(name,inputs={}) {
  const plan=plans[name];
  const allocation=pack(plan.slots,inputs);
  const energy=allocation.active*power;
  const monthly=allocation.jobs*(inputs.price??12)-plan.monthly-energy;
  const npv=monthly*weight-plan.setup*discount(3);
  return {...allocation,energy,monthly,npv};
}

function ledger(name,inputs={}) {
  const result=economics(name,inputs);
  const setup=plans[name].setup;
  let delta=0,pv=0,payback=null,adjustment=0,projectNPV=fleet.npv,low=fleet.q.cash;
  for (const r of fleet.rows) {
    const change=r.m===3?-setup:r.m>=9?result.monthly:0;
    const primaryHours=gpus*(engine.hours-released);
    const energy=(primaryHours-gpus*engine.hours*r.occupancy)*power;
    const flow=change+(r.m>=9?rent-r.sales*nodes/p.nodes-energy:0);
    delta+=change;
    pv+=change*discount(r.m);
    adjustment+=flow;
    projectNPV+=flow*discount(r.m);
    low=Math.min(low,r.cash+adjustment);
    if (setup && r.m>=9 && delta>=0) payback??=r.m;
  }
  close(result.npv,pv);
  close(delta,28*result.monthly-setup);
  return {...result,delta,payback,low,cash:fleet.cash+adjustment,
    profit:fleet.profit+adjustment,projectNPV};
}

const names=Object.keys(plans);
function compare(inputs) {
  const rows=Object.fromEntries(names.map(name=>[name,ledger(name,inputs)]));
  for (const row of Object.values(rows)) {
    close(row.delta,row.cash-rows.dedicated.cash);
    close(row.delta,row.profit-rows.dedicated.profit);
    close(row.npv,row.projectNPV-rows.dedicated.projectNPV);
  }
  return rows;
}
const main=compare({});
console.log({power,weight});
console.table(main);
for (const inputs of [{windows:20},{windows:40},{fractionMinutes:306},{fractionMinutes:456},
                      {returnMinutes:61},{demand:500}]) {
  const rows=compare(inputs);
  console.log(inputs,names.map(k=>[k,rows[k].jobs,rows[k].npv]));
}

// Enumerate whole jobs because opening a new window incurs a return cost.
const sweep=Array.from({length:1921},(_,demand)=>
  Object.fromEntries(names.map(k=>[k,economics(k,{demand}).npv])));
const beats=(a,b)=>sweep.findIndex(row=>row[a]>row[b]);
for (const name of names.slice(1)) {
  const plan=plans[name],row=main[name];
  const cents=Math.ceil(100*(plan.monthly+row.energy+plan.setup*discount(3)/weight)/row.jobs);
  assert.ok(economics(name,{price:cents/100}).npv>=0);
  assert.ok(economics(name,{price:(cents-1)/100}).npv<0);
  console.log(name,{firstProfitableCount:beats(name,'dedicated'),minimumCents:cents});
}
console.log('First license win vs whole',beats('license','whole'));

assert.deepEqual(names.slice(1).map(k=>beats(k,'dedicated')),[178,393,474]);
for (const [count,row] of sweep.entries()) {
  const expected=count<178?'dedicated':count<1158?'whole':'license';
  assert.equal(row[expected],Math.max(...Object.values(row)));
}
close(main.license.npv,265262.6975666);
close(main.whole.npv,201357.0064468);
close(main.build.npv,243920.9899318);
assert.deepEqual(names.map(k=>main[k].payback),[null,10,11,15]);
assert.deepEqual(pack(2),{jobs:1400,used:8,work:3500,active:3756});
assert.deepEqual(pack(2,{demand:3}),{jobs:3,used:1,work:10,active:42});
assert.equal(pack(2,{demand:5000}).jobs,1920);
assert.equal(pack(2,{fractionMinutes:301}).jobs,1280);
assert.equal(pack(2,{fractionMinutes:451}).jobs,640);
assert.equal(pack(1,{windows:40}).jobs,0);
assert.equal(pack(2,{returnMinutes:61}).jobs,1280);
assert.equal(pack(2,{qualified:false}).jobs,0);
assert.equal(pack(1,{releasedByTenant:false}).jobs,0);
assert.equal(pack(2,{releasedByTenant:false}).jobs,0);
assert.equal(pack(1,{demand:0}).active,0);
const savings=(plans.license.monthly-plans.build.monthly)*weight/discount(3);
console.log('Maximum extra build setup vs license',savings);
for (const n of [1157,1158]) console.log(n,sweep[n].license-sweep[n].whole);

// A concession is paid on every monthly rental, including unused releases.
for (const name of names.slice(1)) {
  const ceiling=Math.floor(main[name].npv/weight);
  assert.ok(main[name].npv-ceiling*weight>=0);
  assert.ok(main[name].npv-(ceiling+1)*weight<0);
  console.log(name,'Maximum whole-dollar monthly rent reduction',ceiling);
}
