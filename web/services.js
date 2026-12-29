// Read-only view of the same fleet and decision month as scripts/service-choice.js.
function compareServices(E, book, fabric, rate, share, gap, energy, ramp=null) {
  if (ramp && (gap || !Number.isFinite(ramp.opening) || ramp.opening<0 || ramp.opening>share ||
      !Number.isInteger(ramp.months) || ramp.months<1 || ramp.months>12)) throw Error('Check sales ramp');
  const p = E.params(book, {premium:rate, managedFill:share, ...(energy === undefined ? {} : {energy})});
  const decision = p[fabric+'Delay'] + 1;
  const paths = ['wholesale','buy','build'].map((kind, i) => {
    const r = E.project(p, fabric, kind, decision);
    const launch = i ? decision + r.sw.lead + 1 : null;
    let {npv,tco,billed,lowest,received} = r;
    const costs = {
      'Servers less resale': r.q.servers-r.residual,
      'Network': r.q.fabric+p.front,
      'Delivery, fit-out and storage': p.nodes*p.freight+p.fit+p.storage,
      'Facility rent': r.q.rent*E.months,
      'Staff and other operations': (p.staff+p.other)*E.months,
      'Support and repairs': (r.q.support+r.q.repairs)*E.months,
      'Electricity': r.rows.reduce((v,row) => v+row.energy,0),
      'Platform setup': r.sw.fee,
      'Platform operations': r.rows.reduce((v,row) => v+row.software,0)
    };
    // For a fixed fleet age, sales, billed hours and energy are affine in demand.
    // Interpolate between the engine's opening and steady ledgers, including idle power.
    const growth = ramp || (gap && kind==='buy' ? {opening:0,months:1} : null);
    if (launch && growth && growth.opening!==share) {
      const start = E.project({...p,managedFill:growth.opening},fabric,kind,decision);
      let adjustment = 0;
      lowest = r.q.cash;
      for (const row of r.rows) {
        const age = row.m-launch;
        if (age>=0 && age<growth.months) {
          const early = start.rows[row.m-1];
          const weight = 1-age/growth.months;
          const change = (early.net-row.net)*weight;
          const power = (early.energy-row.energy)*weight;
          npv += change/(1+p.hurdle/100)**(row.m/12);
          adjustment += change;
          tco += power;
          costs.Electricity += power;
          received += (early.sales-row.sales)*weight;
          billed += (early.volume-row.volume)*weight;
        }
        lowest = Math.min(lowest,row.cash+adjustment);
      }
    }
    return {
      name:['Wholesale','License','Build'][i], npv, launch, fee:r.sw.fee, monthly:r.sw.monthly,
      costs, billed, received, lowest, tco, cost:billed ? tco/billed : null, feasible:r.q.enough && lowest >= -0.00001
    };
  });
  if (ramp?.campaign) paths.push(earlyBuild(E,p,fabric,decision,ramp,paths[2]));
  return {paths, decision, p};
}

// A scenario overlay. Existing saved decisions describe the full-fleet paths.
// The same absolute managed demand reaches each path at its platform launch.
function phasedServices(E,p,fabric,gap,ramp,terms) {
  const {locked,through,target,batch,support,credit}=terms;
  for(const [value,min,max] of [[locked,0,p.nodes],[through,0,E.months],[target,0,p.nodes],
    [batch,1,p.nodes],[support,0,1000000],[credit,0,100]]) {
    if(!Number.isInteger(value)||value<min||value>max)throw Error('Check migration terms');
  }
  const decision=p[fabric+'Delay']+1;
  const baseline=E.project(p,fabric);
  const nodeHours=p.perNode*E.hours;
  const marginalPower=p.power*(1-p.idle/100)*p.pue*p.energy/p.perNode;
  function run(kind,full=false) {
    const platform=E.platform(p,kind);
    const launch=decision+platform.lead+1;
    const limit=full?p.nodes:target;
    const invest=kind!=='wholesale' && limit>0 && (full||locked<p.nodes||through<E.months);
    const eligible=!full||!locked||through<launch;
    const growth=ramp||(gap&&kind==='buy'?{opening:0,months:1}:null);
    let migrated=0,firstPayment=null,received=0,billed=0,managedSales=0,retained=0;
    let costs=baseline.q.capex,cash=baseline.q.cash,lowest=cash,npv=-costs,pvUnits=0;
    const rows=baseline.rows.map(w=>{
      const age=w.m-launch;
      const released=w.m<=through?p.nodes-locked:p.nodes;
      if(invest && age>=0)migrated=full?p.nodes:Math.min(limit,released,migrated+batch);
      const wholesaleNodes=p.nodes-migrated;
      const fraction=wholesaleNodes/p.nodes;
      const share=growth && age>=0 && age<growth.months ?
        growth.opening+(p.managedFill-growth.opening)*age/growth.months:p.managedFill;
      const demand=kind==='wholesale'||age<0?0:nodeHours*p.nodes*share/100;
      const managedHours=Math.min(demand,migrated*nodeHours);
      const factor=(1-p.decay/100)**Math.max(0,Math.floor((w.m-baseline.q.delay-1)/12));
      const managed=managedHours*p.premium*factor;
      const credits=managed*credit/100;
      const rent=w.sales*fraction;
      const displaced=(w.sales-w.volume*marginalPower)*(1-fraction);
      const electricity=w.energy+(managedHours-w.volume*(1-fraction))*marginalPower;
      const setup=invest && w.m===decision?platform.fee:0;
      const fees=invest && age>=0?platform.monthly:0;
      const extra=invest && age>=0?support:0;
      const op=w.op-w.energy+electricity+fees+extra;
      const sales=rent+managed-credits;
      const discount=(1+p.hurdle/100)**(-w.m/12);
      cash+=sales-op-setup-w.int-w.principal+w.sale;
      lowest=Math.min(lowest,cash);
      npv+=(sales-op-setup+w.sale)*discount;
      pvUnits+=managedHours*factor*(1-credit/100)*discount;
      costs+=op+setup-w.sale;
      billed+=w.volume*fraction+managedHours;
      received+=sales;
      managedSales+=managed;
      retained+=rent;
      if(firstPayment===null && managed>credits)firstPayment=w.m;
      return {m:w.m,released,wholesaleNodes,migrated,demand,managedHours,rent,managed,credits,
        displaced,electricity,setup,fees,extra,sales,cash};
    });
    // Rates change receipts only. Find the first whole cent beating wholesale.
    const floor=pvUnits>0 ? Math.max(0,Math.floor(100*(p.premium+(baseline.npv-npv)/pvUnits)+1e-7)+1)/100 : null;
    return {kind,full,launch:invest?launch:null,eligible,invest,firstPayment,managedSales,retained,
      pvUnits,billed,received,lowest,npv,rows,cost:billed?costs/billed:null,tco:costs,floor,
      feasible:baseline.q.enough && lowest>=-1e-5};
  }
  const paths=[run('wholesale'),run('buy'),run('build'),run('buy',true),run('build',true)];
  const funded=paths.filter(x=>x.eligible&&x.feasible&&(x.invest||x.kind==='wholesale'));
  const best=Math.max(...funded.map(x=>x.npv));
  // Incremental receipts are linear in launch price while demand is fixed.
  const [license,build]=paths.slice(1,3);
  const difference=license.pvUnits-build.pvUnits;
  const tieRate=difference===0?null:p.premium+(build.npv-license.npv)/difference;
  const crossing=tieRate!==null && tieRate>=0 && tieRate<100 ?
    {rate:(Math.floor(tieRate*100+1e-7)+1)/100,above:difference>0?'License':'Build'}:null;
  return {paths,crossing,leaders:funded.filter(x=>best-x.npv<1e-5)};
}


// Holding billed hours fixed makes licensing NPV linear in the base rate.
// Check adjacent prices in the ledger before offering a whole-cent rate.
function licenseFloor(E,book,c) {
  if (!c.share || c.gap || c.ramp || !c.power) return {status:'unsupported'};
  const {min,max} = book.inputs.find(x=>x.id==='premium');
  const p = E.params(book,{managedFill:c.share,energy:c.power.usdPerKWh});
  const run = premium => E.project({...p,premium},c.fabric,'buy',p[c.fabric+'Delay']+1);
  const low = run(min), high = run(max);
  const slope = (high.npv-low.npv)/(max-min);
  if (!(slope>0)) return {status:'unsupported'};
  if (low.npv>0 || high.npv<0) return {status:'range'};
  const exact = min-low.npv/slope;
  // Start one cent below the estimate in case it rounds just past a cent.
  const first = Math.max(Math.ceil(min*100),Math.ceil(exact*100)-1);
  for (let n=first;n<=Math.floor(max*100) && n<=first+2;n++) {
    const result = run(n/100);
    if (result.npv<0) continue;
    if (!result.q.enough || result.lowest < -0.00001) return {status:'funding'};
    const managed = result.rows.filter(row=>row.stage==='Managed');
    const hours = managed.reduce((sum,row)=>sum+row.volume,0);
    const receipts = managed.reduce((sum,row)=>sum+row.sales,0);
    return {status:'ok',exact,rate:n/100,average:receipts/hours};
  }
  return {status:'range'};
}

