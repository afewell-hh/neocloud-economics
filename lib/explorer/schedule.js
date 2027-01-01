'use strict';

const horizonHours = 730;
const GPUsPerHost = 8;

// S1 inputs only. Each offer has independent inventory.
function pair(deadlineHours, waitAllowed, releaseHour, count, hosts) {
  return {deadlineHours, waitAllowed, releaseHour, count, hosts, durationHours: 365,
    inventories: [{A: 95, B: 31}, {A: 63, B: 63}]};
}

function singles(count, durationHours) {
  return {deadlineHours: 730, waitAllowed: false, releaseHour: 0, count, hosts: 1, durationHours,
    inventories: [{A: 31}, {A: 63}, {A: 95}, {A: 127}]};
}

const cases = {
  deadline: pair(366, true, 1, 2, 60),
  late: pair(366, true, 2, 2, 60),
  immediate: pair(366, false, 1, 2, 60),
  clear: pair(366, false, 0, 2, 60),
  tight: pair(365, true, 1, 2, 60),
  short: pair(729, true, 1, 2, 60),
  reuse: pair(730, true, 1, 2, 60),
  wide: pair(366, true, 1, 1, 80),
  steady: singles(50, 730),
  burst: singles(100, 365),
  empty: singles(0, 730)
};

function heldAt(id, hour, releaseHour) {
  return id === 'A' && hour < releaseHour ? 4 : 0;
}

function replay(fabrics, placements, releaseHour, latestStartHour) {
  const events = new Set([0, releaseHour, horizonHours]);
  if (placements.length) events.add(latestStartHour);
  const jobs = placements.filter(Boolean);
  for (const job of jobs) {
    events.add(job.startHour);
    events.add(job.finishHour);
  }
  const hours = [...events].sort((a, b) => a - b);
  return hours.slice(1).map((endHour, i) => {
    const startHour = hours[i];
    const counts = fabrics.map(({id, installedHosts}) => {
      const held = heldAt(id, startHour, releaseHour);
      const occupied = jobs.reduce((sum, job) =>
        job.fabric === id && job.startHour <= startHour && startHour < job.finishHour
          ? sum + job.hosts : sum, 0);
      return {id, held, occupied, free: installedHosts - held - occupied};
    });
    return {startHour, endHour, fabrics: counts};
  });
}

function choosePlan(fabrics, spec, latestStartHour) {
  const {count, hosts, durationHours, releaseHour} = spec;
  function placement(fabric, startHour) {
    return {fabric, startHour, finishHour: startHour + durationHours, hosts};
  }

  if (fabrics.length === 1) {
    // Identical single-host orders must all start at zero.
    const [fabric] = fabrics;
    return Array.from({length: count}, (_, i) =>
      i < fabric.installedHosts ? placement(fabric.id, 0) : null);
  }

  // S1 Pair has at most two jobs, both ready at zero. Only hold release
  // or the first possible completion can make a later start necessary.
  const choices = [];
  for (const hour of new Set([0, releaseHour, durationHours])) {
    if (hour <= latestStartHour) {
      for (const {id} of fabrics) choices.push(placement(id, hour));
    }
  }
  choices.push(null);

  // Visit in (start, fabric) order, omission last. Retain the first tie.
  let best;
  function visit(plan) {
    if (plan.length < count) {
      for (const choice of choices) visit([...plan, choice]);
      return;
    }
    const ledger = replay(fabrics, plan, releaseHour, latestStartHour);
    if (ledger.some(row => row.fabrics.some(f => f.free < 0))) return;
    const jobs = plan.filter(Boolean);
    const finish = Math.max(0, ...jobs.map(job => job.finishHour));
    if (!best || jobs.length > best.count || (jobs.length === best.count && finish < best.finish)) {
      best = {plan, count: jobs.length, finish};
    }
  }
  visit([]);
  return best.plan;
}

