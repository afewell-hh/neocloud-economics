// Opt-in companion to model.js. The legacy engine and its saved-case ID stay intact.
const PortfolioEconomics = (() => {
  const E = typeof module !== 'undefined' ? require('./model') : Economics;

  function fields(value, allowed) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).some(k => !allowed.includes(k))) throw Error('Check portfolio fields');
  }
  function number(x, name, max = Number.MAX_SAFE_INTEGER, integer = false) {
    if (!Number.isFinite(x) || x < 0 || x > max || (integer && !Number.isInteger(x)))
      throw Error('Check '+name);
    return x;
  }
  function ids(values, limit, name) {
    if (!Array.isArray(values)) throw Error('Check '+name);
    const set = new Set();
    for (const id of values) {
      number(id, name, limit-1, true);
      if (set.has(id)) throw Error('Duplicate '+name);
      set.add(id);
    }
    return set;
  }

  // Node IDs start at zero. Dedicated nodes come first, then spares, then hourly.
  // Split at every change of assignment, release, load or health. Each interval
  // admits fresh jobs that fit entirely within it. Unfilled orders expire.
  function dispatch(p, plan) {
    const {reserved, spares=0, replace, intervals} = plan;
    number(reserved,'reserved',p.nodes,true);
    number(spares,'spares',p.nodes-reserved,true);
    if (typeof replace !== 'boolean' || !Array.isArray(intervals)) throw Error('Check dispatch');
    const missedHours = Array(reserved).fill(0);
    const totals = {requested:0, metered:0, denied:0, reservedDemand:0, delivered:0,
      moved:0, missed:0, idle:0, held:0, free:0, offline:0, allocated:0, loadHours:0};
    let elapsed = 0;
    for (const block of intervals) {
      fields(block,['hours','jobs','failed','released','demand','load']);
      const {hours, jobs, failed=[], released=[], demand, load} = block;
      number(hours,'interval hours',E.hours,true);
      if (!hours || (elapsed+=hours)>E.hours) throw Error('Check interval hours');
      number(demand,'hourly demand',Number.MAX_SAFE_INTEGER/(E.hours*p.perNode),true);
      number(load,'allocated load fraction',1);
      const active = ids(jobs,reserved,'reserved job');
      const down = ids(failed,p.nodes,'failed node');
      const reuse = ids(released,reserved,'release');
      for (const id of reuse) if (active.has(id)) throw Error('Cannot release an active reservation');

      let pool=0, held=0, idle=0, moved=0, missed=0;
      for (let id=0;id<p.nodes;id++) {
        if (down.has(id)) continue;
        if (id<reserved) {
          if (reuse.has(id)) pool++;
          else if (!active.has(id)) idle++;
        } else if (id<reserved+spares) held++;
        else pool++;
      }
      // Deterministic priority for simultaneous failures, independent of input order.
      for (let id=0;id<reserved;id++) {
        if (!active.has(id) || !down.has(id)) continue;
        if (replace && (held || pool)) {
          if (held) held--;
          else pool--;
          moved++;
        } else {
          missedHours[id]+=hours;
          missed++;
        }
      }
      const sold=Math.min(demand,pool), delivered=active.size-missed;
      const allocated=delivered+sold, free=pool-sold;
      if (allocated+idle+held+free+down.size!==p.nodes) throw Error('Inventory mismatch');
      const counts={requested:demand, metered:sold, denied:demand-sold, reservedDemand:active.size,
        delivered, moved, missed, idle, held, free, offline:down.size, allocated, loadHours:allocated*load};
      for (const [key,count] of Object.entries(counts)) totals[key]+=count*hours*p.perNode;
    }
    if (elapsed!==E.hours) throw Error('Intervals must cover one month');
    return {...totals,missedHours};
  }

  // USD at launch. usageCost excludes metered electricity and support excludes
  // payroll, network support and other costs already in the fleet ledger.
  // All hour totals are GPU-hours except missedHours (clock hours per contract).
  function month(p, plan, factor=1) {
    fields(plan,['reserved','spares','replace','intervals','rent','rate','support',
      'usageCost','thresholdBps','creditPct']);
    const {rent, rate, support, usageCost, thresholdBps, creditPct} = plan;
    for (const k of ['rent','rate','support','usageCost']) number(plan[k],k);
    number(factor,'price factor',1);
    number(thresholdBps,'miss threshold in basis points',10000,true);
    number(creditPct,'credit percentage',100);
    const a=dispatch(p,plan);
    const credited=a.missedHours.filter(h=>h*10000>E.hours*thresholdBps).length;
    const credit=credited*rent*factor*creditPct/100;
    const upfront=plan.reserved*rent*factor, hourly=a.metered*rate*factor;
    const variable=a.allocated*usageCost, sales=upfront+hourly-credit;
    const entitlement=plan.reserved*E.hours*p.perNode;
    return {...a,entitlement,billed:entitlement+a.metered,credited,credit,upfront,hourly,
      sales,variable,support,contribution:sales-variable-support};
  }

  // One repeated plan or a dense array indexed by operating age minus one.
  // The original zero-sales project supplies financing, idle draw, depreciation
  // and resale. Only the portfolio earns rent. Credits accrue with the incident
  // and settle next opening (cash refund for any excess), or at final close.
  function project(p,key,plans) {
    const base=E.project({...p,fill:0},key);
    const {q,residual}=base;
    const schedule=Array.isArray(plans)?plans:Array(E.months-q.delay).fill(plans);
    if (schedule.length!==E.months-q.delay) throw Error('Supply one plan per operating month');
    let cash=q.cash, lowest=cash, npv=-q.capex, pending=0;
    let received=0, billed=0, ops=0, profit=0;
    const discount=t=>(1+p.hurdle/100)**(-t/12);
    const rows=base.rows.map(r=>{
      const age=r.m-q.delay;
      const factor=(1-p.decay/100)**Math.max(0,Math.floor((age-1)/12));
      const ledger=age>0?month(p,schedule[age-1],factor):null;
      const opening=(ledger?.upfront??0)-pending;
      const settlement=r.m===E.months?(ledger?.credit??0):0;
      const closing=(ledger?.hourly??0)-settlement;
      const sales=ledger?.sales??0, volume=ledger?.billed??0;
      const load=(ledger?.loadHours??0)/(q.gpus*E.hours);
      const kw=r.kw+p.nodes*p.power*(1-p.idle/100)*load*p.pue;
      const energy=kw*E.hours*p.energy;
      const op=r.op+(energy-r.energy)+(ledger?.support??0)+(ledger?.variable??0);
      const closeNet=closing-op-r.int-r.principal+r.sale;
      const net=opening+closeNet;
      const earned=sales-op-r.int-r.depreciation;
      lowest=Math.min(lowest,cash+opening,cash+net);
      cash+=net;
      profit+=earned;
      received+=opening+closing;
      billed+=volume;
      ops+=op;
      npv+=opening*discount(r.m-1)+(closing-op+r.sale)*discount(r.m);
      const creditPaid=pending+settlement;
      pending=(ledger?.credit??0)-settlement;
      return {...r,stage:ledger?'Portfolio':r.stage,occupancy:null,rate:null,ledger,volume,
        sales,load,kw,energy,op,profit:earned,opening,closing,creditPaid,pending,net,cash};
    });
    const tco=q.capex+ops-residual;
    return {...base,rows,received,billed,ops,tco,profit,npv,cash,lowest,
      feasible:q.enough&&lowest>=-0.00001,unitCost:billed?tco/billed:null};
  }
  return {month,project};
})();
if (typeof module !== 'undefined') module.exports=PortfolioEconomics;
