'use strict';

const fleetSizes = [256, 512, 1024, 2048, 4096];
const fabricCounts = [1, 2, 4, 8, 16];
const limits = {
  singles: [0, 10000], multi: [0, 10000], width: [2, 4096],
  singleHours: [1, 730], multiHours: [1, 730]
};
const choices = {hosts: fleetSizes, groupsA: fabricCounts, groupsB: fabricCounts};
const fields = [...Object.keys(choices), ...Object.keys(limits)];

function gpuHours({singleHours, multiHours, width}, singles, multi) {
  return 8 * (singles * singleHours + multi * width * multiHours);
}

function account(input, {requested, installed}, groups, singles, multi) {
  const served = gpuHours(input, singles, multi);
  return {groups, capacity: input.hosts / groups, singles, multi, served,
    denied: requested - served, idle: installed - served};
}

function compareMix(input) {
  if (!input || typeof input !== 'object' || Reflect.ownKeys(input).length !== fields.length ||
      !fields.every(key => Object.hasOwn(input, key))) throw new RangeError('Expected all workload fields');
  for (const key of fields) {
    const value = input[key];
    const valid = Object.hasOwn(choices, key) ? choices[key].includes(value)
      : Number.isInteger(value) && value >= limits[key][0] && value <= limits[key][1];
    if (!valid) throw new RangeError(key);
  }

  const {hosts, groupsA, groupsB, singles, singleHours, multi, width, multiHours} = input;
  const requested = gpuHours(input, singles, multi);
  const horizon = Math.max(singles ? singleHours : 0, multi ? multiHours : 0);
  const installed = hosts * 8 * horizon;

  function place(groups) {
    const capacity = hosts / groups;
    // Every order starts now. Only single-host orders can fill the gaps
    // left by packing identical wide orders within each isolated fabric.
    const large = Math.min(multi, groups * Math.floor(capacity / width));
    const small = Math.min(singles, hosts - large * width);
    return account(input, {requested, installed}, groups, small, large);
  }
  return {orders: singles + multi, requested, horizon, installed, layouts: [place(groupsA), place(groupsB)]};
}

function comparePolicies(input) {
  const base = compareMix(input);
  const singles = Math.min(input.hosts, input.singles);
  function singlesFirst({groups, capacity}, spread) {
    // Snapshot before multi-host orders. Round robin gives each fabric a
    // full share, then assigns the remainder in fabric order.
    const free = Array.from({length: groups}, (_, i) => {
      const used = spread
        ? Math.floor(singles / groups) + Number(i < singles % groups)
        : Math.min(capacity, Math.max(0, singles - i * capacity));
      return capacity - used;
    });
    const slots = free.reduce((sum, hosts) => sum + Math.floor(hosts / input.width), 0);
    return {...account(input, base, groups, singles, Math.min(input.multi, slots)), free};
  }
  return {base,
    packed: base.layouts.map(layout => singlesFirst(layout, false)),
    spread: base.layouts.map(layout => singlesFirst(layout, true))};
}

const arrivalLimits = {at: 730, width: 4096, hours: 730};

const maxArrivals = 8;

function validateOrder(order) {
  if (!order || typeof order !== 'object' || Reflect.ownKeys(order).length !== 3 ||
      !Object.entries(arrivalLimits).every(([key, max]) => Object.hasOwn(order, key) &&
        Number.isInteger(order[key]) && order[key] >= 1 && order[key] <= max)) {
    throw new RangeError('Invalid later reservation');
  }
}

function addedHours(free, clearAt, width, end) {
  return free.map((room, i) => room < width ? null : Math.max(0, end - clearAt[i]));
}

