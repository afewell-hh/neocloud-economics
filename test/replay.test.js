const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const {book} = require('../scripts/catalog');
const {supplierRuns,compareRuns} = require('../web/replay');
const {evaluateSavedBid} = require('../web/scenarios');
const base = {
  bidNetwork:'sx',bidService:'wholesale',riskSide:'B',riskMonths:2,riskChance:50,
  lateCredit:11000,creditTiming:'launch',refundPercent:100,
  Aprice:600000,Aincluded:false,Afreight:2500,Asite:0,Asupport:0,Adeposit:100,Aslip:0,
  Bprice:565000,Bincluded:true,Bfreight:2500,Bsite:0,Bsupport:0,Bdeposit:20,Bslip:0
};
const runs = changes=>supplierRuns(E,book,{...base,...changes});
const close = (x,y)=>assert.ok(Math.abs(x-y)<0.00001,x+' vs '+y);

test('staged payment, idle months and first rent with a credit follow a single realized path',()=>{
  const [,planned,late,swap] = runs();
  assert.equal(planned.firstRent,3);
  assert.equal(late.firstRent,5);
  assert.equal(swap.firstRent,4);
  const {months} = late;
  close(months[0].cash,25000000-2672000-3616000);
  close(months[1].cash,months[0].cash-14464000-354600-285*730*.1007);
  close(months[4].sales,0);
  close(months[5].sales,256*730*.85*6.30);
  close(months[5].net,952822.8685);
  close(months[5].profit,304322.8685);
  close(months[36].cash,19602109.924);
  close(late.profit,-5397890.076);
  close(late.npv,-7935884.471123333);
  assert.deepEqual(runs({riskChance:0}),runs({riskChance:100}));
  assert.deepEqual(runs({lateCredit:0})[3],swap);
  assert.equal(runs({creditTiming:'missed'})[2].months[3].credit,352000);
});

test('every monthly payment, profit and NPV reconciles for both sides and all service paths',()=>{
  for (const bidNetwork of Object.keys(E.fabrics)) for (const bidService of ['wholesale','buy','build'])
    for (const riskSide of ['A','B']) {
      const inputs = Object.freeze({...base,bidNetwork,bidService,riskSide,Adeposit:40,
        Bsite:2500,Asupport:420,Aslip:1,Bslip:2,refundPercent:65});
      const paths = supplierRuns(E,book,inputs);
      const {summary} = evaluateSavedBid(E,book,inputs);
      assert.equal(paths.length,4);
      close(Math.max(paths[0].npv,paths[1].npv),summary.schedule.best);
      close(Math.max(paths[2].npv,paths[3].npv),summary.confirmed.best);
      for (const path of paths) {
        let cash = 25000000, profit = 0, npv = 0;
        assert.equal(path.months.length,37);
        for (const [m,r] of path.months.entries()) {
          assert.equal(m,r.m);
          const net = r.payments.reduce((sum,[,n])=>sum+n,0);
          close(net,r.net);
          cash += net;
          close(cash,r.cash);
          npv += net/1.12**(m/12);
          if (m) close(r.sales+(r.credit??0)-r.op-r.fee-r.depreciation-r.writeOff,r.profit);
          profit += r.profit;
        }
        close(npv,path.npv);
        close(profit,path.profit);
        close(cash-25000000,profit);
        close(path.lowest,Math.min(...path.months.map(r=>r.cash)));
        assert.equal(path.firstRent,path.months.find(r=>r.sales>0).m);
        if (bidService!=='wholesale') assert.equal(path.months.find(r=>r.stage==='Managed').m,
          path.firstRent+(bidService==='build'?7:3));
      }
    }
});

test('infeasible forecasts stay flagged, unavailable switches are omitted and invalid saves fail',()=>{
  const late = runs({riskMonths:10})[2];
  assert.equal(late.feasible,false);
  assert.equal(late.months.find(r=>r.cash<0).m,12);
  assert.equal(runs({Aslip:10}).length,3);
  assert.throws(()=>runs({riskMonths:-1}));
});

