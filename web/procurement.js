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
      q.enough = q.cash>=0 && params.capacity>=q.peak;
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
    return {planned,late,other,expected,gap,leader,flip,paidMonth,payout,requiredCredit};
  }
  return {first,second,change,lead,reversal,maxSlip,deliveryRisk,perNode,perMonth:perNode/annuity,
    siteStep:step(1),supportStep:step(annuity)};
}
if (typeof module!=='undefined') module.exports = {compareProcurement};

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
    <h1>Which server offer costs less?</h1>
    <p>See when a later launch or higher costs erase a price advantage over ${E.months} months.</p>
  </div>
  <section id="buy">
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
      <p class="sub">Use only costs outside the net price and existing project budget. Included delivery adds $0. Values stay on this page and leave your simulator unchanged.</p>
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
  <section class="card" id="deliveryRisk">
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
  function updateRisk() {
    const side = get('riskSide').value, chance = get('riskChance').valueAsNumber;
    const panel = get('riskResult'), button = get('riskTest');
    const creditTest = get('creditTest'), credit = get('lateCredit');
    creditTest.hidden = true;
    get('riskPercent').textContent = chance+'%';
    button.hidden = true;
    if (!comparison) {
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
      panel.textContent = err.message;
      return;
    }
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
          <tr><th scope="row">Cash & power</th><td>${status(planned)}</td><td>${status(late)}</td><td>—</td></tr>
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
      ${[planned,late,other].every(r=>r.feasible)?'':'<p class="warn">At least one scenario fails the cash or power check.</p>'}`;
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
      ${!first.feasible||!second.feasible?'<p class="warn">Check minimum cash and power capacity. A higher NPV alone cannot fund the project.</p>':''}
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
          ${metric('Cash & power',status(first),status(second))}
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
