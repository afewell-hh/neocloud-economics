// Replay one realized outcome. Never use the probability-weighted result as
// a cash ledger, and never write to the active scenario's simulation state.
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
    run(side+' · late',risk.late)];
  if (swap) runs.push(run(side+' → '+(side==='A'?'B':'A')+' · switch',swap,risk.planned));
  return runs;
}
// Compare balances at order and month close. A tie holds the last outright
// leader for reversal detection, but the displayed month still shows a tie.
function compareRuns(left,right) {
  const changes = [];
  let previous = 0;
  const positions = left.months.map(({m,cash})=>{
    const gap = cash-right.months[m].cash;
    const leader = Math.abs(gap)<0.005?0:gap>0?1:2;
    if (leader && previous && leader!==previous) changes.push({m,leader});
    if (leader) previous = leader;
    return {leader,margin:Math.abs(gap)};
  });
  const balances = [...left.months,...right.months].map(r=>r.cash);
  return {positions,changes,high:Math.max(1,...balances),low:Math.min(0,...balances)};
}
// The opening deposit must be funded exactly. Month-end balances use the
// same tolerance as procurement, including the supplier-switch path.
function replayWarning(run,params,design) {
  if (run.feasible) return '';
  const issues=[];
  const first=run.months.find(row=>row.cash < (row.m===0 ? 0 : -1e-5));
  if (first) issues.push(first.m===0?'Cash is short at order.':'Cash first falls below zero in month '+first.m+'.');
  if (!design.fits) issues.push('IT capacity shortfall. The '+params.capacity+' kW reservation is below design demand of '+design.exact+' kW.');
  return issues.join(' ');
}
if (typeof module!=='undefined') module.exports = {supplierRuns,compareRuns,replayWarning};

function displayRunPair(get,left,right,m) {
  const {positions,changes,high,low} = compareRuns(left,right);
  const {leader,margin} = positions[m];
  const a = left.months[m], b = right.months[m];
  const x = i=>8+484*i/E.months, y = cash=>8+106*(high-cash)/(high-low);
  const line = run=>run.months.map(r=>x(r.m)+','+y(r.cash)).join(' ');
  const money = n=>usd(n,Math.abs(n)<100 && n!==0?2:0);
  const title = leader?'Run '+leader+' leads by '+money(margin):'Cash tied to the cent';
  get('runPosition').innerHTML = `
    <div class="label">Cash · Month ${m} of ${E.months}</div>
    <strong>${title}</strong>
    <div class="pairBalances"><span>Run 1 · ${money(a.cash)}</span><span>Run 2 · ${money(b.cash)}</span></div>
    <svg viewBox="0 0 500 144" role="img" aria-label="Cash balances from order to month 36. Run 1 solid, run 2 dashed.">
      ${[0,12,24,36].map(n=>`<text x="${x(n)}" y="140" text-anchor="${n===0?'start':n===36?'end':'middle'}" fill="#536480" font-size="15">${n?'M'+n:'Order'}</text>`).join('')}
      <path d="M8 ${y(0)} H492" stroke="#9dabbf"/>
      <path d="M${x(m)} 3 V120" stroke="#71839c"/>
      <polyline points="${line(left)}" fill="none" stroke="#173fff" stroke-width="3"/>
      <polyline points="${line(right)}" fill="none" stroke="#ad450d" stroke-width="3" stroke-dasharray="7 4"/>
      <circle cx="${x(m)}" cy="${y(a.cash)}" r="6" fill="#173fff"/>
      <rect x="${x(m)-4}" y="${y(b.cash)-4}" width="8" height="8" fill="#ad450d"/>
    </svg>`;
  const params=E.params(B),design=E.itCapacity(params);
  const warnings = [left,right].map((run,i)=>{
    const message=replayWarning(run,params,design);
    return message?'Run '+(i+1)+' · '+message:'';
  }).filter(Boolean);
  get('runWarning').innerHTML = warnings.length?
    '<div class="warn">'+warnings.join(' ')+' Forecasts assume operations continue.</div>':'';
  const metric = (name,one,two)=>`<tr><th scope="row">${name}</th><td>${one}</td><td>${two}</td></tr>`;
  const amounts = (name,one,two)=>metric(name,money(one),money(two));
  const payments = [new Map(a.payments),new Map(b.payments)];
  const keys = new Set([...payments[0].keys(),...payments[1].keys()]);
  const table = (label,rows)=>`<table><thead><tr><th>${label}</th><th>Run 1</th><th>Run 2</th></tr></thead><tbody>${rows}</tbody></table>`;
  get('runPayments').innerHTML = table('Month '+m,
    metric('Stage',a.stage,b.stage)+
    [...keys].map(k=>amounts(k,payments[0].get(k)??0,payments[1].get(k)??0)).join('')+
    amounts('Cash change',a.net,b.net)+
    (a.depreciation || b.depreciation?amounts('Depreciation',-a.depreciation || 0,-b.depreciation || 0):'')+
    (a.writeOff || b.writeOff?amounts('Write-off',-a.writeOff || 0,-b.writeOff || 0):'')+
    amounts('Pre-tax profit',a.profit,b.profit));
  get('runForecast').innerHTML = table('36 months',
    metric('First rent','Month '+left.firstRent,'Month '+right.firstRent)+
    amounts('Minimum cash',left.lowest,right.lowest)+
    amounts('End cash',left.months[E.months].cash,right.months[E.months].cash)+
    amounts('Pre-tax profit',left.profit,right.profit)+amounts('Project NPV',left.npv,right.npv))+
    '<small>Cash leads use order and month-end balances. Ties do not change the lead. The gray horizontal line marks zero cash. Depreciation and write-offs affect profit only.</small>';
  return changes;
}

