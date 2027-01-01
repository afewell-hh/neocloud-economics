// Read-only wholesale rental cost report. Compares receipts per billed hour with each TCO line.
// Run from the repository root: node scripts/rental-cost.js [--fabric sx|ib|oc] [--rate USD] [--fill PCT] [--resale PCT]
const E=require('../economy/model');
const {book,validateAll}=require('./catalog');

const TOLERANCE=1e-6; // USD, relative to the larger magnitude, for float reconciliation
const sum=a=>a.reduce((x,y)=>x+y,0);
const ratio=(a,b)=>b>0?a/b:null; // null means unavailable
const hourlyError='Check --fill: billed hours are too small to calculate hourly costs';
const optionNames=new Set(['fabric','rate','fill','resale']);

function reportOptions(options){
  if(!options||typeof options!=='object'||Array.isArray(options)||
    ![Object.prototype,null].includes(Object.getPrototypeOf(options)))
    throw Error('Expected a plain object of rental options');
  const data=Object.create(null);
  for(const key of Reflect.ownKeys(options)){
    if(!optionNames.has(key))throw Error('Unknown option '+String(key));
    const field=Object.getOwnPropertyDescriptor(options,key);
    if(!Object.hasOwn(field,'value'))throw Error('Expected a data property for '+key);
    data[key]=field.value;
  }
  return data;
}

// rate: gross wholesale USD per GPU-hour BEFORE the model's haircut concession (input "reserved").
// fill: billed % of online capacity hours. resale: % of net server cost recovered at month 36.
function analyze(options={}){
  const {fabric='sx',rate,fill,resale}=reportOptions(options);
  if(typeof fabric!=='string')throw Error('Expected a string for fabric');
  if(!Object.hasOwn(E.fabrics,fabric))throw Error('Unknown fabric '+fabric+'. Use '+Object.keys(E.fabrics).join(', '));
  const changes={};
  for(const [id,v] of [['reserved',rate],['fill',fill],['resale',resale]])if(v!==undefined)changes[id]=v;
  const p=E.params(book,changes); // validates bounds and finiteness
  const r=E.project(p,fabric,'wholesale',0);
  const q=r.q,months=E.months,perNode=p.perNode;

  // Service calendar, derived independently of the ledger.
  const delay=q.delay,onlineMonths=months-delay;
  const installed=q.gpus*E.hours*months;
  const online=q.gpus*E.hours*onlineMonths;
  const billed=online*p.fill/100;
  if(p.fill>0 && (![billed,r.billed].every(x=>Number.isFinite(x)&&x>0) || !Number.isFinite(r.unitCost)))
    throw Error(hourlyError);
  if(Math.abs(billed-r.billed)>TOLERANCE*Math.max(1,billed))throw Error('Billed hours do not reconcile with ledger');

  // Cost lines. Operating lines accrue every month from order, including commissioning.
  const lines=[
    ['Servers (net of discount)',q.servers],
    ['Delivery',p.nodes*p.freight],
    ['Switches',q.switches],
    ['Media',q.media],
    ['Front-end network',p.front],
    ['Fit-out',p.fit],
    ['Storage',p.storage],
    ['Rent',q.rent*months],
    ['Staff',p.staff*months],
    ['Other operating',p.other*months],
    ['Support',q.support*months],
    ['Repairs',q.repairs*months],
    ['Energy',sum(r.rows.map(x=>x.energy))],
    ['Resale credit',-r.residual]
  ].map(([name,usd])=>({name,usd}));
  const total=sum(lines.map(l=>l.usd));
  const near=(a,b)=>Math.abs(a-b)<=TOLERANCE*Math.max(1,Math.abs(a),Math.abs(b));
  const opsLines=sum(lines.slice(7,13).map(l=>l.usd));
  if(!near(total,r.tco))throw Error('Cost lines do not reconcile with model TCO');
  if(!near(opsLines,r.ops))throw Error('Operating lines do not reconcile with ledger');
  if(!near(sum(r.rows.map(x=>x.sales)),r.received))throw Error('Receipts do not reconcile with ledger');
  if(r.sw.fee!==0||r.rows.some(x=>x.software!==0))throw Error('Wholesale must carry no platform cost');
  for(const l of lines){
    l.share=ratio(l.usd,total);
    l.perGpuHour=ratio(l.usd,billed);
    l.perServerHour=l.perGpuHour===null?null:l.perGpuHour*perNode;
  }
  const unitCost=ratio(total,billed); // equals r.unitCost

  const online1=r.rows.find(x=>x.stage==='Wholesale');
  const priceTerm=online1.rate; // scheduled year-1 rate after concession; a receipt only when hours are billed
  const initial=billed>0?priceTerm:null;
  const avg=ratio(r.received,billed);
  const spread=avg===null?null:avg-unitCost;
  const perServer={
    initial:initial===null?null:initial*perNode,
    avg:avg===null?null:avg*perNode,
    unitCost:unitCost===null?null:unitCost*perNode,
    spread:spread===null?null:spread*perNode
  };
  if(billed>0){
    // A resale credit can keep net cost finite even when individual lines overflow.
    const hourly=[initial,avg,unitCost,spread,...Object.values(perServer),
      ...lines.flatMap(l=>[l.perGpuHour,l.perServerHour])];
    if(!hourly.every(Number.isFinite))throw Error(hourlyError);
    if(!near(unitCost,r.unitCost))throw Error('Unit cost does not reconcile');
  }
  return {
    fabric,name:E.fabrics[fabric].name,version:book.version,perNode,gpus:q.gpus,months,delay,
    inputs:{rate:p.reserved,haircut:p.haircut,fill:p.fill,decay:p.decay,resale:p.resale},
    priceTerm, // scheduled year-1 rate after concession; not a realized receipt
    initialRate:initial, // realized year-1 receipt per billed GPU-hour; null when nothing is billed
    calendar:{installed,online,billed,unbilled:online-billed,commissioningHours:installed-online},
    receipts:r.received,tco:total,lines,unitCost,
    avgReceipt:avg,spread,spreadTotal:r.received-total,
    perServer
  };
}

