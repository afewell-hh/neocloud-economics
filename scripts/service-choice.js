// Read-only service-choice report: stay wholesale, license a managed platform, or build one.
// Run from the repository root: node scripts/service-choice.js [--fabric sx|ib|oc] [--rate USD] [--fill PCT]
// --rate: managed base USD per billed GPU-hour before operating-age decay (input "premium").
// --fill: managed share of online capacity hours billed, percent (input "managedFill").
const E=require('../economy/model');
const {book,validateAll}=require('./catalog');

const KINDS=[['wholesale','Stay wholesale'],['buy','License'],['build','Build']];
const spec=id=>book.inputs.find(x=>x.id===id);

function analyze(options={}){
  const {fabric='sx',rate,fill}=options;
  if(!Object.hasOwn(E.fabrics,fabric))throw Error('Unknown fabric '+fabric+'. Use '+Object.keys(E.fabrics).join(', '));
  const changes={};
  if(rate!==undefined)changes.premium=rate;
  if(fill!==undefined)changes.managedFill=fill;
  const p=E.params(book,changes); // validates bounds, finiteness
  const decision=p[fabric+'Delay']+1; // close of the first selling month
  const base=E.project(p,fabric,'wholesale',0);
  const run=(kind,q)=>E.project(E.params(book,{...changes,...q}),fabric,kind,decision);
  const paths=KINDS.map(([kind,label])=>{
    const r=kind==='wholesale'?base:run(kind,{});
    const launch=kind==='wholesale'?null:decision+r.sw.lead+1;
    return {kind,label,launch,fee:r.sw.fee,monthly:kind==='wholesale'?0:r.sw.monthly,lead:r.sw.lead,
      npv:r.npv,incremental:r.npv-base.npv,profit:r.profit,lowest:r.lowest,feasible:r.feasible,
      managedMonths:r.rows.filter(x=>x.stage==='Managed').length,billed:r.billed};
  });
  // Thresholds. Project NPV is linear in the base rate and in managed fill, so each crossing is solved from the
  // two catalog bounds, then replayed through the full model. A crossing outside the bounds is reported, never clamped.
  const thresholds={};
  for(const kind of ['buy','build']){
    thresholds[kind]={};
    for(const [var_,id] of [['rate','premium'],['fill','managedFill']]){
      const s=spec(id),f=x=>run(kind,{[id]:x}),lo=f(s.min),hi=f(s.max);
      thresholds[kind][var_]={};
      for(const tname of ['matchWholesale','zeroNpv']){
        const metric=r=>tname==='zeroNpv'?r.npv:r.npv-base.npv; // crossing is metric = 0
        const vlo=metric(lo),vhi=metric(hi),slope=(vhi-vlo)/(s.max-s.min);
        let status,value=null,outside=null,replay=null;
        if(slope===0)status=vlo>=0?'met-across-range':'no-sensitivity';
        else{
          const x=s.min+(0-vlo)/slope;
          if(x>=s.min&&x<=s.max){
            replay=metric(f(x));
            if(Math.abs(replay)>1e-4)throw Error('Threshold replay failed for '+kind+' '+var_);
            status='crossing';value=x;
          }else{
            outside=x;
            status=vlo>=0&&vhi>=0?'met-across-range':'unreachable-in-range';
          }
        }
        thresholds[kind][var_][tname]={status,value,outside,min:s.min,max:s.max,replay};
      }
    }
  }
  const prov=['premium','managedFill','buySetup','buyTime','license','buyTeam','buildTeam','buildTime','runTeam','wage','burden','decay'].map(id=>{
    const s=spec(id);return {id,label:s.label,value:p[id],unit:s.unit,kind:s.kind,sources:s.sources.length};
  });
  return {fabric,name:E.fabrics[fabric].name,version:book.version,gpus:base.q.gpus,months:E.months,delay:base.q.delay,decision,
    inputs:{rate:p.premium,fill:p.managedFill,wholesaleFill:p.fill,reserved:p.reserved,haircut:p.haircut,decay:p.decay,hurdle:p.hurdle},
    paths,thresholds,provenance:prov,capex:base.q.capex};
}

const NA='n/a';
const usd=(x,d=0)=>x===null||x===undefined?NA:(x<0?'−':'')+'$'+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
function cell(t,unit){
  const v=x=>unit==='rate'?usd(x,4)+' /GPU-hr':x.toFixed(4)+'%';
  if(t.status==='crossing')return '**'+v(t.value)+'**';
  if(t.status==='met-across-range')return 'met at every value in '+v(t.min)+' to '+v(t.max);
  if(t.status==='unreachable-in-range'&&t.outside<t.min)return 'no attainable '+(unit==='rate'?'rate':'fill')+' in the catalog range '+v(t.min)+' to '+v(t.max)+': revenue per extra billed hour does not cover incremental energy';
  if(t.status==='unreachable-in-range')return 'not reachable: needs '+(unit==='rate'?usd(t.outside,4)+' /GPU-hr':t.outside.toFixed(4)+'%')+', outside '+v(t.min)+' to '+v(t.max);
  return 'unavailable: no sensitivity at these inputs';
}

