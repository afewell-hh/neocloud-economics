const form = document.getElementById('mix');
const results = document.getElementById('results');
const policies = document.getElementById('policies');
const policyResults = document.getElementById('policy-results');
const statusLine = document.getElementById('status');
const error = document.getElementById('error');
const fmt = n => n.toLocaleString('en-US');
const defaults = {hosts: 256, groupsA: 2, groupsB: 4};

for (const [name, options] of Object.entries(choices)) {
  for (const value of options) {
    form.elements[name].add(new Option(fmt(value), value, value === defaults[name], value === defaults[name]));
  }
}
for (const [name, [min, max]] of Object.entries(limits)) {
  const field = form.elements[name];
  field.min = min;
  field.max = max;
  field.step = 1;
  field.setAttribute('aria-describedby', 'error');
}

function share(part, total) {
  const hundredths = Math.floor((20000 * part + total) / (2 * total));
  if (part && !hundredths) return 'under 0.01%';
  if (part < total && hundredths === 10000) return 'over 99.99%';
  return (hundredths / 100) + '%';
}

function metric(title, part, total) {
  const percent = share(part, total);
  return `<div class="metric"><div class="row"><span>${title}</span><strong>${percent}</strong></div>
    <div class="track" aria-hidden="true"><div style="width:${100 * part / total}%"></div></div>
    <p>${fmt(part)} of ${fmt(total)}</p></div>`;
}

function explain(input, layout) {
  const {width, hosts} = input;
  const {capacity, multi} = layout;
  const reasons = [];
  if (multi < input.multi) {
    const free = hosts - multi * width;
    if (width > capacity) {
      reasons.push(`Each multi-host order needs ${fmt(width)} hosts. One fabric has only ${fmt(capacity)}.`);
    } else if (free >= width) {
      reasons.push(`Before singles, ${fmt(free)} hosts are free across fabrics. Only ${fmt(capacity % width)} per fabric remain together, short of ${fmt(width)}.`);
    } else {
      reasons.push(`Before singles, ${fmt(free)} free hosts remain. The next order needs ${fmt(width)}.`);
    }
  }
  if (layout.singles < input.singles) {
    const missed = input.singles - layout.singles;
    reasons.push(`No hosts remain for ${fmt(missed)} more single-host ${missed === 1 ? 'order' : 'orders'} at the start.`);
  }
  return reasons.join(' ') || 'All orders fit at the requested start.';
}

function card(input, data, layout, index) {
  const {groups, capacity, singles, multi, served, denied, idle} = layout;
  return `<article>
    <div class="tag">Layout ${index ? 'B' : 'A'}</div>
    <h3>${groups} ${groups === 1 ? 'fabric' : 'fabrics'} × ${fmt(capacity)} hosts</h3>
    ${metric('Orders served', singles + multi, data.orders)}
    ${metric('GPU-hours served', served, data.requested)}
    <dl>
      <div><dt>Multi-host orders served</dt><dd>${input.multi ? fmt(multi)+' / '+fmt(input.multi) : 'None requested'}</dd></div>
      <div><dt>Single-host orders served</dt><dd>${input.singles ? fmt(singles)+' / '+fmt(input.singles) : 'None requested'}</dd></div>
      <div><dt>Declined GPU-hours</dt><dd>${fmt(denied)}</dd></div>
      <div><dt>Idle GPU-hours</dt><dd>${fmt(idle)}</dd></div>
    </dl>
    <p class="reason">${explain(input, layout)}</p>
  </article>`;
}

function policyCard({base, packed, spread}, index) {
  const first = base.layouts[index];
  const pack = packed[index];
  const rotate = spread[index];
  const label = index ? 'B' : 'A';
  function row(name, layout) {
    return `<tr><th scope="row">${name}</th>
      <td>${fmt(layout.singles + layout.multi)}<small>${fmt(layout.multi)} multi-host</small></td>
      <td>${fmt(layout.served)}</td></tr>`;
  }
  const free = layout => layout.free.map(n => `<span>${fmt(n)}</span>`).join(' ');
  const difference = Math.abs(pack.multi - rotate.multi);
  const finding = difference
    ? `${pack.multi > rotate.multi ? 'Packing' : 'Spreading'} admits ${fmt(difference)} more multi-host ${difference === 1 ? 'order' : 'orders'} than ${pack.multi > rotate.multi ? 'spreading' : 'packing'}.`
    : 'Packing and spreading serve the same mix.';
  return `<article>
    <div class="tag">Layout ${label}</div>
    <table>
      <caption>${first.groups} × ${fmt(first.capacity)} hosts · Work served</caption>
      <thead><tr><th scope="col">Policy</th><th scope="col">Orders</th><th scope="col">GPU-hours</th></tr></thead>
      <tbody>${row('Multi-host first', first)}${row('Pack singles', pack)}${row('Spread singles', rotate)}</tbody>
    </table>
    <p>Free hosts after singles, before multi-host orders. Each number represents one fabric.</p>
    <dl><div><dt>Pack singles</dt><dd>${free(pack)}</dd></div>
        <div><dt>Spread singles</dt><dd>${free(rotate)}</dd></div></dl>
    <p class="reason">${finding}</p>
  </article>`;
}

