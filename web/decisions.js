// Saved cases contain inputs and stable source identifiers. Always recompute results.
const ServiceDecisions = (() => {
  function library(E, book, engine, points) {
    const key = 'neocloud.services.v1.'+book.version+'.'+engine;
    const regions = ['nv','tx'];

    function make({fabric,rate,share,gap,region,point}) {
      const power = point ? {region,period:point.period,issued:point.publishedOn,
        quality:point.quality,usdPerKWh:point[region]} : null;
      return {format:1,snapshot:book.version,engine,fabric,rate,share,gap,power};
    }

    function locate(power) {
      return points.find(p => p.period===power.period && p.publishedOn===power.issued &&
        p.quality===power.quality && p[power.region]===power.usdPerKWh);
    }

    function read(c) {
      if (c?.format!==1 || c.snapshot!==book.version || c.engine!==engine)
        throw Error('This decision needs its original catalog and model edition.');
      const {fabric,rate,share,gap,power} = c;
      if (typeof fabric!=='string' || !Object.hasOwn(E.fabrics,fabric) || typeof gap!=='boolean' ||
          !Number.isInteger(share) || !Number.isFinite(rate) || Number(rate.toFixed(2))!==rate)
        throw Error('Invalid decision settings.');
      E.params(book,{premium:rate,managedFill:share});
      if (power===null) return make({fabric,rate,share,gap});
      if (!regions.includes(power?.region) || !locate(power))
        throw Error('The original electricity observation is missing or has changed.');
      return make({fabric,rate,share,gap,region:power.region,point:locate(power)});
    }

    function revision(c) {
      if (!c.power) return null;
      const {region,period,issued} = c.power;
      const point = points.filter(p => p.period===period && p.publishedOn>issued)
        .sort((a,b) => b.publishedOn.localeCompare(a.publishedOn))[0];
      return point ? make({...c,region,point}) : null;
    }

    function run(c, compare) {
      return compare(E,book,c.fabric,c.rate,c.share,c.gap,c.power?.usdPerKWh).paths;
    }

    return {key, make, read, locate, revision, run};
  }

  function changes(a,b) {
    const fields = ['fabric','rate','share','gap'].filter(k=>a[k]!==b[k]);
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
  return {library,changes,zeroPrice};
})();
if (typeof module!=='undefined') module.exports = ServiceDecisions;
