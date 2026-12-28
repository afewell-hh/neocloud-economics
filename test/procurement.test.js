const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const {book} = require('../scripts/catalog');
const {compareProcurement,procurementSummary,signedStarts} = require('../web/procurement');

const a = {price:600000,included:false,freight:2500,site:0,support:0};
const b = {...a,price:565000,included:true};
const compare = (first,second)=>compareProcurement(E,book,'sx','wholesale',first,second);
const close = (x,y)=>assert.ok(Math.abs(x-y)<0.00001,x+' vs '+y);

test('delivered offer matches the 32-node sensitivity on all nine unchanged paths',()=>{
  const p = E.params(book);
  for (const fabric of Object.keys(E.fabrics)) for (const service of ['wholesale','buy','build']) {
    const {first,second,change,perNode,lead} = compareProcurement(E,book,fabric,service,a,b);
    assert.deepEqual(first,E.project(p,fabric,service,p[fabric+'Delay']+1));
    assert.equal(lead,'B');
    assert.equal(first.q.capex-second.q.capex,1200000);
    assert.equal(first.q.repairs-second.q.repairs,1400);
    close(second.cash-first.cash,1250400);
    close(second.profit-first.profit,1250400);
    close(change,1242524.655753694);
    close(perNode,38828.8954923);
    assert.ok(second.npv<0 && second.feasible);
  }
  assert.deepEqual(E.params(book),p);
});

test('freight applies once, site costs leave parts unchanged, net prices get no second discount',()=>{
  assert.equal(compare(a,{...b,freight:9000}).change,compare(a,b).change);
  const separate = compare(a,{...b,included:false});
  close(separate.change,1162524.655753694);
  assert.equal(separate.second.q.repairs,compare(a,b).second.q.repairs);
  close(compare(a,{...b,site:2500}).change,separate.change);
  const discounted = {...book,inputs:book.inputs.map(x=>x.id==='discount'?{...x,value:10}:x)};
  assert.equal(compareProcurement(E,discounted,'sx','wholesale',a,b).second.q.servers,565000*32);
});

test('monthly support from month one and separate site costs have distinct parity thresholds',()=>{
  const offer = {...b,site:2500,support:1000};
  const r = compare(a,offer);
  const factor = (1-1.12**-3)/(1.12**(1/12)-1);
  close(r.change,1120000-30600*factor);
  close(r.second.profit-r.first.profit,18400);
  close(r.second.cash-r.first.cash,18400);
  close(r.perNode,5954.14138252);
  close(r.perMonth,196.02270231);
  for(const [field,step] of [['site',r.siteStep],['support',r.supportStep]]) {
    const add = n=>({...offer,[field]:offer[field]+n});
    assert.equal(compare(a,add(step-1)).lead,'B');
    assert.equal(compare(a,add(step)).lead,'A');
    assert.equal(compare(add(step),a).lead,'B');
  }
});

test('ties, integer thresholds, cash shortfalls and invalid terms',()=>{
  assert.equal(compare(a,a).lead,null);
  const support = compare(a,{...a,support:1000});
  assert.equal(support.supportStep,1001);
  assert.equal(compare(a,{...a,site:2500}).siteStep,2501);
  const unfunded = compare({...a,price:1000000},{...a,price:900000});
  assert.equal(unfunded.lead,'B');
  assert.equal(unfunded.second.feasible,false);
  for(const patch of [{price:0},{site:NaN},{freight:-1},{support:0.001},{support:Infinity},{included:'yes'}]) {
    assert.throws(()=>compare({...a,...patch},b));
  }
});

test('only the net invoice moves to month one and its balance still needs funding',()=>{
  const offer = {...a,site:3500,support:75};
  const {first,second,change} = compare(offer,{...offer,deposit:20});
  const deferred = 32*600000*.8;
  close(change,deferred*(1-1.12**(-1/12)));
  close(second.q.cash-first.q.cash,deferred);
  close(first.rows[0].net-second.rows[0].net,deferred);
  for (const field of ['cash','profit','lowest','tco']) close(second[field],first[field]);
  let cash = second.q.cash;
  for (const row of second.rows) close(cash+=row.net,row.cash);
  const short = compare(a,{...a,price:900000,deposit:0}).second;
  assert.ok(short.q.enough && short.rows[0].cash<0 && !short.feasible);
});

