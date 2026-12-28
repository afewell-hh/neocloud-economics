const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../economy/model');
const {book}=require('../scripts/catalog');
const {simulatorSave,priorInputKey}=require('../web/scenarios');
const key='economics-'+book.version+'-e235bc3c31c8f8baaa5f4ef6d6f24e51512d48a3f8af18717196e65294fe2180';
const prior=priorInputKey(key);
const plan={v:{server:610000},f:null,m:0,kind:'wholesale',d:0};
const rent={...plan,f:'sx',m:3};
function fixture() {
  const records=new Map();
  const storage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)};
  const locks={request:(name,options,write)=>{assert.equal(name,key);return write({name});}};
  const open=()=>simulatorSave(engine,book,key,()=>storage,()=>locks);
  return {records,storage,locks,open};
}
test('a stale planning tab cannot replace first rent, even without a storage event',async()=>{
  const {open,records}=fixture();
  const a=open(),b=open();
  assert.equal(await a.save(plan),true);
  assert.equal(await a.save(rent),true);
  assert.equal(await b.save(plan),false);
  assert.equal(b.status,'conflict');
  assert.deepEqual(open().state,rent);
  const c=open();
  records.delete(key);
  assert.equal(await c.save(plan),false);
  assert.equal(records.size,0);
});
test('recheck inside the lock, including a change before the callback',async()=>{
  const {locks,records,open}=fixture();
  locks.request=(name,options,write)=>Promise.resolve().then(()=>write({name}));
  const pending=open().save(plan);
  records.set(key,JSON.stringify(rent));
  assert.equal(await pending,false);
  assert.deepEqual(open().state,rent);
});
test('a busy lock refuses the edit even if this tab still sees the prior record',async()=>{
  const {records,locks,open}=fixture();
  records.set(prior,JSON.stringify(rent));
  const tab=open();
  locks.request=(name,options,write)=>{
    assert.equal(name,key);
    assert.deepEqual(options,{ifAvailable:true});
    return write(null);
  };
  assert.equal(await tab.save({...rent,m:4}),false);
  assert.equal(tab.status,'conflict');
  assert.equal(tab.state.m,3);
  assert.deepEqual([...records],[[prior,JSON.stringify(rent)]]);
});
test('prior input changes and current-key creation invalidate fallback tabs',async()=>{
  const {records,open}=fixture();
  records.set(prior,JSON.stringify(plan));
  const a=open();
  assert.deepEqual(a.state,plan);
  records.set(prior,JSON.stringify(rent));
  assert.equal(await a.save(plan),false);
  const b=open(),c=open();
  const managed={...rent,kind:'buy',d:3};
  assert.equal(await b.save(managed),true);
  assert.equal(await c.save(plan),false);
  assert.deepEqual(open().state,managed);
  assert.equal(records.get(prior),JSON.stringify(rent));
});
test('unknown, malformed and impossible saves remain available for download and untouched',async()=>{
  for(const k of [prior,key])for(const raw of ['', 'null','{',...[
    {},{...plan,extra:1},{...plan,v:{unknown:1}},{...plan,v:[]},{...plan,v:{server:-1}},
    {...rent,f:'missing'},{...rent,m:37},{...plan,m:1},{...rent,kind:'other'},
    {...rent,d:3},{...rent,kind:'build',d:4},{...rent,kind:'buy',d:1}
  ].map(x=>JSON.stringify(x))]){
    const {records,open}=fixture();
    records.set(k,raw);
    const tab=open();
    assert.equal(tab.status,'unreadable',raw);
    assert.deepEqual(tab.backup,{source:k,raw});
    assert.equal(await tab.save(plan),true);
    assert.deepEqual([...records],[[k,raw]]);
  }
});
test('read, lock and quota failures leave the last save intact and allow temporary forecasts',async()=>{
  for(const failure of ['read','lock','quota','later']){
    const {records,storage,locks,open}=fixture();
    records.set(key,JSON.stringify(plan));
    const fail=()=>{throw Error('unavailable');};
    if(failure==='read')storage.getItem=fail;
    if(failure==='quota')storage.setItem=fail;
    if(failure==='lock')locks.request=()=>Promise.reject(Error('denied'));
    const tab=open();
    if(failure==='later')storage.getItem=fail;
    assert.equal(await tab.save(rent),true);
    assert.equal(tab.status,'temporary');
    assert.equal(records.get(key),JSON.stringify(plan));
  }
});

test('compare only IT capacity on the earlier inputs, in both directions and at a real shortfall',()=>{
  for(const [extra,capacity,oldDemand,oldFits,exact,fits] of [
    [60.00000000000001,540,540,true,'540.00000000000001',false],
    [64.18,544.18,544.1800000000001,false,'544.18',true],
    [64.18,544.17,544.1800000000001,false,'544.18',false]
  ]){
    const {records,open}=fixture();
    const input={...(oldFits?rent:plan),v:{extra,capacity}};
    const raw=JSON.stringify(input);
    records.set(prior,raw);
    const tab=open();
    assert.deepEqual(tab.earlier,{
      backup:{source:prior,raw},oldDemand,oldFits,current:{exact,fits},reserved:capacity
    });
    assert.deepEqual(tab.state,input);
    assert.deepEqual([...records],[[prior,raw]]);
  }
});

test('earlier record remains recoverable after saving and reopening a different current scenario',async()=>{
  const {records,open}=fixture();
  const raw=JSON.stringify({...rent,v:{extra:60.00000000000001,capacity:540}});
  records.set(prior,raw);
  const tab=open();
  const original=tab.earlier;
  assert.equal(tab.backup.source,prior);
  assert.equal(await tab.save(plan),true);
  assert.equal(tab.backup.source,key);
  assert.deepEqual(tab.earlier.backup,{source:prior,raw});
  const reopened=open();
  assert.deepEqual(reopened.state,plan);
  assert.deepEqual(reopened.earlier,original);
  assert.equal(records.get(prior),raw);
});

test('no comparison for missing, invalid or unrecognized inputs and no alias for a future model',()=>{
  const {records,open,storage,locks}=fixture();
  assert.equal(open().earlier,null);
  records.set(key,JSON.stringify(plan));
  assert.equal(open().earlier,null);
  const raw=JSON.stringify({...plan,v:{unknown:1}});
  records.set(prior,raw);
  assert.deepEqual(open().earlier,{backup:{source:prior,raw}});
  records.delete(key);
  assert.equal(open().earlier,null);
  records.set(prior,JSON.stringify(rent));
  const future=simulatorSave(engine,book,key+'-future',()=>storage,()=>locks);
  assert.equal(future.earlier,null);
  assert.equal(future.state.f,null);
  assert.deepEqual([...records.keys()],[prior]);
});