function evaluate(inventory, spec) {
  const {deadlineHours, waitAllowed, releaseHour, hosts, durationHours} = spec;
  const fabrics = Object.entries(inventory).map(([id, installedHosts]) => ({id, installedHosts}));
  const latestStartHour = waitAllowed ? deadlineHours - durationHours : 0;
  const plan = choosePlan(fabrics, spec, latestStartHour);
  const ledger = replay(fabrics, plan, releaseHour, latestStartHour);
  const orders = plan.map((job, i) => {
    const order = {id: i + 1, hosts, durationHours, latestStartHour};
    if (job) {
      return {...order, ...job, status: 'served', decisionHour: job.startHour,
        largestFreeHosts: null, shortfallHosts: null};
    }
    const residual = ledger.find(row => row.startHour === latestStartHour);
    const largestFreeHosts = Math.max(...residual.fabrics.map(f => f.free));
    return {...order, status: waitAllowed ? 'expired' : 'denied', fabric: null,
      startHour: null, finishHour: null, decisionHour: latestStartHour,
      largestFreeHosts, shortfallHosts: hosts - largestFreeHosts};
  });

  const completed = orders.filter(order => order.status === 'served');
  const completedCount = completed.length;
  const fit = !orders.length ? 'no-demand' : !completedCount ? 'none' :
    completedCount === orders.length ? 'all' : 'some';
  const slackHours = fit === 'all' ? deadlineHours - Math.max(...completed.map(o => o.finishHour)) : null;
  const installedGpuHours = fabrics.reduce((sum, f) => sum + f.installedHosts, 0) * GPUsPerHost * horizonHours;
  const volume = {served: 0, denied: 0, expired: 0};
  for (const order of orders) volume[order.status] += order.hosts * GPUsPerHost * order.durationHours;
  return {fabrics, orders, ledger, completedCount, fit, slackHours, installedGpuHours,
    requestedGpuHours: spec.count * hosts * GPUsPerHost * durationHours,
    servedGpuHours: volume.served, deniedGpuHours: volume.denied, expiredGpuHours: volume.expired,
    billedGpuHours: volume.served};
}

// Cross-check interval snapshots against start and finish deltas.
function reconciles(offer, spec) {
  const {orders, ledger, fabrics, servedGpuHours, deniedGpuHours, expiredGpuHours} = offer;
  const active = {A: 0, B: 0};
  let occupiedHours = 0;
  let installedHours = 0;
  let cursor = 0;
  for (const {startHour, endHour, fabrics: counts} of ledger) {
    if (startHour !== cursor || endHour <= startHour || counts.length !== fabrics.length) return false;
    for (const order of orders) {
      if (order.finishHour === startHour) active[order.fabric] -= order.hosts;
      if (order.startHour === startHour) active[order.fabric] += order.hosts;
    }
    for (const [i, {id, held, occupied, free}] of counts.entries()) {
      if (id !== fabrics[i].id || held !== heldAt(id, startHour, spec.releaseHour) ||
          occupied !== active[id] || occupied < 0 || free < 0 ||
          held + occupied + free !== fabrics[i].installedHosts) return false;
      occupiedHours += occupied * (endHour - startHour);
      installedHours += (held + occupied + free) * (endHour - startHour);
    }
    cursor = endHour;
  }
  const jobHours = spec.hosts * GPUsPerHost * spec.durationHours;
  const unmet = (spec.count - offer.completedCount) * jobHours;
  return cursor === horizonHours && orders.length === spec.count &&
    installedHours * GPUsPerHost === offer.installedGpuHours &&
    occupiedHours * GPUsPerHost === servedGpuHours && servedGpuHours === offer.billedGpuHours &&
    servedGpuHours === offer.completedCount * jobHours &&
    deniedGpuHours === (spec.waitAllowed ? 0 : unmet) &&
    expiredGpuHours === (spec.waitAllowed ? unmet : 0) &&
    servedGpuHours + deniedGpuHours + expiredGpuHours === offer.requestedGpuHours;
}

function compareSchedule(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request) ||
      Reflect.ownKeys(request).length !== 2 || !Object.hasOwn(request, 'version') ||
      !Object.hasOwn(request, 'caseId') || request.version !== 'S1' || typeof request.caseId !== 'string') {
    return {error: 'invalid-request'};
  }
  const {version, caseId} = request;
  if (!Object.hasOwn(cases, caseId)) return {error: 'unsupported-case'};
  const spec = cases[caseId];
  const {deadlineHours, waitAllowed, releaseHour} = spec;
  const offers = spec.inventories.map(inventory => evaluate(inventory, spec));
  if (!offers.every(offer => reconciles(offer, spec))) return {error: 'invalid-schedule'};
  return {version, caseId, horizonHours, deadlineHours, waitAllowed, releaseHour,
    product: 'DGX B200', site: 'hypothetical', GPUsPerHost, offers};
}

module.exports = {compareSchedule};
