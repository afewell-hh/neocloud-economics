(() => {
'use strict';

const byId = id => document.getElementById(id);
const scenario = byId('scenario');
const results = byId('results');
const status = byId('status');
const fmt = n => n == null ? '—' : n.toLocaleString('en-US');
const name = offer => offer.fabrics.map(f => f.id + f.installedHosts).join(' + ');
const hours = n => n + (n === 1 ? ' hour' : ' hours');
const sum = (rows, measure) => rows.reduce((n, row) => n + measure(row), 0);
const lastStart = offer => offer.orders[0]?.latestStartHour ?? 0;
const sorted = values => [...new Set(values)].sort((a,b) => a - b);
const unavailable = 'Comparison unavailable. Reset to try again.';

// Input bounds for the reviewed reader version. No placement data or answers.
// Order count, hosts/order, duration, deadline, waiting, maintenance release.
const cases = {
  tight:     [2, 60, 365, 365, true, 1],
  deadline:  [2, 60, 365, 366, true, 1],
  short:     [2, 60, 365, 729, true, 1],
  reuse:     [2, 60, 365, 730, true, 1],
  late:      [2, 60, 365, 366, true, 2],
  immediate: [2, 60, 365, 366, false, 1],
  clear:     [2, 60, 365, 366, false, 0],
  wide:      [1, 80, 365, 366, true, 1],
  steady:    [50, 1, 730, 730, false, 0],
  burst:     [100, 1, 365, 730, false, 0],
  empty:     [0, 1, 0, 730, false, 0]
};

// Expected row counts from the S1 acceptance ledgers, in offer order.
const intervals = {
  tight:[3,3], deadline:[3,4], short:[4,5], reuse:[3,4], late:[4,4],
  immediate:[3,3], clear:[2,2], wide:[3,2],
  steady:[1,1,1,1], burst:[2,2,2,2], empty:[1,1,1,1]
};

function ensure(condition) {
  if (!condition) throw Error(unavailable);
}

function fields(record, keys) {
  const list = keys.split(' ');
  ensure(record && typeof record === 'object' && !Array.isArray(record) &&
    Reflect.ownKeys(record).length === list.length && list.every(k => Object.hasOwn(record, k)));
}

function array(rows, size) {
  ensure(Array.isArray(rows) && rows.length === size && Reflect.ownKeys(rows).length === size + 1);
  for (let i = 0; i < size; i++) ensure(Object.hasOwn(rows, i));
}

// Check the delivery contract before rendering. Never infer a missing value.
function validate(data, id) {
  fields(data, 'version caseId horizonHours deadlineHours waitAllowed releaseHour product site GPUsPerHost offers');
  const [count, width, duration, deadline, waiting, release] = cases[id];
  const latest = waiting ? deadline - duration : 0;
  ensure(data.version === 'S1' && data.caseId === id && data.horizonHours === 730 &&
    data.deadlineHours === deadline && data.waitAllowed === waiting && data.releaseHour === release &&
    data.product === 'DGX B200' && data.site === 'hypothetical' && data.GPUsPerHost === 8);
  const inventory = width === 1 ? [[31],[63],[95],[127]] : [[95,31],[63,63]];
  array(data.offers, inventory.length);
  data.offers.forEach((offer, index) => {
    fields(offer, 'fabrics orders ledger completedCount fit slackHours installedGpuHours requestedGpuHours servedGpuHours deniedGpuHours expiredGpuHours billedGpuHours');
    const {orders, fabrics, ledger} = offer;
    array(fabrics, inventory[index].length);
    fabrics.forEach((f,i) => {
      fields(f, 'id installedHosts');
      ensure(f.id === 'AB'[i] && f.installedHosts === inventory[index][i]);
    });
    array(orders, count);
    const boundaries = [0, release, data.horizonHours];
    if (count) boundaries.push(latest);
    for (const [i,o] of orders.entries()) {
      fields(o, 'id hosts durationHours latestStartHour status fabric startHour finishHour decisionHour largestFreeHosts shortfallHosts');
      ensure(o.id === i+1 && o.hosts === width && o.durationHours === duration && o.latestStartHour === latest);
      if (o.status === 'served') {
        ensure(fabrics.some(f => f.id === o.fabric) && Number.isInteger(o.startHour) &&
          o.startHour >= 0 && o.startHour <= latest && o.decisionHour === o.startHour &&
          o.finishHour === o.startHour + duration && o.largestFreeHosts === null && o.shortfallHosts === null);
        boundaries.push(o.startHour, o.finishHour);
      } else {
        ensure(o.status === (waiting ? 'expired' : 'denied') && o.decisionHour === latest &&
          o.fabric === null && o.startHour === null && o.finishHour === null);
      }
    }
    const ticks = sorted(boundaries);
    array(ledger, intervals[id][index]);
    ensure(ticks.length === ledger.length + 1);
    ledger.forEach((row,i) => {
      fields(row, 'startHour endHour fabrics');
      ensure(row.startHour === ticks[i] && row.endHour === ticks[i+1]);
      array(row.fabrics, fabrics.length);
      row.fabrics.forEach((f,j) => {
        fields(f, 'id held occupied free');
        const active = orders.filter(o => o.fabric === f.id && o.startHour <= row.startHour && o.finishHour > row.startHour);
        ensure(f.id === fabrics[j].id && f.held === (j === 0 && row.startHour < release ? 4 : 0) &&
          f.occupied === active.length * width && Number.isInteger(f.free) && f.free >= 0 &&
          f.free + f.occupied + f.held === fabrics[j].installedHosts);
      });
    });
    const served = orders.filter(o => o.status === 'served');
    if (served.length < count) {
      const largest = Math.max(...ledger.find(r => r.startHour === latest).fabrics.map(f => f.free));
      for (const o of orders.filter(o => o.status !== 'served')) {
        ensure(largest < width && o.largestFreeHosts === largest && o.shortfallHosts === width - largest);
      }
    }
    const fit = !count ? 'no-demand' : served.length === count ? 'all' : served.length ? 'some' : 'none';
    const jobHours = width * duration * data.GPUsPerHost;
    const unmet = (count - served.length) * jobHours;
    ensure(offer.completedCount === served.length && offer.fit === fit &&
      offer.slackHours === (fit === 'all' ? deadline - Math.max(...served.map(o => o.finishHour)) : null) &&
      offer.installedGpuHours === sum(fabrics, f => f.installedHosts) * data.GPUsPerHost * data.horizonHours &&
      offer.requestedGpuHours === count * jobHours && offer.servedGpuHours === served.length * jobHours &&
      offer.billedGpuHours === offer.servedGpuHours && offer.expiredGpuHours === (waiting ? unmet : 0) &&
      offer.deniedGpuHours === (waiting ? 0 : unmet));
  });
}

function groups(offer) {
  const rows = [];
  for (const order of offer.orders) {
    const last = rows.at(-1);
    if (last && Object.keys(order).every(key => key === 'id' || last.order[key] === order[key])) {
      last.count++;
      last.ids = last.order.id + '–' + order.id;
    } else rows.push({order, count:1, ids:String(order.id)});
  }
  return rows;
}

function table(caption, headers, rows, key) {
  const head = headers.map(h => `<th scope="col">${h}</th>`).join('');
  const body = rows.map(([label,...cells]) =>
    `<tr data-${key}><th scope="row">${label}</th>${cells.map(x => `<td>${x}</td>`).join('')}</tr>`).join('');
  return `<div class="scroll" tabindex="0" role="region" aria-label="${caption}"><table>
    <caption>${caption}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function headline(data) {
  const fits = data.offers.filter(o => o.fit === 'all');
  if (data.offers[0].fit === 'no-demand') return 'No orders. No additional capacity required for this example.';
  if (data.offers.length === 4) {
    return `${fits[0].fabrics[0].installedHosts} hosts is the smallest listed fit for immediate service.`;
  }
  const jobs = data.offers[0].orders.length === 1 ? 'the job' : 'both jobs';
  const goal = data.waitAllowed ? 'finish '+jobs+' by hour '+data.deadlineHours : 'start both jobs immediately';
  if (!fits.length) return `Neither layout can start both jobs ${data.waitAllowed ? 'in time.' : 'immediately.'}`;
  if (fits.length === 1) return `Only ${name(fits[0])} can ${goal}.`;
  const [early,late] = fits.sort((a,b) => b.slackHours - a.slackHours);
  if (early.slackHours === late.slackHours) return 'Both layouts fit and finish together.';
  return `Both layouts fit. ${name(early)} finishes ${hours(early.slackHours - late.slackHours)} earlier.`;
}

function assumptions(data) {
  const {orders,ledger} = data.offers[0];
  const job = orders[0];
  const demand = job ? `${orders.length} × ${job.hosts}-host ${orders.length === 1 ? 'job' : 'jobs'} · ${hours(job.durationHours)} each · Ready at 0 · Finish by ${data.deadlineHours}` : 'No orders';
  const hold = data.releaseHour ? `${ledger[0].fabrics[0].held} hosts on A held until hour ${data.releaseHour}` : 'No maintenance';
  return `<div class="assumptions"><strong>${demand}</strong>
    <span>${data.product} · ${data.GPUsPerHost} GPUs per host · One hypothetical site · One fabric per job · ${data.waitAllowed ? 'Waiting allowed' : 'Immediate service, no waiting'} · ${hold} · Zero handover time</span></div>`;
}

function overview(data,offer) {
  const {orders, completedCount, slackHours, fit} = offer;
  const percent = h => 100 * h / data.horizonHours + '%';
  const lane = (label,start,end,style,text) => `<div class="lane"><span>${label}</span>
    <div class="track">
      ${start ? `<i class="wait" style="width:${percent(start)}"></i>` : ''}
      <i class="${style}" style="left:${percent(start)};width:${percent(end-start)}"></i>
    </div><span>${text}</span></div>`;
  const lanes = groups(offer);
  const bars = lanes.map(({order:o,ids}) => {
    const label = `${o.fabric || '–'} · #${ids}`;
    return o.status === 'served'
      ? lane(label,o.startHour,o.finishHour,'run',`${o.startHour}–${o.finishHour}`)
      : lane(label,0,o.decisionHour,'unmet',`${o.status} ${o.decisionHour}`);
  }).join('');
  const count = state => orders.filter(o => o.status === state).length;
  const outcome = slackHours != null ? hours(slackHours)+' spare' :
    fit === 'no-demand' ? 'No demand' : data.waitAllowed ? count('expired')+' expired' : count('denied')+' denied';
  const markers = new Map([[data.deadlineHours,'Finish']]);
  if (orders.length) markers.set(lastStart(offer),'Last start');
  const marks = [...markers].map(([h])=>`<b style="left:${percent(h)}"></b>`).join('');
  const times = [...markers].reverse().map(([h,label])=>label+' '+h).join(' · ');
  const compact = lanes.map(({order:o,ids}) => [ids,o.fabric ?? '—',
    o.status === 'served' ? o.startHour+'–'+o.finishHour : o.status+' at '+o.decisionHour]);
  const first = orders[0];
  const opening = first && first.status === 'served'
    ? `At hour 0, ${offer.ledger[0].fabrics.map(f => f.id+' has '+(f.free+f.occupied)+' free').join(' and ')}. ${orders.length <= 2 ? 'Job 1 starts on '+first.fabric+' at '+first.startHour+'.' : completedCount+' start immediately.'}`
    : first ? 'No single fabric has enough hosts for this job.' : name(offer)+' has no hosts assigned.';
  const maintenance = data.releaseHour ? lane('A · Hold',0,data.releaseHour,'hold','0–'+data.releaseHour) : '';
  return `<article class="card ${fit}">
    <div class="between"><h3>${name(offer)}</h3><span class="pill">${outcome}</span></div>
    <p class="count"><strong>${completedCount} of ${orders.length}</strong> finished on time</p>
    <p class="opening">${opening}</p>
    ${compact.length ? `<div class="compact">${table(name(offer)+' · elapsed hours',['Jobs','Fabric','Timing'],compact,'summary')}</div>` : ''}
    <div class="chart" aria-hidden="true">
      <div class="axis"><span>Hour</span><div><span>0</span><span>365</span><span>730</span></div></div>
      <div class="lanes"><div class="marks">${marks}</div>${maintenance}${bars || lane('Idle',0,0,'','No orders')}</div>
      <div class="legend">${times} · Hours 0–730${orders.some(o=>o.decisionHour>0) ? ' · Stripes show waiting' : ''}</div>
    </div>
    </article>`;
}

