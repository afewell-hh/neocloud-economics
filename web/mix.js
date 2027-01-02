const form = document.getElementById('mix');
const results = document.getElementById('results');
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

function update() {
  const invalid = form.querySelector('input:invalid');
  for (const field of form.querySelectorAll('input')) {
    if (field.validity.valid) field.removeAttribute('aria-invalid');
    else field.setAttribute('aria-invalid', 'true');
  }
  if (invalid) {
    results.replaceChildren();
    statusLine.textContent = '';
    const group = invalid.closest('fieldset').querySelector('legend').textContent;
    error.textContent = group + ' · ' + invalid.labels[0].textContent +
      ' needs a whole number from ' + invalid.min + ' to ' + invalid.max + '.';
    return;
  }
  error.textContent = '';
  const input = Object.fromEntries([...new FormData(form)].map(([key,value]) => [key, Number(value)]));
  const data = compareMix(input);
  if (!data.orders) {
    results.replaceChildren();
    statusLine.textContent = 'No orders. Increase either order count to compare demand coverage.';
    return;
  }
  results.innerHTML = `<div class="cards">${data.layouts.map((layout,i) => card(input,data,layout,i)).join('')}</div>
    <p class="note">Each layout has ${fmt(data.installed)} installed GPU-hours over the ${data.horizon}-hour window.</p>`;
  statusLine.textContent = data.layouts.map((layout,i) =>
    'Layout ' + (i ? 'B' : 'A') + ' serves ' + share(layout.singles + layout.multi, data.orders) +
    ' of orders and ' + share(layout.served, data.requested) + ' of requested GPU-hours.').join(' ');
}

form.oninput = update;
form.onsubmit = event => event.preventDefault();
form.onreset = () => setTimeout(update, 0);
document.getElementById('short').onclick = () => {
  form.reset();
  form.elements.singles.value = 256;
  form.elements.singleHours.value = 730;
  form.elements.multiHours.value = 1;
};
update();
