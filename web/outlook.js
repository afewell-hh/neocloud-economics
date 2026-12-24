// Build the Market data comparison with the same inputs and ledger as Services.
// Browser links select an approved case. No settings are parsed from the URL.
const {createHash} = require('node:crypto');
const E = require('../economy/model');
const {compareServices,powerPoints} = require('./services');
const {library} = require('./decisions');

function outlook(book,engine,archive) {
  const points = powerPoints(archive);
  const lib = library(E,book,engine,points);
  const decisions = {};
  const rows = [];
  for (const edition of archive) {
    // The year-ago column may revise a prior month. Keep its first release here.
    const v = edition.values[0];
    const {period,quality} = v;
    const issued = edition.publishedOn;
    const previous = rows.at(-1);
    if (previous) {
      const next = new Date(previous.period+'-01T00:00:00Z');
      next.setUTCMonth(next.getUTCMonth()+1);
      if (period!==next.toISOString().slice(0,7) || issued<=previous.issued)
        throw Error('Check continuity and publication order of archived power prices.');
    }
    const row = {period,quality,issued,captured:edition.capturedAt.slice(0,10),source:edition.calendar};
    if (!/^https:\/\/www\.eia\.gov\//.test(row.source)) throw Error('Missing EIA issue link.');
    for (const region of ['nv','tx']) {
      const point = points.find(p=>p.period===period && p.publishedOn===issued);
      const cases = [80,79].map(conversion => {
        const campaign = {months:2,conversion,spend:100000,
          discount:{scope:'fixed',threshold:160000,cents:10}};
        const decision = lib.make({fabric:'sx',rate:9,share:95,gap:false,region,
          ramp:{opening:75,months:6,campaign}, point});
        const paths = lib.run(lib.read(decision),compareServices);
        const license = paths[1], sale = paths[3];
        if (!sale.feasible || !license.feasible) throw Error('Review funding before comparing these cases.');
        const lead = sale.npv-license.npv;
        // Bind bookmarks to their evidence, assumptions and results even after a refresh.
        const tag = createHash('sha256').update(JSON.stringify([decision,sale.npv,license.npv])).digest('hex').slice(0,16);
        const id = ['outlook',region,period,conversion,tag].join('/');
        decisions[id] = decision;
        return {conversion,lead,id,billed:sale.billed};
      });
      row[region] = {cents:v[region],cases};
    }
    rows.push(row);
  }
  if (!rows.length) throw Error('Missing power history.');
  return {rows,decisions};
}
module.exports = {outlook};
