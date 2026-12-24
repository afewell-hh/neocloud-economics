const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const E=require('../economy/model');
const {book}=require('../scripts/catalog');
const {analyze,render,parse}=require('../scripts/service-choice');

const close=(a,b,t=1e-6)=>assert(Math.abs(a-b)<=t*Math.max(1,Math.abs(a),Math.abs(b)),a+' vs '+b);
const model=(fabric,kind,changes={})=>{
  const p=E.params(book,changes);
  return E.project(p,fabric,kind,kind==='wholesale'?0:p[fabric+'Delay']+1);
};
const path=(a,kind)=>a.paths.find(x=>x.kind===kind);

test('default ledger reproduces the model for all three paths',()=>{
  const a=analyze(),w=model('sx','wholesale');
  assert.equal(a.fabric,'sx');
  assert.equal(a.decision,3);
  for(const kind of ['wholesale','buy','build']){
    const r=model('sx',kind),x=path(a,kind);
    assert.equal(x.npv,r.npv);
    close(x.incremental,r.npv-w.npv);
    assert.equal(x.fee,r.sw.fee);
    assert.equal(x.feasible,r.feasible);
    assert.equal(x.launch,kind==='wholesale'?null:3+r.sw.lead+1);
    assert.equal(x.monthly,kind==='wholesale'?0:r.sw.monthly);
  }
  assert.equal(path(a,'buy').launch,6);
  assert.equal(path(a,'build').launch,10);
  assert.equal(path(a,'wholesale').incremental,0);
});

test('thresholds replay through the model',()=>{
  for(const fabric of ['sx','ib','oc'])for(const [rate,fill] of [[undefined,undefined],[6,50],[12,95]]){
    const changes={};if(rate!==undefined)changes.premium=rate;if(fill!==undefined)changes.managedFill=fill;
    const a=analyze({fabric,rate,fill}),w=model(fabric,'wholesale');
    for(const kind of ['buy','build'])for(const [v,id] of [['rate','premium'],['fill','managedFill']]){
      const m=a.thresholds[kind][v];
      if(m.matchWholesale.status==='crossing')close(model(fabric,kind,{...changes,[id]:m.matchWholesale.value}).npv,w.npv,1e-7);
      if(m.zeroNpv.status==='crossing')close(model(fabric,kind,{...changes,[id]:m.zeroNpv.value}).npv,0,1e-7);
      for(const t of ['matchWholesale','zeroNpv'])if(m[t].status==='crossing'){
        assert(m[t].value>=m[t].min&&m[t].value<=m[t].max);
        // an independent step slightly to each side flips the sign of the gap
        const g=x=>model(fabric,kind,{...changes,[id]:x}).npv-(t==='zeroNpv'?0:w.npv);
        const e=1e-3;
        if(m[t].value-e>=m[t].min&&m[t].value+e<=m[t].max)assert(g(m[t].value-e)*g(m[t].value+e)<0);
      }
    }
  }
});

test('default thresholds are inside the range at known values',()=>{
  const t=analyze().thresholds;
  for(const k of ['buy','build'])for(const v of ['rate','fill'])for(const n of ['matchWholesale','zeroNpv'])assert.equal(t[k][v][n].status,'crossing');
  assert(t.buy.rate.zeroNpv.value>t.buy.rate.matchWholesale.value);
  assert(t.buy.fill.zeroNpv.value>t.buy.fill.matchWholesale.value);
});

test('low and high sales cases',()=>{
  const lo=analyze({rate:4,fill:40}),hi=analyze({rate:14,fill:100});
  for(const k of ['buy','build']){
    assert(path(lo,k).incremental<0);
    assert(path(hi,k).incremental>0);
    assert(path(hi,k).npv>path(lo,k).npv);
  }
  // at a high entered price the matching rate is a crossing below the entered rate
  const m=hi.thresholds.buy.rate.matchWholesale;
  assert(m.status==='crossing'&&m.value<14);
  // low case: fill needed to reach zero NPV exceeds 100% and is reported, not clamped
  const z=lo.thresholds.buy.fill.zeroNpv;
  assert.equal(z.status,'unreachable-in-range');
  assert(z.outside>100&&z.value===null);
  assert.match(render(lo),/not reachable/);
});

test('alternative fabrics use their own delay and capital',()=>{
  for(const fabric of ['ib','oc']){
    const a=analyze({fabric}),r=model(fabric,'wholesale');
    assert.equal(a.decision,book.inputs.find(x=>x.id===fabric+'Delay').value+1);
    assert.equal(path(a,'wholesale').npv,r.npv);
    assert.equal(path(a,'buy').npv,model(fabric,'buy').npv);
  }
  assert.notEqual(analyze({fabric:'ib'}).capex,analyze({fabric:'sx'}).capex);
});