function clearComparison() {
  results.replaceChildren();
  policies.hidden = true;
  policyResults.replaceChildren();
}

const arrival = document.getElementById('arrival');
const laterFields = Object.keys(arrivalLimits).map(key => {
  const field = document.getElementById('arrival-' + key);
  field.min = 1;
  field.max = arrivalLimits[key];
  field.setAttribute('aria-describedby', 'arrival-error');
  field.oninput = updateArrival;
  return {key, field};
});
const boundaries = document.getElementById('boundaries');
const laterResults = document.getElementById('arrival-results');
const laterStatus = document.getElementById('arrival-status');
const laterError = document.getElementById('arrival-error');
let initial;
const steps = document.getElementById('steps');
const appendOrder = document.getElementById('append');
const removeOrder = document.getElementById('remove');
const defaultOrder = () => Object.fromEntries(laterFields.map(({key, field}) => [key, Number(field.defaultValue)]));
let orders = [defaultOrder()];
let selected = 0;

const policyNames = {multiFirst: 'Multi-host first', packed: 'Pack singles', spread: 'Spread singles'};
const compareFit = document.getElementById('compare-fit');
const fitMode = document.getElementById('fit-mode');
const fitLayout = document.getElementById('fit-layout');
const fitPolicy = document.getElementById('fit-policy');
for (const [key, name] of Object.entries(policyNames)) fitPolicy.add(new Option(name, key));
for (const control of [compareFit, fitMode, fitLayout, fitPolicy]) control.onchange = updateArrival;

function showFits(order) {
  const timing = fitMode.value === 'expiry';
  const histories = timing ? compareExpiry(initial, orders) : compareFits(initial, orders);
  const [left, right] = timing ? [histories.best, histories.expiry] : [histories.first, histories.best];
  const [leftName, rightName] = timing ? ['Best fit', 'Release timing'] : ['First fit', 'Best fit'];
  const index = Number(fitLayout.value);
  const groups = index ? initial.groupsB : initial.groupsA;
  const pick = history => history[selected][fitPolicy.value][index];
  const a = pick(left);
  const b = pick(right);
  const decision = result => result.fabric ? 'Fabric ' + result.fabric : 'Declined';
  const difference = b.served - a.served;
  const lead = difference
    ? `${difference > 0 ? rightName : leftName} has accepted ${fmt(Math.abs(difference))} more GPU-hours.`
    : 'Both rules have accepted the same number of GPU-hours.';
  const action = row => row.fabric ? 'uses fabric ' + row.fabric : 'declines';
  laterStatus.textContent = `Order ${selected+1} · Hour ${order.at} · ${groups} × ${fmt(initial.hosts / groups)} hosts. ${leftName} ${action(a)}. ${rightName} ${action(b)}. ${lead} Requests total ${fmt(left[selected].requested)} GPU-hours.`;

  function card(name, result) {
    const spaces = result.free.map((before, i) => {
      const chosen = result.fabric === i+1;
      const after = chosen ? before - order.width : before;
      let detail = '';
      if (timing) {
        const clear = result.clearAt[i];
        const added = result.added[i];
        const score = added === null ? 'Doesn’t fit' : `If placed here: +${added} h`;
        detail = `<dd class="timing">Clear hour ${clear} → ${chosen ? clear + added : clear}<br>${score}</dd>`;
      }
      return `<div class="${chosen ? 'chosen' : ''}"><dt>Fabric ${i+1}</dt><dd>${fmt(before)} → ${fmt(after)}</dd>${detail}</div>`;
    });
    return `<article>
      <div class="row"><h3>${name}</h3><strong>${decision(result)}</strong></div>
      <p>Free hosts before → after this order</p>
      <dl class="fit-inventory">${spaces.join('')}</dl>
      <div class="row"><span>GPU-hours accepted to date</span><strong>${fmt(result.served)}</strong></div>
      <div class="row"><span>GPU-hours declined to date</span><strong>${fmt(result.denied)}</strong></div>
    </article>`;
  }
  laterResults.innerHTML = card(leftName, a) + card(rightName, b);
}