test('a first-month launch cannot be cancelled and the late path stays idle until its own launch',()=>{
  const immediate = {...book,inputs:book.inputs.map(x=>x.id==='sxDelay'?{...x,value:0}:x)};
  const paths = supplierRuns(E,immediate,base);
  assert.equal(paths.length,3);
  assert.equal(paths[1].firstRent,1);
  assert.ok(paths[1].months[1].sales>0);
  assert.equal(paths[2].firstRent,3);
  assert.equal(paths[2].months[1].sales,0);
  assert.equal(paths[2].months[1].depreciation,0);
});

test('prepaid late B loses the cash lead to planned A in month four',()=>{
  const [a,,b] = runs({Bdeposit:100,lateCredit:0});
  const {positions,changes} = compareRuns(b,a);
  assert.equal(positions.length,37);
  assert.deepEqual(changes,[{m:4,leader:2}]);
  for (const [m,leader,margin] of [[0,1,1200000],[3,1,227826.4965],[4,2,747147.007],[36,2,322064.895]]) {
    assert.equal(positions[m].leader,leader);
    close(positions[m].margin,margin);
  }
  close(a.profit-b.profit,322064.895);
  close(a.npv-b.npv,334922.528162594);
  assert.deepEqual(compareRuns(a,b).changes,[{m:4,leader:1}]);
});

test('initial ties, rounding noise, ties between leaders and repeated reversals',()=>{
  const path = values=>({months:values.map((cash,m)=>({cash,m}))});
  const a = path([0,0,4,.004,3,0,-10,-2,5,0]);
  const b = path(a.months.map(()=>0));
  const r = compareRuns(a,b);
  assert.deepEqual(r.positions.map(p=>p.leader),[0,0,1,0,1,0,2,2,1,0]);
  assert.deepEqual(r.changes,[{m:6,leader:2},{m:8,leader:1}]);
  assert.equal(r.high,5);
  assert.equal(r.low,-10);
  assert.deepEqual(compareRuns(a,a).changes,[]);
  assert.ok(compareRuns(b,b).high>compareRuns(b,b).low);
});

test('different saved service, supplier and credit paths stay aligned at the same month',()=>{
  const left = runs({riskMonths:10,bidService:'build',creditTiming:'launch'})[2];
  const right = runs({bidNetwork:'ib',bidService:'buy',riskSide:'A',refundPercent:50})[3];
  const before = structuredClone([left,right]);
  const {positions,low} = compareRuns(left,right);
  assert.ok(low<0);
  for (const [m,p] of positions.entries()) {
    close(p.margin,Math.abs(left.months[m].cash-right.months[m].cash));
    assert.equal(p.leader,left.months[m].cash>right.months[m].cash?1:2);
  }
  assert.deepEqual([left,right],before);
});

test('replay identifies the first cash deficit and independently checks reserved IT capacity',()=>{
  const {replayWarning}=require('../web/replay');
  const message=(run,catalog=book)=>{
    const p=E.params(catalog);
    return replayWarning(run,p,E.itCapacity(p));
  };
  for(const run of runs({}))assert.equal(message(run),'');
  assert.equal(message(runs({riskMonths:10})[2]),'Cash first falls below zero in month 12.');
  assert.equal(message(runs({Aprice:900000})[0]),'Cash is short at order.');
  assert.equal(message(runs({Aprice:900000,Adeposit:20})[0]),'Cash first falls below zero in month 1.');
  const catalog=structuredClone(book);
  catalog.inputs.find(x=>x.id==='capacity').value=539.99;
  for(const run of supplierRuns(E,catalog,base)){
    const warning=message(run,catalog);
    assert.match(warning,/IT capacity shortfall.*539\.99 kW.*540 kW/);
    assert.doesNotMatch(warning,/Cash/);
  }
  const both=supplierRuns(E,catalog,{...base,Aprice:900000})[0];
  assert.match(message(both,catalog),/Cash is short at order.*IT capacity shortfall/);
});