function render(a){
  const i=a.inputs,out=[],kindName={buy:'License',build:'Build'};
  const w=a.paths[0];
  out.push('## Service choice · '+a.name);
  out.push('');
  out.push('Snapshot '+a.version+' · '+a.months+'-month model · '+a.gpus+' GPUs · USD, nominal · hurdle '+i.hurdle+'% per year. Read-only: nothing in the model or site changes. These are comparisons, not an investment recommendation.');
  out.push('');
  out.push('### Inputs');
  out.push('- Decision at the close of month **'+a.decision+'** (first selling month; commissioning is '+a.delay+' months). Wholesale continues through implementation. Wholesale terms stay as released: '+usd(i.reserved,2)+' per GPU-hour less a '+i.haircut+'% haircut, '+i.wholesaleFill+'% fill.');
  out.push('- Managed base rate **'+usd(i.rate,4)+' per billed GPU-hour** before operating-age decay; managed fill **'+i.fill+'%**.');
  out.push('');
  out.push('### Three paths, same fleet and horizon');
  out.push('| Path | Managed launch month | Software fee at decision | Running platform cost / month | Full-project NPV | Incremental NPV vs wholesale | Model feasible |');
  out.push('|---|---:|---:|---:|---:|---:|:---:|');
  for(const x of a.paths)out.push('| '+[x.label,x.launch===null?'none':x.launch,usd(x.fee),usd(x.monthly),usd(x.npv),x.kind==='wholesale'?'—':usd(x.incremental),x.feasible?'yes':'no'].join(' | ')+' |');
  out.push('');
  out.push('**Original project vs the switch.** Full-project NPV includes the '+usd(a.capex)+' initial capital and is the test against the hurdle. Wholesale project NPV is '+usd(w.npv)+'. Incremental NPV is only the change from switching after the capital is committed. A positive increment can sit beside a project NPV that is still below zero: it can make a weak project less bad without making it meet the return requirement.');
  out.push('');
  out.push('### Break-even managed terms');
  out.push('Each row changes one input and holds the other at the entered value. "Match wholesale" means incremental NPV of zero. "Zero project NPV" means the full project earns exactly the hurdle. Values come from full-precision model results; each crossing inside the catalog range was replayed through the model. Figures above the maximum illustrate the shortfall and cannot be achieved within the model.');
  out.push('');
  out.push('| Path | Target | Base rate (at fill '+i.fill+'%) | Managed fill (at rate '+usd(i.rate,4)+') |');
  out.push('|---|---|---|---|');
  for(const k of ['buy','build'])for(const [t,n] of [['matchWholesale','Match wholesale'],['zeroNpv','Zero project NPV']])
    out.push('| '+kindName[k]+' | '+n+' | '+cell(a.thresholds[k].rate[t],'rate')+' | '+cell(a.thresholds[k].fill[t],'fill')+' |');
  out.push('');
  out.push('Results above the catalog maximum are shown as not reachable rather than clamped. Where more volume lowers NPV, no fill in range works and no requirement is printed. Catalog bounds apply to rate and fill (fill cannot exceed 100%).'+(i.fill===0?' Managed fill is zero, so the managed rate has no effect here.':''));
  out.push('');
  out.push('### How the terms work');
  out.push('- **Aging.** The managed base rate falls by '+i.decay+'% after each 12 operating months of the fleet, counted from the first online month, not from managed launch. A later launch therefore starts on an already-aged price once it passes a 12-month step. Wholesale uses the same decay on its own rate. The managed rate takes no wholesale haircut.');
  out.push('- **Fill.** Managed fill is the percentage of online capacity hours billed on the managed service after launch. Before launch the wholesale fill applies. Fill also scales electricity in the model. It is a billing proxy, not measured utilization.');
  out.push('- **Timing.** The fee is paid at the decision month. Software costs accrue monthly only after launch. Both platform costs are modeled before financing in NPV.');
  out.push('');
  out.push('### Terms with weak evidence');
  out.push('| Input | Value | Catalog kind | Cited sources |');
  out.push('|---|---:|---|---:|');
  for(const x of a.provenance)out.push('| '+x.label+' | '+x.value+' '+x.unit+' | '+x.kind+' | '+x.sources+' |');
  out.push('');
  out.push('Assumptions are scenario choices. The source count refers to the original catalog entry. Where the managed price cites sources, they are context for the price level only; they do not confirm this scenario or any rate or fill you enter. Managed price and fill are scenario inputs, not observed market terms.');
  out.push('');
  out.push('"Model feasible" checks only funding, cash and power capacity. It does not test market demand or returns. Managed billing is assumed to start immediately at launch at the entered fill share, with no ramp.');
  return out.join('\n')+'\n';
}

const flags={'--fabric':'fabric','--rate':'rate','--fill':'fill'};
function parse(argv){
  const o={};
  for(let k=0;k<argv.length;k+=2){
    const key=flags[argv[k]];
    if(!key)throw Error('Unknown option '+argv[k]);
    const v=argv[k+1];
    if(v===undefined||v.startsWith('--'))throw Error('Missing value for '+argv[k]);
    if(key==='fabric')o.fabric=v;
    else{
      if(!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(v.trim()))throw Error('Check '+argv[k]+': not a number');
      o[key]=Number(v);
    }
  }
  return o;
}

if(require.main===module){
  try{validateAll();process.stdout.write(render(analyze(parse(process.argv.slice(2)))));}
  catch(e){console.error('Error: '+e.message);process.exitCode=1;}
}
module.exports={analyze,render,parse};