function arrivalCard(data, index) {
  const groups = index ? initial.groupsB : initial.groupsA;
  function row(name, result) {
    const decision = result.fabric ? 'Fits on fabric ' + result.fabric : 'Declined';
    return `<div class="decision">
      <div class="row"><strong>${name}</strong><span class="${result.fabric ? 'fits' : 'declined'}">${decision}</span></div>
      <p>Free hosts by fabric</p>
      <div class="inventory">${result.free.map(n => `<span>${fmt(n)}</span>`).join(' ')}</div>
      <div class="row"><span>GPU-hours accepted to date</span><strong>${fmt(result.served)}</strong></div>
    </div>`;
  }
  return `<article><div class="tag">Layout ${index ? 'B' : 'A'}</div>
    <h3>${groups} × ${fmt(initial.hosts / groups)} hosts</h3>
    ${Object.entries(policyNames).map(([key,name]) => row(name, data[key][index])).join('')}</article>`;
}

function loadOrder(index) {
  selected = index;
  for (const {key, field} of laterFields) {
    const value = orders[index][key];
    field.value = Number.isFinite(value) ? value : '';
  }
}

function selectOrder(index) {
  loadOrder(index);
  updateArrival();
}

function showSteps() {
  while (steps.childElementCount > orders.length) steps.lastElementChild.remove();
  orders.forEach((order, i) => {
    let button = steps.children[i];
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.onclick = () => selectOrder(i);
      steps.append(button);
    }
    button.setAttribute('aria-pressed', String(i === selected));
    button.textContent = `Order ${i+1} · ${Number.isFinite(order.at) ? 'Hour '+order.at : 'Set hour'}`;
  });
  document.getElementById('order-title').textContent = `Later order ${selected+1} of ${orders.length}`;
  removeOrder.disabled = orders.length === 1;
}

appendOrder.onclick = () => {
  const last = orders.at(-1);
  orders.push({...last, at: Math.min(last.at + 1, arrivalLimits.at)});
  selectOrder(orders.length - 1);
  steps.lastElementChild.focus();
};
removeOrder.onclick = () => {
  orders.pop();
  selectOrder(orders.length - 1);
  steps.lastElementChild.focus();
};

function updateArrival() {
  document.getElementById('first-rule').hidden = fitMode.value === 'expiry';
  document.getElementById('expiry-rule').hidden = fitMode.value !== 'expiry';
  document.getElementById('fit-options').hidden = !compareFit.checked;
  const order = orders[selected];
  for (const {key, field} of laterFields) order[key] = field.valueAsNumber;
  showSteps();
  showBoundaries();
  let message = '';
  orders.forEach((item, i) => {
    for (const {key, field} of laterFields) {
      const value = item[key];
      const outOfOrder = key === 'at' && i > 0 && value < orders[i-1].at;
      const invalid = !Number.isInteger(value) || value < 1 || value > arrivalLimits[key];
      if (i === selected) {
        if (invalid || outOfOrder) field.setAttribute('aria-invalid', 'true');
        else field.removeAttribute('aria-invalid');
      }
      if (invalid) message ||= `Order ${i+1} · ${field.labels[0].textContent} needs a whole number from 1 to ${field.max}.`;
      else if (outOfOrder) message ||= `Order ${i+1} must arrive at hour ${orders[i-1].at} or later.`;
    }
  });
  appendOrder.disabled = !!message || orders.length === maxArrivals;
  laterError.textContent = initial ? message : 'Correct the fleet and orders above to test a later reservation.';
  if (!initial || message) {
    laterResults.replaceChildren();
    laterStatus.textContent = '';
    return;
  }
  if (compareFit.checked) return showFits(order);
  const data = compareArrivals(initial, orders)[selected];
  const verdicts = ['A','B'].map((label, i) => {
    const fits = Object.keys(policyNames).filter(key => data[key][i].fabric !== null);
    const rules = fits.length === 3 ? 'all three policies' : fits.map(key => policyNames[key]).join(' and ');
    return 'Layout ' + label + (fits.length ? ' fits the order under ' + rules : ' declines under all three policies');
  });
  laterStatus.textContent = `Order ${selected+1} at hour ${order.at} · ${verdicts.join('. ')}. Requests through this step total ${fmt(data.requested)} GPU-hours.`;
  laterResults.innerHTML = arrivalCard(data, 0) + arrivalCard(data, 1);
}

