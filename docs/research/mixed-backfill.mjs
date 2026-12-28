// Run with node docs/research/mixed-backfill.mjs. Synthetic USD vs idle gaps.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';
import strategy from '../../web/strategy.js';

const book=JSON.parse(readFileSync(new URL('../../economy/releases/2026-12-21.1.json',import.meta.url)));
const p=engine.params(book);
assert.deepEqual([p.nodes,p.perNode,p.hurdle,p.debt,p.resale,engine.months],[32,8,12,0,0,36]);
const power=p.power*(1-p.idle/100)*p.pue*p.energy/8;
const discount=m=>1.12**(-m/12);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`);
const plans=[
  {name:'Whole GPU',minutes:240,slots:1,setup:12000,ops:1500},
  {name:'License',minutes:300,slots:2,setup:36000,ops:3000},
  {name:'Build',minutes:300,slots:2,setup:100000,ops:1200}
];

// h and j are disjoint pools fixed for the month. A node that cannot earn
// anything stays idle. Do not buy a scheduler when no work can finish.
function study({windows=10,restore=60,hourly=true,jobs=true,qualified=true,
                spares=0,rate=3,queue=1400,concession=0,extraSupport=0,fullNode=false}={}) {
  const width=160*60/windows;
  const usable=Math.max(0,width-restore);
  const overflow=Math.max(0,31-(28-spares));
  const rows=[];
  for(let h=0;h<=4;h++){
    const hours=Math.floor(usable/60);
    if(h && (!hourly || h>overflow || !hours)) continue;
    for(let j=0;j<=4-h;j++){
      if(j && !jobs) continue;
      for(const plan of j?plans:[null]){
        if(plan?.slots===2 && !qualified) continue;
        let done=0,sold=0,gpuMinutes=0,used=0;
        for(let w=0;w<windows;w++){
          if(h){
            assert.ok(hours*60+restore<=width);
            sold+=h*8*hours;
            gpuMinutes+=h*8*(hours*60+restore);
          }
          if(!plan || done>=queue) continue;
          const waves=Math.floor(usable/plan.minutes);
          if(!waves) continue;
          const count=Math.min(queue-done,waves*j*8*plan.slots);
          const batches=Math.ceil(count/plan.slots);
          assert.ok(Math.ceil(batches/(j*8))*plan.minutes+restore<=width);
          done+=count;
          used++;
          // Sensitivity only: a partly filled node may draw full power.
          const powered=fullNode?8*Math.ceil(batches/8):batches;
          gpuMinutes+=powered*plan.minutes+j*8*restore;
        }
        if(j && !done) continue;
        assert.ok(gpuMinutes<=160*32*60 && done<=queue);
        const energy=gpuMinutes/60*power;
        const monthly=sold*rate+done*12-energy-(plan?.ops??0)
          -(h||j?concession:0)-(h&&j?extraSupport:0);
        let cash=0,npv=0;
        for(let m=1;m<=36;m++){
          const setup=m===3?(plan?.setup??0):0;
          const flow=m>=9?monthly:0;
          cash+=flow-setup;
          npv+=(flow-setup)*discount(m);
        }
        // Setup expensed immediately. No incremental asset, debt or accrual.
        const profit=monthly*28-(plan?.setup??0);
        close(cash,profit);
        rows.push({h,j,idle:4-h-j,name:plan?.name??(h?'Hourly':'Idle'),
          sold,done,used,active:gpuMinutes/60,energy,monthly,cash,profit,npv});
      }
    }
  }
  rows.sort((a,b)=>b.npv-a.npv);
  return {rows,best:rows[0],exclusive:rows.find(r=>!r.h||!r.j)};
}

// Cross-check the published four-node scheduling paths and pure overflow.
// The original study reports sunk costs even if no job fits. We can defer.
for(const windows of [10,40]) for(const spares of [0,1]) for(const concession of [0,500]){
  const v={...strategy.strategyDefaults('scheduling'),windows:windows===10?0:2,concession};
  const {rows}=study({windows,spares,concession});
  const baseline=strategy.strategyComparison(engine,book,'scheduling',v,false).rows;
  const published=strategy.schedulingPortfolio(engine,book,v,{demand:31,spares,rate:3});
  for(const option of published.options){
    const row=rows.find(r=>r.name===option.name &&
      (r.name==='Hourly' ? r.sold===published.sold : r.j===4||r.name==='Idle'));
    assert.ok(row,option.name);
    close(row.npv,option.npv);
    if(row.h) close(row.monthly,published.margin);
    if(row.j){
      const old=baseline.find(r=>r.name===row.name);
      assert.equal(row.done,old.jobs);
      close(row.active,old.active);
      close(row.cash,old.cash-baseline[0].cash);
      close(row.profit,old.profit-baseline[0].profit);
    }
  }
  for(const hourly of [false,true]) for(const jobs of [false,true]){
    const choices=study({windows,spares,hourly,jobs,concession}).rows;
    assert.ok(choices.some(r=>!r.h&&!r.j&&r.npv===0));
    for(const r of choices){
      assert.ok(r.h+r.j<=4 && r.h<=3+spares);
      if(!hourly) assert.equal(r.h,0);
      if(!jobs||windows===40) assert.equal(r.j,0);
    }
  }
}

const base=study();
const pick=(h,j,name)=>base.rows.find(r=>r.h===h&&r.j===j&&r.name===name);
const weight=Array.from({length:28},(_,i)=>discount(i+9)).reduce((a,b)=>a+b);
const shape=r=>[r.h,r.j,r.name];
assert.deepEqual(shape(base.best),[1,3,'License']);
assert.deepEqual(shape(base.exclusive),[0,3,'License']);
assert.equal(base.rows.length,34); // Idle + 3 hourly + 10 job-pool pairs × 3 technologies.
assert.deepEqual([base.best.done,base.best.sold,base.best.active],[1400,1200,5020]);
close(base.best.npv,(1400*12+1200*3-5020*power-3000)*weight-36000*discount(3));
close(base.best.npv-base.exclusive.npv,(3600-1280*power)*weight);
const conservative=study({fullNode:true});
assert.deepEqual(shape(conservative.best),shape(base.best));
assert.equal(conservative.best.active,5040);
close(base.best.npv-conservative.best.npv,20*power*weight);
assert.equal(pick(0,4,'License').active,3756);
assert.equal(pick(3,1,'License').done,480);
assert.equal(study({queue:1}).rows.find(r=>r.j===1&&r.name==='License'&&!r.h).active,13);
assert.deepEqual(shape(study({restore:960}).best),[0,0,'Idle']);
assert.deepEqual(shape(study({restore:61}).best),[0,4,'License']);
assert.equal(study({restore:61}).best.done,1280);
assert.deepEqual(shape(study({windows:40}).best),[3,0,'Hourly']);
assert.deepEqual(shape(study({spares:1}).best),[1,3,'License']);
assert.deepEqual(shape(study({qualified:false}).best),[3,1,'Whole GPU']);
assert.deepEqual(shape(study({extraSupport:3403.63}).best),[1,3,'License']);
assert.deepEqual(shape(study({extraSupport:3403.64}).best),[0,3,'License']);
close(base.best.npv-study({concession:500}).best.npv,500*weight);
assert.deepEqual(shape(study({concession:20000}).best),[0,0,'Idle']);

const report=({h,j,idle,name,sold,done,active,monthly,cash,profit,npv})=>({
  h,j,idle,name,sold,done,active,monthly:monthly.toFixed(3),
  cash:Math.round(cash),profit:Math.round(profit),npv:Math.round(npv)
});
console.table(base.rows.map(report));
for(const terms of [{},{fullNode:true},{windows:40},{spares:1},{restore:61},{qualified:false},
                    {jobs:false},{hourly:false},{jobs:false,hourly:false},{extraSupport:3500}]){
  const {best,exclusive}=study(terms);
  console.log(terms,report(best),'NPV above best exclusive use',Math.round(best.npv-exclusive.npv));
}
console.log('Mixed-only monthly cost to tie', ((base.best.npv-base.exclusive.npv)/weight).toFixed(3));

// Reconcile each published base-case row, including the rounded columns.
const paper=readFileSync(new URL('./mixed-backfill.md',import.meta.url),'utf8');
const table=paper.split('## Compare the same four nodes')[1].split('Three licensed nodes')[0];
const lines=table.replaceAll('**','').split('\n').filter(line=>/^\| \d/.test(line));
assert.equal(lines.length,9);
for(const line of lines){
  const [split,name,...values]=line.split('|').slice(1,-1).map(cell=>cell.trim());
  const [h,j,idle]=split.split(' / ').map(Number);
  const r=pick(h,j,name);
  assert.equal(r.idle,idle);
  assert.deepEqual(values.map(cell=>Number(cell.replace(/[$,]/g,''))),
    [r.sold,r.done,Math.round(r.cash),Math.round(r.npv)]);
}
