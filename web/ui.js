const E=Economics, B=CATALOG, inputs=B.inputs, source=B.sources;
const root=document.querySelector('#app'),modal=document.querySelector('#modal');
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fmt=(v,n=0)=>v.toLocaleString('en-US',{maximumFractionDigits:n,minimumFractionDigits:n});
const usd=(v,n=0)=>(v<0?'−':'')+'$'+fmt(Math.abs(v),n);
const short=v=>Math.abs(v)>=1e6?usd(v/1e6,2)+'M':usd(v);
const tone=v=>v<0?'down':'up';
const button=(c,label,cls='',off=false)=>`<button type="button" data-do="${c}" class="${cls}" ${off?'disabled':''}>${label}</button>`;
const stat=(label,value,hint,cls='')=>`<div class="stat"><span class="sub">${label}</span><b class="value ${cls}">${value}</b><small>${hint}</small></div>`;
const row=(label,v,cls='')=>`<div class="row"><span>${label}</span><b class="${cls}">${v}</b></div>`;
const fold=(title,content)=>`<details class="panel"><summary>${title}</summary>${content}</details>`;
const raw=x=>x.unit.startsWith('USD')?usd(x.value,x.value%1?(x.id==='energy'?4:2):0):Number(x.value.toFixed(3)).toLocaleString('en-US')+(x.unit.startsWith('%')?'%':'');
const edit=x=>x.max>x.min&&!x.contextOnly;
const groups=[...new Set(inputs.map(x=>x.group))];
const byId=k=>inputs.find(x=>x.id===k);
const key='economics-'+B.version+'-'+ENGINE;
const progress=simulatorSave(E,B,key,()=>localStorage,()=>navigator.locks);
let state=progress.state, group='All',query='',kind='All',notice='';
const p=()=>E.params(B,state.v);
const scenario=()=>E.project(p(),state.f,state.kind,state.d);
let saving=false;
function editionNotice(){
 const old=progress.earlier;
 if(!old)return '';
 const id=old.backup.source.split('-').pop().slice(0,8);
 const active=ENGINE.slice(0,8);
 const downloadButton=button('earlier','Download earlier record','alt');
 if(!old.current)return `<div class="warn">The earlier record (${id}) could not be compared. The simulator uses the current record (${active}). ${downloadButton}</div>`;
 const fallback=progress.backup.source===old.backup.source;
 const changed=old.oldFits!==old.current.fits;
 const result=fits=>fits?'Pass':'Fail';
 const heading=changed?'IT capacity result changed for the earlier inputs':'Earlier inputs · IT capacity result unchanged';
 const summary=fallback
   ?'This tab started from the earlier record. The current model recalculates the forecast. Any new save is separate.'
   :'This tab uses the current record. The comparison uses only the earlier inputs found at page load.';
 return `<details class="${changed?'warn':'panel'}" ${changed||fallback?'open':''}>
   <summary>${heading}</summary>
   <p>${summary}</p>
   <div>Earlier reservation: ${old.reserved} kW · Catalog ${B.version}</div>
   ${row('Earlier model '+id+' · '+old.oldDemand+' kW',result(old.oldFits))}
   ${row('Current model '+active+' · '+old.current.exact+' kW',result(old.current.fits))}
   <small>The current check uses exact decimal demand. This comparison covers IT capacity only. Cash requirements still apply. The original record stays unchanged.</small>
   <div class="actions">${downloadButton}</div>
 </details>`;
}
function saveWarning(){
 const messages={
   temporary:'This browser could not save changes safely. Changes stay in this tab and will be lost on reload.',
   unreadable:'The saved scenario could not be read. This tab started with reference values. Changes stay in this tab only. The original record is untouched.',
   conflict:'The saved scenario changed elsewhere. This tab cannot apply changes. Download your copy before reloading.'
 };
 const status=progress.status;
 if(status==='saved')return '';
 return `<div class="warn" role="alert">${messages[status]}<div class="actions">
   ${button('copy','Download this scenario','alt')}
   ${status==='unreadable'?button('backup','Download original record','alt'):''}
   ${status==='conflict'?button('reload','Reload saved scenario'):''}</div></div>`;
}
function refreshSaveWarning(){
 progress.check();
 const panel=document.querySelector('#save-warning');
 if(panel)panel.innerHTML=saveWarning();
}
window.addEventListener('storage',refreshSaveWarning);
window.addEventListener('pageshow',refreshSaveWarning);
async function applyScenario(next,editing=false){
 if(saving)return;
 saving=true;
 try{
   if(!await progress.save(next)){
     refreshSaveWarning();
     if(editing){
       document.querySelector('#error').innerHTML='The saved scenario changed elsewhere. Your edits were not applied. '+button('draft','Download edited inputs','alt');
     }else pop('Reload required',saveWarning());
     return;
   }
   state=next;
   modal.close();
   location.hash='sim';
   render();
 }finally{saving=false;}
}
function pop(title,content){
 modal.innerHTML=`<div class="line"><h2 id="modal-title">${title}</h2>${button('close','Close','alt')}</div>${content}`;
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function picture(){
 let racks='';
 for(let y=0;y<2;y++)for(let i=0;i<4;i++){
   const x=140+i*67-y*70, t=18+i*26+y*52;
   racks+=`<g transform="translate(${x},${t})"><path d="M0 20L42 0L94 21L52 42Z" fill="#356ffc" stroke="#79adff"/>
   <path d="M0 20L52 42V128L0 106Z" fill="#102e67" stroke="#558be8"/><path d="M52 42L94 21V107L52 128Z" fill="#1844ac" stroke="#558be8"/>
   ${[0,1,2,3].map(j=>`<g transform="translate(6,${32+j*19}) skewY(22)"><rect width="40" height="14" fill="#061b41" stroke="#3c70c1"/><path d="M4 5h24M4 9h24" stroke="#244f88"/><circle cx="35" cy="7" r="1.6" fill="#ceff83"/></g>`).join('')}
   <path d="M60 46L86 33M60 51L86 38M60 56L86 43" stroke="#578bff"/></g>`;
 }
 return `<svg class="art" viewBox="0 0 480 300" aria-hidden="true"><defs><pattern id="g" width="60" height="28" patternUnits="userSpaceOnUse"><path d="M30 0L60 14L30 28L0 14Z" fill="none" stroke="#214272"/></pattern></defs><rect width="480" height="300" fill="url(#g)" opacity=".55"/><path d="M5 132L268 255L473 159M90 225L376 90L479 138" fill="none" stroke="#8ab7ff" stroke-dasharray="4 5"/>${racks}</svg>`;
}
// Each column is a separate project sensitivity using one EIA publication.
function marketStudy(){
 const mount=document.querySelector('#study');
 const stamp=period=>new Date(period+'-01T00:00:00Z').toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
 const signed=n=>(n>0?'+':'')+usd(n);
 const regions={nv:'Nevada',tx:'Texas'};
 // Restore this history entry when the reader returns from a calculator link.
 const saved=history.state?.study;
 const found=OUTLOOK.findIndex(row=>row.period===saved?.period && row.issued===saved?.issued);
 let region=found>=0 && Object.hasOwn(regions,saved.region)?saved.region:'nv';
 let index=found>=0?found:OUTLOOK.length-1;
 function remember(){
  const {period,issued}=OUTLOOK[index];
  history.replaceState({...history.state,study:{region,period,issued}},'');
 }
 mount.innerHTML=`
  <div class="study-head">
   <div><div class="label">Operator research &nbsp; / &nbsp; B300 pre-sales</div>
    <h2 id="study-title">Can ${fmt(OUTLOOK[0].nv.cases[0].billed-OUTLOOK[0].nv.cases[1].billed)} fewer GPU-hours tip the decision?</h2></div>
   <div class="states" role="group" aria-label="Industrial power price">
    <button type="button" data-region="nv">Nevada</button><button type="button" data-region="tx">Texas</button>
   </div>
  </div>
  <p id="study-result"></p>
  <div class="study-body">
   <div class="plot-area">
    <div class="plot-key"><b>NPV advantage over licensing</b><span>80% sold</span><span>79% sold</span></div>
    <div class="plot-frame">
     <div id="levels" aria-hidden="true"></div>
     <div id="power-months" role="group" aria-label="Select a price month"></div>
    </div>
    <small id="month-hint">Select a month. Its power price stays fixed for 36 months. Above zero favors pre-selling.</small>
   </div>
   <div id="study-detail" aria-live="polite"></div>
  </div>
  <details class="study-method"><summary>What changes between cases?</summary>
   <p>Each column holds one monthly state industrial electricity price constant for both 36-month projects. We use the first published value for each month. These comparisons show sensitivity to price. They do not reconstruct actual project returns or a facility tariff.</p>
   <p>Both paths start with wholesale sales on 32 B300 servers. License launches in month 6. The pre-sold build launches in month 10 with a $100,000 campaign and a two-month sales head start. Ordinary sales grow from 75% to 95% over six months. Only the additional projected hours change from 80% to 79% sold. Buyer response is assumed.</p>
   <p>The managed rate starts at $9 per GPU-hour before fleet price declines. Only the pre-sold build discounts hours above 160,000 each month by 10¢ in months 10–15. Net present value (NPV) uses a 12% annual hurdle. A lead over licensing alone does not establish profitability. Open a case to check all four paths.</p>
   <p>U.S. Energy Information Administration, <a href="https://www.eia.gov/electricity/monthly/backissues.php">Electric Power Monthly</a>, Table 5.6.A. Each selection links to its dated issue. Calculations by NeoCloud Economics · snapshot ${esc(B.version)}. Historical archive only.</p>
  </details>`;
 const columns=mount.querySelector('#power-months');
 const choices=mount.querySelectorAll('[data-region]');
 function select(i){
  index=i;
  const row=OUTLOOK[i], {cents,cases}=row[region];
  Array.from(columns.children).forEach((el,k)=>el.setAttribute('aria-pressed',String(k===i)));
  mount.querySelector('#study-detail').innerHTML=`
   <div class="study-date"><b>${stamp(row.period)} · ${regions[region]}</b><b>${fmt(cents,2)}¢/kWh</b></div>
   ${cases.map(({id,conversion,lead})=>`
    <a class="study-case" href="services.html#${esc(id)}" aria-label="Open ${conversion}% case, ${regions[region]}, ${stamp(row.period)}, ${signed(lead)} versus licensing">
      <span>${conversion}% sold</span><strong class="${tone(lead)}">${signed(lead)}</strong><span aria-hidden="true">↗</span>
    </a>`).join('')}
   <small>Open either result in Service Economics.</small>
   <small><a href="${esc(row.source)}">EIA issue · ${esc(row.issued)}</a> · ${esc(row.quality)}<br>Archived ${esc(row.captured)}</small>`;
 }
 function draw(){
  choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.region===region)));
  const count=OUTLOOK.filter(r=>r[region].cases[0].lead>0 && r[region].cases[1].lead<0).length;
  mount.querySelector('#study-result').textContent='Selling 79% instead of 80% of projected extra GPU-hours shifts the lead from pre-selling to licensing at '+count+' of '+OUTLOOK.length+' archived '+regions[region]+' power prices.';
  const peak=Math.max(...OUTLOOK.flatMap(row=>Object.keys(regions).flatMap(k=>row[k].cases.map(c=>Math.abs(c.lead)))));
  const top=Math.max(1,Math.ceil(peak/2000))*2000;
  mount.querySelector('#levels').innerHTML=[top,top/2,0,-top/2,-top].map((v,i)=>
   `<span style="top:${25*i}%">${v?usd(v/1000)+'k':'$0'}</span>`).join('');
  columns.innerHTML=OUTLOOK.map((row,i)=>{
   const {cents,cases}=row[region], title=stamp(row.period)+' · '+fmt(cents,2)+'¢/kWh · '+cases.map(c=>c.conversion+'% sold '+signed(c.lead)).join(' · ');
   const [month,year]=stamp(row.period).split(' ');
   return `<button type="button" aria-label="${esc(title)}" title="${esc(title)}" aria-controls="study-detail">
    ${cases.map(c=>`<i style="height:${50*Math.abs(c.lead)/top}%;${c.lead>=0?'bottom':'top'}:50%"></i>`).join('')}
    <span>${month}${i===0||month==='Jan'?'<br>'+year:''}</span>
   </button>`;
  }).join('');
  Array.from(columns.children).forEach((b,i)=>b.onclick=()=>{select(i);remember();});
  select(index);
 }
 choices.forEach(b=>b.onclick=()=>{region=b.dataset.region;draw();remember();});
 draw();
}
function capacityGuide(){
 return fold('What does GPU utilization measure?',`
 <p>For a fleet percentage, divide GPU-hours by installed GPU-hours over the same period. Check which hours the numerator counts. One hour can appear in several measures.</p>
 <p><b>Contracted.</b> Read the reservation to see which GPUs the customer can claim and when. A minimum payment alone may give no exclusive rights.</p>
 <p><b>Billed.</b> Apply each customer’s minimum before adding invoices. Count the hours included in a dedicated rental. Keep charges without an hourly equivalent in dollars.</p>
 <p><b>Allocated and active.</b> A scheduler records time assigned to a job, including waits. To measure activity, check device counters over the hours monitored. The simulator assumes billed share also determines power above idle.</p>
 <p><b>Available to sell.</b> Check whether a new job fits the whole window. Exclude outages and replacement holds. Reuse an exclusive reservation only with permission and enough time to return it.</p>
 <h3>One illustrative month · GPU-hours</h3>
 <p>Of 32 eight-GPU nodes, 24 are reserved for all 730 hours but run jobs only for the first 548. Hourly buyers request 32 nodes for the first 365 hours and eight thereafter. All eight unreserved nodes sell every hour.</p>
 ${row('Monthly entitlement','140,160')+row('Hourly sales','46,720')+row('Total billed','186,880')+row('Allocated to jobs','151,936')+row('Exclusive idle time','34,944')+row('Measured activity','Unknown')+row('Left after dispatch','0')}
 <p>Hourly buyers requested 116,800 GPU-hours. Of those, 46,720 were served and 70,080 were denied at the peak. Those requests expired before the reserved nodes went idle.</p>`);
}
function market(){
 const v=E.params(B);
 root.innerHTML=`<section class="hero"><div class="intro"><div class="label">US market &nbsp; / &nbsp; ${B.asOf} &nbsp; / &nbsp; USD</div>
 <h1>What does a B300 cluster cost?</h1><p>Trace each number behind a 32-server cloud. Compare network designs, test a wholesale offer and see when managed services pay off.</p>
 <div class="actions"><a class="primary" href="#sim">Open cost simulator</a><a class="alt" href="#procurement">Compare server offers</a><a class="alt" href="#stress">Stress test</a>${button('export','Download data','alt')}</div></div>${picture()}</section>
 <div class="stats">
 ${stat('Compute purchase',short(v.server*32),'32 servers · before discounts')}
 ${stat('B300 server',short(v.server),'8 GPUs · supplier midpoint')}
 ${stat('Reserved reference',usd(v.reserved,2),'Per GPU-hour · vendor model')}
 ${stat('On-demand listing',usd(v.retail,2),'Per GPU-hour · Runpod')}
 </div>
 <section id="study" aria-labelledby="study-title"></section>
 <section class="services" aria-labelledby="service-title">
   <div><div class="label">Service economics</div>
   <h2 id="service-title"><a href="services.html">Wholesale, license or build? <span aria-hidden="true">→</span></a></h2>
   <p>Compare costs per billed GPU-hour and see what it takes to earn your target return.</p></div>
   <div class="actions"><a class="primary" href="#strategy">Service Strategy Explorer</a><a class="alt" href="#portfolio">Contract Portfolio Explorer</a><a class="alt" href="#fabric">Compare Ethernet quotes</a><a class="alt" href="#capacity">Compare IT reservations</a><a class="alt" href="services.html#threshold">Test a contract</a><a class="alt" href="services.html#ramp">Try a sales ramp</a><a class="alt" href="services.html#revision">Replay a price revision</a></div>
 </section>
 <section class="services" aria-labelledby="placement-title">
   <div><div class="label">Workload placement · DGX B200</div>
   <h2 id="placement-title">Can both jobs finish on time?</h2>
   <p>Two layouts have 1,008 GPUs each. Each job needs 60 servers on a single fabric. See how maintenance and deadlines affect which jobs fit.</p></div>
   <a class="primary" href="schedule.html">Explore workload placement</a>
 </section>
 <section class="services" aria-labelledby="mix-title">
   <div><div class="label">Workload mix · Hypothetical fleet</div>
   <h2 id="mix-title">How much demand can you serve?</h2>
   <p>Change order sizes and durations to see how two fabric layouts compare on orders and GPU-hours served.</p></div>
   <a class="primary" href="mix.html">Compare workload mixes</a>
 </section>
 <div class="line"><h2>Reference catalog</h2><span class="sub">${inputs.length} inputs · ${Object.keys(source).length} sources · ${inputs.filter(x=>x.kind==='Assumption').length} assumptions</span></div>
 <p class="sub">Select a row for its source, derivation and review date. This snapshot stays fixed when you change the simulator.</p>
 ${capacityGuide()}
 <div class="bar"><input id="q" aria-label="Search catalog" type="search" placeholder="Search costs, models or sources" value="${esc(query)}"><select id="kind" aria-label="Evidence type">
 ${['All',...new Set(inputs.map(x=>x.kind))].map(k=>`<option value="${k}" ${kind===k?'selected':''}>${k==='All'?'All evidence types':k}</option>`).join('')}</select></div>
 <div class="tabs">${['All',...groups].map(g=>button('filter:'+g,g,group===g?'sel':'')).join('')}</div>
 <div id="records"></div>`;
 marketStudy();
 list();
}
function inputLabel(x){return x.id==='budget'?'Starting equity':x.label;}
function list(){
 const subset=inputs.filter(x=>(group==='All'||group===x.group)&&(kind==='All'||kind===x.kind)&&
 [inputLabel(x),x.group,x.unit,x.method,...x.sources.map(k=>source[k].label)].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
 document.querySelector('#records').innerHTML=`<div class="block"><div class="thead"><span>Item · ${subset.length}</span><span>Reference</span><span>Evidence</span><span class="src">Primary basis</span><span></span></div>
 ${subset.map(x=>`<button type="button" data-do="item:${x.id}" class="record"><span>${esc(inputLabel(x))}<small>${esc(x.group)}</small></span>
 <span class="amount">${raw(x)}<small>${esc(x.unit)}</small></span><span class="type"><span class="pill ${x.kind}">${x.kind}</span></span>
 <span class="src sub">${x.kind==='Assumption'?'Scenario design':esc(source[x.sources[0]]?.label||'Model')}</span><span class="more">+</span></button>`).join('')||'<div class="card">No matching inputs. Try another category or clear your search.</div>'}</div>`;
}
function evidence(k){
 const s=source[k],date=new Date(Date.parse(s.checked)+86400000*s.reviewDays).toISOString().slice(0,10);
 return `<hr><a target="_blank" rel="noopener noreferrer" href="${esc(s.url)}">${esc(s.label)}</a><p>${esc(s.observation)}</p><small>Checked ${s.checked} · ${Date.now()>=Date.parse(date)?'Review overdue since':'Review by'} ${date}</small>`;
}
function item(id){
 const x=byId(id);
 pop(esc(inputLabel(x)),`<span class="pill ${x.kind}">${x.kind}</span><div class="value">${raw(x)}</div>${esc(x.unit)}<p>${esc(x.method)}</p>
 ${x.kind==='Assumption'?'<div class="warn">Planning assumption. Confirm with an operator or a quote before using commercially.</div>':''}
 ${edit(x)?button('edit:'+id,state.f?'Review frozen inputs':'Test a different value','alt wide'):''}
 ${x.sources.map(evidence).join('')||'<small>Owner review required with every new release. No external price evidence.</small>'}`);
}
function catalogCapacity(){
 const ref=E.params(B);
 return `Catalog IT capacity is ${fmt(ref.capacity)} kW reserved against ${E.itCapacity(ref).exact} kW of design demand. Simulator edits do not carry into this comparison. Check actual rack and site limits separately.`;
}
function averagePower(month,v){
 return `Average IT load was ${fmt(month.kw/v.pue,1)} kW. Including cooling and other overhead, the facility averaged ${fmt(month.kw,1)} kW.`;
}
function fields(first){
 const item=byId(first);
 const ordered=inputs.filter(edit).sort((a,b)=>Number(b.id===first)-Number(a.id===first));
 const order=[...new Set(ordered.map(x=>x.group))];
 const usageHint=g=>g===byId('capacity').group
   ? '<p class="sub">Rent covers reserved IT capacity. The model checks all servers at design draw plus Other IT draw. It also bills that same Other IT draw every hour. Power usage effectiveness (PUE) converts IT energy to facility energy. It does not change reserved IT capacity.</p>'
   : g===byId('discount').group
   ? '<p class="sub">If your server quote already includes a discount, set the fleet purchase discount to 0%.</p>'
   : g===byId('fill').group
   ? `<p class="sub" id="wholesale-help">Enter the gross rate before the wholesale concession. For a net quote, enter that rate and set the wholesale concession to 0%. The rental report requires a gross rate and cannot override its catalog concession.</p>
      <p class="sub">Use sell-through when billed hours track GPU activity. Each percentage drives both rental revenue and power above idle. A monthly minimum can raise the bill without increasing activity.</p>`
   : '';
 const field=x=>{
   const gross=x.id==='reserved',concession=x.id==='haircut';
   const label=gross?'Gross wholesale rate':concession?'Wholesale concession':inputLabel(x);
   const unit=gross?'USD per billed GPU-hour':concession?'% of gross wholesale rate':x.unit;
   const help=gross||concession?'aria-describedby="wholesale-help"':'';
   return `<label>${esc(label)}<input type="number" step="${['people','months'].includes(x.unit)?1:'any'}" min="${x.min}" max="${x.max}" name="${x.id}" required value="${p()[x.id]}" ${help} ${state.f?'disabled':''}><small>${esc(unit)} · ${x.kind}${gross?'<br>Catalog source · '+esc(x.label):''}</small></label>`;
 };
 pop(state.f?'Locked investment assumptions':'Test your assumptions',`<p>${state.f?'Inputs are fixed for this forecast. Start a new scenario to change them.':'Change the simulation without changing source data.'}</p>
 <form id="settings">${order.map((g,i)=>`<details ${(i===0||g===item?.group)?'open':''}><summary>${g}</summary>${usageHint(g)}<div class="formgrid">${ordered.filter(x=>x.group===g).map(field).join('')}</div></details>`).join('')}
 <p role="alert" id="error"></p>${state.f?'':'<button class="wide">Apply to simulation</button>'+button('defaults','Restore reference values','link wide')}</form>`);
}
function wholesaleRateNote(v){
 const billing=v.fill===0?'Price term only. No GPU-hours are billed.':v.fill+'% of online GPU-hours billed';
 return 'Rounded to cents per billed GPU-hour after a '+v.haircut+'% concession. Applies while selling wholesale in the first 12 operating months. '+billing;
}
// Preserve the number spelling used by the JSON export, including fractional hours.
function calculationValues(entries){
 return `<dl class="rent-calculation">${entries.map(([label,value])=>
   `<dt>${label}</dt><dd>${JSON.stringify(value)}</dd>`).join('')}</dl>
 <small>Computers store numbers in binary, so some values have extra trailing digits.</small>`;
}
function launchCalculation(v,rate){
 return fold('Check launch rate',`<p>The wholesale concession reduces the gross rate by the percentage shown. The net rate applies to wholesale rentals during the first 12 operating months.</p>
 ${calculationValues([
   ['Gross rate (USD per billed GPU-hour)',v.reserved],
   ['Wholesale concession (%)',v.haircut],
   ['Net launch rate (USD per billed GPU-hour)',rate]
 ])}`);
}
function rentCalculation(a){
 const note=a.volume===0?'No GPU-hours are billed.':a.rate===0?'Hours are billed at a zero rate.':'';
 return `<small>Hours, rate and rent above are rounded for display.</small>
 ${fold('Check month '+a.m+' rent',`<p>${a.stage} rent equals billed GPU-hours multiplied by this month’s rate before rounding. Rates reset every 12 operating months. ${note}</p>
 <p>Match these values to <code>forecast.rows[${a.m-1}]</code> in the exported ledger.</p>
 ${calculationValues([
   ['Billed GPU-hours (volume)',a.volume],
   ['USD per billed GPU-hour (rate)',a.rate],
   ['Rent in USD (sales)',a.sales]
 ])}`)}`;
}
function numbers(r){
 const a=r.q,v=p(),all=a.capex,rate=r.rows[a.delay].rate;
 return `<h3>Capital allocation</h3>
 <div class="plot">${[[a.servers,'#1747ff'],[a.fabric,'#04a790'],[a.front,'#714fce'],[all-a.servers-a.fabric-a.front,'#93afdd']].map(([amt,color])=>`<div style="width:${100*amt/all}%;background:${color}"></div>`).join('')}</div>
 ${row('32 nodes, net of discount',usd(a.servers))}${row(E.fabrics[a.key].count+' compute switches',usd(a.switches))}${row('Compute network media',usd(a.media))}
 ${row('Other networks',usd(v.front))}${row('Storage and control',usd(v.storage))}${row('Freight and setup',usd(v.fit+32*v.freight))}${row('Initial capital cost',usd(all))}
 ${row('Funded with debt',usd(a.debt))}${row('Equity remaining',usd(a.cash),tone(a.cash))}
 <h3 style="margin-top:18px">36-month economics</h3>
 ${row('Net wholesale rate at launch',usd(rate,2))}
 <small>${wholesaleRateNote(v)}</small>
 ${launchCalculation(v,rate)}
 ${row('IT reservation rent per month',usd(a.rent))+row('First live month electricity',usd(r.rows[a.delay].energy))+
 row('All operating expenses',usd(r.ops))+row('Platform setup',usd(r.sw.fee))+row('Server resale',usd(r.residual))+row('Total cost before financing',usd(r.tco))+
 row('Interest',usd(r.interest))+row('Revenue',usd(r.received))+row('Pre-tax result',usd(r.profit),tone(r.profit))+row('Project NPV',usd(r.npv),tone(r.npv))+
 row('Cost per billed GPU-hour',r.unitCost===null?'No sales':usd(r.unitCost,2))+
 row('Lowest cash balance',usd(r.lowest),tone(r.lowest))}
 <p class="sub">Total cost includes the build, operations and platform setup less resale. Net present value discounts project cash flows at ${v.hurdle}% annually before borrowing. The ledger includes debt repayments. All amounts are pre-tax.</p>`;
}
const portfolioLink='<a class="alt" href="#sim-portfolio">Simulate mixed rentals</a>';
function sensitivity(key){
 const v=p(),base=E.project(v,key);
 const cases=[['server',550000],['server',760000],['resale',20],['fill',95],['fill',70],['haircut',0],['capacity',600],['capacity',1000],['decay',0],[key+'Delay',Math.min(12,v[key+'Delay']+1)]];
 const rows=cases.filter(([k,n])=>v[k]!==n).map(([k,n])=>{
    const r=E.project({...v,[k]:n},key);
    return {k,n,delta:r.profit-base.profit,valid:k!=='capacity'||E.itCapacity({...v,capacity:n}).fits};
 }).filter(x=>x.valid).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
 return `<p>Change in the 36-month pre-tax wholesale result with one input varied. Sorted by absolute effect. These scenarios have no assigned probabilities. Reservation choices below design demand are omitted.</p>
 ${rows.map(x=>row(esc(byId(x.k).label)+' · '+raw({...byId(x.k),value:x.n})+(x.k==='capacity'?' kW':x.k.endsWith('Delay')?' mo':''),(x.delta>0?'+':'')+usd(x.delta),tone(x.delta))).join('')}`;
}
function ledger(r){
 return `<div class="scroll"><table><thead><tr>${['Month','Mode','Rent earned','Operating costs','Software setup','Depreciation','Interest','Principal','Sale','Pre-tax profit','Cash balance'].map(s=>'<th>'+s+'</th>').join('')}</tr></thead>
 <tbody>${r.rows.map(a=>`<tr><td>${a.m}</td><td>${a.stage}</td>${[a.sales,a.op,a.fee,a.depreciation,a.int,a.principal,a.sale,a.profit,a.cash].map(n=>'<td>'+usd(n)+'</td>').join('')}</tr>`).join('')}</tbody></table></div>
 <p class="sub">Full forecast in USD. Depreciation begins at launch. Setup is expensed when committed. Wholesale rent is collected at the end of the month it is billed. Managed service sales follow the same schedule.</p>`;
}
function supplierButton(){return button('supplier','Run saved scenario','alt')+'<a class="alt" href="#stress">Stress test</a><a class="alt" href="#portfolio">Contract portfolio</a><a class="alt" href="#strategy">Service Strategy Explorer</a><a class="alt" href="#fabric">Compare Ethernet quotes</a><a class="alt" href="#capacity">Compare IT reservations</a>';}
function compare(){
 const v=p(), sx=E.project(v,'sx'),q=sx.q,rate=sx.rows[q.delay].rate,capacity=E.itCapacity(v);
 return `<div class="head"><div class="label">Infrastructure planning · 36 months · USD</div><h1>GPU cluster cost and cash flow simulator</h1>
 <p>Model ${v.nodes} HGX B300 servers (${q.gpus} GPUs) with <b>${short(v.budget)}</b> in starting equity. Compare network costs and financing, then see how switching from wholesale rentals to managed services affects cash flow and profit.</p></div>
 <div class="actions">${button('edit:server','Edit prices and financing') + button('edit:capacity','Size the facility','alt') +button('edit:reserved','Set rental terms','alt')}<a class="alt" href="#procurement">Compare server offers</a>${supplierButton()+portfolioLink}</div>
 <div class="stats">${stat('Net server cost',short(q.servers),v.discount+'% purchase discount')+stat('Reserved IT capacity',v.capacity.toLocaleString('en-US',{maximumSignificantDigits:17})+' kW',capacity.exact+' kW design demand')+stat('Net wholesale rate at launch',usd(rate,2),wholesaleRateNote(v))+stat('Financing',v.debt+'% debt',v.apr+'% annual interest')}</div>
 ${launchCalculation(v,rate)}
 ${!capacity.fits?'<div class="warn">Reserve at least '+capacity.exact+' kW of IT capacity to continue.</div>':''}
 ${fold('How does the IT reservation compare with the electricity bill?',`
 <p>At ${usd(v.colo,2)} per reserved IT kW each month, rent is ${usd(q.rent,2)} even during commissioning. The design check uses ${v.nodes} servers × ${v.power} kW plus ${v.extra} kW for storage, networking and management.</p>
 <p>In the first selling month at ${v.fill}% utilization, the model projects ${fmt(sx.rows[q.delay].kw/v.pue,1)} kW of average IT load. Applying a power usage effectiveness (PUE) of ${v.pue} gives ${fmt(sx.rows[q.delay].kw,1)} kW at the facility meter for the electricity bill.</p>
 <p>The model uses the same Other IT draw for every hour and for the design check. Verify simultaneous peak demand, rack power and cooling separately.</p>`)}
 ${fold('How can a fully booked fleet have idle GPUs?',`<p>The simulator uses one billed share at a time to estimate both rent and power above idle. For mixed contracts, check when customers need the nodes and whether you can reassign them.</p>
 <p>Imagine 32 nodes with eight GPUs each for 730 hours. Monthly customers reserve 24 nodes exclusively and use each for the first 548 hours. Hourly customers request 32 nodes for the first 365 hours and eight for the next 365. All eight available nodes sell every hour.</p>
 ${row('Billed GPU-hours (100%)','186,880')+row('GPU-hours delivered','151,936')+row('Reserved but idle','34,944')+row('GPU-hours turned away','70,080')}
 <p>At peak demand, hourly customers need 24 more nodes than are available. The reserved nodes sit idle later, when those requests have expired. Count rejected requests as potential demand. A sale still depends on price and timing.</p>
 <p><b>Simulate mixed rentals</b> starts a fresh forecast where you can vary modeled load separately from billing. Enter monthly rent per node after concessions and check the annual price changes. In that forecast, monthly customers pay at the start of each month. At a positive discount rate, earlier payment increases the present value of the same rent. This forecast also adds $1 per allocated GPU-hour and any extra support.</p>
 ${portfolioLink}`)}
 <h2>Compare compute networks</h2><p>Review capital costs and projected profit for each network under the same wholesale terms.</p>
 <p class="sub">Both reference Ethernet switch prices come from estimates by Hedgehog, the site sponsor. The simulator shares one media allowance across Ethernet options. <a href="#fabric">Test separate quotes and cabling costs →</a></p>
 <div class="stack">${Object.entries(E.fabrics).map(([k,f])=>{
   const r=E.project(v,k),a=r.q;
   return `<div class="card"><div class="label">${a.delay} months to launch</div><h2>${f.name}</h2><div class="sub">${f.design}</div><p class="maxnote">${f.note}</p>
   ${row('Compute fabric',short(a.fabric))+row('Total capital',short(a.capex))+row('36-month cost¹',short(r.tco))+row('Pre-tax result',short(r.profit),tone(r.profit))}
   <div class="actions">${button('quote:'+k,'Review '+f.name,'alt')}</div></div>`;}).join('')}</div>
 <small>¹ Total cost of ownership before financing. Hardware prices and network media need comparable quotes. No automatic performance, reliability or sales premium for any vendor.</small>
 ${fold('Which assumptions matter most? · Spectrum-X example',sensitivity('sx'))}`;
}
function offer(k){
 const r=E.project(p(),k);
 pop(E.fabrics[k].name,`<p>${E.fabrics[k].note}</p>${numbers(r)}
 ${!r.feasible?'<p class="warn">Insufficient IT capacity or cash over the wholesale forecast. Revisit the facility, budget or funding mix.</p>':''}
 ${button('commit:'+k,'Start forecast · '+short(r.q.capex),'wide',!r.feasible)}
 ${button('edit:server','Change assumptions','link wide')}`);
}
function operate(){
 const v=p(),r=scenario(),m=state.m,a=r.rows[m-1],end=m===36,f=E.fabrics[state.f],next=r.rows[m];
 const cash=a?.cash??r.q.cash;
 const time=state.kind==='wholesale'?'':m<=state.d+r.sw.lead?' · Platform in development':' · Managed service active';
 const mode=end?'36-month financial results':!m?'Initial investment':a.stage==='Commissioning'?'Commissioning costs':m===r.q.delay+1?'First rental month':'Monthly operating forecast';
 let prompt;
 if(end)prompt='Projected pre-tax result: '+usd(r.profit)+'. Ending cash: '+usd(r.cash)+'. The final month includes any modeled resale.';
 else if(m<=r.q.delay)prompt=(r.q.delay?'Facility and staffing costs accrue during commissioning. ':'')+'Wholesale rentals can begin in month '+(r.q.delay+1)+'.';
 else if(state.kind==='wholesale')prompt='Compare projected profit under wholesale and managed service pricing. Rental rates reset every twelve operating months.';
 else prompt=m<=state.d+r.sw.lead?'Wholesale rentals continue until managed services start in month '+(state.d+r.sw.lead+1)+'.':'The forecast applies managed service pricing and operating costs to the full fleet.';
 let plans='';
 if(state.kind==='wholesale'&&m>r.q.delay&&!end){
   plans=`<h2>Compare wholesale and managed services</h2><p>This example assumes every node can switch when the platform launches. Check rental end dates first. A full switch ends all wholesale rent, even on nodes without managed customers.</p>
   <div class="stack">${['wholesale','buy','build'].map((k,i)=>{
     const opt=E.platform(v,k);
     if(m+opt.lead>=36&&i)return '<div class="card"><h3>'+(i===1?'License':'Build')+'</h3><p>Too late to launch in this term.</p></div>';
     const x=E.project(v,state.f,k,m),diff=x.profit-r.profit;
     return `<div class="card"><h3>${['Stay wholesale','License software','Build in-house'][i]}</h3>
       <p>${i?'Wholesale continues for '+opt.lead+' months. Then sell '+v.managedFill+'% at '+usd(x.rows[m+opt.lead].rate,2)+'/GPU-hour.':'Keep renting bare servers at '+v.fill+'% sell-through. No extra platform expense.'}</p>
       ${row('Upfront cost',usd(opt.fee))+row('Extra monthly cost',usd(opt.monthly))+row('36-month profit',short(x.profit),tone(x.profit))+row('Profit change vs wholesale',short(diff),tone(diff))}
       <div class="actions">${button(i?'fund:'+k:'advance:1',i?(x.feasible?(i===1?'Model licensing':'Model development'):'Funding shortfall'):'Continue wholesale for one month',i?'alt':'',!x.feasible)}</div></div>`;
   }).join('')}</div>`;
 }
 return `<div class="head"><div class="label">Cash flow forecast / Month ${m} of 36 / ${f.name}${time}</div><h1>${mode}</h1><p>${prompt}</p></div>
 <div class="stats">${stat('Projected cash balance',short(cash),'Starting equity '+short(v.budget))+stat('Month '+(m||1)+' rent',short((a||next).sales),'Rounded forecast')+stat('Monthly pre-tax profit',short((a||next).profit),'Includes depreciation',tone((a||next).profit))+stat('36-month forecast',short(r.profit),'Pre-tax profit',tone(r.profit))}</div>
 <div class="actions">${end?'':button('advance:1','Next month')+button('advance:'+(m<=r.q.delay?r.q.delay+1-m:Math.min(6,36-m)),m<=r.q.delay?'View first rental month':'Advance up to six months','alt')}
 ${button('edit:server','Inputs','alt')+supplierButton()+portfolioLink+button('reset','New scenario','link')}</div>
 ${a?`<div class="card"><h3>Month ${m} · ${a.stage}</h3>
 ${row(a.stage==='Wholesale'?'Billed GPU-hours × net rate this month':'Billed hours × rate',fmt(a.volume)+' × '+usd(a.rate,2))+row('Rent collected',usd(a.sales))+row('Operating expenses',usd(a.op))+row('Debt service',usd(a.int+a.principal))+(a.fee?row('Software setup',usd(a.fee)):'')+(end?row('Resale',usd(a.sale)):'')+row('Cash change',usd(a.net),tone(a.net))}
 ${a.stage==='Commissioning'?'':rentCalculation(a)}
 <small>${averagePower(a,v)} ${usd(a.energy)} of electricity is in operating expenses. Depreciation of ${usd(a.depreciation)} affects profit only.</small></div>`:''}
 ${plans}
 ${fold('Trace every dollar',numbers(r))+fold('36-month ledger',ledger(r))+fold('What would change the wholesale result?',sensitivity(state.f))}
 <div class="actions">${button('savecase','Export scenario and ledger','alt')}${button('reset','Restart with different inputs','link')}</div>`;
}
function method(){
 const order=Object.entries(source).sort((a,b)=>a[1].reviewDays-b[1].reviewDays);
 return `<div class="head"><div class="label">Reference standard · Edition ${B.version}</div><h1>How the numbers are built</h1>
 <p>Each simulation starts from a fixed release. A price lists what a supplier asks. A modeled value records a calculation. An assumption is an open research question.</p></div>
 <div class="stack"><div class="card"><h3>Observe</h3><p>Record country, date, unit, product configuration, term, availability and the original evidence. Keep retail, reserved, spot and wholesale offers separate.</p></div>
 <div class="card"><h3>Normalize</h3><p>Convert only equivalent offers. Divide a full node by eight GPUs only if the entire bundle belongs to those GPUs. Keep input and output tokens separate.</p></div>
 <div class="card"><h3>Release</h3><p>Feeds propose changes. A reviewer checks units, terms and financial impact. New releases apply to new scenarios. Old results keep their original terms.</p></div></div>
 <div class="card"><h2>Where evidence is thin</h2><p>There are no verified 32-node transactions in this release. The $600,000 reference is the middle of one supplier range. Higher reseller listings remain visible. A fleet discount of zero prevents an unearned discount. The wholesale haircut is hypothetical.</p>
 <p>Use comparable, independent offers in the same market and time window. Below three, show named observations and an explicit scenario. At three or more, report the median, range and number of independent sellers. Only paired list and net quotes for the same configuration support a measured discount.</p></div>
 ${fold('How profit, power and cash differ',`<p>Time starts at purchase. Each of 36 months has 730 hours. During commissioning the facility is reserved and equipment idles. Utility draw equals IT load multiplied by power usage effectiveness. The reservation is billed on contracted IT kW. The energy rate is billed only on metered kWh.</p>
 <p>At launch, revenue equals 256 GPUs × 730 hours × sold fraction × realized hourly rate. Wholesale realizes the reserved reference less a channel discount. Repricing occurs every twelve operating months. Managed services replace wholesale after the implementation delay.</p>
 <p>Operating expenses include rent, metered energy, support, payroll, spares, overhead and active software. Pre-tax profit deducts operating costs, interest, straight-line depreciation and setup expenses. Capital depreciates from launch to expected month-36 sale value. Cash pays principal instead of depreciation. Project NPV discounts pre-financing cash flows including resale.</p>
 <p>Development is prepaid and expensed at commitment. No taxes, collection delays, outages, working capital, energy demand charges or refinancing are modeled separately. Full fleet conversion assumes customers can switch products. Validate contract terms independently.</p>`)}
 <h2>Source register</h2><p>Review dates are deadlines to recheck a source. They do not extend a vendor’s quote.</p>
 <div class="card">${order.map(([k])=>evidence(k)).join('')}</div>${button('export','Download catalog JSON')}`;
}
function render(){
 const page=location.hash.slice(1)||'market';
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+(page==='study'?'market':['sim-portfolio','fabric','capacity'].includes(page)?'sim':page)));
 if(page==='sim')root.innerHTML=state.f?operate():compare();
 else if(page==='capacity')CapacityPlanner.show();
 else if(page==='fabric')FabricQuotes.show();
 else if(page==='portfolio')showPortfolio();
 else if(page==='strategy')showStrategy();
 else if(page==='stress')showStress();
 else if(page==='procurement')showProcurement();
 else if(page==='sim-portfolio')PortfolioSimulator.show(p(),state.f||'sx');
 else if(page==='method')root.innerHTML=method();
 else market();
 if(page==='sim'||page==='sim-portfolio')root.insertAdjacentHTML('afterbegin',editionNotice());
 if(['sim','sim-portfolio','market'].includes(page)){
   root.insertAdjacentHTML('afterbegin','<div id="save-warning"></div>');
   refreshSaveWarning();
 }
 if(page==='study')document.querySelector('#study').scrollIntoView();
 else window.scrollTo(0,0);
}
function download(data,name){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 a.href=url;a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('button[data-do]');if(!btn||btn.disabled)return;
 const [a,id]=btn.dataset.do.split(':');
 if(a==='filter'){group=id;document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('sel',x===btn));return list();}
 if(a==='close')return modal.close();
 if(a==='supplier')return openSupplierReplay();
 if(a==='export')return download(B,'neocloud-'+B.version);
 if(a==='reload')return location.reload();
 if(a==='earlier')return download(progress.earlier.backup,'neocloud-earlier-'+B.version);
 if(a==='backup')return download(progress.backup,'neocloud-original-'+B.version);
 if(a==='draft')return download({engine:ENGINE,snapshot:B,inputs:settingsValues()},'neocloud-inputs-'+B.version);
 if(a==='copy'&&!state.f)return download({engine:ENGINE,snapshot:B,state},'neocloud-plan-'+B.version);
 if(a==='copy'||a==='savecase')return download({engine:ENGINE,snapshot:B,state,forecast:scenario()},'neocloud-forecast-'+B.version);
 if(a==='item')return item(id);
 if(a==='edit')return fields(id);
 if(a==='quote')return offer(id);
 if(a==='reset')return pop('Start a new scenario?','<p>Export the current ledger first to keep a copy. The new scenario retains your inputs and resets the forecast to month zero.</p>'+button('confirm','Return to planning'));
 if(a==='confirm')return applyScenario({v:state.v,f:null,m:0,kind:'wholesale',d:0});
 if(a==='defaults'&&!state.f)return applyScenario({...state,v:{}});
 if(a==='commit'&&!state.f&&E.project(p(),id).feasible)return applyScenario({...state,f:id});
 if(a==='advance')return applyScenario({...state,m:Math.min(36,state.m+Number(id))});
 if(a==='fund'&&state.kind==='wholesale'&&E.project(p(),state.f,id,state.m).feasible){
   return applyScenario({...state,kind:id,d:state.m});
 }
});
function settingsValues(){
 return Object.fromEntries([...new FormData(document.querySelector('#settings'))].map(([k,n])=>[k,Number(n)]));
}
document.addEventListener('submit',e=>{
 if(e.target.id!=='settings')return;e.preventDefault();
 if(state.f)return;
 const v=settingsValues();
 try{E.params(B,v);}catch(err){document.querySelector('#error').textContent=err.message;return;}
 applyScenario({...state,v},true);
});
document.addEventListener('input',e=>{if(e.target.id==='q'){query=e.target.value;list();}});
document.addEventListener('change',e=>{if(e.target.id==='kind'){kind=e.target.value;list();}});
window.addEventListener('hashchange',render);
render();