function showBoundaries() {
  const times = new Set();
  const first = orders[selected - 1]?.at ?? 1;
  const last = orders[selected + 1]?.at ?? arrivalLimits.at;
  function addEnd(end) {
    for (const hour of [end - 1, end]) {
      if (Number.isInteger(hour) && hour >= first && hour <= last && hour >= 1 && hour <= arrivalLimits.at) {
        times.add(hour);
      }
    }
  }
  if (initial) {
    if (initial.singles) addEnd(initial.singleHours);
    if (initial.multi) addEnd(initial.multiHours);
    for (const prior of orders.slice(0, selected)) addEnd(prior.at + prior.hours);
  }
  // Keep focus on a shortcut when it changes the selected arrival time.
  const sorted = [...times].sort((a,b) => a - b);
  if (boundaries.dataset.times === sorted.join()) return;
  boundaries.dataset.times = sorted.join();
  boundaries.replaceChildren();
  for (const hour of sorted) {
    const button = document.createElement('button');
    button.textContent = 'Hour ' + hour;
    button.onclick = () => {
      document.getElementById('arrival-at').value = hour;
      updateArrival();
    };
    boundaries.append(button);
  }
}

function setInitial(input) {
  initial = input;
  updateArrival();
}

function update() {
  const invalid = form.querySelector('input:invalid');
  for (const field of form.querySelectorAll('input')) {
    if (field.validity.valid) field.removeAttribute('aria-invalid');
    else field.setAttribute('aria-invalid', 'true');
  }
  if (invalid) {
    clearComparison();
    setInitial(null);
    statusLine.textContent = '';
    const group = invalid.closest('fieldset').querySelector('legend').textContent;
    error.textContent = group + ' · ' + invalid.labels[0].textContent +
      ' needs a whole number from ' + invalid.min + ' to ' + invalid.max + '.';
    return;
  }
  error.textContent = '';
  const input = Object.fromEntries([...new FormData(form)].map(([key,value]) => [key, Number(value)]));
  setInitial(input);
  const comparison = comparePolicies(input);
  const data = comparison.base;
  if (!data.orders) {
    clearComparison();
    statusLine.textContent = 'No orders. Increase either order count to compare demand coverage.';
    return;
  }
  results.innerHTML = `<a class="jump" href="#policy-title">Compare admission policies ↓</a>
    <div class="cards">${data.layouts.map((layout,i) => card(input,data,layout,i)).join('')}</div>
    <p class="note">Each layout has ${fmt(data.installed)} installed GPU-hours over the ${data.horizon}-hour window.</p>`;
  policyResults.innerHTML = data.layouts.map((_, i) => policyCard(comparison, i)).join('');
  policies.hidden = false;
  statusLine.textContent = data.layouts.map((layout,i) =>
    'Layout ' + (i ? 'B' : 'A') + ' serves ' + share(layout.singles + layout.multi, data.orders) +
    ' of orders and ' + share(layout.served, data.requested) + ' of requested GPU-hours.').join(' ');
}

form.oninput = update;
form.onsubmit = event => event.preventDefault();
form.onreset = () => {
  compareFit.checked = false;
  fitMode.selectedIndex = 0;
  fitLayout.selectedIndex = 0;
  fitPolicy.selectedIndex = 0;
  orders = [defaultOrder()];
  loadOrder(0);
  setTimeout(update, 0);
};
document.getElementById('arrival-link').onclick = () => { arrival.open = true; };
function releaseExample() {
  form.reset();
  form.elements.singles.value = 96;
  form.elements.singleHours.value = 12;
  form.elements.multi.value = 2;
  form.elements.width.value = 80;
  form.elements.multiHours.value = 48;
}
document.getElementById('release-example').onclick = releaseExample;
document.getElementById('sequence-example').onclick = () => {
  releaseExample();
  for (const at of [48, 49, 60]) orders.push({at, width: 128, hours: 24});
};
function placementExample(mode, sequence) {
  form.reset();
  form.elements.singles.value = 0;
  form.elements.width.value = 80;
  form.elements.multiHours.value = 3;
  orders = sequence;
  fitMode.value = mode;
  compareFit.checked = true;
  loadOrder(1);
}
document.getElementById('fit-example').onclick = () => placementExample('first', [
  {at: 1, width: 96, hours: 4},
  {at: 3, width: 32, hours: 12},
  {at: 4, width: 128, hours: 24},
  {at: 5, width: 128, hours: 12}
]);
document.getElementById('expiry-example').onclick = () => placementExample('expiry', timingOrders(128));
document.getElementById('short').onclick = () => {
  form.reset();
  form.elements.singles.value = 256;
  form.elements.singleHours.value = 730;
  form.elements.multiHours.value = 1;
};
document.getElementById('gaps').onclick = () => {
  form.reset();
  form.elements.singles.value = 96;
  form.elements.multi.value = 2;
  form.elements.width.value = 80;
};
update();

// Keep the handback example independent of the editable fleet and order history.
const holdLayout = document.getElementById('hold-layout');
const holdWidth = document.getElementById('hold-width');
const holdPriority = document.getElementById('hold-priority');
const heldField = document.getElementById('held');
const holdButtons = document.getElementById('hold-buttons');
for (const n of [0, 1, 32, 33, 80]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = n;
  button.dataset.held = n;
  button.onclick = () => {
    heldField.value = n;
    showTurnaround();
  };
  holdButtons.append(button);
}

