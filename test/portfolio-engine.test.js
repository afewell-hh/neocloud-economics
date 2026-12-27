const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../economy/model');
const P=require('../economy/portfolio');
const p=E.params(require('../economy/releases/2026-12-21.1.json'));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' differs from '+b);
const ids=n=>Array.from({length:n},(_,i)=>i);
const block=(hours,jobs,demand,extra={})=>({hours,jobs,demand,load:1,...extra});
function fixture(reserved=24,first=32,second=8){
  const jobs=ids(reserved);
  return {reserved,rent:35040,rate:9,usageCost:1,support:67000,replace:true,
    thresholdBps:50,creditPct:10,intervals:[
      block(365,jobs,first),block(183,jobs,second),block(182,[],second)
    ]};
}
function failure(n,half,replace=true){
  const plan=fixture(n);
  const original=plan.intervals[half];
  plan.intervals.splice(half,1,{...original,hours:4,failed:[0]},{...original,hours:original.hours-4});
  return {...plan,replace};
}
function reconcile(r){
  assert.equal(r.allocated+r.idle+r.held+r.free+r.offline,186880);
  assert.equal(r.requested,r.metered+r.denied);
  assert.equal(r.reservedDemand,r.delivered+r.missed);
  assert.equal(r.allocated,r.metered+r.delivered);
  assert.equal(r.billed,r.entitlement+r.metered);
}

test('replay both explorer calendars across every whole-node split',()=>{
  for(const [first,second,best] of [[32,8,24],[20,20,12]]){
    const results=ids(33).map(n=>{
      const r=P.month(p,fixture(n,first,second));
      reconcile(r);
      const sold=365*(Math.min(32-n,first)+Math.min(32-n,second));
      assert.equal(r.requested,14600*8);
      assert.equal(r.contribution,30656*n+64*sold-67000);
      return r.contribution;
    });
    assert.equal(results.indexOf(Math.max(...results)),best);
  }
  const r=P.month(p,fixture());
  assert.deepEqual([r.contribution,r.allocated,r.idle,r.denied],[1042504,151936,34944,70080]);
});

test('replacements displace only sales that would otherwise fit',()=>{
  for(const half of [0,1])for(const n of [0,23,24,32])for(const replace of [true,false]){
    const r=P.month(p,failure(n,half,replace));
    reconcile(r);
    const credit=n>0 && (!replace || n===32);
    assert.equal(r.credit,credit?3504:0);
    assert.equal(r.contribution-P.month(p,fixture(n)).contribution,
      credit?-3472:half===1 && n<24?0:-256);
  }
});

test('explicit release allows new billing, exclusive idle and failed nodes cannot be sold',()=>{
  const plan=fixture(32);
  const run=extra=>P.month(p,{...plan,intervals:[block(730,[],32,extra)]});
  const locked=run({}),released=run({released:[0,1],failed:[0]});
  reconcile(locked);
  reconcile(released);
  assert.equal(locked.metered,0);
  assert.equal(locked.idle,186880);
  assert.equal(released.metered,5840);
  assert.equal(released.billed,186880+5840);
  assert.equal(released.credit,0);
});

test('simultaneous failures use healthy spares then hourly pool before missing one contract',()=>{
  const plan={...fixture(29),spares:2,intervals:[
    block(4,ids(29),32,{failed:[30,2,1,0]}),block(726,ids(29),32)
  ]};
  const r=P.month(p,plan);
  reconcile(r);
  assert.deepEqual([r.moved,r.missed,r.credit,r.metered,r.held],[64,32,3504,726*8,726*16]);
  assert.equal(r.missedHours[2],4);
  const disrupted=hours=>block(hours,[0],0,{failed:[0]});
  const check=h=>P.month(p,{...plan,replace:false,thresholdBps:1000,
    intervals:[disrupted(70),block(660-h,[],0),disrupted(h)]});
  assert.equal(check(3).credit,0);
  assert.equal(check(4).credit,3504);
});

test('load, billing and idle electricity move independently',()=>{
  const run=(n,demand,load,rate=9)=>P.project(p,'sx',{...fixture(n),rate,
    intervals:[block(730,[],demand,{load})]}).rows[2];
  const idle=run(0,0,1),sold=run(32,0,1),half=run(0,32,.5),full=run(0,32,1);
  assert.equal(idle.volume,0);
  assert.equal(sold.volume,186880);
  close(idle.kw,(32*15*.35+60)*1.25);
  close(sold.kw,idle.kw);
  close(half.kw,(idle.kw+full.kw)/2);
  close(half.sales,full.sales);
  close(full.kw,run(0,32,1,5).kw);
});

test('independent cash and NPV reconstruction with opening rent and anniversary decay',()=>{
  const result=P.project(p,'sx',fixture());
  let cash=25000000-21952000,pv=-21952000;
  for(const r of result.rows){
    const online=r.m>2, factor=online ? 0.9**Math.floor((r.m-3)/12):0;
    const upfront=840960*factor;
    const electricity=((32*15*.35+60)*730+(online?18992*15*.65:0))*1.25*.1007;
    const closing=420480*factor-356000-electricity-(online?218936:0);
    cash+=upfront+closing;
    pv+=upfront/1.12**((r.m-1)/12)+closing/1.12**(r.m/12);
    close(r.opening,upfront);
    close(r.energy,electricity);
    close(r.cash,cash);
  }
  close(result.npv,pv);
  close(result.cash,cash);
  close(result.profit,cash-25000000);
});

test('credits accrue once, settle next opening or at terminal close, and debt stays outside NPV',()=>{
  for(const key of Object.keys(E.fabrics)){
    const v={...p,debt:50,resale:20,decay:0};
    const plans=Array.from({length:36-v[key+'Delay']},()=>fixture());
    plans[0]=plans[plans.length-1]=failure(24,0,false);
    plans[1]=fixture(0);
    const result=P.project(v,key,plans),first=result.rows[result.q.delay],next=result.rows[result.q.delay+1];
    assert.equal(first.pending,3504);
    assert.equal(next.opening,-3504);
    assert.equal(next.creditPaid,3504);
    assert.equal(result.rows.at(-1).pending,0);
    assert.equal(result.rows.at(-1).creditPaid,3504);
    const sum=k=>result.rows.reduce((s,r)=>s+r[k],0);
    close(sum('sales'),result.received);
    close(sum('profit'),result.profit);
    close(result.received-result.tco-result.interest,result.profit);
    close(result.cash-v.budget,result.profit);
    close(result.npv,P.project({...v,debt:0},key,plans).npv);
    close(result.lowest,Math.min(result.q.cash,...result.rows.flatMap(r=>[r.cash,r.cash-r.net+r.opening])));
  }
});

test('invalid inventory and incomplete calendars fail closed',()=>{
  const one=fixture();
  for(const change of [{reserved:33},{spares:9},{thresholdBps:10001},{support:-1},
    {rate:NaN},{replace:1},{usageCost:undefined},{typo:1},{intervals:[]}]){
    assert.throws(()=>P.month(p,{...one,...change}));
  }
  for(const change of [{jobs:[24]},{jobs:[0,0]},{released:[0]},{failed:[32]},{hours:729},
    {hours:731},{hours:0},{load:1.1},{demand:1.5},{unavailable:[0]}]){
    assert.throws(()=>P.month(p,{...one,intervals:[block(730,[0],1,change)]}));
  }
  assert.throws(()=>P.project(p,'sx',[one]));
});
