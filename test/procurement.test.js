const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const {book} = require('../scripts/catalog');
const {compareProcurement} = require('../web/procurement');

const a = {price:600000,included:false,freight:2500,site:0,support:0};
const b = {...a,price:565000,included:true};
const compare = (first,second)=>compareProcurement(E,book,'sx','wholesale',first,second);
const close = (x,y)=>assert.ok(Math.abs(x-y)<0.00001,x+' vs '+y);

test('delivered offer matches the 32-node sensitivity on all nine unchanged paths',()=>{
  const p = E.params(book);
  for (const fabric of Object.keys(E.fabrics)) for (const service of ['wholesale','buy','build']) {
    const {first,second,change,perNode,lead} = compareProcurement(E,book,fabric,service,a,b);
    assert.deepEqual(first,E.project(p,fabric,service,p[fabric+'Delay']+1));
    assert.equal(lead,'B');
    assert.equal(first.q.capex-second.q.capex,1200000);
    assert.equal(first.q.repairs-second.q.repairs,1400);
    close(second.cash-first.cash,1250400);
    close(second.profit-first.profit,1250400);
    close(change,1242524.655753694);
    close(perNode,38828.8954923);
    assert.ok(second.npv<0 && second.feasible);
  }
  assert.deepEqual(E.params(book),p);
});

test('freight applies once, site costs leave parts unchanged, net prices get no second discount',()=>{
  assert.equal(compare(a,{...b,freight:9000}).change,compare(a,b).change);
  const separate = compare(a,{...b,included:false});
  close(separate.change,1162524.655753694);
  assert.equal(separate.second.q.repairs,compare(a,b).second.q.repairs);
  close(compare(a,{...b,site:2500}).change,separate.change);
  const discounted = {...book,inputs:book.inputs.map(x=>x.id==='discount'?{...x,value:10}:x)};
  assert.equal(compareProcurement(E,discounted,'sx','wholesale',a,b).second.q.servers,565000*32);
});

test('monthly support from month one and separate site costs have distinct parity thresholds',()=>{
  const offer = {...b,site:2500,support:1000};
  const r = compare(a,offer);
  const factor = (1-1.12**-3)/(1.12**(1/12)-1);
  close(r.change,1120000-30600*factor);
  close(r.second.profit-r.first.profit,18400);
  close(r.second.cash-r.first.cash,18400);
  close(r.perNode,5954.14138252);
  close(r.perMonth,196.02270231);
  for(const [field,step] of [['site',r.siteStep],['support',r.supportStep]]) {
    const add = n=>({...offer,[field]:offer[field]+n});
    assert.equal(compare(a,add(step-1)).lead,'B');
    assert.equal(compare(a,add(step)).lead,'A');
    assert.equal(compare(add(step),a).lead,'B');
  }
});

test('ties, integer thresholds, cash shortfalls and invalid terms',()=>{
  assert.equal(compare(a,a).lead,null);
  const support = compare(a,{...a,support:1000});
  assert.equal(support.supportStep,1001);
  assert.equal(compare(a,{...a,site:2500}).siteStep,2501);
  const unfunded = compare({...a,price:1000000},{...a,price:900000});
  assert.equal(unfunded.lead,'B');
  assert.equal(unfunded.second.feasible,false);
  for(const patch of [{price:0},{site:NaN},{freight:-1},{support:0.001},{support:Infinity},{included:'yes'}]) {
    assert.throws(()=>compare({...a,...patch},b));
  }
});
