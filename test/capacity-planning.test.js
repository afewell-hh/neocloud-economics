const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../economy/model');
const {book}=require('../scripts/catalog');
const C=require('../web/capacity');
const base=E.params(book);
const run=(capacity,peak,average=60,terms={})=>C.calculate(E,book,{average,peak},
  {capacity,colo:200,energy:.1007,pue:1.25,...terms});
const close=(x,y)=>assert.ok(Math.abs(x-y)<.00001,x+' vs '+y);

test('an unknown peak leaves a ceiling, never an assumed pass',()=>{
  assert.equal(C.example(base).peak,null);
  for(const capacity of [550,560,1000]){
    const x=run(capacity,null);
    assert.equal(x.status,'unknown');
    assert.equal(x.limit,capacity-480);
    assert.equal(x.margin,null);
    for(const peak of [60,70,80]){
      const y=run(capacity,peak);
      assert.equal(y.status,capacity>=480+peak?'fits':'short');
      assert.equal(y.margin,capacity-480-peak);
      assert.deepEqual(y.financial,x.financial);
    }
  }
  assert.equal(run(539.99,null).status,'short');
  assert.equal(run(400,null).status,'short');
  assert.equal(run(480,0,0).status,'fits');
});

test('exact decimal capacity and independent cash tests',()=>{
  const x=run(544.18,64.18);
  assert.equal(x.margin,0);
  assert.equal(x.status,'fits');
  const short=run(544.17,64.18);
  assert.equal(short.status,'short');
  assert.equal(short.financial.funded,true);
  const expensive=run(1000,80,60,{colo:5000});
  assert.equal(expensive.status,'fits');
  assert.equal(expensive.financial.funded,false);
});

test('full contract repricing and independent metered energy',()=>{
  const a=run(550,80).financial,b=run(560,80).financial;
  close(a.liveIT,493.2);close(a.liveSite,616.5);
  close(a.electricity,b.electricity);
  for(const key of ['cash','profit'])close(b[key]-a[key],-72000);
  close(b.npv-a.npv,-60749.50822);
  const alt=run(560,80,60,{colo:205}).financial;
  close(alt.total-a.total,172800);
  close(alt.npv-a.npv,-145798.819727);
  const higher=run(560,80,70).financial;
  close(higher.electricity-b.electricity,33079.95);
  close(higher.npv-b.npv,-27910.981867);
  const overhead=run(560,80,60,{pue:1.5}).financial;
  close(overhead.electricity,b.electricity*1.2);
  close(overhead.rent,b.rent);
  const included=run(560,80,60,{energy:0}).financial;
  assert.equal(included.total,36*included.rent);
});

test('missing prices withhold cost but preserve the design check',()=>{
  for(const key of ['energy','colo','pue']){
    const x=run(550,70,60,{[key]:null});
    assert.equal(x.status,'fits');
    assert.equal(x.financial,null);
  }
  for(const args of [[550,50],[550,''],[550,NaN],[null,70],[550,70,null],
    [550,70,60,{energy:-1}],[550,70,60,{pue:.9}]])assert.throws(()=>run(...args));
});
