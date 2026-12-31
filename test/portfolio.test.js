const test=require('node:test');
const assert=require('node:assert/strict');
const {portfolioMonth}=require('../web/portfolio');

test('the same demand on two calendars changes the best split',()=>{
  const peak=portfolioMonth(),steady=portfolioMonth({first:20,second:20});
  assert.deepEqual(peak.winners,[24]);
  assert.deepEqual(steady.winners,[12]);
  for(const {rows} of [peak,steady])assert.ok(rows.every(r=>r.requested===14600*8));
  const r=peak.rows[24];
  assert.deepEqual([r.billed,r.allocated,r.idle,r.denied],[186880,151936,34944,70080]);
  assert.deepEqual([r.opening,r.receipts,r.closing,r.net],[84096000,42048000,20154400,104250400]);
  assert.equal(r.net-peak.rows[23].net,729600);
  assert.equal(r.net-peak.rows[25].net,1606400);
  assert.equal((35040-548*8)/(8*(9-1)),479);
});

test('all splits match independent half-month totals and charge support once',()=>{
  for(const [first,second] of [[32,8],[20,20],[0,0],[64,64],[3,28]]){
    const {rows}=portfolioMonth({first,second,rate:9.13,support:12345});
    assert.equal(rows.length,33);
    for(const r of rows){
      const hours=365*(Math.min(first,32-r.n)+Math.min(second,32-r.n));
      assert.equal(r.net,r.n*3065600+hours*8*813-1234500);
    }
  }
});

test('cent thresholds, shared winners and negative contributions',()=>{
  for(const [rate,n] of [[6.24,32],[6.25,24],[11.49,24],[11.50,0]])
    assert.deepEqual(portfolioMonth({rate}).winners,[n]);
  const tied=portfolioMonth({rate:1,rent:4384});
  assert.equal(tied.winners.length,33);
  assert.equal(tied.best,-6700000);
  assert.deepEqual(portfolioMonth({rent:4384}).winners,[0]);
});

test('replacement competes with hourly jobs and credits affect the next invoice',()=>{
  const base=portfolioMonth().rows;
  for(const start of [0,365]){
    const swap=portfolioMonth({start}).rows,noSwap=portfolioMonth({start,replace:false}).rows;
    assert.equal(swap[23].net-base[23].net,start===0?-25600:0);
    assert.equal(swap[24].net-base[24].net,-25600);
    assert.equal(swap[24].moved,32);
    assert.equal(swap[0].net-base[0].net,start===0?-25600:0);
    for(const n of [23,24,32]){
      assert.equal(noSwap[n].net-base[n].net,-347200);
      assert.equal(noSwap[n].closing-base[n].closing,3200);
      assert.equal(noSwap[n].credit,350400);
    }
    assert.equal(swap[32].credit,350400);
  }
  assert.equal(portfolioMonth({start:0,duration:3}).rows[32].credit,0);
  assert.equal(portfolioMonth({start:0,duration:73,threshold:10}).rows[32].credit,0);
  assert.equal(portfolioMonth({start:0,duration:74,threshold:10,credit:3,rent:35041}).rows[32].credit,105123);
});

test('inventory and obligations reconcile even across idle and outage boundaries',()=>{
  for(const used of [0,366,730])for(const start of [-1,0,365])for(const replace of [true,false]){
    for(const r of portfolioMonth({used,start,replace}).rows){
      assert.equal(r.allocated+r.idle+r.free+r.down,32*730*8);
      assert.equal(r.metered+r.denied,r.requested);
      assert.equal(r.allocated-r.metered+r.missed,r.n*used*8);
      assert.equal(r.net,r.opening+r.closing-r.credit);
    }
  }
});

test('reject fractional nodes, invalid rates and invalid outage terms',()=>{
  for(const v of [{first:1.1},{second:-1},{used:731},{rent:NaN},{rate:9.001},{credit:101},
    {threshold:-1},{start:366},{replace:'no'},{support:Infinity},{duration:366}])
    assert.throws(()=>portfolioMonth(v),/Check/);
});

// Exercise the selected split with the same form and slider handlers as the page.
function explorer(){
  const source=require('node:fs').readFileSync(require.resolve('../web/portfolio'),'utf8');
  const root={},elements={},el=id=>elements[id]??={setAttribute(){}};
  const inputs={rent:35040,rate:9,first:32,second:8,used:548,support:67000,
    duration:4,threshold:0.5,credit:10,start:-1,replace:'yes'};
  const fmt=x=>x.toLocaleString('en-US');
  const form=el('mixForm'),slider=el('mixCount');
  form.checkValidity=()=>inputs.used<=730;
  const context={root,fmt,usd:x=>'$'+fmt(x),row:(k,v)=>k+' '+v,fold:()=>'',
    document:{getElementById:el},FormData:class{*[Symbol.iterator](){yield* Object.entries(inputs);}}};
  require('node:vm').runInNewContext(source+'\nshowPortfolio()',context);
  const text=id=>el(id).innerHTML.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
  return {
    select(n){slider.value=n;slider.oninput();return text('mixLedger');},
    edit(changes){Object.assign(inputs,changes);form.oninput();},
    winner:()=>text('mixWinner'),hidden:()=>el('mixMore').hidden
  };
}

test('monthly node schedule and paid hourly threshold use node-hours',()=>{
  const page=explorer();
  assert.match(page.winner(),/479 paid node-hours/);
  const ledger=page.select(24);
  assert.match(ledger,/730 node-hours/);
  assert.match(ledger,/5,840 billed GPU-hour equivalents/);
  assert.match(ledger,/548 (?:scheduled )?node-hours/);
  assert.match(ledger,/4,384 GPU-hours/);
  assert.match(ledger,/182 (?:exclusive idle )?node-hours/);
  assert.match(ledger,/1,456 GPU-hours/);
  assert.doesNotMatch(ledger,/730 billed hours/);
  page.edit({used:731});
  assert(page.hidden());
  page.edit({used:730});
  assert(!page.hidden());
  assert.doesNotMatch(page.select(32),/4,384 GPU-hours|1,456 GPU-hours/);
  const hourly=page.select(0);
  assert.doesNotMatch(hourly,/5,840|730 node-hours/);
  assert.match(hourly,/all.hourly|no monthly/i);
  assert.match(hourly,/116,800/);
});

test('the selected fleet explains billing and actual allocation independently of scheduled work',()=>{
  const page=explorer();
  for(const [changes,metered,billed,allocated] of [
    [{},'46,720','186,880','151,936'],
    [{start:0},'46,688','186,848','151,904'],
    [{replace:'no'},'46,720','186,880','151,904']
  ]){
    page.edit(changes);
    const ledger=page.select(24);
    assert(ledger.includes('140,160')&&ledger.includes(metered)&&ledger.includes(billed));
    assert(ledger.includes(allocated+' allocated GPU-hours'));
    assert.match(ledger,/activity is (unknown|unmeasured)/i);
  }
  page.edit({used:0});
  const idle=page.select(24);
  assert.match(idle,/140,128/);
  assert.match(idle,/46,720 allocated GPU-hours/);
  assert.doesNotMatch(idle,/548 node-hours/);
});

test('the hours article distinguishes one-month contribution and project costs',()=>{
  const article=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/blog.html'),'utf8');
  assert.match(article,/href="index.html#portfolio">[^<]*contribution/i);
  assert.match(article,/href="index.html#sim-portfolio">[^<]*project cost/i);
  assert.match(article,/idle hours stay exclusive unless the contract allows reuse/);
});
