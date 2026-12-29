const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const {book} = require('../scripts/catalog');
const {compareServices,powerPoints,licenseFloor} = require('../web/services');
const {library,changes,zeroPrice} = require('../web/decisions');
const points = powerPoints(require('../history/eia/backfill.json'));
const lib = library(E,book,'engine',points);
const settings = {fabric:'sx',rate:8.71,share:95,gap:false};
const nv = lib.make({...settings,region:'nv',point:points.find(p=>p.publishedOn==='2025-11-25' && p.period==='2025-09')});

test('licensed rate floors bracket the hurdle at adjacent cents across the Nevada revision',()=>{
  const revised = lib.revision(nv);
  for (const [c,root,rate,average] of [[nv,8.70624757,8.71,7.839],[revised,8.71235338,8.72,7.848]]) {
    const floor = licenseFloor(E,book,c);
    assert.equal(floor.status,'ok');
    assert.equal(floor.rate,rate);
    assert.ok(Math.abs(floor.exact-root)<1e-8);
    assert.ok(Math.abs(floor.average-average)<1e-8);
    const at = rate => lib.run({...c,rate},compareServices)[1];
    assert.ok(at(rate).npv>=0 && at(rate).feasible);
    assert.ok(at(rate-0.01).npv<0);
  }
  assert.deepEqual(lib.read(nv),nv);
});

test('no licensing floor for unsupported demand, out-of-range prices or failed funding',()=>{
  for (const edit of [{share:0},{gap:true},{ramp:{opening:75,months:6}},{power:null}]) {
    assert.equal(licenseFloor(E,book,{...nv,...edit}).status,'unsupported');
  }
  const change = (id,edit)=>({...book,inputs:book.inputs.map(x=>x.id===id?{...x,...edit}:x)});
  assert.equal(licenseFloor(E,change('premium',{max:8.70,value:8.70}),nv).status,'range');
  assert.equal(licenseFloor(E,change('premium',{min:9}),nv).status,'range');
  assert.equal(licenseFloor(E,change('budget',{value:20000000}),nv).status,'funding');
  assert.equal(licenseFloor(E,change('capacity',{value:500}),nv).status,'funding');
});

test('saved cases replay by source identity even if array order changes',()=>{
  const other = library(E,book,'engine',[...points].reverse());
  for (const fabric of Object.keys(E.fabrics)) for (const gap of [true,false]) {
    for (const region of ['nv','tx','']) {
      const c = lib.make({...settings,fabric,gap,region,point:region && points[0]});
      const file = JSON.stringify(c);
      const restored = other.read(JSON.parse(file));
      assert.deepEqual(restored,c);
      assert.deepEqual(other.run(restored,compareServices),lib.run(c,compareServices));
    }
  }
});

test('missing or changed evidence and mismatched releases never silently use defaults',()=>{
  for (const bad of [null,{}, {...nv,engine:'older'},{...nv,snapshot:'older'},{...nv,format:2},
    {...nv,rate:0.001},{...nv,share:101},{...nv,share:75.2},{...nv,gap:1},{...nv,fabric:'unknown'},
    {...nv,power:{...nv.power,region:'xyz'}},{...nv,power:{...nv.power,usdPerKWh:0.1}},
    {...nv,power:{...nv.power,quality:'final'}},{...nv,power:undefined}]) {
    assert.throws(()=>lib.read(bad));
  }
  assert.throws(()=>library(E,book,'engine',[]).read(nv));
  assert.deepEqual(lib.read({...nv,npv:20000000}),nv);
});

test('only a later publication for the same state, month and unchanged terms counts as a revision',()=>{
  const final = lib.revision(nv);
  assert.equal(final.power.issued,'2026-11-24');
  assert.equal(final.power.quality,'final');
  assert.equal(nv.power.issued,'2025-11-25');
  assert.deepEqual(changes(nv,final),{fields:['power'],revised:true});
  assert.equal(lib.revision(final),null);
  assert.equal(lib.revision(lib.make(settings)),null);
  const tx = lib.make({...settings,region:'tx',point:lib.locate(nv.power)});
  assert.equal(lib.revision(tx).power.region,'tx');
  assert.equal(changes(final,nv).revised,false);
  for (const other of [lib.make(settings),lib.revision(tx),{...final,rate:9},{...final,share:75},
      {...final,fabric:'oc'},{...final,gap:true},lib.make({...settings,region:'nv',point:points[0]})]) {
    assert.equal(changes(nv,other).revised,false);
  }
});

test('a small power revision can move a project below target while the same path leads',()=>{
  const final = lib.revision(nv);
  const [a,b] = [nv,final].map(c=>lib.run(c,compareServices));
  for (const paths of [a,b]) {
    assert.equal(Math.max(...paths.map(p=>p.npv)),paths[1].npv);
    assert.equal(paths[1].feasible,true);
  }
  assert.equal(a[1].npv.toFixed(2),'15397.72');
  assert.equal(b[1].npv.toFixed(2),'-9656.85');
  const price = zeroPrice(nv.power.usdPerKWh,a[1].npv,final.power.usdPerKWh,b[1].npv);
  assert.ok(price>0.0983 && price<0.1001);
  const p = E.params(book,{premium:8.71,managedFill:95,energy:price});
  const replay = E.project(p,'sx','buy',p.sxDelay+1);
  assert.ok(Math.abs(replay.npv)<0.00001);
  const kWhPV = replay.rows.reduce((v,r)=>v+r.kw*E.hours/(1+p.hurdle/100)**(r.m/12),0);
  assert.ok(Math.abs(a[1].npv-b[1].npv-kWhPV*0.0018)<0.00001);
  assert.equal(zeroPrice(1,10,2,5),null);
});

