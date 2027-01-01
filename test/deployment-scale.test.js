const {test} = require('node:test');
const assert = require('node:assert/strict');
const book = require('../economy/releases/2026-12-21.1.json');
const E = require('../economy/model');
const {estimate, compare, reserve} = require('../docs/research/deployment-scale/scale');

test('documented quantities and overlap with the released example', () => {
  const rows = compare(book, 'b300');
  assert.deepEqual(rows.map(r => [r.nodes,r.gpus,r.leaf+r.spine,r.cables]),
    [[32,256,12,26],[64,512,24,256],[128,1024,48,512]]);
  const p = E.params(book);
  const q = E.quote(p,'sx');
  assert.equal(rows[0].costs.subtotal, q.capex-p.etherMedia-p.front-p.fit-p.storage);
  assert.deepEqual(rows.map(r => r.costs.subtotal),[20432000,40864000,81728000]);
  assert.ok(rows.every(r => r.costs.perGPU === 79812.5));
  assert.deepEqual(rows.map(r => r.costs.rent), [100000,200000,400000]);
});

test('all-unit concession affects servers only, differences compare separate orders', () => {
  const [a,b,c] = compare(book,'b300',{discount:5,blockKW:1000});
  assert.equal(a.costs.servers,19200000);
  assert.equal(b.costs.servers,36480000);
  assert.equal(b.costs.subtotal,38944000);
  assert.equal(b.difference.delta,18512000);
  assert.equal(b.difference.perGPU,72312.5);
  assert.equal(c.difference.perGPU,76062.5);
  assert.deepEqual([a,b,c].map(r=>r.costs.reserved),[1000,1000,2000]);
  assert.equal(estimate(book,'b300',128,{discount:10}).costs.servers,69120000);
});

test('physical transition within RTX, no cross-family price reuse', () => {
  const rows = compare(book,'rtx');
  assert.deepEqual(rows.map(r=>r.nodes), [4,8,12,16,20,24,28,32]);
  assert.equal(rows[3].fabric, 'Consolidated');
  assert.equal(rows[4].fabric, 'Dedicated');
  assert.ok(rows.every(r=>r.costs===null && r.difference===null));
  for(const n of [0,16,33,36,96,256])assert.throws(()=>estimate(book,'b300',n));
  assert.throws(()=>estimate(book,'rtx',17));
});

test('round up reserved blocks and reject bad inputs or unsupported terms', () => {
  assert.deepEqual([249,250,251].map(n=>reserve(n,250)),[250,250,500]);
  assert.throws(()=>reserve(10,0));
  assert.throws(()=>estimate({...book,inputs:[]},'b300',32));
  assert.throws(()=>estimate(book,'b300',32,{discount:15}));
  assert.throws(()=>estimate(book,'b300',32,{netPrice:100}));
});

test('an extra kW can erase the 64-server rent advantage independently of price breaks', () => {
  const terms = {discount:5,blockKW:1000};
  const [small,full] = compare(book,'b300',{...terms,otherKW:40});
  const [,over] = compare(book,'b300',{...terms,otherKW:41});
  assert.equal(full.costs.spareKW,0);
  assert.equal(full.costs.rentPerGPU,390.625);
  assert.equal(over.costs.reserved,2000);
  assert.equal(over.costs.rentPerGPU,small.costs.rentPerGPU);
  assert.equal(over.costs.rentPerGPU,781.25);
  assert.equal(full.costs.subtotal,over.costs.subtotal);
  assert.equal(2*small.costs.subtotal-full.costs.subtotal,1920000);
  assert.equal(small.costs.perGPU,79812.5);
  for (const otherKW of [-1,1.5,NaN,'41',Infinity,1001])
    assert.throws(()=>estimate(book,'b300',64,{otherKW}));
});
