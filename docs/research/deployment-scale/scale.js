'use strict';

// References and unresolved discrepancies are in README.md. Each row is a
// documented example. A four-node building block alone does not qualify a design.
const profiles = {
  b300: [
    // servers, east-west leaf, spine, north-south inter-switch cables
    [32, 8, 4, 26], [64, 16, 8, 256], [128, 32, 16, 512]
  ].map(([nodes, leaf, spine, cables]) => ({
    family: 'b300', nodes, gpus: nodes * 8, leaf, spine, cables,
    fabric: 'Dedicated'
  })),
  rtx: Array.from({length: 8}, (_, i) => {
    const nodes = 4 * (i + 1);
    return {family: 'rtx', nodes, gpus: nodes * 8,
      fabric: nodes <= 16 ? 'Consolidated' : 'Dedicated'};
  })
};

function reserve(kw, blockKW) {
  if (!Number.isFinite(kw) || kw < 0 || !Number.isFinite(blockKW) || blockKW <= 0)
    throw Error('Check capacity and block units');
  return Math.ceil(kw / blockKW) * blockKW;
}

// Alternative new orders. No discount stacking, replacement credits or retroactive repricing.
function estimate(book, family, nodes, options = {}) {
  const profile = Object.hasOwn(profiles, family) && profiles[family].find(p => p.nodes === nodes);
  if (!profile) throw Error('No documented profile in this comparison');
  const {discount = 0, blockKW = 250, otherKW = 0} = options;
  if (Object.keys(options).some(k => !['discount', 'blockKW', 'otherKW'].includes(k)) ||
      !Number.isSafeInteger(otherKW) || otherKW < 0 || otherKW > 1000 ||
      ![0, 5, 10].includes(discount) || ![250, 500, 1000].includes(blockKW))
    throw Error('Unknown scenario');
  if (family !== 'b300') return {...profile, costs: null};
  if (book.version !== '2026-12-21.1') throw Error('Check release');
  function input(id, unit) {
    const item = book.inputs.find(x => x.id === id);
    if (!item || item.unit !== unit || !Number.isFinite(item.value) || item.value < 0)
      throw Error('Check driver ' + id);
    return item.value;
  }
  const savings = nodes >= 64 ? discount : 0;
  const servers = nodes * input('server', 'USD per node') * (100 - savings) / 100;
  const freight = nodes * input('freight', 'USD per node');
  const switching = (profile.leaf + profile.spine) * input('sx', 'USD per switch');
  const subtotal = servers + freight + switching;
  const kw = nodes * input('power', 'kW per node');
  const reserved = reserve(kw + otherKW, blockKW);
  const rent = reserved * input('colo', 'USD per IT kW-month');
  return {...profile, costs: {servers, freight, switching, savings, subtotal,
    perGPU: subtotal / profile.gpus, kw, otherKW, reserved, spareKW: reserved - kw - otherKW, rent, rentPerGPU: rent / profile.gpus}};
}

function compare(book, family, options) {
  if (!Object.hasOwn(profiles, family)) throw Error('Unknown family');
  const rows = profiles[family].map(p => estimate(book, family, p.nodes, options));
  return rows.map((row, i) => {
    const prior = rows[i - 1];
    if (!prior || !row.costs) return {...row, difference: null};
    const delta = row.costs.subtotal - prior.costs.subtotal;
    return {...row, difference: {delta, perGPU: delta / (row.gpus - prior.gpus)}};
  });
}

if (typeof module !== 'undefined') module.exports = {estimate, compare, reserve};
