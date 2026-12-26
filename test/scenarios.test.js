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