// Early selling affects only additional build demand during the ramp. At 0%
// conversion we still pay the agreed fee and follow the original sales path.
function earlyShare(ramp,steady,age) {
  const {opening,months,campaign} = ramp;
  const normal = Math.min(age,months);
  const extra = Math.min(age+campaign.months,months)-normal;
  return opening+(steady-opening)*(normal+extra*campaign.conversion/100)/months;
}

function defaultThreshold(E,p) {
  return Math.round(.75*p.nodes*p.perNode*E.hours);
}

function earlyBuild(E,p,fabric,decision,ramp,base) {
  const validator = typeof module !== 'undefined' ? require('./decisions') : ServiceDecisions;
  const {spend,discount:offer} = validator.validateCampaign(ramp.campaign,p,ramp.months,E.hours);
  const exposure = () => ({hours:0,pvHours:0,cashCap:Infinity});
  const scopes = {extra:exposure(),all:exposure()};
  const threshold = offer?.threshold ?? defaultThreshold(E,p);
  const months = [];
  if (offer) scopes.fixed = exposure();
  const selected = scopes[offer?.scope];
  const off = (offer?.cents ?? 0)/100;
  const r = E.project(p,fabric,'build',decision);
  const discount = m => (1+p.hurdle/100)**(m/12);
  let billed=0, received=0, energy=0, npv=-r.q.capex, tco=r.q.capex;
  let cash=r.q.cash, before=cash, after=Infinity, fullLow=cash;
  for (const row of r.rows) {
    const age = row.m-base.launch;
    // Use the original month, including the fleet's price decay, with its revised load.
    const x = age>=0 && age<ramp.months ?
      E.project({...p,managedFill:earlyShare(ramp,p.managedFill,age)},fabric,'build',decision).rows[row.m-1] : row;
    npv += (x.sales-x.op-x.fee+x.sale)/discount(row.m);
    billed += x.volume;
    received += x.sales;
    energy += x.energy;
    tco += x.op+x.fee-x.sale;
    cash += x.net;
    if (row.m<decision) before = Math.min(before,cash);
    else {
      fullLow = Math.min(fullLow,cash-spend);
      // The same cents come off each eligible hour after fleet price decay.
      if (age>=0 && age<ramp.months) {
        const ordinary = ramp.opening+(p.managedFill-ramp.opening)*age/ramp.months;
        const extra = Math.max(0,earlyShare(ramp,p.managedFill,age)-ordinary)*r.q.gpus*E.hours/100;
        scopes.extra.hours += extra;
        scopes.extra.pvHours += extra/discount(row.m);
        if (offer) {
          const eligible = Math.max(0,x.volume-threshold);
          scopes.fixed.hours += eligible;
          scopes.fixed.pvHours += eligible/discount(row.m);
          months.push({month:row.m,billed:x.volume,eligible,rate:x.rate});
        }
        scopes.all.hours += x.volume;
        scopes.all.pvHours += x.volume/discount(row.m);
      }
      // Lost receipts still reduce cash after the offer expires.
      for (const scope of Object.values(scopes)) {
        if (scope.hours>0) scope.cashCap = Math.min(scope.cashCap,(cash-spend)/scope.hours);
      }
      after = Math.min(after,cash-off*(selected?.hours ?? 0));
    }
  }
  const invoice = {scopes,months,threshold,maxCents:validator.maxCents(p,ramp.months),
    fullNPV:npv-spend/discount(decision),funded:r.q.enough && Math.min(before,fullLow)>=-1e-5};
  received -= off*(selected?.hours ?? 0);
  npv -= off*(selected?.pvHours ?? 0);
  const costs = {...base.costs,Electricity:energy,'Early sales':spend};
  const available = r.q.enough && before>=0 ? after : null;
  return {...base,name:'Pre-sell',invoice,costs,billed,received,lowest:Math.min(before,after-spend),tco:tco+spend,cost:(tco+spend)/billed,
    npv:npv-spend/discount(decision), grossNPV:npv, available,
    feasible:available!==null && available>=spend-1e-5};
}

// Limits are in nominal dollars at decision close. The best alternative includes
// building without a campaign, even when that already beats licensing.
function campaignLimits({paths,p,decision}) {
  const alternative = paths.slice(0,3).reduce((a,b)=>a.npv>=b.npv ? a : b);
  const {grossNPV,available} = paths[3];
  const factor = (1+p.hurdle/100)**(decision/12);
  const ranking = (grossNPV-alternative.npv)*factor;
  const target = grossNPV*factor;
  const limit = Math.min(ranking,target,available??-Infinity);
  return {alternative,ranking,target,available,ceiling:limit < -1e-5 ? null : Math.max(0,Math.floor(limit+1e-6))};
}

function discountLimits(outcome,cents) {
  const {alternative} = campaignLimits(outcome);
  const {scopes,maxCents,fullNPV,funded} = outcome.paths[3].invoice;
  const room = fullNPV-Math.max(0,alternative.npv);
  return Object.entries(scopes).map(([scope,{hours,pvHours,cashCap}]) => {
    const cap = Math.min(maxCents,100*cashCap,100*room/pvHours);
    const ceiling = !funded || room < -1e-5 || !hours ? null : Math.max(0,Math.floor(cap+1e-8));
    const npv = fullNPV-cents/100*pvHours;
    return {scope,hours,ceiling,loss:cents/100*hours,npv,margin:npv-alternative.npv};
  });
}

// Raising the threshold can only restore receipts, including cash in later
// months. Replay the same ledger to find the first whole hour that passes.
function minimumThreshold(E,fabric,outcome,ramp) {
  const {p,paths,decision} = outcome;
  const {alternative} = campaignLimits(outcome);
  const {campaign} = ramp;
  const target = Math.max(0,alternative.npv);
  const {invoice} = paths[3];
  if (!invoice.funded || invoice.fullNPV<target) return null;
  let low = 0, high = p.nodes*p.perNode*E.hours;
  while (low<high) {
    const threshold = Math.floor((low+high)/2);
    const discount = {...campaign.discount,scope:'fixed',threshold};
    const candidate = earlyBuild(E,p,fabric,decision,{...ramp,campaign:{...campaign,discount}},paths[2]);
    if (candidate.feasible && candidate.npv>=target) high = threshold;
    else low = threshold+1;
  }
  return low;
}

// Each month crosses its own threshold. Interpolating two discounted NPVs
// would move the crossing, so reprice monthly hours at each whole percentage.
function minimumConversion(E,p,fabric,decision,ramp,base,alternative) {
  const {campaign} = ramp;
  const at = conversion => earlyBuild(E,p,fabric,decision,
    {...ramp,campaign:{...campaign,conversion}},base);
  const zero = at(0), full = at(100);
  const offer = campaign.discount;
  for (let n=0; n<=100; n++) {
    const mix = (a,b) => a+(b-a)*n/100;
    let npv = mix(zero.npv,full.npv);
    if (offer?.scope==='fixed') {
      npv = mix(zero.invoice.fullNPV,full.invoice.fullNPV);
      for (const [i,row] of zero.invoice.months.entries()) {
        const billed = mix(row.billed,full.invoice.months[i].billed);
        const loss = Math.max(0,billed-offer.threshold)*offer.cents/100;
        npv -= loss/(1+p.hurdle/100)**(row.month/12);
      }
    }
    if (npv>=alternative.npv-1e-6) return n;
  }
  return null;
}

// For a fixed rate the monthly model is affine in billed share, including the gap case.
function demandCurve(E, book, fabric, rate, gap, energy, growth=null) {
  // With growth enabled, vary launch demand only, bounded by steady demand.
  const limit = growth ? growth.steady : 100;
  const run = x => compareServices(E,book,fabric,rate,growth ? limit : x,gap,energy,
    growth ? {opening:x,months:growth.months} : null).paths.map(r => r.npv);
  const lo = run(0), hi = run(limit);
  const at = share => lo.map((n,i) => n + (hi[i]-n)*share/(limit || 1));
  const roots = [0,limit];
  for (let i=0; i<lo.length; i++) {
    for (let j=0; j<i; j++) {
      const a = lo[i]-lo[j], b = hi[i]-hi[j];
      if (a*b < 0) roots.push(limit*a/(a-b));
    }
  }
  roots.sort((a,b) => a-b);
  const leaders = [];
  for (let i=1; i<roots.length; i++) {
    if (roots[i] === roots[i-1]) continue;
    const values = at((roots[i]+roots[i-1])/2);
    const best = values.indexOf(Math.max(...values));
    if (best !== leaders.at(-1)?.best) leaders.push({start:roots[i-1],best});
  }
  if (!limit) leaders.push({start:0,best:lo.indexOf(Math.max(...lo))});
  const targets = lo.map((n,i) => n >= 0 ? 0 : hi[i] < 0 ? null : -limit*n/(hi[i]-n));
  return {at, leaders, targets, limit, growth};
}

