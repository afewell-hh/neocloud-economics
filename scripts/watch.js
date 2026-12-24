const fs=require('node:fs');
const {monitor}=require('./monitor');
const {book,validateAll,due}=require('./catalog');
const url=book.sources.router.url;
function proposed(data){
  if(!Array.isArray(data)) throw Error('Missing models');
  return book.inputs.filter(x=>x.sku).map(x=>{
    const match=data.filter(t=>t.id===x.sku);
    const raw=match.length===1?match[0].pricing?.[x.field]:undefined;
    if(typeof raw!=='string'||!/^\d+(?:\.\d+)?$/.test(raw)||Number(raw)>0.1)
      return {source:x.id,status:'unavailable',reason:'check_sku_or_units'};
    const value=Number((Number(raw)*1e6).toFixed(8));
    return {source:x.id,url,sku:x.sku,field:x.field,rawUsdPerToken:raw,unit:x.unit,baseline:x.value,value,
      status:value===x.value?'unchanged':!value||Math.abs(value-x.value)>=.25*x.value?'review':'proposed'};
  });
}
async function tokens(){
  try{
    const res=await fetch(url,{signal:AbortSignal.timeout(12000),redirect:'error'});
    if(!res.ok)throw Error();
    let size=0;const chunks=[];
    for await(const bytes of res.body){
      size+=bytes.length;if(size>12000000)throw Error();
      chunks.push(bytes);
    }
    return proposed(JSON.parse(Buffer.concat(chunks).toString()).data);
  }catch{return [{source:'router',status:'unavailable',reason:'request_or_schema_failed'}];}
}
// Daily move keeps the monitor's previous-publication basis. The release basis is separate.
// Top-level status is the release disposition, escalated to review by either basis.
function compareRelease(e,pinned){
  if(!e?.current)return e;
  e.daily={basis:'previous_published_observation',status:e.status,changeBps:e.changeBps,baseline:e.baseline};
  const changeBps=Math.round((e.current.value-pinned)*100);
  const flagged=Math.abs(changeBps)>=50;
  e.release={basis:'released_yield',status:flagged?'review':changeBps?'proposed':'unchanged',changeBps,pinned};
  e.pinned=pinned;
  e.statusBasis='overall: release comparison, escalated to review if the previous-publication or release move is flagged';
  e.status=e.daily.status==='review'||flagged?'review':e.release.status;
  return e;
}
function summaryLine(e){
  return '- '+e.source+' · '+(e.release?'overall status '+e.status+' · vs previous publication '+
    e.daily.status+' '+e.daily.changeBps+' bp · vs release '+e.release.status+' '+e.release.changeBps+' bp':e.status);
}
async function watch(){
  validateAll();
  const [r,extra]=await Promise.all([monitor(),tokens()]);
  r.snapshot=book.version;r.due=due(book,r.checkedAt.slice(0,10));r.events.push(...extra);
  const reference=book.inputs.find(x=>x.id==='yield3y');
  const treasury=r.events.find(x=>x.source==='treasury_3year_par_yield');
  if(treasury?.current)compareRelease(treasury,reference.value);
  for(const e of r.events){
    const v=e.value??e.current?.value??e.reason;
    e.eventId=[book.version,e.source,e.current?.date||r.checkedAt.slice(0,10),v].join('/');
    console.log(e.source,e.status,v);
  }
  fs.writeFileSync('events.json',JSON.stringify(r,null,2)+'\n');
  if(process.env.GITHUB_STEP_SUMMARY){
    const lines=r.events.map(summaryLine);
    lines.push(...r.due.map(x=>'- Due for review · '+x.key+' · '+x.due));
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
  }
}
module.exports={proposed,compareRelease,summaryLine};
if(require.main===module)watch();