function illustration(offer,{order:o,ids,count},data) {
  if (o.status === 'served') return '';
  const later = offer.ledger.find(row => row.startHour > o.latestStartHour && row.fabrics.some(f => f.free >= o.hosts));
  const reason = `<strong>${name(offer)} · ${count === 1 ? 'Job' : 'Jobs'} ${ids} · ${count} ${o.status}</strong>
    <p>Shortfall at latest start (hour ${o.decisionHour}) was ${o.shortfallHosts} ${o.shortfallHosts === 1 ? 'host' : 'hosts'}${count > 1 ? ' per order' : ''}.
    ${count === 1 ? 'This job' : 'Each order'} needs ${o.hosts} on one fabric. The largest free group has ${o.largestFreeHosts}.</p>`;
  if (!later) return `<article>${reason}<p>No later qualifying snapshot in this period.</p></article>`;
  const end = later.startHour + o.durationHours;
  const diff = end - data.deadlineHours;
  const timing = diff ? hours(Math.abs(diff))+(diff > 0 ? ' late' : ' early') : 'exactly at the deadline';
  const rule = data.waitAllowed ? 'That misses the finish deadline.' : 'A later start violates immediate service.';
  return `<article>${reason}<p class="sub"><b>Illustration only · outside this result</b><br>
    At hour ${later.startHour}, ${later.fabrics.map(f => f.id+' has '+f.free+' free').join(' and ')}.
    One job starting then would finish at ${end}, ${timing}. ${rule}
    No retry or billing. This snapshot does not guarantee a full service window.</p></article>`;
}

