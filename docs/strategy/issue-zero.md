# Three things to check before you sign

**Sample edition · December 22, 2026 · For review only**
[Strategy](README.md) · [Evidence rules](research.md) · [Source snapshot](../../economy/releases/2026-12-21.1.json)

These are conditional calculations. We have no matched wholesale transaction for a 32-node B300 cluster. That field stays blank. No previous edition exists, so there is no weekly price change to report.

## Power · How much extra rent would erase cheaper electricity?

**$13.86 per reserved IT kW-month** in a steady operating month. **$13.38** over the project's 36 months on a discounted basis. At the second threshold, we would ask for firm tariffs and capacity terms before paying any more for the lower energy rate.

The US Energy Information Administration (EIA) published these industrial averages on November 24, 2026, in [Electric Power Monthly, table 5.6.A](https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_6_a). The table rolls forward. Here are the cells used, checked December 22, with [back issues](https://www.eia.gov/electricity/monthly/backissues.php) for subsequent review. The calculations are ours.

| Period | Nevada | Texas | Difference | Steady-month rent threshold | Savings after $14.50 extra rent per kW-month |
|---|---:|---:|---:|---:|---:|
| Sep 2025, final | 10.01¢/kWh | 6.56¢/kWh | 3.45¢/kWh | $15.53 | +$1,027/month |
| Sep 2026, preliminary | 10.07¢/kWh | 6.99¢/kWh | 3.08¢/kWh | $13.86 | −$639/month |

At a hypothetical $14.50 premium, the cheaper-power option wins in the first row and loses in the second. **These are two historical spreads from the same publication applied to one fixed scenario.** This comparison ranks neither state as a site. It cannot reconstruct the information available in September 2025.

- The example reserves 1,000 kW of IT capacity. The engine estimates IT load as 32 × 15 × (0.35 + 0.65 × 0.85) + 60 = 493.2 kW. Multiply by 1.25 for cooling and other facility overhead to get 616.5 kW at the meter. Peak IT load in this scenario is 540 kW. Reservation, peak and metered load differ.
- Each month represents 730 hours. Multiply 616.5 × 730 × $0.0308 to get $13,861.39. Divide by 1,000 reserved kW. Subtract the hypothetical $14,500 monthly premium to get −$638.61.
- For the longer comparison, hold that illustrative spread constant. Divide discounted energy savings by discounted reserved kW-months. Rent starts immediately. Lower draw during two commissioning months reduces the affordable premium.
- The physical profile combines the [NVIDIA reference topology](https://docs.nvidia.com/reference-architectures/hgx-ai-factory/network-logical-architecture), a [supplier's 15 kW/server estimate](https://www.amcompute.com/managedgpus/b300) and planning assumptions. EIA is one source for both price cells. This is a multi-input calculation, never a multi-seller index.

**What if the customer pays but leaves the machines idle?** The current engine uses the same 85% for sold hours and the share of time at full server power. It assumes 35% server power at idle, plus 60 kW for other IT. Keep billing at 85% but hold all servers at idle. Draw falls to (32 × 15 × 0.35 + 60) × 1.25 = 285 kW. At the 2026 spread the steady-month threshold drops to **$6.41 per reserved kW-month**. This separate stress calculation requires no change in revenue. A meter reading can be more useful here than the invoice.

**Ask the facility** for the interval load curve, energy pass-through, minimum bill, demand charges, escalator, metering boundary and first bill date. Replace the proxy with the actual tariff. Reject the comparison if rent includes electricity or the capacity terms differ until those differences are reconciled.

## Contracts · Who finances a $2 GPU-hour?

Two buyers each contract for one year at a hypothetical $2 per GPU-hour, in four equal blocks delivered at quarter end. One pays in arrears. The other pays for the last block at signing and receives a credit at the end. With a common 10% effective annual discount rate, the second contract costs the buyer **4.82¢ more per discounted contracted GPU-hour**. The seller receives the same timing benefit on this shared basis. Cash received early still carries a service obligation.

| Cash paid per one hour in each of four blocks | Signing | Q1 | Q2 | Q3 | Q4 | Total |
|---|---:|---:|---:|---:|---:|---:|
| Arrears | $0 | $2 | $2 | $2 | $2 | $8 |
| Last quarter prepaid | $2 | $2 | $2 | $2 | $0 | $8 |

Let D(q) = 1.10^(−q/4). Divide 2 × (1 − D(4)) by the sum of D(1) through D(4). At a zero discount rate the difference vanishes. This example ignores credit risk, taxes and different funding rates. It works for any accelerator. This calculation is separate from the current simulator.

**Why look for this clause?** A [CoreWeave SEC filing, March 2025](https://www.sec.gov/Archives/edgar/data/1769628/000119312525052207/d899798ds1a.htm) describes customer advances generally credited near contract end. A [Core Scientific disclosure, June 2024](https://www.sec.gov/Archives/edgar/data/1839341/000162828024026483/corzcoreweavehpc.htm) describes CoreWeave funding site improvements with credits capped at half the monthly hosting fees. The operator can receive financing downstream and supply it upstream. The disclosures do not connect a particular customer to a particular facility. No company price was inferred.

**Ask both counterparties** which cash moves at signing, which commitments start at acceptance, what gets credited and who bears a commissioning slip. Show any unmatched obligations separately.

## Procurement · Can a month erase $691,200 in switch savings?

**Yes, in this stress test.** The existing US wholesale scenario starts with 32 eight-GPU B300 servers, two months to acceptance, 85% billed hours, $6.30 initial net per GPU-hour, 10% price declines at operating anniversaries, zero debt and resale, and a 12% annual project hurdle. Only the delay in the last row changes relative to the second row. Keep the end fixed at month 36.

| Scenario | Initial capital | Net present value at $6.30 starting net | Required starting net per billed GPU-hour |
|---|---:|---:|---:|
| Spectrum-X, 2 months | $21,952,000 | −$8,072,683 | $8.2545 |
| Whitebox, 2 months | $21,260,800 | −$7,381,483 | $8.0871 |
| Whitebox, 3 months | $21,260,800 | −$8,173,931 | $8.3431 |

The extra month costs $792,448 in project net present value (NPV) and leaves the delayed option $101,248 behind. Neither option clears the hurdle. The same delay can be applied to either fabric. We have no measured difference in acceptance times or performance. The per-port assumptions come from [Hedgehog, a networking vendor with a commercial interest](https://hedgehog.cloud/blog/network-capex-is-the-smallest-line-on-your-ai-cluster-bom-and-the-one-that-determines-what-every-other-dollar-can-earn). Get independent bills of materials and acceptance guarantees. Include project affiliations in the published byline before launch.

The starting rate is the price that makes project NPV zero given the assumed renewals and fixed billed volumes. A flat whitebox rate at two months gives **$7.4035** instead. At 95% fill with the original price declines the result is **$7.2535**. Neither is an observed clearing price or the incremental cost of selling idle installed capacity. A price change may itself change demand.

### Reproduce the edition

Run this from the repo root with Node.js 22 and [the reviewed model revision](https://github.com/afewell-hh/neocloud-economics/tree/36d545b2b817558f05ee9f518f6b7487a0665a93). It reads the dated release directly. Bisection independently checks the rate derived from discounted sales.

```sh
node <<'NODE'
const assert = require('node:assert/strict')
const E = require('./economy/model')
const book = require('./economy/releases/2026-12-21.1.json')
const run = (fabric, overrides = {}) => E.project(E.params(book, overrides), fabric)
const pv = (r, fn) => r.rows.reduce((s, row) => s + fn(row) / 1.12 ** (row.m / 12), 0)
const base = run('oc')
const idleKW = (32 * 15 * .35 + 60) * 1.25
console.log('Paid but idle', idleKW * E.hours * .0308 / 1000)
for (const spread of [.0345, .0308]) {
  const saving = base.rows[2].kw * E.hours * spread
  console.log(saving / 1000, saving - 14500,
    pv(base, row => row.kw * E.hours * spread) / pv(base, () => 1000))
}
const d = q => 1.10 ** (-q / 4)
console.log(2 * (1 - d(4)) / (d(1) + d(2) + d(3) + d(4)))
for (const [fabric, changes] of [['sx', {}], ['oc', {}], ['oc', {ocDelay:3}],
                                 ['oc', {decay:0}], ['oc', {fill:95}]]) {
  const r = run(fabric, changes)
  const rate = 6.30 * (1 - r.npv / pv(r, row => row.sales))
  const check = net => run(fabric, {...changes, reserved:net, haircut:0}).npv
  let lo = 0, hi = 100
  for (let n = 0; n < 60; n++) {
    const mid = (lo + hi) / 2
    if (check(mid) < 0) lo = mid
    else hi = mid
  }
  assert(Math.abs(rate - hi) < 1e-8 && Math.abs(check(rate)) < .01)
  console.log(fabric, changes, r.q.capex, Math.round(r.npv), rate.toFixed(4))
}
NODE
```
