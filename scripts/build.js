const fs=require('node:fs');
const read=x=>fs.readFileSync(x,'utf8');

function schedulePage(navigation) {
  const source = fs.readFileSync('lib/explorer/schedule.js');
  const hash = require('node:crypto').createHash('sha256').update(source).digest('hex');
  if (hash !== 'd0f0c7ced3f7247ae34e7cae625d9f22b3fa86a5df7ac497cd3d23cbf3dc89ba') {
    throw new Error('Schedule source changed. Review browser compatibility before rebuilding.');
  }
  return read('web/schedule.html')
    .replace('<!--navigation-->', navigation)
    .replace('/*styles*/', () => read('web/schedule.css'))
    .replace('/*source*/', () => source.toString())
    .replace('/*reader*/', () => read('web/schedule.js'));
}

if (process.argv[2] === '--schedule-preview') {
  process.stdout.write(schedulePage(''));
  return;
}

const schedule = schedulePage('<a href="index.html#market">← Market data</a>');
const mixCode = `(() => {
const module = {exports: {}};
${read('lib/explorer/mix.js')}
${read('web/mix.js')}
})();`;
new (require('node:vm').Script)(mixCode);
const mixPage = read('web/mix.html')
  .replace('/*styles*/', () => read('web/mix.css'))
  .replace('/*code*/', () => mixCode);
const {book,validateAll}=require('./catalog');
validateAll();
const catalog=JSON.stringify(book).replaceAll('<','\\u003c');
const engine=require('node:crypto').createHash('sha256').update(read('economy/model.js')).digest('hex');
const core='const ENGINE='+JSON.stringify(engine)+';const CATALOG='+catalog+';\n'+read('economy/model.js')+'\n';
const portfolio=read('economy/portfolio.js')+'\n'+read('web/portfolio-simulator.js');
const portfolioHash=require('node:crypto').createHash('sha256').update(portfolio).digest('hex');
const simulator='const PORTFOLIO_ENGINE='+JSON.stringify(portfolioHash)+';\n'+portfolio+'\n';
const shared=core+simulator;
const archive=require('./history/ledger').ordered(require('../history/eia/backfill.json'));
const {rows,decisions}=require('../web/outlook').outlook(book,engine,archive);
const inline=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const script=shared+'const OUTLOOK='+inline(rows)+';\n'+read('web/procurement.js')+'\n'+read('web/scenarios.js')+'\n'+read('web/replay.js')+'\n'+read('web/stress.js')+'\n'+read('web/strategy.js')+'\n'+read('web/portfolio.js')+'\n'+read('web/capacity.js')+'\n'+read('web/fabric.js')+'\n'+read('web/ui.js');
new (require('node:vm').Script)(script);
const html=read('web/index.html').replace('/*styles*/',()=>read('web/style.css')).replace('/*code*/',()=>script);
fs.mkdirSync('dist/releases',{recursive:true});
fs.writeFileSync('dist/schedule.html',schedule);
fs.writeFileSync('dist/mix.html',mixPage);
fs.writeFileSync('dist/index.html',html);
fs.writeFileSync('dist/release.json',JSON.stringify({snapshot:book.version,path:'releases/'+book.version+'.json',model:'model.js',sha256:engine},null,2));
fs.copyFileSync('economy/model.js','dist/model.js');
for(const file of fs.readdirSync('economy/releases').filter(x=>x.endsWith('.json'))){
  fs.copyFileSync('economy/releases/'+file,'dist/releases/'+file);
}
// Only committed EIA publications. Exclude the daily collection and pending evidence.
const editions=archive.map(({publishedOn,capturedAt,calendar,values})=>({publishedOn,capturedAt,calendar,values}));
const services=core+'const STUDIES='+inline(decisions)+';const EDITIONS='+inline(editions)+';\n'+read('web/decisions.js')+'\n'+read('web/services.js');
new (require('node:vm').Script)(services);
fs.writeFileSync('dist/services.html',read('web/services.html')
  .replace('/*styles*/',()=>read('web/services.css')).replace('/*code*/',()=>services));

const {portfolioMonth}=require('../web/portfolio');
const calendars=[{first:32,second:8},{first:20,second:20}].map(demand=>{
  const {rows,best}=portfolioMonth({...demand,rent:35040,rate:9,used:548,support:67000,start:-1});
  return {best,rows:rows.map(({net,denied})=>({net,denied}))};
});
for (const page of ['blog','blog-hourly','blog-return']) {
  const article=read('web/'+page+'.html').replace('/*styles*/',()=>read('web/blog.css'))
    .replace('/*months*/[]',()=>inline(calendars));
  fs.writeFileSync('dist/'+page+'.html',article);
}
