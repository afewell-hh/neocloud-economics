// Each study is an independent change to the same wholesale fleet.
// Field tuple: label, default, minimum, maximum, step, optional choice labels.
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
 },
 orchestration:{
  title:'Managed Kubernetes',paper:'managed-orchestration',question:'License a platform or build for existing renters?',
  note:'Each workspace adds a management fee on one rented eight-GPU node. Rent stays unchanged. Confirm isolation, support and simultaneous node availability before offering up to 16 workspaces.',
  terms:'Expense setup in month 3. From each launch through month 36, keep subscriptions and monthly costs flat. Integration also pays the higher of the monthly minimum and the GPU charge, even with zero subscribers. Building has no license fee. The break-even fee covers setup and operating costs at zero added NPV, rounded up to the cent.',
  fields:{
   volume:['Paid workspaces',8,0,16,1],fee:['Fee / workspace ($/mo)',4000,0,100000,0.01],
   fleet:['License coverage',0,0,1,1,['Managed GPUs','Entire fleet']],
   rate:['License / GPU ($/mo)',140,0,10000,0.01],minimum:['License minimum ($/mo)',8000,0,500000,0.01],
   integration:['Integration setup ($)',40000,0,5000000,0.01],integrateOps:['Integration operations ($/mo)',9000,0,500000,0.01],
   integrateMonth:['Integration launch month',6,4,36,1],
   build:['Build setup ($)',160000,0,5000000,0.01],buildOps:['Build operations ($/mo)',13000,0,500000,0.01],
   buildMonth:['Build launch month',10,4,36,1]
  }
 },
 recovery:{
  title:'Node recovery',paper:'node-recovery',question:'When does faster node replacement pay?',
  note:'One training contract needs all 16 nodes together. Manual recovery takes 4 hours per incident. Rent continues during outages. Try alternating busy and quiet months to see how a monthly credit cap changes the result.',
  terms:'Reserve one of 32 nodes from month 3. Remove its rent and above-idle power. Assume separate incidents and a ready spare each time. Alternating months double the average count in busy months and have zero incidents in quiet months. Start in month 3. Cap credits per contract each month unless uncapped. Expense setup in month 3. Use manual recovery until integration launches in month 6 or build in month 10. Pay monthly costs from launch even in quiet months. No rating or renewal benefit assumed.',
  fields:{
   volume:['Average incidents / month',3,0,16,1],
   pattern:['Incident timing',0,0,2,1,['Steady','Busy then quiet','Quiet then busy']],
   uncapped:['Credit terms',0,0,1,1,['Monthly cap','Uncapped']],
   rate:['Credit / outage hour ($)',500,0,10000,0.01],cap:['Monthly cap ($)',6000,0,1000000,0.01],
   integration:['Integration setup ($)',12000,0,5000000,0.01],integrateOps:['Integration ($/mo)',1800,0,500000,0.01],
   integrateHours:['Integration hours / incident',1,0,4,0.01],
   build:['Build setup ($)',50000,0,5000000,0.01],buildOps:['Build ($/mo)',900,0,500000,0.01],
   buildHours:['Build hours / incident',0.5,0,4,0.01]
  }
 }
};

function strategyDefaults(id) {
 return Object.fromEntries(Object.entries(serviceStudies[id].fields).map(([key,f])=>[key,f[1]]));
}

function validateStrategyInputs(id,values) {
 if (!Object.hasOwn(serviceStudies,id)) throw Error('Unknown study');
 const study=serviceStudies[id];
 for (const [key,[label,,min,max,step]] of Object.entries(study.fields)) {
  const v=values[key];
  if (!Number.isFinite(v)||v<min||v>max||Math.abs(v/step-Math.round(v/step))>1e-7)
   throw Error(`${label} needs a value from ${min} to ${max} in steps of ${step}.`);
 }
}

// Month 3 starts the first two-month pair. Preserve the same incident total.
function incidentPair(average,pattern) {
 if (pattern===0) return [average,average];
 return pattern===1?[2*average,0]:[0,2*average];
}

