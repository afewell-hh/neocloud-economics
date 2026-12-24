const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const {book} = require('../scripts/catalog');
const {compareServices,campaignLimits,discountLimits,minimumThreshold,minimumConversion,powerPoints} = require('../web/services');
const {library,changes} = require('../web/decisions');
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);

function terms(threshold,cents=10,conversion=80,spend=100000) {
  return {opening:75,months:6,campaign:{months:2,conversion,spend,discount:{scope:'fixed',cents,threshold}}};
}
function run(ramp,fabric='sx',price=9) {
  return compareServices(E,book,fabric,price,95,false,undefined,ramp);
}

test('monthly threshold resets without a purchase floor, carryover or discount after ramp',()=>{
  const normal = run(terms(140160,0));
  for (const threshold of [0,140160,160000,186880]) {
    const result=run(terms(threshold)), path=result.paths[3];
    const rows=path.invoice.months;
    assert.equal(rows.length,6);
    assert.deepEqual(result.paths.slice(0,3),normal.paths.slice(0,3));
    close(path.billed,normal.paths[3].billed);
    assert.deepEqual(path.costs,normal.paths[3].costs);
    const f=j=>Math.min(.95,.75+j/30);
    let loss=0,pv=0;
    for (let j=0;j<6;j++) {
      const billed=256*730*(.2*f(j)+.8*f(j+2));
      const eligible=Math.max(0,billed-threshold);
      assert.equal(rows[j].month,j+10);
      close(rows[j].rate,j===5?8.1:9);
      close(rows[j].billed,billed);
      close(rows[j].eligible,eligible);
      loss+=eligible*.10;
      pv+=eligible*.10/1.12**((j+10)/12);
    }
    close(path.received,normal.paths[3].received-loss);
    close(path.npv,normal.paths[3].npv-pv);
    close(path.lowest,1705681.5985);
    const fixed=discountLimits(result,10).find(r=>r.scope==='fixed');
    close(fixed.loss,loss);
    close(fixed.npv,path.npv);
    if (threshold===0) close(fixed.npv,discountLimits(result,10).find(r=>r.scope==='all').npv);
    if (threshold===186880) assert.equal(fixed.ceiling,null);
  }
});

test('the contract can reverse the ranking and both cent and hour boundaries are actionable',()=>{
  const margin = ramp => {
    const result=run(ramp);
    return result.paths[3].npv-campaignLimits(result).alternative.npv;
  };
  for (const [hours,cents,lead] of [[140160,4,-6884.8672714],[160000,16,2468.25730886]]) {
    const ramp=terms(hours), result=run(ramp);
    close(margin(ramp),lead);
    assert.equal(discountLimits(result,10).find(r=>r.scope==='fixed').ceiling,cents);
    assert.ok(margin(terms(hours,cents))>=0);
    assert.ok(margin(terms(hours,cents+1))<0);
    assert.equal(minimumThreshold(E,'sx',result,ramp),153677);
  }
  close(margin(terms(153677)),.19329714);
  close(margin(terms(153676)),-.24897462);
  for (const [ramp,expected] of [[terms(1,0),0],[terms(1,10,0),null]]) {
    assert.equal(minimumThreshold(E,'sx',run(ramp),ramp),expected);
  }
});

test('conversion reprices each month independently when eligible volume crosses the threshold',()=>{
  for (const [hours,cents,expected] of [[140160,10,82],[160000,10,80],[160000,30,81],[0,10,96],[186880,10,79]]) {
    const ramp=terms(hours,cents), result=run(ramp);
    const {p,decision,paths}=result;
    const {alternative}=campaignLimits(result);
    // At 160,000 and 30 cents a straight line between the endpoint NPVs incorrectly gives 82%.
    assert.equal(minimumConversion(E,p,'sx',decision,ramp,paths[2],alternative),expected);
    assert.ok(run(terms(hours,cents,expected)).paths[3].npv>=alternative.npv);
    assert.ok(run(terms(hours,cents,expected-1)).paths[3].npv<alternative.npv);
  }
});

test('minimum threshold also respects the return target and fails closed on cash',()=>{
  const ramp=terms(100000,30,100);
  ramp.campaign.months=4;
  const result=run(ramp,'sx',8.9);
  const threshold=minimumThreshold(E,'sx',result,ramp);
  assert.ok(threshold>0);
  assert.ok(campaignLimits(result).alternative.npv<0);
  for (const h of [threshold,threshold-1]) {
    ramp.campaign.discount.threshold=h;
    assert.equal(run(ramp,'sx',8.9).paths[3].npv>=0,h===threshold);
  }
  const expensive=terms(100000,10,100,1805682);
  expensive.opening=20;
  expensive.months=9;
  expensive.campaign.months=4;
  const unfunded=run(expensive,'sx',11);
  assert.equal(unfunded.paths[3].feasible,false);
  assert.equal(minimumThreshold(E,'sx',unfunded,expensive),null);
});

test('threshold terms survive a revision and cannot be silently discarded or misread',()=>{
  const points=powerPoints(require('../history/eia/backfill.json'));
  const lib=library(E,book,'engine',points);
  const original=lib.make({fabric:'sx',rate:9,share:95,gap:false,region:'nv',
    point:points.find(p=>p.period==='2025-09' && p.quality==='preliminary'),ramp:terms(160000)});
  assert.equal(original.format,5);
  assert.deepEqual(lib.read(JSON.parse(JSON.stringify(original))),original);
  const revised=lib.revision(original);
  assert.equal(changes(original,revised).revised,true);
  assert.deepEqual(original.ramp,revised.ramp);
  assert.equal(changes(original,{...revised,ramp:terms(140160)}).revised,false);
  for (const bad of [null,undefined,160000.2,-1,186881,'160000']) {
    assert.throws(()=>lib.read({...original,ramp:terms(bad)}));
  }
  assert.throws(()=>lib.read({...original,format:4}));
  const old=terms(0);
  delete old.campaign.discount.threshold;
  assert.throws(()=>lib.read({...original,format:4,ramp:old}));
  old.campaign.discount.scope='extra';
  assert.equal(lib.read({...original,format:4,ramp:old}).format,4);
  assert.throws(()=>lib.read({...original,ramp:old}));
});
