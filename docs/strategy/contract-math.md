# Check the wholesale invoices and project return

[Operator exercise](contract-check.md) · [Input snapshot](../../economy/releases/2026-12-21.1.json) · [Monthly ledger](../../economy/model.js) · [Planning issue](https://github.com/afewell-hh/neocloud-economics/issues/22)

## What changes from the released example?

The released wholesale calculation uses the billed fraction to estimate power. That shortcut would overstate power when a customer pays for unused time. Here we use the ledger for **costs**, set the power proxy independently and calculate each invoice separately. Running the rental report with `--rate 8 --fill 85` would also apply a concession and annual price cuts. Neither applies to these hypothetical fixed net prices.

| Item | Treatment in this exercise |
|---|---|
| Hardware | The 32-server Spectrum-X example from release 2026-12-21.1. The $600,000 server estimate and modeled switch costs are unverified for this order. |
| Cost of capital | The 12% annual effective rate and some network cost inputs draw on Hedgehog scenarios. Hedgehog has a commercial interest in networking. The rate is a modeling choice. |
| Energy | $0.1007/kWh, the release's September 2026 Nevada industrial benchmark. Site tariff, interval load and peak charges are unknown. |
| Offer terms | Invented for this test. No external price listing, negotiated transaction, taxes, financing, resale proceeds or default losses enter the calculation. The customer pays monthly in arrears under either offer. No charge before service. |

## Reconstruct one case

One operating month at 75% use gives 186,880 × 0.75 = 140,160 used GPU-hours. A bills 158,848 GPU-hours and B bills 140,160. Divide A's invoice of $1,270,784 by **used** hours for the buyer's $9.07 effective rate. Divide by **billed** hours for the contract rate of $8.

1. Pay $21,952,000 at order. Each month costs $356,000 plus electricity. Meter power is (32 × 15 × (0.35 + 0.65 × load fraction) + 60) × 1.25 kW. This linear approximation holds the rest of the facility constant.
2. For months 1–2 there is no billing. At zero load the fleet still draws 285 kW. For months 3–36 take load equal to assumed use. At 75%, power is 577.5 kW and electricity costs $42,452.60 per operating month. Total undiscounted cost over 36 months is $36,253,289.76.
3. Discount every month-end amount by dividing by 1.12 raised to the power of (month / 12). At 75% the present value of costs is $34,012,500.32. The discount factors for the 34 invoices sum to 28.402865. Divide discounted costs by discounted billed hours to get each zero-NPV rate. Subtract discounted costs from discounted invoices to get project NPV.

| Use each month | Paid idle GPU-hours under A | Monthly invoice A | Monthly invoice B | NPV of A | NPV of B |
|---|---:|---:|---:|---:|---:|
| 75% | 18,688 | $1,270,784 | $1,261,440 | $2,081,406 | $1,816,009 |
| 76% | 16,819.2 | $1,270,784 | $1,278,259.20 | $2,073,263 | $2,285,580 |

At 76%, A earns the same revenue but pays $286.69 more for electricity each selling month. To test load separately, hold use at 75% and set the load proxy to 85%. Both invoices stay fixed. Both NPVs fall by $81,429. The steady-use crossover survives because the offers have identical costs and settlement dates. A different service obligation, timing or opportunity to resell can change that conclusion.

The two-month comparison uses **undiscounted receipts**. For a monthly minimum, apply the floor before adding the months. At 60% then 92%, A bills 186,880 × (0.85 + 0.92) GPU-hours. B bills 186,880 × (0.60 + 0.92). For a pooled minimum, A bills 186,880 × max(2 × 0.85, 0.60 + 0.92).

## Run the checks

From this revision's repository root with Node.js, run the following. The first pair of rows is A and B at 75%, the next pair at 76%. Calculations keep full precision until display.

```sh
node - <<'NODE'
const assert = require('node:assert/strict')
const E = require('./economy/model')
const book = require('./economy/releases/2026-12-21.1.json')
const terms = {reserved: 9, haircut: 0, decay: 0, debt: 0, resale: 0}
const hours = 32 * 8 * 730
const near = (x, y) => assert(Math.abs(x - y) < 0.005, x + ' vs ' + y)
const bill = use => [8 * hours * Math.max(.85, use), 9 * hours * use]

function compare(use, load = use) {
  const p = E.params(book, {...terms, fill: load * 100})
  const r = E.project(p, 'sx')
  assert.equal(r.q.delay, 2)
  const discount = m => (1 + p.hurdle / 100) ** (-m / 12)
  let weight = 0, pvCost = r.q.capex
  for (const row of r.rows) {
    pvCost += row.op * discount(row.m)
    if (row.m > r.q.delay) weight += discount(row.m)
  }
  const invoices = bill(use)
  const result = [8, 9].map((rate, i) => {
    const paid = invoices[i] / rate
    return {paid, paidIdle: paid - hours * use, invoice: invoices[i],
      costRate: r.tco / (34 * paid), hurdleRate: pvCost / (weight * paid),
      npv: weight * invoices[i] - pvCost}
  })
  // The release bills its load proxy. Only B at matching use and load
  // coincides with the original ledger under the flat price settings.
  if (use === load) near(result[1].npv, r.npv)
  return result
}
const low = compare(.75), high = compare(.76)
near(low[0].costRate, 6.71254)
near(low[1].costRate, 7.60754)
near(low[0].hurdleRate, 7.53867)
near(low[1].hurdleRate, 8.54383)
near(low[0].paidIdle, 18688)
near(high[0].invoice, low[0].invoice)
near(high[1].invoice - low[1].invoice, 16819.20)
console.table([...low, ...high])
near(low[0].npv, 2081405.52)
near(low[1].npv, 1816009.15)
near(high[0].npv, 2073262.62)
near(high[1].npv, 2285579.71)
const [a, b] = bill(8 * .85 / 9)
near(a, b)
const hotter = compare(.75, .85)
for (let i = 0; i < 2; i++) {
  near(hotter[i].invoice, low[i].invoice)
  near(low[i].npv - hotter[i].npv, 81429.00)
}
const gap = use => bill(use)[0] - bill(use)[1]
near(2 * gap(.76), -14950.40)
near(8 * hours * Math.max(2 * .85, .60 + .92) - 9 * hours * (.60 + .92), -14950.40)
near(gap(.60) + gap(.92), 89702.40)
NODE
```