function strategyComparison(engine,book,id,values,includeBands=true) {
 validateStrategyInputs(id,values);
 const study=serviceStudies[id];
 const p=engine.params(book,id==='inference'?{fill:values.fill}:{});
 const base=engine.project(p,'sx');
 const power=p.power*(1-p.idle/100)*p.pue*p.energy;
 const decision=['inference','orchestration','recovery'].includes(id)?3:2;
 const discount=base.rows.map(r=>(1+p.hurdle/100)**(-r.m/12));

 function run(n) {
  const rows=[];
  // Charge the baseline once per project. Each option adds only its difference.
  const templates=id==='network'?n*values.wage*3:0;
  let baselineCost=()=>templates;
  function add(name,startup,first,margin) {
   let delta=0,npv=0,projectNPV=base.npv,low=base.q.cash,cash=base.q.cash,payback=null;
   for (const [i,r] of base.rows.entries()) {
    const flow=r.m===decision?-startup:r.m>=first?margin(r):0;
    const net=flow-(r.m>base.q.delay?baselineCost(r):0);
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
  } else if (id==='recovery') {
   const pair=incidentPair(n,v.pattern);
   const incidents=m=>pair[(m-3)%2];
   const credit=(count,hours)=>Math.min(v.uncapped?Infinity:v.cap,count*hours*v.rate);
   // Keep idle electricity and all installed capital in the common fleet.
   baselineCost=r=>r.sales/p.nodes-power*r.occupancy*engine.hours+credit(incidents(r.m),4);
   function recovery(name,setup,first,monthly,hours) {
    let hoursSaved=0,creditsSaved=0;
    add(name,setup,first,r=>{
     const count=incidents(r.m);
     const savings=credit(count,4)-credit(count,hours);
     hoursSaved+=count*(4-hours);
     creditsSaved+=savings;
     return savings-monthly;
    });
    Object.assign(rows.at(-1),{hoursSaved,creditsSaved});
   }
   recovery('Manual',0,Infinity,0,4);
   recovery('Integrate',v.integration,6,v.integrateOps,v.integrateHours);
   recovery('Build',v.build,10,v.buildOps,v.buildHours);
  } else if (id==='orchestration') {
   const covered=(v.fleet?p.nodes:n)*p.perNode;
   const license=Math.max(v.minimum,covered*v.rate);
   function managed(name,setup,first,cost) {
    const margin=n*v.fee-cost;
    add(name,setup,first,()=>margin);
    const weight=discount.slice(first-1).reduce((sum,d)=>sum+d,0);
    const floor=n ? (cost+setup*discount[decision-1]/weight)/n : null;
    Object.assign(rows.at(-1),{margin,floor});
   }
   add('Defer',0,Infinity);
   managed('Integrate',v.integration,v.integrateMonth,v.integrateOps+license);
   Object.assign(rows.at(-1),{covered,license});
   managed('Build',v.build,v.buildMonth,v.buildOps);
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
 if (!includeBands) return run(values.volume);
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

// Advance the schema if a study's option order or cash-flow rules change.
function strategyLibrary(storage,engine,book,engineId,id) {
 const create=typeof module==='undefined'?scenarioBook:require('./scenarios').scenarioBook;
 const plans=strategyComparison(engine,book,id,strategyDefaults(id),false).rows;
 const fields=Object.keys(serviceStudies[id].fields);
 return create(storage,`strategy-v1-${id}-${book.version}-${engineId}`,values=>{
  if (!values || Array.isArray(values) || Object.keys(values).length!==fields.length+2 ||
      !fields.every(k=>Object.hasOwn(values,k)) || !Number.isInteger(values.plan) || !plans[values.plan] ||
      values.planName!==plans[values.plan].name)
   throw Error('Invalid saved option or assumptions.');
  validateStrategyInputs(id,values);
 },[...fields,'plan','planName']);
}

function strategySnapshot(engine,book,id,values) {
 const {rows,label}=strategyComparison(engine,book,id,values,false);
 return {values,leader:label,baseline:rows[0],option:rows[values.plan]};
}

if (typeof module!=='undefined') module.exports={strategyDefaults,strategyComparison,strategyLibrary,strategySnapshot};

function showStrategy() {
 const studies=Object.entries(serviceStudies);
 const selections={};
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
   <form id="strategyInputs" data-service="${id}">${Object.entries(study.fields).map(([key,[label,,min,max,step,options]])=>{
    const value=scenarios[id][key];
    const control=options
     ? `<select name="${key}">${options.map((s,i)=>`<option value="${i}" ${i===value?'selected':''}>${s}</option>`).join('')}</select>`
     : `<input name="${key}" type="number" required min="${min}" max="${max}" step="${step}" value="${value}">`;
    return `<label>${label}${control}</label>`;
   }).join('')}</form>
   <small>Illustrative inputs · Edits leave your simulator and saved copies unchanged.</small>
   <div role="alert" class="down" id="strategyError"></div>
  </section>
  <details class="panel" id="strategySaves">
   <summary>Save and compare scenarios <span id="caseCount"></span></summary>
   <div id="caseTools"></div><p role="status" id="caseStatus"></p>
  </details>
  <div id="strategyResults"></div>
  ${fold('Assumptions and calculation',`<p>${study.terms}</p><div id="strategyMethod">
   <p>Spectrum-X · 32 servers · 256 GPUs · 730 hours/month · $25M equity · no debt or resale. Wholesale starts in month 3 at $6.30 net per billed GPU-hour and falls 10% every 12 operating months. ${id==='inference'?'Use your selected wholesale occupancy.':'Wholesale occupancy is 85%.'}</p>
   <p>Net present value (NPV) discounts month-end cash flows at 12% effective annual. Added NPV and cash are relative to the first option. Payback is the first calendar month after spending when cumulative undiscounted added cash reaches zero or above. Rankings compare NPV before funding checks. Minimum cash includes the order and month-ends. Values are rounded for display.</p></div>
   <a href="https://github.com/afewell-hh/neocloud-economics/blob/597ac3b5d67f054822f7f2730b050cfcb71a3701/docs/research/${study.paper}.md">Read the original study and its limits ↗</a>`)}`;
  const form=body.querySelector('form'),results=body.querySelector('#strategyResults');
  let selected=selections[id];
  const refresh=setupStrategyLibrary(body,id,values=>{
   const {plan,planName,...inputs}=values;
   selected=plan;
   for (const field of form.elements) field.value=inputs[field.name];
   update();
  });
  function update() {
   if (id==='recovery') {
    const cap=form.elements.cap;
    if (!cap.validity.valid && form.elements.uncapped.value==='1') cap.value=scenarios[id].cap;
    cap.disabled=form.elements.uncapped.value==='1';
   }
   const fields=[...form.elements];
   const values=Object.fromEntries(fields.map(el=>[el.name,el.type==='select-one'?Number(el.value):el.valueAsNumber]));
   const error=body.querySelector('#strategyError');
   const invalid=fields.find(el=>!el.validity.valid);
   fields.forEach(el=>el.setAttribute('aria-invalid',String(!el.validity.valid)));
   if (invalid) {
    error.textContent=study.fields[invalid.name][0]+' · '+invalid.validationMessage;
    refresh(null);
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
    recovery:()=>{
     const pair=incidentPair(v.volume,v.pattern);
     const timing=v.pattern?'Alternate '+pair.join(' and ')+' starting in month 3.':v.volume+' each month.';
     const terms=v.uncapped?'Credits have no cap.':'The credit cap resets every month.';
     return `${fmt(34*v.volume)} incidents in 34 rental months. ${timing} ${terms} All options reserve one spare.`;
    },
    orchestration:()=>`${usd(v.volume*v.fee,2)} in monthly fees. Integration covers ${rows[1].covered} GPUs and costs ${usd(rows[1].license,2)} per month in licenses${rows[1].covered*v.rate<v.minimum?' at the contract minimum':''}.`,
    setup:()=>`${fmt(v.volume)} jobs × ${usd(v.fee,2)} = ${usd(v.volume*v.fee,2)} gross sales per live month.`,
    network:()=>`${fmt(96*v.volume*v.share/100,2)} additional billed GPU-hours per month after automation launches.`,
    cpu:()=>`${fmt(v.volume*E.hours)} core-hours per month · ${fmt(v.volume*100/v.duty)} cores at peak.`,
    inference:()=>`${usd(v.volume*2000*v.input/1e6,2)} input + ${usd(v.volume*500*v.output/1e6,2)} output per month. Requires ${fmt(Math.ceil(v.volume/(E.hours*3600*v.busy/100)*1000)/1000,3)} successful requests per busy second across the node.`
   };
   results.innerHTML=`<div class="strategy-layout"><section class="card">
    <h2>Added NPV</h2><p class="sub">Baseline · ${rows[0].name} · Select an option for its cash flows.</p>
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
    selections[id]=selected;
    refresh({...values,plan:index,planName:r.name});
    buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===index)));
    results.querySelector('#strategyDetail').innerHTML=`
     <div class="label">Selected option</div><h2>${r.name}</h2>
     ${row('Initial spend',usd(r.startup))}
     ${index?row('First service month',r.first):''}
     ${id==='recovery'?row('Customer outage hours avoided',fmt(r.hoursSaved,2))+
      row('Credits saved by month 36',usd(r.creditsSaved,2)):''}
     ${r.margin===undefined?'':row('Monthly contribution',usd(r.margin,2))+
      row('Break-even fee / workspace / mo',r.floor===null?'No subscribers':usd(Math.ceil(r.floor*100-1e-8)/100,2))}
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
    update();
    form.elements.volume.focus();
   });
  }
  form.oninput=update;
  form.onsubmit=e=>e.preventDefault();
  body.querySelector('#strategyReset').onclick=()=>{
   delete selections[id];
   scenarios[id]=strategyDefaults(id);
   open(id);
   body.querySelector('#strategyReset').focus();
  };
  update();
 }
 choices.forEach(btn=>btn.onclick=()=>open(btn.dataset.study));
 open('setup');
}

function setupStrategyLibrary(body,id,load) {
 const study=serviceStudies[id];
 const panel=body.querySelector('#strategySaves');
 const tools=panel.querySelector('#caseTools'),status=panel.querySelector('#caseStatus');
 let library,current;
 try {
  library=strategyLibrary(localStorage,E,B,ENGINE,id);
 } catch {
  status.textContent='Browser storage is unavailable or the saved list is unreadable. Existing data is untouched. You can still edit this study.';
  return ()=>{};
 }
 tools.innerHTML=`<p class="sub">Stored only in this browser for ${study.title} · ${esc(B.version)}. Use a non-sensitive name. Save edits under a new name to keep both versions.</p>
  <div id="caseOption" class="sub"></div>
  <form id="caseSave" class="case-actions">
   <label>Scenario name<input required maxlength="60" autocomplete="off" placeholder="e.g. September forecast"></label>
   <button>Save scenario</button>
  </form>
  <div class="case-files">
   <div class="actions">
    <button type="button" class="alt" id="caseImport">Import JSON</button>
    <input id="caseFile" type="file" hidden accept=".json,application/json">
    <button type="button" class="alt" id="caseBackup">Export all saves for this study</button>
   </div>
   <small>Files contain names, selected options and inputs. Review them before sharing. Import into the same study, edition and model. Existing saves are kept.</small>
  </div>
  <div id="caseLibrary">
   <div class="case-actions">
    <label>A · Saved scenario<select id="caseA"></select></label>
    <label>B · Compare with<select id="caseB"></select></label>
    <button class="alt" id="caseLoad">Load A</button>
    <button class="alt" id="caseExport">Export A</button>
    <button class="link" id="caseDelete">Delete A</button>
   </div>
   <div class="line">
    <h3>Investment comparison</h3>
    <button id="casePrint">Print or save PDF</button>
   </div>
   <div id="caseResults"></div>
  </div>`;
 const get=selector=>tools.querySelector(selector);
 const a=get('#caseA'),b=get('#caseB'),save=get('#caseSave'),name=save.querySelector('input');
 save.after(status);
 const output=get('#caseResults');
 function compare() {
  get('#casePrint').disabled=true;
  if (!panel.open || !library.items.length) { output.replaceChildren(); return; }
  if (!current && b.value==='live') {
   output.textContent='Fix the current inputs or choose another saved scenario for B.';
   return;
  }
  const left=library.items[Number(a.value)];
  const right=b.value==='live'?{name:'Current inputs',values:current}:library.items[Number(b.value)];
  const [x,y]=[left,right].map(item=>strategySnapshot(E,B,id,item.values));
  const metric=(label,l,r,changed=false)=>`<tr class="${changed?'case-changed':''}"><th scope="row">${esc(label)}</th><td>${esc(l)}</td><td>${esc(r)}</td></tr>`;
  const amount=(label,key)=>metric(label,usd(x.option[key],2),usd(y.option[key],2));
  const difference=key=>{
   const diff=y.option[key]-x.option[key];
   if (Math.abs(diff)<0.005) return '<b>$0.00</b>';
   return `<b class="${tone(diff)}">${diff>0?'+':''}${usd(diff,2)}</b>`;
  };
  const payback=s=>s.values.plan===0?'Baseline':s.option.payback?'Month '+s.option.payback:'None by month 36';
  const baselineDiff=Math.abs(x.baseline.projectNPV-y.baseline.projectNPV)>=0.005;
  output.innerHTML=`<div class="case-delta"><span>B − A · Added NPV ${difference('npv')}</span>
   <span>B − A · Project NPV ${difference('projectNPV')}</span>
   <span>B − A · Ending cash ${difference('cash')}</span></div>
   ${baselineDiff?'<p class="warn">The baselines differ. Added NPV uses each scenario’s own baseline. Project NPV includes the change in that baseline.</p>':''}
   <p class="sub">Figures use the selected options. The highest NPV row shows which option leads under each set of assumptions.</p>
   <table aria-label="Scenario comparison"><thead><tr><th scope="col">Measure</th><th scope="col">A · ${esc(left.name)}</th><th scope="col">B · ${esc(right.name)}</th></tr></thead>
   <tbody>
   ${metric('Selected option',x.option.name,y.option.name,x.values.plan!==y.values.plan)}
   ${metric('Highest NPV',x.leader,y.leader)}
   ${metric('Baseline',x.baseline.name,y.baseline.name)}
   ${metric('Baseline NPV',usd(x.baseline.projectNPV,2),usd(y.baseline.projectNPV,2))}
   ${amount('Added NPV','npv')}${amount('Added cash','delta')}
   ${id==='recovery'?metric('Customer outage hours avoided',fmt(x.option.hoursSaved,2),fmt(y.option.hoursSaved,2))+
    amount('Credits saved','creditsSaved'):''}
   ${amount('Initial spend','startup')}${metric('Payback',payback(x),payback(y))}
   ${amount('Project NPV','projectNPV')}${amount('Pre-tax profit','profit')}
   ${amount('Ending cash','cash')}${amount('Minimum cash','low')}
   ${metric('Funding',x.option.low<0?'Shortfall':'Funded',y.option.low<0?'Shortfall':'Funded')}
   </tbody></table>
   <h3>Assumptions</h3><small>Changed inputs are marked with an asterisk.</small>
   <table aria-label="Scenario assumptions"><thead><tr><th scope="col">Input</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
   <tbody>${Object.entries(study.fields).map(([key,[label]])=>{
    const format=values=>id==='recovery' && key==='cap' && values.uncapped?'Unused':
      study.fields[key][5]?.[values[key]]??values[key].toLocaleString('en-US',{maximumFractionDigits:4});
    const a=format(x.values),b=format(y.values);
    return metric(label+(a!==b?' *':''),a,b,a!==b);
   }).join('')}</tbody></table>`;
  get('#casePrint').disabled=false;
 }
 function chooseB(index) {
  b.replaceChildren(new Option('Current inputs','live'));
  library.items.forEach((item,i)=>{
   if (String(i)!==a.value) b.add(new Option(item.name,String(i)));
  });
  b.value=index===undefined?'live':String(index);
  compare();
 }
 function list(left=0,right) {
  const {items}=library;
  panel.querySelector('#caseCount').textContent='('+items.length+')';
  get('#caseLibrary').hidden=!items.length;
  get('#caseBackup').disabled=!items.length;
  a.replaceChildren(...items.map((item,i)=>new Option(item.name,String(i))));
  a.value=String(left);
  chooseB(right);
 }
 function write(action) {
  try { action(); }
  catch (error) {
   const cause=error.name==='QuotaExceededError'?'Storage is full.':error.name==='SecurityError'?'Access is blocked.':'';
   status.textContent=error.name==='Error'?error.message:
    'Cannot write browser storage. '+cause+' Your saved scenarios have not changed.';
  }
 }
 const picker=get('#caseFile');
 get('#caseImport').onclick=()=>picker.click();
 bindScenarioImport(picker,panel,status,library,list,write);
 get('#caseBackup').onclick=()=>write(()=>download(library.backup(),id+'-library-'+B.version));
 get('#caseExport').onclick=()=>write(()=>download(library.backup(Number(a.value)),id+'-scenario-'+B.version));
 get('#casePrint').onclick=()=>{
  compare();
  if (get('#casePrint').disabled) return;
  const report=document.createElement('article');
  report.id='scenarioReport';
  report.className='strategy-report';
  const edition=`NeoCloud Economics · ${esc(B.version)} · 36 months · USD`;
  report.innerHTML=`<section>
   <div class="label">${edition}</div>
   <h1>${study.title} investment comparison</h1>
   <p>${study.question}</p>
   <div class="report-results"></div>
   <p>Differences use unrounded cash flows. Funding covers the order and month-end balances. A higher NPV can still require additional funding.</p>
   <p>Hypothetical inputs. Verify demand, performance and commercial terms before relying on these results.</p>
  </section><section>
   <div class="label">${edition}</div>
   <h1>${study.title} assumptions</h1>
   <p>An asterisk marks a changed input. The two columns use the selected options on page one.</p>
   <div class="report-inputs"></div>
   <h2>Operating assumptions</h2>
   <p>${study.note} ${study.terms}</p>
   <div class="report-method"></div>
   <p>Model SHA-256 · ${esc(ENGINE)}</p>
  </section>`;
  // Freeze the visible pair and its exact labels, without controls or other saves.
  const inputs=report.querySelector('.report-inputs');
  for (const child of output.children) {
   if (child.matches('h3,small')) continue;
   const target=child.matches('table[aria-label="Scenario assumptions"]')?inputs:report.querySelector('.report-results');
   target.append(child.cloneNode(true));
  }
  const headings=report.querySelectorAll('.report-results thead th');
  inputs.querySelectorAll('thead th').forEach((th,i)=>{
   if (i) th.textContent=headings[i].textContent;
  });
  const method=report.querySelector('.report-method');
  for (const paragraph of body.querySelectorAll('#strategyMethod p')) method.append(paragraph.cloneNode(true));
  printScenarioReport(report,status);
 };
 save.onsubmit=e=>{
  e.preventDefault();
  if (!current) return;
  write(()=>{
   const index=library.add(name.value,current);
   name.value='';
   list(Number(a.value),index===0?undefined:index);
   status.textContent='Saved '+library.items[index].name+' in this browser.';
  });
 };
 a.onchange=()=>chooseB();
 b.onchange=compare;
 get('#caseLoad').onclick=()=>{
  const item=library.items[Number(a.value)];
  load(item.values);
  chooseB();
  status.textContent='Loaded '+item.name+'. Editing the inputs leaves the saved copy unchanged.';
 };
 get('#caseDelete').onclick=()=>{
  const index=Number(a.value),item=library.items[index];
  if (!confirm('Delete “'+item.name+'” from this browser?')) return;
  write(()=>{
   library.remove(index);
   list();
   status.textContent='Deleted '+item.name+'.';
   name.focus();
  });
 };
 list();
 panel.ontoggle=compare;
 return values=>{
  current=values;
  get('#caseOption').textContent=current?'Selected for saving · '+current.planName+'. Choose a different option under Added NPV below.':'Fix the inputs above before saving.';
  save.querySelector('button').disabled=!current;
  compare();
 };
}