function replayArrivals(input, orders, chooseFabric, {timing: includeTiming, held = 0} = {}) {
  if (!Array.isArray(orders) || !orders.length || orders.length > maxArrivals) {
    throw new RangeError('Invalid number of later reservations');
  }
  const {base, packed, spread} = comparePolicies(input);

  function initialize(layout) {
    // Reconstruct only admitted orders in fabric order. For singles-first
    // policies layout.free is the snapshot before placing the wide orders.
    let singles = layout.singles;
    let multi = layout.multi;
    let turnaround;
    const capacity = layout.capacity;
    const fabrics = Array.from({length: layout.groups}, (_, i) => {
      const room = layout.free ? layout.free[i] : capacity;
      const wide = Math.min(multi, Math.floor(room / input.width));
      const used = wide * input.width;
      // Only the single-opening worked example supplies a hold.
      if (held && used) turnaround = i;
      const small = layout.free ? capacity - room : Math.min(singles, capacity - used);
      multi -= wide;
      singles -= small;
      return [{end: input.singleHours, hosts: small}, {end: input.multiHours, hosts: used}];
    });
    return {capacity, fabrics, served: layout.served, turnaround};
  }

  const states = [base.layouts, packed, spread].map(rows => rows.map(initialize));
  let requested = base.requested;
  const snapshots = [];
  for (let i = 0; i < orders.length; i++) {
    if (!Object.hasOwn(orders, i)) throw new RangeError('Missing reservation');
    const order = orders[i];
    validateOrder(order);
    if (i && order.at < orders[i - 1].at) throw new RangeError('Reservations out of order');
    const extra = order.width * 8 * order.hours;
    requested += extra;
    // Admit in list order. An accepted booking holds hosts on [start, end)
    // and contributes its full duration to every subsequent snapshot.
    function admit(state) {
      // Reveal the delay at handback. Earlier decisions must not see it
      // in their clear hours. This block never enters the booked totals.
      if (state.turnaround !== undefined && order.at >= input.multiHours) {
        state.fabrics[state.turnaround].push({end: input.multiHours + 1, hosts: held});
        state.turnaround = undefined;
      }
      const free = state.fabrics.map(bookings => bookings.reduce((room, booking) =>
        booking.end > order.at ? room - booking.hosts : room, state.capacity));
      const timing = {};
      if (includeTiming) {
        // Empty fabrics are free now. Initial entries may represent zero hosts.
        timing.clearAt = state.fabrics.map(bookings => bookings.reduce((end, booking) =>
          booking.hosts ? Math.max(end, booking.end) : end, order.at));
        timing.added = addedHours(free, timing.clearAt, order.width, order.at + order.hours);
      }
      const index = chooseFabric(free, order.width, timing.added);
      if (index >= 0) {
        state.fabrics[index].push({end: order.at + order.hours, hosts: order.width});
        state.served += extra;
      }
      return {free, ...timing, fabric: index < 0 ? null : index + 1, served: state.served, denied: requested - state.served};
    }
    const [multiFirst, packedRows, spreadRows] = states.map(rows => rows.map(admit));
    snapshots.push({requested, multiFirst, packed: packedRows, spread: spreadRows});
  }
  return snapshots;
}

function compareArrivals(input, orders) {
  return replayArrivals(input, orders, (free, width) => free.findIndex(n => n >= width));
}

function tightestFit(free, width, added) {
  let best = -1;
  for (const [index, count] of free.entries()) {
    if (count < width) continue;
    // Release timing breaks equal extensions by best fit. Keep the first exact tie.
    if (best < 0 || (added && added[index] !== added[best]
      ? added[index] < added[best] : count < free[best])) best = index;
  }
  return best;
}

function bestFit(free, width) {
  return tightestFit(free, width);
}

function replayTiming(input, orders, held) {
  const options = {timing: true, held};
  return {best: replayArrivals(input, orders, bestFit, options),
    expiry: replayArrivals(input, orders, tightestFit, options)};
}

function compareExpiry(input, orders) {
  return replayTiming(input, orders, 0);
}

function timingOrders(width) {
  return [
    {at: 1, width: 64, hours: 11},
    {at: 2, width: 32, hours: 10},
    {at: 3, width, hours: 24},
    {at: 4, width: 64, hours: 24}
  ];
}

const turnaroundInput = {hosts: 256, groupsA: 2, groupsB: 4, singles: 0, singleHours: 365,
  multi: 1, width: 80, multiHours: 3};
const turnaroundCapacity = [turnaroundInput.groupsA, turnaroundInput.groupsB]
  .map(groups => turnaroundInput.hosts / groups);

function compareTurnaround(width, held) {
  if (![96, 128].includes(width) || !Number.isInteger(held) || held < 0 || held > 80) {
    throw new RangeError('Invalid turnaround example');
  }
  const unavailable = turnaroundCapacity.map(size => size >= turnaroundInput.width ? 8 * held : 0);
  return {...replayTiming(turnaroundInput, timingOrders(width), held), unavailable};
}