test('a launch slip loses operating time and shifts rate changes inside the fixed window',()=>{
  const {first,second,change} = compare(b,{...b,slip:1});
  const sales = 256*730*.85*6.30;
  const power = 32*15*.65*.85*1.25*730*.1007;
  const lost = sales*.81-power;
  close(second.cash-first.cash,-lost);
  close(second.profit-first.profit,-lost);
  // Lose month 3 but benefit from the later rate cuts in months 15 and 27.
  close(change,(power-sales)/1.12**(3/12)+sales*(.1/1.12**(15/12)+.09/1.12**(27/12)));
  assert.equal(second.rows.length,36);
  assert.equal(second.rows[2].stage,'Commissioning');
  close(second.rows[3].sales,sales);
});

test('first reversal reruns each service path and moves the investment with first rent',()=>{
  for (const fabric of Object.keys(E.fabrics)) for (const service of ['wholesale','buy','build']) {
    const run = slip=>compareProcurement(E,book,fabric,service,a,{...b,deposit:20,slip});
    const {reversal} = run(0);
    assert.equal(reversal,2);
    assert.equal(run(1).lead,'B');
    assert.equal(run(1).reversal,1);
    const {second,lead} = run(reversal);
    assert.equal(lead,'A');
    assert.equal(second.rows.find(r=>r.sales).m,5);
    if (service!=='wholesale') {
      assert.equal(second.rows.find(r=>r.fee).m,5);
      assert.equal(second.rows.find(r=>r.stage==='Managed').m,service==='buy'?8:12);
    }
  }
  assert.equal(compare(b,a).reversal,2);
  assert.equal(compare(a,a).reversal,null);
  assert.equal(compare({...a,slip:10},{...b,slip:10}).reversal,null);
  for (const patch of [{slip:11},{slip:-1},{slip:NaN},{slip:.5},{deposit:-1},{deposit:101},{deposit:1.2},{deposit:NaN}])
    assert.throws(()=>compare(a,{...b,...patch}));
});

test('delay probabilities weight complete calendars and reverse the wholesale ranking at 79%',()=>{
  const c = compare(a,b);
  const risk = c.deliveryRisk('B',2,50);
  const lost = 256*730*.85*6.30*.81-32*15*.65*.85*1.25*730*.1007;
  for (const key of ['cash','profit']) close(risk.expected[key]-risk.other[key],1250400-lost);
  close(risk.gap,453801.06379555);
  assert.equal(risk.flip,79);
  assert.equal(c.deliveryRisk('B',2,78).leader,'B');
  assert.equal(c.deliveryRisk('B',2,79).leader,'A');
  assert.equal(compare(b,a).deliveryRisk('A',2,79).leader,'B');
  assert.equal(c.deliveryRisk('B',1,100).flip,null);
  assert.equal(c.deliveryRisk('A',2,50).flip,null);
  assert.equal(compare(a,a).deliveryRisk('A',2,0).leader,null);
  assert.equal(compare(a,a).deliveryRisk('A',2,50).leader,'B');
  assert.equal(compare(a,{...b,deposit:20}).deliveryRisk('B',2,50).flip,88);
});

test('both probability endpoints match deterministic projects across all nine paths',()=>{
  for (const fabric of Object.keys(E.fabrics)) for (const service of ['wholesale','buy','build']) {
    const run = slip=>compareProcurement(E,book,fabric,service,a,{...b,deposit:20,slip});
    const c = run(1), late = run(4);
    for (const [chance,project] of [[0,c.second],[100,late.second]]) {
      const risk = c.deliveryRisk('B',3,chance);
      for (const key of ['cash','profit','npv']) close(risk.expected[key],project[key]);
      assert.deepEqual(risk.late,late.second);
      assert.deepEqual(risk.planned,c.second);
    }
  }
});

test('delivery risk keeps funding outcome-specific and respects remaining commissioning time',()=>{
  const c = compare(a,b);
  const r = c.deliveryRisk('B',10,1);
  assert.ok(r.planned.feasible && !r.late.feasible && r.expected.cash>0);
  for (const args of [['B',2,-1],['A',2,101],['A',2,NaN],['B',1,.5],['B',0,20],
    ['B',1.5,20],['B',11,20],['B',NaN,20],['C',1,10]]) assert.throws(()=>c.deliveryRisk(...args));
  assert.throws(()=>compare(a,{...b,slip:9}).deliveryRisk('B',2,50));
  assert.throws(()=>compare({...a,slip:10},b).deliveryRisk('A',1,50));
});

