// Standalone synthetic month. Rates enter in USD. Money leaves in integer cents.
const portfolioFields={
  rent:['$/node per month',35040,200000],
  rate:['$/GPU-hour',9,100,.01],
  first:['First 365 h · nodes requested',32,64],
  second:['Last 365 h · nodes requested',8,64],
  used:['Job hours per monthly node',548,730],
  support:['Shared support $ / month',67000,5000000],
  duration:['Outage length (hours)',4,365],
  threshold:['Missed hours limit (% of month)',.5,100,.01],
  credit:['Credit (% of affected rent)',10,100]
};
const portfolioDefaults=Object.fromEntries(Object.entries(portfolioFields).map(([key,f])=>[key,f[1]]));

function portfolioMonth(options={}){
  const v={...portfolioDefaults,start:-1,replace:true,...options};
  for(const [key,[label,,max,step=1]] of Object.entries(portfolioFields)){
    const x=v[key];
    if(!Number.isFinite(x)||x<0||x>max||Math.abs(x/step-Math.round(x/step))>1e-8)
      throw Error('Check '+label);
  }
  if(![-1,0,365].includes(v.start)||typeof v.replace!=='boolean')throw Error('Check outage settings');
  const hourlyCents=Math.round(v.rate*100);
  const rows=Array.from({length:33},(_,n)=>{
    // Capacity counters are node-hours until conversion below.
    let served=0,missed=0,moved=0,idle=0,free=0,down=0;
    for(let t=0;t<730;t++){
      const failed=Number(v.start>=0 && t>=v.start && t<v.start+v.duration);
      const lost=n && t<v.used ? failed : 0;
      const pool=32-n-(n?0:failed);
      const swap=v.replace ? Math.min(pool,lost) : 0;
      const sold=Math.min(t<365?v.first:v.second,pool-swap);
      served+=sold;
      moved+=swap;
      missed+=lost-swap;
      down+=failed;
      free+=pool-swap-sold;
      if(t>=v.used && n)idle+=n-failed;
    }
    const requested=365*(v.first+v.second)*8;
    const metered=served*8,allocated=(n*v.used-missed)*8+metered;
    const opening=n*v.rent*100, receipts=metered*hourlyCents;
    const closing=receipts-100*(allocated+v.support);
    const credit=missed*10000>730*Math.round(v.threshold*100)?v.rent*v.credit:0;
    return {n,requested,metered,denied:requested-metered,billed:n*730*8+metered,
      allocated,missed:missed*8,moved:moved*8,idle:idle*8,free:free*8,down:down*8,
      opening,receipts,closing,credit,net:opening+closing-credit};
  });
  const best=Math.max(...rows.map(r=>r.net));
  const winners=rows.filter(r=>r.net===best).map(r=>r.n);
  return {rows,best,winners};
}
if(typeof module!=='undefined')module.exports={portfolioMonth};

