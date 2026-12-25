const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const {book} = require('../scripts/catalog');
const {compareProcurement} = require('../web/procurement');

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
  assert.deepEqual(c.deliveryRisk('B',2,50),base);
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