test('one late credit changes income and cash only on receipt, then discounts and weights it',()=>{
  const c = compare(a,b);
  const base = c.deliveryRisk('B',2,50);
  for (const [timing,month,minimum] of [['missed',3,10768],['launch',5,10973]]) {
    const run = (amount,p=50)=>c.deliveryRisk('B',2,p,amount,timing);
    const r = run(11000);
    assert.equal(r.paidMonth,month);
    assert.equal(r.requiredCredit,minimum);
    assert.equal(run(minimum-1,100).leader,'A');
    assert.equal(run(minimum,100).leader,'B');
    assert.equal(r.flip,null);
    assert.deepEqual(r.planned,base.planned);
    assert.deepEqual(r.other,base.other);
    assert.deepEqual(run(11000,0).expected,run(0,0).expected);
    assert.deepEqual(r.late.q,base.late.q);
    for (const [i,row] of r.late.rows.entries()) {
      const old = base.late.rows[i];
      close(row.net-old.net,row.m===month?352000:0);
      close(row.profit-old.profit,row.m===month?352000:0);
      close(row.cash-old.cash,row.m>=month?352000:0);
      close(row.sales,old.sales);
    }
    for (const key of ['cash','profit','npv']) {
      const delta = key==='npv'?352000/1.12**(month/12):352000;
      close(r.late[key]-base.late[key],delta);
      close(r.expected[key]-base.expected[key],delta/2);
    }
  }
  const values = ({switchSupplier,...data})=>data;
  assert.deepEqual(values(c.deliveryRisk('B',2,50)),values(base));
});

test('a credit cannot fund earlier deficits or exceed the selected invoice',()=>{
  const c = compare(a,b);
  const early = c.deliveryRisk('B',10,50,11000,'missed').late;
  const late = c.deliveryRisk('B',10,50,11000,'launch').late;
  close(early.cash,late.cash);
  close(early.lowest,93392.38);
  close(late.lowest,-258607.62);
  assert.ok(early.feasible && !late.feasible);
  assert.equal(c.deliveryRisk('B',1,50).requiredCredit,0);
  assert.equal(compare({...a,price:1},{...b,price:1}).deliveryRisk('B',2,50).requiredCredit,null);
  for (const amount of [-1,1.5,NaN,Infinity,565001]) assert.throws(()=>c.deliveryRisk('B',2,50,amount));
  assert.throws(()=>c.deliveryRisk('B',2,50,1,'unknown'));
  assert.equal(c.deliveryRisk('A',2,50,600000).payout,600000*32);
});

test('late protection follows selected offer dates across staged and managed paths',()=>{
  for (const fabric of Object.keys(E.fabrics)) for (const service of ['wholesale','buy','build']) {
    const c = compareProcurement(E,book,fabric,service,{...b,deposit:20,slip:1},a);
    const run = amount=>c.deliveryRisk('A',2,100,amount,'launch');
    const {requiredCredit,paidMonth,late} = run(0);
    assert.equal(paidMonth,6);
    assert.ok(requiredCredit>0);
    const protectedBid = run(requiredCredit);
    assert.equal(protectedBid.leader,'A');
    assert.equal(run(requiredCredit-1).leader,'B');
    assert.deepEqual(protectedBid.late.rows[0],late.rows[0]);
    close(protectedBid.late.rows[5].fee,late.rows[5].fee);
  }
});

test('cancellation compares the known delay with a replacement inside the same horizon',()=>{
  const c = compare(a,{...b,deposit:20});
  const risk = c.deliveryRisk('B',4,50);
  const s = risk.switchSupplier(80);
  assert.equal(s.deposit,3616000);
  assert.equal(s.refund,2892800);
  assert.equal(s.due,19280000);
  assert.equal(s.balance,0);
  assert.equal(s.firstRent,4);
  assert.equal(s.rows.length,36);
  assert.equal(risk.late.q.delay+1,7);
  close(s.gap,386670.547554847);
  close(s.cash-risk.late.cash,386497.3425);
  close(s.profit-risk.late.profit,386497.3425);
  close(s.lowest,1195348.095);
  assert.equal(s.threshold,70);
  assert.ok(risk.switchSupplier(69).gap<0 && risk.switchSupplier(70).gap>0);
  assert.equal(risk.switchSupplier(0).feasible,false);
  assert.equal(c.deliveryRisk('B',2,50).switchSupplier(100).threshold,null);
  const credited = c.deliveryRisk('B',4,0,15000,'missed').switchSupplier(80);
  assert.deepEqual(credited.rows,s.rows);
  close(credited.gap,s.gap-480000/1.12**(3/12));
  assert.ok(credited.gap<0);
  assert.deepEqual(c.deliveryRisk('B',4,100).switchSupplier(80),s);
});

