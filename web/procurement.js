// Offers are net. Only the invoice price enters the parts and resale bases.
// Additional site work is capitalized and support starts in month one.
function compareProcurement(engine,book,fabric,service,a,b) {
  const defaults = engine.params(book);
  const {nodes,hurdle} = defaults;
  const delayKey = fabric+'Delay';
  const maxSlip = book.inputs.find(x=>x.id===delayKey).max-defaults[delayKey];
  function refreshFunding(project) {
    project.lowest = Math.min(project.q.cash,...project.rows.map(row=>row.cash));
    project.feasible = project.q.enough && project.lowest>=-0.00001;
  }
  function evaluate({price,included,freight,site,support,deposit=100,slip=0}) {
    if (!Number.isInteger(deposit) || deposit<0 || deposit>100)
      throw Error('Enter a whole percentage from 0 to 100 due at order.');
    if (!Number.isInteger(slip) || slip<0 || slip>maxSlip)
      throw Error('Enter 0 to '+maxSlip+' whole months of extra delay.');
    const delivery = included ? 0 : freight;
    if (typeof included!=='boolean' || [price,delivery,site,support].some(x=>
      !Number.isFinite(x) || x<0 || Number(x.toFixed(2))!==x)) {
      throw Error('Enter nonnegative dollar amounts with up to two decimal places.');
    }
    const params = engine.params(book,{
      server:price,discount:0,freight:delivery,[delayKey]:defaults[delayKey]+slip,
      fit:defaults.fit+site*nodes,
      other:defaults.other+support*nodes
    });
    const project = engine.project(params,fabric,service,params[delayKey]+1);
    // Only the server invoice moves. From month one's close the original
    // cash balances apply, including the funding test for the full balance.
    if (deposit<100) {
      const {q,rows} = project;
      const balance = q.servers*(100-deposit)/100;
      q.balance = balance;
      q.cash += balance;
      q.enough = q.cash>=0 && engine.itCapacity(params).fits;
      rows[0].net -= balance;
      refreshFunding(project);
      project.npv += balance*(1-(1+hurdle/100)**(-1/12));
    }
    return project;
  }
  const first = evaluate(a), second = evaluate(b);
  const change = second.npv-first.npv;
  // A cent in project value is the display resolution. Ignore floating point noise.
  const lead = Math.abs(change)<0.005 ? null : change>0 ? 'B' : 'A';
  const perNode = lead ? Math.abs(change)/nodes : 0;
  let annuity = 0;
  for(let m=1;m<=engine.months;m++) annuity += (1+hurdle/100)**(-m/12);
  // A test must cross the tie even when a delta rounds to a whole dollar.
  const step = factor=>Math.floor((Math.abs(change)+0.005)/(nodes*factor))+1;
  let reversal = null;
  if (lead) {
    const winner = lead==='A'?a:b;
    const other = lead==='A'?second:first;
    const start = winner.slip ?? 0;
    for (let slip=start+1;slip<=maxSlip;slip++) {
      if (other.npv-evaluate({...winner,slip}).npv>=0.005) {
        reversal = slip-start;
        break;
      }
    }
  }
  // Run both calendars before weighting. An average launch date would move
  // repricing and service decisions to months that may never occur.
  function deliveryRisk(side,months,chance,credit=0,timing='launch') {
    if (!['A','B'].includes(side) || !Number.isInteger(chance) || chance<0 || chance>100)
      throw Error('Choose an offer and a whole percentage from 0 to 100.');
    const [offer,planned,other] = side==='A'?[a,first,second]:[b,second,first];
    const start = offer.slip ?? 0;
    if (start===maxSlip) throw Error('Offer '+side+' is at the commissioning limit. Reduce its extra delay above.');
    if (!Number.isInteger(months) || months<1 || months>maxSlip-start)
      throw Error('Enter 1 to '+(maxSlip-start)+' additional whole months for offer '+side+'.');
    const late = evaluate({...offer,slip:start+months});
    if (!Number.isInteger(credit) || credit<0 || credit>offer.price)
      throw Error('Enter a whole-dollar credit from zero up to the net price per server.');
    if (!['missed','launch'].includes(timing)) throw Error('Choose a credit payment date.');
    const paidMonth = (timing==='missed'?planned:late).q.delay+1;
    const discount = (1+hurdle/100)**(-paidMonth/12);
    const minimum = Math.max(0,Math.ceil((other.npv-late.npv+0.005)/(nodes*discount)));
    const requiredCredit = minimum<=offer.price ? minimum : null;
    const payout = credit*nodes;
    // Separate compensation is income once, leaving sales and asset basis intact.
    if (payout) {
      const receipt = late.rows[paidMonth-1];
      receipt.credit = payout;
      receipt.net += payout;
      receipt.profit += payout;
      for (const row of late.rows) if (row.m>=paidMonth) row.cash += payout;
      late.cash += payout;
      late.profit += payout;
      late.npv += payout*discount;
      refreshFunding(late);
    }
    const mean = (key,p)=>planned[key]+(late[key]-planned[key])*(p/100);
    const expected = {};
    for (const key of ['cash','profit','npv']) expected[key] = mean(key,chance);
    const gap = expected.npv-other.npv;
    const leader = Math.abs(gap)<0.005 ? null : gap>0 ? side : side==='A'?'B':'A';
    let flip = null;
    if (lead) {
      const direction = side===lead ? 1 : -1;
      for (let p=1;p<=100;p++) {
        if (direction*(mean('npv',p)-other.npv)<=-0.005) {
          flip = p;
          break;
        }
      }
    }
    // Decision at month 1 close, before the original balance falls due.
    // Reuse shared infrastructure and keep the original month-zero outlay.
    function switchSupplier(percent) {
      if (!Number.isInteger(percent) || percent<0 || percent>100)
        throw Error('Enter a whole refund percentage from 0 to 100.');
      if (defaults.debt || defaults.resale || planned.q.delay<1)
        throw Error('Switching requires cash funding, zero resale and an idle first month.');
      const replacement = side==='A'?b:a;
      const slip = (replacement.slip ?? 0)+1;
      if (slip>maxSlip)
        throw Error('The replacement would exceed the commissioning limit. Reduce its extra delay above.');
      const next = evaluate({...replacement,slip,deposit:100});
      const extras = bid=>nodes*(bid.site+(bid.included?0:bid.freight));
      const deposit = planned.q.servers-(planned.q.balance ?? 0);
      const refund = deposit*percent/100;
      const balance = other.q.balance ?? 0;
      const due = next.q.servers-balance+extras(replacement);
      const loss = deposit-refund+extras(offer);
      let cash = planned.q.cash, lowest = cash, npv = cash-defaults.budget, profit = 0;
      const rows = [];
      for (const row of next.rows) {
        // Original support and parts run through cancellation. The new
        // order's balance is due one month after the replacement deposit.
        const net = row.m===1 ? refund-due-planned.rows[0].op :
          row.net-(row.m===2?balance:0);
        const income = row.m===1 ? planned.rows[0].profit-loss : row.profit;
        cash += net;
        profit += income;
        lowest = Math.min(lowest,cash);
        npv += net/(1+hurdle/100)**(row.m/12);
        const operating = row.m===1 ? planned.rows[0] : row;
        rows.push({m:row.m,net,profit:income,cash,stage:row.stage,sales:operating.sales,
          op:operating.op,fee:operating.fee,depreciation:operating.depreciation});
      }
      const gap = npv-late.npv;
      const factor = (1+hurdle/100)**(-1/12);
      let threshold = null;
      for (let p=0;p<=100;p++) {
        if (gap+(deposit*p/100-refund)*factor>=0.005) {
          threshold = p;
          break;
        }
      }
      const feasible = planned.q.enough && lowest>=-0.00001;
      return {deposit,refund,due,balance,loss,rows,cash,profit,lowest,npv,feasible,
        firstRent:next.q.delay+1,gap,threshold};
    }
    const canSwitch = !defaults.debt && !defaults.resale && planned.q.delay>=1 &&
      ((side==='A'?b:a).slip ?? 0)<maxSlip;
    return {planned,late,other,expected,gap,leader,flip,paidMonth,payout,creditPV:payout*discount,requiredCredit,canSwitch,switchSupplier};
  }
  return {first,second,change,lead,reversal,maxSlip,deliveryRisk,perNode,perMonth:perNode/annuity,
    siteStep:step(1),supportStep:step(annuity)};
}
// These are separate decisions. The expected case never assumes a later
// switch, and the confirmed delay is never weighted by its probability.
function procurementSummary(comparison,side,risk,swap) {
  const summary = {};
  if (!comparison) return summary;
  const decision = (winner,gap,x,y)=>({
    winner,margin:Math.abs(gap),best:Math.max(x.npv,y.npv)
  });
  const {lead,change,first,second,reversal} = comparison;
  summary.schedule = {
    ...decision(lead && 'Offer '+lead,change,first,second),reversal,
    failed:!first.feasible || !second.feasible
  };
  const cases = [['Offer A',first],['Offer B',second]];
  if (risk) {
    const {leader,gap,expected,other,planned,late,flip,payout} = risk;
    summary.expected = {
      ...decision(leader && 'Offer '+leader,gap,expected,other),
      flip,payout,paidMonth:risk.paidMonth,creditPV:risk.creditPV,
      failed:summary.schedule.failed || !late.feasible,
      impact:late.npv-planned.npv,months:late.q.delay-planned.q.delay
    };
    cases.push([side+' late',late]);
    if (swap) {
      const alternative = side==='A'?'B':'A';
      const choice = swap.gap>0?'Switch to '+alternative:'Wait for '+side;
      summary.confirmed = {
        ...decision(Math.abs(swap.gap)<0.005?null:choice,swap.gap,late,swap),
        threshold:swap.threshold,deposit:swap.deposit,failed:!late.feasible || !swap.feasible
      };
      cases.push(['Switch to '+alternative,swap]);
    }
  }
  summary.failures = cases.filter(([,r])=>!r.feasible).map(([label,r])=>({label,lowest:r.lowest}));
  return summary;
}
// Overlay only the months between the promised start and local delivery.
// The baseline already excludes unserved orders and retains idle costs.
function signedStarts(risk,swap,hurdle,share,term,amount) {
  if (!Number.isInteger(share) || share<0 || share>100 ||
      !['cover','cancel','defer'].includes(term) ||
      !Number.isFinite(amount) || amount<0 || amount> (term==='cancel'?100:1000000))
    throw Error('Check the whole signed percentage and the selected contract amount.');
  const start = risk.planned.q.delay+1;
  const {volume,rate} = risk.planned.rows[start-1];
  function adjust(project,first,pct) {
    const missed = Math.max(0,first-start);
    const hours = volume*pct/100;
    const rent = term==='cover'?hours*rate:0;
    const cover = term==='cover'?hours*amount:0;
    const credit = term==='cancel'?hours*rate*amount/100:0;
    const net = rent-cover-credit;
    let npv = project.npv, delta = 0, lowest = risk.planned.q.cash;
    for (const row of project.rows) {
      if (row.m>=start && row.m<first) {
        delta += net;
        npv += net/(1+hurdle/100)**(row.m/12);
      }
      lowest = Math.min(lowest,row.cash+delta);
    }
    return {missed,rent:rent*missed,cover:cover*missed,credit:credit*missed,
      delta,lowest,cash:project.cash+delta,profit:project.profit+delta,npv};
  }
  const wait = pct=>adjust(risk.late,risk.late.q.delay+1,pct);
  const change = pct=>adjust(swap,swap.firstRent,pct);
  const baseline = swap.npv-risk.late.npv;
  let flip = null;
  if (Math.abs(baseline)>=0.005) {
    for (let p=1;p<=100;p++) {
      if ((change(p).npv-wait(p).npv)*Math.sign(baseline)<=-0.005) {
        flip = p;
        break;
      }
    }
  }
  return {start,volume,rate,baseline,flip,wait:wait(share),change:change(share)};
}

