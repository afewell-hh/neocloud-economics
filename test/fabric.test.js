const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../economy/model');
const book=require('../economy/releases/2026-12-21.1.json');
const F=require('../web/fabric');
const p=E.params(book);
const example=k=>F.example(k,p);
const calc=v=>F.evaluate(E,book,v);
const close=(x,y)=>assert.ok(Math.abs(x-y)<.0001,x+' vs '+y);

test('catalog quotes reproduce both wholesale projects',()=>{
  const [a,b]=example('catalog').map(calc);
  assert.equal(a.total-b.total,691200);
  for(const [i,r] of [a,b].entries()){
    const ref=E.project(p,i?'oc':'sx');
    for(const k of ['cash','profit','npv'])close(r.project[k],ref[k]);
  }
});

test('mixed routes replace both optical ends and both fiber runs per copper group',()=>{
  const [a,b]=example('mixed').map(calc);
  assert.deepEqual(b.parts,{modules:388800,fiber:43200,copper:24000,total:456000,
    hostEnds:176,switchEnds:688,assemblies:80});
  assert.equal(b.switches,648000);
  assert.equal(a.upfront,1160000);
  assert.equal(b.upfront,1118000);
  assert.equal(a.total,1592000);
  assert.equal(b.total,1622000);
  for(const k of ['cash','profit'])close(b.project[k]-a.project[k],-30000);
  let pv=42000;
  for(let m=1;m<=36;m++)pv-=2000/1.12**(m/12);
  close(b.project.npv-a.project.npv,pv);
});

test('sourcing and brand have no effect, timing and recurring prices do',()=>{
  const [v,w]=example('equal');
  Object.assign(w,{policy:'original',name:'Spectrum-X'});
  assert.deepEqual(calc(v),calc(w));
  w.monthly=250;
  assert.equal(calc(w).total-calc(v).total,9000);
  w.monthly=0;
  w.delay++;
  assert.equal(calc(w).total,calc(v).total);
  assert.ok(calc(w).project.npv<calc(v).project.npv);
});

test('asymmetric ends, full optical and all copper',()=>{
  const v=example('mixed')[1];
  Object.assign(v.routes[0],{type:'mm',end1:100,end2:200,cable:5});
  v.optics=0;
  const m=F.media(v);
  assert.equal(m.hostEnds,256);
  assert.equal(m.switchEnds,768);
  assert.equal(m.total,80*310+432*1100);
  v.optics=100;
  assert.equal(F.media(v).total,m.fiber);
  for(const r of v.routes)Object.assign(r,{type:'copper',end1:'',end2:'',cable:100});
  assert.equal(F.media(v).total,51200);
});

test('incomplete, excessive or invalid routes cannot generate a ranking',()=>{
  for(const change of [{count:175},{count:177},{count:176.5},{length:0},{length:''},
    {type:'invalid'},{tier:'missing'},{end1:''},{end2:-1},{cable:NaN}]){
    const v=example('mixed')[1];
    Object.assign(v.routes[1],change);
    assert.throws(()=>calc(v));
  }
  const v=example('mixed')[1];
  v.routes.pop();
  assert.throws(()=>calc(v),/Leaf to spine needs 256/);
});

test('unknowns differ from explicit zero prices',()=>{
  const v=example('blank')[0];
  assert.throws(()=>calc(v));
  for(const key of ['unit','license','spares','support','monthly','delay','bundle'])v[key]=0;
  assert.equal(calc(v).total,0);
  for(const change of [{delay:.1},{unit:Infinity},{unit:-10},{support:''},{monthly:''},
    {discount:101},{discount:-1},{bundle:''},{mode:'bad'}]){
    assert.throws(()=>calc({...v,...change}));
  }
});

const sensitivity=(kw,rate=p.energy,pue=p.pue,saving=50000)=>{
  const [a,b]=example('equal');
  b.bundle-=saving;
  return F.electricity(E,p,calc(a),calc(b),kw,rate,pue);
};

test('electricity reconciles with 36 ledger entries including commissioning',()=>{
  const x=sensitivity(14.16);
  const [a,b]=example('equal');
  const ref=calc(a).project;
  const changed=E.project(E.params(book,{sx:b.unit,extra:p.extra+14.16,etherMedia:b.bundle-50000}),'sx');
  close(x.kwh,465156);
  close(x.bill,46841.2092);
  close(x.cost,ref.cash-changed.cash);
  close(x.cost,ref.profit-changed.profit);
  close(x.energyNPV,-39521.95032374933);
  close(x.adjusted,changed.npv-ref.npv);
  close(x.tieRate,.1273975590464448);
  close(x.tieKw,17.91409569);
  assert.ok(sensitivity(17.914).adjusted>0);
  assert.ok(sensitivity(17.915).adjusted<0);
  assert.ok(sensitivity(14.16,.127397).adjusted>0);
  assert.ok(sensitivity(14.16,.127398).adjusted<0);
  close(sensitivity(14.16,.14).adjusted,-4946.10769935);
});

test('swapping offers and draw reverses differences and preserves the crossover',()=>{
  const [a,b]=example('mixed').map(calc);
  const x=F.electricity(E,p,a,b,-14.16,.1,1.25);
  const y=F.electricity(E,p,b,a,14.16,.1,1.25);
  for(const k of ['gap','energyNPV','adjusted','kwh','bill','cost','tieKw'])close(x[k],-y[k]);
  assert.ok(x.tieRate>0);
  close(x.tieRate,y.tieRate);
  close(x.gap,-18749.508219);
});

test('equal, inclusive and reinforcing power assumptions have no positive rate crossover unless tradeoffs exist',()=>{
  const free=sensitivity(14.16,0);
  assert.equal(free.tieKw,null);
  close(free.bill,0);
  close(free.adjusted,50000);
  assert.ok(free.tieRate>0);
  assert.equal(sensitivity(-14.16).tieRate,null);
  assert.equal(sensitivity(0).tieRate,null);
  const tie=sensitivity(0,.1,1,0);
  assert.equal(tie.tieRate,null);
  close(tie.adjusted,0);
  close(sensitivity(-1,.1,1,0).kwh,-26280);
  assert.ok(sensitivity(-1,.1,1,0).adjusted>0);
});

test('unknown, invalid or nonfinite energy assumptions fail closed',()=>{
  for(const args of [[''],[1,''],[1,.1,''],[Infinity],[1,-.1],[1,.1,.5],[1,.1,4],[1,.1,NaN]])
    assert.throws(()=>sensitivity(...args));
});

test('a marginal tariff leaves the existing commissioning and sales gap in place',()=>{
  const [a,b]=example('equal');
  b.delay=4;
  const gap=calc(b).project.npv-calc(a).project.npv;
  assert.ok(gap<0);
  for(const rate of [0,.14]){
    const x=F.electricity(E,p,calc(a),calc(b),10,rate,1.2);
    close(x.adjusted,gap-10*730*1.2*rate*30.37475410978);
  }
});
