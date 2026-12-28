// An unsaved comparison of day-one contracts. Only the design check uses
// the peak. The shared ledger still takes the average for every hour.
const CapacityPlanner=(()=>{
  function example(base,peak=null){
    const offer=capacity=>({capacity,colo:base.colo,energy:base.energy,pue:base.pue});
    return {average:base.extra,peak,offers:[offer(550),offer(560)]};
  }

  function calculate(engine,book,{average,peak},{capacity,colo,energy,pue}){
    // The form represents a blank as null. Never coerce it to zero.
    const p=engine.params(book,{extra:average,capacity});
    if(peak!==null){
      engine.params(book,{extra:peak});
      if(peak<average)throw Error('Peak must be at least the average other IT load.');
    }
    const servers=p.nodes*p.power;
    const design=engine.itCapacity({...p,extra:peak??average});
    const status=!design.fits?'short':peak===null?'unknown':'fits';
    const result={servers,capacity,limit:capacity-servers,status,
      demand:peak===null?null:Number(design.exact),
      margin:peak===null?null:capacity-Number(design.exact),financial:null};
    if([colo,energy,pue].includes(null))return result;
    const terms=engine.params(book,{extra:average,capacity,colo,energy,pue});
    const r=engine.project(terms,'sx');
    // r.feasible also checks the legacy average-based capacity requirement.
    // Report funding separately even if the design cannot be accommodated.
    const live=r.rows[r.q.delay];
    const electricity=r.rows.reduce((sum,m)=>sum+m.energy,0);
    result.financial={rent:r.q.rent,electricity,total:r.q.rent*engine.months+electricity,
      liveIT:live.kw/pue,liveSite:live.kw,cash:r.cash,profit:r.profit,npv:r.npv,
      lowest:r.lowest,funded:r.q.cash>=0&&r.lowest>=-0.00001};
    return result;
  }

  function show(){
    const base=E.params(B);
    const power=n=>n.toLocaleString('en-US',{maximumFractionDigits:3})+' kW';
    const money=n=>usd(Math.abs(n)<.005?0:n,2);
    const field=(key,label,value,min,max,step)=>`<label>${label}
      <input name="${key}" type="number" value="${value??''}" min="${min}" max="${max}" step="${step}"
        ${key==='peak'?'':'required'} autocomplete="off" placeholder="Unknown"></label>`;
    const panel=(offer,i)=>`<section class="card" aria-label="Reservation ${i}" data-offer="${i}">
      <h2>Reservation ${i}</h2>
      <div class="cpFields">
        ${field('capacity','Reserved IT (kW)',offer.capacity,1,10000,.001)}
        ${field('colo','Rent ($/kW-month)',offer.colo,0,1e9,.01)}
        ${field('energy','Electricity ($/kWh)',offer.energy,0,5,.000001)}
        ${field('pue','Facility overhead (PUE)',offer.pue,1,3,.001)}
      </div>
      <div class="cpResult" aria-live="polite"></div>
    </section>`;
    root.innerHTML=`<div id="cp">
      <div class="head">
        <div class="line"><span class="label">32 servers · 36 months · USD</span><a href="#sim">Back to simulator →</a></div>
        <h1>Compare IT reservations</h1>
        <p>How much room will you have for networking, storage and management after allowing ${power(base.nodes*base.power)} for servers? Compare two contracts starting at order. Each rate applies to the full reservation.</p>
      </div>
      <div class="actions" id="cpActions">
        <button data-preset="reset">Reset examples</button>
        <button class="alt" data-preset="peak">Try an 80 kW peak</button>
        <button class="alt" data-preset="large">Compare 550 vs 1,000 kW</button>
      </div>
      <small>Examples replace both offers. All inputs are illustrative and unsaved. Your simulator stays unchanged.</small>
      <div id="cpShared" class="card"></div>
      <div id="cpOffers"></div>
      <section id="cpDifference" aria-live="polite"></section>
      ${fold('How do capacity and electricity differ?',`
        <p>Each of ${base.nodes} servers needs ${base.power} kW at design load. For the capacity check, add your other IT peak assuming it coincides with full server demand. Zero headroom leaves no reserve. Verify rack power, cooling, redundancy and provider terms separately.</p>
        <p>The electricity bill uses average load. Servers idle at ${base.idle}% during commissioning and follow the catalog utilization assumption of ${base.fill}% after launch. Other IT draws its average every hour. Power usage effectiveness (PUE) multiplies IT energy once to account for facility overhead.</p>
        <p>Rent and energy are paid at month-end, including ${base.sxDelay} commissioning months. No automatic expansion, midterm changes or one-time upgrade charges. A higher rate for the larger contract applies to every reserved kW.</p>`)}
      ${fold('What is included in the forecast?',`
        <p>Both offers use the catalog Spectrum-X wholesale example from <a href="#market">snapshot ${esc(B.version)}</a>. Simulator edits and Ethernet quotes stay separate. Net present value (NPV) discounts unlevered project cash flows at ${base.hurdle}% effective annual.</p>
        <p>The cash check uses ${usd(base.budget)} of catalog equity and ${base.debt}% debt financing. It checks available cash after the order and every month-end. A positive balance cannot establish site suitability. Financial results assume service can start on schedule even when capacity is short or unknown.</p>`)}
    </div>`;
    const shared=root.querySelector('#cpShared'),offers=root.querySelector('#cpOffers');
    const summary=root.querySelector('#cpDifference');
    function reset(which){
      const v=example(base,which==='peak'?80:null);
      if(which==='large')v.offers[1].capacity=base.capacity;
      shared.innerHTML=`<div><h3>Other IT load</h3>
        <p>Use the average for electricity and the simultaneous peak for capacity. Leave an unknown peak blank.</p></div>
        <div class="cpFields">${field('average','Average (kW)',v.average,0,2000,.001)}
          ${field('peak','Peak (kW, optional)',v.peak,0,2000,.001)}</div>
        <small>Use $0/kWh for electricity included in rent. Enter each provider’s power usage effectiveness (PUE) and metered rate below.</small>`;
      offers.innerHTML=panel(v.offers[0],'A')+panel(v.offers[1],'B');
      update();
    }
    function read(node){
      const values={};
      for(const input of node.querySelectorAll('input')){
        const blank=input.value===''&&!input.validity.badInput;
        input.setAttribute('aria-invalid',String(!input.validity.valid));
        if(!blank&&!input.validity.valid)throw Error(input.closest('label').textContent.trim()+'. '+input.validationMessage);
        values[input.name]=blank?null:input.valueAsNumber;
      }
      return values;
    }
    function result(x,scale){
      const f=x.financial;
      const label=x.status==='unknown'?'Peak unknown':x.margin===null?'Short even with other IT at average':
        x.status==='short'?power(-x.margin)+' short':x.margin===0?'Exact fit · no reserve':power(x.margin)+' headroom';
      const bar=(value,kind)=>`<span class="${kind}" style="width:${100*value/scale}%"></span>`;
      const required=x.demand??x.servers;
      const shortfall=Math.max(0,required-x.capacity);
      return `<h3 class="${x.status==='short'?'down':x.status==='fits'?'up':''}">${label}</h3>
        <div class="cpTrack" aria-hidden="true">${bar(Math.min(x.servers,x.capacity),'cpServers')}${bar(Math.max(0,x.limit),'cpOther')}${bar(shortfall,'cpShort')}</div>
        <small>${x.limit<0?'Servers alone exceed the reservation by '+power(-x.limit):power(x.servers)+' for servers · '+power(x.limit)+' available for other IT'}</small>
        ${row('Total design demand',x.demand===null?'Unknown':power(x.demand))}
        ${f?row('Monthly reservation',money(f.rent))+row('36-month electricity',money(f.electricity))+
        row('Rent + electricity',money(f.total))+
        row('Catalog cash check',f.funded?'Pass':'Shortfall',f.funded?'up':'down'):
        '<p>Complete the quote to see costs and cash.</p>'}`;
    }
    function update(){
      const results=[...offers.children].map(node=>{
        try{
          const load=read(shared),quote=read(node);
          if(load.average===null)throw Error('Enter average other IT load.');
          if(quote.capacity===null)throw Error('Enter reserved IT capacity.');
          return calculate(E,B,load,quote);
        }catch(error){
          node.querySelector('.cpResult').textContent=error.message;
          return null;
        }
      });
      const scale=Math.max(...results.map(x=>x?Math.max(x.capacity,x.demand??x.servers):0));
      results.forEach((x,i)=>{
        if(x)offers.children[i].querySelector('.cpResult').innerHTML=result(x,scale);
      });
      const [a,b]=results.map(x=>x?.financial);
      if(!a||!b){
        summary.textContent='Complete both quotes to compare costs.';
        return;
      }
      const delta=b.total-a.total;
      const title=Math.abs(delta)<.005?'Equal rent and electricity costs':
        'B costs '+money(Math.abs(delta))+(delta>0?' more':' less')+' over 36 months';
      const warning=results.some(x=>x.status==='short')?'At least one reservation is too small.':
        results.some(x=>x.status==='unknown')?'Enter the peak to check whether the reservations fit.':'Both meet the entered IT demand. Check rack power and cooling separately.';
      const metrics=[
        ['First live month · average IT load','liveIT',power],['Average facility load that month','liveSite',power],
        ['Monthly reservation','rent'],['Electricity over 36 months','electricity'],['Rent + electricity','total'],
        ['Minimum cash','lowest'],['Ending cash','cash'],['Pre-tax profit','profit'],['Project NPV','npv']
      ];
      const rows=metrics.map(([label,key,format=money])=>
        [label,format(a[key]),format(b[key]),format(b[key]-a[key])]);
      summary.innerHTML=`<div class="label">Rent and electricity · B versus A</div>
        <p>${warning} Forecasts assume both sites can operate.${a.funded&&b.funded?'':' Check the minimum cash shortfall before proceeding.'}</p>
        <h2>${title}</h2>
        <div class="scroll" tabindex="0" role="region" aria-label="Conditional financial comparison">
          <table><caption>Conditional project forecasts · USD unless shown</caption>
          <thead><tr><th scope="col">Measure</th><th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th></tr></thead>
          <tbody>${rows.map(([label,left,right,diff])=>`<tr><th scope="row">${label}</th><td>${left}</td><td>${right}</td><td>${diff}</td></tr>`).join('')}</tbody></table>
        </div>
        <div class="cpMobile">${rows.map(([label,left,right,diff])=>`
          <h3>${label}</h3>
          <dl><dt>A</dt><dd>${left}</dd><dt>B</dt><dd>${right}</dd>
          <dt>B − A</dt><dd>${diff}</dd></dl>`).join('')}</div>`;
    }
    root.querySelector('#cpActions').onclick=e=>{
      const which=e.target.dataset.preset;
      if(which)reset(which);
    };
    shared.oninput=offers.oninput=update;
    reset('reset');
  }
  return {example,calculate,show};
})();
if(typeof module!=='undefined')module.exports=CapacityPlanner;
