const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../economy/model');
const {book} = require('../scripts/catalog');
const {scenarioKey,scenarioBook:createBook,evaluateSavedBid,withScenarioLock,scenarioDraft} = require('../web/scenarios');
// The in-memory store is single-writer. Exercise browser locks separately below.
const scenarioBook=(storage,key,validate)=>createBook(storage,key,validate,undefined,(_,write)=>write());
const key = scenarioKey(book,'model');
const evaluate = x=>evaluateSavedBid(engine,book,x);
const base = {
  bidNetwork:'sx',bidService:'wholesale',riskSide:'B',riskMonths:2,riskChance:50,
  lateCredit:0,creditTiming:'launch',refundPercent:100,
  Aprice:600000,Aincluded:false,Afreight:2500,Asite:0,Asupport:0,Adeposit:100,Aslip:0,
  Bprice:565000,Bincluded:true,Bfreight:2500,Bsite:0,Bsupport:0,Bdeposit:100,Bslip:0
};
const close = (x,y)=>assert.ok(Math.abs(x-y)<0.00001,x+' vs '+y);
function store() {
  const data = new Map();
  return {getItem:k=>data.get(k) ?? null,setItem:(k,v)=>data.set(k,v)};
}

test('save, duplicate, change credit and reopen without persisting derived numbers',()=>{
  const storage = store(), library = scenarioBook(storage,key,evaluate);
  library.add('  Base  ',base);
  const id = library.copy(0);
  library.update(id,{...base,lateCredit:11000});
  const reopened = scenarioBook(storage,key,evaluate);
  assert.deepEqual(reopened.items.map(x=>x.name),['Base','Base copy 1']);
  assert.deepEqual(reopened.items[0],{name:'Base',values:base});
  const [x,y] = reopened.items.map(item=>evaluate(item.values));
  const credit = 32*11000/1.12**(5/12);
  assert.deepEqual(x.a,y.a);
  assert.deepEqual(x.summary.schedule,y.summary.schedule);
  close(y.summary.expected.best-x.summary.expected.best,credit/2);
  close(y.summary.confirmed.best-x.summary.confirmed.best,credit);
  close(y.b.cash-x.b.cash,176000);
  close(y.b.profit-x.b.profit,176000);
  assert.equal(x.summary.expected.winner,'Offer B');
  assert.equal(y.summary.confirmed.winner,'Wait for B');
  reopened.remove(1);
  assert.deepEqual(scenarioBook(storage,key,evaluate).items,[{name:'Base',values:base}]);
});

test('edition, engine and simulator storage are isolated and names do not overwrite',()=>{
  const storage = store();
  storage.setItem('economics-'+book.version+'-model','game');
  const library = scenarioBook(storage,key,evaluate);
  library.add('Test',base);
  for (const name of ['','  ','x'.repeat(61),' test ','Current inputs']) assert.throws(()=>library.add(name,base));
  assert.equal(library.items.length,1);
  for (const k of [scenarioKey(book,'new'),scenarioKey({version:'new'},'model')])
    assert.deepEqual(scenarioBook(storage,k,evaluate).items,[]);
  assert.equal(storage.getItem('economics-'+book.version+'-model'),'game');
});

test('failed writes, corrupt data and stale tabs cannot erase prior saves',()=>{
  const storage = store();
  const first = scenarioBook(storage,key,evaluate), second = scenarioBook(storage,key,evaluate);
  first.add('One',base);
  assert.throws(()=>second.add('Two',base),/another tab/);
  const prior = storage.getItem(key);
  storage.setItem = ()=>{throw Error('full');};
  assert.throws(()=>first.remove(0),/full/);
  assert.equal(first.items.length,1);
  assert.equal(storage.getItem(key),prior);
  for (const invalid of ['{','null','{}','[{"name":"x","values":{}}]']) {
    const broken = store();
    broken.setItem(key,invalid);
    assert.throws(()=>scenarioBook(broken,key,evaluate));
    assert.equal(broken.getItem(key),invalid);
  }
});

test('invalid settings rejected, unavailable cancellation and changed risk side handled',()=>{
  for (const patch of [{Bprice:0},{riskChance:101},{riskMonths:0},{refundPercent:NaN},{Bdeposit:undefined},
    {bidService:'other'},{bidNetwork:'unknown'},{Aincluded:null},{creditTiming:null},{lateCredit:-1}])
    assert.throws(()=>evaluate({...base,...patch}));
  const result = evaluate({...base,riskSide:'A',Bslip:10});
  assert.equal(result.summary.confirmed,undefined);
  assert.ok(result.a.npv<evaluate({...base,riskSide:'A',Bslip:10,riskChance:0}).a.npv);
  close(result.b.npv,evaluate({...base,riskSide:'A',Bslip:10,riskChance:0}).b.npv);
});