if (typeof module!=='undefined') module.exports = {signedStarts,compareProcurement,procurementSummary};

function showProcurement() {
  const defaults = E.params(B);
  const {nodes,hurdle} = defaults;
  function field(side,id,label,value,min=0) {
    return '<input type="number" min="'+min+'" step="0.01" required id="'+side+id+
      '" aria-label="Offer '+side+' '+label+'" value="'+value+'">';
  }
  function pair(id,label,hint,a,b,min) {
    return '<div class="bidRow"><div>'+label+'<small>'+hint+'</small></div>'+
      field('A',id,label,a,min)+field('B',id,label,b,min)+'</div>';
  }
  root.innerHTML = `
  <div class="head">
    <div class="label">Procurement &nbsp; / &nbsp; ${nodes} HGX B300 servers &nbsp; / &nbsp; USD</div>
    <h1>Which server offer leads?</h1>
    <p>Compare project NPV over ${E.months} months at a ${hurdle}% annual return target. These rankings assume rent starts when servers are ready. Check any promise to supply customers earlier, including substitute capacity or credits.</p>
    <p class="sub">${catalogCapacity()}</p>
  </div>
  <section id="bidOverview" aria-label="Procurement decisions" tabindex="-1"></section>
  <details class="panel" id="bidLibrary">
    <summary>Save and compare scenarios <span id="scenarioCount"></span></summary>
    <p class="sub">Saved only in this browser for edition ${esc(B.version)}. Clearing site data removes your saves. Use hypothetical terms and avoid confidential quotes.</p>
    <form id="scenarioForm">
      <label>Scenario name<input id="scenarioName" maxlength="60" required placeholder="e.g. Shorter delivery"></label>
      <button>Save current inputs</button>
    </form>
    <div id="scenarioFiles">
      <div class="scenarioActions">
        <button class="alt" id="importCases">Import JSON</button>
        <input type="file" id="scenarioFile" accept=".json,application/json" hidden>
        <button class="alt" id="backupCases">Back up all</button>
      </div>
      <small>Files stay on your device. Backups include saved names and inputs, including separate freight quotes. Import requires the same edition and model.</small>
    </div>
    <div id="scenarioStatus" role="status"></div>
    <div id="scenarioTools" hidden>
      <div class="scenarioPair">
        <label>Saved scenario<select id="savedScenario"></select></label>
        <label>Compare with<select id="compareScenario"></select></label>
      </div>
      <div class="scenarioActions">
        <button class="alt" id="openScenario">Load</button>
        <button class="alt" id="runSupplier">Run in simulator</button>
        <button class="alt" id="copyScenario">Duplicate</button>
        <button class="alt" id="updateScenario">Update from current</button>
        <button class="alt" id="exportCase">Export selected</button>
        <button class="link" id="deleteScenario">Delete</button>
      </div>
      <button id="printCases">Print comparison / Save PDF</button>
      <div id="scenarioResults"></div>
    </div>
  </details>
  <section id="buy" aria-label="Server offers">
    <div class="card">
      <div class="line"><h2>Cost per server</h2><button class="link" id="restoreBids">Reset example</button></div>
      <small>Example B extends a 16-server order to ${nodes} servers. Pricing at this scale is unverified.</small>
      <div class="bidRow bidHead"><span>USD</span><b>Offer A</b><b>Offer B</b></div>
      ${pair('price','Net price','After discounts',defaults.server*(1-defaults.discount/100),565000,1)}
      <div class="bidRow"><div>Delivery included?</div>
        ${['A','B'].map(side=>`<label><input type="checkbox" id="${side}included" aria-label="Offer ${side} delivery included" ${side==='B'?'checked':''}> Yes</label>`).join('')}
      </div>
      ${pair('freight','Delivery','One time',defaults.freight,defaults.freight)}
      ${pair('site','Extra site costs','One time',0,0)}
      ${pair('support','Extra support','Per month',0,0)}
      <div class="bidRow bidHead"><span>Trial terms</span><b>Offer A</b><b>Offer B</b></div>
      ${pair('deposit','Due at order','% of net price',100,100)}
      ${pair('slip','Extra delay','Whole months',0,0)}
      <p class="sub">Any remaining server balance is due at the end of month 1, even if launch slips. Separate delivery and site costs are due upfront. A delay leaves fewer months to earn rent.</p>
      <p class="sub">Use only costs outside the net price and existing project budget. Included delivery adds $0. Only saved scenarios persist. Your simulator stays unchanged.</p>
      <div class="bidOptions">
        <label>Network<select id="bidNetwork">${Object.entries(E.fabrics).map(([k,f])=>'<option value="'+k+'">'+f.name+'</option>').join('')}</select></label>
        <label>Service<select id="bidService"><option value="wholesale">Wholesale</option><option value="buy">License</option><option value="build">Build</option></select></label>
      </div>
    </div>
    <div>
      <div id="bidError" class="warn" role="alert" hidden></div>
      <section id="bidResult" aria-live="polite" aria-label="Offer comparison"></section>
    </div>
  </section>
  <section class="card decisionCard" id="deliveryRisk" aria-label="Delivery risk and late credit">
    <div>
      <div class="label">Delivery risk · hypothetical</div>
      <h2>What if launch slips?</h2>
      <p>Choose one offer to delay. The other stays on schedule. The starting 50% is a hypothetical example. Enter your own estimate.</p>
      <div class="bidOptions">
        <label>Offer at risk<select id="riskSide"><option>A</option><option selected>B</option></select></label>
        <label>Extra months<input id="riskMonths" type="number" min="1" step="1" value="2" required></label>
      </div>
      <label for="riskChance">Chance of delay <strong id="riskPercent"></strong></label>
      <input id="riskChance" type="range" min="0" max="100" step="1" value="50">
      <button class="link" id="riskTest" hidden></button>
      <fieldset class="creditTerms">
        <legend>Late-delivery credit</legend>
        <p>Assume the supplier pays cash once if this extra delay occurs. The purchase still goes ahead.</p>
        <label>Whole USD per server<input id="lateCredit" type="number" min="0" step="1" required value="0"></label>
        <label>Paid at month end<select id="creditTiming">
          <option value="missed">First missed rent</option>
          <option value="launch" selected>Actual first rent</option>
        </select></label>
        <button class="link" id="creditTest" hidden></button>
      </fieldset>
    </div>
    <div id="riskResult" aria-live="polite"></div>
  </section>
  <section class="card decisionCard" id="switchBid" aria-label="Cancellation and refund">
    <div>
      <div class="label">Month 1 · hypothetical cancellation</div>
      <h2>Wait or switch suppliers?</h2>
      <p>Assume the delay above is confirmed just before the balance is due. The delay probability no longer applies. Only waiting earns any late credit. These rankings exclude customer obligations. Test signed wholesale starts below.</p>
      <label>Refund of server deposit (%)<input id="refundPercent" type="number" min="0" max="100" step="1" required value="100"></label>
      <small>The starting 100% refund is a best-case assumption. Enter the share you could recover.</small>
      <button class="link" id="refundTest" hidden></button>
      <details><summary>What happens on cancellation?</summary>
        <p>The supplier returns the selected share of the initial server payment at month 1 close. The remaining bill and late credit are cancelled. Original separate delivery and extra site costs are lost. Shared infrastructure stays in place.</p>
        <p>The other offer is assumed available on the same terms. Its order payment, separate freight and extra site costs settle alongside the refund. Its balance is due at month 2 close. Parts and support switch in month 2. The project still ends in month 36.</p>
      </details>
    </div>
    <div id="switchResult" aria-live="polite"></div>
  </section>
  <section class="card decisionCard" id="starts" aria-label="Signed rental starts">
    <div>
      <div class="label">Confirmed delay · separate scenario</div>
      <h2>What if customers have signed?</h2>
      <p>Keep the same wholesale orders. Change how much you promised to deliver on the original start date.</p>
      <label>Signed share of expected hours (%)<input id="signedShare" type="number" min="0" max="100" value="100"></label>
      <label>Before your servers arrive<select id="signedTerm">
        <option value="cover">Rent substitute capacity</option>
        <option value="cancel">Cancel missed months and pay a credit</option>
        <option value="defer">Defer the start without penalty</option>
      </select></label>
      <label id="coverLabel">Substitute cost ($ per GPU-hour)<input id="coverRate" type="number" min="0" max="1000000" step="any" value="10"></label>
      <label id="cancelLabel" hidden>Customer credit (% of missed rent)<input id="cancelRate" type="number" min="0" max="100" step="any" value="25"></label>
      <small>Illustrative terms only. This test stays out of saved scenarios, replay and the rankings above.</small>
    </div>
    <div id="signedResult" aria-live="polite"></div>
  </section>
  <section class="card bidSource">
    <h2>What the example assumes</h2>
    <p>A starts with catalog ${esc(B.version)}. B tests a public order price for <b>16 servers</b> at the modeled ${nodes}-server scale. The order included carriage and a three-year parts warranty. US import costs were excluded. The same price, network adapters and support at this scale remain unverified.</p>
    <a href="https://www.sec.gov/Archives/edgar/data/2109869/000182912626012120/exascalelabs_ex10-1.htm">November 2026 order ↗</a> ·
    <a href="https://www.sec.gov/Archives/edgar/data/2109869/000182912626012120/exascalelabs_ex10-3.htm">Delivery and warranty terms ↗</a>
    <details><summary>How the comparison works</summary>
    <p>Payment dates and delays are hypothetical. Both examples start fully prepaid. The actual order used staged payments. Enter incremental duties or installation under extra site costs. Net server prices receive no further discount. The annual parts allowance is ${defaults.parts}% of each net price, even with a warranty. Additional support runs from month 1 through ${E.months}.</p>
    <p>Extra delay extends catalog commissioning. Fixed costs and idle power continue until launch. Managed service investment follows the first wholesale payment. Project NPV discounts unlevered cash at ${hurdle}% effective annual. Divide the NPV difference by ${nodes} for the one-time cost per server that ties the offers. For monthly support, divide again by the sum of the monthly discount factors.</p></details>
  </section>
  <div class="actions"><a href="#market">Return to market data</a><a class="alt" href="#sim">Open simulator</a></div>`;
  const get = id=>document.getElementById(id);
  const offer = side=>({
    price:get(side+'price').valueAsNumber, included:get(side+'included').checked,
    freight:get(side+'freight').valueAsNumber, site:get(side+'site').valueAsNumber,
    support:get(side+'support').valueAsNumber, deposit:get(side+'deposit').valueAsNumber,
    slip:get(side+'slip').valueAsNumber
  });
  let comparison;
  const refreshScenarios = setupProcurementScenarios(get,update);
  function showOverview(side,risk,swap,unavailable=false) {
    refreshScenarios();
    const {schedule,expected,confirmed,failures} = procurementSummary(comparison,side,risk,swap);
    const money = value=>usd(value,Math.abs(value)<100?2:0);
    function card(target,title,entry,detail,action) {
      const result = !entry?(target==='switchBid' && unavailable?'Switch unavailable':'Check inputs'):
        entry.winner?entry.winner+' by '+money(entry.margin):'Tied to the cent';
      return `<button type="button" data-jump="${target}">
        <span class="label">${title}</span>
        <strong>${result}</strong>
        ${entry?`<span>Best NPV ${money(entry.best)} · ${entry.best<0?'Below target':'Meets target'}</span>`:''}
        ${entry?.failed?'<span class="decisionAlert">Cash or IT capacity check failed</span>':''}
        <span class="decisionNote">${detail}</span>
        <span class="decisionLink">${action} ↓</span>
      </button>`;
    }
    const plannedNote = !schedule?'Check both offers.':!schedule.winner?'Neither offer leads.':
      schedule.reversal?`${schedule.winner} falls behind after ${schedule.reversal} more month${schedule.reversal===1?'':'s'} of delay.`:
        'No reversal within the delay limit.';
    const riskNote = !expected?'Check offers and delay terms.':
      `${side} · ${get('riskChance').valueAsNumber}% chance of ${expected.months} extra month${expected.months===1?'':'s'}.`+
      (expected.flip?` The lead flips at ${expected.flip}% delay risk.`:schedule.winner?' No reversal through 100%.':'');
    const switchNote = unavailable?'See the cancellation section for model limits.':
      !confirmed?'Check offers, delay and refund terms.':!confirmed.deposit?'No deposit to recover.':
      `${get('refundPercent').valueAsNumber}% refund.`+(confirmed.threshold===null?' Even a full refund cannot put switching ahead.':
        confirmed.threshold===0?' Switching leads even without a refund.':` Switching leads from ${confirmed.threshold}%.`);
    const overview = get('bidOverview');
    overview.innerHTML = `<div class="decisionGrid">
      ${card('buy','On schedule',schedule,plannedNote,'Edit offers')}
      ${card('deliveryRisk','Expected with risk',expected,riskNote,'Edit risk and credit')}
      ${card('switchBid','Delay confirmed',confirmed,switchNote,'Edit refund')}
    </div>
    ${expected?`<p class="lateImpact">If ${side} is late, its NPV ${expected.impact<0?'falls':'rises'} by <b>${money(Math.abs(expected.impact))}</b> vs plan${expected.payout?
      `. This includes ${money(expected.creditPV)} in present value for a ${money(expected.payout)} cash credit in month ${expected.paidMonth}`:' with no late credit'}.</p>`:''}
    ${failures?.length?`<p class="warn">Cash or IT capacity check failed · ${failures.map(({label,lowest})=>
      label+(lowest<0?' ('+money(-lowest)+' cash shortfall)':'')).join(' · ')}</p>`:''}`;
  }
  // Keep navigation within this page so edited offers survive the jump.
  for (const id of ['buy','deliveryRisk','switchBid']) {
    const section = get(id);
    section.tabIndex = -1;
    section.insertAdjacentHTML('afterend','<button class="link bidBack" data-jump="bidOverview">↑ Back to decisions</button>');
  }
  function jump(event) {
    const button = event.target.closest('[data-jump]');
    if (!button) return;
    const target = get(button.dataset.jump);
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  }
  get('bidOverview').onclick = jump;
  for (const button of root.querySelectorAll('.bidBack')) button.onclick = jump;
  function showStarts(side,risk,swap) {
    const panel = get('signedResult'), term = get('signedTerm').value;
    get('coverLabel').hidden = term!=='cover';
    get('cancelLabel').hidden = term!=='cancel';
    get('starts').oninput = ()=>showStarts(side,risk,swap);
    if (!swap || get('bidService').value!=='wholesale') {
      panel.textContent = 'Select wholesale and complete the wait or switch comparison above.';
      return;
    }
    const amount = term==='defer'?0:get(term+'Rate').valueAsNumber;
    let result;
    try {
      result = signedStarts(risk,swap,hurdle,get('signedShare').valueAsNumber,term,amount);
    } catch (err) {
      panel.textContent = err.message;
      return;
    }
    const {wait,change,start,rate,volume,flip,baseline} = result;
    const gap = change.npv-wait.npv;
    const money = (label,key)=>`<tr><th scope="row">${label}</th><td>${usd(wait[key])}</td><td>${usd(change[key])}</td></tr>`;
    panel.innerHTML = `
      <div class="label">Adjusted project NPV</div>
      <h2>${Math.abs(gap)<0.005?'Tie to the cent':(gap>0?'Switching':'Waiting')+' leads by '+usd(Math.abs(gap),Math.abs(gap)<100?2:0)}</h2>
      <p>${Math.abs(baseline)<0.005?'The choices tie at zero commitments.':
        (baseline>0?'Switching':'Waiting')+' leads at 0% signed. '+(flip?'The lead reverses at '+flip+'% signed in whole steps.':'No reversal through 100% signed.')}</p>
      <p>On time, ${side} starts in month ${start} with ${volume.toLocaleString('en-US')} GPU-hours at ${usd(rate,2)} each. Project NPV is ${usd(risk.planned.npv)}.</p>
      <table><thead><tr><th>36 months</th><th>Wait</th><th>Switch</th></tr></thead>
      <tbody><tr><th scope="row">Months without local supply</th><td>${wait.missed}</td><td>${change.missed}</td></tr>
        ${money('Rent on substitutes','rent')}${money('Substitute cost','cover')}${money('Customer credits','credit')}
        ${money('Cash adjustment','delta')}${money('Minimum cash','lowest')}${money('End cash','cash')}
        ${money('Pre-tax profit','profit')}${money('NPV','npv')}</tbody></table>
      ${Math.min(wait.lowest,change.lowest)<-0.00001?'<p class="warn">Check funding. At least one path runs out of cash.</p>':''}
      ${Math.max(wait.npv,change.npv)<0?'<p>Both choices miss the return target.</p>':''}
      <details><summary>How missed orders settle</summary>
        <p>The comparison above already loses sales before launch. Unsigned demand expires. A deferred start earns nothing until launch, with no catch-up by month 36. Cancellation also pays a cash credit for each missed signed month.</p>
        <p>With substitutes, assume equivalent capacity is available. Customers pay the opening rate on signed hours. Rent, all-in substitute costs and customer credits settle at each affected month end. Local idle costs continue. Only waiting retains any supplier credit. Once local service starts, the original sales path resumes.</p>
      </details>`;
  }
  function updateSwitch(side,risk) {
    const panel = get('switchResult'), button = get('refundTest'), input = get('refundPercent');
    input.oninput = ()=>updateSwitch(side,risk);
    button.hidden = true;
    if (!risk) {
      showStarts(side,risk,null);
      showOverview(side,null,null);
      panel.textContent = 'Correct the offer and delay inputs above to compare cancellation.';
      return;
    }
    let swap;
    try {
      swap = risk.switchSupplier(input.valueAsNumber);
    } catch (err) {
      showStarts(side,risk,null);
      showOverview(side,risk,null,input.validity.valid);
      panel.textContent = err.message;
      return;
    }
    showStarts(side,risk,swap);
    showOverview(side,risk,swap);
    const {late} = risk;
    const {gap,threshold} = swap;
    const row = (label,x,y)=>`<tr><th scope="row">${label}</th><td>${x}</td><td>${y}</td></tr>`;
    const money = (label,key)=>row(label,usd(late[key]),usd(swap[key]));
    panel.innerHTML = `
      <div class="label">Project NPV if delayed</div>
      <h2>${Math.abs(gap)<0.005?'The choices tie to the cent':(gap>0?'Switching':'Waiting')+' leads by '+usd(Math.abs(gap),Math.abs(gap)<100?2:0)}</h2>
      <p>${!swap.deposit?'No deposit was paid. Changing the refund has no effect.':
        threshold===null?'Even a full refund cannot give switching the NPV lead.':
        threshold===0?'Switching leads on NPV even without a refund.':
        'Switching first leads on NPV at a <strong>'+threshold+'% refund</strong> in whole percentage steps.'}</p>
      <table><thead><tr><th>36 months</th><th>Wait for ${side}</th><th>Switch to ${side==='A'?'B':'A'}</th></tr></thead>
        <tbody>${row('First rent','Month '+(late.q.delay+1),'Month '+swap.firstRent)}
          ${money('Minimum cash','lowest')}${money('End cash','cash')}${money('Pre-tax profit','profit')}${money('NPV','npv')}
          ${row('Cash & IT capacity',late.feasible?'Pass':'Fail',swap.feasible?'Pass':'Fail')}
        </tbody>
      </table>
      ${late.npv<0 && swap.npv<0?'<p>Both choices fall short of the return target.</p>':''}
      <p>Switching returns ${usd(swap.refund)} of the ${usd(swap.deposit)} server deposit. The replacement costs ${usd(swap.due)} at month 1 close and ${usd(swap.balance)} at month 2 close.</p>
      ${late.feasible&&swap.feasible?'':'<p class="warn">Check funding before choosing. A higher NPV cannot cover a cash or IT capacity shortfall.</p>'}`;
    if (swap.deposit && threshold!==null && threshold!==input.valueAsNumber) {
      button.hidden = false;
      button.textContent = 'Try a '+threshold+'% refund';
      button.onclick = ()=>{
        input.value = threshold;
        updateSwitch(side,risk);
      };
    }
  }
  function updateRisk() {
    const side = get('riskSide').value, chance = get('riskChance').valueAsNumber;
    const panel = get('riskResult'), button = get('riskTest');
    const creditTest = get('creditTest'), credit = get('lateCredit');
    creditTest.hidden = true;
    get('riskPercent').textContent = chance+'%';
    button.hidden = true;
    if (!comparison) {
      updateSwitch(side,null);
      panel.textContent = 'Correct the offer inputs above to compare delivery risk.';
      return;
    }
    const remaining = comparison.maxSlip-offer(side).slip;
    get('riskMonths').max = remaining;
    credit.max = Math.floor(offer(side).price);
    let risk;
    try {
      risk = comparison.deliveryRisk(side,get('riskMonths').valueAsNumber,chance,
        credit.valueAsNumber,get('creditTiming').value);
    } catch (err) {
      updateSwitch(side,null);
      panel.textContent = err.message;
      return;
    }
    updateSwitch(side,risk);
    const {planned,late,other,expected,gap,leader,flip,paidMonth,payout,requiredCredit} = risk;
    if (requiredCredit!==null && requiredCredit!==credit.valueAsNumber) {
      creditTest.hidden = false;
      creditTest.textContent = 'Try '+usd(requiredCredit)+' per server';
      creditTest.onclick = ()=>{
        credit.value = requiredCredit;
        updateRisk();
      };
    }
    const row = (label,key)=>`<tr><th scope="row">${label}</th><td>${usd(planned[key])}</td><td>${usd(late[key])}</td><td>${usd(expected[key])}</td></tr>`;
    const status = r=>r.feasible?'Pass':'Fail';
    panel.innerHTML = `
      <div class="label">Expected project NPV · ${chance}% chance of delay</div>
      <h2>${leader?'Offer '+leader+' leads by '+usd(Math.abs(gap),Math.abs(gap)<100?2:0):'The offers tie to the cent'}</h2>
      <p>${!comparison.lead?'The original offers tie on NPV.':flip?'The NPV lead first changes at '+flip+'% in whole percentage steps.':'The NPV lead never switches at any whole percentage.'}</p>
      <table>
        <caption>Offer ${side} · first rent in month ${planned.q.delay+1} or ${late.q.delay+1}</caption>
        <thead><tr><th>USD</th><th>Planned</th><th>Late</th><th>Expected</th></tr></thead>
        <tbody>${row('End cash','cash')}${row('Profit','profit')}${row('NPV','npv')}
          <tr><th scope="row">Cash & IT capacity</th><td>${status(planned)}</td><td>${status(late)}</td><td>—</td></tr>
        </tbody>
      </table>
      <p>The other offer stays at ${usd(other.npv)} NPV. Expected values weight each outcome by its chance. Check funding in each case separately.</p>
      <div class="creditEffect">
        <h3>If offer ${side} is late</h3>
        <p>${requiredCredit===null?'No whole-dollar credit up to the net price can put this offer ahead on NPV.':
          requiredCredit===0?'This offer already leads on NPV without a credit.':
          'To lead on NPV, this offer needs at least <strong>'+usd(requiredCredit)+' per server</strong> in whole dollars at the end of month '+paidMonth+'.'}</p>
        <p>${payout?usd(payout)+' arrives in month '+paidMonth+' as pre-tax income. ':''}Minimum cash in the late case is ${usd(late.lowest)}.</p>
      </div>
      ${[planned,late,other].every(r=>r.feasible)?'':'<p class="warn">At least one scenario fails the cash or IT capacity check.</p>'}`;
    if (flip) {
      button.hidden = false;
      button.textContent = 'Try '+flip+'% chance of delay';
      button.onclick = ()=>{
        get('riskChance').value = flip;
        updateRisk();
      };
    }
  }
  function update() {
    for (const side of ['A','B']) {
      const delayKey = get('bidNetwork').value+'Delay';
      Object.assign(get(side+'deposit'),{step:1,max:100});
      Object.assign(get(side+'slip'),{step:1,max:byId(delayKey).max-defaults[delayKey]});
      const freight = get(side+'freight');
      const included = get(side+'included').checked;
      if (included && !freight.disabled) {
        freight.dataset.separate = freight.value;
        freight.value = '0';
      } else if (!included && freight.disabled) freight.value = freight.dataset.separate;
      freight.disabled = included;
    }
    const result = get('bidResult'), error = get('bidError');
    try {
      comparison = compareProcurement(E,B,get('bidNetwork').value,get('bidService').value,offer('A'),offer('B'));
    } catch (err) {
      comparison = null;
      updateRisk();
      result.replaceChildren();
      error.hidden = false;
      error.textContent = err.message;
      return;
    }
    error.hidden = true;
    updateRisk();
    const {first,second,change,lead,reversal,maxSlip,perNode,perMonth,siteStep,supportStep} = comparison;
    const balance = r=>r.q.balance ?? 0;
    const managed = r=>r.rows.find(row=>row.stage==='Managed')?.m;
    const test = (id,step,caption)=>`<button class="alt" id="test${id}">Test +${usd(step)} ${caption}</button>`;
    const metric = (title,a,b)=>`<tr><th scope="row">${title}</th><td>${a}</td><td>${b}</td></tr>`;
    const moneyRow = (title,read)=>metric(title,usd(read(first)),usd(read(second)));
    const status = r=>r.feasible?'Pass':'Fail';
    const target = r=>r.npv>=0?'Meets':'Misses';
    result.innerHTML = `
      <div class="bidSummary">
        <div class="label">Project NPV · ${hurdle}% return target</div>
        <h2>${lead?'Offer '+lead+' leads by '+usd(Math.abs(change),Math.abs(change)<100?2:0):'The offers tie to the cent'}</h2>
        ${lead?`<p>The offers tie if you add either of these costs to each server in offer ${lead} (rounded).</p>
        <div class="bidLimits">
          <div><strong>${usd(perNode,2)}</strong>upfront site cost${test('site',siteStep,'once')}</div>
          <div><strong>${usd(perMonth,2)}</strong>monthly support${test('support',supportStep,'monthly')}</div>
        </div>
        <small>Each cost test adds the first whole dollar above the tie to offer ${lead}. Changes accumulate until reset.</small>
        ${reversal?`<p>Offer ${lead} falls behind with ${reversal} more month${reversal===1?'':'s'} of delay.</p>
          <button class="alt" id="testDelay">Test +${reversal} mo on ${lead}</button>`:
          `<p>No reversal within the ${maxSlip}-month extra delay limit for ${lead}.</p>`}`:'<p>Change a cost or timing to see which offer leads.</p>'}
      </div>
      ${!first.feasible||!second.feasible?'<p class="warn">Check minimum cash and reserved IT capacity. A higher NPV alone cannot fund the project.</p>':''}
      <div class="card">
        <h3>Whole project · USD</h3>
        <table><thead><tr><th>36 months</th><th>Offer A</th><th>Offer B</th></tr></thead><tbody>
          ${moneyRow('Total capital',r=>r.q.capex)}
          ${moneyRow('Due at order',r=>r.q.capex-balance(r))}
          ${moneyRow('Month 1 balance',balance)}
          ${metric('First rent','Month '+(first.q.delay+1),'Month '+(second.q.delay+1))}
          ${managed(first)?metric('Managed start','Month '+managed(first),'Month '+managed(second)):''}
          ${moneyRow('Minimum cash',r=>r.lowest)}
          ${moneyRow('End cash',r=>r.cash)}
          ${moneyRow('Pre-tax profit',r=>r.profit)}
          ${moneyRow('Project NPV',r=>r.npv)}
          ${metric('Return target',target(first),target(second))}
          ${metric('Cash & IT capacity',status(first),status(second))}
        </tbody></table>
      </div>`;
    if (lead) {
      if (reversal) get('testDelay').onclick = ()=>{
        get(lead+'slip').valueAsNumber += reversal;
        update();
        result.focus({preventScroll:true});
      };
      for (const [id,step] of [['site',siteStep],['support',supportStep]]) {
        const input = get(lead+id);
        const cost = id==='site'?'fit':'other';
        get('test'+id).disabled = defaults[cost]+(input.valueAsNumber+step)*nodes>byId(cost).max;
        get('test'+id).onclick = ()=>{
          input.value = (input.valueAsNumber+step).toFixed(2);
          update();
          get('bidResult').focus({preventScroll:true});
        };
      }
    }
  }
  get('restoreBids').onclick = showProcurement;
  get('bidResult').tabIndex = -1;
  get('buy').oninput = update;
  get('deliveryRisk').oninput = updateRisk;
  update();
}
