// Saved cases contain inputs and stable source identifiers. Always recompute results.
const ServiceDecisions = (() => {
  function validateCampaign(campaign,p) {
    const {months,conversion,spend} = campaign;
    if (!Number.isInteger(months) || months<1 || months>p.buildTime-p.buyTime ||
        !Number.isInteger(conversion) || conversion<0 || conversion>100 ||
        !Number.isSafeInteger(spend) || spend<0 || spend>p.budget) throw Error('Check early sales terms.');
    return {months,conversion,spend};
  }

  function library(E, book, engine, points) {
    const key = 'neocloud.services.v1.'+book.version+'.'+engine;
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
          c.format = 3;
          c.ramp.campaign = validateCampaign(ramp.campaign,E.params(book));
        }
      }
      return c;
    }

    function locate(power) {
      return points.find(p => p.period===power.period && p.publishedOn===power.issued &&
        p.quality===power.quality && p[power.region]===power.usdPerKWh);
    }

    function read(c) {
      if (![1,2,3].includes(c?.format) || (c.format===1 ? Object.hasOwn(c,'ramp') : !c.ramp) ||
          (c.format===3)!==Object.hasOwn(c.ramp||{},'campaign') || c.snapshot!==book.version || c.engine!==engine)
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

    return {key, make, read, locate, revision, run};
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
  return {library,changes,zeroPrice,validateCampaign};
})();
if (typeof module!=='undefined') module.exports = ServiceDecisions;