test('selected and full JSON backups round-trip inputs and recalculate the decision',()=>{
  const source = scenarioBook(store(),key,evaluate);
  source.add('Base',base);
  source.add('Late risk',{...base,riskChance:90});
  assert.deepEqual(source.backup(1),{format:key,scenarios:[source.items[1]]});
  const json = JSON.stringify(source.backup());
  const storage = store();
  const target = scenarioBook(storage,key,evaluate);
  assert.deepEqual(target.restore(json,()=>true),{added:2,renamed:0,skipped:0,index:0});
  const saved = scenarioBook(storage,key,evaluate).items;
  assert.deepEqual(saved,source.items);
  const [x,y] = saved.map(item=>evaluate(item.values));
  assert.equal(x.summary.expected.winner,'Offer B');
  assert.equal(y.summary.expected.winner,'Offer A');
  close(x.summary.expected.best-y.summary.expected.best,453801.06379555);
  close(y.b.cash,19407356.4135);
  close(y.b.profit,-5592643.5865);
  close(y.b.npv,-8249860.3885587165);
  assert.deepEqual(x.summary.schedule,y.summary.schedule);
  assert.deepEqual(x.summary.confirmed,y.summary.confirmed);
});

test('restore preserves conflicts, skips identical saves and supports cancellation',()=>{
  const library = scenarioBook(store(),key,evaluate);
  library.add('Base',base);
  const json = JSON.stringify({format:key,scenarios:[
    {name:'Base',values:base},{name:'base',values:{...base,lateCredit:100}}
  ]});
  assert.equal(library.restore(json,()=>false),null);
  assert.equal(library.items.length,1);
  assert.deepEqual(library.restore(json,()=>true),{added:1,renamed:1,skipped:1,index:1});
  assert.deepEqual(library.items[0],{name:'Base',values:base});
  assert.equal(library.items[1].name,'base copy 1');
  assert.equal(library.restore(json,()=>assert.fail('already imported')).skipped,2);
});

test('an invalid, incompatible or incomplete file never commits even the first valid item',()=>{
  const storage = store(), library = scenarioBook(storage,key,evaluate);
  library.add('Existing',base);
  const before = storage.getItem(key);
  const file = {format:key,scenarios:[{name:'New',values:base}]};
  const invalid = [
    {name:'',values:base},{name:'Current inputs',values:base},
    {name:'Wrong type',values:{...base,riskChance:'50'}},
    {name:'Partial',values:{...base,Asite:undefined}},
    {name:'Unknown',values:{...base,npv:45}},
    {name:'Invalid',values:{...base,Bdeposit:101}},
    {name:'Extra',values:base,cash:1}
  ];
  for (const value of [null,{},[],{...file,format:key+'x'},{...file,scenarios:[]},
    ...invalid.map(item=>({...file,scenarios:[...file.scenarios,item]}))]) {
    assert.throws(()=>library.restore(JSON.stringify(value),()=>true));
    assert.equal(storage.getItem(key),before);
    assert.equal(library.items.length,1);
  }
  assert.throws(()=>library.restore('{',()=>true));
  storage.setItem = ()=>{throw Error('quota');};
  assert.throws(()=>library.restore(JSON.stringify(file),()=>true),/quota/);
  assert.equal(library.items.length,1);
  assert.equal(storage.getItem(key),before);
});