test('switch retains sunk costs, replaces support and moves the new balance to month two',()=>{
  const original = {...a,deposit:20,site:4000,support:750};
  const replacement = {...b,deposit:25,site:2000,support:500,slip:1};
  const risk = compare(original,replacement).deliveryRisk('A',3,50);
  const s = risk.switchSupplier(50);
  assert.equal(s.loss,32*(60000+4000+2500));
  assert.equal(s.due,32*(565000*.25+2000));
  assert.equal(s.balance,32*565000*.75);
  close(s.rows[0].net,s.refund-s.due-risk.planned.rows[0].op);
  close(s.rows[1].net,-s.balance-risk.other.rows[1].op);
  close(s.rows[0].profit,-risk.planned.rows[0].op-s.loss);
  close(s.rows[1].profit,-risk.other.rows[1].op);
  assert.equal(s.firstRent,5);
  const full = risk.switchSupplier(100);
  close(full.npv-s.npv,s.refund/1.12**(1/12));
  close(full.cash-s.cash,s.refund);
  close(s.cash-25000000,s.profit);
});

test('switch ledgers reconcile across service paths and move managed decisions with rent',()=>{
  for (const fabric of Object.keys(E.fabrics)) for (const service of ['wholesale','buy','build']) {
    const risk = compareProcurement(E,book,fabric,service,{...a,deposit:60},b).deliveryRisk('B',4,0);
    const s = risk.switchSupplier(100);
    let cash = risk.planned.q.cash, pv = cash-25000000;
    for (const row of s.rows) {
      cash += row.net;
      pv += row.net/1.12**(row.m/12);
      close(row.cash,cash);
    }
    close(cash,s.cash);
    close(s.npv,pv);
    close(s.profit,s.cash-25000000);
    assert.equal(s.rows.find(row=>row.stage==='Wholesale').m,4);
    if (service!=='wholesale')
      assert.equal(s.rows.find(row=>row.stage==='Managed').m,service==='buy'?7:11);
  }
});

test('switch validates refund terms and handles a zero deposit or unavailable replacement',()=>{
  const risk = compare(a,{...b,deposit:0}).deliveryRisk('B',4,50);
  assert.deepEqual(risk.switchSupplier(0),risk.switchSupplier(100));
  for (const percent of [-1,0.5,101,NaN,Infinity]) assert.throws(()=>risk.switchSupplier(percent));
  assert.throws(()=>compare({...a,slip:10},b).deliveryRisk('B',2,50).switchSupplier(100));
});

test('overview separates the expected purchase from the confirmed decision and credit',()=>{
  const c = compare(a,b);
  const summary = (credit,chance=50)=>{
    const r = c.deliveryRisk('B',2,chance,credit);
    return procurementSummary(c,'B',r,r.switchSupplier(100));
  };
  const {schedule,expected,confirmed,failures} = summary(0);
  assert.deepEqual(failures,[]);
  assert.equal(schedule.winner,'Offer B');
  close(schedule.margin,1242524.655753694);
  assert.equal(schedule.reversal,2);
  close(expected.margin,453801.06379555);
  close(expected.impact,-1577447.183916288);
  assert.equal(expected.flip,79);
  assert.equal(confirmed.winner,'Wait for B');
  close(confirmed.margin,444859.048411591);
  assert.ok([schedule,expected,confirmed].every(x=>x.best<0));
  const flip = summary(0,79);
  assert.equal(flip.expected.winner,'Offer A');
  assert.deepEqual(flip.confirmed,confirmed);
  const paid = summary(11000);
  assert.equal(paid.expected.payout,352000);
  assert.equal(paid.expected.flip,null);
  const pv = 352000/1.12**(5/12);
  assert.equal(paid.expected.paidMonth,5);
  close(paid.expected.creditPV,pv);
  close(paid.expected.impact,expected.impact+pv);
  close(paid.expected.margin,expected.margin+pv/2);
  close(paid.confirmed.margin,confirmed.margin+pv);
});

test('overview tracks the selected side, individual funding failures, ties and missing results',()=>{
  const c = compare({...b,deposit:20},a);
  const r = c.deliveryRisk('A',4,50);
  const s = procurementSummary(c,'A',r,r.switchSupplier(80));
  assert.equal(s.schedule.winner,'Offer A');
  assert.equal(s.confirmed.winner,'Switch to B');
  assert.equal(s.confirmed.threshold,70);
  close(s.confirmed.margin,386670.547554847);
  const unfunded = procurementSummary(c,'A',r,r.switchSupplier(0));
  assert.deepEqual(unfunded.failures.map(x=>x.label),['Switch to B']);
  assert.ok(unfunded.confirmed.failed && !unfunded.expected.failed && !unfunded.schedule.failed);
  assert.ok(unfunded.failures[0].lowest<0);
  const stress = c.deliveryRisk('A',10,1);
  assert.equal(procurementSummary(c,'A',stress).failures[0].label,'A late');
  const tie = compare(a,a);
  const tied = procurementSummary(tie,'B',tie.deliveryRisk('B',1,0));
  assert.equal(tied.schedule.winner,null);
  assert.equal(tied.expected.winner,null);
  assert.equal(tied.confirmed,undefined);
  assert.equal(procurementSummary(c,'A').expected,undefined);
  assert.deepEqual(procurementSummary(null,'A'),{});
});

