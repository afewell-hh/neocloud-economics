const fs=require('node:fs');
const assert=require('node:assert/strict');
const E=require('../economy/model.js');
const current=fs.readFileSync('economy/CURRENT','utf8').trim();
const release=file=>JSON.parse(fs.readFileSync('economy/releases/'+file+'.json','utf8'));
const book=release(current);
const required=Object.fromEntries(require('../economy/contract.json').map(([id,unit])=>[id,unit]));
function isDay(d){
  return /^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
}
function validate(b){
  assert(isDay(b.asOf)&&b.version.startsWith(b.asOf+'.')&&/^\d+$/.test(b.version.split('.')[1])&&b.version.split('.').length===2);
  const ids=new Set();
  for(const [id,s] of Object.entries(b.sources)){
    assert(/^[a-zA-Z][a-zA-Z0-9]*$/.test(id)&&s.label&&s.observation&&isDay(s.checked)&&s.checked<=b.asOf);
    assert(new URL(s.url).protocol==='https:'&&Number.isInteger(s.reviewDays)&&s.reviewDays>0);
  }
  for(const x of b.inputs){
    assert(/^[a-zA-Z][a-zA-Z0-9]+$/.test(x.id)&&!ids.has(x.id)&&x.label&&x.group&&x.method&&x.unit);
    assert(['Assumption','Benchmark','Listing','Model','Specification','Estimate'].includes(x.kind));
    assert(Number.isFinite(x.min)&&Number.isFinite(x.max)&&x.min<=x.max);
    assert(x.kind==='Assumption'||x.sources.length);
    for(const k of x.sources) assert(Object.hasOwn(b.sources,k));
    if(required[x.id]) assert(x.unit===required[x.id]&&!x.contextOnly);
    else assert.equal(x.contextOnly,true);
    ids.add(x.id);
  }
  for (const id in required) assert(ids.has(id),'Missing '+id);
  const p=E.params(b);
  assert(p.nodes===32&&p.perNode===8);
  for(const k of Object.keys(E.fabrics)){
    const r=E.project(p,k);
    assert(Number.isFinite(r.tco)&&Math.abs(r.cash-p.budget-r.profit)<.01);
  }
}
function due(b,now){
  return Object.entries(b.sources).map(([key,s])=>({key,due:new Date(Date.parse(s.checked)+86400000*s.reviewDays).toISOString().slice(0,10)}))
    .filter(s=>s.due<=now);
}
function validateAll(){
  const files=fs.readdirSync('economy/releases').filter(x=>x.endsWith('.json'));
  for(const file of files){
    const b=release(file.slice(0,-5));validate(b);assert.equal(file,b.version+'.json');
  }
  assert.equal(current,book.version);
}
module.exports={book,validate,validateAll,due};
if(require.main===module){validateAll();console.log(book.version,book.inputs.length,'inputs');}
