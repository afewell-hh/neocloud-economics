// USD asking-price sensitivities. No model or saved inputs are changed.
import assert from 'node:assert/strict';

const switches=8+4, hosts=32*8, downlinks=256, interswitch=512;
const switchEnds=downlinks+interswitch;
assert.equal(switchEnds,switches*64);
assert.equal(hosts+switchEnds,1024);
const chassis=(55250-43999)*switches;
assert.equal(chassis,135012);
const allowance=440000;
const cases=[];
for(const [reach,original,compatible,expected] of [
  ['50m MMF',1199,759,337920],['100m SMF',2199,699,1152000]
]) {
  for(const ends of [interswitch,switchEnds]){
    const difference=ends*(original-compatible);
    const combined=chassis+difference;
    const sameMedia=(55250*switches+ends*original)-(43999*switches+ends*original);
    assert.equal(sameMedia,chassis);
    assert.equal(combined,(55250*switches+ends*original)-(43999*switches+ends*compatible));
    if(ends===switchEnds) {
      assert.equal(difference,expected);
      assert.ok(ends*compatible>allowance);
    }
    cases.push({reach,ends,original:ends*original,compatible:ends*compatible,
      difference,combined,sameMedia});
  }
}
assert.deepEqual(cases.map(x=>[x.difference,x.combined,x.sameMedia]),[
  [225280,360292,135012],[337920,472932,135012],
  [768000,903012,135012],[1152000,1287012,135012]
]);
assert.deepEqual(cases.filter(x=>x.ends===768).map(x=>x.compatible),[582912,536832]);
assert.equal((allowance/switchEnds).toFixed(2),'572.92');
assert.equal(68000-70550,-2550);
assert.equal(71999-43999,28000);
assert.equal(((1-64129.33/87125)*100).toFixed(2),'26.39');
console.table(cases);
// Discounts apply to the named starting prices only, never to list and web twice.
for(const [a,b,flat,cut] of [
  [55250,43999,'20.36','28.33'],[71999,43999,'38.89','45.00'],
  [1199,759,'36.70','43.03'],[2199,699,'68.21','71.39']
]) {
  for(const otherCut of [0,0.10]) {
    const required=1-b*(1-otherCut)/a;
    assert.ok(Math.abs(a*(1-required)-b*(1-otherCut))<1e-6);
    assert.equal((required*100).toFixed(2),otherCut===0?flat:cut);
    console.log(a,b,'other discount %',otherCut*100,'required %',(required*100).toFixed(2));
  }
}
console.log('SN5610 posted reduction %',((1-64129.33/87125)*100).toFixed(2));
console.log('Allowance per switch module before hosts and cables',allowance/switchEnds);