function compareWindow(width, held, priority) {
  if (!['fixed', 'waiting', 'new'].includes(priority)) throw new RangeError('Invalid queue priority');
  const run = compareTurnaround(width, held);
  const [, , wideOrder, nextOrder] = timingOrders(width);

  function finish(steps, chooseFabric) {
    const {requested, multiFirst} = steps[3];
    return multiFirst.map((snapshot, layout) => {
      // Hour 4 capacity is after releases but before the new arrival.
      // Start the ledger at hour 3 so neither request is counted twice.
      const prior = steps[2].multiFirst[layout];
      const free = snapshot.free.slice();
      const clearAt = snapshot.clearAt.slice();
      let served = prior.served;
      const wide = {start: prior.fabric ? wideOrder.at : null, fabric: prior.fabric, wait: 0};
      const next = {start: null, fabric: null, wait: 0};
      // The four smaller fabrics cannot take the opening or the wide order.
      const capacity = turnaroundCapacity[layout];
      if (width <= capacity && !prior.fabric && priority !== 'fixed') wide.wait = 1;

      function attempt(customer, order) {
        const end = nextOrder.at + order.hours;
        const added = addedHours(free, clearAt, order.width, end);
        const i = chooseFabric(free, order.width, added);
        if (i < 0) return;
        customer.start = nextOrder.at;
        customer.fabric = i + 1;
        free[i] -= order.width;
        clearAt[i] += added[i];
        served += order.width * order.hours * 8;
      }
      if (wide.wait && priority === 'waiting') attempt(wide, wideOrder);
      attempt(next, nextOrder);
      if (wide.wait && priority === 'new') attempt(wide, wideOrder);

      const earlier = steps.slice(0, 2).filter(step => step.multiFirst[layout].fabric).length;
      const accepted = Number(capacity >= turnaroundInput.width) + earlier + Number(!!wide.start) + Number(!!next.start);
      return {wide, next, accepted, requested, served, denied: requested - served};
    });
  }
  return {best: finish(run.best, bestFit), expiry: finish(run.expiry, tightestFit)};
}

function comparePods(scenario, retry, splitNext) {
  if (!['best', 'timing', 'shortage'].includes(scenario) ||
      typeof retry !== 'boolean' || typeof splitNext !== 'boolean') {
    throw new RangeError('Invalid pod example');
  }
  const held = {best: 1, timing: 33, shortage: 65}[scenario];
  const timing = scenario === 'timing';
  const chooseLocal = timing ? tightestFit : bestFit;
  const steps = compareTurnaround(96, held)[timing ? 'expiry' : 'best'];
  const opening = steps[2].multiFirst[0];
  const [, , wideOrder, nextOrder] = timingOrders(96);

  function place(first) {
    // Fork before the hour 3 decision. An early split changes hour 4 inventory.
    const free = opening.free.slice();
    const clearAt = opening.clearAt.slice();
    let served = steps[1].multiFirst[0].served;
    function admit(order, at, eligible) {
      const end = at + order.hours;
      const hosts = [0, 0];
      const local = chooseLocal(free, order.width, addedHours(free, clearAt, order.width, end));
      if (local >= 0) hosts[local] = order.width;
      else if (first !== null && eligible && free[0] + free[1] >= order.width) {
        hosts[first] = free[first];
        hosts[1-first] = order.width - free[first];
      } else return {start: null, hosts, wait: at - order.at};

      hosts.forEach((count, i) => {
        free[i] -= count;
        if (count) clearAt[i] = Math.max(clearAt[i], end);
      });
      served += order.width * order.hours * 8;
      return {start: at, hosts, wait: at - order.at};
    }

    let wide = admit(wideOrder, wideOrder.at, true);
    free[0] += held;
    const free4 = free.slice();
    const next = admit(nextOrder, nextOrder.at, splitNext);
    if (!wide.start && retry) wide = admit(wideOrder, nextOrder.at, true);
    const accepted = 3 + Number(!!wide.start) + Number(!!next.start);
    return {free4, wide, next, remaining: free, accepted, served, denied: steps[3].requested - served};
  }
  return {held, free3: opening.free, local: place(null), aFirst: place(0), bFirst: place(1)};
}

// One logical endpoint per host on one rail. This divides evenly among
// either 95 or 63 peers. Each customer's constant-rate phase lasts 1 s.
const endpointKiB = 5985;

