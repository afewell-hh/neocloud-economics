const E=require('../economy/model');
const {book,validateAll}=require('./catalog');
validateAll();
const p=E.params(book);
console.log('## '+book.version+' · 36-month comparison in USD');
console.log('| Fabric | Service | Initial capital | Total cost | Profit before tax | Project NPV | Min cash | Fundable |');
console.log('|---|---|---:|---:|---:|---:|---:|:---:|');
for(const k in E.fabrics){
  for(const kind of ['wholesale','buy','build']){
    const d=p[k+'Delay']+1;
    if(d+E.platform(p,kind).lead>=E.months)continue;
    const r=E.project(p,k,kind,d);
    console.log('| '+[E.fabrics[k].name,kind,...[r.q.capex,r.tco,r.profit,r.npv,r.lowest].map(Math.round),r.feasible?'yes':'no'].join(' | ')+' |');
  }
}
console.log('\nService investments occur at the close of the first billable month. No financing in TCO or project NPV.');
