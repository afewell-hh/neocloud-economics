const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../economy/model');
const {book}=require('../scripts/catalog');
const {stressGrid,stressThreshold}=require('../web/stress');

const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,`${a} ≠ ${b}`);

// Independent month-end reconstruction for the published wholesale assumptions.
function reconstruct({server,energy,fill,rate},otherCapital){
 const capital=32*(server+2500)+otherCapital;
 let cash=25000000-capital,lowest=cash,npv=-capital;
 for(let m=1;m<=36;m++){
  const u=m<3?0:fill/100;
  const revenue=256*730*u*rate*.9**Math.floor((m-3)/12);
  const electricity=(480*(.35+.65*u)+60)*1.25*730*energy;
  const net=revenue-332000-32*server*.015/12-electricity;
  cash+=net;
  lowest=Math.min(lowest,cash);
  npv+=net/1.12**(m/12);
 }
 return {cash,lowest,npv,profit:cash-25000000};
}

const shared=480000+240000+360000; // storage, fit-out and front end
const capital={
 sx:shared+12*96000+440000,
 ib:shared+6*114125+800000,
 oc:shared+12*38400+440000
};
for(const [fabric,other] of Object.entries(capital)){
 test(fabric+' reconciles every stress case and funding flag',()=>{
  const snapshot=JSON.stringify(book);
  const grid=stressGrid(engine,book,fabric);
  assert.equal(grid.length,750);
  assert.equal(new Set(grid.map(c=>[c.server,c.energy,c.fill,c.rate].join('/'))).size,750);
  for(const c of grid){
   const expected=reconstruct(c,other);
   for(const k in expected)close(c[k],expected[k]);
   assert.equal(c.feasible,expected.lowest>=0);
  }
  assert(grid.some(c=>!c.feasible&&c.npv>0));
  const base=grid.find(c=>c.fill===85&&c.rate===6.3&&c.energy===.1007&&c.server===600000);
  const reference=engine.project(engine.params(book),fabric);
  for(const k of ['cash','lowest','npv','profit'])close(base[k],reference[k]);
  assert.equal(JSON.stringify(book),snapshot);
 });
 test(fabric+' launch thresholds clear each target by the first whole cent',()=>{
  const grid=stressGrid(engine,book,fabric);
  for(const c of grid.filter(x=>x.rate===6.3)){
   for(const k of ['npv','profit']){
    const rate=stressThreshold(engine,book,fabric,c,k);
    assert.equal(rate,Number(rate.toFixed(2)));
    assert(reconstruct({...c,rate},other)[k]>=0);
    assert(reconstruct({...c,rate:rate-.01},other)[k]<0);
   }
  }
 });
}

test('no threshold when the maximum allowed rent falls short',()=>{
 const capped={...book,inputs:book.inputs.map(x=>x.id==='reserved'?{...x,max:7}:x)};
 const point={server:600000,energy:.1007,fill:85};
 for(const k of ['npv','profit'])assert.equal(stressThreshold(engine,capped,'sx',point,k),null);
});

test('the fully booked example reconciles billed, idle and denied GPU-hours',()=>{
 const ui=require('node:fs').readFileSync(require.resolve('../web/ui'),'utf8');
 const billed=32*8*730, idle=24*8*(730-548), denied=(32-8)*8*365;
 const delivered=24*8*548+8*8*730;
 assert.equal(billed,delivered+idle);
 for(const [label,hours] of [['Billed GPU-hours (100%)',billed],['GPU-hours delivered',delivered],
   ['Reserved but idle',idle],['GPU-hours turned away',denied]]) {
   assert.ok(ui.includes(`row('${label}','${hours.toLocaleString('en-US')}')`));
 }
});
