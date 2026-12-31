// A fresh projection from order, independent of the active scenario's state.
const PortfolioSimulator=(()=>{
  const engine=typeof module==='undefined'?PortfolioEconomics:require('../economy/portfolio');
  const fields={
    reserved:['Monthly nodes',24,32],
    used:['Job hours per monthly node',548,730],
    rent:['Monthly $ / node',35040,200000],
    rate:['Hourly $ / GPU-hour',9,100,.01],
    load:['Above-idle load (%)',100,100],
    support:['Extra support $ / month',67000,5000000],
    first:['First 365 h · nodes',32,64],
    last:['Last 365 h · nodes',8,64]
  };
  const defaults=Object.fromEntries(Object.entries(fields).map(([key,f])=>[key,f[1]]));
  function project(p,fabric,options={}){
    const v={...defaults,outage:'none',...options};
    for(const [key,[name,,max,step=1]] of Object.entries(fields)){
      const x=v[key];
      if(!Number.isFinite(x)||x<0||x>max||Math.abs(x/step-Math.round(x/step))>1e-8)
        throw Error('Check '+name);
    }
    if(!['none','replace','miss'].includes(v.outage))throw Error('Check outage');
    const jobs=Array.from({length:v.reserved},(_,i)=>i);
    function plan(fail){
      // Only the first four hours of the first selling month can be disrupted.
      const cuts=[...new Set([0,365,730,v.used,...(fail?[4]:[])])].sort((a,b)=>a-b);
      const intervals=cuts.slice(0,-1).map((t,i)=>({
        hours:cuts[i+1]-t,jobs:t<v.used?jobs:[],demand:t<365?v.first:v.last,
        load:v.load/100,failed:fail&&t<4?[0]:[]
      }));
      return {reserved:v.reserved,rate:v.rate,rent:v.rent,support:v.support,usageCost:1,
        replace:v.outage==='replace',thresholdBps:50,creditPct:10,intervals};
    }
    const normal=engine.project(p,fabric,plan(false));
    const result=v.outage==='none'?normal:
      engine.project(p,fabric,normal.rows.slice(normal.q.delay).map((_,i)=>plan(i===0)));
    let pv=-result.q.capex;
    const discount=m=>(1+p.hurdle/100)**(-m/12);
    for(const r of result.rows){
      // Opening rent and prior credits settle one period before closing receipts.
      const flow=r.opening*discount(r.m-1)+(r.closing-r.op+r.sale)*discount(r.m);
      pv+=flow;
      r.discountedFlow=flow;
      r.cumulativePV=pv;
    }
    return {result,withoutFailure:normal.npv,capacity:p.nodes*p.perNode*730};
  }

  function show(p,fabric){
    const control=k=>{
      const [label,value,max,step=1]=fields[k];
      return `<label>${label}<input name="${k}" type="number" min="0" max="${max}" step="${step}" value="${value}" required></label>`;
    };
    const fieldset=keys=>`<div class="ps-fields">${keys.map(control).join('')}</div>`;
    root.innerHTML=`<div id="ps">
      <div class="head"><div class="line"><span class="label">Simulator · 36 months · synthetic USD</span><a href="#sim">Return to simulator →</a></div>
        <h1>Monthly and hourly rentals</h1>
        <p>Test a new order using your simulator’s fleet costs, financing and power assumptions. Rental terms here replace sell-through. Your saved scenario stays unchanged.</p></div>
      <div class="ps-layout">
        <form class="card" id="psTerms">
          <div class="line"><h2>Rental mix</h2><button class="link" type="button" id="psReset">Reset</button></div>
          <label>Network<select name="fabric">${Object.entries(E.fabrics).map(([k,f])=>`<option value="${k}" ${k===fabric?'selected':''}>${f.name}</option>`).join('')}</select></label>
          ${fieldset(['reserved','used','rent','rate'])}
          <small>Enter monthly rent per node after concessions. Monthly customers pay at the start of each month. Hourly customers pay at month-end.</small>
          <small>Unreserved nodes sell by the hour. Monthly customers run from hour one and keep idle time exclusive.</small>
          <small>Even with extra support set to $0, you pay $1 per allocated GPU-hour in addition to electricity.</small>
          <details><summary>Demand, load and support</summary>
            <small>Nodes requested each hour in the two halves of every selling month</small>
            ${fieldset(['first','last'])}${control('load')}
            <small>Modeled load is the share of the power range above idle while a GPU is assigned. Actual device activity is unknown.</small>
            ${control('support')}
            <small>When comparing project NPV, check job hours, modeled load and extra support.</small>
          </details>
          <label>Four-hour failure at launch<select name="outage">
            <option value="none">No failure</option><option value="replace">Replace from hourly pool</option>
            <option value="miss">No replacement</option></select></label>
          <small>Missing more than 3.65 requested hours credits 10% of the affected node’s monthly rent on the next invoice.</small>
          <div id="psError" role="alert"></div>
        </form>
        <section id="psResult">
          <div class="ps-summary" id="psSummary" role="status"></div>
          <div class="card">
            <div class="line"><label for="psMonth"><b id="psTitle"></b></label><button type="button" class="link" id="psFirst">First rental month</button></div>
            <input id="psMonth" type="range" min="1" max="36" step="1">
            <div id="psCapacity" aria-live="polite"></div>
          </div>
        </section>
      </div>
      <div id="psDetails">
        <div class="stack" id="psCash"></div>
        <section class="card">
          <h2>Project cost per GPU-hour</h2>
          <div id="psCosts" role="status" aria-atomic="true"></div>
          <p>Both figures divide the same pre-financing cost by different hour totals. That cost includes equipment, commissioning, electricity, extra support and $1 per allocated GPU-hour, less resale proceeds.</p>
          <small>Billed equivalents count the full monthly reservation, even when idle, plus metered hourly rentals. The export uses this count for <code>result.unitCost</code>.</small>
          <small>Allocated hours count only time assigned to jobs. Actual GPU activity is unmeasured.</small>
        </section>
        <details class="panel"><summary>36-month ledger · GPU-hours and USD</summary>
          <small id="psUnits"></small>
          <div class="scroll" role="region" tabindex="0" aria-label="Monthly ledger, scroll for all columns">
          <table><thead><tr>${['Month','Monthly entitlement','Billed','Allocated','Modeled load¹','Free','Offline','kWh','Opening receipts','Closing receipts','Credit earned','Credit settled','Revenue','Pre-tax profit','Ending cash','Discounted flow'].map(h=>`<th>${h}</th>`).join('')}</tr></thead>
          <tbody id="psRows"></tbody></table></div>
        </details>
        <button type="button" class="alt" id="psExport">Export projection and inputs</button>
      </div>
      ${fold('How to read the projection',`<p>Assume enough monthly buyers. Hourly orders last one hour and expire if refused. All contract prices decline ${fmt(p.decay,2)}% every twelve operating months. Pay $1 per allocated GPU-hour in addition to electricity. Extra support supplements the existing fleet costs once per operating month.</p>
      <p>If selected, the first monthly node fails once at launch. With no reservations an hourly node fails instead. An immediate replacement uses the hourly pool before new orders. Only missed requested time earns a credit. Accrue it against revenue at failure and deduct it from next month’s opening rent.</p>
      <p>Monthly customers pay upfront. Hourly buyers pay at close. Net present value discounts unlevered flows at ${fmt(p.hurdle,2)}% effective annual and includes capital at order and resale at close. The projection runs through funding shortfalls. It assumes rental services throughout. Leaving this view resets its controls.</p>`)}
    </div>`;

    const el=id=>document.getElementById(id);
    const form=el('psTerms'), slider=el('psMonth');
    let scenario,terms,network;
    const amount=x=>usd(x,2);
    function inspect(){
      const {result,capacity}=scenario;
      const a=result.rows[+slider.value-1],l=a.ledger;
      const bar=(name,value,color)=>`<div class="ps-measure"><div class="line"><span>${name}</span><b>${fmt(value,Number.isInteger(value)?0:2)} · ${fmt(100*value/capacity,1)}%</b></div>
        <div class="ps-track"><div style="width:${100*value/capacity}%;background:var(--${color})"></div></div></div>`;
      el('psTitle').textContent=`Month ${a.m} · ${l?'Rentals':'Commissioning'}`;
      slider.setAttribute('aria-valuetext',el('psTitle').textContent);
      el('psCapacity').innerHTML=l?`<small>GPU-hours out of ${fmt(capacity)} installed · measures overlap</small>
        ${bar('Monthly entitlement',l.entitlement,'navy')+bar('Billed equivalents',l.billed,'blue')+bar('Allocated to jobs',l.allocated,'up')+bar('Modeled load¹',l.loadHours,'light')+bar('Free after dispatch',l.free,'down')}
        <small>¹ Power above idle in full-load GPU-hour equivalents. Hardware activity is unmeasured.</small>
        <p>${fmt(l.idle)} exclusive idle GPU-hours · ${fmt(l.denied)} hourly GPU-hours denied · ${fmt(l.offline)} offline</p>`:
        '<p>No capacity is for sale during commissioning. Equipment still draws idle power.</p>';
      el('psCash').innerHTML=`<div class="card"><h3>Month ${a.m} · Invoices</h3>
        ${row('Monthly rent',amount(l?.upfront??0))+row('Hourly sales',amount(l?.hourly??0))+row('Credit earned',amount(l?.credit??0))+row('Revenue',amount(a.sales))+row('Credit settled',amount(a.creditPaid))}
        <small>${l?fmt(l.moved)+' GPU-hours replaced · '+fmt(l.missed)+' reserved GPU-hours missed':'Sales start in month '+(result.q.delay+1)}</small></div>
        <div class="card"><h3>Operating result</h3>
        ${l?row('Usage · $1 per allocated GPU-hour',amount(l.variable))+row('Extra support',amount(l.support)):''}
        ${row('Electricity',amount(a.energy))+row('All operating costs',amount(a.op))+row('Depreciation',amount(a.depreciation))+row('Interest',amount(a.int))+row('Pre-tax profit',amount(a.profit),tone(a.profit))}
        <small>${fmt(a.kw,1)} kW average site draw. Idle equipment still draws power. The total includes the costs shown above plus other fleet operating expenses.</small></div>
        <div class="card"><h3>Cash and value</h3>
        ${row('Opening receipts',amount(a.opening))+row('Closing receipts',amount(a.closing))+row('Cash change',amount(a.net))+row('Ending cash',amount(a.cash))+row('Discounted flow',amount(a.discountedFlow))}
        <small>Receipts reflect settled credits. Cash change includes expenses, debt payments and any resale.</small></div>`;
    }

    function update(resetMonth=false){
      const invalid=!form.checkValidity();
      el('psResult').hidden=el('psDetails').hidden=invalid;
      el('psError').textContent=invalid?'Check the highlighted value and its range.':'';
      if(invalid)return;
      const data=new FormData(form);
      network=data.get('fabric');
      terms=Object.fromEntries(Object.keys(fields).map(k=>[k,Number(data.get(k))]));
      terms.outage=data.get('outage');
      scenario=project(p,network,terms);
      const {result:r,capacity,withoutFailure}=scenario;
      if(resetMonth)slider.value=r.q.delay+1;
      el('psSummary').innerHTML=`<div class="label">${terms.reserved} monthly · ${p.nodes-terms.reserved} hourly · ${E.fabrics[network].name}</div>
        <div class="ps-values">${[['Project NPV',r.npv],['Pre-tax profit',r.profit],['Ending cash',r.cash]].map(([label,x])=>`<div>${label}<b>${usd(x)}</b></div>`).join('')}</div>
        <small>${r.feasible?'Funded':!r.q.enough?'Check capital and site capacity':'Cash shortfall'} · Minimum cash ${usd(r.lowest)} · Outage effect on NPV ${amount(r.npv-withoutFailure)}</small>`;
      const operating=r.rows.slice(r.q.delay);
      const allocated=operating.reduce((sum,a)=>sum+a.ledger.allocated,0);
      el('psCosts').innerHTML=`
        <div>Total cost over ${r.rows.length} months · <strong>${amount(r.tco)}</strong> · ${operating.length} operating months</div>
        <div>Cost per billed GPU-hour equivalent
          <b>${r.billed?amount(r.unitCost):'Unavailable'}</b>
          <small>${fmt(r.billed)} billed GPU-hour equivalents</small></div>
        <div>Cost per allocated GPU-hour
          <b>${allocated?amount(r.tco/allocated):'Unavailable'}</b>
          <small>${fmt(allocated)} allocated GPU-hours</small></div>`;
      el('psUnits').textContent=`Each month has ${fmt(capacity)} installed GPU-hours. ¹ Modeled load measures incremental power in full-load GPU-hour equivalents. Cash at order is ${amount(r.q.cash)}.`;
      el('psRows').innerHTML=r.rows.map(a=>{
        const l=a.ledger;
        const counts=l?[l.entitlement,l.billed,l.allocated,l.loadHours,l.free,l.offline].map(x=>fmt(x,Number.isInteger(x)?0:2)):Array(6).fill('—');
        return `<tr>${[a.m,...counts,fmt(a.kw*730),...[a.opening,a.closing,l?.credit??0,a.creditPaid,a.sales,a.profit,a.cash,a.discountedFlow].map(amount)].map(x=>`<td>${x}</td>`).join('')}</tr>`;
      }).join('');
      inspect();
    }
    form.oninput=e=>update(e.target.name==='fabric'||e.target.name==='outage');
    form.onsubmit=e=>e.preventDefault();
    slider.oninput=inspect;
    el('psFirst').onclick=()=>{slider.value=scenario.result.q.delay+1;inspect();};
    el('psReset').onclick=()=>{form.reset();update(true);};
    el('psExport').onclick=()=>download({snapshot:B.version,engine:ENGINE,portfolioEngine:PORTFOLIO_ENGINE,
      params:p,network,terms,...scenario},'rental-projection-'+B.version);
    update(true);
  }
  return {project,show};
})();
if(typeof module!=='undefined')module.exports=PortfolioSimulator;