test('zero volume and zero rate are reported honestly',()=>{
  const z=analyze({fill:0}),w=model('sx','wholesale');
  for(const k of ['buy','build']){
    assert.equal(model('sx',k,{managedFill:0}).rows.filter(r=>r.stage==='Managed').every(r=>r.volume===0),true);
    assert(path(z,k).incremental<0);
    for(const t of ['matchWholesale','zeroNpv'])assert.equal(z.thresholds[k].rate[t].status,'no-sensitivity');
  }
  assert.match(render(z),/unavailable: no sensitivity/);
  const r0=analyze({rate:0});
  for(const k of ['buy','build']){
    assert(path(r0,k).incremental<0);
    for(const t of ['matchWholesale','zeroNpv'])assert.equal(r0.thresholds[k].fill[t].status,'unreachable-in-range');
  }
  close(path(z,'wholesale').npv,w.npv);
  assert.doesNotMatch(render(r0)+render(z),/NaN|Infinity|undefined/);
});

test('low rates show no attainable fill and never print negative requirements',()=>{
  for(const rate of [0,0.1])for(const fill of [0,75]){
    const a=analyze({rate,fill}),md=render(a);
    for(const k of ['buy','build'])for(const n of ['matchWholesale','zeroNpv']){
      const f=a.thresholds[k].fill[n];
      assert.equal(f.status,'unreachable-in-range');
      assert(f.outside<f.min&&f.value===null&&f.replay===null);
    }
    assert.match(md,/no attainable fill in the catalog range 0\.0000% to 100\.0000%: revenue per extra billed hour does not cover incremental energy/);
    assert.doesNotMatch(md,/needs [-−]|[-−]\d+\.\d+%|NaN|Infinity|undefined/);
  }
  assert.match(render(analyze({rate:0,fill:0})),/unavailable: no sensitivity/);
  assert.match(render(analyze({rate:0.1,fill:75})),/\*\*\$[\d.]+ \/GPU-hr\*\*/);
  assert.doesNotMatch(render(analyze({rate:4,fill:40})),/no attainable/);
});

test('evidence wording is context only and states feasibility and launch assumptions',()=>{
  const md=render(analyze());
  assert.doesNotMatch(md,/no external evidence/);
  for(const re of [/context for the price level only/,/do not confirm this scenario/,/only funding, cash and power capacity/,/not test market demand or returns/,/immediately at launch at the entered fill share/])assert.match(md,re);
});

test('corrected copy replaces the two inaccurate sentences',()=>{
  for(const o of [{},{rate:4,fill:40}]){
    const md=render(analyze(o));
    assert.doesNotMatch(md,/have no cited source of their own/);
    assert.doesNotMatch(md,/none is printed/);
    assert.match(md,/Assumptions are scenario choices\. The source count refers to the original catalog entry\./);
    assert.match(md,/Figures above the maximum illustrate the shortfall and cannot be achieved within the model\./);
  }
});

test('invalid inputs are rejected',()=>{
  for(const o of [{fabric:'xx'},{rate:-1},{rate:101},{fill:-0.1},{fill:100.1},{rate:NaN},{fill:Infinity}])
    assert.throws(()=>analyze(o),o.toString());
  for(const argv of [['--bogus','1'],['--rate'],['--rate','abc'],['--fill',''],['--fill','1e2'],['--rate','--fill','5']])
    assert.throws(()=>parse(argv));
  assert.deepEqual(parse(['--fabric','oc','--rate','8.5','--fill','70']),{fabric:'oc',rate:8.5,fill:70});
});

test('report text covers aging, fill, evidence and the original-project distinction',()=>{
  const md=render(analyze());
  for(const re of [/Original project vs the switch/,/Aging/,/Managed fill is the percentage/,/not an investment recommendation/,/Assumption/,/Match wholesale/,/Zero project NPV/])assert.match(md,re);
  assert.doesNotMatch(md,/NaN|Infinity|undefined/);
});

test('command line prints the report and rejects bad input',()=>{
  const text=execFileSync(process.execPath,['scripts/service-choice.js','--fabric','ib','--rate','10','--fill','80']).toString();
  assert.match(text,/Service choice · InfiniBand/);
  assert.throws(()=>execFileSync(process.execPath,['scripts/service-choice.js','--fill','200'],{stdio:'pipe'}));
});