function events(data) {
  return sorted([0, data.deadlineHours, data.horizonHours,
    ...data.offers.flatMap(o => o.ledger.map(row => row.startHour))]);
}

function causes(data,h) {
  const reasons = [];
  if (h === 0) reasons.push('Period begins');
  if (data.releaseHour && h === data.releaseHour) reasons.push('Maintenance ends');
  if (data.offers[0].orders.length && h === lastStart(data.offers[0])) reasons.push('Last start');
  const jobs = data.offers.flatMap(o => o.orders);
  if (jobs.some(o => o.finishHour === h)) reasons.push('Completions');
  if (jobs.some(o => o.startHour === h)) reasons.push('Starts');
  if (jobs.some(o => o.status !== 'served' && o.decisionHour === h)) reasons.push(data.waitAllowed ? 'Expiry' : 'Refusal');
  if (h === data.deadlineHours) reasons.push('Finish deadline');
  if (h === data.horizonHours) reasons.push('Period ends');
  return reasons.join(' · ');
}

function eventDetail(data, offer, h) {
  const ended = h === data.horizonHours;
  const before = [], after = [];
  if (!h && data.releaseHour) before.push('Maintenance begins on A.');
  if (h && h === data.releaseHour) before.push('Maintenance ends on A.');
  const row = offer.ledger.find(r => r.startHour <= h && h < r.endHour);
  const rows = row?.fabrics.map(f => {
    const starts = offer.orders.filter(o => o.fabric === f.id && o.startHour === h);
    return [f.id, f.free + sum(starts,o => o.hosts), f.free];
  });
  for (const {order:o,ids,count} of groups(offer)) {
    const label = (count === 1 ? 'Job ' : 'Jobs ') + ids;
    if (o.finishHour === h) before.push(`${label} finished on ${o.fabric}.`);
    if (o.startHour === h) after.push(`${label} started on ${o.fabric}.`);
    if (h < o.decisionHour) after.push(label+' waiting.');
    if (o.status !== 'served' && o.decisionHour === h)
      after.push(`${label} ${o.status}. Short by ${o.shortfallHosts} per order.`);
  }
  if (ended) after.push(`${offer.completedCount} of ${offer.orders.length} completed · ${fmt(offer.billedGpuHours)} GPU-hours billed.`);
  return `<article data-event><h4>${name(offer)}</h4>
    ${before.length ? '<p>'+before.join(' ')+'</p>' : ''}
    ${rows ? table('Free hosts at hour '+h+' · '+name(offer),['Fabric','Before starts','After starts'],rows,'free') : ''}
    <p>${after.join(' ') || 'No new decisions.'}</p></article>`;
}