function showPortfolio(){
  const field=key=>{
    const [label,value,max,step=1]=portfolioFields[key];
    return `<label>${label}<input required type="number" name="${key}" min="0" max="${max}" step="${step}" value="${value}"></label>`;
  };
  root.innerHTML=`<div id="portfolio">
    <div class="head"><div class="line"><span class="label">Illustrative month · 32 nodes × 8 GPUs</span><a href="#sim">Back to simulator →</a></div>
    <h1>Contract Portfolio Explorer</h1>
    <p>How many nodes should you commit for the month? Compare all 33 splits after usage costs and support. Monthly contribution excludes common fleet costs, so it cannot establish project profit. Try both calendars with the same 14,600 node-hours of requests.</p></div>
    <div class="mix-grid">
    <form class="card" id="mixForm">
      <div class="line"><h2>Rental terms</h2><button type="button" class="link" id="mixReset">Reset</button></div>
      <div class="mix-fields">${field('rent')}${field('rate')}</div>
      <h3>Hourly demand</h3>
      <div class="mix-presets"><button type="button" class="alt" id="mixPeak">Peak · 32 → 8</button><button type="button" class="alt" id="mixFlat">Steady · 20</button></div>
      <div class="mix-fields">${field('first')}${field('second')}</div>
      <small id="mixOrders"></small>
      <details><summary>Reserved usage &amp; support</summary>${field('used')}${field('support')}
        <small>Monthly jobs are scheduled from hour one. Idle time remains exclusive. Support covers the fleet once.</small></details>
      <details><summary>Outage &amp; service credits</summary>
        <label>One node fails<select name="start"><option value="-1">No outage</option><option value="0">Start of first half</option><option value="365">Start of second half</option></select></label>
        ${field('duration')}
        <label>Replacement policy<select name="replace"><option value="yes">Use hourly pool first</option><option value="no">No replacement</option></select></label>
        ${field('threshold')}${field('credit')}
        <small>A credit applies only above the limit. The same physical node fails in every split.</small></details>
      <p id="mixError" role="alert"></p>
    </form>
    <section id="mixResults">
      <div class="mix-hero">
        <div class="label">Highest monthly contribution</div>
        <div id="mixWinner" role="status"></div>
        <div id="mixChart"></div>
      </div>
      <div class="card">
        <div class="line"><label for="mixCount"><b>Inspect a split</b></label><button type="button" class="link" id="mixBest">Show best</button></div>
        <input id="mixCount" type="range" min="0" max="32" step="1" value="24">
        <div id="mixSelected" aria-live="polite"></div>
      </div>
    </section></div>
    <div id="mixMore">
      <div class="stack" id="mixLedger"></div>
      <details class="panel"><summary>All 33 splits · monthly contribution</summary>
      <div class="scroll" role="region" tabindex="0" aria-label="All splits, scroll for more columns"><table>
        <thead><tr><th>Monthly</th><th>Hourly</th><th>Contribution</th><th>Denied GPU-h</th><th>Idle reserved GPU-h</th><th>Credit</th></tr></thead>
        <tbody id="mixTable"></tbody></table></div></details>
    </div>
    ${fold('How this synthetic month works',`<p>Assume enough monthly buyers for any split. Collect their rent upfront. Each exclusive reservation lasts 730 hours. Hourly jobs last one hour and pay only for delivered time at month end. Unfilled orders expire. The two groups never switch products.</p>
    <p>Pay $1 per allocated GPU-hour plus the shared support budget at close. Hardware activity is unknown. This exercise does not model electricity separately. Subtract future credits from contribution today and apply them to the next invoice. This comparison excludes common fleet costs, setup, financing, depreciation and taxes. It cannot establish project profit or NPV.</p>
    <p>The first reserved node fails, or an hourly node if all are hourly. Before accepting new jobs, an immediate substitute can take over requested work from the hourly pool. Assume compatible nodes and no restart delay. Missed requested hours on the affected reservation are divided by 730. Assume a valid claim and full use of the credit.</p>
    <p>All prices, customer behavior and service terms are hypothetical. Changes stay on this page and leave your saved simulation untouched.</p>`)}
  </div>`;
  const el=id=>document.getElementById(id);
  const form=el('mixForm'),slider=el('mixCount');
  const cash=c=>usd(c/100,c%100?2:0);
  const nodeHours=(hours,label)=>`${fmt(hours)} ${label} node-hour${hours===1?'':'s'}`;
  let v,scan,base,followBest=true;
  function inspect(){
    const n=Number(slider.value),r=scan.rows[n],gap=scan.best-r.net;
    slider.setAttribute('aria-valuetext',`${n} monthly and ${32-n} hourly nodes`);
    el('mixSelected').innerHTML=`<div class="mix-tiles" aria-hidden="true">${scan.rows.slice(1).map((_,i)=>`<i class="${i<n?'dedicated':''}"></i>`).join('')}</div>
      <div class="line"><b class="mix-monthly">● ${n} monthly</b><b class="mix-hourly">● ${32-n} hourly</b></div>
      ${row('Contribution',cash(r.net))}<small>${gap?cash(gap)+' below the best split at these prices':'Highest contribution'}${n<32?' · Change from one more commitment '+cash(scan.rows[n+1].net-r.net):''}</small>`;
    const low=Math.min(...scan.rows.map(a=>a.net)),range=scan.best-low;
    const x=i=>10+i*20,y=a=>range?150-138*(a.net-low)/range:80;
    const points=scan.rows.map(a=>x(a.n)+','+y(a)).join(' ');
    el('mixChart').innerHTML=`<div class="mix-scale">Contribution · ${cash(low)} to ${cash(scan.best)}</div>
      <svg viewBox="0 0 660 166" role="img" aria-label="Monthly contribution by number of committed nodes. Exact values in the table below.">
      <polygon points="10,160 ${points} 650,160" fill="#173d64"/>
      <polyline points="${points}" fill="none" stroke="#82d7ff" stroke-width="4"/>
      ${scan.winners.map(i=>`<circle cx="${x(i)}" cy="${y(scan.rows[i])}" r="6" fill="#bded68"/>`).join('')}
      <line x1="${x(n)}" x2="${x(n)}" y1="${y(r)}" y2="160" stroke="white" stroke-width="2" stroke-dasharray="5 4"/>
      <circle cx="${x(n)}" cy="${y(r)}" r="9" stroke="white" fill="none" stroke-width="2"/></svg>
      <div class="line"><span>0 monthly</span><span>16</span><span>32 monthly</span></div><small>Green marks the best split. The white ring follows your selection.</small>`;
    const delta=r.net-base.rows[n].net;
    el('mixLedger').innerHTML=`<div class="card"><h3>Cash timing</h3>
      ${row('Upfront rent',cash(r.opening))+row('Hourly sales',cash(r.receipts))+row('Usage expense',cash(-100*r.allocated))+row('Shared support',cash(-100*v.support))+row('Net at close¹',cash(r.closing))+row('Next invoice credit',cash(-r.credit))}
      <p>Fleet usage expense covers ${fmt(r.allocated)} allocated GPU-hours at $1 each. This includes hourly jobs, counts replacement work once and excludes missed jobs.</p>
      <small><a href="blog-hourly.html">Compare the value of the next hourly sale</a>.</small>
      <small>¹ Hourly sales less usage and support. Add upfront rent and deduct the credit for contribution.</small></div>
      <div class="card"><h3>Capacity · GPU-hours</h3>
      ${row('Billed equivalents',fmt(r.billed))+row('Allocated to jobs',fmt(r.allocated))+row('Exclusive idle',fmt(r.idle))+row('Free after dispatch',fmt(r.free))+row('Offline',fmt(r.down))}
      <p>${n?`Fleet billing includes ${fmt(r.billed-r.metered)} GPU-hours of monthly entitlement plus ${fmt(r.metered)} metered hourly GPU-hours.`:
        `All-hourly fleet. Only the ${fmt(r.metered)} GPU-hours served are billed.`}</p>
      <small>${n?'Monthly billed hours include idle time and outages. Only healthy idle reservations count as exclusive idle. ':''}Hardware activity is unknown.</small></div>
      <div class="card"><h3>Demand · GPU-hours</h3>
      ${row('Hourly requested',fmt(r.requested))+row('Hourly served',fmt(r.metered))+row('Hourly denied',fmt(r.denied))+row('Reserved moved',fmt(r.moved))+row('Reserved missed',fmt(r.missed))+row('Outage impact',cash(delta))}
      <small>Impact compares the same split without a failure. Denials reflect requests, not guaranteed sales.</small>
      ${n?`<h3>One monthly node before outages</h3>
        <p>730 node-hours × 8 GPUs = 5,840 billed GPU-hour equivalents.</p>
        <p>${nodeHours(v.used,'scheduled')} (${fmt(v.used*8)} GPU-hours) for jobs and ${nodeHours(730-v.used,'exclusive idle')} (${fmt((730-v.used)*8)} GPU-hours). In this model, idle reservations stay with the monthly buyer.</p>`:''}</div>`;
  }
  function update(){
    const invalid=!form.checkValidity();
    el('mixError').textContent=invalid?'Check the highlighted value and its allowed range.':'';
    el('mixResults').hidden=el('mixMore').hidden=invalid;
    if(invalid){el('mixOrders').textContent='';return;}
    v=Object.fromEntries([...new FormData(form)].map(([k,x])=>[k,k==='replace'?x==='yes':Number(x)]));
    scan=portfolioMonth(v);
    base=v.start===-1?scan:portfolioMonth({...v,start:-1});
    const {winners,best,rows}=scan;
    if(followBest)slider.value=winners[0];
    el('mixOrders').textContent=fmt(rows[0].requested/8)+' requested node-hours this month';
    const lead=winners.length===1?`${winners[0]} monthly · ${32-winners[0]} hourly`:
      winners.length===33?'All 33 splits tie':'Tied monthly counts · '+winners.join(', ');
    const margin=Math.round(v.rate*100)-100,monthly=v.rent-8*v.used;

    let sensitivity='Compare the actual splits below. The simple threshold assumes positive hourly margin and no outage.';
    if(margin>0 && (v.start<0 || !v.duration)){
      const target=monthly*100/(8*margin);
      sensitivity=target<0?'Even an unused hourly node beats a commitment at this price.':
        target>730?'Even at 730 paid node-hours, an hourly node earns less than one commitment.':
        Number.isInteger(target)?`At ${nodeHours(target,'paid')}, an hourly node earns the same contribution as a monthly node.`:
        `One hourly node needs ${nodeHours(Math.ceil(target),'paid')} to beat one monthly commitment.`;
    }
    el('mixWinner').innerHTML=`<h2>${lead}</h2><strong>${cash(best)}</strong><p>${sensitivity}</p>`;
    el('mixTable').innerHTML=rows.map(a=>`<tr class="${a.net===best?'mix-top':''}"><td>${a.n}</td><td>${32-a.n}</td><td>${cash(a.net)}${a.net===best?' · Best':''}</td><td>${fmt(a.denied)}</td><td>${fmt(a.idle)}</td><td>${cash(a.credit)}</td></tr>`).join('');
    inspect();
  }
  form.oninput=update;
  form.onsubmit=e=>e.preventDefault();
  function demand(a,b){
    followBest=true;
    form.elements.first.value=a;
    form.elements.second.value=b;
    update();
  }
  el('mixPeak').onclick=()=>demand(32,8);
  el('mixFlat').onclick=()=>demand(20,20);
  el('mixReset').onclick=()=>{form.reset();followBest=true;update();};
  slider.oninput=()=>{followBest=false;inspect();};
  el('mixBest').onclick=()=>{followBest=true;slider.value=scan.winners[0];inspect();};
  update();
}
