// Offers are net. Only the invoice price enters the parts and resale bases.
// Additional site work is capitalized and support starts in month one.
function compareProcurement(engine,book,fabric,service,a,b) {
  const defaults = engine.params(book);
  const {nodes,hurdle} = defaults;
  function evaluate({price,included,freight,site,support}) {
    const delivery = included ? 0 : freight;
    if (typeof included!=='boolean' || [price,delivery,site,support].some(x=>
      !Number.isFinite(x) || x<0 || Number(x.toFixed(2))!==x)) {
      throw Error('Enter nonnegative dollar amounts with up to two decimal places.');
    }
    const params = engine.params(book,{
      server:price,discount:0,freight:delivery,
      fit:defaults.fit+site*nodes,
      other:defaults.other+support*nodes
    });
    return engine.project(params,fabric,service,params[fabric+'Delay']+1);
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
  return {first,second,change,lead,perNode,perMonth:perNode/annuity,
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
    <p>Test how much extra delivery, installation or support would erase a price advantage over ${E.months} months.</p>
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
  <section class="card bidSource">
    <h2>What the example assumes</h2>
    <p>A starts with catalog ${esc(B.version)}. B tests a public order price for <b>16 servers</b> at the modeled ${nodes}-server scale. The order included carriage and a three-year parts warranty. US import costs were excluded. The same price, network adapters and support at this scale remain unverified.</p>
    <a href="https://www.sec.gov/Archives/edgar/data/2109869/000182912626012120/exascalelabs_ex10-1.htm">November 2026 order ↗</a> ·
    <a href="https://www.sec.gov/Archives/edgar/data/2109869/000182912626012120/exascalelabs_ex10-3.htm">Delivery and warranty terms ↗</a>
    <details><summary>How the comparison works</summary>
    <p>All capital is paid upfront. The actual order used staged payments. Enter any incremental duties or installation under extra site costs. Net server prices receive no further discount. The annual parts allowance is ${defaults.parts}% of each net price, even with a warranty. Additional support runs from month 1 through ${E.months}.</p>
    <p>Both offers use catalog demand, launch timing, financing and resale. Managed service investment follows the first wholesale payment. Project NPV discounts unlevered cash at ${hurdle}% effective annual. Divide the NPV difference by ${nodes} for the one-time cost per server that ties the offers. For monthly support, divide again by the sum of the monthly discount factors.</p></details>
  </section>
  <div class="actions"><a href="#market">Return to market data</a><a class="alt" href="#sim">Open simulator</a></div>`;
  const get = id=>document.getElementById(id);
  const offer = side=>({
    price:get(side+'price').valueAsNumber, included:get(side+'included').checked,
    freight:get(side+'freight').valueAsNumber, site:get(side+'site').valueAsNumber,
    support:get(side+'support').valueAsNumber
  });
  function update() {
    for (const side of ['A','B']) {
      const freight = get(side+'freight');
      const included = get(side+'included').checked;
      if (included && !freight.disabled) {
        freight.dataset.separate = freight.value;
        freight.value = '0';
      } else if (!included && freight.disabled) freight.value = freight.dataset.separate;
      freight.disabled = included;
    }
    const result = get('bidResult'), error = get('bidError');
    let comparison;
    try {
      comparison = compareProcurement(E,B,get('bidNetwork').value,get('bidService').value,offer('A'),offer('B'));
    } catch (err) {
      result.replaceChildren();
      error.hidden = false;
      error.textContent = err.message;
      return;
    }
    error.hidden = true;
    const {first,second,change,lead,perNode,perMonth,siteStep,supportStep} = comparison;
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
          <div><strong>${usd(perNode,2)}</strong>upfront${test('site',siteStep,'once')}</div>
          <div><strong>${usd(perMonth,2)}</strong>per month${test('support',supportStep,'monthly')}</div>
        </div>
        <small>Each test adds the first whole dollar above the tie to offer ${lead}. Changes accumulate until reset.</small>`:'<p>Change a cost to see which offer leads.</p>'}
      </div>
      ${!first.feasible||!second.feasible?'<p class="warn">Check minimum cash and power capacity. A higher NPV alone cannot fund the project.</p>':''}
      <div class="card">
        <h3>Whole project · USD</h3>
        <table><thead><tr><th>36 months</th><th>Offer A</th><th>Offer B</th></tr></thead><tbody>
          ${moneyRow('Initial capital',r=>r.q.capex)}
          ${moneyRow('Minimum cash',r=>r.lowest)}
          ${moneyRow('End cash',r=>r.cash)}
          ${moneyRow('Pre-tax profit',r=>r.profit)}
          ${moneyRow('Project NPV',r=>r.npv)}
          ${metric('Return target',target(first),target(second))}
          ${metric('Cash & power',status(first),status(second))}
        </tbody></table>
      </div>`;
    if (lead) {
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
  update();
}