function timeline(data) {
  const ticks = events(data);
  const node = document.createElement('section');
  node.className = 'timeline';
  node.innerHTML = `<div class="between"><h3>Step through the schedule</h3>
    <div class="controls"><button class="secondary" id="previous" aria-label="Previous event">←</button>
    <select id="event-hour" aria-label="Event hour">${ticks.map(h => `<option value="${h}">Hour ${h}</option>`).join('')}</select>
    <button class="secondary" id="next" aria-label="Next event">→</button></div></div>
    <div class="ticks" aria-hidden="true">${ticks.map((h,i)=>`<div><b>Hour ${h}</b>${i+1 < ticks.length ? ' +'+(ticks[i+1]-h)+'h' : ' · End'}</div>`).join('')}</div>
    <small>Event order · spacing does not show elapsed time</small>
    <h4 class="cause"></h4><div class="grid"></div>`;
  const select = node.querySelector('select');
  const prev = node.querySelector('#previous'), next = node.querySelector('#next');
  let index = ticks.indexOf(lastStart(data.offers[0]));
  function move(to, announce = true) {
    if (to < 0 || to >= ticks.length) return;
    try {
      index = to;
      const h = ticks[index];
      const title = 'Hour '+h+' · '+causes(data,h);
      select.value = String(h);
      prev.ariaDisabled = String(index === 0);
      next.ariaDisabled = String(index === ticks.length-1);
      node.querySelectorAll('.ticks div').forEach((tick,i)=>tick.classList.toggle('current',i === index));
      node.querySelector('.cause').textContent = title;
      node.querySelector('.grid').innerHTML = data.offers.map(o => eventDetail(data,o,h)).join('');
      if (announce) status.textContent = title+'. '+[...node.querySelectorAll('[data-event]')].map(a =>
        a.querySelector('h4').textContent+' '+[...a.querySelectorAll('p')].map(p=>p.textContent).join(' ')).join(' ');
    } catch (e) {
      if (!announce) throw e;
      clear(unavailable);
    }
  }
  prev.onclick = () => move(index-1);
  next.onclick = () => move(index+1);
  select.onchange = () => move(select.selectedIndex);
  move(index,false);
  return node;
}

