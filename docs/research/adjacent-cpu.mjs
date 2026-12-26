// Run with node docs/research/adjacent-cpu.mjs. Illustrative service assumptions only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import engine from '../../economy/model.js';

const snapshot = new URL('../../economy/releases/2026-12-21.1.json', import.meta.url);
const p = engine.params(JSON.parse(readFileSync(snapshot)));
const base = engine.project(p,'sx');
const {hours} = engine;
const decision = base.q.delay;
const plans = [null,0,2,4,8]; // null defers, 0 resells partner capacity only
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-6, `${a} differs from ${b}`);
assert.deepEqual([hours,base.rows.length,decision,p.hurdle,p.debt,p.resale],[730,36,2,12,0,0]);

function project(hosts,average,duty,price=0.065,partnerRate=0.045) {
  const offer = hosts !== null;
  const nodes = hosts ?? 0;
  const peak = offer ? average/duty : 0;
  const cores = nodes*64;
  assert.ok(peak<=512 && base.q.peak+0.8*nodes<=p.capacity);

  // Jobs can use only cores available at that moment. Idle capacity cannot
  // move from the empty half of a burst month to the busy half.
  const local = Math.min(peak,cores)*hours*duty;
  const external = Math.max(0,peak-cores)*hours*duty;
  const idle = cores*hours-local;
  const sold = local+external;
  close(sold,offer ? average*hours : 0);
  assert.ok(idle>=0);
  const energy = (0.2*nodes*hours + 0.6*local/64)*p.pue*p.energy;
  const upfront = offer ? 6000+18000*nodes : 0;
  const fixed = (offer ? 450 : 0) + (nodes ? 400+200*nodes : 0);
  const cost = fixed + energy + external*partnerRate;
  const margin = sold*price-cost;
  let delta=0, npv=0, minimum=base.q.cash, payback=null;
  for (const {m,cash} of base.rows) {
    const flow = m===decision ? -upfront : m>decision ? margin : 0;
    delta += flow;
    npv += flow/(1+p.hurdle/100)**(m/12);
    minimum = Math.min(minimum,cash+delta);
    if (offer && m>decision && payback===null && delta>=0) payback=m;
  }
  return {hosts,local,external,idle,energy,upfront,margin,delta,npv,payback,
    minimum,ending:base.cash+delta,profit:base.profit+delta,projectNPV:base.npv+npv};
}

// Minimum price in steps of $0.0001 per physical core-hour.
// Recover the month-2 payment over the remaining 34 monthly payments.
function floorPrice(hosts,average,duty) {
  if (!average || hosts===null) return null;
  const {margin,upfront} = project(hosts,average,duty,0);
  const rate = 1.12**(1/12)-1;
  const annuity = (1-(1+rate)**-34)/rate;
  const ticks = Math.ceil(10000*(upfront/annuity-margin)/(average*hours));
  assert.ok(project(hosts,average,duty,ticks/10000).npv>=0);
  assert.ok(project(hosts,average,duty,(ticks-1)/10000).npv<0);
  return ticks/10000;
}

function winner(average,duty,partnerLimit=512) {
  return plans.filter(hosts=>hosts===null || 64*hosts+partnerLimit>=average/duty)
    .map(hosts=>project(hosts,average,duty))
    .reduce((best,r)=>r.npv>best.npv ? r : best).hosts;
}

for (const duty of [1,0.5]) {
  console.log('Duty fraction',duty);
  const switches = [];
  for (let average=0;average<=256;average++) {
    const hosts = winner(average,duty);
    if (hosts!==switches.at(-1)?.hosts) switches.push({average,hosts});
  }
  console.table(switches);
  console.table(plans.map(hosts=>{
    const {payback,...values} = project(hosts,96,duty);
    const rounded = Object.fromEntries(Object.entries(values)
      .map(([k,v])=>[k,v===null ? null : Math.round(v)]));
    return {...rounded,payback,floor:floorPrice(hosts,96,duty)};
  }));
}

// Check all volume bands and the independently stated 96-core ledgers.
for (let n=0;n<=256;n++) {
  assert.equal(winner(n,1),n<46 ? null : n<66 ? 0 : n<181 ? 2 : 4);
  assert.equal(winner(n,0.5),n<46 ? null : n<118 ? 0 : n<234 ? 4 : 8);
}
for (const duty of [1,0.5]) {
  for (const hosts of plans) {
    const r = project(hosts,96,duty);
    close(r.ending,p.budget+r.profit);
    close(r.minimum,base.lowest-r.upfront);
    close(r.delta,34*r.margin-r.upfront);
    if (hosts===null) {
      close(r.npv,0);
      continue;
    }
    assert.ok(project(hosts,0,duty).npv<0);
    assert.equal(floorPrice(hosts,0,duty),null);
    const annuity = (1-1.12**(-34/12))/(1.12**(1/12)-1);
    close(r.npv,(r.margin*annuity-r.upfront)/1.12**(2/12));
    const month = r.margin>0 ? 2+Math.ceil(r.upfront/r.margin) : Infinity;
    assert.equal(r.payback,month<=36 ? month : null);
  }
}
const steady = project(2,96,1), burst = project(2,96,0.5);
assert.deepEqual([steady.local,steady.external,steady.idle],[70080,0,23360]);
assert.deepEqual([burst.local,burst.external,burst.idle],[46720,23360,46720]);
close(steady.energy,119.455375);
close(burst.energy,91.88875);
close(burst.margin,2162.11125);
assert.equal(winner(96,0.5,64),2);
assert.equal(winner(96,0.5,63),4);

// Vary the same wholesale rate on partner-only and overflow hours together.
for (const [duty,tick] of [[1,309],[0.5,458]]) {
  const advantage = rate => project(2,96,duty,0.065,rate).npv-project(0,96,duty,0.065,rate).npv;
  assert.ok(advantage((tick-1)/10000)<0 && advantage(tick/10000)>0);
  console.log('Duty',duty,'first partner rate favoring two hosts over resale',tick/10000);
}

const burstGap = price => project(0,96,0.5,price).npv-project(2,96,0.5,price).npv;
close(burstGap(0.065),burstGap(0.075));
assert.equal(Math.round(burstGap(0.065)),944);
