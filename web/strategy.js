// Each study is an independent change to the same wholesale fleet.
// Field tuple: label, default, minimum, maximum, step.
const serviceStudies = {
 setup:{
  title:'Server setup', paper:'server-setup', question:'Who should prepare each rented node?',
  note:'Rent runs during setup. Faster delivery earns no extra GPU hours. One job prepares one node.',
  terms:'Pay startup in month 2. Manual service starts in month 3 with 2 hours per job. License starts in month 4 with 0.5 hours and build in month 5 with 0.25 hours. Build costs $500 monthly. No paid jobs before launch.',
  fields:{
   volume:['Jobs / month',12,0,32,1],fee:['Fee / job ($)',250,0,5000,0.01],
   wage:['Avoidable labor ($/h)',75,0,500,0.01],license:['License ($/month)',1000,0,20000,0.01]
  }
 },
 network:{
  title:'Network segmentation',paper:'tenant-segmentation',question:'When does automation beat templates?',
  note:'Assume equal isolation. Sell only newly billable time. Use 0% if rent already runs during handoffs.',
  terms:'Templates take 3 paid hours per four-node handoff from month 3. Pay startup in month 2 and keep templates until launch. License takes 0.5 hours from month 4 and build takes 0.25 hours from month 6 at $600 monthly. Each saves 3 elapsed hours on 32 GPUs. Additional sales use fleet rental rates less marginal power.',
  fields:{
   volume:['Handoffs / month',8,0,32,1],share:['Saved hours sold (%)',50,0,100,0.01],
   wage:['Avoidable labor ($/h)',80,0,500,0.01],license:['License ($/month)',1600,0,20000,0.01]
  }
 },
 cpu:{
  title:'Adjacent CPU',paper:'adjacent-cpu',question:'Own nearby servers or buy core-hours?',
  note:'Assume equal performance and a partner with 512 cores available. At 50% duty, peak demand doubles.',
  terms:'Pay $6,000 for integration plus $18,000 per 64-core host in month 2. Sell from month 3. Operations cost $450 monthly plus $400 for an owned pool and $200 per host. Each host draws 0.2 kW plus up to 0.6 kW with load. Buy overflow at the partner rate.',
  fields:{
   volume:['Average CPU cores',96,0,256,1],duty:['Busy time (50 or 100%)',100,50,100,50],
   price:['Sale ($/core-hour)',0.065,0,1,0.0001],partner:['Partner ($/core-hour)',0.045,0,1,0.0001]
  }
 },
 inference:{
  title:'Managed inference',paper:'managed-inference',question:'Rent one node, host it or meter tokens?',
  note:'Throughput is a requirement to benchmark. Both endpoint offers assume the same workload fits one eight-GPU server.',
  terms:'Pay startup in month 3. From month 6 replace one node’s rent with hosting or metered revenue. Deduct $7,000 monthly plus power to reach full load. Each paid request bills 2,000 input and 500 output tokens. Endpoint prices stay flat. No return to rental during idle time.',
  fields:{
   volume:['Paid requests / month',6000000,0,12000000,1],fixed:['Hosting ($/month)',44000,0,200000,0.01],
   input:['Input ($/million tokens)',2,0,100,0.01],output:['Output ($/million tokens)',8,0,100,0.01],
   fill:['Wholesale occupancy (%)',85,0,100,1],busy:['Busy time (%)',80,1,100,1]
  }
 }
};

function strategyDefaults(id) {
 return Object.fromEntries(Object.entries(serviceStudies[id].fields).map(([key,f])=>[key,f[1]]));
}

