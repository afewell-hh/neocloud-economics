// Replay one realized outcome. Never use the probability-weighted result as
// a cash ledger, and never write to the active company's simulation state.
function supplierRuns(engine,book,values) {
  const paths = typeof module==='undefined'?savedBidPaths:require('./scenarios').savedBidPaths;
  const {comparison,risk,swap} = paths(engine,book,values);
  const {budget} = engine.params(book);
  const side = values.riskSide;
  function run(label,project,opening=project) {
    const switching = project===swap;
    const start = opening.q.cash;
    const deposit = opening.q.servers-(opening.q.balance ?? 0);
    const months = [{m:0,stage:'Order placed',cash:start,profit:0,net:start-budget,
      payments:[['Server payment',-deposit],['Other initial capital',-(opening.q.capex-opening.q.servers)]]}];
    for (const r of project.rows) {
      const payments = [];
      if (switching) {
        if (r.m===1) payments.push(['Deposit refund',swap.refund],['Replacement order',-swap.due]);
        if (r.m===2 && swap.balance) payments.push(['Replacement balance',-swap.balance]);
      } else if (r.m===1 && opening.q.balance) payments.push(['Server balance',-opening.q.balance]);
      if (r.credit) payments.push(['Late credit',r.credit]);
      if (r.fee) payments.push(['Service setup',-r.fee]);
      if (r.sale) payments.push(['Resale',r.sale]);
      if (r.int || r.principal) payments.push(['Debt service',-r.int-r.principal]);
      payments.push([r.stage==='Managed'?'Managed revenue':'Rent collected',r.sales],['Operating costs',-r.op]);
      months.push({...r,payments,writeOff:switching && r.m===1?swap.loss:0});
    }
    if (opening.q.debt) months[0].payments.push(['Loan proceeds',opening.q.debt]);
    return {label,months,firstRent:switching?swap.firstRent:opening.q.delay+1,
      lowest:project.lowest,feasible:project.feasible,profit:project.profit,npv:project.npv};
  }
  const runs = [run('A · planned',comparison.first),run('B · planned',comparison.second),
    run(side+' · wait through delay',risk.late)];
  if (swap) runs.push(run(side+' → '+(side==='A'?'B':'A')+' · switch',swap,risk.planned));
  return runs;
}
if (typeof module!=='undefined') module.exports = {supplierRuns};

