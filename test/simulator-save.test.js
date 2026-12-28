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
