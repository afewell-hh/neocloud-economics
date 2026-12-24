const test=require('node:test');
const assert=require('node:assert/strict');
const {book}=require('../scripts/catalog');
const {ordered}=require('../scripts/history/ledger');
const archive=ordered(require('../history/eia/backfill.json'));
const {outlook}=require('../web/outlook');
const {library}=require('../web/decisions');
const {powerPoints,compareServices}=require('../web/services');
const E=require('../economy/model');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);

// Independent 36-month ledger in nominal USD. Include the commissioning
// months and track cash and profit separately from the discounted margin.
function project(energy,conversion) {
  const build=conversion!==null, launch=build?10:6;
  const f=j=>Math.min(.95,.75+j/30);
  let billed=0, cash=3048000, lowest=cash, npv=-21952000;
  for (let m=1;m<=36;m++) {
    const j=m-launch;
    const fill=m<=2?0:j<0?.85:build?f(j)+conversion/100*(f(j+2)-f(j)):f(j);
    const hours=256*730*fill;
    const price=j<0?6.30:m<=14?9:m<=26?8.1:7.29;
    const discount=build && j>=0 && j<6?Math.max(0,hours-160000)*.1:0;
    const setup=m===3?(build?1187840:300000):0;
    const monthly=j<0?0:build?72522+2/3:164261+1/3;
    const power=(228+312*fill)*1.25*730*energy;
    const net=hours*price-discount-356000-setup-monthly-power;
    billed+=hours;
    cash+=net;
    lowest=Math.min(lowest,cash);
    npv+=net/1.12**(m/12);
  }
  return {npv,billed,lowest,profit:cash-25000000};
}

test('each chart point reopens the exact decision and agrees with a separate monthly ledger',()=>{
  const {rows,decisions}=outlook(book,'model',archive);
  const lib=library(E,book,'model',powerPoints(archive));
  assert.equal(rows.length,13);
  assert.equal(Object.keys(decisions).length,52);
  for (const [i,row] of rows.entries()) {
    const original=archive[i].values[0];
    assert.equal(row.period,original.period);
    assert.equal(row.issued,archive[i].publishedOn);
    assert.equal(row.source,archive[i].calendar);
    assert.equal(row.quality,original.quality);
    assert.equal(row.captured,archive[i].capturedAt.slice(0,10));
    for (const region of ['nv','tx']) {
      const {cents,cases}=row[region];
      assert.equal(cents,original[region]);
      assert.deepEqual(cases.map(c=>c.conversion),[80,79]);
      close(cases[0].billed-cases[1].billed,685.22666667);
      for (const {conversion,lead,id,billed} of cases) {
        const c=lib.read(decisions[id]);
        assert.equal(c.power.region,region);
        assert.equal(c.power.issued,row.issued);
        assert.equal(c.power.period,row.period);
        assert.equal(c.power.usdPerKWh,cents/100);
        const paths=lib.run(c,compareServices);
        const sale=project(cents/100,conversion), license=project(cents/100,null);
        close(lead,sale.npv-license.npv);
        close(billed,sale.billed);
        assert.equal(lead>0,conversion===80);
        for (const [path,reference] of [[paths[1],license],[paths[3],sale]]) {
          close(path.npv,reference.npv);
          close(path.lowest,reference.lowest);
          close(path.received-path.tco,reference.profit);
        }
      }
    }
  }
});

test('original releases stay distinct from revisions and other editions',()=>{
  const {rows,decisions}=outlook(book,'model',archive);
  assert.equal(rows[0].period,'2025-09');
  assert.equal(rows[0].nv.cents,9.83);
  assert.equal(rows[0].tx.cents,6.74);
  const lib=library(E,book,'model',powerPoints(archive));
  const original=decisions[rows[0].nv.cases[0].id];
  assert.equal(lib.revision(original).power.usdPerKWh,.1001);
  assert.deepEqual(outlook(book,'model',archive.slice(0,1)).rows[0],rows[0]);
  const changed=outlook(book,'new-model',archive);
  assert.ok(!Object.hasOwn(changed.decisions,rows[0].nv.cases[0].id));
});

test('missing months, duplicated periods and untraceable editions stop the build',()=>{
  assert.throws(()=>outlook(book,'model',[]),/Missing/);
  assert.throws(()=>outlook(book,'model',[archive[0],archive[2]]),/continuity/);
  assert.throws(()=>outlook(book,'model',[archive[0],archive[0]]),/continuity/);
  assert.throws(()=>outlook(book,'model',[{...archive[0],calendar:''}]),/issue link/);
});