test('only the decimal correction can reopen compatible inputs without replacing originals',()=>{
  const {priorInputKey}=require('../web/scenarios');
  const id=require('node:crypto').createHash('sha256').update(require('node:fs').readFileSync(require.resolve('../economy/model'))).digest('hex');
  const old='5ed20dfc4dfe8343da874d6ec09cdc5b3f31359c8b874dbbe74aa59638f4c9c2';
  const now=scenarioKey(book,id),prior=scenarioKey(book,old);
  assert.equal(priorInputKey(now),prior);
  assert.equal(priorInputKey('economics-'+book.version+'-'+id),'economics-'+book.version+'-'+old);
  assert.equal(priorInputKey('strategy-v1-network-'+book.version+'-'+id),'strategy-v1-network-'+book.version+'-'+old);
  assert.equal(priorInputKey(scenarioKey({version:'later'},id)),null);
  assert.equal(priorInputKey(scenarioKey(book,'another')),null);
  const storage=store(),previous=scenarioBook(storage,prior,evaluate);
  previous.add('Prior',base);
  const original=storage.getItem(prior);
  const current=scenarioBook(storage,now,evaluate);
  assert.deepEqual(current.items,previous.items);
  assert.equal(storage.getItem(now),null);
  current.remove(0);
  assert.equal(storage.getItem(prior),original);
  assert.deepEqual(scenarioBook(storage,now,evaluate).items,[]);
  current.restore(JSON.stringify(previous.backup()),()=>true);
  assert.deepEqual(current.items,previous.items);
  assert.equal(current.backup().format,now);
  const stale=store(),opened=scenarioBook(stale,now,evaluate);
  stale.setItem(prior,original);
  assert.throws(()=>opened.add('Stale',base),/another tab/);
});

test('a competing writer cannot acknowledge any library change while the first holds the lock',async()=>{
  const storage=store(), initial=scenarioBook(storage,key,evaluate);
  initial.add('Alpha',base);
  const original=storage.getItem(key);
  let release;
  const locks={request:async(name,options,run)=>{
    assert.equal(name,key);
    assert.deepEqual(options,{ifAvailable:true});
    if (release) return run(null);
    await new Promise(resolve=>{release=resolve;});
    return run({name});
  }};
  const open=()=>createBook(storage,key,evaluate,undefined,(key,write)=>withScenarioLock(key,write,locks));
  const a=open(),b=open();
  const pending=a.add('Beta',base);
  const draft=scenarioDraft(key,'Delta',{...base,Aprice:610000},evaluate);
  for (const action of [
    ()=>b.add('Gamma',base),()=>b.copy(0),()=>b.remove(0),
    ()=>b.update(0,{...base,Aprice:620000}),()=>b.restore(JSON.stringify(draft),()=>true)
  ]) {
    await assert.rejects(action(),/another tab/);
    assert.equal(storage.getItem(key),original);
    assert.deepEqual(b.items,initial.items);
  }
  release();
  assert.equal(await pending,1);
  assert.deepEqual(open().items.map(s=>s.name),['Alpha','Beta']);
  assert.throws(()=>b.backup(),/another tab/);
  assert.deepEqual(b.localCopy().scenarios,initial.items);
  const recovered=scenarioBook(storage,key,evaluate);
  assert.equal(recovered.restore(JSON.stringify(draft),()=>true).added,1);
  assert.equal(recovered.items[2].values.Aprice,610000);
});

test('approval precedes lock acquisition and both prior and destination are checked inside it',async()=>{
  const {priorInputKey}=require('../web/scenarios');
  const now=scenarioKey(book,'e235bc3c31c8f8baaa5f4ef6d6f24e51512d48a3f8af18717196e65294fe2180');
  const prior=priorInputKey(now);
  for (const changed of [prior,now]) {
    const storage=store(), old=scenarioBook(storage,prior,evaluate);
    old.add('Alpha',base);
    const original=storage.getItem(prior);
    let approved=false;
    const library=createBook(storage,now,evaluate,undefined,async(name,write)=>{
      assert.equal(name,now);
      assert.ok(approved);
      storage.setItem(changed,'[]');
      return write();
    });
    const file=JSON.stringify(scenarioDraft(now,'Beta',base,evaluate));
    assert.equal(library.restore(file,()=>false),null);
    await assert.rejects(library.restore(file,()=>{approved=true;return true;}),/another tab/);
    assert.equal(storage.getItem(prior),changed===prior?'[]':original);
    assert.equal(storage.getItem(now),changed===now?'[]':null);
    assert.equal(library.items.length,1);
  }
});

test('missing locks, rejected storage and failed readback never report a successful mutation',async()=>{
  const storage=store();
  const guard=(key,write)=>withScenarioLock(key,write,{request:async(name,options,run)=>run({name})});
  const library=createBook(storage,key,evaluate,undefined,guard);
  assert.throws(()=>withScenarioLock(key,()=>assert.fail(),null),/unavailable/);
  storage.setItem=()=>{throw new DOMException('Full','QuotaExceededError');};
  await assert.rejects(library.add('Missing',base),{name:'QuotaExceededError'});
  storage.setItem=()=>{};
  await assert.rejects(library.add('Dropped',base),/another tab/);
  assert.deepEqual(library.items,[]);
});
