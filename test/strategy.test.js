const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../economy/model');
const {book}=require('../scripts/catalog');
const {strategyComparison,strategyDefaults,schedulingPortfolio}=require('../web/strategy');

const run=(id,changes={})=>strategyComparison(engine,book,id,{...strategyDefaults(id),...changes});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`);
const ranges=result=>result.bands.map(b=>[b.start,b.end,b.label]);

// The independent calculations in docs/research provide the rounded anchors.
for (const [id,index,npvs,delta,payback,cash,low,profit,projectNPV] of [
 ['setup',2,[0,32906,38102,30776],46650,6,19618825,2289599,-5381175,-8034581],
 ['network',1,[0,47161,44757],58390,9,19565285,2282099,-5434715,-8080055],
 ['cpu',2,[0,21140,49270,1539,-93924],66315,16,19638490,2252099,-5361510,-8023412],
 ['recovery',1,[0,57223,46172],71700,10,18499425,2294099,-6500575,-8977411],
 ['orchestration',1,[0,319334,258428],395240,8,19967415,2294099,-5032585,-7753349],
 ['inference',2,[0,178887,280943],354312,10,19926487,2294099,-5073513,-7791740]
]) {
 test(id+' reproduces the paper and keeps its baseline separate',()=>{
  const before=JSON.stringify(book);
  const {rows,leaders}=run(id);
  assert.equal(JSON.stringify(book),before);
  assert.deepEqual(rows.map(r=>Math.round(r.npv)),npvs);
  const r=rows[index];
  assert.deepEqual(leaders,[r]);
  assert.deepEqual([r.delta,r.payback,r.cash,r.low,r.profit,r.projectNPV].map(Math.round),
    [delta,payback,cash,low,profit,projectNPV]);
  for (const option of rows) {
   close(option.projectNPV-rows[0].projectNPV,option.npv);
   close(option.cash-rows[0].cash,option.delta);
   close(option.profit+25000000,option.cash);
  }
 });
}

test('server setup volume and support cost can change the choice',()=>{
 assert.deepEqual(ranges(run('setup')),[[0,0,'Customer setup'],[1,10,'Manual'],[11,32,'License']]);
 assert.equal(run('setup',{license:1189.42}).label,'License');
 assert.equal(run('setup',{license:1189.43}).label,'Manual');
 assert.equal(run('setup',{fee:0}).label,'Customer setup');
 assert.equal(run('setup').rows[1].payback,3);
});

test('handoffs charge template costs even before activation and recover only sold hours',()=>{
 const baseline=engine.project(engine.params(book),'sx');
 close(run('network').rows[0].cash,baseline.cash-34*8*3*80);
 for (const [share,label] of [[0,'Templates'],[8.87,'Templates'],[8.88,'Build'],[23.43,'Build'],[23.44,'License']])
  assert.equal(run('network',{share}).label,label);
 assert.equal(run('network',{wage:0,share:47.22}).label,'Templates');
 assert.equal(run('network',{wage:0,share:47.23}).label,'License');
});

test('CPU peak forces overflow despite spare monthly capacity',()=>{
 const burst=run('cpu',{duty:50});
 assert.deepEqual(ranges(burst),[[0,45,'GPU only'],[46,117,'Partner only'],[118,233,'4 hosts'],[234,256,'8 hosts']]);
 assert.equal(burst.rows[2].overflow,23360);
 assert.equal(Math.round(burst.rows[2].npv),20196);
 assert.equal(run('cpu',{duty:50,partner:0.0458}).label,'2 hosts');
 assert.equal(run('cpu',{volume:0}).label,'GPU only');
});

test('inference counts each request and exposes ties and unmet thresholds',()=>{
 assert.deepEqual(ranges(run('inference')),[
  [0,5499999,'Fixed hosting'],[5500000,5500000,'Fixed hosting / Metered'],[5500001,12000000,'Metered']
 ]);
 assert.equal(run('inference',{volume:5500000}).leaders.length,2);
 assert.equal(run('inference',{input:0,output:0}).bands.length,1);
 for (const [fill,n] of [[60,3610027],[85,4623586],[100,5231721]]) {
  const options={fill,fixed:0};
  assert.equal(run('inference',{...options,volume:n-1}).label,'Wholesale');
  assert.equal(run('inference',{...options,volume:n}).label,'Metered');
  assert.equal(run('inference',options).bands[1].start,n);
 }
 assert.equal(Math.round(run('inference',{volume:0}).rows[2].npv),-943729);
});

test('invalid field values cannot produce rankings',()=>{
 for (const [id,values] of [['setup',{volume:0.5}],['cpu',{duty:75}],['network',{share:101}],
   ['inference',{busy:0}],['setup',{fee:NaN}],['cpu',{partner:-1}],['network',{wage:Infinity}]])
  assert.throws(()=>run(id,values),/needs a value/);
});

test('funding is checked against the whole project even when the service adds value',()=>{
 const result=run('inference',{fill:0});
 assert.ok(result.leaders[0].npv>0);
 assert.ok(result.leaders[0].low<0);
});

test('independent discounted cash streams match to the cent',()=>{
 const cases=[
  ['setup',2,4500,4,()=>1550],
  ['network',1,12000,4,rate=>384*(rate-0.15341015625)],
  ['cpu',2,42000,3,()=>70080*0.065-1250-119.455375],
  ['inference',1,40000,6,rate=>44000-7000-134.387296875-4964*rate]
 ];
 for (const [id,i,setup,start,flow] of cases) {
  const r=run(id).rows[i];
  let cash=-setup, npv=-setup/1.12**((id==='inference'?3:2)/12);
  for(let m=start;m<=36;m++){
   const amount=flow(m<=14?6.30:m<=26?5.67:5.103);
   cash+=amount;
   npv+=amount/1.12**(m/12);
  }
  close(r.delta,cash);
  close(r.npv,npv);
 }
});

const {strategyLibrary,strategySnapshot}=require('../web/strategy');
function scenarioStorage() {
 const entries=new Map();
 return {
  getItem:key=>entries.get(key)??null,
  setItem:(key,text)=>entries.set(key,text)
 };
}
const library=(storage,id='network',edition=book,engineId='model')=>
 strategyLibrary(storage,engine,edition,engineId,id,(_,write)=>write());
const handoffs=volume=>({...strategyDefaults('network'),volume,share:0,plan:1,planName:'License'});

test('named strategy inputs and selected options survive edits and reopen per study and edition',()=>{
 const storage=scenarioStorage(),list=library(storage);
 const input=handoffs(8);
 list.add(' Eight ',input);
 input.volume=10;
 input.plan=2;
 input.planName='Build';
 assert.throws(()=>list.add('EIGHT',input),/different name/);
 assert.throws(()=>list.add('Current inputs',input));
 assert.throws(()=>list.add('  ',input));
 assert.deepEqual(library(storage).items,[{name:'Eight',values:handoffs(8)}]);
 assert.equal(library(storage,'setup').items.length,0);
 assert.equal(library(storage,'network',{...book,version:'other'}).items.length,0);
 assert.equal(library(storage,'network',book,'other').items.length,0);
 list.add('Ten',input);
 list.remove(0);
 assert.deepEqual(library(storage).items,[{name:'Ten',values:input}]);
});

test('higher added NPV can coexist with lower project NPV when the baseline changes',()=>{
 const [a,b]=[8,10].map(n=>strategySnapshot(engine,book,'network',handoffs(n)));
 const pv=(start,amount)=>Array.from({length:37-start},(_,i)=>amount/1.12**((start+i)/12)).reduce((a,b)=>a+b);
 close(b.baseline.projectNPV-a.baseline.projectNPV,pv(3,-480));
 close(b.option.npv-a.option.npv,pv(4,400));
 close(b.option.projectNPV-a.option.projectNPV,pv(3,-480)+pv(4,400));
 close(b.option.cash-a.option.cash,-3120);
 assert.equal(a.option.payback,null);
 assert.equal(b.option.payback,33);
 assert.equal(b.leader,'Build');
 assert.equal(b.option.name,'License');
});

test('saved calculations equal the full explorer for every option including ties and shortfalls',()=>{
 for(const id of ['setup','network','cpu','inference','orchestration','recovery','buyer','spares','recognition','portal','metering','scheduling','storage','hosting','rag','tuning','identity']){
  const inputs=strategyDefaults(id);
  if(id==='inference') Object.assign(inputs,{volume:5500000,fill:0});
  const result=run(id,inputs);
  result.rows.forEach((option,plan)=>{
   const values={...inputs,plan};
   assert.deepEqual(strategySnapshot(engine,book,id,values),
    {values,option,baseline:result.rows[0],leader:result.label});
  });
 }
});

test('invalid strategy records do not replace any existing data',()=>{
 const storage=scenarioStorage(),list=library(storage);
 list.add('A',handoffs(8));
 for(const invalid of [{planName:'Build'},{plan:2},{plan:3},{volume:8.2},{plan:-1},{plan:'1'},{volume:null},{extra:1},{share:101}])
  assert.throws(()=>list.add('B',{...handoffs(8),...invalid}));
 assert.deepEqual(library(storage).items,list.items);
 for(const raw of ['{', 'null', JSON.stringify([{name:'A',values:{plan:0}}])]){
  let wrote=false;
  assert.throws(()=>library({getItem:()=>raw,setItem:()=>{wrote=true;}}));
  assert.equal(wrote,false);
 }
});

test('a stale tab or failed write cannot overwrite a saved strategy',()=>{
 const storage=scenarioStorage(),first=library(storage),other=library(storage);
 first.add('A',handoffs(8));
 assert.throws(()=>other.add('B',handoffs(10)),/another tab/);
 storage.setItem=()=>{throw Error('quota');};
 assert.throws(()=>first.add('B',handoffs(10)),/quota/);
 assert.throws(()=>first.remove(0),/quota/);
 assert.deepEqual(first.items,[{name:'A',values:handoffs(8)}]);
 assert.deepEqual(library(storage).items,first.items);
});

test('one or all strategy saves round trip across browsers, with results recomputed',()=>{
 for (const id of ['setup','network','cpu','inference','orchestration','recovery','buyer','spares','recognition','portal','metering','scheduling','storage','hosting','rag','tuning','identity']) {
  const source=library(scenarioStorage(),id);
  const inputs=strategyDefaults(id);
  const rows=run(id).rows;
  for (const [plan,option] of rows.entries()) {
   source.add('Case '+plan,{...inputs,plan,planName:option.name});
  }
  const single=source.backup(1);
  assert.deepEqual(single.scenarios,[source.items[1]]);
  const target=library(scenarioStorage(),id);
  const file=JSON.stringify(source.backup());
  const restore=target.restore(file,()=>true);
  assert.equal(restore.added,rows.length);
  assert.deepEqual(target.items,source.items);
  for (const [i,item] of target.items.entries()) {
   assert.deepEqual(strategySnapshot(engine,book,id,item.values).option,rows[i]);
  }
  assert.equal(target.restore(file,()=>assert.fail('duplicate')).skipped,rows.length);
 }
});

test('strategy import rejects incompatible versions, studies, options and partial batches',()=>{
 const source=library(scenarioStorage());
 source.add('Eight',handoffs(8));
 const file=source.backup();
 const storage=scenarioStorage();
 for(const target of [library(storage,'cpu'),library(storage,'network',{...book,version:'other'}),
   library(storage,'network',book,'other')]) {
  assert.throws(()=>target.restore(JSON.stringify(file),()=>true));
  assert.deepEqual(target.items,[]);
 }
 const target=library(storage);
 target.add('Existing',handoffs(10));
 const before=JSON.stringify(target.backup());
 for (const invalid of [{plan:2},{volume:'9'},{planName:'Build'},{npv:10},{share:120}]) {
  const bad={name:'Invalid',values:{...handoffs(9),...invalid}};
  const text=JSON.stringify({...file,scenarios:[...file.scenarios,bad]});
  assert.throws(()=>target.restore(text,()=>true));
  assert.equal(JSON.stringify(target.backup()),before);
 }
});

test('strategy import preserves existing saves, including on cancellation, stale tabs and quota failures',()=>{
 const source=library(scenarioStorage());
 source.add('Example',handoffs(8));
 const text=JSON.stringify(source.backup());
 const storage=scenarioStorage(),target=library(storage),stale=library(storage);
 target.add('Example',handoffs(10));
 assert.equal(target.restore(text,()=>false),null);
 assert.throws(()=>stale.restore(text,()=>true),/another tab/);
 assert.throws(()=>stale.backup(),/another tab/);
 assert.deepEqual(target.restore(text,()=>true),{added:1,renamed:1,skipped:0,index:1});
 assert.equal(target.items[1].name,'Example copy 1');
 assert.deepEqual(target.items[0].values,handoffs(10));
 assert.equal(target.restore(text,()=>true).skipped,1);
 source.add('More',handoffs(12));
 storage.setItem=()=>{throw Error('quota');};
 assert.throws(()=>target.restore(JSON.stringify(source.backup()),()=>true),/quota/);
 assert.equal(library(storage).items.length,2);
 assert.equal(target.items.length,2);
});

test('Kubernetes license coverage, minimum and adoption change the investment decision',()=>{
 const study=changes=>run('orchestration',changes);
 assert.deepEqual(ranges(study()),[[0,4,'Defer'],[5,12,'Integrate'],[13,16,'Build']]);
 const [,buy,build]=study().rows;
 assert.deepEqual([buy.covered,buy.license,buy.margin,build.margin,build.payback],[64,8960,14040,19000,18]);
 close(buy.floor,2435.4965251483086);
 close(build.floor,2517.322717959917);
 const fleet=study({fleet:1});
 assert.deepEqual(ranges(fleet),[[0,5,'Defer'],[6,16,'Build']]);
 const all=fleet.rows[1];
 assert.deepEqual([all.covered,all.license,all.delta,Math.round(all.npv),all.payback],[256,35840,-438040,-366482,null]);
 close(all.floor,5795.496525148309);
 assert.deepEqual(fleet.rows[2],build);
 assert.equal(study({volume:7}).rows[1].license,8000);
 assert.equal(study({volume:0}).rows[1].floor,null);
 assert.equal(study({volume:0}).rows[1].license,8000);
 assert.deepEqual(study({fee:0}).rows.map(r=>Math.round(r.npv)),[0,-497114,-438765]);
 assert.equal(study({volume:5}).rows[2].payback,32);
});

test('Kubernetes launch timing and custom costs apply only to the selected path',()=>{
 const study=changes=>run('orchestration',changes);
 for (const [integrateMonth,buildMonth,firstBuild] of [[7,10,11],[6,11,16],[7,11,14]]) {
  assert.deepEqual(study({integrateMonth,buildMonth}).bands.at(-1),{start:firstBuild,end:16,label:'Build'});
 }
 const [,buy,build]=study({volume:1,rate:10,minimum:0,fee:1000,
  integration:100,integrateOps:20,integrateMonth:36,build:50,buildOps:40,buildMonth:4}).rows;
 close(buy.npv,900/1.12**3-100/1.12**0.25);
 close(build.delta,33*960-50);
 for(const changes of [{fleet:2},{fleet:0.5},{volume:17},{rate:-1},{integrateMonth:3},{buildMonth:37}])
  assert.throws(()=>study(changes));
});

test('recovery reserves one node and applies the contract cap before comparing credits',()=>{
 const {rows,bands}=run('recovery');
 assert.deepEqual(ranges({bands}),[[0,1,'Manual'],[2,4,'Integrate'],[5,11,'Build'],[12,16,'Manual']]);
 const [manual,buy,build]=rows;
 close(manual.cash,18427724.891531263);
 close(manual.projectNPV,-9034634.149632826);
 assert.deepEqual([buy.hoursSaved,buy.creditsSaved,build.hoursSaved,build.creditsSaved],[279,139500,283.5,141750]);
 assert.equal(build.payback,21);
 const twelve=run('recovery',{volume:12}).rows;
 assert.equal(twelve[1].creditsSaved,0);
 assert.equal(twelve[2].payback,33);
 assert.equal(Math.round(twelve[2].npv),-2850);
 assert.equal(run('recovery',{volume:13}).rows[2].payback,null);
});

test('same incident total can change the decision when credits reset monthly',()=>{
 for(const [pattern,events,buy,build] of [[1,90,-20562,-21016],[2,96,-18076,-17365]]) {
  const result=run('recovery',{pattern});
  assert.equal(result.label,'Manual');
  assert.deepEqual(result.rows.map(r=>Math.round(r.npv)),[0,buy,build]);
  assert.equal(result.rows[1].hoursSaved,events*3);
  assert.equal(result.rows[1].creditsSaved,events/6*3000);
  close(result.rows[0].cash,run('recovery').rows[0].cash+17*6000);
 }
});

test('recovery separates customer hours, contract terms and editable costs',()=>{
 const study=changes=>run('recovery',changes);
 assert.deepEqual(ranges(study({uncapped:1,cap:0})),[[0,1,'Manual'],[2,16,'Integrate']]);
 for(const settings of [{cap:0},{rate:0},{volume:0}]) {
  const {rows}=study(settings);
  assert.deepEqual(rows.map(r=>Math.round(r.npv)),[0,-57590,-68212]);
  assert.equal(rows[1].hoursSaved,settings.volume===0?0:279);
 }
 const custom=study({rate:10,integrateHours:2,integration:50,integrateOps:5,buildHours:4,build:30,buildOps:10});
 close(custom.rows[1].delta,31*(3*2*10-5)-50);
 close(custom.rows[2].delta,-30-27*10);
 for (const bad of [{volume:17},{pattern:3},{uncapped:0.5},{cap:-1},{buildHours:4.01},{integrateHours:NaN}])
  assert.throws(()=>study(bad));
});

test('network buyer response starts off and only changes the served contract contribution',()=>{
 const [ticket,self]=run('buyer').rows;
 const base=engine.project(engine.params(book,{}),'sx');
 const pv=Array.from({length:12},(_,i)=>1.12**(-(i+6)/12)).reduce((a,b)=>a+b);
 close(ticket.served,3.86790586441026);
 close(ticket.cash,base.cash+ticket.served*3000*12);
 close(ticket.projectNPV,base.npv+ticket.served*3000*pv);
 close(self.npv,-20000/1.12**0.25-500*pv);
 close(self.delta,-26000);
 assert.equal(self.buyer.benefit,0);
 assert.equal(self.payback,null);
 assert.deepEqual(run('buyer',{channel:1,response:1,shift:0}).rows,[ticket,self]);
 for(const [shift,expected] of [[-5,-53823.07141851275],[5,-392.8698277893752]]){
  const [same,scenario]=run('buyer',{response:1,shift}).rows;
  close(same.projectNPV,ticket.projectNPV);
  close(scenario.npv,expected);
  close(scenario.projectNPV-ticket.projectNPV,expected);
  close(scenario.buyer.benefit-scenario.buyer.cost,expected);
  close(scenario.profit-ticket.profit,scenario.delta);
  assert.equal(scenario.payback,shift>0?17:null);
 }
});

test('buyer break-even uses capacity on each outcome and the first feasible 0.01 point step',()=>{
 const model=changes=>run('buyer',{response:1,...changes}).rows[1];
 assert.equal(model({}).buyer.threshold,5.1);
 assert.ok(model({shift:5.09}).npv<0);
 assert.ok(model({shift:5.1}).npv>=0);
 for(const change of [{volume:0},{slots:0},{slots:1},{net:0},{baseRate:100}])
  assert.equal(model(change).buyer.threshold,null);
 assert.equal(model({volume:0,setup:0,monthly:0}).buyer.threshold,0);
 // Two prospects, one slot. Probability of at least one acceptance is 1 - (1-p)^2.
 const capped=model({volume:2,slots:1,baseRate:50,shift:25});
 close(capped.buyer.ticket,0.75);
 close(capped.served,0.9375);
 close(model({slots:32,baseRate:20,shift:-20}).served,0);
 close(model({slots:32,baseRate:20,shift:80}).served,20);
});

test('buyer scenarios reject out-of-range probabilities and hidden shifts on import',()=>{
 const store=library(scenarioStorage(),'buyer');
 const inputs={...strategyDefaults('buyer'),plan:1,planName:'Self-service'};
 store.add('Cost only',inputs);
 for (const change of [{shift:1},{response:1,shift:-20.01},{response:1,shift:80.01},
                       {channel:2},{slots:33},{baseRate:101},{net:-1},{volume:0.5}]){
  assert.throws(()=>run('buyer',change));
  const file=JSON.parse(JSON.stringify(store.backup()));
  file.scenarios[0].name='Invalid';
  Object.assign(file.scenarios[0].values,change);
  assert.throws(()=>store.restore(JSON.stringify(file),()=>true));
 }
 assert.equal(store.items.length,1);
});

test('spare capacity matches the paper ledger and ranks eligible paths only',()=>{
 const {rows,label,bands}=run('spares');
 assert.equal(label,'Shared');
 assert.deepEqual(ranges({bands}),[[0,1,'Shared'],[2,2,'Dedicated']]);
 const [partner,shared,dedicated,repair]=rows;
 close(partner.projectNPV,-10117688.827354966);
 close(shared.reservePV,791534.3834644752);
 close(shared.npv,571803.1155803353);
 close(dedicated.npv,234714.56513079628);
 close(shared.cash,17815724.891531244);
 close(shared.profit,-7184275.108468747);
 assert.ok(repair.npv>shared.npv && !repair.eligible);
 assert.deepEqual(repair.hours,[48,48]);
 assert.equal(repair.credits,12000);
 for(const r of rows){
  close(r.low,2294098.73);
  close(r.projectNPV-partner.projectNPV,r.npv);
  close(r.profit-partner.profit,r.delta);
  assert.equal(r.payback,null);
 }
});

test('overlap and partner capacity determine misses before the cost comparison',()=>{
 for(const volume of [0,1,2]) for(const slots of [0,1,2]){
  const {rows,label}=run('spares',{volume,slots});
  const peak=volume?2:1;
  assert.deepEqual(rows.map(r=>r.eligible),[slots>=peak,slots+1>=peak,true,false]);
  assert.equal(label,volume===2 || (volume===1 && !slots)?'Dedicated':'Shared');
  assert.deepEqual(rows.map(r=>r.calls),[slots===2?4:slots?4-volume:0,slots?volume:0,0,0]);
  for(const r of rows) {
   assert.equal(r.credits,8000+Math.min(2,r.misses)*2000);
   assert.equal(r.hours[0]+r.hours[1],16+20*r.misses);
  }
 }
 const uncovered=run('spares',{slots:0}).rows[1];
 assert.deepEqual(uncovered.hours,[8,28]);
 assert.equal(uncovered.breakEven,null);
 assert.equal(run('spares',{deadline:3}).label,'No eligible plan');
 assert.equal(run('spares',{deadline:23}).label,'Shared');
 assert.equal(run('spares',{deadline:24}).label,'Repair only');
 assert.equal(run('spares',{cap:0,slots:0}).rows[1].credits,0);
 assert.equal(run('spares',{rate:150,slots:0}).rows[1].credits,5400);
});

test('spare fee thresholds change with dispatches avoided',()=>{
 for(const [volume,a,b] of [[0,6967.02952,null],[1,9289.37269,27868.11808],[2,13934.05904,13934.05904]]){
  const {rows}=run('spares',{volume});
  close(rows[1].breakEven,a);
  if (b===null) assert.equal(rows[2].breakEven,null);
  else close(rows[2].breakEven,b);
  const best=fee=>run('spares',{volume,fee}).label;
  assert.equal(best(Math.floor(a*100)/100),'On demand');
  assert.equal(best(Math.ceil(a*100)/100),volume===2?'Dedicated':'Shared');
  if (b!==null) assert.equal(best(Math.ceil(b*100)/100),'Dedicated');
 }
 for(const invalid of [{volume:3},{slots:0.5},{fee:-1},{deadline:0},{cap:Infinity}])
  assert.throws(()=>run('spares',invalid));
});

test('recognition starts at expense only and keeps visibility separate from new eligibility',()=>{
 const [base,proof,gate]=run('recognition').rows;
 close(base.served,3.8679058644);
 close(base.cash,19711419.430119);
 close(base.profit,-5288580.569881);
 close(base.projectNPV,-7947702.183195);
 for (const option of [proof,gate]) {
  close(option.npv,-12000*1.12**(-3/12));
  close(option.delta,-12000);
  close(option.low,2294098.73);
  assert.equal(option.payback,null);
 }
 const [ordinary,visible,eligible]=run('recognition',{response:1,visible:60,bids:4}).rows;
 assert.deepEqual(ordinary.recognition,visible.recognition);
 close(ordinary.cash,base.cash);
 close(visible.npv,8332.83316);
 close(visible.delta,10279.978855);
 close(eligible.npv,12124.754936);
 close(eligible.served,4.604146943);
 assert.deepEqual([visible.payback,eligible.payback],[12,11]);
 const value=changes=>run('recognition',{response:1,...changes}).rows[1].npv;
 close(value({conversion:48}),visible.npv);
 close(value({visible:60,conversion:48}),27365.961098);
 close(value({visible:45}),-22829.90161);
});

test('recognition targets bracket break-even independently on the input grid',()=>{
 const study=changes=>run('recognition',{response:1,...changes}).rows;
 const {shortlist,accept,bids}=study({visible:85,bids:17})[0].recognition;
 assert.deepEqual([shortlist,accept,bids],[5563,4450,2]);
 for (const [field,n,step,index] of [['visible',55.63,0.01,1],['conversion',44.5,0.01,1],['bids',2,1,2]]) {
  assert.ok(study({[field]:n})[index].npv>=0);
  assert.ok(study({[field]:n-step})[index].npv<0);
 }
 const tight=study({slots:1,bids:4})[2];
 close(tight.served,1-0.8**20*0.75**4);
 for (const change of [{slots:0},{slots:1},{net:0}]) {
  const r=study(change)[0].recognition;
  assert.deepEqual([r.shortlist,r.accept,r.bids],[null,null,null]);
 }
 assert.equal(study({rate:0})[0].recognition.bids,null);
 assert.equal(study({volume:0,setup:0})[0].recognition.bids,0);
});

test('recognition saves reject hidden response and invalid assumptions',()=>{
 const store=library(scenarioStorage(),'recognition');
 const inputs={...strategyDefaults('recognition'),plan:2,planName:'Eligibility'};
 for (const change of [{visible:51},{conversion:39},{bids:1},{response:1,bids:0.5},
                       {response:1,visible:101},{net:-1},{slots:33},{accept:0.001}])
  assert.throws(()=>store.add('Invalid',{...inputs,...change}));
 assert.equal(store.items.length,0);
});

test('customer portal reproduces the dedicated rental ledger and request crossover',()=>{
 const result=run('portal');
 assert.deepEqual(ranges(result),[[0,8,'Assisted'],[9,32,'Self-service']]);
 const [base,basic,self,dev]=result.rows;
 close(base.cash,20649294.819);
 close(base.profit,-4350705.181);
 close(base.projectNPV,-7181664.34504);
 close(basic.npv,-1845.88961);
 close(self.npv,-1121.688453);
 close(dev.npv,-76356.502169);
 close(self.before,2277.6);
 close(self.after,1273.697094);
 close(self.delta,5702.547699);
 assert.equal(self.payback,32);
 assert.equal(dev.payback,null);
 for (const r of result.rows) {
  close(r.low,2294098.73);
  close(r.cash-base.cash,r.delta);
  close(r.profit-base.profit,r.delta);
  close(r.projectNPV-base.projectNPV,r.npv);
 }
 close(run('portal',{volume:9}).rows[2].npv,9401.47162);
 close(run('portal',{delay:3}).rows[2].npv,-7338.913694);
 close(run('portal',{self:0}).rows[2].npv,self.npv+40000*1.12**(-3/12));
});

test('portal license floors and renewal risk apply to realized cohorts',()=>{
 const self=changes=>run('portal',changes).rows[2];
 const chance=66*0.75**10*0.25**2+12*0.75**11*0.25+0.75**12;
 close(self({}).portal.chance,chance);
 close(self({}).invoice,500+50*12*0.75**11*0.25+100*0.75**12);
 close(self({renewal:0,scenario:0}).invoice,500);
 close(self({renewal:100,scenario:100}).portal.chance,1);
 close(self({minimum:0}).invoice,450);
 close(self({committed:1}).npv,-85306.969042);
 close(self({committed:1}).portal.chance,0);
 close(self({committed:1}).npv,self({wage:0}).npv);
});

test('developer thresholds compare the best rival and never credit tickets on new renewals',()=>{
 const dev=changes=>run('portal',{response:1,...changes}).rows[3];
 const {portal,npv}=dev({});
 assert.equal(portal.target,86.67);
 assert.equal(portal.fee,365.64);
 assert.ok(dev({scenario:86.66}).npv<0);
 assert.ok(dev({scenario:86.67}).npv>0);
 const annuity=(start,end)=>Array.from({length:end-start+1},(_,i)=>1.12**(-(start+i)/12)).reduce((a,b)=>a+b);
 close(dev({scenario:100}).npv-npv,3*(4000-8*0.12*80)*annuity(19,36));
 const active=12*annuity(11,18)+9*annuity(19,36);
 assert.ok(npv+active*portal.fee>=0 && npv+active*(portal.fee-0.01)<0);
 assert.deepEqual(dev({scenario:0}).portal,portal);
 assert.equal(dev({developer:5000000}).portal.target,null);
 assert.equal(dev({volume:9}).portal.rival,'Self-service');
 assert.equal(dev({volume:9,developer:0,delay:7}).first,18);
});

test('portal rejects hidden renewal changes and invalid saved scenarios',()=>{
 const store=library(scenarioStorage(),'portal');
 const inputs={...strategyDefaults('portal'),plan:3,planName:'Developer'};
 store.add('Default',inputs);
 for (const change of [{scenario:85},{response:1,scenario:101},{delay:8},{committed:2},
                       {minimum:-1},{volume:0.5},{renewal:0.001},{basic:-1}]) {
  const file=JSON.parse(JSON.stringify(store.backup()));
  Object.assign(file.scenarios[0].values,change);
  assert.throws(()=>store.restore(JSON.stringify(file),()=>true));
 }
 assert.equal(store.items.length,1);
});

test('metering matches fixed rent and six common-offer paths on the same physical load',()=>{
 const [fixed,manual,license,build]=run('metering').rows;
 close(fixed.cash,20112862.092);
 close(fixed.profit,-4887137.908);
 close(fixed.projectNPV,-7662482.51693);
 close(manual.npv,121320.209751);
 close(license.npv,183273.706462);
 close(build.npv,188886.813032);
 assert.deepEqual([manual.payback,license.payback,build.payback],[10,12,16]);
 assert.deepEqual(license.bills.map(b=>b.amount),[96000,158400]);
 close(license.leak,1600);
 close(license.billing,5044);
 const usage=run('metering',{offer:1}).rows;
 assert.deepEqual(usage.map(r=>Math.round(r.npv)),[0,-53061,72678,92841]);
 close(usage[2].leak,2520);
 for (const r of [manual,license,build,...usage]) {
  close(r.cash-fixed.cash,r.delta);
  close(r.profit-fixed.profit,r.delta);
  close(r.projectNPV-fixed.projectNPV,r.npv);
  close(r.low,2294098.73);
 }
});

test('metering floors are per tenant and build delay keeps collecting fixed rent',()=>{
 const compare=changes=>run('metering',changes).rows;
 const even=compare({volume:14000,other:14000});
 close(even[3].npv,-541332.417185);
 close(even[0].cash,compare({})[0].cash);
 close(compare({offer:1,volume:14000,other:14000})[3].npv,92841.186669);
 const late=compare({delay:1});
 close(late[3].npv,177313.517904);
 assert.ok(late[3].npv<late[2].npv);
 close(compare({delay:27})[3].delta,12600-100000);
 close(compare({volume:0,other:0})[1].gross,192000);
 close(compare({offer:1,licenseLoss:100})[2].billing,4000);
 close(compare({manualLoss:0})[1].npv,266637.469496);
});

test('customer choice uses full bills before leakage and retains full costs',()=>{
 const result=run('metering',{offer:2});
 assert.equal(result.label,'Fixed rent');
 const build=result.rows[3];
 assert.deepEqual(build.bills.map(b=>b.plan),['Usage','Fixed']);
 close(build.gross,191820);
 close(build.leak,180);
 close(build.delta,-1533040);
 close(build.npv,-1259290.503611);
 close(build.projectNPV,-8921773.020542);
 const tie=run('metering',{offer:2,volume:15000,other:15000,buildLoss:100}).rows[3];
 assert.deepEqual(tie.bills.map(b=>b.plan),['Fixed','Fixed']);
 close(tie.leak,0);
 close(tie.delta,-184000);
});

test('usage NPV thresholds bracket each rate and capture limit independently',()=>{
 const usage=changes=>run('metering',{offer:1,...changes}).rows;
 for (const [i,key,cents,bp] of [[1,'manualLoss',909,307],[2,'licenseLoss',889,228],[3,'buildLoss',886,187]]) {
  const {price,limit}=usage({})[i];
  assert.equal(price,cents/100);
  assert.equal(limit,bp/100);
  assert.ok(usage({usage:price})[i].npv>=0 && usage({usage:price-0.01})[i].npv<0);
  assert.ok(usage({[key]:limit})[i].npv>=0 && usage({[key]:limit+0.01})[i].npv<0);
 }
 assert.equal(usage({volume:0,other:0})[1].price,null);
 assert.equal(usage({share:100})[2].limit,null);
 assert.equal(usage({rent:0,manual:0,manualOps:0})[1].limit,100);
});

test('saved meter cases enforce capacity, whole hours, billing modes and timing',()=>{
 const store=library(scenarioStorage(),'metering');
 const inputs={...strategyDefaults('metering'),plan:3,planName:'Build'};
 store.add('Meter',inputs);
 for (const change of [{offer:3},{other:23361},{volume:1.25},{floor:23361},{usage:-1},
                       {delay:28},{share:101},{manualLoss:100.01},{buildLoss:0.001}]) {
  const file=JSON.parse(JSON.stringify(store.backup()));
  Object.assign(file.scenarios[0].values,change);
  assert.throws(()=>store.restore(JSON.stringify(file),()=>true));
 }
 assert.equal(store.items.length,1);
});

const schedule=changes=>strategyComparison(engine,book,'scheduling',{...strategyDefaults('scheduling'),...changes},false);

test('scheduling matches the reservation ledger, energy, payback and demand bands',()=>{
 const result=run('scheduling');
 assert.deepEqual(ranges(result),[[0,177,'Dedicated'],[178,1157,'Whole GPU'],[1158,5000,'License']]);
 const [base,whole,license,build]=result.rows;
 close(base.cash,19824305.60175);
 close(base.projectNPV,-7882351.755443);
 close(whole.npv,201357.006447);
 close(license.npv,265262.697567);
 close(build.npv,243920.989932);
 assert.deepEqual(result.rows.map(r=>r.jobs),[0,960,1400,1400]);
 assert.deepEqual(result.rows.map(r=>r.payback),[null,10,11,15]);
 assert.equal(whole.active,4160);
 assert.equal(license.active,3756);
 close(license.energy,576.208547);
 for (const r of result.rows) {
  close(r.low,2294098.73);
  close(r.cash-base.cash,r.delta);
  close(r.profit-base.profit,r.delta);
  close(r.projectNPV-base.projectNPV,r.npv);
 }
});

test('jobs fit whole windows, including the final return minute and partial batches',()=>{
 assert.deepEqual(schedule({windows:1}).rows.map(r=>r.jobs),[0,640,1280,1280]);
 const short=schedule({windows:2});
 assert.equal(short.label,'Dedicated');
 assert.ok(short.rows.every(r=>!r.jobs && !r.active));
 for (const change of [{restore:61},{fractionTime:301}])
  assert.equal(schedule(change).rows[2].jobs,1280);
 assert.equal(schedule({fractionTime:451}).label,'Whole GPU');
 close(schedule({fractionTime:306}).rows[2].npv,233165.442356);
 assert.equal(schedule({volume:3}).rows[2].active,42);
 assert.equal(schedule({volume:0}).rows[2].active,0);
 assert.equal(schedule({slots:4,volume:5}).rows[2].active,42);
 assert.equal(schedule({volume:5000}).rows[2].jobs,1920);
 for (const r of schedule({wholeTime:15,fractionTime:15,volume:5000}).rows)
  assert.ok(r.active<=160*32);
});

test('customer rights and fractional qualification gate backfill before ranking',()=>{
 const denied=schedule({permission:0,license:0,licenseOps:0});
 assert.equal(denied.label,'Dedicated');
 for (const r of denied.rows.slice(1)) {
  assert.equal(r.eligible,false);
  assert.equal(r.jobs,0);
  assert.equal(r.fee,null);
  assert.equal(r.reduction,null);
 }
 const restricted=schedule({qualified:0});
 assert.equal(restricted.label,'Whole GPU');
 assert.deepEqual(restricted.rows.map(r=>r.jobs),[0,960,0,0]);
});

test('scheduler fees and total concession limits bracket dedicated NPV',()=>{
 const rows=schedule({}).rows;
 assert.deepEqual(rows.slice(1).map(r=>r.fee),[2.77,3.66,4.33]);
 assert.deepEqual(rows.slice(1).map(r=>r.reduction),[8868,11682,10742]);
 for (const [i,r] of rows.entries()) {
  if (!i) continue;
  assert.ok(schedule({price:r.fee}).rows[i].npv>=0);
  assert.ok(schedule({price:r.fee-0.01}).rows[i].npv<0);
  assert.ok(schedule({concession:r.reduction}).rows[i].npv>=0);
  assert.ok(schedule({concession:r.reduction+1}).rows[i].npv<0);
  assert.equal(schedule({concession:5000}).rows[i].reduction,r.reduction);
 }
 assert.equal(schedule({price:10000}).rows[2].reduction,120000);
 assert.equal(schedule({price:0}).rows[2].reduction,null);
});

test('saved schedules reject invalid time, permission, concurrency and investment inputs',()=>{
 const store=library(scenarioStorage(),'scheduling');
 store.add('Schedule',{...strategyDefaults('scheduling'),plan:2,planName:'License'});
 for (const change of [{windows:3},{permission:2},{qualified:-1},{restore:0},{volume:0.5},
                        {slots:9},{wholeTime:0},{fractionTime:12.5},{license:-1},{concession:120001}]) {
  const file=JSON.parse(JSON.stringify(store.backup()));
  Object.assign(file.scenarios[0].values,change);
  assert.throws(()=>store.restore(JSON.stringify(file),()=>true));
 }
 assert.equal(store.items.length,1);
});

test('training storage separates waiting time from fixed rent and transfer costs',()=>{
 const rows=run('storage').rows;
 const [direct,cache,parallel]=rows;
 assert.deepEqual(rows.map(r=>[r.stalled,r.cost,r.gained,r.payment]),[
  [162,3116,0,0],[130.5,2820,1008,0],[33.5,6224,4112,0]]);
 close(direct.cash,19715064.72175);
 close(direct.profit,-5284935.27825);
 close(direct.projectNPV,-7970937.6111);
 close(cache.npv,-4943.86178769);
 close(parallel.npv,-117228.834467);
 assert.deepEqual([cache.threshold,parallel.threshold,parallel.vsCache],[0.22,1.26,1.60]);
 assert.deepEqual(run('storage',{bundled:1}).rows.map(r=>r.cost),[3044,2748,6224]);
 assert.throws(()=>run('storage',{bonus:2}),/fixed rent/);
 assert.throws(()=>run('storage',{volume:601}));
 assert.equal(run('storage',{cold:40}).rows[1].threshold,null);
});

test('storage payment rewards only gains and overlap can reverse the ranking',()=>{
 const paid=changes=>run('storage',{response:1,bonus:2,...changes}).rows;
 const [,cache,parallel]=paid();
 assert.deepEqual([cache.delta,parallel.delta,cache.payback,parallel.payback],[52736,95248,14,18]);
 close(cache.npv,40831.07503);
 close(parallel.npv,69503.8443);
 for (const hidden of [19,20,75]) {
  const [,local,shared]=paid({hidden});
  assert.equal(shared.npv>local.npv,hidden===19);
  close(local.npv,cache.npv);
  assert.equal(shared.cost,parallel.cost);
 }
 const shared=paid({hidden:75})[2];
 assert.deepEqual([shared.gained,shared.threshold,shared.vsCache],[1712,3.02,7.03]);
 const slow=paid({objectRate:10,cacheRate:1})[1];
 assert.ok(slow.gained<0);
 assert.equal(slow.payment,0);
});

test('model hosting reproduces both peak schedules and fee floors from the study',()=>{
 const result=run('hosting');
 const rows=result.rows;
 assert.deepEqual(ranges(result),[[0,0,'Combine'],[1,300,'Dedicated']]);
 assert.deepEqual(rows.map(r=>Math.round(r.npv)),[0,388879,491127,532953,458504]);
 assert.deepEqual(rows.slice(1).map(r=>r.payback),[10,9,11,16]);
 const hybrid=rows[3];
 assert.deepEqual([hybrid.cash,hybrid.profit,hybrid.projectNPV,hybrid.low].map(Math.round),
  [20246894,-4753106,-7539730,2294099]);
 close(hybrid.firstMargin,22592.412703125);
 const peak=run('hosting',{volume:1}).rows;
 assert.deepEqual(peak,run('hosting',{volume:300}).rows);
 assert.deepEqual(peak.map(r=>Math.round(r.npv)),[0,388879,-235121,-163618,-179547]);
 assert.deepEqual(rows.slice(2).map(r=>[r.vsWholesale,r.vsDedicated]),[[22376,29997],[21154,29068],[21904,30467]]);
 assert.deepEqual(peak.slice(2).map(r=>[r.vsWholesale,r.vsDedicated]),[[36608,44229],[35330,43244],[35954,44518]]);
 for(const volume of [0,1]) for(const i of [2,3,4]) {
  const offer=run('hosting',{volume}).rows[i];
  for(const [fee,target] of [[offer.vsWholesale,0],[offer.vsDedicated,rows[1].npv]]) {
   assert.ok(run('hosting',{fee,volume}).rows[i].npv>=target);
   assert.ok(run('hosting',{fee:fee-1,volume}).rows[i].npv<target);
  }
 }
});

test('hosting gates throughput and physical isolation before accepting revenue',()=>{
 const slow=run('hosting',{rate:2.9,fee:500000});
 assert.equal(slow.label,'Wholesale');
 for (const r of slow.rows.slice(1)) {
  assert.equal(r.eligible,false);
  assert.equal(r.cash,slow.rows[0].cash);
 }
 assert.equal(run('hosting',{rate:3}).rows[3].nodes,1);
 assert.equal(run('hosting',{volume:1,rate:5.9}).rows[3].nodes,2);
 assert.deepEqual(ranges(run('hosting',{rate:6})),[[0,300,'Combine']]);
 const isolated=run('hosting',{allowed:0,fee:500000});
 assert.equal(isolated.label,'Dedicated');
 assert.ok(isolated.rows.slice(2).every(r=>r.blocked && r.npv===0));
 assert.equal(Math.round(run('hosting',{hybridOps:15000}).rows[3].npv),410107);
 assert.equal(run('hosting',{hybrid:5000000}).label,'License');
 assert.equal(run('hosting',{dedicatedFee:0,fee:0}).label,'Wholesale');
 assert.throws(()=>run('hosting',{volume:301}));
});

test('managed RAG reproduces the dedicated baseline, ingestion timing and traffic bands',()=>{
 const result=run('rag');
 const rows=result.rows;
 assert.deepEqual(ranges(result),[[0,1666332,'License'],[1666333,4700743,'Combine'],
  [4700744,5339214,'Build'],[5339215,6480000,'Hosting only']]);
 assert.deepEqual(rows.map(r=>Math.round(r.npv)),[0,63145,94998,33686]);
 assert.deepEqual(rows.map(r=>Math.round(r.cash)),[20064798,20149108,20198328,20136548]);
 assert.deepEqual(rows.map(r=>Math.round(r.profit)),[-4935202,-4850892,-4801672,-4863452]);
 assert.deepEqual(rows.map(r=>Math.round(r.projectNPV)),[-7683803,-7620659,-7588805,-7650117]);
 assert.deepEqual(rows.slice(1).map(r=>[r.cost,r.payback,r.feeFloor]),[
  [13610,17,7665],[9610,21,6820],[8610,29,8157]]);
 assert.equal(rows[2].initial,3000);
 assert.equal(rows[2].delta,133530);
 const pv=m=>1.12**(-m/12);
 close(rows[2].npv,-90000*pv(6)-3000*pv(9)+8390*Array.from({length:27},(_,i)=>pv(i+10)).reduce((a,b)=>a+b));
});

test('pooled RAG overage is prorated once and fee floors include that revenue',()=>{
 const inputs={overage:1.51};
 const basic=run('rag',inputs);
 assert.deepEqual(ranges(basic),[[0,1666332,'License'],[1666333,5070670,'Combine'],[5070671,6480000,'Build']]);
 assert.equal(basic.rows[2].overage,0);
 close(run('rag',{...inputs,volume:2000001}).rows[2].overage,0.00151);
 const max=run('rag',{...inputs,volume:6480000});
 close(max.rows[2].monthly,8390+4480*0.005);
 for (const [i,r] of max.rows.entries()) {
  if (!i) continue;
  const plan=fee=>run('rag',{...inputs,volume:6480000,fee}).rows[i];
  assert.ok(plan(r.feeFloor).npv>=0);
  assert.ok(plan(r.feeFloor-1).npv<0);
 }
 assert.equal(run('rag',{volume:6480000,allowance:0,overage:100}).rows[2].feeFloor,0);
 assert.equal(run('rag',{volume:0,allowance:0}).rows[1].supplier,5000);
});

test('managed retrieval cost sensitivities and service gates apply to every plan',()=>{
 const small=run('rag',{chunks:5000000,refresh:20}).rows[2];
 assert.equal(small.initial,1500);
 assert.equal(small.refreshCost,300);
 assert.equal(run('rag',{refresh:100}).rows[2].feeFloor,8170);
 assert.equal(run('rag',{support:5000}).rows[2].feeFloor,9320);
 const off=run('rag',{qualified:0});
 assert.deepEqual(ranges(off),[[0,6480000,'Hosting only']]);
 assert.ok(off.rows.slice(1).every(r=>r.eligible===false && r.cash===off.rows[0].cash));
 assert.throws(()=>run('rag',{volume:6480001}));
 assert.throws(()=>run('rag',{overage:-1}));
});

test('a late RAG overage can restore a lead after hosting alone wins',()=>{
 const inputs={allowance:5800000,overage:10};
 const result=run('rag',inputs);
 assert.deepEqual(result.curve.map(point=>point.n),[0,1250000,2000000,5800000,6480000]);
 assert.deepEqual(result.bands.slice(-2).map(b=>b.label),['Hosting only','Build']);
 for(const {start,end,label} of result.bands) {
  for(const volume of [start,Math.floor((start+end)/2),end]) {
   const values={...strategyDefaults('rag'),...inputs,volume};
   assert.equal(strategyComparison(engine,book,'rag',values,false).label,label);
  }
 }
});

test('fine-tuning matches reviewed jobs, funding and fleet economics',()=>{
 const result=run('tuning');
 const rows=result.rows.slice(1);
 assert.deepEqual(ranges(result),[[0,4,'Wholesale'],[5,16,'Combine']]);
 assert.deepEqual(rows.map(r=>Math.round(r.npv)),[155797,222923,161228]);
 assert.deepEqual(rows.map(r=>[r.supplier,r.payback,r.adapterFloor,r.fullFloor]),
  [[9405,14,101,811],[3135,16,91,732],[0,22,100,804]]);
 const r=rows[1];
 assert.deepEqual([r.a,r.f,r.elapsed,r.gpuHours,r.revenue,r.direct],[8,1,1440,5760,62700,13200]);
 assert.deepEqual([r.cash,r.profit,r.projectNPV,r.low,r.delta].map(Math.round),
  [19867887,-5132113,-7849760,2294099,295712]);
 close(r.launchMargin,9957.412703125);
 assert.equal(Math.round(run('tuning',{extraOps:5000}).rows[2].npv),104757);
});

test('fine-tuning uses whole batches, shifts submission windows and reselects orders',()=>{
 const late=changes=>run('tuning',{minutes:361,...changes}).rows[2];
 const r=late();
 assert.deepEqual([r.a,r.f,r.elapsed,r.gpuHours,Math.round(r.npv)],[4,1,1081,4324,-57483]);
 assert.equal(late({window:1441}).a,4);
 const flexible=late({window:1442});
 assert.deepEqual([flexible.a,flexible.elapsed,flexible.gpuHours],[8,1442,5768]);
 close(flexible.npv,run('tuning').rows[2].npv);
 assert.equal(late({fullFee:600}).f,0);
 assert.equal(late({fullFee:601}).f,1);
 assert.equal(run('tuning',{parallel:0}).rows[2].a,2);
 assert.equal(run('tuning',{parallel:1}).rows[2].a,4);
 assert.equal(late({fullMinutes:1460}).fullFloor,null);
 assert.equal(late({volume:0}).adapterFloor,null);
 assert.equal(late({volume:0,full:0}).gpuHours,0);
 assert.equal(late({adapterFee:0,fullFee:0}).revenue,0);
 assert.throws(()=>late({window:1461}));
});

test('fine-tuning thresholds bracket wholesale after dispatch and supplier charges change',()=>{
 for (const minutes of [360,361]) {
  const rows=run('tuning',{minutes}).rows;
  if (minutes===361) assert.deepEqual(rows.slice(1).map(r=>[r.adapterFloor,r.fullFloor]),
   [[165,1190],[151,1132],[169,1204]]);
  for(const i of [1,2,3]) for(const kind of ['adapter','full']) {
   const fee=rows[i][kind+'Floor'];
   const score=price=>run('tuning',{minutes,[kind+'Fee']:price}).rows[i].npv;
   assert.ok(score(fee)>=0 && score(fee-1)<0);
  }
 }
});

test('enterprise identity matches the reviewed contract counts, returns and price floors',()=>{
 const result=run('identity');
 assert.deepEqual(ranges(result),[[0,0,'SSO'],[1,4,'Combine']]);
 const rows=result.rows.slice(1);
 assert.deepEqual(rows.map(r=>r.served),[2,4,4,4]);
 assert.deepEqual(rows.map(r=>r.contracts),[1,2,2,3]);
 assert.deepEqual(rows.map(r=>r.peakNeed),[67000,128000,160000,245000]);
 assert.deepEqual(rows.map(r=>Math.round(r.npv)),[190744,338491,357427,288048]);
 assert.deepEqual(rows.map(r=>Math.round(r.cash)),[19822860,20017546,20051546,19984546]);
 assert.deepEqual(rows.map(r=>Math.round(r.profit)),[-5177140,-4982454,-4948454,-5015454]);
 assert.deepEqual(rows.map(r=>Math.round(r.projectNPV)),[-7881938,-7734191,-7715256,-7784634]);
 assert.deepEqual(rows.map(r=>r.payback),[19,19,19,22]);
 assert.deepEqual(rows.map(r=>r.feeFloor),[33393,34138,33810,35012]);
 assert.deepEqual(rows.slice(1).map(r=>[r.firstVsWholesale,r.firstMarginal,r.firstVsSSO,r.lastMarginal]),
  [[26156,29395,39370,30395],[25344,29895,38558,29895],[30651,29395,43865,29395]]);
});

test('enterprise fee thresholds distinguish adding one award from investing over SSO',()=>{
 const price=(i,delegatedFee)=>run('identity',{volume:1,delegatedFee}).rows[i].npv;
 const base=run('identity',{volume:0}).rows;
 for(const i of [2,3,4]) {
  for(const [key,target] of [['firstMarginal',base[i].npv],['firstVsSSO',base[1].npv],['firstVsWholesale',0]]) {
   const fee=base[i][key];
   assert.ok(price(i,fee)>=target && price(i,fee-1)<target);
  }
 }
 assert.ok(price(3,30000)>base[3].npv && price(3,30000)<base[1].npv);
 assert.equal(run('identity',{volume:1}).rows[2].supplier,5000);
 assert.equal(run('identity').rows[2].supplier,6000);
});

test('proof deadlines, award type, available nodes and ongoing costs constrain enterprise returns',()=>{
 assert.equal(run('identity',{cutoff:10}).label,'Suite');
 assert.equal(run('identity',{cutoff:8}).label,'SSO');
 assert.equal(run('identity',{cutoff:5}).label,'Wholesale');
 assert.equal(run('identity',{combine:10,cutoff:10}).rows[3].served,4);
 const missed=run('identity',{cutoff:10}).rows[3];
 assert.ok(!missed.eligible && !missed.served && missed.launchMargin===-5000);
 assert.equal(missed.firstMarginal,null);
 assert.equal(run('identity',{sso:15}).rows[3].firstVsSSO,null);
 assert.equal(run('identity',{basic:0}).rows[1].served,0);
 assert.equal(run('identity',{capacity:0}).label,'Wholesale');
 assert.equal(run('identity',{capacity:2}).rows[3].firstMarginal,null);
 assert.equal(run('identity',{capacity:2}).label,'SSO');
 assert.equal(run('identity',{capacity:3}).label,'Combine');
 assert.equal(Math.round(run('identity',{basic:0,volume:0}).rows[3].npv),-240476);
 const short=run('identity',{fee:33000}).rows[1];
 assert.ok(short.delta<0 && short.delta+4*3000>0);
 assert.equal(short.payback,null);
 assert.throws(()=>run('identity',{cutoff:15}));
 assert.throws(()=>run('identity',{capacity:5}));
});

const fleetSchedule=(changes={},inputs={})=>schedulingPortfolio(engine,book,
 {...strategyDefaults('scheduling'),...changes},{demand:31,spares:0,rate:3,...inputs});

test('hourly overflow changes the scheduling baseline without changing the legacy comparison',()=>{
 const x=fleetSchedule();
 assert.deepEqual([x.eligible,x.sold,x.restore],[4800,3600,240]);
 close(x.power,3840*15*.65*1.25*.1007/8);
 close(x.margin,10210.905);
 const weight=Array.from({length:28},(_,i)=>1.12**(-(i+9)/12)).reduce((a,b)=>a+b);
 const license=x.options.find(r=>r.name==='License');
 close(license.npv,265262.697566608);
 close(license.added,license.npv-weight*10210.905);
 close(schedule({}).rows[2].npv,license.npv);
 assert.deepEqual(x.leaders,['License']);
 const spare=fleetSchedule({},{spares:1});
 assert.equal(spare.sold,4800);
 assert.deepEqual(spare.leaders,['Hourly']);
 const short=fleetSchedule({windows:2});
 assert.deepEqual([short.eligible,short.sold,short.restore],[3840,2880,960]);
 assert.deepEqual(short.options.map(r=>r.name),['Idle','Hourly']);
 close(short.margin,8050.905);
});

test('no reuse without consent, no sale of held nodes or unfinished hours',()=>{
 for (const v of [{permission:0},{restore:960}]) {
  const x=fleetSchedule(v);
  assert.deepEqual([x.eligible,x.sold,x.restore,x.displaced],[0,0,0,0]);
  assert.deepEqual(x.leaders,['Idle']);
 }
 assert.equal(fleetSchedule({restore:61}).sold,14*10*24);
 assert.equal(fleetSchedule({},{demand:28}).sold,0);
 assert.equal(fleetSchedule({},{spares:28,demand:64}).sold,4800);
 const poor=fleetSchedule({concession:11000});
 assert.equal(poor.displaced,0);
 assert.equal(poor.baseline,'Idle');
 const cut=fleetSchedule({concession:500});
 close(cut.margin,9710.905);
 close(cut.options[3].added,fleetSchedule().options[3].added);
 assert.ok(!fleetSchedule({qualified:0}).options.some(r=>r.name==='License'));
 for (const bad of [{rate:0.001},{rate:NaN},{demand:31.5},{spares:29}])
  assert.throws(()=>fleetSchedule({},bad));
});

test('a blocked study leaves other study libraries independent and its current plan recoverable',async()=>{
 const {withScenarioLock,scenarioDraft}=require('../web/scenarios');
 const storage=scenarioStorage();
 const blocked='strategy-v1-network-'+book.version+'-model';
 const locks={request:async(name,options,run)=>run(name===blocked?null:{name})};
 const open=id=>strategyLibrary(storage,engine,book,'model',id,(key,write)=>withScenarioLock(key,write,locks));
 const first=open('network'),second=open('setup');
 const values=handoffs(12);
 await assert.rejects(first.add('Trial',values),/another tab/);
 assert.deepEqual(first.items,[]);
 const plan=strategyComparison(engine,book,'setup',strategyDefaults('setup'),false).rows[0].name;
 assert.equal(await second.add('Other',{...strategyDefaults('setup'),plan:0,planName:plan}),0);
 const file=scenarioDraft(blocked,'Current inputs',values,()=>{});
 const recovered=library(storage);
 recovered.restore(JSON.stringify(file),()=>true);
 assert.deepEqual(recovered.items,[{name:'Recovered inputs',values}]);
 assert.deepEqual(library(storage,'setup').items,second.items);
});