function showWindow(width, held, layout, status, results) {
  const fixed = compareWindow(width, held, 'fixed');
  const queued = compareWindow(width, held, holdPriority.value);

  function effect(rule) {
    const {wide, next} = queued[rule][layout];
    if (wide.start === 3) return next.start ? 'Both requests start on time.'
      : `The ${width}-host request starts on time. The 64-host request is declined.`;
    if (!wide.start) return `The ${width}-host customer waits an hour and is still declined. The 64-host request fits.`;
    if (next.start) return 'Waiting recovers one more booking. Both customers start at hour 4.';
    return `The ${width}-host customer gets the slot instead of the 64-host customer. The booking count stays the same.`;
  }

  function decision(customer) {
    const start = customer.start ? `Hour ${customer.start} · fabric ${customer.fabric}` : 'Declined';
    return customer.wait ? `Waited 1 h · ${start}` : start;
  }

  function card(rule, name) {
    const row = queued[rule][layout];
    const base = fixed[rule][layout];
    return `<article><h3>${name}</h3>
      <div class="metric"><strong>${fmt(row.served)} GPU-hours</strong> · ${row.accepted} of 5 booked</div>
      <p>Fixed starts with the same hold would book ${fmt(base.served)} GPU-hours across ${base.accepted} of 5 requests.</p>
      <dl>
        <div><dt>${width} hosts · requested hour 3</dt><dd>${decision(row.wide)}</dd></div>
        <div><dt>64 hosts · requested hour 4</dt><dd>${decision(row.next)}</dd></div>
      </dl></article>`;
  }
  const best = effect('best');
  const timing = effect('expiry');
  status.textContent = layout === 1
    ? 'Each fabric has only 64 hosts. The opening and hour 3 requests are declined immediately. No hosts are held and nobody waits.'
    : best === timing ? `Both rules serve the same customers. ${best}`
      : `Best fit — ${best} Release timing — ${timing}`;
  results.innerHTML = card('best', 'Best fit') + card('expiry', 'Release timing');
}

function showTurnaround() {
  const layout = Number(holdLayout.value);
  const width = Number(holdWidth.value);
  const declined = layout === 1;
  const held = declined ? 0 : heldField.valueAsNumber;
  const status = document.getElementById('hold-status');
  const results = document.getElementById('hold-results');
  const flexible = holdPriority.value !== 'fixed';
  document.getElementById('queue-terms').textContent = flexible
    ? 'If the hour 3 request fails, the customer allows a retry at hour 4 for a full 24 hours through hour 28. The new 64-host request has no prior reservation and cannot wait. Queue order decides who tries first. Placement decides which fabric to use.'
    : 'Fixed starts allow no waiting. Change the queue to let the hour 3 customer try again at hour 4 if the first attempt fails.';
  document.getElementById('held-label').hidden = holdButtons.hidden = declined;
  const invalid = !declined && !heldField.validity.valid;
  heldField.setAttribute('aria-invalid', invalid);
  for (const button of holdButtons.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', held === Number(button.dataset.held));
  }
  document.getElementById('hold-error').textContent = invalid ? 'Enter a whole number from 0 to 80.' : '';
  if (invalid) {
    status.textContent = '';
    results.replaceChildren();
    return;
  }

  if (flexible) return showWindow(width, held, layout, status, results);
  const run = compareTurnaround(width, held);
  const control = held ? compareTurnaround(width, 0) : run;
  const row = (rule, hour) => run[rule][hour - 1].multiFirst[layout];
  const best = row('best', 4).served;
  const timing = row('expiry', 4).served;
  const outcome = best === timing ? 'Both rules book ' + fmt(best) + ' GPU-hours.'
    : (best > timing ? 'Best fit' : 'Release timing') + ' books ' + fmt(Math.abs(best - timing)) + ' more GPU-hours.';
  const reason = declined ? 'A 64-host fabric cannot take the opening or the hour 3 request. There is no hold.'
    : `At hour 3, fabric 1 has ${row('best', 3).free[0]} hosts free under best fit and ${row('expiry', 3).free[0]} under release timing. The order needs ${width} together.`;
  status.textContent = `${reason} ${outcome} Turnaround uses ${run.unavailable[layout]} GPU-hours of capacity.`;

  function card(rule, name, policy) {
    function admission(hour) {
      const {free, fabric} = row(rule, hour);
      return `<div><dt>Hour ${hour} · ${free.join(' + ')} free</dt><dd>${fabric ? 'Fabric ' + fabric : 'Declined'}</dd></div>`;
    }
    const base = control[rule][3].multiFirst[layout].served;
    const split = !row(rule, 4).fabric && row(rule, 4).free.reduce((sum, n) => sum + n, 0) >= 64;
    return `<article><h3>${name}</h3>
      <p>${policy} At hour 2 it picks fabric ${row(rule, 2).fabric}.</p>
      <dl>${admission(3)}${admission(4)}
        <div><dt>Booked GPU-hours</dt><dd>${fmt(row(rule, 4).served)}</dd></div>
        <div><dt>With immediate reuse</dt><dd>${fmt(base)}</dd></div>
      </dl>
      ${split ? '<p>At hour 4, 64 hosts are free across the fleet. Neither fabric has 64 together.</p>' : ''}
    </article>`;
  }
  results.innerHTML = card('best', 'Best fit', 'Chooses the tightest space that fits.')
    + card('expiry', 'Release timing', 'Adds the fewest hours until a fabric clears.');
}

