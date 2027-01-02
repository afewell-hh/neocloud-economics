'use strict';

// node scripts/build.js --schedule-preview > /tmp/preview.html
// node scripts/check-schedule-preview.js /tmp/preview.html  (set CHROME for a custom binary)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {compareSchedule} = require('../lib/explorer/schedule');

const chrome = process.env.CHROME || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');

// DevTools over private pipes. Drive native buttons and selects with actual key events.
function connect(child) {
  const pending = new Map();
  let buffer = '', sequence = 0;
  child.stdio[4].setEncoding('utf8').on('data', chunk => {
    const messages = (buffer + chunk).split('\0');
    buffer = messages.pop();
    for (const message of messages) {
      const {id, result, error} = JSON.parse(message);
      if (pending.has(id)) {
        const {resolve, reject} = pending.get(id);
        pending.delete(id);
        if (error) reject(new Error(error.message));
        else resolve(result);
      }
    }
  });
  return (method, params, sessionId) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, {resolve, reject});
    child.stdio[3].write(JSON.stringify({id, method, params, sessionId}) + '\0');
  });
}

async function run(url, child) {
  const send = connect(child);
  const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
  const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
  const call = (method, params = {}) => send(method, params, sessionId);
  const evaluate = async expression => {
    const {result, exceptionDetails} = await call('Runtime.evaluate', {expression, returnByValue: true});
    if (exceptionDetails) throw new Error(result.description || exceptionDetails.text);
    return result.value;
  };
  async function press(id, key, code, expectedFocus = id) {
    await evaluate('document.getElementById("' + id + '").focus()');
    for (const type of ['keyDown', 'keyUp']) {
      await call('Input.dispatchKeyEvent', {type, key, code: key === ' ' ? 'Space' : key,
        windowsVirtualKeyCode: code, text: type === 'keyDown' ? ({Enter:'\r',' ':' '})[key] : undefined});
    }
    assert.equal(await evaluate('document.activeElement.id'), expectedFocus, 'focus after ' + key);
  }
  await call('Page.enable');
  await call('Page.addScriptToEvaluateOnNewDocument', {source: '(' + instrument + ')()'});
  await call('Page.navigate', {url});
  while (!await evaluate('location.href === ' + JSON.stringify(url) + ' && document.readyState === "complete"')) {
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  const fixtures = scenarios.map(([id]) => compareSchedule({version:'S1', caseId:id}));
  await evaluate('(' + verifyExport + ')(' + JSON.stringify(fixtures) + ')');
  const read = () => evaluate('(' + snapshot + ')()');
  const calls = ['deadline'];
  const initial = await read();
  assert.deepEqual(initial.calls, calls);
  assert.deepEqual(initial.groups, ['Finish deadlines','Service rules','Order size','Independent one-host rentals']);
  assert.deepEqual(initial.options, scenarios.map(([id, label]) => [id, label]));
  assert.equal(initial.id, 'deadline');
  assert.equal(initial.hour, 1);
  assert.ok(initial.jump, 'link to Schedule comparison');

  async function checkSplit(before, start) {
    assert.equal(await evaluate('document.querySelector("details#split-check")?.open'), false, 'closed split check');
    await evaluate('document.querySelector("#split-check > summary").click()');
    await evaluate('(' + verifyRange + ')(' + start + ')');
    async function checkFit(large) {
      const small = 120 - large;
      // Both jobs overlap at hour 1. Try each assignment to separate fabrics.
      const fits = (a, b) => (large <= a && small <= b) || (large <= b && small <= a);
      const verdict = fits(95,31) ? 'Only 95 + 31' : fits(63,63) ? 'Only 63 + 63' : 'Neither layout';
      const text = await evaluate('document.getElementById("split-result").innerText');
      assert.ok(text.replace(/\s+/g, ' ').includes(
        `${large} + ${small} hosts. ${verdict} can finish both jobs by hour 366.`), text);
    }
    await checkFit(start);
    await press('larger-job', 'Home', 36);
    for (let large = 60; large <= 119; large++) {
      if (large > 60) await press('larger-job', 'ArrowRight', 39);
      await checkFit(large);
    }
    const after = await read();
    for (const key of ['id','calls','status','hour','hours','billing','ledger','orders','events']) {
      assert.deepEqual(after[key], before[key], 'split changed ' + key);
    }
  }

  await call('Emulation.setDeviceMetricsOverride', {width:320, height:640, deviceScaleFactor:1, mobile:false});
  await press('jump', 'Enter', 13, 'comparison');
  assert.deepEqual((await read()).calls, calls);
  await evaluate('(' + checkJumpFocus + ')()');
  await call('Emulation.clearDeviceMetricsOverride');

  for (const [index, [id, label, hours]] of scenarios.entries()) {
    // Chrome on macOS opens a popup on ArrowDown. Native type-ahead works
    // across platforms. Let the previous prefix expire between selections.
    if (index) await new Promise(resolve => setTimeout(resolve, 1100));
    await evaluate('document.getElementById("scenario").focus()');
    for (const key of label) {
      for (const type of ['keyDown', 'keyUp']) {
        await call('Input.dispatchKeyEvent', {type, key, code:key,
          windowsVirtualKeyCode:key.charCodeAt(0), text:type === 'keyDown' ? key : undefined});
      }
    }
    const selection = await read();
    assert.equal(selection.id, id);
    assert.deepEqual(selection.calls, calls);
    assert.ok(selection.cleared && selection.instruction, 'selection must clear and prompt');
    await press('show', 'Enter', 13);
    calls.push(id);
    const result = await read();
    assert.deepEqual(result.hours, hours, id);
    const fixture = fixtures[index];
    assert.equal(result.hour, fixture.offers[0].orders[0]?.latestStartHour ?? 0);
    checkView(result, fixture, label);
    if (id === 'deadline' || id === 'wide') {
      await call('Emulation.setDeviceMetricsOverride', {width:320, height:640, deviceScaleFactor:1, mobile:false});
      await checkSplit(result, id === 'deadline' ? 60 : 80);
      await call('Emulation.clearDeviceMetricsOverride');
    } else assert.equal(await evaluate('document.querySelector("#split-check")'), null);
    for (let i = hours.indexOf(result.hour); i > 0; i--) await press('previous', 'Enter', 13);
    await press('previous', ' ', 32);
    for (const hour of hours) {
      const event = await read();
      assert.equal(event.hour, hour, id);
      assert.equal(event.first, hour === 0);
      assert.equal(event.last, hour === 730);
      assert.match(event.status, new RegExp('\\b' + hour + '\\b'));
      checkEvent(event, fixture);
      await press('next', 'Enter', 13);
    }
    assert.equal((await read()).hour, 730);
    await press('previous', ' ', 32);
    assert.equal((await read()).hour, hours.at(-2));
    assert.deepEqual((await read()).calls, calls);
  }
  await press('reset', ' ', 32);
  calls.push('deadline');
  assert.deepEqual((await read()).calls, calls);
  await evaluate('document.querySelector("#split-check > summary").click()');
  await press('larger-job', 'End', 35);
  assert.equal(await evaluate('document.getElementById("larger-job").value'), '119');
  await press('reset', ' ', 32);
  assert.equal(await evaluate('document.getElementById("split-check").open'), false);
  assert.equal(await evaluate('document.getElementById("larger-job").value'), '60');
  await evaluate('(' + faults + ')()');
  assert.deepEqual(await evaluate('probe.forbidden'), []);
}

const scenarios = [
  ['tight','Finish by 365',[0,1,365,730]],
  ['deadline','Finish by 366',[0,1,365,366,730]],
  ['short','Finish by 729',[0,1,364,365,366,729,730]],
  ['reuse','Finish by 730',[0,1,365,366,730]],
  ['late','Maintenance ends at 2',[0,1,2,365,366,730]],
  ['immediate','Start now with maintenance',[0,1,365,366,730]],
  ['clear','Start now without maintenance',[0,365,366,730]],
  ['wide','One 80-host job',[0,1,365,366,730]],
  ['steady','50 for 730 hours',[0,730]],
  ['burst','100 for 365 hours',[0,365,730]],
  ['empty','No orders',[0,730]]
];

function checkView(view, fixture, label) {
  const {offers, caseId} = fixture;
  assert.ok(view.status.includes(label));
  assert.match(view.status, /Results follow under Schedule comparison/i);
  assert.match(view.text, /Host counts only · physical delivery unverified/i);
  assert.match(view.text, /Event order · spacing does not show elapsed time/i);
  assert.match(view.text, /DGX B200/i);
  assert.ok(view.semantic && view.graphic, 'captioned tables and redundant graphic');
  const billing = [], ledger = [], groups = [];
  for (const offer of offers) {
    const {orders, completedCount, installedGpuHours, billedGpuHours} = offer;
    const name = offer.fabrics.map(f => f.id + f.installedHosts).join(' + ');
    assert.ok(view.status.replaceAll(' ', '').includes(name.replaceAll(' ', '')), name);
    assert.match(view.status, new RegExp('\\b' + completedCount + '\\s*(of|/)\\s*' + orders.length + '\\b'));
    const hundredths = Math.floor((20000*billedGpuHours + installedGpuHours)/(2*installedGpuHours));
    billing.push([name, offer.requestedGpuHours, offer.servedGpuHours, billedGpuHours, installedGpuHours,
      offer.deniedGpuHours, offer.expiredGpuHours, (hundredths/100).toFixed(2) + '%'].map(String));
    for (const row of offer.ledger) {
      for (const f of row.fabrics) {
        ledger.push([row.startHour, row.endHour, f.id, f.held, f.occupied, f.free].map(String));
      }
    }
    for (let i = 0; i < orders.length;) {
      const first = orders[i++];
      while (i < orders.length && Object.keys(first).every(k => k === 'id' || first[k] === orders[i][k])) i++;
      groups.push([i === first.id ? i : first.id + '–' + i, i - first.id + 1, first.hosts, first.fabric,
        first.decisionHour, first.startHour, first.finishHour, first.latestStartHour, first.status]
        .map(x => String(x ?? '—')));
    }
  }
  assert.deepEqual(view.billing, billing);
  assert.deepEqual(view.ledger, ledger);
  assert.deepEqual(view.orders, groups);
  const checks = {
    deadline: [/0 hours spare/i, /364 hours late/i],
    reuse: [/0 hours spare/i, /364 hours spare/i],
    late: [/neither/i, /367/, /1 hour late/i],
    tight: [/neither/i, /1 hour late/i],
    short: [/363 hours spare/i, /Shortfall at latest start/i, /\b25\b/, /1 hour late/i],
    wide: [/No later qualifying snapshot in this period/i],
    steady: [/No later qualifying snapshot in this period/i, /smallest|fewest|minimum/i],
    burst: [/smallest|fewest|minimum/i, /immediate/i],
    empty: [/No orders\. No additional capacity required for this example\./i]
  };
  for (const pattern of checks[caseId] ?? []) assert.match(view.text, pattern);
  if (caseId === 'burst') assert.equal(view.text.match(/Illustration only · outside this result/gi)?.length, 3);
}

function checkEvent({events, hour}, {offers}) {
  assert.equal(events.length, offers.length);
  for (const [i, {orders, ledger}] of offers.entries()) {
    const row = ledger.find(r => r.startHour <= hour && hour < r.endHour);
    const expected = (row?.fabrics ?? []).map(({id, free}) => {
      const starts = orders.filter(o => o.startHour === hour && o.fabric === id);
      return [id, free + starts.reduce((sum, o) => sum + o.hosts, 0), free].map(String);
    });
    assert.deepEqual(events[i], expected, 'free before and after at ' + hour);
  }
}

// The following probes execute in the page. Keep the built HTML unchanged.
function verifyRange(start) {
  const slider = document.querySelector('#split-check input#larger-job[type=range]');
  const result = document.querySelector('#split-check #split-result');
  if (!slider?.labels.length || slider.min !== '60' || slider.max !== '119' ||
      (slider.step || '1') !== '1' || slider.valueAsNumber !== start) throw new Error('split range');
  if (!result?.getClientRects().length || result.getAttribute('aria-atomic') !== 'true' ||
      !(result.role === 'status' || result.getAttribute('aria-live') === 'polite')) throw new Error('split feedback');
  if (document.documentElement.scrollWidth > innerWidth) throw new Error('split overflow');
}

function checkJumpFocus() {
  const heading = document.activeElement;
  if (innerWidth !== 320 || !heading.matches('h2#comparison:focus-visible')) throw new Error('Jump focus at 320px');
  const style = getComputedStyle(heading);
  const width = parseFloat(style.outlineWidth);
  if (!(width > 0) || style.outlineColor === 'rgba(0, 0, 0, 0)') throw new Error('Missing heading outline');
  const extent = width + parseFloat(style.outlineOffset);
  const {top, left, bottom, right} = heading.getBoundingClientRect();
  const clearance = Math.min(top, left, document.documentElement.clientHeight - bottom,
    document.documentElement.clientWidth - right);
  if (!(clearance >= extent)) throw new Error('Jump outline needs ' + extent + 'px, available ' + clearance + 'px');
}

function instrument() {
  const probe = window.probe = {calls: [], forbidden: []};
  for (const name of ['localStorage','sessionStorage','indexedDB','fetch','WebSocket','XMLHttpRequest','open']) {
    Object.defineProperty(window, name, {get() {
      probe.forbidden.push(name);
      throw new Error(name);
    }});
  }
  Object.defineProperty(window, 'compareSchedule', {
    get() { return probe.receiver; },
    set(fn) {
      probe.receiver = typeof fn !== 'function' ? fn : request => {
        probe.calls.push(request?.caseId);
        return fn(request);
      };
    }
  });
}

function verifyExport(fixtures) {
  function equal(actual, expected) {
    if (Object.is(actual, expected)) return;
    if (!expected || !actual || typeof actual !== 'object' || typeof expected !== 'object' ||
        Array.isArray(actual) !== Array.isArray(expected) ||
        Reflect.ownKeys(actual).length !== Reflect.ownKeys(expected).length) throw new Error('S1 mismatch');
    for (const key of Reflect.ownKeys(expected)) {
      if (!Object.hasOwn(actual, key)) throw new Error('missing ' + key);
      equal(actual[key], expected[key]);
    }
  }
  const initialCalls = probe.calls.slice();
  for (const fixture of fixtures) {
    const input = Object.freeze({version:'S1', caseId:fixture.caseId});
    const first = window.compareSchedule(input);
    equal(first, fixture);
    const second = window.compareSchedule(input);
    if (first === second) throw new Error('shared result');
    Reflect.set(first.offers[0].ledger[0].fabrics[0], 'free', 999);
    if (first.offers[0].orders.length) Reflect.set(first.offers[0].orders[0], 'status', 'edited');
    equal(second, fixture);
    equal(window.compareSchedule(input), fixture);
  }
  const valid = {version:'S1',caseId:'deadline'};
  for (const input of [null, [], 42, {}, Object.create(valid), {...valid, version:'S2'},
    {...valid, caseId:[]}, {...valid, hosts:2}, {...valid, [Symbol()]:0}]) {
    equal(window.compareSchedule(input), {error:'invalid-request'});
  }
  for (const caseId of ['custom','__proto__','constructor','deadline ']) {
    equal(window.compareSchedule({...valid, caseId}), {error:'unsupported-case'});
  }
  probe.calls = initialCalls;
  probe.status = document.getElementById('status');
}

function snapshot() {
  const byId = id => document.getElementById(id);
  const visible = el => el && el.getClientRects().length > 0;
  const results = byId('results'), selector = byId('scenario'), status = byId('status');
  const hour = byId('event-hour');
  const all = (query, root = results) => [...root.querySelectorAll(query)].filter(visible);
  const rows = (key, width, root) => all('tr[data-' + key + ']', root).map(row =>
    [...row.cells].slice(-width).map(cell => cell.innerText.trim().replaceAll(',', '')));
  if (probe.status !== status || !visible(status) || status.getAttribute('aria-atomic') !== 'true' ||
      !(status.getAttribute('aria-live') === 'polite' || status.role === 'status')) throw new Error('status');
  return {
    jump: [...document.links].some(a => a.hash && byId(a.hash.slice(1))?.textContent.trim() === 'Schedule comparison'),
    id: selector.value, calls: probe.calls, status: status.textContent.trim(),
    groups: [...selector.querySelectorAll('optgroup')].map(g => g.label),
    options: [...selector.options].map(o => [o.value, o.label]),
    text: document.body.innerText.replace(/\s+/g, ' '),
    cleared: !visible(hour) && !results.textContent.trim(),
    instruction: document.body.innerText.includes('Show comparison to run this example'),
    hour: Number(hour?.value), hours: [...(hour?.options || [])].map(o => Number(o.value)),
    first: byId('previous')?.ariaDisabled === 'true', last: byId('next')?.ariaDisabled === 'true',
    billing: rows('billing', 8), ledger: rows('ledger', 6),
    orders: rows('order', 10).map(cells => cells.slice(0,-1).map(s => s.toLowerCase().match(/served|denied|expired/)?.[0] ?? s)),
    events: all('[data-event]').map(root => rows('free', 3, root)),
    semantic: all('table').every(t => t.caption?.textContent.trim() && t.querySelector('th')),
    graphic: all('[aria-hidden="true"]').length > 0
  };
}

function faults() {
  const real = window.compareSchedule;
  const byId = id => document.getElementById(id);
  function fail(fn, pattern) {
    window.compareSchedule = fn;
    byId('show').click();
    if (!pattern.test(probe.status.textContent) || byId('results').textContent.trim() ||
        byId('event-hour')?.getClientRects().length || byId('scenario').disabled) {
      throw new Error('failure did not clear and announce: ' + fn);
    }
    probe.receiver = real;
    byId('reset').click();
    if (byId('scenario').value !== 'deadline' || byId('event-hour')?.value !== '1' ||
        !byId('results').querySelector('[data-billing]')) throw new Error('reset failed');
  }
  for (const error of ['invalid-request', 'unsupported-case']) {
    fail(() => ({error}), /select|choose|pick/i);
  }
  const unavailable = /Comparison unavailable\. Reset to try again\./;
  // Fail one element creation after a successful calculation.
  const create = document.createElement;
  try {
    fail(request => {
      const result = real(request);
      document.createElement = () => {
        document.createElement = create;
        throw new Error('render fault');
      };
      return result;
    }, unavailable);
  } finally {
    document.createElement = create;
  }
  for (const fn of [undefined, () => { throw new Error('fault'); }, () => null,
    () => ({error:'invalid-schedule'}), () => ({error:'unknown'}),
    () => ({error:'invalid-request',extra:0}), () => Promise.resolve({})]) {
    fail(fn, unavailable);
  }
  for (const change of [
    r => delete r.product, r => r.caseId = 'late', r => r.version = 'S2',
    r => r.waitAllowed = 1, r => r.offers.pop(), (_, o) => o.orders.pop(),
    (_, o) => o.orders[1].id = 1, (_, o) => o.orders[0].status = 'bogus',
    (_, o) => o.completedCount++, (_, o) => o.fabrics[0].id = 'B',
    (_, o) => o.ledger[0].endHour++, (_, o) => o.ledger[0].fabrics[0].free++,
    (_, o) => Object.defineProperty(o.orders[0], 'extra', {value:0}),
    (_, o) => o.ledger[0].fabrics[0][Symbol()] = 0
  ]) {
    fail(request => {
      const result = structuredClone(real(request));
      change(result, result.offers[0]);
      return result;
    }, unavailable);
  }
}

async function main() {
  const url = pathToFileURL(process.argv[2]);
  assert.ok(fs.statSync(url).size, 'empty preview document');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'schedule-profile-'));
  const child = spawn(chrome, ['--headless','--no-first-run','--disable-background-networking',
    '--user-data-dir=' + dir, '--remote-debugging-pipe'], {stdio:['ignore','ignore','ignore','pipe','pipe']});
  const exit = once(child, 'exit');
  const timer = setTimeout(() => child.kill(), 60000);
  try {
    await Promise.race([run(url.href, child), exit.then(() => { throw new Error('Chrome exited early'); })]);
    console.log('Schedule preview passed: 11 cases, 28 offers, all event hours and runtime failures.');
  } finally {
    clearTimeout(timer);
    child.kill();
    await exit.catch(() => {});
    fs.rmSync(dir, {recursive:true, force:true, maxRetries:3});
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