function powerPoints(editions) {
  return editions.flatMap(({publishedOn,capturedAt,calendar,values}) => values.map(v => ({
    publishedOn, capturedAt, calendar, period:v.period, quality:v.quality, nv:v.nv/100, tx:v.tx/100
  }))).sort((a,b) => b.period.localeCompare(a.period) || b.publishedOn.localeCompare(a.publishedOn));
}

function reviewDate(source) {
  return new Date(Date.parse(source.checked)+source.reviewDays*86400000).toISOString().slice(0,10);
}

// Service paths share the catalog reservation. Electricity prices do not change design demand.
function serviceCheck(path,fits) {
  if (path.feasible) return 'Pass';
  if (fits) return 'Cash shortfall';
  return path.lowest < -1e-5 ? 'Cash and IT capacity shortfalls' : 'IT capacity shortfall';
}

if (typeof module !== 'undefined') module.exports = {serviceCheck,phasedServices,licenseFloor,minimumThreshold,minimumConversion,discountLimits,campaignLimits,earlyShare,compareServices,demandCurve,powerPoints,reviewDate};
if (typeof document !== 'undefined') {
  const E = Economics;
  const byId = id => document.getElementById(id);
  const fill = byId('fill'), price = byId('rate'), fabric = byId('fabric'), gap = byId('gap');
  const gradual = byId('gradual'), opening = byId('opening'), duration = byId('duration');
  const defaults = E.params(CATALOG);
  const design = E.itCapacity(defaults);
  const check = path => serviceCheck(path,design.fits);
  const early = byId('early'), ahead = byId('ahead'), convert = byId('conversion'), spend = byId('spend');
  const rebate = byId('rebate'), off = byId('off');
  const threshold = byId('threshold'), capacity = defaults.nodes*defaults.perNode*E.hours;
  threshold.max = capacity;
  const hoursText = n => Math.round(n).toLocaleString('en-US');
  let scope = 'extra';
  threshold.oninput = () => { scope = 'fixed'; update(); };
  for (const key of ['extra','fixed','all']) byId(key).onclick = () => { scope = key; update(); };
  ahead.max = defaults.buildTime-defaults.buyTime;
  spend.max = defaults.budget;
  const money = (n,d=0) => (n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
  const millions = n => Math.abs(n)<100000 ? money(n) : money(n/1e6,2)+'M';
  const signed = n => (n>0?'+':'')+millions(n);
  const label = (id,s) => { byId(id).textContent = s; };
  const graph = byId('chart');
  let draw = () => {};

  function chart(curve, share) {
    const w = graph.clientWidth, h = graph.clientHeight;
    if (!w || !h) return;
    // Zoom around the crossovers while always keeping the selected point visible.
    const end = curve.limit;
    if (!end) {
      graph.textContent = 'With steady demand at zero, only a 0% opening is possible.';
      return;
    }
    const start = curve.growth ? 0 : Math.max(0, Math.min(60, Math.floor(share/10)*10,
      ...curve.leaders.slice(1).map(l=>Math.floor((l.start-5)/10)*10)));
    const left = 53, right = w-20, top = 30, bottom = h-25;
    const bounds = [0,...curve.at(start),...curve.at(end)].map(v => v/1e6);
    const step = [1,2,3,4,5,10,20,25,50,100,200].find(n => n >= (Math.max(...bounds)-Math.min(...bounds))/5);
    const min = Math.floor(Math.min(...bounds)/step)*step;
    const max = Math.ceil(Math.max(...bounds)/step)*step;
    const x = s => left+(right-left)*(s-start)/(end-start);
    const y = v => bottom-(bottom-top)*(v/1e6-min)/(max-min);
    let svg = '';
    for (let n=min; n<=max; n+=step) {
      const py = y(n*1e6);
      svg += `<path d="M${left} ${py}H${right}" stroke="${n?'#dce4ee':'#889cb7'}"/>
        <text x="${left-8}" y="${py+4}" text-anchor="end">${n ? money(n)+'M' : '$0'}</text>`;
    }
    const tick = [1,2,5,10,20,25,50].find(n=>n>=(end-start)/(w<410?4:8));
    const ticks = [start];
    for (let n=start+tick; n<=end-0.65*tick; n+=tick) ticks.push(n);
    ticks.push(end);
    for (const n of ticks) {
      svg += `<text x="${x(n)}" y="${h-6}" text-anchor="middle">${n}%</text>`;
    }
    const px = x(share);
    const mark = Math.min(px,w-24);
    svg += `<path d="M${px} 24V${bottom}" stroke="#304668" stroke-dasharray="3 3"/>
      <rect x="${mark-22}" y="1" width="44" height="21" rx="5" fill="#0c2142"/>
      <text x="${mark}" y="16" text-anchor="middle" fill="white">${share}%</text>`;
    curve.at(share).forEach((value,i) => {
      const color = ['var(--gray)','var(--blue)','var(--green)'][i];
      svg += `<path d="M${left} ${y(curve.at(start)[i])}L${right} ${y(curve.at(end)[i])}" stroke="${color}" stroke-width="3" ${i?'':'stroke-dasharray="6 4"'}/>
        <circle cx="${px}" cy="${y(value)}" r="5" fill="${color}" stroke="white" stroke-width="2"/>`;
    });
    graph.innerHTML = `<svg aria-hidden="true" viewBox="0 0 ${w} ${h}">${svg}</svg>`;
  }

  const region = byId('region'), edition = byId('edition');
  const points = powerPoints(EDITIONS);
  edition.add(new Option('Catalog default',''));
  points.forEach((v,i) => edition.add(new Option(v.period+' · '+v.quality+' · '+v.publishedOn,i)));
  const cents = n => (n*100).toFixed(2)+'¢/kWh';

  function evidence() {
    const today = new Date().toISOString().slice(0,10);
    label('status','Catalog '+CATALOG.version+' · Review dates evaluated on '+today+' UTC. These are the published inputs. Changing the scenario does not verify an assumption or refresh its sources.');
    const root = byId('sources');
    root.replaceChildren();
    for (const id of ['premium','managedFill','reserved','fill','energy','wage','license','buildTime']) {
      const field = CATALOG.inputs.find(x => x.id === id);
      const card = document.createElement('div');
      const title = document.createElement('b');
      title.textContent = field.label+' · '+field.value+' '+field.unit;
      const method = document.createElement('p');
      method.textContent = field.kind+' · '+field.method;
      card.append(title,method);
      if (!field.sources.length) card.append('No external source recorded.');
      for (const key of field.sources) {
        const s = CATALOG.sources[key], due = reviewDate(s);
        const link = document.createElement('a');
        link.href = s.url;
        link.textContent = s.label;
        card.append(link, 'Checked '+s.checked+' · '+(due <= today ? 'Review due since ' : 'Next review ')+due);
      }
      root.append(card);
    }
  }
  byId('restore').onclick = () => { region.value = ''; edition.value = ''; update(); };
  for (const [id,quality] of [['prelim','preliminary'],['final','final']]) {
    const index = points.findIndex(v=>v.period==='2025-09' && v.quality===quality);
    byId(id).hidden = index < 0;
    byId(id).onclick = () => { if (!region.value) region.value = 'nv'; edition.value = String(index); update(); };
  }
  region.oninput = () => {
    if (!region.value) edition.value = '';
    else if (!edition.value) edition.value = '0';
    update();
  };
  edition.oninput = () => {
    if (!edition.value) region.value = '';
    else if (!region.value) region.value = 'nv';
    update();
  };

  const library = ServiceDecisions.library(E,CATALOG,ENGINE,points);
  const menu = byId('saved');
  const records = [];
  let baseline, current, origin;
  const note = s => label('message',s);
  const stateName = {nv:'Nevada',tx:'Texas'};
  const describePower = c => c.power ?
    stateName[c.power.region]+' '+c.power.period+' '+c.power.quality+' · '+c.power.issued+' · '+cents(c.power.usdPerKWh) :
    'Catalog electricity · '+cents(defaults.energy);
  const growthLabel = c => c.ramp ? c.ramp.opening+'% at launch, '+c.ramp.months+' months to steady sales' : 'instant sales';
  const campaignLabel = c => {
    const a = c.ramp?.campaign;
    if (!a) return 'No pre-sales';
    const terms = 'Pre-sell '+a.months+' mo · '+a.conversion+'% conversion · '+money(a.spend);
    if (!a.discount) return terms;
    const {scope,cents,threshold} = a.discount;
    const basis = scope==='fixed' ? 'hours above '+hoursText(threshold)+' per month' :
      scope==='extra' ? 'extra hours' : 'all ramp hours';
    const comparison = scope!=='fixed' && threshold!==undefined ?
      ' · Comparison threshold only · '+hoursText(threshold)+' h/month' : '';
    return terms+' · '+cents+'¢ off '+basis+comparison;
  };
  const describe = c => E.fabrics[c.fabric].name+' · '+money(c.rate,2)+'/GPU-hour · '+c.share+'% billed · '+
    (c.gap?'license gap':growthLabel(c))+' · '+(c.ramp?.campaign ? campaignLabel(c)+' · ' : '')+describePower(c);
  const lead = paths => paths.reduce((a,b)=>a.npv>=b.npv ? a : b);
  const amount = n => (n>0?'+':'')+money(n,n!==0 && Math.abs(n)<1 ? 2 : 0);

  function comparisonEvidence(fields) {
    const power = byId('powerEvidence'), sales = byId('salesEvidence');
    power.replaceChildren();
    sales.replaceChildren();
    function entry(root,side,value) {
      const row = document.createElement('div');
      const title = document.createElement('b');
      title.textContent = side;
      row.append(title,value);
      root.append(row);
      return row;
    }
    function electricity(c,side) {
      const row = entry(power,side,c.power ?
        stateName[c.power.region]+' · '+c.power.period+' '+c.power.quality+' · '+cents(c.power.usdPerKWh) :
        describePower(c));
      const link = document.createElement('a');
      const dates = document.createElement('small');
      if (c.power) {
        // Look up the exact archived issue. Never use a URL from an imported file.
        const point = library.locate(c.power);
        link.href = point.calendar;
        link.textContent = 'EIA issue published '+point.publishedOn;
        dates.textContent = 'Archive captured '+point.capturedAt.slice(0,10)+' UTC';
      } else {
        const source = CATALOG.sources.energy;
        link.href = source.url;
        link.textContent = source.label;
        dates.textContent = CATALOG.inputs.find(x=>x.id==='energy').method+' Checked '+source.checked+'.';
      }
      row.append(link,dates);
    }
    function terms(c,side) {
      const row = entry(sales,side,money(c.rate,2)+' per billed GPU-hour · '+c.share+'% '+
        (c.ramp?'at steady sales':'billed'));
      const detail = document.createElement('small');
      detail.textContent = c.gap ? 'First licensed month unbilled' : growthLabel(c);
      if (c.ramp?.campaign) {
        detail.textContent = 'Without pre-sales, '+growthLabel(c)+'. '+campaignLabel(c)+
          '. Conversion applies only to projected extra hours.';
      }
      row.append(detail);
    }
    for (const [render,changed] of [[electricity,fields.includes('power')],
      [terms,fields.some(k=>['rate','share','gap','ramp','campaign'].includes(k))]]) {
      render(baseline,changed?'Original':fields.length?'Both scenarios':'Saved scenario');
      if (changed) render(current,'Current');
    }
  }
  function apply(c) {
    price.value = c.rate.toFixed(2);
    fill.value = c.share;
    fabric.value = c.fabric;
    gap.checked = c.gap;
    gradual.checked = !!c.ramp;
    early.checked = !!c.ramp?.campaign;
    ahead.value = c.ramp?.campaign?.months ?? 2;
    convert.value = c.ramp?.campaign?.conversion ?? 80;
    spend.value = c.ramp?.campaign?.spend ?? 100000;
    const discount = c.ramp?.campaign?.discount;
    rebate.checked = !!discount;
    scope = discount?.scope ?? 'extra';
    off.value = discount?.cents ?? 10;
    threshold.value = discount?.threshold ?? defaultThreshold(E,defaults);
    opening.max = c.share;
    opening.value = c.ramp?.opening ?? Math.min(75,c.share);
    duration.value = c.ramp?.months ?? 6;
    region.value = c.power?.region || '';
    edition.value = c.power ? String(points.indexOf(library.locate(c.power))) : '';
    update();
  }

  function showLicenseFloor(enabled) {
    byId('rateReview').hidden = !enabled;
    if (!enabled) return;
    const a = licenseFloor(E,CATALOG,baseline), b = licenseFloor(E,CATALOG,current);
    const problem = [a,b].find(x=>x.status!=='ok');
    byId('ratePair').hidden = !!problem;
    byId('tryRate').hidden = !!problem || current.rate===b.rate;
    if (problem) {
      label('rateExplanation',problem.status==='funding' ?
        (design.fits?'Cash falls short at a break-even rate.':'Reserved IT capacity is below design demand.') :
        'No comparable break-even rate within the catalog range.');
      return;
    }
    for (const [id,floor] of [['old',a],['new',b]]) {
      label(id+'Floor',money(floor.rate,2));
      label(id+'Root','Break-even '+money(floor.exact,5)+' · Average after decay '+money(floor.average,3));
    }
    const move = (b.exact-a.exact)*100;
    label('rateExplanation','At '+current.share+'% billed, the break-even rate '+
      (move===0?'is unchanged':(move>0?'rises':'falls')+' by '+Math.abs(move).toFixed(3)+'¢')+
      ' per GPU-hour. Both whole-cent rates pass the cash and reserved IT capacity checks. Demand at these prices is unverified.');
    label('tryRate','Test '+money(b.rate,2)+' with the revised electricity price');
    byId('tryRate').onclick = () => apply({...current,rate:b.rate});
  }

  function showComparison(paths) {
    byId('replay').hidden = !baseline;
    if (!baseline) return;
    const before = library.run(baseline,compareServices);
    const prior = lead(before), latest = lead(paths);
    const same = paths[before.indexOf(prior)] || paths[2];
    const {fields,revised} = ServiceDecisions.changes(baseline,current);
    comparisonEvidence(fields);
    const target = defaults.hurdle+'% return target';
    const shift = (prior.npv>=0)!==(same.npv>=0);
    const name = prior.name;
    showLicenseFloor(revised && name==='License' && !baseline.ramp && !baseline.gap && baseline.share>0);
    const newer = library.revision(baseline);
    label('category',origin+' · '+(revised?'Same-month revision':fields.length?'Scenario comparison':'Original decision'));
    const verb = {'Pre-sell':'Pre-selling',License:'Licensing',Build:'Building',Wholesale:'Wholesale'};
    const title = latest.name===name ? verb[name]+' still leads' : verb[latest.name]+' overtakes '+verb[name].toLowerCase();
    const change = latest.name===name ? ' and now ' : '. '+verb[name]+' now ';
    label('finding',!fields.length ? verb[name]+' leads in the original scenario' :
      title+(shift ? change+(same.npv<0?'misses the ':'meets the ')+target+'.' : '.'));
    const threshold = revised && shift ? ServiceDecisions.zeroPrice(
      baseline.power.usdPerKWh,prior.npv,current.power.usdPerKWh,same.npv) : null;
    label('reason',revised ? 'Only the '+stateName[current.power.region]+' electricity price changed. Each run uses one monthly industrial average for 36 months.'+
      (threshold===null?'':' '+verb[name]+' meets the target at about '+(threshold*100).toFixed(3)+'¢/kWh.') :
      name!==same.name ? 'Pre-sales are off. The current column shows the build without the campaign.' :
      fields.length ? 'The comparison follows the original leader across both scenarios. Each result uses the same catalog and model.' :
      'Change an assumption below to compare the same investment.'+(newer?' A later publication covers the same state and month.':''));
    function metric(id,description,path) {
      label(id+'Title',description+' · '+path.name+' NPV');
      label(id,amount(path.npv));
      byId(id).dataset.pass = String(path.npv>=0);
      label(id+'Note',(path.npv>=0?'Meets ':'Misses ')+target+(path.feasible?'':' · '+check(path)));
    }
    metric('then','Original',prior);
    metric('now','Current',same);
    label('differenceTitle',name===same.name ? 'Change in '+name+' NPV' : 'Build vs original pre-sale NPV');
    label('difference',amount(same.npv-prior.npv));
    label('differenceNote',revised ? cents(baseline.power.usdPerKWh)+' → '+cents(current.power.usdPerKWh) :
      latest.name===name ? 'Same leading option' : 'New leader · '+latest.name);
    label('original','Original · '+describe(baseline));
    const edits = {campaign:campaignLabel(current),ramp:growthLabel(current),rate:money(current.rate,2)+'/GPU-hour',share:current.share+'% billed',fabric:E.fabrics[current.fabric].name,
      gap:current.gap?'license gap':'no gap',power:describePower(current)};
    label('edits',fields.length?'Changed to · '+fields.map(k=>edits[k]).join(' · '):'Catalog '+CATALOG.version+' · Original inputs restored');
    byId('revise').hidden = !newer || (revised && newer.power.issued===current.power.issued);
    byId('recover').disabled = !fields.length;
  }

  function reopen(c,source) {
    baseline = c;
    origin = source;
    menu.value = '';
    note('');
    apply(c);
  }
  function listCase(c) {
    const title = describe(c);
    const option = new Option(title,String(records.length));
    option.title = title;
    records.push(c);
    menu.insertBefore(option,menu.options[1] || null);
  }
  // Browser storage is optional, including when opened directly from disk.
  try {
    const saved = library.saved(localStorage);
    saved.current.forEach(listCase);
    if (saved.unreadable) note('Some saved decisions could not be read. The originals are unchanged.');
    byId('archives').hidden = !saved.archived.length;
    label('archiveCount',saved.archived.length);
    saved.archived.forEach(({snapshot,model,fabric,rate,share,raw,format,electricity,revision},i)=>{
      const row = document.createElement('li');
      const observation = document.createElement('strong');
      observation.textContent = electricity;
      const terms = document.createElement('div');
      terms.textContent = fabric+' · '+money(rate,2)+'/GPU-hour · '+share+'% billed · Format '+format;
      const versions = document.createElement('small');
      versions.textContent = 'Catalog '+snapshot+' · Model '+model;
      const button = document.createElement('button');
      button.textContent = 'Download original inputs';
      button.setAttribute('aria-label',button.textContent+' for saved decision '+(i+1)+' · '+electricity);
      button.onclick = () => downloadText(raw,'saved-decision-'+(i+1)+'.json');
      row.append(observation,terms,versions,button);
      const reader = document.createElement('small');
      if (revision) {
        const link = document.createElement('a');
        link.href = revision;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Tested source revision '+revision.split('/').pop().slice(0,7)+' on GitHub';
        reader.append(link);
      } else {
        reader.textContent = 'No tested revision listed for this catalog, model and format. Keep the original file.';
      }
      row.append(reader);
      byId('archiveList').append(row);
    });
  } catch { note('Browser storage is unavailable. Use Download inputs to keep a copy.'); }
  menu.onchange = () => {
    if (menu.value) reopen(records[Number(menu.value)],'Saved decision');
  };
  byId('save').onclick = () => {
    if (!current) return;
    const c = current;
    reopen(c,'Saved decision');
    const data = JSON.stringify(c);
    if (records.some(r=>JSON.stringify(r)===data)) {
      note('Already saved in this browser. Change the inputs below to compare.');
      return;
    }
    try {
      localStorage.setItem(library.key+'/'+Date.now()+'-'+Math.random().toString(36).slice(2),data);
      listCase(c);
      note('Saved in this browser for catalog '+CATALOG.version+'. Download inputs to keep a portable copy.');
    } catch {
      origin = 'Session only';
      update();
      note('Could not save in this browser. Download the original before leaving this page.');
    }
  };
  function download(c) {
    downloadText(JSON.stringify(c,null,2),'service-'+c.snapshot+'-'+c.fabric+'-'+c.share+'pct.json');
  }
  function downloadText(text,filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text],{type:'application/json'}));
    a.download = filename;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  byId('export').onclick = () => download(current);
  byId('backup').onclick = () => download(baseline);
  byId('import').onclick = () => byId('upload').click();
  byId('upload').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size>16384) throw Error('Choose a decision file downloaded from this page.');
      reopen(library.read(JSON.parse(await file.text())),'Opened file');
    } catch (e) { note(e instanceof SyntaxError ? 'Choose a valid decision file.' : e.message); }
  };
  byId('dismiss').onclick = () => { baseline = null; note(''); update(); };
  byId('recover').onclick = () => apply(baseline);
  byId('revise').onclick = () => apply(library.revision(baseline));
  const example = library.make({fabric:'sx',rate:8.71,share:95,gap:false,region:'nv',
    point:points.find(p=>p.period==='2025-09' && p.publishedOn==='2025-11-25')});
  byId('demo').hidden = !library.revision(example);
  byId('demo').onclick = () => {
    baseline = example;
    origin = 'Illustrative example';
    note('This example uses a hypothetical rate chosen near break-even.');
    apply(library.revision(example));
  };

  function showRamp(paths,curve,ramp,share,p) {
    byId('requirements').hidden = byId('schedule').hidden = !ramp;
    label('plotTitle',ramp ? 'What if fewer hours sell at launch?' : 'When the best option changes');
    label('axis',ramp ? 'Opening share of fleet hours billed · steady share '+share+'%' : 'Share of managed GPU-hours billed');
    if (!ramp) return;
    const {opening,months} = ramp;
    const total = p.nodes*p.perNode*E.hours;
    const hours = n => Math.round(n).toLocaleString('en-US');
    const period = months+' month'+(months===1?'':'s');
    label('profile',opening+'% at launch, reaching '+share+'% after '+period+'. Both shares use total fleet hours.');
    label('needed','Launch sales needed for a '+p.hurdle+'% annual return');
    label('capacity','Your opening month bills '+hours(total*opening/100)+' of '+hours(total)+' GPU-hours. The model also checks cash and reserved IT capacity.');
    byId('hurdles').innerHTML = paths.slice(0,3).map((r,i) => {
      if (!i) return '';
      const target = curve.targets[i];
      const minimum = target===null ? 'Unreachable' :
        hours(Math.ceil(total*target/100))+' hours <span>· ≈'+target.toFixed(2)+'%</span>';
      const immediate = curve.at(share)[i];
      const loss = immediate-r.npv;
      const comparison = Math.abs(loss)<0.5 ? 'Same NPV as immediate demand.' :
        millions(Math.abs(loss))+(loss>0?' less':' more')+' in present value than starting at '+share+'%.';
      return '<article><b>'+r.name+' · Month '+r.launch+'</b><strong>'+minimum+'</strong>'+
        '<small>'+(target===null?'Even opening at '+share+'% misses the target.' :
        (r.npv>=0 ? 'Meets target' : 'Below target')+' at '+opening+'% opening.')+
        ' '+comparison+'</small></article>';
    }).join('');
    const dates = r => 'month '+r.launch+' to '+(r.launch+months);
    label('calendar',ramp.campaign ?
      'Licensing opens in month '+paths[1].launch+'. Both build options open in month '+paths[2].launch+'. The bars show the pre-sold build. Only extra billed hours above the ordinary ramp receive the conversion adjustment.' :
      'Licensing grows from '+dates(paths[1])+'. Building grows from '+dates(paths[2])+'. Growth starts at each launch, so a later launch gets no extra sales credit for the wait.');
    byId('steps').classList.toggle('many',months>7);
    byId('steps').innerHTML = Array.from({length:months+1},(_,j) => {
      const level = ramp.campaign ? earlyShare(ramp,share,j) : opening+(share-opening)*j/months;
      const stamp = j ? '+'+j : 'Start';
      const value = Number(level.toFixed(1))+'%';
      return '<div title="'+stamp+' · '+hours(total*level/100)+' GPU-hours"><b>'+value+'</b>'+
        '<i style="height:'+Math.max(1,level)+'px"></i><span>'+stamp+'</span></div>';
    }).join('');
    label('assumption',ramp.campaign ?
      'Each step is one month. Early selling advances the build sales curve by up to the extra development time. The selected percentage of that monthly increase becomes paid usage. Both build options keep selling wholesale until launch. No early receipts or deposits. The assumed sales volume stays fixed when the price changes.' :
      'Each step is one month. Sales grow evenly and then stay at '+share+'% through month '+E.months+'. The model keeps platform costs and idle power, with no wholesale fallback. Opening requirements round up to whole billed GPU-hours and depend on this growth assumption.');
  }

  function pricing(outcome,ramp,alternative) {
    const {discount,spend} = ramp.campaign;
    byId('pricing').hidden = !discount;
    if (!discount) return;
    const {launch,invoice} = outcome.paths[3];
    const {cents,scope} = discount;
    const last = launch+ramp.months-1;
    label('period','Pre-sold build · '+(launch===last?'Month '+launch:'Months '+launch+'–'+last));
    label('scopeTitle','Which hours get the '+cents+'¢ discount?');
    label('reference','Full-price NPV vs '+alternative.name+' is '+amount(invoice.fullNPV-alternative.npv)+
      ' after '+money(spend)+' in sales costs. Select an offer to compare.');
    const rows = discountLimits(outcome,cents);
    const titles = {extra:'Extra hours only',fixed:'Fixed threshold',all:'All ramp hours'};
    for (const row of rows) {
      const active = row.scope===scope;
      const button = byId(row.scope);
      const limit = !row.hours ? 'No eligible hours' : row.ceiling===null ? 'Fails even at full price' :
        'Limit · '+row.ceiling+'¢ per GPU-hour';
      button.setAttribute('aria-pressed',String(active));
      button.innerHTML = '<span class="row">'+titles[row.scope]+
        '<b>'+(active?'✓ Applied':'Apply →')+'</b></span>'+
        '<strong class="'+(row.margin<0?'behind':'')+'">'+amount(row.margin)+'</strong>'+
        '<small>NPV vs '+alternative.name+'</small><small>'+Math.round(row.hours).toLocaleString('en-US')+
        ' GPU-hours<br>'+money(row.loss)+' revenue lost</small><em>'+limit+'</em>';
    }
    byId('invoice').hidden = scope!=='fixed';
    if (scope==='fixed') {
      const fixed = rows.find(r=>r.scope==='fixed');
      const extra = rows.find(r=>r.scope==='extra');
      const delta = fixed.hours-extra.hours;
      label('invoiceTitle','Discount only the hours above '+hoursText(invoice.threshold)+' each month');
      label('invoiceNote','The count resets monthly. No minimum purchase or carryover. '+
        (Math.abs(delta)<1e-6 ? 'Both thresholds cover the same total hours.' :
        hoursText(Math.abs(delta))+(delta>0?' more':' fewer')+' hours qualify than under the extra-hours offer.')+
        ' Sales volume stays fixed.');
      const minimum = minimumThreshold(E,fabric.value,outcome,ramp);
      const tryLimit = byId('tryLimit');
      tryLimit.hidden = minimum===null || minimum===invoice.threshold;
      tryLimit.onclick = () => { threshold.value = minimum; update(); };
      label('minimum',minimum===null ? 'Even full price misses a requirement.' :
        minimum===0 ? 'The offer passes even when all hours qualify.' :
        'At '+cents+'¢ off, the lowest threshold that passes all checks is '+hoursText(minimum)+' GPU-hours per month.');
      const peak = Math.max(1,...invoice.months.map(m=>m.eligible));
      byId('invoiceRows').innerHTML = invoice.months.map(m=>
        '<tr><th scope="row">'+m.month+'</th><td>'+money(m.rate,2)+'</td><td>'+hoursText(m.billed)+
        '</td><td><span class="meter" aria-hidden="true"><i style="width:'+100*m.eligible/peak+'%"></i></span>'+
        hoursText(m.eligible)+'</td><td>'+money(m.eligible*cents/100)+'</td></tr>').join('');
    }
    label('terms','Extra hours use a forecast of ordinary sales. The fixed offer uses the same billed-hour threshold each month. '+
      'Discounts end before month '+(last+1)+'. Each limit keeps prices nonnegative and meets the ranking, return, cash and reserved IT capacity tests at unchanged demand.');
  }

  function offer(outcome,ramp) {
    const campaign = ramp?.campaign;
    const active = !!campaign;
    byId('offer').hidden = !active;
    byId('regularPlot').hidden = active;
    byId('metrics').closest('section').classList.toggle('four',active);
    for (const head of document.querySelectorAll('.extraColumn')) head.hidden = !active;
    if (!active) return;
    byId('requirements').hidden = true;
    const {paths,p,decision} = outcome;
    const limits = campaignLimits(outcome);
    const {alternative,ranking,target,available,ceiling} = limits;
    const {spend,conversion} = campaign;
    pricing(outcome,ramp,alternative);
    const early = paths[3];
    const margin = early.npv-alternative.npv;
    const noSpend = ['wholesale','licensing','building without pre-sales'][paths.indexOf(alternative)];
    label('limitValue',ceiling===null ? 'No budget' : money(ceiling));
    label('limitCaption',ceiling===null ? 'Even $0 in upfront spend would miss a requirement.' :
      'Maximum whole-dollar spend in month '+decision+'. '+money(Math.abs(ceiling-spend))+
      (spend>ceiling?' over the limit at your budget.':' left at your budget.'));
    const checks = [['Match '+noSpend,ranking],['Earn the '+p.hurdle+'% return',target],['Cover cash needs and reserve enough IT capacity',available]];
    const max = Math.max(1,...checks.map(([,v])=>v??0));
    byId('bounds').innerHTML = checks.map(([name,v]) => {
      const cap = v===null || v < -1e-5 ? null : Math.max(0,Math.floor(v+1e-6));
      return '<div class="'+(cap===ceiling?'binding':'')+'"><div class="row"><span>'+name+'</span><strong>'+
        (cap===null?'Fails at $0':money(cap))+'</strong></div><i><b style="width:'+(100*cap/max)+'%"></b></i></div>';
    }).join('');
    label('limitNote','The smallest amount sets the limit. Only the build gets an early sales campaign. Alternatives are wholesale, licensing and an ordinary build. Spending at the limit leaves no cushion for a miss.');
    const minimum = minimumConversion(E,p,fabric.value,decision,ramp,paths[2],alternative);
    const reduced = Math.floor(conversion/2);
    const stressed = {...ramp,campaign:{...campaign,conversion:reduced}};
    const stress = earlyBuild(E,p,fabric.value,decision,stressed,paths[2]);
    const lower = campaignLimits({...outcome,paths:[...paths.slice(0,3),stress]}).ceiling;
    const match = minimum===null ? 'Even 100% conversion cannot match '+noSpend+' at this cost.' :
      'At '+money(spend)+', matching '+noSpend+' requires '+minimum+'% of extra hours to sell, rounded up to a whole percent.';
    label('downside',match+' At '+reduced+'% conversion, the campaign has '+money(Math.abs(stress.npv-alternative.npv))+
      (stress.npv>=alternative.npv?' more':' less')+' in present value than '+noSpend+'. '+
      (lower===null?'No budget meets all three limits.':'The spending limit is '+money(lower)+'.'));
    byId('stress').disabled = reduced===conversion;
    label('stress','Test '+reduced+'% conversion →');
    byId('stress').onclick = () => { convert.value = reduced; update(); };
    const increase = early.billed-paths[2].billed;
    const first = (earlyShare(ramp,p.managedFill,0)-ramp.opening)*p.nodes*p.perNode*E.hours/100;
    label('firstLift',Math.round(first).toLocaleString('en-US'));
    label('totalLift',Math.round(Math.max(0,increase)).toLocaleString('en-US'));
    label('costLift',increase>1e-6 ? money(spend/increase,2) : 'No extra hours');
    label('extraValue','After the '+money(spend)+' expense, pre-selling changes NPV by '+amount(early.npv-paths[2].npv)+
      ' versus an ordinary build'+(alternative===paths[2]?'':' and '+amount(margin)+' versus '+noSpend)+'.');
  }

  const phaseControls={
    Locked:[16,32],Through:[12,36],Target:[24,32],Batch:[8,32],
    Support:[0,[0,10000,25000,50000,67000,100000]],Credit:[0,[0,1,5,10,15,20,25]]
  };
  const phaseMonth=byId('phaseMonth');
  function resetPhase(){
    for(const [key,[initial]] of Object.entries(phaseControls))byId('phase'+key).value=initial;
    byId('phaseKind').value='buy';
    phaseMonth.value=defaults[fabric.value+'Delay']+defaults.buyTime+2;
  }
  for(const [key,[,range]] of Object.entries(phaseControls)){
    const select=byId('phase'+key);
    const values=Array.isArray(range)?range:Array.from({length:range+1},(_,i)=>i);
    for(const x of values){
      if(key==='Batch'&&!x)continue;
      select.add(new Option(key==='Support'?money(x):key==='Credit'?x+'%':String(x),x));
    }
    select.onchange=()=>update();
  }
  let inspectedLaunch;
  byId('phaseReset').onclick=()=>{resetPhase();update();byId('phaseLaunch').click();};
  byId('phaseKind').onchange=()=>{update();byId('phaseLaunch').click();};

  function showPhase(p,ramp){
    const settings=Object.fromEntries(Object.keys(phaseControls).map(k=>[k.toLowerCase(),+byId('phase'+k).value]));
    const {paths,crossing,leaders}=phasedServices(E,p,fabric.value,gap.checked,ramp,settings);
    const i=byId('phaseKind').value==='buy'?1:2;
    const [base,partial,full]=[paths[0],paths[i],paths[i+2]];
    if(partial.launch!==inspectedLaunch && partial.launch)phaseMonth.value=partial.launch;
    inspectedLaunch=partial.launch;
    const name=x=>x.kind==='wholesale'?'Wholesale':(x.full?'Full ':'Phased ')+(x.kind==='buy'?'license':'build');
    const pathsShown=[base,partial,full];
    const status=x=>!x.eligible?'Locked':!x.feasible?check(x):x!==base&&!x.invest?'Deferred':'Eligible';
    const total=(x,k)=>x.rows.reduce((sum,r)=>sum+r[k],0);
    const rows=[
      ['Status',status],
      ['First managed payment',x=>x.firstPayment?'Month '+x.firstPayment:'—'],
      ['Wholesale rent',x=>money(x.retained)],
      ['Displaced contribution¹',x=>money(total(x,'displaced'))],
      ['Managed sales',x=>money(x.managedSales)],
      ['Credits',x=>money(total(x,'credits'))],
      ['Platform setup',x=>money(total(x,'setup'))],
      ['Platform operations',x=>money(total(x,'fees'))],
      ['Extra support',x=>money(total(x,'extra'))],
      ['Electricity',x=>money(total(x,'electricity'))],
      ['Cost / billed GPU-h',x=>x.cost===null?'—':money(x.cost,3)],
      ['Minimum cash',x=>money(x.lowest)],
      ['NPV change vs wholesale',x=>money(x.npv-base.npv)],
      ['Project NPV',x=>money(x.npv)]
    ];
    const leader=leaders[0];
    const metric=(heading,value)=>`<div><span>${heading}</span><strong style="overflow-wrap:anywhere">${value}</strong></div>`;
    byId('phaseSummary').innerHTML=metric('Best eligible NPV',leader?millions(leader.npv):'None')+
      metric('Phased license',paths[1].invest?millions(paths[1].npv):'Deferred')+
      metric('Phased build',paths[2].invest?millions(paths[2].npv):'Deferred');
    label('phaseContext',(leader?leaders.map(name).join(' and ')+(leaders.length>1?' tie.':' leads.')+
      (leader!==base?' Its NPV change versus wholesale is '+signed(leader.npv-base.npv)+'.':'')+
      (leader.npv<0?' Even the best eligible path misses the return target.':''):(design.fits?'No eligible path has enough cash.':'Reserved IT capacity is below design demand.'))+
      ' Ranking includes wholesale, phased and full launches for both platforms. '+
      (ramp?.campaign?'The campaign and discounts above are excluded. Only the ordinary sales ramp applies.':''));
    label('phaseCaption',(i===1?'License':'Build')+' · '+money(p.premium,2)+' per managed GPU-hour · '+
      p.managedFill+'% steady demand · '+money(p.energy,4)+'/kWh. '+(full.eligible?'':'The full switch would break a contract.'));
    byId('phaseCompare').innerHTML=rows.map(([title,format])=>
      `<tr><th scope="row">${title}</th>${pathsShown.map(x=>`<td>${format(x)}</td>`).join('')}</tr>`).join('');
    const floor=x=>x.floor===null?'No managed receipts':x.floor>100?'Above $100':money(x.floor,2);
    label('phaseThreshold','¹ Lost wholesale rent less avoided power, already reflected in the totals. '+
      'Minimum managed rate to beat wholesale before cash, reserved IT capacity and contract checks at this demand. Phased license · '+
      floor(paths[1])+' / Phased build · '+floor(paths[2])+'.');
    label('phaseCrossing',crossing?
      crossing.above+' first beats the other phased option at '+money(crossing.rate,2)+
      ' per managed GPU-hour. This compares the two phased NPVs at fixed demand before cash and reserved IT capacity checks.':
      'The two phased NPVs do not switch order within the modeled price range.');
    function inspect(){
      const r=partial.rows[phaseMonth.valueAsNumber-1];
      label('phaseMonthLabel','Project month '+r.m);
      const pct=100*r.migrated/p.nodes;
      byId('phasePosition').innerHTML=`<div aria-hidden="true" style="height:14px;border-radius:5px;background:#c6d4ea;overflow:hidden"><div style="height:100%;background:var(--blue);width:${pct}%"></div></div>
        <p>${r.migrated} managed · ${r.wholesaleNodes} wholesale allocation. ${r.released} of ${p.nodes} nodes free of contract restrictions.
        ${r.m<=p[fabric.value+'Delay']?'Commissioning.':r.demand?hoursText(r.managedHours)+' of '+hoursText(r.demand)+' requested managed GPU-hours served.':'No managed orders.'}
        Wholesale rent ${money(r.rent)} · Net managed receipts ${money(r.managed-r.credits)}.</p>`;
    }
    phaseMonth.oninput=inspect;
    byId('phaseLaunch').disabled=!partial.launch;
    byId('phaseLaunch').onclick=()=>{if(partial.launch){phaseMonth.value=partial.launch;inspect();}};
    inspect();
    byId('phaseLedger').innerHTML=partial.rows.map(r=>`<tr><th scope="row">${r.m}</th><td>${r.released}</td>
      <td>${r.migrated}</td>${[r.rent,r.managed,r.credits,r.setup+r.fees,r.extra,r.electricity,r.cash].map(x=>`<td>${money(x)}</td>`).join('')}</tr>`).join('');
  }


  function update() {
    const share = fill.valueAsNumber, rate = price.valueAsNumber;
    opening.max = share;
    const ramp = gradual.checked ? {opening:opening.valueAsNumber,months:duration.valueAsNumber} : null;
    if (ramp && early.checked) ramp.campaign = {months:ahead.valueAsNumber,conversion:convert.valueAsNumber,spend:spend.valueAsNumber};
    const campaign = ramp?.campaign;
    if (campaign && rebate.checked) {
      campaign.discount = {scope,cents:off.valueAsNumber};
      if (scope==='fixed' || threshold.valueAsNumber!==defaultThreshold(E,defaults))
        campaign.discount.threshold = threshold.valueAsNumber;
    }
    label('thresholdNote',threshold.validity.valid ?
      (100*threshold.valueAsNumber/capacity).toFixed(1)+'% of '+hoursText(capacity)+' fleet hours. Editing selects the fixed offer.' : '');
    byId('rebateFields').hidden = !campaign?.discount;
    off.max = price.validity.valid ? ServiceDecisions.maxCents({...defaults,premium:rate},duration.valueAsNumber) : 0;
    byId('earlyFields').hidden = !campaign;
    label('openingLabel',campaign ? 'Base opening' : 'Billed at launch');
    label('leadTime',ahead.value+' mo');
    label('sold',convert.value+'%');
    byId('growthFields').hidden = !ramp;
    byId('gapControl').hidden = !!ramp;
    if (ramp) gap.checked = false;
    label('fillLabel',ramp ? 'Steady sales' : 'Managed hours billed');
    label('share',share+'%');
    label('first',opening.value+'%');
    label('months',duration.value+' mo');
    const valid = price.validity.valid && (!campaign || spend.validity.valid) && (!campaign?.discount || (off.validity.valid && threshold.validity.valid));
    label('thresholdError',!campaign?.discount || threshold.validity.valid ? '' :
      'Enter whole GPU-hours from 0 to '+hoursText(capacity)+'.');
    label('offError',!campaign?.discount || !price.validity.valid || off.validity.valid ? '' :
      'Enter whole cents from 0 to '+off.max+' to keep every ramp price nonnegative.');
    label('spendError',!campaign || spend.validity.valid ? '' : 'Enter whole dollars from $0 to '+money(defaults.budget)+'.');
    label('error', price.validity.valid ? '' : 'Enter a rate from $'+price.min+' to $'+price.max+' with up to two decimal places.');
    for (const section of document.querySelectorAll('.results,.breakdown,#method')) section.hidden = !valid;
    for (const button of document.querySelectorAll('[data-fill]')) {
      button.setAttribute('aria-pressed',String(!ramp && +button.dataset.fill === share && !!button.dataset.gap === gap.checked));
    }
    byId('save').disabled = byId('export').disabled = !valid;
    if (!valid) {
      current = null;
      byId('replay').hidden = true;
      return;
    }
    const point = points[edition.value];
    const energy = point ? point[region.value] : defaults.energy;
    const outcome = compareServices(E,CATALOG,fabric.value,rate,share,gap.checked,energy,ramp);
    const {paths,decision,p} = outcome;
    const curve = demandCurve(E,CATALOG,fabric.value,rate,gap.checked,energy,ramp ? {steady:share,months:ramp.months} : null);
    showPhase(p,ramp);
    showRamp(paths,curve,ramp,share,p);
    offer(outcome,ramp);
    const best = paths.reduce((a,b) => a.npv >= b.npv ? a : b);
    current = library.make({fabric:fabric.value,rate,share,ramp,gap:gap.checked,region:region.value,point});
    showComparison(paths);
    const delta = best.npv-paths[0].npv;
    const base = compareServices(E,CATALOG,fabric.value,rate,share,gap.checked,undefined,ramp).paths[paths.indexOf(best)];
    const change = best.npv-base.npv;
    const location = region.selectedOptions[0].text;
    byId('override').hidden = !point;
    if (point) label('override',location+' · '+point.period+' '+point.quality+' · '+cents(energy)+' applied');
    label('powerPrice',(point ? location : 'Catalog')+' · '+cents(energy));
    label('impact',point ? best.name+' NPV '+(change>0?'+':'')+money(change)+' vs the catalog electricity price' : 'Catalog price in use');
    label('powerNote',point ? 'All results above and below use this price. The change compares the same '+best.name.toLowerCase()+' path at '+cents(defaults.energy)+' with all other settings held fixed.' :
      'Choose a month or compare the two September 2025 estimates. The catalog benchmark stays in use until you select an observation.');
    label('vintage',point ? 'Issue dated '+point.publishedOn+'.' : 'Archived issues from '+EDITIONS[0].publishedOn+' to '+EDITIONS.at(-1).publishedOn+'.');
    label('winner',best.name);
    label('delta',signed(delta));
    label('hurdle','NPV at '+p.hurdle+'% return');
    label('npv',campaign && Math.abs(best.npv)<1e6 ? money(best.npv) : millions(best.npv));
    const result = best.npv < 0 ? 'falls short of' : 'meets';
    const why = best === paths[0] ? 'Wholesale leads at this demand level.' :
      (best === paths[1] ? 'Licensing' : 'Building')+' adds '+money(delta)+' in present value over wholesale.';
    const message = campaign ?
      'With a '+money(campaign.spend)+' sales campaign, the build opens at '+earlyShare(ramp,share,0).toFixed(1)+'% billed in month '+paths[2].launch+' versus '+ramp.opening+'% without it.' : ramp ? 'Assumed sales go from '+ramp.opening+'% to '+share+'% over '+ramp.months+' month'+(ramp.months===1?'':'s')+' after each managed launch. Wholesale stays at '+p.fill+'%.' : why;
    label('verdict',message+' The full project '+result+' the '+p.hurdle+'% annual return target.'+
      (best.feasible ? '' : ' '+check(best)+'.'));
    label('gapText','No license sales in month '+paths[1].launch+'. Costs continue. No wholesale fallback.');
    label('switches',curve.leaders.map(({start,best},i) =>
      paths[best].name+(i ? ' above ≈'+start.toFixed(2)+'%' : curve.leaders.length===1 ? ' leads throughout' : ' leads first')
    ).join('  →  '));
    label('timing','The fleet starts selling wholesale in month '+decision+'. Pay for the platform at month-end and continue wholesale until managed launch.'+
      (gap.checked ? ' License billing starts in month '+(paths[1].launch+1)+'.' : ' Both managed paths bill from launch.'));
    const rows = [
      ['Managed launch',r => r.launch ? 'Month '+r.launch : '—'],
      ['Platform setup',r => money(r.fee)],
      ['Platform / month',r => money(r.monthly)],
      ['Cost / billed GPU-hour',r => r.cost === null ? '—' : money(r.cost,2)],
      ['Cash and reserved IT capacity',check],
      ['NPV change vs wholesale',r => signed(r.npv-paths[0].npv)],
      ['Full project NPV',r => campaign && Math.abs(r.npv)<1e6 ? money(r.npv) : millions(r.npv)],
      [(ramp?'Launch share':'Billed share')+' for target',(r,i) => !i ? '—' : curve.targets[i] === null ? 'Unreachable' : curve.targets[i].toFixed(2)+'%']
    ];
    if (campaign) rows.splice(-1,1,
      ['Early sales cost',(_,i)=>money(i===3?campaign.spend:0)],
      ['Total cost',r=>millions(r.tco)],['Lowest cash balance',r=>millions(r.lowest)]);
    const tableRows = items => items.map(([name,format]) =>
      '<tr><th scope="row">'+name+'</th>'+paths.map((r,i)=>'<td>'+format(r,i)+'</td>').join('')+'</tr>'
    ).join('');
    byId('metrics').innerHTML = tableRows(rows);
    const perHour = (r,n) => r.billed ? money(n/r.billed,3) : '—';
    byId('items').innerHTML = tableRows([
      ...Object.keys(paths.at(-1).costs).map(key => [key,r => perHour(r,r.costs[key]??0)]),
      ['Total cost',r => r.cost === null ? '—' : money(r.cost,3)],
      ['Average revenue',r => perHour(r,r.received)],
      ['Revenue less cost',r => r.billed ? money(r.received/r.billed-r.cost,3) : '—'],
      ['Billed GPU-hours',r => Math.round(r.billed).toLocaleString('en-US')]
    ]);
    label('cost','This scenario reserves '+p.capacity+' kW of IT capacity for a design demand of '+design.exact+' kW. Electricity prices affect operating costs. Cost per billed GPU-hour divides fleet purchases, operating costs and setup less resale by all billed hours across both service phases, before financing. '+(campaign ? 'Pre-sell includes the one-time campaign cost paid at the close of month '+decision+'.' : 'The target row shows the approximate '+(ramp?'opening':'managed')+' share needed for zero project NPV at '+money(rate,2)+' per GPU-hour. Unreachable means even '+(ramp?share:100)+'% falls short.'));
    label('return','Net present value (NPV) includes the initial '+money(E.quote(p,fabric.value).capex)+' investment. Future monthly cash flows before financing are discounted at '+p.hurdle+'% annually. Zero earns that return. The change from wholesale isolates the value of switching.');
    label('billing','Wholesale starts at '+money(p.reserved*(1-p.haircut/100),2)+' per billed GPU-hour with '+p.fill+'% billed. Both prices fall '+p.decay+'% every 12 operating months from the first wholesale month. At managed launch the whole fleet switches from wholesale to managed sales. The billed share sets power above idle. This comparison assumes no continuing wholesale contracts or separate monthly minimums.');
    draw = campaign ? () => {} : () => chart(curve,ramp ? ramp.opening : share);
    draw();
  }

  for (const [input,id] of [[price,'premium'],[fill,'managedFill']]) {
    const spec = CATALOG.inputs.find(x => x.id === id);
    input.min = spec.min;
    input.max = spec.max;
  }
  for (const [key,f] of Object.entries(E.fabrics)) fabric.add(new Option(f.name,key));
  byId('fleet').innerHTML = '<b>'+defaults.nodes+' B300 servers · '+defaults.nodes*defaults.perNode+' GPUs</b>'+E.months+' months · US scenario';
  byId('source').href = 'releases/'+CATALOG.version+'.json';
  label('source','Input snapshot '+CATALOG.version);
  function reset() {
    resetPhase();
    price.value = defaults.premium.toFixed(2);
    fill.value = defaults.managedFill;
    fabric.value = 'sx';
    region.value = '';
    edition.value = '';
    gap.checked = gradual.checked = early.checked = false;
    rebate.checked = false;
    scope = 'extra';
    off.value = 10;
    threshold.value = defaultThreshold(E,defaults);
    ahead.value = 2;
    convert.value = 80;
    spend.value = 100000;
    opening.max = defaults.managedFill;
    opening.value = Math.min(75,defaults.managedFill);
    duration.value = 6;
    update();
  }
  for (const input of [price,fill,fabric,gap,gradual,opening,duration,early,ahead,convert,spend,rebate,off]) input.addEventListener('input',update);
  for (const button of document.querySelectorAll('[data-fill]')) button.addEventListener('click',() => {
    early.checked = gradual.checked = false;
    fill.value = button.dataset.fill;
    gap.checked = !!button.dataset.gap;
    update();
  });
  byId('advanceDemo').onclick = () => {
    baseline = null;
    note('');
    apply({rate:9,share:95,fabric:'sx',gap:false,ramp:{opening:75,months:6,campaign:{months:2,conversion:80,spend:100000}}});
  };
  byId('discountDemo').onclick = () => {
    byId('advanceDemo').click();
    rebate.checked = true;
    update();
  };
  byId('thresholdDemo').onclick = () => {
    byId('discountDemo').click();
    byId('fixed').click();
  };
  byId('growthDemo').onclick = () => {
    baseline = null;
    note('');
    apply({rate:9,share:95,fabric:'sx',gap:false,ramp:{opening:75,months:6}});
  };
  byId('reset').addEventListener('click',reset);
  new ResizeObserver(() => draw()).observe(graph);
  evidence();
  window.addEventListener('pageshow',evidence);
  reset();
  function openStudy() {
    const id = location.hash.slice(1);
    if (!id.startsWith('outlook/')) return;
    baseline = null;
    if (!Object.hasOwn(STUDIES,id)) {
      reset();
      note('This study link is unavailable in this edition. Showing the default scenario.');
      return;
    }
    const c = library.read(STUDIES[id]);
    apply(c);
    note('Opened from Market data with '+c.ramp.campaign.conversion+'% of extra hours sold · '+describePower(c)+
      '. Each scenario holds its selected price for '+E.months+' months.');
  }
  openStudy();
  window.addEventListener('hashchange',openStudy);
  if (location.hash==='#threshold') byId('thresholdDemo').click();
  if (location.hash==='#discount') byId('discountDemo').click();
  if (location.hash==='#advance') byId('advanceDemo').click();
  if (location.hash==='#ramp') byId('growthDemo').click();
  if (location.hash==='#revision' && !byId('demo').hidden) byId('demo').click();
}