test('overview reconciles all nine paths with their detailed results',()=>{
  for (const fabric of Object.keys(E.fabrics)) for (const service of ['wholesale','buy','build']) {
    const c = compareProcurement(E,book,fabric,service,a,b);
    const risk = c.deliveryRisk('A',3,65,7500,'missed');
    const swap = risk.switchSupplier(60);
    const s = procurementSummary(c,'A',risk,swap);
    for (const [card,x,y] of [[s.schedule,c.first,c.second],[s.expected,risk.expected,risk.other],
      [s.confirmed,risk.late,swap]]) {
      close(card.margin,Math.abs(x.npv-y.npv));
      close(card.best,Math.max(x.npv,y.npv));
    }
  }
});

test('signed orders reverse the confirmed decision at 79% with month-end cover',()=>{
  const risk = compare(a,b).deliveryRisk('B',2,0);
  const swap = risk.switchSupplier(100);
  const run = pct=>signedStarts(risk,swap,12,pct,'cover',10);
  const {start,volume,rate,wait,change,flip} = run(100);
  assert.deepEqual([start,volume,rate,wait.missed,change.missed,flip],[3,158848,6.3,2,1,79]);
  const cost = 158848*3.70;
  close(wait.rent,2001484.80);
  close(wait.cover,3176960);
  close(wait.npv,risk.late.npv-cost*(1.12**(-3/12)+1.12**(-4/12)));
  close(change.npv,swap.npv-cost*1.12**(-3/12));
  close(change.npv-wait.npv,121090.174131073);
  for (const [result,base,n] of [[wait,risk.late,2],[change,swap,1]]) {
    for (const key of ['profit','cash']) close(result[key],base[key]-n*cost);
    close(result.lowest,Math.min(risk.planned.q.cash,...base.rows.map(row=>
      row.cash-cost*Math.max(0,Math.min(n,row.m-2)))));
  }
  assert.ok(run(78).wait.npv>run(78).change.npv);
  assert.ok(run(79).wait.npv<run(79).change.npv);
  close(risk.expected.npv,risk.planned.npv);
  close(risk.planned.npv,-6830157.923034057);
});

test('deferral and unsigned orders add nothing, cancellation only adds the customer credit',()=>{
  const risk = compare(a,b).deliveryRisk('B',2,100);
  const swap = risk.switchSupplier(100);
  const before = JSON.stringify({risk,swap});
  for (const result of [signedStarts(risk,swap,12,100,'defer',0),signedStarts(risk,swap,12,0,'cover',10)]) {
    for (const key of ['cash','profit','npv','lowest']) {
      close(result.wait[key],risk.late[key]);
      close(result.change[key],swap[key]);
    }
  }
  const {wait,change,flip} = signedStarts(risk,swap,12,100,'cancel',25);
  assert.equal(flip,null);
  close(wait.credit,500371.20);
  close(change.credit,250185.60);
  close(wait.npv,risk.late.npv-250185.60*(1.12**(-3/12)+1.12**(-4/12)));
  assert.equal(wait.cover+wait.rent,0);
  assert.equal(JSON.stringify({risk,swap}),before);
  for (const args of [[101,'cover',10],[1.5,'cover',10],[50,'cancel',101],[0,'cover',NaN],[1,'other',0]])
    assert.throws(()=>signedStarts(risk,swap,12,...args));
});

test('supplier payout stays with waiting and replacement before the promise needs no cover',()=>{
  const risk = compare({...a,slip:2},b).deliveryRisk('A',1,100,10000,'missed');
  const swap = risk.switchSupplier(80);
  const result = signedStarts(risk,swap,12,50,'cover',10);
  assert.equal(result.change.missed,0);
  close(result.change.npv,swap.npv);
  const unpaid = compare({...a,slip:2},b).deliveryRisk('A',1,100);
  close(result.wait.npv,unpaid.late.npv+(320000-79424*3.70)*1.12**(-5/12));
});