function openSupplierReplay(items,selected=0) {
  if (!items) {
    try {
      items = scenarioBook(localStorage,scenarioKey(B,ENGINE),v=>evaluateSavedBid(E,B,v)).items;
    } catch {
      return pop('Saved scenarios','<p>Browser storage or saved inputs are unavailable. Your company is unchanged.</p>');
    }
  }
  if (!items.length) {
    pop('Saved scenarios','<p>Save a pair of offers in the procurement library to run them month by month. Your company stays separate.</p><a id="startOffers" href="#procurement">Compare server offers →</a>');
    modal.querySelector('#startOffers').onclick = ()=>modal.close();
    return;
  }
  pop('Supplier simulator',`
    <div id="replay">
      <small>Explore one outcome at a time. Your company and saved inputs stay unchanged.</small>
      <div class="formgrid">
        <label>Saved scenario<select id="runCase"></select></label>
        <label>Outcome<select id="runPath"></select></label>
      </div>
      <div id="runTerms" class="sub"></div>
      <div id="runWarning"></div>
      <div id="runPosition" aria-live="polite"></div>
      <input id="runMonth" aria-label="Simulation month" type="range" min="0" max="${E.months}" value="0">
      <div class="runActions">
        <button class="alt" id="runPrev">Previous</button><button id="runNext">Next month</button>
        <button class="link" id="runRent">First rent</button><button class="link" id="runEnd">End</button>
      </div>
      <div id="runPayments"></div>
      <div id="runForecast"></div>
    </div>`);
  const get = id=>modal.querySelector('#'+id);
  const source = get('runCase'), path = get('runPath'), slider = get('runMonth');
  items.forEach(({name},i)=>source.add(new Option(name,i)));
  source.selectedIndex = selected;
  let runs;
  function display(m) {
    const run = runs[path.selectedIndex], current = run.months[m];
    slider.value = m;
    slider.setAttribute('aria-valuetext',m?'Month '+m:'Order');
    get('runPrev').disabled = m===0;
    get('runNext').disabled = m===E.months;
    const high = Math.max(1,...run.months.map(r=>r.cash)), low = Math.min(0,run.lowest);
    const x = n=>6+488*n/E.months, y = cash=>6+62*(high-cash)/(high-low);
    const points = run.months.map(r=>x(r.m)+','+y(r.cash)).join(' ');
    const milestone = m===run.firstRent?' · First rent':m===E.months?' · Complete':'';
    get('runPosition').innerHTML = `<div class="label">Month ${m} of ${E.months} · ${current.stage}${milestone}</div>
      <strong>${usd(current.cash)}</strong> cash
      <svg viewBox="0 0 500 76" role="img" aria-label="Cash over 36 months. Lowest balance ${usd(run.lowest)}.">
        <path d="M6 ${y(0)} H494" stroke="#ac3d17" stroke-dasharray="5 4"/>
        <polyline points="${points}" fill="none" stroke="#173fff" stroke-width="2.5"/>
        <circle cx="${x(m)}" cy="${y(current.cash)}" r="5" fill="#081936"/>
      </svg>`;
    const amount = (title,n)=>row(title,usd(n),tone(n));
    get('runPayments').innerHTML = current.payments.map(([title,n])=>row(title,usd(n))).join('')+
      amount('Cash change',current.net)+
      (current.writeOff?row('Cancellation write-off',usd(-current.writeOff)):'')+
      (current.depreciation?row('Depreciation',usd(-current.depreciation)):'')+
      amount('Monthly pre-tax profit',current.profit);
    const managed = run.months.find(r=>r.stage==='Managed');
    const shortfall = run.months.find(r=>r.cash< -0.00001);
    get('runWarning').innerHTML = run.feasible?'':`<div class="warn">${shortfall?'Cash first falls below zero in month '+shortfall.m+'.':'The cash or power check fails.'} This forecast assumes operations continue.</div>`;
    get('runForecast').innerHTML = `
      <h3>36-month forecast</h3>
      ${amount('Minimum cash',run.lowest)+amount('End cash',run.months[E.months].cash)+amount('Pre-tax profit',run.profit)+amount('Project NPV',run.npv)}
      <small>Dashed line marks zero cash. Depreciation and write-offs affect profit only. Wholesale rent starts in month ${run.firstRent}.${managed?' Managed service starts in month '+managed.m+'.':''}</small>`;
  }
  function choose() {
    const values = items[source.selectedIndex].values;
    runs = supplierRuns(E,B,values);
    path.replaceChildren(...runs.map((run,i)=>new Option(run.label,i)));
    path.selectedIndex = values.riskSide==='A'?0:1;
    const service = {wholesale:'Wholesale',buy:'License',build:'Build'}[values.bidService];
    get('runTerms').textContent = E.fabrics[values.bidNetwork].name+' · '+service+' · '+values.riskSide+
      ' has a '+values.riskChance+'% chance of '+values.riskMonths+' extra month'+(values.riskMonths===1?'':'s')+
      (runs.length===3?' · Switching unavailable':'');
    display(slider.valueAsNumber);
  }
  source.onchange = choose;
  path.onchange = slider.oninput = ()=>display(slider.valueAsNumber);
  get('runNext').onclick = ()=>display(slider.valueAsNumber+1);
  get('runPrev').onclick = ()=>display(slider.valueAsNumber-1);
  get('runRent').onclick = ()=>display(runs[path.selectedIndex].firstRent);
  get('runEnd').onclick = ()=>display(E.months);
  choose();
}
