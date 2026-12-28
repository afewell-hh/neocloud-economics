const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../economy/model');
const {book}=require('../scripts/catalog');
const {compareProcurement}=require('../web/procurement');

test('capacity checks decimal fit without granting a tolerance or changing the bill',()=>{
  for(const [extra,limit] of [[60,540],[64.18,544.18],[70.01,550.01]]){
    for(const delta of [-.01,-1e-10,0,.01]){
      const p=E.params(book,{extra,capacity:limit+delta});
      assert.deepEqual(E.itCapacity(p),{exact:String(limit),fits:delta>=0});
      for(const fabric of Object.keys(E.fabrics)){
        const r=E.project(p,fabric);
        assert.equal(r.q.peak,limit);
        assert.equal(r.feasible,delta>=0);
        assert.equal(r.q.rent,p.colo*p.capacity);
        assert.equal(r.rows[0].kw,(p.nodes*p.power*(p.idle/100)+extra)*p.pue);
      }
    }
  }
});

test('fractional server demand and tiny genuine deficits survive the comparison',()=>{
  const fit=(power,extra,capacity)=>E.itCapacity(E.params(book,{power,extra,capacity}));
  assert.deepEqual(fit(15.01,64.18,544.5),{exact:'544.5',fits:true});
  assert.deepEqual(fit(15,1e-14,480),{exact:'480.00000000000001',fits:false});
  assert.deepEqual(fit(15,0,480.5),{exact:'480',fits:true});
});

test('a decimal fit cannot overcome insufficient capital',()=>{
  const p=E.params(book,{capacity:544.18,extra:64.18,budget:book.inputs.find(x=>x.id==='budget').min});
  const r=E.project(p,'sx');
  assert.equal(E.itCapacity(p).fits,true);
  assert.equal(r.q.enough,false);
  assert.equal(r.feasible,false);
});

test('procurement recomputes the same capacity gate after a partial deposit',()=>{
  for(const capacity of [544.17,544.18,544.19]){
    const copy=structuredClone(book);
    for(const x of copy.inputs){
      if(x.id==='capacity')x.value=capacity;
      if(x.id==='extra')x.value=64.18;
    }
    const bid={price:600000,included:true,site:0,support:0};
    const {first,second}=compareProcurement(E,copy,'sx','wholesale',bid,{...bid,deposit:20});
    for(const r of [first,second])assert.equal(r.feasible,capacity>=544.18);
  }
});