holdPriority.onchange = holdLayout.onchange = holdWidth.onchange = heldField.oninput = showTurnaround;
showTurnaround();

const podCase = document.getElementById('pod-case');
const podRetry = document.getElementById('pod-retry');
const podSplit = document.getElementById('pod-split');

function podMap(name, free, held, wide) {
  const busy = 128 - free - held - wide;
  const counts = [busy + ' earlier'];
  if (held) counts.push(held + ' in turnaround');
  if (wide) counts.push(wide + ' of 96');
  const marks = Object.entries({busy, held, wide, free}).map(([kind, n]) =>
    ('<i class="' + kind + '"></i>').repeat(n)).join('');
  return `<div class="pod-map">
    <div class="pod-count"><strong>Pod ${name} · ${free} free</strong><span>${counts.join(' · ')}</span></div>
    <div class="pod-grid" aria-hidden="true">${marks}</div>
  </div>`;
}

function showPods() {
  const data = comparePods(podCase.value, podRetry.checked, podSplit.checked);
  const {held, free3, local, aFirst, bFirst} = data;
  document.getElementById('pod-start').innerHTML =
    podMap('A', free3[0], held, 0) + podMap('B', free3[1], 0, 0);
  const rule = podCase.value === 'timing'
    ? 'Release timing picks the pod that adds the fewest hours until it clears.'
    : 'Best fit picks the tightest space that works.';
  document.getElementById('pod-dispatch').textContent =
    `${rule} At hour 4, ${held === 1 ? 'one host returns' : held + ' hosts return'} to A. The grids below show free hosts before the 64-host request.`;

  let summary;
  if (free3[0] + free3[1] < 96) {
    summary = 'Only 95 hosts are free at hour 3, even across both pods. ' +
      (local.wide.start ? 'Waiting lets all three strategies serve both customers locally.'
        : 'With fixed starts, all three decline the 96-host request.');
  } else {
    const a = aFirst.next.start
      ? 'Filling A first requires two simultaneous split bookings from hour 4 to hour 27.'
      : `Filling A first leaves ${aFirst.free4.join(' + ')} free. Neither pod can take 64 alone.`;
    const b = local.wide.start
      ? 'Filling B first serves both customers and starts the 96-host booking an hour earlier than waiting.'
      : 'Filling B first adds a booking compared with local placement.';
    const wait = local.wide.wait && !local.wide.start ? ' The local retry fails after an hour of waiting.' : '';
    summary = a + ' ' + b + wait;
  }
  document.getElementById('pod-status').textContent = summary;

  function allocation(customer) {
    if (!customer.start) return customer.wait ? 'Waited 1 h · declined' : 'Declined';
    const [a, b] = customer.hosts;
    const where = a && b ? `A ${a} + B ${b}` : `${a ? 'A' : 'B'} ${a || b}`;
    return `${customer.wait ? 'Waited 1 h · ' : ''}Hour ${customer.start} · ${where}`;
  }
  function card(name, row) {
    const {wide, next, free4, accepted, served} = row;
    const early = wide.start === 3;
    const action = early ? `A ${wide.hosts[0]} + B ${wide.hosts[1]} at hour 3`
      : wide.wait ? 'Try again at hour 4' : 'Decline at hour 3';
    const swap = accepted === local.accepted && !!wide.start !== !!local.wide.start;
    return `<article>
      <div class="tag">Hour 4 · ${row === local ? 'Local only' : 'Connected pods'}</div>
      <h3>${name}</h3>
      <p>96 hosts · ${action}</p>
      ${podMap('A', free4[0], 0, early ? wide.hosts[0] : 0)}
      ${podMap('B', free4[1], 0, early ? wide.hosts[1] : 0)}
      <dl><div><dt>64 hosts</dt><dd>${allocation(next)}</dd></div>
        <div><dt>96 hosts</dt><dd>${allocation(wide)}</dd></div></dl>
      ${swap ? '<p>The 96-host customer takes the place of the 64-host customer. The count stays the same.</p>' : ''}
      <div class="pod-total"><strong>${fmt(served)} GPU-hours</strong> · ${accepted} of 5 booked</div>
    </article>`;
  }
  document.getElementById('pod-results').innerHTML =
    card('Keep each booking local', local) + card('Fill A first on splits', aFirst) + card('Fill B first on splits', bFirst);
}