function openSupplierReplay(library,selected=0) {
  if (!library) {
    try {
      library = scenarioBook(localStorage,scenarioKey(B,ENGINE),v=>evaluateSavedBid(E,B,v));
    } catch {
      return pop('Saved scenarios','<p>Browser storage or saved inputs are unavailable. Your scenario is unchanged.</p>');
    }
  } else {
    library.checkCurrent();
  }
  const items=library.items;
  if (!items.length) {
    pop('Saved scenarios','<p>Save a pair of offers in the procurement library to run them month by month. Your scenario stays separate.</p><a id="startOffers" href="#procurement">Compare server offers →</a>');
    modal.querySelector('#startOffers').onclick = ()=>modal.close();
    return;
  }
  pop('Supplier simulator',`
    <div id="replay">
      <div class="warn" id="replayWarning" role="alert" hidden>This replay uses a local copy. The saved list may have changed. Check the latest library before using these results.</div>
      <small>Your scenario and saved inputs stay unchanged. Cash balances and lead changes exclude substitute rentals and customer credits. Supplier credits follow the saved terms.</small>
      <button class="link" id="compareRuns" aria-pressed="false">Compare two runs</button>
      <div class="runSelectors">
        <div role="group" aria-label="Run 1">
          <b class="pairKey" id="firstKey" hidden>Run 1 · Solid</b>
          <div class="formgrid">
            <label>Saved scenario<select id="runCase"></select></label>
            <label>Outcome<select id="runPath"></select></label>
          </div>
          <div id="runTerms" class="sub"></div>
        </div>
        <div id="runTwo" role="group" aria-label="Run 2" hidden>
          <b class="pairKey">Run 2 · Dashed</b>
          <div class="formgrid">
            <label>Saved scenario<select id="secondCase"></select></label>
            <label>Outcome<select id="secondPath"></select></label>
          </div>
          <div id="secondTerms" class="sub"></div>
        </div>
      </div>
      <div id="runWarning"></div>
      <div id="runPosition" aria-live="polite"></div>
      <input id="runMonth" aria-label="Simulation month" type="range" min="0" max="${E.months}" value="0">
      <div class="runActions">
        <button class="alt" id="runPrev">Previous</button><button id="runNext">Next month</button>
        <button class="link" id="runRent">First rent</button><button class="link" id="secondRent" hidden>Run 2 rent</button><button class="link" id="runEnd">End</button>
      </div>
      <div id="runChanges" hidden></div>
      <div id="runPayments"></div>
      <div id="runForecast"></div>
    </div>`);
  const get = id=>modal.querySelector('#'+id);
  const warning=get('replayWarning');
  warning.dataset.libraryCheck='';
  warning.checkLibrary=()=>{
    try { library.checkCurrent(); }
    catch { warning.hidden=false; }
  };
  const source = get('runCase'), path = get('runPath'), slider = get('runMonth');
  const second = get('secondCase'), secondPath = get('secondPath'), toggle = get('compareRuns');
  for (const select of [source,second]) {
    items.forEach(({name},i)=>select.add(new Option(name,i)));
    select.selectedIndex = selected;
  }
  let runs, alternatives, paired = false;
  function display(m) {
    const run = runs[path.selectedIndex], current = run.months[m];
    slider.value = m;
    slider.setAttribute('aria-valuetext',m?'Month '+m:'Order');
    get('runPrev').disabled = m===0;
    get('runNext').disabled = m===E.months;
    if (paired) {
      const changes = displayRunPair(get,run,alternatives[secondPath.selectedIndex],m);
      const links = get('runChanges');
      const text = changes.map(c=>c.m+'-'+c.leader).join(',');
      if (links.dataset.changes!==text) {
        links.dataset.changes = text;
        links.innerHTML = changes.length?'Cash lead changes '+changes.map(c=>
          `<button class="link" data-month="${c.m}">Month ${c.m} → Run ${c.leader}</button>`).join('') :
          'No cash lead reversal over 36 months.';
      }
      return;
    }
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
    const params=E.params(B);
    const warning=replayWarning(run,params,E.itCapacity(params));
    get('runWarning').innerHTML = warning?`<div class="warn">${warning} This forecast assumes operations continue.</div>`:'';
    get('runForecast').innerHTML = `
      <h3>36-month forecast</h3>
      ${amount('Minimum cash',run.lowest)+amount('End cash',run.months[E.months].cash)+amount('Pre-tax profit',run.profit)+amount('Project NPV',run.npv)}
      <small>Dashed line marks zero cash. Depreciation and write-offs affect profit only. Wholesale rent starts in month ${run.firstRent}.${managed?' Managed service starts in month '+managed.m+'.':''}</small>`;
  }
  function choose(select,outcome,terms) {
    const values = items[select.selectedIndex].values;
    const choices = supplierRuns(E,B,values);
    outcome.replaceChildren(...choices.map((run,i)=>new Option(run.label,i)));
    outcome.selectedIndex = values.riskSide==='A'?0:1;
    const service = {wholesale:'Wholesale',buy:'License',build:'Build'}[values.bidService];
    terms.textContent = E.fabrics[values.bidNetwork].name+' · '+service+' · '+values.riskSide+
      ' has a '+values.riskChance+'% chance of '+values.riskMonths+' extra month'+(values.riskMonths===1?'':'s')+
      (choices.length===3?' · Switching unavailable':'');
    return choices;
  }
  const redraw = ()=>display(slider.valueAsNumber);
  source.onchange = ()=>{ runs = choose(source,path,get('runTerms')); redraw(); };
  second.onchange = ()=>{ alternatives = choose(second,secondPath,get('secondTerms')); redraw(); };
  path.onchange = secondPath.onchange = slider.oninput = redraw;
  toggle.onclick = ()=>{
    paired = !paired;
    if (paired && !alternatives) {
      second.selectedIndex = source.selectedIndex;
      alternatives = choose(second,secondPath,get('secondTerms'));
      secondPath.selectedIndex = path.selectedIndex===0?1:0;
    }
    toggle.setAttribute('aria-pressed',String(paired));
    toggle.textContent = paired?'Return to one run':'Compare two runs';
    get('replay').classList.toggle('paired',paired);
    for (const id of ['runTwo','secondRent','runChanges','firstKey']) get(id).hidden = !paired;
    get('runRent').textContent = paired?'Run 1 rent':'First rent';
    redraw();
  };
  get('runChanges').onclick = e=>{
    if (e.target.dataset.month) display(Number(e.target.dataset.month));
  };
  get('secondRent').onclick = ()=>display(alternatives[secondPath.selectedIndex].firstRent);
  get('runNext').onclick = ()=>display(slider.valueAsNumber+1);
  get('runPrev').onclick = ()=>display(slider.valueAsNumber-1);
  get('runRent').onclick = ()=>display(runs[path.selectedIndex].firstRent);
  get('runEnd').onclick = ()=>display(E.months);
  source.onchange();
}
