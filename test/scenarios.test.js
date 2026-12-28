const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../economy/model');
const {book} = require('../scripts/catalog');
const {scenarioKey,scenarioBook,evaluateSavedBid} = require('../web/scenarios');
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
