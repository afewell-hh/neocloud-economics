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

function compareArrival(input, order) {
  if (!order || typeof order !== 'object' || Reflect.ownKeys(order).length !== 3 ||
      !Object.entries(arrivalLimits).every(([key, max]) => Object.hasOwn(order, key) &&
        Number.isInteger(order[key]) && order[key] >= 1 && order[key] <= max)) {
    throw new RangeError('Invalid later reservation');
  }
  const {base, packed, spread} = comparePolicies(input);
  const extra = order.width * 8 * order.hours;
  const requested = base.requested + extra;

  function replay(layout) {
    // Reconstruct only admitted orders in fabric order. For singles-first
    // policies layout.free is the snapshot before placing the wide orders.
    let singles = layout.singles;
    let multi = layout.multi;
    const capacity = layout.capacity;
    const free = Array.from({length: layout.groups}, (_, i) => {
      const room = layout.free ? layout.free[i] : capacity;
      const wide = Math.min(multi, Math.floor(room / input.width));
      const used = wide * input.width;
      const small = layout.free ? capacity - room : Math.min(singles, capacity - used);
      multi -= wide;
      singles -= small;
      // The initial orders occupy [0, duration). No declined order retries.
      return capacity - (order.at < input.singleHours ? small : 0)
        - (order.at < input.multiHours ? used : 0);
    });
    const index = free.findIndex(n => n >= order.width);
    const served = layout.served + (index < 0 ? 0 : extra);
    return {free, fabric: index < 0 ? null : index + 1, served, denied: requested - served};
  }
  return {requested, multiFirst: base.layouts.map(replay), packed: packed.map(replay), spread: spread.map(replay)};
}

module.exports = {compareMix, comparePolicies, compareArrival, arrivalLimits, choices, limits};