function strategyComparison(engine,book,id,values) {
 if (!Object.hasOwn(serviceStudies,id)) throw Error('Unknown study');
 const study=serviceStudies[id];
 for (const [key,[label,,min,max,step]] of Object.entries(study.fields)) {
  const v=values[key];
  if (!Number.isFinite(v)||v<min||v>max||Math.abs(v/step-Math.round(v/step))>1e-7)
   throw Error(`${label} needs a value from ${min} to ${max} in steps of ${step}.`);
 }
 const p=engine.params(book,id==='inference'?{fill:values.fill}:{});
 const base=engine.project(p,'sx');
 const power=p.power*(1-p.idle/100)*p.pue*p.energy;
 const decision=id==='inference'?3:2;
 const discount=base.rows.map(r=>(1+p.hurdle/100)**(-r.m/12));

 function run(n) {
  const rows=[];
  // Baseline expense is common to all paths. Only handoffs add an expense
  // before switching, and automation replaces that work upon activation.
  const templates=id==='network'?n*values.wage*3:0;
  function add(name,startup,first,margin) {
   let delta=0,npv=0,projectNPV=base.npv,low=base.q.cash,cash=base.q.cash,payback=null;
   for (const [i,r] of base.rows.entries()) {
    const flow=r.m===decision?-startup:r.m>=first?margin(r):0;
    const net=flow-(r.m>base.q.delay?templates:0);
    delta+=flow;
    npv+=flow*discount[i];
    projectNPV+=net*discount[i];
    cash+=r.net+net;
    low=Math.min(low,cash);
    if (r.m>=first && delta>=0 && payback===null) payback=r.m;
   }
   rows.push({name,startup,first,npv,delta,payback,low,cash,projectNPV,profit:base.profit+cash-base.cash});
  }
  const v=values;
  if (id==='setup') {
   add('Customer setup',0,Infinity);
   add('Manual',1200,3,()=>n*(v.fee-2*v.wage));
   add('License',4500,4,()=>n*(v.fee-0.5*v.wage)-v.license);
   add('Build',30000,5,()=>n*(v.fee-0.25*v.wage)-500);
  } else if (id==='network') {
   const sold=96*n*v.share/100;
   const extra=r=>sold*(r.rate-power/p.perNode);
   add('Templates',0,Infinity);
   add('License',12000,4,r=>extra(r)+n*2.5*v.wage-v.license);
   add('Build',40000,6,r=>extra(r)+n*2.75*v.wage-600);
  } else if (id==='cpu') {
   add('GPU only',0,Infinity);
   for (const hosts of [0,2,4,8]) {
    const hours=engine.hours;
    const local=Math.min(n,hosts*64*v.duty/100)*hours;
    const energy=(0.2*hosts*hours+0.6*local/64)*p.pue*p.energy;
    const costs=450+(hosts?400+200*hosts:0)+energy+(n*hours-local)*v.partner;
    add(hosts?hosts+' hosts':'Partner only',6000+18000*hosts,3,()=>n*hours*v.price-costs);
    rows.at(-1).overflow=n*hours-local;
   }
  } else {
   const cost=r=>7000+power*(1-p.fill/100)*engine.hours+r.sales/p.nodes;
   const revenue=n*(2000*v.input+500*v.output)/1e6;
   add('Wholesale',0,Infinity);
   add('Fixed hosting',40000,6,r=>v.fixed-cost(r));
   add('Metered',40000,6,r=>revenue-cost(r));
  }
  const top=Math.max(...rows.map(r=>r.npv));
  const leaders=rows.filter(r=>top-r.npv<1e-6);
  return {rows,leaders,label:leaders.map(r=>r.name).join(' / ')};
 }
 const bands=[];
 const max=study.fields.volume[3];
 function append(start,end) {
  const {label}=run(start);
  if (bands.at(-1)?.label===label) bands.at(-1).end=end;
  else bands.push({start,end,label});
 }
 if (id==='inference') {
  // Only metering varies with requests. Find the first count where it shares
  // the lead or wins, retaining a one-request tie as its own band.
  const leads=n=>run(n).leaders.some(r=>r.name==='Metered');
  let lo=0,hi=max+1;
  while (lo<hi) {
   const mid=Math.floor((lo+hi)/2);
   if (leads(mid)) hi=mid;
   else lo=mid+1;
  }
  if (lo>0) append(0,lo-1);
  if (lo<=max) append(lo,lo);
  if (lo<max) append(lo+1,max);
 } else {
  for (let n=0;n<=max;n++) append(n,n);
 }
 return {...run(values.volume),bands};
}