function details(data) {
  const billing = data.offers.map(o => {
    const installed = o.installedGpuHours;
    const hundredths = Math.floor((20000*o.billedGpuHours + installed)/(2*installed));
    return [name(o), ...[o.requestedGpuHours,o.servedGpuHours,o.billedGpuHours,installed,
      o.deniedGpuHours,o.expiredGpuHours].map(fmt), installed ? (hundredths/100).toFixed(2)+'%' : '—'];
  });
  const orders = data.offers.flatMap(o => groups(o).map(({order:j,ids,count}) =>
    [name(o),ids,count,j.hosts,j.fabric ?? '—',fmt(j.decisionHour),fmt(j.startHour),fmt(j.finishHour),
      j.latestStartHour,j.status,j.status === 'served' ? '—' : 'Short by '+j.shortfallHosts]));
  const ledger = data.offers.flatMap(o => o.ledger.flatMap(r =>
    r.fabrics.map(f => [name(o),r.startHour,r.endHour,f.id,f.held,f.occupied,f.free])));
  const billingTable = table('Billing over 730 hours · GPU-hours',
    ['Layout','Requested','Served','Billed','Installed','Denied','Expired','Share billed'],billing,'billing');
  const orderTable = orders.length ? table('Orders · elapsed hours',
    ['Layout','IDs','Count','Hosts each','Fabric','Decision','Start','Finish','Last start','Status','Reason'],orders,'order') : '';
  const ledgerTable = table('Host inventory by interval · after starts',
    ['Layout','Start','End','Fabric','Held','Occupied','Free'],ledger,'ledger');
  return `<section class="tables"><h3>Check the numbers</h3>
    <p>Only hours served are billed. Waiting, denials and expiries add no charges. The installed total includes maintenance.</p>
    ${billingTable}${orderTable}
    <p>Each interval includes the start hour and ends just before the next one. Jobs release their hosts at the finish hour.</p>
    ${ledgerTable}</section>`;
}

