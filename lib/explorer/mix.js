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

function replayArrivals(input, orders, chooseFabric, includeTiming = false) {
  if (!Array.isArray(orders) || !orders.length || orders.length > maxArrivals) {
    throw new RangeError('Invalid number of later reservations');
  }
  const {base, packed, spread} = comparePolicies(input);

  function initialize(layout) {
    // Reconstruct only admitted orders in fabric order. For singles-first
    // policies layout.free is the snapshot before placing the wide orders.
    let singles = layout.singles;
    let multi = layout.multi;
    const capacity = layout.capacity;
    const fabrics = Array.from({length: layout.groups}, (_, i) => {
      const room = layout.free ? layout.free[i] : capacity;
      const wide = Math.min(multi, Math.floor(room / input.width));
      const used = wide * input.width;
      const small = layout.free ? capacity - room : Math.min(singles, capacity - used);
      multi -= wide;
      singles -= small;
      return [{end: input.singleHours, hosts: small}, {end: input.multiHours, hosts: used}];
    });
    return {capacity, fabrics, served: layout.served};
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
      const free = state.fabrics.map(bookings => bookings.reduce((room, booking) =>
        booking.end > order.at ? room - booking.hosts : room, state.capacity));
      const timing = {};
      if (includeTiming) {
        // Empty fabrics are free now. Initial entries may represent zero hosts.
        timing.clearAt = state.fabrics.map(bookings => bookings.reduce((end, booking) =>
          booking.hosts ? Math.max(end, booking.end) : end, order.at));
        timing.added = free.map((room, i) => room < order.width ? null
          : Math.max(0, order.at + order.hours - timing.clearAt[i]));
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

function compareExpiry(input, orders) {
  return {best: replayArrivals(input, orders, bestFit, true),
    expiry: replayArrivals(input, orders, tightestFit, true)};
}

function compareFits(input, orders) {
  return {first: compareArrivals(input, orders), best: replayArrivals(input, orders, bestFit)};
}

function compareArrival(input, order) {
  return compareArrivals(input, [order])[0];
}

module.exports = {compareMix, comparePolicies, compareArrival, compareArrivals, compareFits, compareExpiry, maxArrivals, arrivalLimits, choices, limits};
