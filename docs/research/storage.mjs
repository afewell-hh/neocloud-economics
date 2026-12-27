// Run with node docs/research/storage.mjs. Synthetic inputs in nominal USD.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const file=new URL('../../economy/releases/2026-12-21.1.json',import.meta.url);
const p=engine.params(JSON.parse(readFileSync(file)),{});
const fleet=engine.project(p,'sx');
assert.deepEqual([p.nodes,p.perNode,p.fill,p.hurdle,p.debt,p.resale,engine.hours,fleet.rows.length],
  [32,8,85,12,0,0,730,36]);
const nodes=4,gpus=nodes*p.perNode,rent=120000;
const discount=m=>1.12**(-m/12);
const weight=fleet.rows.filter(r=>r.m>=9).reduce((s,r)=>s+discount(r.m),0);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`);
const plans={
  direct:{setup:0,fixed:740,warm:1,write:1,restore:1},
  cache:{setup:12000,fixed:1740,warm:8,write:1,restore:1},
  parallel:{setup:48000,fixed:6080,warm:4,write:6,restore:4}
};
const names=Object.keys(plans);
const hours=(tb,gbps)=>tb*1000/gbps/3600; // Decimal TB and aggregate GB/s.
const writes=240*1.8,restores=4*1.8;
assert.ok(3.6+3*1.8<=12); // Current input, two committed checkpoints and one in flight.

function workload(name,{hidden=0,cold=4,readPrice=10,bundledRestores=false}={}) {
  assert.ok(Number.isInteger(cold) && cold>=4 && cold<=40);
  assert.ok(hidden>=0 && hidden<=1 && readPrice>=0);
  const plan=plans[name];
  const misses=name==='direct'?40:cold;
  const stage=hours(misses*3.6,1)+hours((40-misses)*3.6,plan.warm);
  const writeTime=hours(writes,plan.write);
  const blockedWrite=writeTime*(1-hidden);
  const restore=hours(restores,plan.restore);
  const stalled=stage+blockedWrite+restore;
  const objectRead=misses*3.6+(name==='parallel'?0:restores);
  const objectWrite=name==='parallel'?0:writes;
  const bundled=bundledRestores && name!=='parallel'?restores:0;
  const transfer=(objectRead-bundled)*readPrice+objectWrite*2;
  const cost=plan.fixed+transfer;
  assert.ok(stalled<=engine.hours);
  return {stage,writeTime,blockedWrite,restore,stalled,objectRead,objectWrite,transfer,cost};
}

function compare(inputs={}) {
  const {bonus=0}=inputs;
  assert.ok(bonus>=0);
  const direct=workload('direct',inputs);
  const rows={};
  for (const name of names) {
    const w=workload(name,inputs);
    const gained=(direct.stalled-w.stalled)*gpus;
    const extra=bonus*gained;
    const gain=direct.cost-w.cost+extra;
    const setup=plans[name].setup;
    let delta=0,minimumDelta=0,npv=0,adjustment=0,projectNPV=fleet.npv,low=fleet.q.cash,payback=null;
    for (const r of fleet.rows) {
      const change=r.m===3?-setup:r.m>=9?gain:0;
      // Replace four wholesale nodes once. Budget full node draw even during waits.
      const power=nodes*p.power*(1-p.idle/100)*(1-r.occupancy)*p.pue*engine.hours*p.energy;
      const flow=change+(r.m>=9?rent-direct.cost-r.sales*nodes/p.nodes-power:0);
      delta+=change;
      minimumDelta=Math.min(minimumDelta,delta);
      npv+=change*discount(r.m);
      adjustment+=flow;
      projectNPV+=flow*discount(r.m);
      low=Math.min(low,r.cash+adjustment);
      if (setup && r.m>=9 && delta>=0) payback??=r.m;
    }
    close(delta,28*gain-setup);
    close(npv,gain*weight-setup*discount(3));
    rows[name]={...w,gained,extra,gain,delta,minimumDelta,npv,payback,low,cash:fleet.cash+adjustment,
      profit:fleet.profit+adjustment,projectNPV};
  }
  for (const r of Object.values(rows)) {
    close(r.delta,r.cash-rows.direct.cash);
    close(r.delta,r.profit-rows.direct.profit);
    close(r.npv,r.projectNPV-rows.direct.projectNPV);
  }
  return rows;
}

// First cent where the faster path meets the alternative on NPV.
function threshold(rows,name,rival) {
  const gap=rows[rival].npv-rows[name].npv;
  const slope=(rows[name].gained-rows[rival].gained)*weight;
  if (gap<=0) return 0;
  if (slope<=0) return null;
  const cents=Math.ceil(100*gap/slope);
  assert.ok(cents*slope/100>=gap && (cents-1)*slope/100<gap);
  return cents;
}
const base=compare(),paid=compare({bonus:2});
console.log({weight});
console.table(base);
for (const inputs of [{},{hidden:0.75},{cold:40},{readPrice:0}]) {
  const fixed=compare(inputs);
  console.log(inputs,'cents per extra GPU-hour',{
    cacheVsDirect:threshold(fixed,'cache','direct'),
    parallelVsDirect:threshold(fixed,'parallel','direct'),
    parallelVsCache:threshold(fixed,'parallel','cache')
  });
  for (const bonus of [0,2]) {
    const rows=compare({...inputs,bonus});
    for (const [name,r] of Object.entries(rows))
      console.log(name,{bonus,gained:r.gained,gain:r.gain,delta:r.delta,minimumDelta:r.minimumDelta,npv:r.npv,payback:r.payback});
  }
}

const overlaps=compare({hidden:0.75,bonus:2});
close(base.direct.cost,3116);
close(base.cache.cost,2820);
close(base.parallel.cost,6224);
close(base.direct.stalled,162);
close(base.cache.gained,1008);
close(base.parallel.gained,4112);
close(overlaps.parallel.gained,1712);
for (const name of names) {
  close(overlaps[name].cost,base[name].cost);
  close(paid[name].npv-base[name].npv,2*base[name].gained*weight);
  close(base[name].low,2294098.73);
}
assert.deepEqual(names.map(n=>paid[n].payback),[null,14,18]);
assert.equal(threshold(base,'cache','direct'),22);
assert.equal(threshold(base,'parallel','direct'),126);
assert.equal(threshold(base,'parallel','cache'),160);
assert.equal(threshold(compare({hidden:0.75}),'parallel','cache'),703);
assert.equal(threshold(compare({cold:40}),'cache','direct'),null);
assert.ok(overlaps.cache.npv>0 && overlaps.parallel.npv<0);
assert.throws(()=>compare({hidden:1.01}));
assert.throws(()=>compare({cold:41}));

// Search the first whole percent of overlap and the first cent per TB.
const cacheLeads=percent=>{
  const rows=compare({bonus:2,hidden:percent/100});
  return rows.cache.npv>=Math.max(rows.direct.npv,rows.parallel.npv);
};
const overlap=Array.from({length:101},(_,i)=>i).find(cacheLeads);
const savedReads=base.direct.objectRead-base.cache.objectRead;
const readCents=Math.ceil(100*(10-base.cache.npv/(savedReads*weight)));
assert.ok(compare({readPrice:readCents/100}).cache.npv>=0);
assert.ok(compare({readPrice:(readCents-1)/100}).cache.npv<0);
console.log({overlap,readCents});
for (const percent of [overlap-1,overlap]) {
  const rows=compare({bonus:2,hidden:percent/100});
  console.log(percent,'percent hidden, parallel advantage over cache',rows.parallel.npv-rows.cache.npv);
}

assert.equal(overlap,20);
assert.equal(readCents,1169);
const bundled=compare({bundledRestores:true});
for (const name of names) {
  close(bundled[name].objectRead,base[name].objectRead);
  close(base[name].cost-bundled[name].cost,name==='parallel'?0:72);
}
console.log('Bundled restore reads, cents per extra GPU-hour',{
  parallelVsDirect:threshold(bundled,'parallel','direct'),
  parallelVsCache:threshold(bundled,'parallel','cache')
});

assert.deepEqual(names.map(n=>base[n].minimumDelta),[0,-12000,-135024]);
assert.deepEqual(names.map(n=>paid[n].minimumDelta),[0,-12000,-48000]);
assert.equal(threshold(compare({hidden:0.75}),'parallel','direct'),302);
