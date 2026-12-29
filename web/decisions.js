// Saved cases contain inputs and stable source identifiers. Always recompute results.
const ServiceDecisions = (() => {
  // Fleet age starts at wholesale. The last discounted month is the cheapest.
  function maxCents(p,duration) {
    const years = Math.floor((p.buildTime+duration)/12);
    return Math.floor(100*p.premium*(1-p.decay/100)**years+1e-8);
  }

  function validateCampaign(campaign,p,duration,hours) {
    const {months,conversion,spend} = campaign;
    if (!Number.isInteger(months) || months<1 || months>p.buildTime-p.buyTime ||
        !Number.isInteger(conversion) || conversion<0 || conversion>100 ||
        !Number.isSafeInteger(spend) || spend<0 || spend>p.budget) throw Error('Check early sales terms.');
    const terms = {months,conversion,spend};
    if (Object.hasOwn(campaign,'discount')) {
      const {scope,cents} = campaign.discount || {};
      if (!['extra','fixed','all'].includes(scope) || !Number.isSafeInteger(cents) || cents<0 ||
          !Number.isInteger(duration) || cents>maxCents(p,duration)) throw Error('Check the hourly discount.');
      terms.discount = {scope,cents};
      if (scope==='fixed' || Object.hasOwn(campaign.discount,'threshold')) {
        const {threshold} = campaign.discount;
        if (!Number.isSafeInteger(threshold) || threshold<0 || !Number.isFinite(hours) ||
            threshold>p.nodes*p.perNode*hours) throw Error('Check the monthly GPU-hour threshold.');
        terms.discount.threshold = threshold;
      }
    }
    return terms;
  }

  // These revisions opened representative files in formats 1–5. The saved
  // engine identifies model.js alone, so it cannot establish the original app.
  const readers = new Map([
    ['5ed20dfc4dfe8343da874d6ec09cdc5b3f31359c8b874dbbe74aa59638f4c9c2',
      'https://github.com/afewell-hh/neocloud-economics/tree/2c2e1a56f3bb8446a9ae44ce0f84d41718946c77'],
    ['e235bc3c31c8f8baaa5f4ef6d6f24e51512d48a3f8af18717196e65294fe2180',
      'https://github.com/afewell-hh/neocloud-economics/tree/3f78b4170d428304d31512b76b3cc4dfb703e9c3']
  ]);

  function archiveDetails({snapshot,engine,format,power}) {
    const revision = snapshot==='2026-12-21.1' && [1,2,3,4,5].includes(format)
      ? readers.get(engine) : undefined;
    if (power===null) return {format,revision,electricity:'Catalog electricity price'};
    if (!power || typeof power!=='object' || Array.isArray(power))
      return {format,revision,electricity:'Electricity details unavailable'};
    const {region,period,quality,issued,usdPerKWh} = power;
    const date = typeof issued==='string' && /^\d{4}-\d{2}-\d{2}$/.test(issued) &&
      Number.isFinite(Date.parse(issued)) && new Date(issued).toISOString().startsWith(issued);
    const electricity = [
      region==='nv'?'Nevada':region==='tx'?'Texas':'Region unknown',
      typeof period==='string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(period)?period:'Month unknown',
      ['preliminary','final'].includes(quality)?quality:'Status unknown',
      Number.isFinite(usdPerKWh) && usdPerKWh>=0 && Number.isFinite(usdPerKWh*100)
        ? (usdPerKWh*100).toFixed(2)+'¢/kWh' : 'Price unknown',
      date?'issued '+issued:'Issue date unknown'
    ].join(' · ');
    return {format,revision,electricity};
  }

  function library(E, book, engine, points) {
    const prefix = 'neocloud.services.v1.';
    const key = prefix+book.version+'.'+engine;
    const regions = ['nv','tx'];

    function make({fabric,rate,share,gap,region,point,ramp}) {
      const power = point ? {region,period:point.period,issued:point.publishedOn,
        quality:point.quality,usdPerKWh:point[region]} : null;
      const c = {format:1,snapshot:book.version,engine,fabric,rate,share,gap,power};
      // Earlier readers must reject gradual sales rather than silently assume instant demand.
      if (ramp) {
        if (gap || !Number.isInteger(ramp.opening) || ramp.opening<0 || ramp.opening>share ||
            !Number.isInteger(ramp.months) || ramp.months<1 || ramp.months>12)
          throw Error('Invalid sales ramp.');
        c.format = 2;
        c.ramp = {opening:ramp.opening,months:ramp.months};
        if (Object.hasOwn(ramp,'campaign')) {
          c.ramp.campaign = validateCampaign(ramp.campaign,E.params(book,{premium:rate}),ramp.months,E.hours);
          const {discount} = c.ramp.campaign;
          c.format = !discount ? 3 : Object.hasOwn(discount,'threshold') ? 5 : 4;
        }
      }
      return c;
    }

    function locate(power) {
      return points.find(p => p.period===power.period && p.publishedOn===power.issued &&
        p.quality===power.quality && p[power.region]===power.usdPerKWh);
    }

    function read(c) {
      if (![1,2,3,4,5].includes(c?.format) || (c.format===1 ? Object.hasOwn(c,'ramp') : !c.ramp) ||
          (c.format>=3)!==Object.hasOwn(c.ramp||{},'campaign') ||
          (c.format>=4)!==Object.hasOwn(c.ramp?.campaign||{},'discount') ||
          (c.format===5)!==Object.hasOwn(c.ramp?.campaign?.discount||{},'threshold') ||
          c.snapshot!==book.version || c.engine!==engine)
        throw Error('This decision needs its original catalog and model edition.');
      const {fabric,rate,share,gap,power,ramp} = c;
      if (typeof fabric!=='string' || !Object.hasOwn(E.fabrics,fabric) || typeof gap!=='boolean' ||
          !Number.isInteger(share) || !Number.isFinite(rate) || Number(rate.toFixed(2))!==rate)
        throw Error('Invalid decision settings.');
      E.params(book,{premium:rate,managedFill:share});
      if (power===null) return make({fabric,rate,share,gap,ramp});
      if (!regions.includes(power?.region) || !locate(power))
        throw Error('The original electricity observation is missing or has changed.');
      return make({fabric,rate,share,gap,ramp,region:power.region,point:locate(power)});
    }

    function revision(c) {
      if (!c.power) return null;
      const {region,period,issued} = c.power;
      const point = points.filter(p => p.period===period && p.publishedOn>issued)
        .sort((a,b) => b.publishedOn.localeCompare(a.publishedOn))[0];
      return point ? make({...c,region,point}) : null;
    }

    function run(c, compare) {
      return compare(E,book,c.fabric,c.rate,c.share,c.gap,c.power?.usdPerKWh,c.ramp).paths;
    }

    // Only the matching edition can validate settings and resolve evidence.
    // For other editions inspect the envelope and retain the exact stored text.
    function saved(storage) {
      const current = [], archived = [];
      let unreadable = 0;
      for (const id of Object.keys(storage).filter(k=>k.startsWith(prefix)).sort()) {
        try {
          const raw = storage.getItem(id);
          const c = JSON.parse(raw);
          if (id.startsWith(key+'/')) {
            current.push(read(c));
            continue;
          }
          const {snapshot,engine:model,fabric,rate,share} = c;
          const edition = prefix+snapshot+'.'+model;
          if (![snapshot,model,fabric].every(v=>typeof v==='string' && v && !v.includes('/')) ||
              !id.startsWith(edition+'/') || !Number.isInteger(c.format) ||
              !Number.isFinite(rate) || !Number.isFinite(share)) {
            unreadable++;
            continue;
          }
          archived.push({snapshot,model,fabric,rate,share,raw,...archiveDetails(c)});
        } catch { unreadable++; }
      }
      return {current,archived,unreadable};
    }

    return {key, make, read, locate, revision, run, saved};
  }

  function changes(a,b) {
    const fields = ['fabric','rate','share','gap'].filter(k=>a[k]!==b[k]);
    if (a.ramp?.opening!==b.ramp?.opening || a.ramp?.months!==b.ramp?.months) fields.push('ramp');
    if (JSON.stringify(a.ramp?.campaign)!==JSON.stringify(b.ramp?.campaign)) fields.push('campaign');
    const x=a.power, y=b.power;
    if (JSON.stringify(x)!==JSON.stringify(y)) fields.push('power');
    const revised = fields.length===1 && fields[0]==='power' && !!x && !!y &&
      x.region===y.region && x.period===y.period && x.issued<y.issued;
    return {fields,revised};
  }
  // Electricity enters expenses linearly when load and service choices stay fixed.
  function zeroPrice(x,first,y,last) {
    if (first===last || (first>=0)===(last>=0)) return null;
    return x+(y-x)*first/(first-last);
  }
  return {library,changes,zeroPrice,validateCampaign,maxCents};
})();
if (typeof module!=='undefined') module.exports = ServiceDecisions;