function compareTraffic(pattern, together) {
  if (!['grouped', 'alternating', 'equal'].includes(pattern) || typeof together !== 'boolean') {
    throw new RangeError('Invalid traffic example');
  }
  const placements = comparePods('best', true, true);
  function customer({hosts}) {
    const [a, b] = hosts;
    const pairs = pattern === 'alternating' ? Math.min(a, b) : 0;
    const pods = [];
    for (let i = 0; i < pairs; i++) pods.push(0, 1);
    pods.push(...Array(a - pairs).fill(0), ...Array(b - pairs).fill(1));

    // Count each directed crossing once, at the sender.
    const cross = [0, 0];
    let maxSend = 0;
    pods.forEach((pod, i) => {
      const successor = pods[(i + 1) % pods.length];
      const sent = pattern === 'equal'
        ? hosts[1 - pod] * endpointKiB / (pods.length - 1)
        : successor === pod ? 0 : endpointKiB;
      cross[pod] += sent;
      maxSend = Math.max(maxSend, sent);
    });
    return {pods, cross, maxSend};
  }
  function measure(row) {
    const wide = customer(row.wide);
    const next = customer(row.next);
    const total = wide.cross.map((value, i) => value + next.cross[i]);
    const peak = wide.cross.map((value, i) => together ? total[i] : Math.max(value, next.cross[i]));
    return {wide, next, total, peak, maxSend: Math.max(wide.maxSend, next.maxSend)};
  }
  return {local: measure(placements.local), aFirst: measure(placements.aFirst), bFirst: measure(placements.bFirst)};
}

// Fixed Local wait example (#359). Only the wide booking sends here.
// All payloads count logical sends in one direction over one second.
function compareLocality() {
  const {local} = comparePods('best', true, true);
  function history(incumbents) {
    const free4 = incumbents.map(n => 64 - n);
    const free3 = free4.slice();
    free3[1]--; // One host from the opening booking returns an hour late.
    const grant = free4.slice(0,2);
    const [a,b] = grant;
    const perPeer = endpointKiB / (a+b-1);
    return {
      free3, free4, grant, active64:[a,64-a], active65:[a,65-a],
      equal96:{oneWay:a*b*perPeer, maxSender:Math.max(a,b)*perPeer}
    };
  }
  const packed = history([0,32,64,0]);
  const spread = history([16,16,32,32]);
  const hosts = Array.from({length:local.wide.hosts[0]}, (_,i) => i);
  const original = id => Number(id >= 64);
  function exchanged(id) {
    const moves = (id < 32 && id % 2 === 1) || (id >= 64 && id < 80);
    return moves ? 1 - original(id) : original(id);
  }

  // Each map repeats on four rails. Tuple order is both larger leaves,
  // first only, second only, neither. Preserve ascending physical IDs.
  function classes(second) {
    const groups = [[],[],[],[]];
    for (const id of hosts) groups[2*original(id) + second(id)].push(id);
    return groups;
  }
  const counts = groups => groups.map(group => group.length);
  const groups = classes(exchanged);
  const assigned = counts(groups);
  const common = {
    aligned: Math.max(...counts(classes(original))),
    renamed: Math.max(...counts(classes(id => 1 - original(id)))),
    exchanged: Math.max(...assigned)
  };
  function choose(firstOnly) {
    const secondOnly = 64 - assigned[0] - firstOnly;
    const selected = [groups[0], groups[1].slice(0,firstOnly), groups[2].slice(0,secondOnly), []];
    const active = selected.flat();
    const splits = [original,exchanged].map(map => {
      const b = active.filter(map).length;
      return [active.length-b,b];
    });
    function exchange(budget) {
      const each = splits.map(([a,b]) => a*b*budget/(active.length-1));
      return {each, worst:Math.max(...each), sum:4*(each[0]+each[1])};
    }
    return {selected:counts(selected), splits, replicated:exchange(endpointKiB), striped:exchange(endpointKiB/8)};
  }

  function ring(order) {
    const sends = order.filter((id,i) =>
      original(id) === 0 && original(order[(i+1) % order.length]) === 1).length;
    return {sends, oneWay:sends*endpointKiB};
  }
  const [a,b] = packed.grant;
  const alternating = hosts.slice(a).flatMap((id,i) => [i,id]).concat(hosts.slice(b,a));
  const extra = 64 - assigned[0];
  return {
    accepted:local.accepted, bookedGpuHours:local.served, senderKiB:endpointKiB,
    packed, spread, common, assigned, first:choose(extra), balanced:choose(extra/2),
    ring96:{alternating:ring(alternating), grouped:ring(hosts)}
  };
}

function compareFits(input, orders) {
  return {first: compareArrivals(input, orders), best: replayArrivals(input, orders, bestFit)};
}

function compareArrival(input, order) {
  return compareArrivals(input, [order])[0];
}

module.exports = {compareMix, comparePolicies, compareArrival, compareArrivals, compareFits, compareExpiry,
  compareTurnaround, compareWindow, comparePods, compareTraffic, compareLocality, maxArrivals, arrivalLimits, choices, limits};
