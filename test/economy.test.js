const assert=require('node:assert/strict');
const test=require('node:test');
const {book,validate,validateAll,due}=require('../scripts/catalog');
const {proposed}=require('../scripts/watch');
const E=require('../economy/model');
const p=E.params(book);
const close=(a,b)=>assert(Math.abs(a-b)<.01,a+' ≠ '+b);
test('capacity guide reconciles requests and allocations independently of invoices',()=>{
  const installed=32*8*730, reserved=24*8*730;
  let requested=0, served=0, denied=0, allocated=0, idle=0, available=0;
  for(let hour=0;hour<730;hour++){
    const orders=(hour<365?32:8)*8;
    const running=hour<548?24*8:0;
    const sold=Math.min(orders,(32-24)*8);
    requested+=orders;
    served+=sold;
    denied+=orders-sold;
    allocated+=running+sold;
    idle+=24*8-running;
    available+=32*8-24*8-sold;
  }
  assert.equal(requested,served+denied);
  assert.equal(allocated+idle+available,installed);
  assert.equal(reserved+served,installed);
  const guide=require('node:fs').readFileSync(require.resolve('../web/ui'),'utf8');
  for(const [label,value] of [['Monthly entitlement',reserved],['Hourly sales',served],
    ['Total billed',reserved+served],['Allocated to jobs',allocated],
    ['Exclusive idle time',idle],['Left after dispatch',available]]){
    assert.ok(guide.includes(`row('${label}','${value.toLocaleString('en-US')}')`),label);
  }
  assert.ok(guide.includes("row('Measured activity','Unknown')"));
  assert.ok(guide.includes(requested.toLocaleString('en-US')+' GPU-hours'));
  assert.ok(guide.includes(denied.toLocaleString('en-US')+' were denied'));
});

test('Every release is complete and reconciles',validateAll);
test('Missing observations, duplicate identifiers, bad units and invalid dates fail',()=>{
  for(const bad of [b=>b.inputs.push(b.inputs[0]),b=>b.inputs[0].unit='CNY',b=>b.inputs[6].sources=[],b=>b.sources.am.checked='2026-02-30',b=>b.inputs[4].value=64,b=>b.inputs.shift()]){
    const copy=structuredClone(book);bad(copy);assert.throws(()=>validate(copy));
  }
});
test('Review windows flag due sources without updating the release',()=>{
  const b=JSON.stringify(book);
  assert(due(book,'2026-12-24').some(x=>x.key==='router'));
  assert.equal(JSON.stringify(book),b);
});
test('Normalize input and output tokens separately. Do not treat absent data as free.',()=>{
  const ref=book.inputs.find(x=>x.sku);
  const sample={id:ref.sku,pricing:{prompt:'0.00000030',completion:'0.00000099'}};
  const records=proposed([sample]);
  close(records[0].value,.30);close(records[1].value,.99);
  assert.equal(records[2].status,'unavailable');
  assert.equal(proposed([sample,sample])[0].status,'unavailable');
});
test('Snapshot 1 revenue and switch delta',()=>{
  const base=E.params(require('../economy/releases/2026-12-21.1.json'));
  const r=E.project(base,'sx');
  assert.equal(r.q.servers,19200000);
  assert.equal(r.q.capex,21952000);
  assert.equal(r.q.switches-E.quote(base,'oc').switches,691200);
  assert.equal(r.rows[1].sales,0);
  assert.equal(r.rows[2].volume,158848);
  close(r.rows[2].sales,1000742.40);
  close(r.rows[13].rate,6.3);close(r.rows[14].rate,5.67);
  close(r.profit,-5427825.181);
  close(E.project({...base,capacity:600},'sx').tco-r.tco,-2880000);
  close(E.project({...base,haircut:0},'sx').rows[2].sales,1111936);
});
test('Reserved power constraints and zero resale assumption are separate',()=>{
  assert(!E.project({...p,capacity:1},'oc').feasible);
  assert.equal(E.project({...p,fill:0},'oc').unitCost,null);
  assert.throws(()=>E.params(book,{fill:101}));
  assert.throws(()=>E.params(book,{buildTime:2.5}));
});
test('Debt amortizes, residual proceeds arrive once, discounted cash and profit reconcile',()=>{
  for(const k of ['oc','sx','ib'])for(const debt of [0,50,90])for(const apr of [0,12])for(const resale of [0,20])for(const service of ['wholesale','buy','build']){
    const v={...p,debt,apr,resale,hurdle:0,[k+'Delay']:2,buyTime:2,buildTime:6};
    const r=E.project(v,k,service,3);
    const sum=key=>r.rows.reduce((s,x)=>s+x[key],0);
    assert.equal(r.rows.length,36);
    close(sum('principal'),r.q.debt);
    close(sum('sale'),r.q.servers*resale/100);
    close(sum('depreciation')+sum('sale'),r.q.capex);
    close(sum('profit'),r.profit);
    close(sum('net')+r.q.cash,r.cash);
    close(r.cash-v.budget,r.profit);
    close(r.npv,r.profit+r.interest);
    close(sum('fee'),r.sw.fee);
  }
});
test('The operator keeps wholesale during construction, never sells the same hour twice',()=>{
  const v={...p,sxDelay:2,buildTime:6,buyTime:2};
  for(const [kind,m] of [['buy',6],['build',10]]){
    const r=E.project(v,'sx',kind,3);
    assert.equal(r.rows[m-2].stage,'Wholesale');
    assert.equal(r.rows[m-1].stage,'Managed');
    assert.ok(r.rows.every(x=>x.volume<=256*730));
    assert.throws(()=>E.project(v,'sx',kind,1));
    assert.throws(()=>E.project(v,'sx',kind,35));
  }
});

test('portfolio opt-in preserves the original release, saved inputs and first payment',()=>{
  const release=require('../economy/releases/2026-12-21.1.json');
  // Baseline from 9e98600, in cents. Order is wholesale, license, build.
  const reference={
    sx:[[1957217482,-542782518,-807268258],[2154241132,-345758868,-645659563],[2283430254,-216569746,-559376116]],
    ib:[[1967942482,-532057518,-796543258],[2164966132,-335033868,-634934563],[2294155254,-205844746,-548651116]],
    oc:[[2026337482,-473662518,-738148258],[2223361132,-276638868,-576539563],[2352550254,-147449746,-490256116]]
  };
  const params=E.params(release);
  const saved=JSON.stringify({f:'sx',kind:'wholesale',m:3,d:0,v:{server:610000}});
  const replay=()=>{
    const {f,kind,v,d}=JSON.parse(saved);
    return E.project(E.params(release,v),f,kind,d);
  };
  const before=replay();
  const portfolio=require('../economy/portfolio');
  portfolio.project(params,'sx',{reserved:0,replace:false,rent:0,rate:0,support:0,
    usageCost:0,thresholdBps:0,creditPct:0,intervals:[{hours:730,jobs:[],demand:0,load:0}]});
  assert.deepEqual(replay(),before);
  assert.deepEqual(params,E.params(release));
  for(const fabric of Object.keys(reference)){
    for(const [i,kind] of ['wholesale','buy','build'].entries()){
      const r=E.project(params,fabric,kind,3);
      assert.equal(r.rows.find(row=>row.sales>0).m,3);
      close(r.rows[2].sales,1000742.40);
      assert.deepEqual([r.cash,r.profit,r.npv].map(x=>Math.round(x*100)),reference[fabric][i]);
    }
  }
});
