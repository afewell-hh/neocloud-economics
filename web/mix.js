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

const policyNames = {multiFirst: 'Multi-host first', packed: 'Pack singles', spread: 'Spread singles'};

function arrivalCard(data, index) {
  const groups = index ? initial.groupsB : initial.groupsA;
  function row(name, result) {
    const decision = result.fabric ? 'Fits on fabric ' + result.fabric : 'Declined';
    return `<div class="decision">
      <div class="row"><strong>${name}</strong><span class="${result.fabric ? 'fits' : 'declined'}">${decision}</span></div>
      <p>Free hosts by fabric</p>
      <div class="inventory">${result.free.map(n => `<span>${fmt(n)}</span>`).join(' ')}</div>
      <div class="row"><span>Total GPU-hours served</span><strong>${fmt(result.served)}</strong></div>
    </div>`;
  }
  return `<article><div class="tag">Layout ${index ? 'B' : 'A'}</div>
    <h3>${groups} × ${fmt(initial.hosts / groups)} hosts</h3>
    ${Object.entries(policyNames).map(([key,name]) => row(name, data[key][index])).join('')}</article>`;
}

function updateArrival() {
  const order = {};
  let message = '';
  for (const {key, field} of laterFields) {
    if (field.validity.valid) field.removeAttribute('aria-invalid');
    else {
      field.setAttribute('aria-invalid', 'true');
      message ||= field.labels[0].textContent + ' needs a whole number from 1 to ' + field.max + '.';
    }
    order[key] = field.valueAsNumber;
  }
  laterError.textContent = initial ? message : 'Correct the fleet and orders above to test a later reservation.';
  if (!initial || message) {
    laterResults.replaceChildren();
    laterStatus.textContent = '';
    return;
  }
  const data = compareArrival(initial, order);
  const verdicts = ['A','B'].map((label, i) => {
    const fits = Object.keys(policyNames).filter(key => data[key][i].fabric !== null);
    const rules = fits.length === 3 ? 'all three policies' : fits.map(key => policyNames[key]).join(' and ');
    return 'Layout ' + label + (fits.length ? ' fits the order under ' + rules : ' declines under all three policies');
  });
  laterStatus.textContent = `Hour ${order.at} · ${verdicts.join('. ')}. Both batches request ${fmt(data.requested)} GPU-hours in total.`;
  laterResults.innerHTML = arrivalCard(data, 0) + arrivalCard(data, 1);
}

function setInitial(input) {
  initial = input;
  boundaries.replaceChildren();
  if (input) {
    const times = new Set();
    for (const hours of [input.singles && input.singleHours, input.multi && input.multiHours]) {
      if (hours > 1) times.add(hours - 1);
      if (hours) times.add(hours);
    }
    for (const hour of [...times].sort((a,b) => a - b)) {
      const button = document.createElement('button');
      button.textContent = 'Hour ' + hour;
      button.onclick = () => {
        document.getElementById('arrival-at').value = hour;
        updateArrival();
      };
      boundaries.append(button);
    }
  }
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
  for (const {field} of laterFields) field.value = field.defaultValue;
  setTimeout(update, 0);
};
document.getElementById('arrival-link').onclick = () => { arrival.open = true; };
document.getElementById('release-example').onclick = () => {
  form.reset();
  form.elements.singles.value = 96;
  form.elements.singleHours.value = 12;
  form.elements.multi.value = 2;
  form.elements.width.value = 80;
  form.elements.multiHours.value = 48;
};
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
