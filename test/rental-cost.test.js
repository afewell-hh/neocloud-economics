const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const E=require('../economy/model');
const {book}=require('../scripts/catalog');
const {analyze,render,parse}=require('../scripts/rental-cost');

const close=(a,b)=>assert(Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(a),Math.abs(b)),a+' vs '+b);
const model=(fabric,changes={})=>E.project(E.params(book,changes),fabric);
const sum=a=>a.reduce((x,y)=>x+y,0);

test('default is Spectrum-X and reconciles to model TCO and unit cost',()=>{
  const a=analyze(),r=model('sx');
  assert.equal(a.fabric,'sx');
  close(sum(a.lines.map(l=>l.usd)),r.tco);
  close(a.tco,r.tco);
  close(a.unitCost,r.unitCost);
  close(a.calendar.billed,r.billed);
  close(sum(a.lines.map(l=>l.share)),1);
  close(sum(a.lines.map(l=>l.perGpuHour)),r.unitCost);
  close(a.perServer.unitCost,r.unitCost*8);
  close(a.avgReceipt,r.received/r.billed);
  close(a.initialRate,7*0.9);
  close(a.spread,a.avgReceipt-a.unitCost);
  assert(a.avgReceipt<a.initialRate,'decay lowers the weighted average');
  const md=render(a);
  assert.match(md,/before concessions/);
  assert.match(md,/pre-financing and undiscounted/);
  assert.match(md,/Unbilled \(online minus billed\)/);
  assert.match(md,/A billed reservation can sit idle/);
  assert.match(md,/neither physical GPU use nor billed idle time is known/);
  assert.match(md,/Fill is only a load proxy/);
  assert.match(md,/eight GPU-hours, a unit conversion that does not imply how the hours were sold/);
  assert.doesNotMatch(md,/Billed idle \(|not measured idleness|sold in fragments/);
  assert.doesNotMatch(md,/NaN|Infinity|undefined/);
});

test('calendar: installed, online and billed hours come from months and capacity',()=>{
  const a=analyze({fabric:'ib'}),p=E.params(book);
  const gpus=256,h=8760/12;
  close(a.calendar.installed,gpus*h*36);
  close(a.calendar.online,gpus*h*(36-p.ibDelay));
  close(a.calendar.billed,a.calendar.online*0.85);
  close(a.calendar.unbilled,a.calendar.online-a.calendar.billed);
  assert.equal(a.calendar.idle,undefined);
});

test('lower fill, rate and nonzero resale match the model',()=>{
  const a=analyze({fill:40,rate:5,resale:30}),r=model('sx',{fill:40,reserved:5,resale:30});
  close(a.tco,r.tco);close(a.unitCost,r.unitCost);close(a.receipts,r.received);
  const credit=a.lines.find(l=>l.name==='Resale credit');
  assert(credit.usd<0&&credit.usd===-r.residual);
  assert(analyze({fill:40}).unitCost>analyze().unitCost,'lower fill raises unit cost');
});

test('zero fill gives unavailable rates, not NaN or Infinity',()=>{
  const a=analyze({fill:0});
  assert.equal(a.calendar.billed,0);
  assert.equal(a.unitCost,null);assert.equal(a.avgReceipt,null);assert.equal(a.spread,null);
  assert(a.lines.every(l=>l.perGpuHour===null&&l.perServerHour===null));
  close(a.tco,model('sx',{fill:0}).tco);
  const md=render(a);
  assert.match(md,/n\/a/);
  assert.doesNotMatch(md,/NaN|Infinity/);
});

test('report separates gross input, net launch terms and the billed-hour average',()=>{
  const md=render(analyze({rate:8,fill:85}));
  assert(md.includes('Gross wholesale rate (`--rate`): **$8.0000 per billed GPU-hour, before concessions**'));
  assert(md.includes('Catalog wholesale concession: **10%**'));
  assert.match(md,/cannot override the concession/i);
  assert.match(md,/do not enter a net rate/i);
  assert(md.includes('Net wholesale rate at launch (first 12 operating months): **$7.2000 per billed GPU-hour**'));
  assert(md.includes('| Measure | Per billed GPU-hour | Per billed server-hour equivalent |'));
  assert(md.includes('| Initial realized receipt (first 12 operating months) | $7.2000 | $57.6000 |'));
  assert(md.includes('| Average receipt weighted by billed GPU-hours | $6.5435 | $52.3482 |'));
  assert.match(md,/36-month forecast includes 2 commissioning months and 34 operating months/);
});

test('billed hours at zero price still have measurable receipts',()=>{
  const md=render(analyze({rate:0,fill:85}));
  assert(md.includes('| Initial realized receipt (first 12 operating months) | $0.0000 | $0.0000 |'));
  assert(md.includes('| Average receipt weighted by billed GPU-hours | $0.0000 | $0.0000 |'));
  assert.doesNotMatch(md,/price term only|no hours are billed/i);
});

test('zero billed volume keeps the quoted input as a price term and shows no realized receipt',()=>{
  for(const [opts,quoted,term] of [[{fill:0},'$7.0000','$6.3000'],[{fill:0,rate:5},'$5.0000','$4.5000']]){
    const a=analyze(opts);
    assert.equal(a.inputs.rate,opts.rate===undefined?7:opts.rate);
    close(a.priceTerm,a.inputs.rate*0.9);
    assert.equal(a.initialRate,null);assert.equal(a.perServer.initial,null);
    assert.equal(a.avgReceipt,null);assert.equal(a.perServer.avg,null);
    assert.equal(a.spread,null);assert.equal(a.perServer.spread,null);
    const md=render(a);
    assert(md.includes('Gross wholesale rate (`--rate`): **'+quoted+' per billed GPU-hour, before concessions**'));
    assert(md.includes('Net wholesale rate at launch (first 12 operating months): **'+term+' per billed GPU-hour**'));
    assert.match(md,/price term only\. No hours are billed, so no receipt is realized/i);
    assert.doesNotMatch(md,/initial realized rate is/i);
    for(const label of ['Initial realized receipt (first 12 operating months)','Average receipt weighted by billed GPU-hours','Net TCO unit cost','Spread: average receipt − unit cost'])
      assert(md.includes('| '+label+' | n/a | n/a |'),label);
    assert.doesNotMatch(md,/NaN|Infinity|undefined/);
  }
  const billed=analyze();
  assert.equal(billed.initialRate,billed.priceTerm);
  assert(render(billed).includes('| Initial realized receipt (first 12 operating months) | $6.3000 | $50.4000 |'));
});

test('all three fabrics reconcile and differ',()=>{
  const costs=Object.keys(E.fabrics).map(k=>{
    const a=analyze({fabric:k}),r=model(k);
    close(a.tco,r.tco);close(a.unitCost,r.unitCost);
    return a.tco;
  });
  assert.equal(new Set(costs).size,3);
});

test('zero rate keeps cost and shows negative spread',()=>{
  const a=analyze({rate:0});
  assert.equal(a.avgReceipt,0);assert(a.spread<0);
});

test('rejects invalid inputs',()=>{
  for(const bad of [{fabric:'xx'},{rate:-1},{rate:101},{fill:101},{fill:-1},{fill:NaN},{rate:Infinity},{resale:101}])
    assert.throws(()=>analyze(bad),bad.fabric?/Unknown fabric/:/Check/);
  for(const argv of [['--rate','abc'],['--rate',''],['--rate'],['--bogus','1'],['--fill','--rate']])
    assert.throws(()=>parse(argv));
  assert.deepEqual(parse(['--fabric','oc','--rate','6.5','--fill','70']),{fabric:'oc',rate:6.5,fill:70});
});

test('CLI prints Markdown and exits nonzero on bad input',()=>{
  const out=execFileSync(process.execPath,['scripts/rental-cost.js','--rate','6','--fill','60']),text=out.toString();
  assert.match(text,/^## Wholesale rental rate/);
  assert.match(text,/\| \*\*Net TCO\*\*/);
  assert.throws(()=>execFileSync(process.execPath,['scripts/rental-cost.js','--fill','200'],{stdio:'pipe'}));
});

// #286. Read only the new section. Rounded values earlier in the report
// are for display and must never become inputs to the replay.
function replaySection(md){
  const parts=md.split('\n\n### Reproduce this scenario\n');
  assert.equal(parts.length,2,'expected one replay section');
  assert(parts[0].endsWith('Operating lines accrue from order, including commissioning.'));
  assert.doesNotMatch(parts[1],/^#+ /m,'replay must be the last section');
  return parts[1];
}

// Numeric equality alone would also accept 7.00000000000000001 for 7.
// Standard notation expands tiny values and preserves the sign of zero.
const replayDecimal=new Intl.NumberFormat('en-US',{useGrouping:false,maximumSignificantDigits:21});
function replayArgs(section,a){
  const fences=section.split('```');
  assert.equal(fences.length,3,'expected one fenced command');
  const [language,line,end,...extra]=fences[1].split('\n');
  assert.equal(language,'text');
  assert.equal(end,'');
  assert.equal(extra.length,0);
  const words=line.split(' ');
  assert.deepEqual(words.slice(0,2),['node','scripts/rental-cost.js']);
  const args=words.slice(2);
  assert.equal(args.length,8);
  assert.deepEqual(args.filter((_,i)=>i%2===0),['--fabric','--rate','--fill','--resale']);
  assert.equal(args[1],a.fabric);
  for(const i of [3,5,7])assert.equal(args[i],replayDecimal.format(a.inputs[args[i-1].slice(2)]));
  assert.deepEqual(parse(args),{fabric:a.fabric,rate:a.inputs.rate,fill:a.inputs.fill,resale:a.inputs.resale});
  return args;
}

test('replay states where to run, the matching version, units and fixed terms',()=>{
  const a=analyze(),section=replaySection(render(a));
  assert(section.includes(a.version));
  for(const words of [/repository root/i,/same source revision/i,/catalog/i,/rounded/i,
    /gross/i,/USD per billed GPU-hour/i,/online GPU-hours/i,/net server cost/i,
    /concession/i,/repric/i,/12 operating months/i,/model/i,/comparison/i,/runtime/i]){
    assert.match(section,words);
  }
  // Both catalog percentages currently equal 10. Vary the display fixture
  // to detect a renderer that prints one value twice or hardcodes defaults.
  const terms=replaySection(render({...a,inputs:{...a.inputs,haircut:7,decay:12}}));
  assert(terms.includes('7%')&&terms.includes('12%'));
  const args=replayArgs(section,a);
  assert.deepEqual(analyze(parse(args)),a);
  assert.equal(render(analyze(parse(args))),render(a));
  for(const flag of ['--rate','--fill','--resale'])assert.throws(()=>parse([flag,'1e-8']));
});

const upper=id=>String(book.inputs.find(x=>x.id===id).max);
const smallest='0.'+'0'.repeat(323)+'5';
const samples=[
  ['defaults',[]],
  ['first collision',['--rate','9.17163'],40516252.2370944],
  ['second collision',['--rate','9.171645'],40516318.5005376],
  ['rounded input',['--rate','9.1716'],40516119.710208],
  ['exact cents',['--rate','8.26']],
  ['zero fill',['--fill','0']],
  ['zero price',['--rate','0']],
  ['fractional terms',['--fill','85.01','--resale','12.34567']],
  ['tiny decimals',['--rate','.00000001','--fill','.00000001','--resale','.00000001']],
  ['repeated price',['--rate','+008.2600','--rate','7.50','--resale','-0']],
  ['smallest positive price',['--rate',smallest]],
  ['catalog limits',['--rate',upper('reserved'),'--fill',upper('fill'),'--resale',upper('resale')]],
  ['long decimal',['--rate','7.00000000000000001']],
  ['signed zero',['--rate','-0','--fill','-0']]
];

for(const fabric of ['sx','ib','oc']){
  for(const [name,flags,sxReceipts] of samples){
    test(fabric+' replay preserves '+name,()=>{
      const a=analyze(parse(['--fabric',fabric,...flags]));
      if(fabric==='sx'&&sxReceipts!==undefined)assert(Math.abs(a.receipts-sxReceipts)<=1e-6);
      const md=render(a),section=replaySection(md);
      const match=section.match(/^Scheduled net launch rate: (\S+) USD per billed GPU-hour/m);
      assert(match,'missing scheduled net rate for comparison');
      assert.equal(match[1],replayDecimal.format(a.priceTerm));
      assert.equal(Number(match[1]),a.priceTerm);
      const args=replayArgs(section,a),replayed=analyze(parse(args));
      assert.deepEqual(replayed,a);
      assert.equal(render(replayed),md);
      if((fabric==='sx'&&sxReceipts!==undefined) || name==='tiny decimals' || name==='signed zero'){
        // Execute a fixed script with validated arguments, never report text as shell code.
        const output=execFileSync(process.execPath,['scripts/rental-cost.js',...args],{encoding:'utf8'});
        assert.equal(output,md);
      }
    });
  }
}

// #279. A spread can disagree with subtraction of the two displayed totals.
// Check the whole block separately from the four-decimal per-hour table.
function checkTotals(a,receipts,cost,spread){
  const before=structuredClone(a);
  const md=render(a);
  assert.deepEqual(a,before,'render mutated the analysis');
  const heading='| '+a.months+'-month totals | USD |';
  assert.equal(md.split(heading).length,2,'expected one forecast totals table');
  const caveat=md.indexOf('The spread is pre-financing and undiscounted');
  const start=md.indexOf('\n\n',caveat);
  const end=md.indexOf('\n\n### Service calendar (GPU-hours)');
  assert(caveat>=0&&start>caveat&&end>start);
  assert.equal(md.slice(start+2,end),[
    heading,
    '|---|---:|',
    '| Total receipts | '+receipts+' |',
    '| Net TCO | '+cost+' |',
    '| Total spread before financing | '+spread+' |',
    '',
    'Total spread is receipts less net TCO. The model subtracts before rounding. Each amount is rounded separately, so subtracting the displayed figures can give a different result.'
  ].join('\n'));
  assert.doesNotMatch(md,/^Total receipts .*?[=≈]/m);
  return md;
}

const sxTotals=[
  // Gross, receipts, spread, displayed receipts, displayed spread, mismatch in cents.
  [7.01,30967115.7888,-5383649.5522,'$30,967,116','−$5,383,650',0],
  [8.25,36444893.7600,94128.4190,'$36,444,894','$94,128',0],
  [7.04,31099642.6752,-5251122.6658,'$31,099,643','−$5,251,123',1],
  [8.29,36621596.2752,270830.9342,'$36,621,596','$270,831',1]
];
for(const [rate,receipts,spread,shownReceipts,shownSpread,centGap] of sxTotals){
  test('independently rounded wholesale totals at $'+rate+' gross',()=>{
    const a=analyze({fabric:'sx',rate,fill:85,resale:0});
    assert(Math.abs(a.receipts-receipts)<=1e-6);
    assert(Math.abs(a.tco-36350765.341)<=1e-6);
    assert(Math.abs(a.spreadTotal-spread)<=1e-6);
    // Even rounding to cents first would give the wrong answer in two cases.
    const cents=v=>Math.sign(v)*Math.round(Math.abs(v)*100);
    assert.equal(cents(a.receipts)-cents(a.tco)-cents(a.spreadTotal),centGap);
    checkTotals(a,shownReceipts,'$36,350,765',shownSpread);
  });
}

for(const [fabric,cost,spread] of [
  ['sx','$36,350,765','−$5,383,650'],
  ['ib','$36,243,515','−$5,276,400'],
  ['oc','$35,659,565','−$4,692,450']
]){
  test(fabric+' CLI totals preserve the replay command and forecast',()=>{
    const args=['--fabric',fabric,'--rate','7.01','--fill','85','--resale','0'];
    const a=analyze(parse(args));
    const md=checkTotals(a,'$30,967,116',cost,spread);
    const run=flags=>execFileSync(process.execPath,['scripts/rental-cost.js',...flags],{encoding:'utf8'});
    assert.equal(run(args),md);
    assert.equal(run(replayArgs(replaySection(md),a)),md);
  });
}

test('zero fill retains whole-project costs without a per-hour spread',()=>{
  const a=analyze({rate:7.01,fill:0});
  assert.equal(a.spread,null);
  assert(Math.abs(a.spreadTotal+35522222.86)<=1e-6);
  checkTotals(a,'$0','$35,522,223','−$35,522,223');
});

test('zero rate with billed hours retains the operating electricity cost',()=>{
  const a=analyze({rate:0,fill:85});
  assert.equal(a.avgReceipt,0);
  assert.equal(a.calendar.billed,5400832);
  checkTotals(a,'$0','$36,350,765','−$36,350,765');
});

const subCent='Within $0.01 of zero';
const below='Less than $0.50 below zero',above='Less than $0.50 above zero';
for(const [rate,receipts,spread] of [
  [8.2286922,'$36,350,765',below],
  [8.2286923,'$36,350,766',above],
  [8.228692228824595,'$36,350,765',subCent]
]){
  test('near-zero forecast total at $'+rate+' gross',()=>{
    checkTotals(analyze({rate,fill:85}),receipts,'$36,350,765',spread);
  });
}

// Synthetic display fixtures deliberately leave receipts and cost inconsistent
// with spreadTotal. Only the stored spread determines the third row.
for(const [magnitude,positive,negative] of [
  [0,'$0','$0'],
  [0.0049,subCent,subCent],[0.005,subCent,subCent],[0.0051,subCent,subCent],
  [0.009999,subCent,subCent],[0.01,above,below],[0.010001,above,below],
  [0.499999,above,below],[0.5,'$1','−$1'],[0.500001,'$1','−$1'],
  [12.75,'$13','−$13']
]){
  for(const [spreadTotal,label] of [[magnitude,positive],[-magnitude,negative]]){
    const name=Object.is(spreadTotal,-0)?'-0':String(spreadTotal);
    test('stored spread of '+name+' USD controls the total spread row',()=>{
      const a=analyze({rate:7.01,fill:85});
      checkTotals({...a,spreadTotal},'$30,967,116','$36,350,765',label);
    });
  }
}

test('totals heading reads the forecast duration from the report',()=>{
  const a=analyze({rate:7.01,fill:85});
  checkTotals({...a,months:24},'$30,967,116','$36,350,765','−$5,383,650');
});

// #290. Read the printed columns independently of the report formatters.
function spreadRow(md){
  return md.split('\n').find(line=>line.startsWith('| Spread: average receipt − unit cost |'));
}
const unitNote='The model subtracts unit cost from average receipt before rounding each figure. A spread of $0.0000 per hour can hide a small positive or negative difference. Check the total spread below.';
const costNote='Before rounding, the cost lines sum to net TCO and the operating lines sum to the ledger total. The resale credit reduces net TCO once. Rounding each line separately can make displayed dollar amounts, percentages and per-hour costs add up to a different figure.';

test('T1 each stored spread loses its minus only when its own display rounds to zero',()=>{
  const a=analyze();
  const pairs=[[0,'$0.0000'],[-0,'$0.0000'],[null,'n/a']];
  for(const sign of [-1,1]){
    const visible=sign<0?'−$0.0001':'$0.0001';
    pairs.push([sign*0.00004999,'$0.0000'],[sign*0.00005,visible],[sign*0.00005001,visible]);
  }
  for(const [gpu,g] of pairs)for(const [server,s] of pairs){
    const md=render({...a,spread:gpu,perServer:{...a.perServer,spread:server}});
    assert.equal(spreadRow(md),'| Spread: average receipt − unit cost | '+g+' | '+s+' |');
  }
});

test('T1 a zero GPU-hour spread can accompany a visible server-hour loss',()=>{
  const md=render(analyze({rate:8.22868}));
  assert.equal(spreadRow(md),'| Spread: average receipt − unit cost | $0.0000 | −$0.0001 |');
  assert(md.includes('| Total spread before financing | −$54 |'));
  const tiny=render(analyze({rate:8.2286922}));
  assert.equal(spreadRow(tiny),'| Spread: average receipt − unit cost | $0.0000 | $0.0000 |');
  assert(tiny.includes('| Total spread before financing | Less than $0.50 below zero |'));
});

test('T2 zero price still has a spread, zero volume does not',()=>{
  const md=render(analyze({rate:0}));
  assert(md.includes(spreadRow(md)+'\n\n'+unitNote+'\n\nThe spread is pre-financing'));
  assert.equal(md.split(unitNote).length,2);
  assert(!render(analyze({fill:0})).includes(unitNote));
});

test('T3 independent rounding preserves cost components and the signed resale credit',()=>{
  for(const resale of [0,1.000003]){
    const md=render(analyze({rate:7.02,resale}));
    const table=md.split('### Cost lines\n')[1].split('\n\n')[0].split('\n');
    const lines=table.slice(2,-1);
    assert.equal(lines.length,14);
    const printedSum=i=>sum(lines.map(row=>Number(row.split('|')[i].replace(/[,$% ]/g,'').replace('−','-'))));
    if(resale){
      assert.equal(lines.at(-1),'| Resale credit | −$192,001 | -0.5% | −$0.0356 | −$0.2844 |');
      assert.equal(printedSum(2),36158764);
      assert(table.at(-1).includes('**$36,158,765**'));
    }else{
      assert.equal(printedSum(3).toFixed(1),'100.1');
      assert.equal(printedSum(4).toFixed(4),'6.7307');
      assert.equal(printedSum(5).toFixed(4),'53.8448');
      assert.equal(table.at(-1),'| **Net TCO** | **$36,350,765** | **100.0%** | **$6.7306** | **$53.8447** |');
      assert(md.includes('| Total spread before financing | −$5,339,474 |'));
    }
    assert(md.includes(table.at(-1)+'\n\n'+costNote+' Depreciation, interest and principal are excluded'));
  }
});

for(const [fabric,nearRate,negative,positive] of [
  ['sx',8.2286922,'−$0.9886 | −$7.9091','$0.6309 | $5.0471'],
  ['ib',8.2044141,'−$0.9688 | −$7.7502','$0.6507 | $5.2059'],
  ['oc',8.0722258,'−$0.8607 | −$6.8853','$0.7589 | $6.0709']
]){
  test('T4 '+fabric+' keeps both spread units and explains rounded values',()=>{
    for(const [rate,fill,cells] of [[7.02,85,negative],[9,85,positive],[7.02,0,'n/a | n/a'],
      [nearRate,85,'$0.0000 | $0.0000'],[nearRate+0.0000001,85,'$0.0000 | $0.0000']]){
      const a=analyze({fabric,rate,fill}),md=render(a);
      if(rate===nearRate)assert(a.spread<0);
      if(rate===nearRate+0.0000001)assert(a.spread>0);
      assert.equal(spreadRow(md),'| Spread: average receipt − unit cost | '+cells+' |');
      assert.equal(md.includes(unitNote),fill>0);
      assert(md.includes(costNote));
    }
  });
}

// #288. These are synthetic precision probes, not a supported minimum fill.
const smallHours='Above 0 and below 1';
const smallReceipts='Above $0 and below $0.50';
const fillTokenError='Check --fill: value is too small to represent';
const hourlyError='Check --fill: billed hours are too small to calculate hourly costs';
const decimalFill=(n,digits='1')=>'0.'+'0'.repeat(n-1)+digits;

test('T1–T2 calendar and receipt thresholds use stored values before rounding',()=>{
  const a=analyze();
  for(const [value,hours,receipts] of [[0,'0','$0'],[0.49999,smallHours,smallReceipts],[0.5,'1','$1']]){
    const md=render({...a,receipts:value,calendar:{...a.calendar,billed:value}});
    assert(md.includes('| Billed | '+hours+' | '+(value?smallHours:'0')+' |'));
    assert(md.includes('| Total receipts | '+receipts+' |'));
  }
});

test('T3 detect signed decimal underflow only on the effective fill',()=>{
  const tiny=decimalFill(324);
  for(const token of [tiny,'-'+tiny,'+'+decimalFill(400)]){
    assert.throws(()=>parse(['--fill','85','--fill',token]),{message:fillTokenError});
    assert.equal(parse(['--fill',token,'--fill','85']).fill,85);
  }
  assert(Object.is(parse(['--fill','-0.000']).fill,-0));
  assert.throws(()=>parse(['--fill','bad','--fill','85']),/not a number/);
  assert.deepEqual(parse(['--rate',tiny,'--resale',tiny]),{rate:0,resale:0});
});

for(const fabric of ['sx','ib','oc']){
  test('T1 '+fabric+' distinguishes small billed and unbilled hours in each unit',()=>{
    for(const [fill,label,gpu,server] of [
      [0,'Billed','0','0'],[-0,'Billed','0','0'],[100,'Unbilled (online minus billed)','0','0'],
      [0.000001,'Billed',smallHours,smallHours],[0.00001,'Billed','1',smallHours],
      [99.999999,'Unbilled (online minus billed)',smallHours,smallHours],
      [99.99999,'Unbilled (online minus billed)','1',smallHours],
      [85.01,'Billed','5,401,467','675,183']
    ]){
      const md=render(analyze({fabric,fill}));
      assert(md.includes('| '+label+' | '+gpu+' | '+server+' |'),'fill '+fill);
    }
  });

  test('T2 '+fabric+' distinguishes small positive receipts from zero price and no sales',()=>{
    const a=analyze({fabric,fill:0.000001,rate:7});
    assert(Math.abs(a.calendar.billed-0.0635392)<1e-15);
    assert(Math.abs(a.receipts-0.363799296)<1e-14);
    assert(Math.abs(a.avgReceipt-5.725588235294118)<1e-12);
    const md=render(a);
    assert(md.includes('| Average receipt weighted by billed GPU-hours | $5.7256 | $45.8047 |'));
    assert(md.includes('| Total receipts | '+smallReceipts+' |'));
    for(const [fill,rate,avg] of [[0.000001,0,0],[0,7,null]]){
      const zero=analyze({fabric,fill,rate});
      assert.equal(zero.avgReceipt,avg);
      assert(render(zero).includes('| Total receipts | $0 |'));
    }
  });

  test('T4 '+fabric+' rejects ledger underflow, unit overflow and line-only overflow',()=>{
    for(const [fill,resale] of [[1e-305,0],[1e-306,0],[1e-322,0],[Number.MIN_VALUE,0],[1.2e-305,100]]){
      assert.throws(()=>analyze({fabric,fill,resale}),{message:hourlyError});
    }
  });

  test('T3–T4 '+fabric+' CLI fails without a partial report',()=>{
    const {spawnSync}=require('node:child_process');
    for(const [fill,message] of [[decimalFill(324),fillTokenError],[decimalFill(305,'12'),hourlyError]]){
      const r=spawnSync(process.execPath,['scripts/rental-cost.js','--fabric',fabric,'--fill',fill,'--resale','100'],{encoding:'utf8'});
      assert.equal(r.status,1);
      assert.equal(r.stdout,'');
      assert.equal(r.stderr,'Error: '+message+'\n');
    }
  });

  test('T5 '+fabric+' keeps finite extreme volumes and replays them exactly',()=>{
    for(const [fill,resale] of [[1e-304,0],[1.4e-305,100],[0.000001,0],[-0,0]]){
      const a=analyze({fabric,fill,resale}),md=render(a);
      assert.doesNotMatch(md,/NaN|Infinity|∞/);
      const replay=analyze(parse(replayArgs(replaySection(md),a)));
      assert.deepEqual(replay,a);
      assert.equal(render(replay),md);
    }
  });
}

test('billed spread warning applies whether project NPV is positive or negative',()=>{
  const warning='A positive spread can still leave project net present value (NPV) below zero.';
  for(const fabric of ['sx','ib','oc']){
    const a=analyze({fabric,rate:7.666666666666667,fill:100,resale:0});
    const r=E.project(E.params(book,{reserved:a.inputs.rate,fill:100,resale:0}),fabric);
    close(a.priceTerm,6.90);
    assert(a.spread>0);
    assert.equal(Math.sign(r.npv),fabric==='oc'?1:-1);
    const caveat=render(a).split('\n').find(line=>line.startsWith('The spread is pre-financing'));
    assert(caveat.includes(warning));
    assert(!render(analyze({fabric,fill:0})).includes(warning));
  }
});

test('unsupported report options never silently return a reference fleet',()=>{
  for(const [key,value] of [
    ['nodes',31],['nodes',64],['months',48],['perNode',4],['platform','other'],
    ['server',610000],['reserved',7],['nodes',undefined]
  ]){
    for(const valid of [{},{rate:8.26},{fill:0}]){
      assert.throws(()=>analyze({...valid,[key]:value}),new RegExp(key));
    }
  }
  assert.throws(()=>analyze(Object.defineProperty({},'nodes',{value:64})),/nodes/);
  assert.throws(()=>analyze({[Symbol('profile')]:true}));
  assert.throws(()=>analyze(Object.defineProperty({},Symbol(),{value:1})));
  assert.throws(()=>analyze(JSON.parse('{"__proto__":1}')),/__proto__/);
  assert.throws(()=>analyze({rate:NaN,server:610000}),e=>/server/.test(e.message)&&!e.message.includes('610000'));
});

test('report options must be plain data and fabric must be a string',()=>{
  for(const invalid of [null,0,false,'sx',[],()=>{},new Map(),new (class {})(),Object.create({rate:8}),
    {fabric:['sx']},{fabric:null},{fabric:{toString:()=>'sx'}}])
    assert.throws(()=>analyze(invalid),e=>e instanceof Error && !(e instanceof TypeError));
  let reads=0;
  assert.throws(()=>analyze({get rate(){reads++;return 8;}}));
  assert.throws(()=>analyze({get nodes(){reads++;return 64;}}),/nodes/);
  assert.equal(reads,0);
  for(const invalid of [{rate:null},{rate:'8'},{fill:true},{resale:[]}])
    assert.throws(()=>analyze(invalid),/Check/);
});

test('plain records preserve defaults, zeroes and effective command-line values',()=>{
  const empty={fabric:undefined,rate:undefined,fill:undefined,resale:undefined};
  assert.deepEqual(analyze(Object.freeze(empty)),analyze());
  const terms={fabric:'ib',rate:0,fill:0,resale:0};
  const record=Object.freeze(Object.assign(Object.create(null),terms));
  assert.deepEqual(analyze(record),analyze(terms));
  for(const [a,b] of [['8.26','0'],['0','8.26']])
    assert.deepEqual(parse(['--rate',a,'--rate',b]),{rate:Number(b)});
  for(const token of ['8.2600','8.26','8.26000000000000001'])
    assert.deepEqual(parse(['--rate',token]),{rate:8.26});
  assert.deepEqual(analyze(parse(['--fabric','ib','--fabric','oc'])),analyze({fabric:'oc'}));
  for(const i of [0,2,4]){
    const args=['--rate','7','--rate','8.26'];
    args.splice(i,0,'--nodes','64');
    assert.throws(()=>parse(args),/Unknown option/);
  }
});

test('command-line parser rejects malformed arguments and inherited flag names',()=>{
  for(const input of [{},'',null,['--rate',1],[['--rate'],'1'],['constructor','1'],['toString','1'],['__proto__','1']])
    assert.throws(()=>parse(input),e=>e instanceof Error && !(e instanceof TypeError));
});

test('invalid CLI options exit without a partial rental report',()=>{
  const {spawnSync}=require('node:child_process');
  const run=args=>spawnSync(process.execPath,['scripts/rental-cost.js',...args],{encoding:'utf8'});
  for(const args of [['--nodes','64'],['--rate','8.26','--server','610000'],['--fill','0','--nodes','64'],
    ['constructor','1'],['--rate'],['--fill','200']]){
    const {status,stdout,stderr}=run(args);
    assert.equal(status,1);
    assert.equal(stdout,'');
    assert.match(stderr,/^Error: /);
    if(args.includes('--nodes'))assert.match(stderr,/--nodes/);
  }
  assert.equal(run([]).stdout,render(analyze()));
});