const NA='n/a';
const usd=(x,d=0)=>x===null?NA:(x<0?'−':'')+'$'+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=x=>x===null?NA:(x*100).toFixed(1)+'%';
function hoursLabel(x){
  if(x===0)return '0';
  if(x>0&&x<0.5)return 'Above 0 and below 1';
  return Math.round(x).toLocaleString('en-US');
}

// The CLI accepts plain decimals only. In the 0–100 input range only tiny
// values need their exponent expanded. Preserve every digit and signed zero.
function replayDecimal(value){
  if(Object.is(value,-0))return '-0';
  const [digits,places]=String(value).split('e-');
  return places?'0.'+'0'.repeat(Number(places)-1)+digits.replace('.',''):digits;
}

function unitSpreadLabel(value){
  const label=usd(value,4);
  return label==='−$0.0000'?'$0.0000':label;
}
function totalSpreadLabel(value){
  const magnitude=Math.abs(value);
  if(magnitude===0||magnitude>=0.5)return usd(value);
  if(magnitude<0.01)return 'Within $0.01 of zero';
  return value<0?'Less than $0.50 below zero':'Less than $0.50 above zero';
}
function render(a){
  const c=a.calendar,i=a.inputs,s=a.perServer;
  const out=[];
  out.push('## Wholesale rental rate vs cost per billed hour · '+a.name);
  out.push('');
  out.push('Snapshot '+a.version+' · 36-month wholesale model · '+a.gpus+' GPUs · USD, nominal. Read-only report: nothing in the model or site changes.');
  out.push('');
  out.push('### Inputs');
  out.push('Only `--fabric`, `--rate`, `--fill` and `--resale` can change in this report. Other assumptions come from the catalog.');
  out.push('');
  out.push('- Gross wholesale rate (`--rate`): **'+usd(i.rate,4)+' per billed GPU-hour, before concessions**.');
  out.push('- Catalog wholesale concession: **'+i.haircut+'%**. This report cannot override the concession. Do not enter a net rate in `--rate` or the report will apply the concession again.');
  out.push('- Net wholesale rate at launch (first 12 operating months): **'+usd(a.priceTerm,4)+' per billed GPU-hour**.'+(a.initialRate===null?' This is a price term only. No hours are billed, so no receipt is realized.':''));
  out.push('- Fill: **'+i.fill+'%** of online GPU-hours billed. Annual repricing: −'+i.decay+'% after each 12 operating months. Resale: '+i.resale+'% of net server cost.');
  out.push('');
  out.push('### Revenue vs unit cost');
  out.push('This '+a.months+'-month forecast includes '+a.delay+' commissioning months and '+(a.months-a.delay)+' operating months. Only billed hours count toward the average receipt.');
  out.push('');
  out.push('| Measure | Per billed GPU-hour | Per billed server-hour equivalent |');
  out.push('|---|---:|---:|');
  out.push('| Initial realized receipt (first 12 operating months) | '+usd(a.initialRate,4)+' | '+usd(s.initial,4)+' |');
  out.push('| Average receipt weighted by billed GPU-hours | '+usd(a.avgReceipt,4)+' | '+usd(s.avg,4)+' |');
  out.push('| Net TCO unit cost | '+usd(a.unitCost,4)+' | '+usd(s.unitCost,4)+' |');
  out.push('| Spread: average receipt − unit cost | '+unitSpreadLabel(a.spread)+' | '+unitSpreadLabel(s.spread)+' |');
  out.push('');
  if(a.avgReceipt!==null){
    out.push('The model subtracts unit cost from average receipt before rounding each figure. A spread of $0.0000 per hour can hide a small positive or negative difference. Check the total spread below.');
    out.push('');
  }
  const spreadNote=a.avgReceipt===null
    ?'With no billed hours, per-hour receipts, costs and spread are unavailable.'
    :'A positive spread can still leave project net present value (NPV) below zero.';
  out.push('The spread is pre-financing and undiscounted: it excludes interest, principal, taxes and the time value of money. It is not a profitability or investment claim. A server-hour equivalent is eight GPU-hours, a unit conversion that does not imply how the hours were sold. '+spreadNote);
  out.push('');
  out.push('| '+a.months+'-month totals | USD |');
  out.push('|---|---:|');
  const receipts=a.receipts>0&&a.receipts<0.5?'Above $0 and below $0.50':usd(a.receipts);
  out.push('| Total receipts | '+receipts+' |');
  out.push('| Net TCO | '+usd(a.tco)+' |');
  out.push('| Total spread before financing | '+totalSpreadLabel(a.spreadTotal)+' |');
  out.push('');
  out.push('Total spread is receipts less net TCO. The model subtracts before rounding. Each amount is rounded separately, so subtracting the displayed figures can give a different result.');
  out.push('');
  out.push('### Service calendar (GPU-hours)');
  out.push('| Hours | GPU-hours | Server-hour equivalent |');
  out.push('|---|---:|---:|');
  for(const [n,v] of [['Installed (36 months from order)',c.installed],['Online ('+(a.months-a.delay)+' months after '+a.delay+'-month commissioning)',c.online],['Billed',c.billed],['Unbilled (online minus billed)',c.unbilled]])
    out.push('| '+n+' | '+hoursLabel(v)+' | '+hoursLabel(v/a.perNode)+' |');
  out.push('');
  out.push('Unbilled hours are online hours that were not billed. A billed reservation can sit idle, so neither physical GPU use nor billed idle time is known. Fill is only a load proxy: the model uses it to scale electricity (idle share of power plus the remainder scaled by fill), not as measured utilization.');
  out.push('');
  out.push('### Cost lines');
  out.push('| Line | Total USD | Share of net TCO | USD per billed GPU-hour | USD per billed server-hour |');
  out.push('|---|---:|---:|---:|---:|');
  for(const l of a.lines)out.push('| '+[l.name,usd(l.usd),pct(l.share),usd(l.perGpuHour,4),usd(l.perServerHour,4)].join(' | ')+' |');
  out.push('| **Net TCO** | **'+usd(a.tco)+'** | **'+pct(a.tco>0?1:null)+'** | **'+usd(a.unitCost,4)+'** | **'+usd(s.unitCost,4)+'** |');
  out.push('');
  out.push('Before rounding, the cost lines sum to net TCO and the operating lines sum to the ledger total. The resale credit reduces net TCO once. Rounding each line separately can make displayed dollar amounts, percentages and per-hour costs add up to a different figure. Depreciation, interest and principal are excluded, so no cost is counted twice. Operating lines accrue from order, including commissioning.');
  out.push('');
  out.push('### Reproduce this scenario');
  out.push('');
  out.push('The rates above are rounded. Copy this command to replay the model inputs, including defaults. Save the source revision with this report. Run from the repository root with the same source revision, Node.js runtime and catalog version '+a.version+'.');
  out.push('');
  out.push('```text');
  out.push('node scripts/rental-cost.js --fabric '+a.fabric+' --rate '+replayDecimal(i.rate)+' --fill '+replayDecimal(i.fill)+' --resale '+replayDecimal(i.resale));
  out.push('```');
  out.push('');
  out.push('`--rate` is the gross price in USD per billed GPU-hour. `--fill` is the percentage of online GPU-hours billed. `--resale` is the percentage of net server cost recovered. The catalog applies a '+i.haircut+'% concession at launch and reprices the rate downward by '+i.decay+'% every 12 operating months.');
  out.push('');
  out.push('Scheduled net launch rate: '+replayDecimal(a.priceTerm)+' USD per billed GPU-hour. This model value is for comparison only. Floating-point arithmetic can add trailing digits.');
  return out.join('\n')+'\n';
}