podCase.onchange = podRetry.onchange = podSplit.onchange = showPods;
showPods();

// The two reference rings stay visible while readers change the workload below.
function rankFigure(pattern, name, description) {
  const {pods, cross} = compareTraffic(pattern, true).bFirst.wide;
  const step = 360 / pods.length;
  const marks = pods.map((pod, i) => {
    const shape = pod === 0 ? '<rect class="rank-a" x="-3" y="-108" width="6" height="6"/>'
      : '<circle class="rank-b" cy="-105" r="3"/>';
    const tick = pod === pods[(i + 1) % pods.length] ? ''
      : '<path class="crossing" d="M0 -99V-81" transform="rotate(' + step / 2 + ')"/>';
    return `<g transform="rotate(${(i + 0.5) * step})">${shape}${tick}</g>`;
  });
  const count = cross[0] / endpointKiB;
  return `<figure>
    <svg viewBox="-115 -115 230 230" aria-hidden="true">
      <circle r="90" fill="none" stroke="#dce3ee" stroke-width="2"/>
      ${marks.join('')}
      <text y="3" class="rank-number">${count}</text>
      <text y="24">each way</text>
    </svg>
    <figcaption>
      <h3>${name}</h3>
      <p>${description}</p>
      <strong>${count * 2} cross-pod sends</strong>
      <span>${count} A → B · ${count} B → A</span>
    </figcaption>
  </figure>`;
}

function showTraffic() {
  const pattern = document.querySelector('#ranks input[name=pattern]:checked').value;
  const together = document.getElementById('phase-together').checked;
  const {local, aFirst, bFirst} = compareTraffic(pattern, together);
  const equal = pattern === 'equal';
  const destination = equal ? 'equally among all other hosts in its booking' : 'to its successor in the selected ring';
  document.getElementById('traffic-terms').textContent =
    `On one rail each host has one endpoint. It sends ${fmt(endpointKiB)} KiB ${destination}. ` +
    (equal ? 'That gives 63 KiB per peer for the 96-host customer and 95 KiB for the 64-host customer.' : '');

  const message = equal
    ? `Two splits send less across pods, but the busiest endpoint sends ${fmt(aFirst.maxSend)} KiB remotely versus ${fmt(bFirst.maxSend)} KiB with one split.`
    : `One split sends ${fmt(bFirst.total[0])} KiB each way, ${pattern === 'grouped' ? 'half' : '16 times'} the payload of two splits.`;
  document.getElementById('traffic-status').textContent = message +
    ` With two splits, ${together ? 'simultaneous' : 'consecutive'} phases peak at ${fmt(aFirst.peak[0])} KiB/s each way.`;

  function card(name, allocation, row) {
    const percent = 100 * row.total[0] / rankScale;
    return `<article>
      <h3>${name}</h3>
      <p>${allocation}</p>
      <div class="metric"><strong>${fmt(row.total[0])} KiB</strong> each way</div>
      <div class="track" aria-hidden="true"><div style="width:${percent}%"></div></div>
      <dl>
        <div><dt>Peak each way</dt><dd>${fmt(row.peak[0])} KiB/s</dd></div>
        <div><dt>Most sent remotely by one endpoint</dt><dd>${fmt(row.maxSend)} KiB</dd></div>
      </dl>
    </article>`;
  }
  document.getElementById('traffic-results').innerHTML =
    card('Local wait', '96 on A after an hour · 64 on B', local) +
    card('Two splits', '95 A + 1 B · 1 A + 63 B', aFirst) +
    card('One split', '32 A + 64 B · 64 on A', bFirst);
}

const rankScale = compareTraffic('alternating', true).bFirst.total[0];
document.getElementById('rank-rings').innerHTML =
  rankFigure('grouped', 'Grouped', '32 A ranks, then 64 B ranks.') +
  rankFigure('alternating', 'Alternating', '32 A–B pairs, then 32 more B ranks.');
for (const input of document.querySelectorAll('#ranks input')) input.onchange = showTraffic;
showTraffic();