// Only the two examples where all hosts are available at the last start.
// The jobs overlap at hour 1 and their combined width exceeds either fabric.
function splitCheck(data) {
  const total = 120;
  const layouts = data.offers.map(offer => {
    const [large, small] = offer.fabrics.map(f => f.installedHosts);
    return {large, small, label: large+' + '+small};
  });
  const bands = [];
  for (let hosts = total / 2; hosts < total; hosts++) {
    const fit = layouts.find(f => hosts <= f.large && total - hosts <= f.small);
    if (bands.length && bands.at(-1).fit === fit) bands.at(-1).end = hosts;
    else bands.push({start:hosts, end:hosts, fit});
  }

  const panel = document.createElement('details');
  panel.id = 'split-check';
  panel.innerHTML = `<summary>Which layout fits? Try two jobs totaling 120 hosts</summary>
    <p>One 80-host job fits on the 95-host fabric. Add a 40-host job and the second fabric has only 31 hosts.
      Neither 63-host fabric can take the 80-host job.</p>
    <p>Keep demand fixed at 120 hosts × 8 GPUs × 365 hours = 350,400 GPU-hours.
      Both jobs must be running by hour 1, when maintenance ends. Each needs its own fabric because no fabric holds all 120 hosts.</p>
    <label for="larger-job">Hosts in the larger job</label>
    <input id="larger-job" type="range" min="${total / 2}" max="${total - 1}" step="1" value="${data.offers[0].orders[0].hosts}">
    <p id="split-result" aria-live="polite" aria-atomic="true"></p>
    <p>Which layout fits both jobs by larger job size?</p>
    <ul>${bands.map(b => `<li>${b.start}–${b.end} hosts<strong>${b.fit?.label ?? 'Neither'}</strong></li>`).join('')}</ul>
    <p>This check leaves the original schedule and billing unchanged.</p>`;
  const slider = panel.querySelector('input');
  const items = panel.querySelectorAll('li');
  function update() {
    const hosts = slider.valueAsNumber;
    const index = bands.findIndex(b => hosts <= b.end);
    const {fit} = bands[index];
    items.forEach((item,i) => item.classList.toggle('current', i === index));
    const verdict = fit ? 'Only '+fit.label : 'Neither layout';
    panel.querySelector('#split-result').textContent =
      `${hosts} + ${total - hosts} hosts. ${verdict} can finish both jobs by hour ${data.deadlineHours}.`;
  }
  slider.oninput = update;
  update();
  return panel;
}

function render(data) {
  const root = document.createElement('div');
  const title = headline(data);
  const failures = data.offers.flatMap(o => groups(o).map(g => illustration(o,g,data))).join('');
  root.innerHTML = `${assumptions(data)}
    <div class="heading"><h2 id="comparison" tabindex="-1">Schedule comparison</h2>
      <span>Host counts only · physical delivery unverified</span></div>
    <p class="verdict">${title}</p>
    <div class="grid">${data.offers.map(o => overview(data,o)).join('')}</div>`;
  if (data.caseId === 'deadline' || data.caseId === 'wide') root.append(splitCheck(data));
  root.append(timeline(data));
  if (failures) root.insertAdjacentHTML('beforeend',
    `<section class="failure"><h3>Why orders went unserved</h3>${failures}</section>`);
  root.insertAdjacentHTML('beforeend',details(data));
  return root;
}

function clear(message) {
  results.replaceChildren();
  byId('jump').hidden = true;
  status.className = message ? 'notice' : 'sr';
  status.textContent = message;
}

function show() {
  clear('');
  byId('instruction').hidden = true;
  const id = scenario.value;
  try {
    const data = window.compareSchedule({version:'S1',caseId:id});
    if (data && Object.hasOwn(data,'error')) {
      fields(data,'error');
      return clear(['invalid-request','unsupported-case'].includes(data.error)
        ? 'Select a listed scenario and try again.' : unavailable);
    }
    validate(data,id);
    const view = render(data);
    const counts = data.offers.map(o => `${name(o)} finished ${o.completedCount} of ${o.orders.length}`);
    results.replaceChildren(view);
    byId('jump').hidden = false;
    const summary = [scenario.selectedOptions[0].label,...counts, 'Hour '+lastStart(data.offers[0])];
    status.textContent = summary.join('. ')+'. '+headline(data)+' Results follow under Schedule comparison.';
  } catch {
    clear(unavailable);
  }
}

scenario.onchange = () => {
  clear('');
  byId('instruction').hidden = false;
};
byId('show').onclick = show;
byId('reset').onclick = () => {
  if (scenario.value !== 'deadline') {
    // A live selection change during Reset interrupts the verdict in Firefox/Orca.
    // Restore the options together while keeping the original control and focus.
    scenario.replaceChildren(...scenario.cloneNode(true).children);
    scenario.value = 'deadline';
  }
  show();
};
scenario.value = 'deadline';
show();
})();