test('other editions are export-only and retain original text without resolving current evidence',()=>{
  const data = {};
  const raw = c => '  '+JSON.stringify(c,null,2)+'\n';
  const put = (c,id) => { data['neocloud.services.v1.'+c.snapshot+'.'+c.engine+'/'+id] = raw(c); };
  put(nv,'current');
  const oldCatalog = {...nv,snapshot:'2025-01-01.1',power:{...nv.power,usdPerKWh:0.12}};
  const oldModel = {...nv,engine:'prior-model'};
  put(oldCatalog,'catalog');
  put(oldModel,'model');
  const before = {...data};
  const saved = lib.saved({...data,getItem:key=>data[key]});
  assert.deepEqual(saved.current,[nv]);
  assert.equal(saved.unreadable,0);
  assert.equal(saved.archived.length,2);
  for (const c of [oldCatalog,oldModel]) {
    const item = saved.archived.find(a=>a.snapshot===c.snapshot && a.model===c.engine);
    assert.equal(item.raw,raw(c));
    assert.throws(()=>lib.read(JSON.parse(item.raw)),/original catalog and model/);
  }
  assert.deepEqual(data,before);
});

test('corrupt saves and mismatched keys cannot hide valid decisions or bypass edition checks',()=>{
  const data = {
    unrelated:'other app',
    [lib.key+'/valid']:JSON.stringify(nv),
    [lib.key+'/corrupt']:'{',
    [lib.key+'/changed']:JSON.stringify({...nv,power:{...nv.power,usdPerKWh:1}}),
    [lib.key+'/foreign']:JSON.stringify({...nv,engine:'older'}),
    [lib.key+'2/wrong']:JSON.stringify(nv),
    [lib.key+'2/broken']:'null'
  };
  assert.deepEqual(lib.saved({...data,getItem:key=>data[key]}),{current:[nv],archived:[],unreadable:5});
  const partial = lib.saved({...data,[lib.key+'/blocked']:'',getItem(key){
    if (key.endsWith('/blocked')) throw Error('Read failed');
    return data[key];
  }});
  assert.deepEqual(partial,{current:[nv],archived:[],unreadable:6});
});

const earlierEngine='5ed20dfc4dfe8343da874d6ec09cdc5b3f31359c8b874dbbe74aa59638f4c9c2';
const correctedEngine='e235bc3c31c8f8baaa5f4ef6d6f24e51512d48a3f8af18717196e65294fe2180';
function archived(changes) {
  const c={...nv,engine:earlierEngine,...changes};
  const raw=' '+JSON.stringify(c)+'\n';
  const key='neocloud.services.v1.'+c.snapshot+'.'+c.engine+'/example';
  const result=lib.saved({[key]:raw,getItem:id=>id===key?raw:null});
  assert.equal(result.current.length,0);
  assert.equal(result.archived.length,1);
  assert.equal(result.archived[0].raw,raw);
  assert.throws(()=>lib.read(c),/original catalog/);
  return result.archived[0];
}

test('archive labels distinguish the original and revised electricity observations',()=>{
  const final=lib.revision(nv).power;
  assert.equal(archived({}).electricity,'Nevada · 2025-09 · preliminary · 9.83¢/kWh · issued 2025-11-25');
  assert.equal(archived({power:final}).electricity,'Nevada · 2025-09 · final · 10.01¢/kWh · issued 2026-11-24');
  assert.match(archived({power:{...final,region:'tx',usdPerKWh:0.06559999999999999}}).electricity,/Texas .*6\.56¢/);
  assert.equal(archived({power:null}).electricity,'Catalog electricity price');
  assert.equal(archived({power:undefined}).electricity,'Electricity details unavailable');
  const partial=archived({power:{region:'nv',issued:'2025-02-30',period:'2025-13',quality:'<b>',usdPerKWh:'0.12'}});
  assert.equal(partial.electricity,'Nevada · Month unknown · Status unknown · Price unknown · Issue date unknown');
});

test('only exact catalog, engine and supported format combinations suggest a tested source',()=>{
  for (const [engine,commit] of [
    [earlierEngine,'2c2e1a56f3bb8446a9ae44ce0f84d41718946c77'],
    [correctedEngine,'3f78b4170d428304d31512b76b3cc4dfb703e9c3']
  ]) {
    for (const format of [1,2,3,4,5]) {
      const row=archived({engine,format});
      assert.equal(row.format,format);
      assert.equal(row.revision,'https://github.com/afewell-hh/neocloud-economics/tree/'+commit);
    }
  }
  for (const changes of [{snapshot:'unknown'},{engine:earlierEngine.slice(0,8)},
    {engine:'constructor'},{engine:'<a href="other">'},{format:0},{format:6}])
    assert.equal(archived(changes).revision,undefined);
});
