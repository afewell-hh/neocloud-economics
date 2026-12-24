const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const {book} = require('../scripts/catalog');
const {compareServices,discountLimits,campaignLimits,powerPoints} = require('../web/services');
const {library,changes} = require('../web/decisions');
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);
const campaign = {months:2,conversion:80,spend:100000};
const ramp = {opening:75,months:6,campaign};
function run(scope,cents,{rate=9,share=95,fabric='sx',growth=ramp}={}) {
  return compareServices(E,book,fabric,rate,share,false,undefined,scope ?
    {...growth,campaign:{...growth.campaign,discount:{scope,cents}}} : growth);
}

test('monthly invoices take fixed cents off after price decay, leaving wholesale and steady sales alone',()=>{
  for (const fabric of Object.keys(E.fabrics)) {
    const normal = run(null,0,{fabric});
    for (const scope of ['extra','all']) for (const cents of [0,10,810]) {
      const {paths,p,decision} = run(scope,cents,{fabric});
      assert.deepEqual(paths.slice(0,3),normal.paths.slice(0,3));
      const q = E.quote(p,fabric), platform = E.platform(p,'build');
      const launch = decision+platform.lead+1;
      let cash=q.cash, lowest=cash, npv=-q.capex, received=0, repriced=0;
      for (let m=1;m<=36;m++) {
        const age=m-q.delay, j=m-launch;
        const share = t => Math.min(.95,.75+t/30);
        const fill = j<0 ? (age>0 ? p.fill/100 : 0) : .2*share(j)+.8*share(j+2);
        const volume = fill*q.gpus*730;
        const eligible = j<0 || j>=6 ? 0 : scope==='all' ? volume : volume-share(j)*q.gpus*730;
        const price = (j>=0 ? 9 : p.reserved*(1-p.haircut/100))*.9**Math.max(0,Math.floor((age-1)/12));
        const sales = volume*price-eligible*cents/100;
        assert.ok(sales>=-1e-6);
        const energy = (p.nodes*p.power*(fill+(1-fill)*p.idle/100)+p.extra)*p.pue*730*p.energy;
        const net = sales-energy-q.rent-q.support-q.repairs-p.staff-p.other-(j>=0?platform.monthly:0)-
          (m===decision?campaign.spend+platform.fee:0)+(m===36?q.servers*p.resale/100:0);
        received+=sales; repriced+=eligible; cash+=net; lowest=Math.min(lowest,cash);
        npv+=net/(1+p.hurdle/100)**(m/12);
      }
      const actual=paths[3], prior=normal.paths[3];
      const row=discountLimits(normal,cents).find(x=>x.scope===scope);
      close(row.hours,repriced);
      close(row.loss,prior.received-received);
      close(row.npv,npv);
      close(actual.received,received);
      close(actual.lowest,lowest);
      close(actual.npv,npv);
      close(actual.billed,prior.billed);
      assert.deepEqual(actual.costs,prior.costs);
      assert.equal(actual.feasible,q.enough && lowest>=0);
    }
  }
});

test('largest whole cent passes, next cent fails the ranking or return check',()=>{
  const target = {rate:8.9,growth:{...ramp,campaign:{...campaign,months:4,conversion:100}}};
  for (const [options,expected] of [[{},[12,0]],[target,[212,22]]]) {
    const limits = discountLimits(run(null,0,options),10);
    assert.deepEqual(limits.map(x=>x.ceiling),expected);
    for (const {scope,ceiling} of limits) {
      const passes = n => {
        const {paths} = run(scope,n,options);
        return paths[3].feasible && paths[3].npv>=Math.max(0,...paths.slice(0,3).map(p=>p.npv));
      };
      assert.equal(passes(ceiling),true);
      assert.equal(passes(ceiling+1),false);
    }
  }
  assert.equal(campaignLimits(run('extra',10)).ceiling,101366);
  assert.equal(campaignLimits(run('all',10)).ceiling,16027);
});

test('no extra hours, zero usage, zero price and a cash shortfall stay distinct',()=>{
  const options={growth:{...ramp,campaign:{...campaign,conversion:0}}};
  const [extra,all]=discountLimits(run(null,0,options),10);
  assert.equal(extra.hours,0);
  assert.equal(extra.ceiling,null);
  close(all.loss,93440);
  close(run('all',10,options).paths[3].npv,all.npv);
  const idle=run('all',0,{rate:0,share:0,growth:{...ramp,opening:0}});
  assert.ok(discountLimits(idle,0).every(x=>!x.hours && x.ceiling===null));
  const unfunded=run(null,0,{rate:11,growth:{opening:20,months:9,campaign:{months:4,conversion:100,spend:1805682}}});
  assert.ok(unfunded.paths[3].npv>campaignLimits(unfunded).alternative.npv);
  assert.ok(discountLimits(unfunded,0).every(x=>x.ceiling===null));
  assert.throws(()=>run('all',1,{rate:0}));
  assert.throws(()=>run('extra',811));
  assert.throws(()=>run('all',810,{rate:8.99}));
  assert.doesNotThrow(()=>run('all',900,{growth:{...ramp,months:5}}));
});

test('discount decisions preserve terms on replay and reject format downgrades and invalid offers',()=>{
  const points=powerPoints(require('../history/eia/backfill.json'));
  const lib=library(E,book,'engine',points);
  const input={fabric:'sx',rate:9,share:95,gap:false,region:'nv',
    point:points.find(p=>p.period==='2025-09' && p.quality==='preliminary')};
  const make=discount=>lib.make({...input,ramp:{...ramp,campaign:{...campaign,discount}}});
  const original=make({scope:'extra',cents:10});
  assert.equal(original.format,4);
  assert.deepEqual(lib.read(JSON.parse(JSON.stringify(original))),original);
  const revised=lib.revision(original);
  assert.equal(changes(original,revised).revised,true);
  assert.deepEqual(revised.ramp,original.ramp);
  assert.deepEqual(changes(original,make({scope:'all',cents:10})).fields,['campaign']);
  for (const bad of [null,{scope:'else',cents:10},...[811,.5,-1,'10'].map(cents=>({scope:'all',cents}))])
    assert.throws(()=>make(bad));
  assert.throws(()=>lib.read({...original,format:3}));
  assert.throws(()=>lib.read({...original,ramp}));
  for (const growth of [undefined,{opening:75,months:6},ramp]) {
    const old=lib.make({...input,ramp:growth});
    assert.deepEqual(lib.read(old),old);
  }
});