if (typeof module!=='undefined') module.exports={strategyDefaults,strategyComparison};

function showStrategy() {
 const studies=Object.entries(serviceStudies);
 const scenarios=Object.fromEntries(studies.map(([id])=>[id,strategyDefaults(id)]));
 root.innerHTML=`<section id="strategy">
  <div class="head"><div class="line"><span class="label">Service economics · 36 months · USD</span>
  <a href="services.html">Fleet-wide comparison →</a></div>
  <h1>Service Strategy Explorer</h1>
  <p>Choose a service and change the assumptions to see when it pays. Each study has its own baseline. Keep the results separate to avoid counting the same revenue twice.</p></div>
  <div class="strategy-choices" role="group" aria-label="Service decision">${studies.map(([id,s],i)=>
   `<button type="button" data-study="${id}"><span>0${i+1}</span>${s.title}</button>`).join('')}</div>
  <div id="strategyBody"></div></section>`;
 const choices=root.querySelectorAll('[data-study]');
 const body=root.querySelector('#strategyBody');
 function open(id) {
  const study=serviceStudies[id];
  choices.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.study===id)));
  body.innerHTML=`<section class="card">
   <div class="line"><h2>${study.question}</h2><button class="link" id="strategyReset">Reset this study</button></div>
   <p class="sub">${study.note}</p>
   <form id="strategyInputs">${Object.entries(study.fields).map(([key,[label,,min,max,step]])=>
    `<label>${label}<input name="${key}" type="number" required min="${min}" max="${max}" step="${step}" value="${scenarios[id][key]}"></label>`).join('')}</form>
   <small>Illustrative inputs · No changes to your simulator or saved decisions.</small>
   <div role="alert" class="down" id="strategyError"></div>
  </section>
  <div id="strategyResults"></div>
  ${fold('Assumptions and calculation',`<p>${study.terms}</p>
   <p>Spectrum-X · 32 servers · 256 GPUs · 730 hours/month · $25M equity · no debt or resale. Wholesale starts in month 3 at $6.30 net per billed GPU-hour and falls 10% every 12 operating months. ${id==='inference'?'Use your selected wholesale occupancy.':'Wholesale occupancy is 85%.'}</p>
   <p>Net present value (NPV) discounts month-end cash flows at 12% effective annual. Added NPV and cash are relative to the first option. Payback is the first calendar month after spending when cumulative undiscounted added cash reaches zero or above. Rankings compare NPV before funding checks. Minimum cash includes the order and month-ends. Values are rounded for display.</p>
   <a href="https://github.com/afewell-hh/neocloud-economics/blob/7d5eaeb5223786d2c7e2b2794c20c0417b0950bc/docs/research/${study.paper}.md">Read the original study and its limits ↗</a>`)}`;
  const form=body.querySelector('form'),results=body.querySelector('#strategyResults');
  let selected;
  function update() {
   const fields=[...form.elements];
   const values=Object.fromEntries(fields.map(el=>[el.name,el.valueAsNumber]));
   const error=body.querySelector('#strategyError');
   const invalid=fields.find(el=>!el.validity.valid);
   fields.forEach(el=>el.setAttribute('aria-invalid',String(!el.validity.valid)));
   if (invalid) {
    error.textContent=study.fields[invalid.name][0]+' · '+invalid.validationMessage;
    results.replaceChildren();
    return;
   }
   error.textContent='';
   scenarios[id]=values;
   const {rows,leaders,label,bands}=strategyComparison(E,B,id,values);
   const lead=leaders[0],v=values;
   const span=Math.max(1,...rows.map(r=>Math.abs(r.npv)));
   const nearTie=rows.some(r=>lead.npv-r.npv>1e-6&&lead.npv-r.npv<1);
   const signed=x=>(x>0?'+':'')+usd(x,nearTie||Math.abs(x)<1&&x!==0?2:0);
   const insight={
    setup:()=>`${fmt(v.volume)} jobs × ${usd(v.fee,2)} = ${usd(v.volume*v.fee,2)} gross sales per live month.`,
    network:()=>`${fmt(96*v.volume*v.share/100,2)} additional billed GPU-hours per month after automation launches.`,
    cpu:()=>`${fmt(v.volume*E.hours)} core-hours per month · ${fmt(v.volume*100/v.duty)} cores at peak.`,
    inference:()=>`${usd(v.volume*2000*v.input/1e6,2)} input + ${usd(v.volume*500*v.output/1e6,2)} output per month. Requires ${fmt(Math.ceil(v.volume/(E.hours*3600*v.busy/100)*1000)/1000,3)} successful requests per busy second across the node.`
   };
   results.innerHTML=`<div class="strategy-layout"><section class="card">
    <h2>Added NPV</h2><p class="sub">Against ${rows[0].name.toLowerCase()} · Select an option for its cash flows.</p>
    <div class="strategy-lines">${rows.map((r,i)=>`<button type="button" data-plan="${i}">
      <span>${r.name}</span><span class="strategy-axis" aria-hidden="true"><i class="${tone(r.npv)}" style="width:${Math.abs(r.npv)/span*50}%"></i></span>
      <b class="${tone(r.npv)}">${signed(r.npv)}</b></button>`).join('')}</div>
    <p role="status" class="strategy-lead">${leaders.length>1?'Tied for highest NPV':'Highest NPV'} · <strong>${label}</strong></p>
    ${leaders.some(r=>r.low<0)?'<p class="warn">A leading option needs additional funding. Check minimum cash before committing.</p>':''}
    <p class="sub">${insight[id]()}</p>
   </section><section class="card" id="strategyDetail" aria-live="polite"></section></div>
   <section class="card"><h2>Where the choice changes</h2>
   <p class="sub">${study.fields.volume[0]} · Highest NPV at each whole value. Choose a range to test its first value.</p>
   <div class="strategy-bands">${bands.map(b=>`<button type="button" class="alt" data-volume="${b.start}">
    <b>${fmt(b.start)}${b.start===b.end?'':' – '+fmt(b.end)}</b>${b.label}</button>`).join('')}</div></section>`;
   const buttons=results.querySelectorAll('[data-plan]');
   function inspect(index) {
    const r=rows[index];
    buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===index)));
    results.querySelector('#strategyDetail').innerHTML=`
     <div class="label">Selected option</div><h2>${r.name}</h2>
     ${row('Initial spend',usd(r.startup))}
     ${index?row('First service month',r.first):''}
     ${row('Added cash by month 36',signed(r.delta))}
     ${row('Payback',index===0?'Baseline':r.payback?'Month '+r.payback:'None by month 36')}
     ${r.overflow===undefined?'':row('Partner core-hours / month',fmt(r.overflow))}
     <h3>Whole project</h3>
     ${row('Minimum cash',usd(r.low),tone(r.low))}
     ${row('Ending cash',usd(r.cash))}
     ${row('Pre-tax profit',usd(r.profit),tone(r.profit))}
     ${row('Project NPV',usd(r.projectNPV),tone(r.projectNPV))}
     ${r.low<0?'<strong class="down">Additional funding needed</strong>':''}`;
   }
   buttons.forEach((btn,i)=>btn.onclick=()=>{selected=i;inspect(i);});
   inspect(selected??rows.indexOf(lead));
   results.querySelectorAll('[data-volume]').forEach(btn=>btn.onclick=()=>{
    form.elements.volume.value=btn.dataset.volume;
    selected=undefined;
    update();
    form.elements.volume.focus();
   });
  }
  form.oninput=update;
  form.onsubmit=e=>e.preventDefault();
  body.querySelector('#strategyReset').onclick=()=>{
   scenarios[id]=strategyDefaults(id);
   open(id);
   body.querySelector('#strategyReset').focus();
  };
  update();
 }
 choices.forEach(btn=>btn.onclick=()=>open(btn.dataset.study));
 open('setup');
}