function parse(argv){
  if(!Array.isArray(argv))throw Error('Expected an array of command-line arguments');
  const o={};
  let fillToken;
  for(let k=0;k<argv.length;k+=2){
    const flag=Object.getOwnPropertyDescriptor(argv,k)?.value;
    if(typeof flag!=='string')throw Error('Expected a string option');
    const key=flag.slice(2);
    if(!flag.startsWith('--')||!optionNames.has(key))throw Error('Unknown option '+flag);
    const v=Object.getOwnPropertyDescriptor(argv,k+1)?.value;
    if(typeof v!=='string'||v.startsWith('--'))throw Error('Missing value for '+flag);
    if(key==='fabric')o.fabric=v;
    else{
      if(!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(v.trim()))throw Error('Check '+flag+': not a number');
      o[key]=Number(v);
      if(key==='fill')fillToken=v;
    }
  }
  // Only the last fill applies. Preserve literal signed zero for replay.
  if(o.fill===0&&/[1-9]/.test(fillToken))throw Error('Check --fill: value is too small to represent');
  return o;
}

if(require.main===module){
  try{validateAll();process.stdout.write(render(analyze(parse(process.argv.slice(2)))));}
  catch(e){console.error('Error: '+e.message);process.exitCode=1;}
}
module.exports={analyze,render,parse};
