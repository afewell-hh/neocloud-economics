// Local sensitivity checks only. No network, external quotes, or write operations.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const E=require('../../economy/model');
const book=require('../../economy/releases/2026-12-21.1.json');
const p=E.params(book);
const cited=Object.keys(book.sources).filter(k=>new URL(book.sources[k].url).hostname.endsWith('hedgehog.cloud'));
assert.deepEqual(cited.sort(),['eth','plan','rent','speed']);
const ids=book.inputs.filter(i=>i.sources.some(k=>cited.includes(k))).map(i=>i.id);
assert.deepEqual(ids.sort(),['fill','haircut','hurdle','ibDelay','oc','ocDelay','premium','reserved','sx','sxDelay']);
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,`${x} vs ${y}`);
const metrics=['cash','profit','npv'];
const run=(key,changes={},service='wholesale')=>{
  const q=E.params(book,changes);
  return E.project(q,key,service,q[key+'Delay']+1);
};
function gaps(changes) {
  const x=run('sx',changes),y=run('oc',changes);
  return Object.fromEntries(metrics.map(k=>[k,y[k]-x[k]]));
}
const months=E.months;
const factor=Array.from({length:months},(_,i)=>(1+p.hurdle/100)**(-(i+1)/12)).reduce((a,b)=>a+b);
const initial=12*(96000-38400);
const tie=initial/factor;
assert.equal(p.debt,0);
assert.equal(months,36);
for(const [sx,oc] of [[96000,38400],[96000,96000],[38400,38400],[38400,96000]]) {
  for(const extra of [0,19200,20000,tie,23000]) {
    const result=gaps({sx,oc,ocRun:p.sxRun+extra});
    close(result.cash,12*(sx-oc)-months*extra);
    close(result.profit,result.cash);
    close(result.npv,12*(sx-oc)-factor*extra);
  }
}
console.log('PV factor, monthly NPV tie:',factor,tie);
const rounded=x=>Object.fromEntries(metrics.map(k=>[k,Math.round(x[k])]));
console.table(Object.entries({reference:{},equal:{oc:p.sx},reverse:{sx:p.oc,oc:p.sx},
  extra20000:{ocRun:p.sxRun+20000},extra23000:{ocRun:p.sxRun+23000},late:{ocDelay:3}})
  .map(([test,c])=>({test,...rounded(gaps(c))})));

const cases=[{}, {sxDelay:3},{ocDelay:3},{ibDelay:3},{reserved:6},{reserved:8},
  {haircut:0},{haircut:20},{fill:75},{fill:95},{hurdle:8},{hurdle:16},{premium:8},{premium:10}];
console.table(cases.map(c=>{
  const scores=['wholesale','buy','build'].map(s=>run('sx',c,s));
  const best=scores.reduce((a,b)=>a.npv>b.npv?a:b);
  const key=Object.keys(c)[0];
  const fabric=key?.endsWith('Delay')?key.slice(0,2):'sx';
  const service=key==='premium'?'build':'wholesale';
  const result=run(fabric,c,service);
  if(!key?.endsWith('Delay')) close(gaps(c).npv,initial);
  return {change:JSON.stringify(c),fabric,service,...rounded(result),
    sxWinner:['wholesale','buy','build'][scores.indexOf(best)],
    sxWholesale:Math.round(scores[0].npv),sxBuy:Math.round(scores[1].npv),sxBuild:Math.round(scores[2].npv)};
}));

// Synthetic quote entry through the same validated input IDs as the simulator.
// Per-switch purchase and total monthly network spend must have matching scope.
const quote=(x,y)=>gaps({sx:x.unit,oc:y.unit,sxRun:x.monthly,ocRun:y.monthly});
const a={unit:60000,monthly:14000},b={unit:55000,monthly:16000};
for(const k of metrics) close(quote(a,b)[k],-quote(b,a)[k]);
assert.throws(()=>quote(a,{unit:50000}));
console.log('Synthetic B minus A',rounded(quote(a,b)));
