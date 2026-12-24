// Local design check against docs/strategy/pilot.md. Synthetic USD, no real counterparty.
import assert from 'node:assert/strict'
export function settlement(delay){
  assert(Number.isInteger(delay) && delay>=0)
  const entries=[], ledger=[]
  let buyerCredit=0, facilityCredit=0, cash=0
  function settle(month,stage){
    const row={month,buyer:0,operator:0,facility:0}
    function pay(from,to,usd,why){
      assert(Number.isSafeInteger(usd) && usd>=0)
      if(usd===0)return
      entries.push({month,why,from,to,usd})
      row[from]-=usd
      row[to]+=usd
    }
    if(stage==='sign'){
      buyerCredit=100000*2
      facilityCredit=2*150000
      pay('buyer','operator',buyerCredit,'quarter 4 advance')
      pay('operator','facility',facilityCredit,'quarters 3 and 4 advance')
    }else if(stage==='idle'){
      pay('operator','facility',50000,'reserved before acceptance')
    }else{
      const buyerApplied=stage===4?Math.min(200000,buyerCredit):0
      const facilityApplied=stage>=3?Math.min(150000,facilityCredit):0
      pay('buyer','operator',200000-buyerApplied,'service Q'+stage)
      pay('operator','facility',150000-facilityApplied,'hosting Q'+stage)
      buyerCredit-=buyerApplied
      facilityCredit-=facilityApplied
      entries.push({month,quarter:stage,buyerApplied,facilityApplied})
    }
    assert.equal(row.buyer+row.operator+row.facility,0)
    cash+=row.operator
    ledger.push({...row,cash,buyerCredit,facilityCredit})
  }
  settle(0,'sign')
  for(let m=1;m<=delay;m++)settle(m,'idle')
  for(let q=1;q<=4;q++)settle(delay+3*q,q)
  assert.equal(buyerCredit+facilityCredit,0)
  return {entries,ledger,funding:-Math.min(...ledger.map(r=>r.cash)),cash}
}
// Independent dimensions for a single illustrative service month.
// No inference from paid hours to metered load. Bundle includes all energy.
export function month({sold=0.75,meterKW=600,rate=0.10,bundled=false}={}){
  assert(sold>=0 && sold<=1 && rate>=0 && meterKW>=0)
  const receipts=256*730*sold*9
  const kWh=meterKW*730
  const energy=bundled?0:kWh*rate
  return {receipts,kWh,energy}
}
const now=settlement(0),later=settlement(1)
assert.deepEqual([now.funding,later.funding,now.cash,later.cash],[100000,150000,200000,150000])
assert.deepEqual(later.ledger.map(r=>Object.values(r)),[
  [0,-200000,-100000,300000,-100000,200000,300000],
  [1,0,-50000,50000,-150000,200000,300000],
  [4,-200000,50000,150000,-100000,200000,300000],
  [7,-200000,50000,150000,-50000,200000,300000],
  [10,-200000,200000,0,150000,200000,150000],
  [13,0,0,0,150000,0,0]
])
const base=month(),lessDemand=month({sold:0.65}),lessLoad=month({meterKW:500})
assert.equal(lessDemand.energy,base.energy)
assert.equal(base.receipts-lessDemand.receipts,168192)
assert.equal(lessLoad.receipts,base.receipts)
assert.equal(base.energy-lessLoad.energy,7300)
assert.equal(month({rate:0}).energy,0)
assert.equal(month({bundled:true}).energy,0)
assert.equal(month({sold:0}).energy,43800)
console.log(JSON.stringify({fundingOnTime:now.funding,fundingAfterSlip:later.funding,endingCash:later.cash,base,lessDemand,lessLoad}))
if(process.argv.includes('--detail'))console.log(JSON.stringify(later,null,2))
