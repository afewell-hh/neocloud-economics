// One synthetic operating month. Integer node-hours, USD and GPU-hours.
import assert from 'node:assert/strict';

const nodes=32, hours=730, gpus=8, busy=365, used=548;
const monthly=6*hours*gpus, support=67000;

function month(reserved,{price=9,peak=32,quiet=8,start=-1,duration=4,replace=true}={}) {
  let idle=0, free=0, down=0, moved=0, missed=0, refused=0, served=0, metered=0;
  for (let t=0;t<hours;t++) {
    const failed=Number(start>=0 && t>=start && t<start+duration);
    const request=t<busy?peak:quiet;
    const active=t<used?reserved:0;
    // Node zero fails. It belongs to the first commitment if there is one.
    const lost=failed && active?1:0;
    const pool=nodes-reserved-(reserved?0:failed);
    const swap=replace?Math.min(pool,lost):0;
    const hourly=Math.min(request,pool-swap);
    const delivered=active-lost+swap;
    const held=reserved-active-(reserved && !active?failed:0);
    const spare=pool-swap-hourly;
    assert.equal(delivered+held+hourly+spare+failed,nodes);
    assert.ok(Math.min(delivered,held,hourly,spare)>=0);
    down+=failed;
    idle+=held;
    free+=spare;
    moved+=swap;
    missed+=lost-swap;
    served+=delivered;
    metered+=hourly;
    refused+=request-hourly;
  }
  assert.equal(served+missed,reserved*used);
  assert.equal(metered+refused,busy*peak+(hours-busy)*quiet);
  // Synthetic claim on missed requested hours, with a full-month denominator.
  const credit=missed*200>hours?monthly/10:0;
  const opening=reserved*monthly;
  const closing=metered*gpus*price-support-(served+metered)*gpus;
  const contribution=opening+closing-credit;
  return {reserved,idle,free,down,moved,missed,refused,served,metered,
    billed:(reserved*hours+metered)*gpus,delivered:(served+metered)*gpus,
    opening,closing,credit,contribution};
}

function scan(options) {
  const rows=Array.from({length:nodes+1},(_,n)=>month(n,options));
  const best=Math.max(...rows.map(r=>r.contribution));
  return {rows,winners:rows.filter(r=>r.contribution===best).map(r=>r.reserved)};
}
const {rows,winners}=scan();
assert.deepEqual(winners,[24]);
for (const r of rows) {
  const n=r.reserved;
  assert.equal(r.metered,busy*(32-n)+(hours-busy)*Math.min(8,32-n));
  assert.equal(r.billed-r.delivered,gpus*r.idle);
  if (n) assert.equal(r.contribution-rows[n-1].contribution,
    monthly-used*gpus-(n<=24?365:730)*8*gpus);
}
console.table(rows);
for (const [options,expected] of [
  [{peak:20,quiet:20},[12]],[{quiet:0},[32]],[{quiet:16},[16]],[{quiet:32},[0]],
  [{price:11.49},[24]],[{price:11.50},[0]],[{price:6.24},[32]],[{price:6.25},[24]]
]) {
  assert.deepEqual(scan(options).winners,expected);
}
// No outages. Adjust only job expense from the 548-hour dispatch.
// This keeps the analytical half-hour out of the hourly simulation.
for (const [peak,quiet,totals] of [
  [32,8,[1159496,1159400,1159400]],
  [20,20,[1527368,1527320,1527272]]
]) {
  const base=scan({price:11.50,peak,quiet}).rows;
  for (const [i,jobs] of [547,547.5,548].entries()) {
    const values=base.map(r=>r.contribution+(used-jobs)*gpus*r.reserved);
    const best=Math.max(...values);
    const top=base.filter(r=>values[r.reserved]===best);
    const expected=peak===20?[12]:jobs===547.5?Array.from({length:25},(_,n)=>n):[jobs===547?24:0];
    assert.equal(best,totals[i]);
    assert.deepEqual(top.map(r=>r.reserved),expected);
    for (const r of top) assert.equal(r.refused,peak===20?0:busy*r.reserved);
  }
}
const outage=[month(24,{start:0}),month(24,{start:365}),
  month(24,{start:0,replace:false}),month(32,{start:0}),month(0,{start:0})];
console.table(outage);
assert.deepEqual(outage.map(r=>[r.moved,r.missed,r.credit,r.contribution-rows[r.reserved].contribution]),
  [[4,0,0,-256],[4,0,0,-256],[0,4,3504,-3472],[0,4,3504,-3472],[0,0,0,-256]]);
assert.equal(month(32,{start:0,duration:3}).credit,0);
assert.equal(month(23,{start:365}).contribution,rows[23].contribution);
assert.equal(month(23,{start:0}).contribution,rows[23].contribution-256);
assert.equal(month(24,{start:600}).credit,0);
