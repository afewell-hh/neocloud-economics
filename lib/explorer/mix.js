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

module.exports = {compareMix, comparePolicies, choices, limits};