function setupLocality() {
  const root = document.getElementById('locality');
  const part = id => root.querySelector('#locality-' + id);
  const data = compareLocality();
  const pair = values => values.join(' + ');
  const kib = value => fmt(value) + ' KiB';
  const rows = items => items.map(([label,value]) =>
    `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  function strip(label, counts) {
    const width = 100 * counts[0] / (counts[0] + counts[1]);
    return `<div class="leaf-strip"><span>${label}</span><b>${pair(counts)}</b>
      <div aria-hidden="true"><div style="width:${width}%"></div></div></div>`;
  }

  const histories = [data.packed,data.spread];
  part('grants').innerHTML = histories.map((row,i) => `<article>
    <strong>${i ? 'Earlier 32 split evenly' : 'Earlier 32 on one leaf'}</strong>
    ${strip('Assigned',row.grant)}
    ${strip('64 active',row.active64)}
    ${strip('65 active',row.active65)}
  </article>`).join('');
  part('ledger').textContent = `Both histories book ${fmt(data.bookedGpuHours)} GPU-hours across ${data.accepted} bookings. ` +
    '(80 × 3 + 64 × 11 + 32 × 10 + 64 × 24 + 96 × 24) host-hours × 8 GPUs. The hold is unbilled.';
  const {aligned,renamed,exchanged} = data.common;
  part('maps').innerHTML = `With identical membership, <strong>${aligned} hosts</strong> can stay together.
    Renaming the leaves still gives ${renamed}. Exchange 16 hosts between leaves on the last four rails
    and the largest shared group drops to <strong>${exchanged} hosts</strong>.`;
  part('budget').textContent = `Each active host sends ${kib(data.senderKiB)} per rail in one second, ` +
    `divided equally among 63 peers (${kib(data.senderKiB/63)} each).`;

  function metrics(title, payload) {
    return `<strong>${title}</strong><dl>${rows([
      ['Each of rails 1–4', kib(payload.each[0])],
      ['Each of rails 5–8', kib(payload.each[1])],
      ['Busiest rail', kib(payload.worst)],
      ['All eight rails', kib(payload.sum)]
    ])}</dl>`;
  }
  const choices = ['first','balanced'];
  for (const name of choices) {
    const choice = data[name];
    part(name).innerHTML = `<div class="row"><strong>${name === 'first' ? '16 from first map only' : '8 from each map only'}</strong>
      <span class="tag" hidden>Selected</span></div>
      <p>Rails 1–4 · ${pair(choice.splits[0])}<br>Rails 5–8 · ${pair(choice.splits[1])}</p>
      ${metrics('Replicated · '+kib(data.senderKiB)+' per rail',choice.replicated)}
      ${metrics('Striped · '+kib(data.senderKiB)+' shared',choice.striped)}`;
  }
  function showSelection() {
    const key = root.querySelector('input:checked').value;
    const {selected,splits,replicated} = data[key];
    const names = ['Both maps','First map only','Second map only','Neither'];
    part('members').innerHTML = rows(names.map((name,i) => [name, `${selected[i]} / ${data.assigned[i]}`]));
    part('splits').innerHTML = strip('Rails 1–4',splits[0]) + strip('Rails 5–8',splits[1]);
    for (const name of choices) part(name).querySelector('.tag').hidden = name !== key;
    part('status').textContent = `Rails 1–4 use ${pair(splits[0])} hosts. Rails 5–8 use ${pair(splits[1])}. ` +
      `Replicated one-way traffic reaches ${kib(replicated.worst)} on the busiest rail and ${kib(replicated.sum)} across all eight.`;
  }
  for (const input of root.querySelectorAll('input')) input.onchange = showSelection;
  showSelection();

  const {alternating,grouped} = data.ring96;
  part('ring').textContent = `With 64 + 32, each host sends ${kib(data.senderKiB)} to the next in a ring. ` +
    `The last sends to the first. Alternating 32 pairs then appending 32 hosts on the first leaf gives ` +
    `${alternating.sends} crossings each way (${kib(alternating.oneWay)}). Grouping by leaf gives ` +
    `${grouped.sends} each way (${kib(grouped.oneWay)}).`;
  part('senders').innerHTML = histories.map(({grant,equal96}) => `<article>
    <strong>${pair(grant)} hosts</strong>
    <dl>${rows([['First leaf → second',kib(equal96.oneWay)],
      ['Most sent across by one host',kib(equal96.maxSender)]])}</dl></article>`).join('');

  let openBeforePrint;
  window.addEventListener('beforeprint', () => {
    openBeforePrint ??= root.open;
    root.open = true;
  });
  window.addEventListener('afterprint', () => {
    if (openBeforePrint !== undefined) root.open = openBeforePrint;
    openBeforePrint = undefined;
  });
}
setupLocality();
