# When does metering pay for a GPU rental business?

**Replay each tenant’s month before choosing a billing system.** In this
hypothetical example, two customers together allocate 28,000 GPU-hours.
An $8 rate with a monthly minimum beats $9 usage billing when one customer
is quiet and the other busy. Split those same hours evenly and usage
billing wins. The minimum applies separately to each bill.

If both tenants accept the minimum, building the meter leads licensing by
**$5,613 in present value** on the first mix. A one-month delay to the
build alone reverses that decision. If each tenant picks its cheapest
contract, the build loses **$1.26 million** versus fixed rent. Before budgeting
a build, measure the hours that actually escape billing and confirm that
the buyers would sign the proposed terms.

## Define the contract before estimating the savings

Two training teams each reserve four eight-GPU servers for months 9–36.
Each has 23,360 GPU-hours of capacity per 730-hour month. One allocates
8,000 and the other 20,000 each month. An allocated GPU-hour is one GPU
assigned to a job for one hour, including time waiting on data. The provider
keeps unused capacity available for that team. No resale, additional sales,
renewal uplift or change in demand is assumed.

| Offer | Monthly charge for each team |
|---|---|
| Fixed | $120,000 for access to the four servers |
| Usage | $9 × captured GPU-hours |
| Minimum | $8 × the greater of 12,000 and captured GPU-hours |

At complete capture, the lighter user would pay $72,000 on usage or
$96,000 on minimum. The heavier user would pay $180,000 or $160,000.
**The busy team pays more than fixed rent under both alternatives.** The
operator cannot assume that both customers switch. If customers can choose
freely, the busy team could keep fixed rent and the light team could select
usage. That yields $192,000 before errors and billing costs, $48,000 below
two fixed rentals. The six common-offer paths require both tenants to accept the same terms. Keeping fixed contracts is a valid decision.

## What it takes to issue an invoice

All rates, costs, error shares and contracts in this study are invented for
sensitivity testing. The operator already has an allocation log, tenant
identity and a fixed invoicing process. Every option must reconcile usage,
support disputes and close on time. Exclude a path if it cannot do that.

| Method | Integration / testing hours | Month 3 expense | Monthly operations from month 9 | Hours missed |
|---|---:|---:|---:|---:|
| Existing fixed invoices | 0 / 0 | $0 | No extra cost | Inapplicable |
| Manual reconciliation | 40 / 20 | $6,000 | $4,000 | 4% |
| Licensed meter with integration | 200 / 100 | $30,000 | $2,500 plus license | 1% |
| In-house meter | 700 / 300 | $100,000 | $3,000 | 0.25% |

Budget $100 per engineering or test hour. Monthly costs cover 40, 20 or 25
hours respectively of review, support and upkeep at $100, plus $500 hosting
for either automated path. No new hardware. The license adds the greater
of $1,500 or 1% of both invoices combined each month. All paths launch
together after validation. Charge each setup once. Collect the final bill
at month-end. No credits, collection losses, late corrections or taxes.

Missed hours are valid allocations omitted after reconciliation. Apply the
loss percentage separately to each tenant before its minimum. Assume
fractional hours and the same loss rate for both. With the licensed meter,
7,920 and 19,800 hours reach billing. Under the minimum, the first team
still pays for 12,000. Only the second team's 200 missing hours reduce
receipts, by $1,600. Under usage, all 280 missed hours cost $2,520.
Always compare leakage to a complete invoice on the **same** terms.

## Follow the money

The following changes are relative to two fixed invoices totaling $240,000
per month. Monthly gain deducts operating and licensing costs. Added cash
also equals the change in pre-tax profit because setup is expensed and
there is no debt. Payback is the first month cumulative incremental cash
reaches zero after setup.

| Meter and offer | Monthly receipts | Lost receipts | Monthly billing cost | Monthly gain | Added cash | Added NPV | Payback month |
|---|---:|---:|---:|---:|---:|---:|---:|
| Manual usage | $241,920 | $10,080 | $4,000 | −$2,080 | −$64,240 | −$53,061 | None |
| Licensed usage | $249,480 | $2,520 | $4,995 | $4,485 | $95,586 | $72,678 | 15 |
| Built usage | $251,370 | $630 | $3,000 | $8,370 | $134,360 | $92,841 | 20 |
| Manual minimum | $249,600 | $6,400 | $4,000 | $5,600 | $150,800 | $121,320 | 10 |
| Licensed minimum | $254,400 | $1,600 | $5,044 | $9,356 | $231,968 | $183,274 | 12 |
| Built minimum | $255,600 | $400 | $3,000 | $12,600 | $252,800 | $188,887 | 16 |

At 12% effective annual discount, the 28 month-end gains have a combined
weight of 22.705822. Subtract setup discounted by 1.12 raised to −3/12.
For example, the build earns $3,244 more each month than licensing under
minimum billing, against $70,000 more upfront. Use unrounded flows.

With free choice, keep the heavy user at $120,000 and bill the light user
for 7,980 captured hours at $9 on the built meter. Receipts are $191,820.
Keeping the full $3,000 monthly operating cost and $100,000 setup reduces
cash by $1,533,040 and NPV by $1,259,291 versus fixed rent. This stress
case assumes customers choose by price at the stated workloads. Actual
selection remains unknown.

## Where the decision changes

All price and loss thresholds below use incremental NPV versus fixed rent,
including setup.

- **Mix.** Transfer 531 hours per month from the busy team to the quiet
  one and built usage overtakes built minimum. For licensing the first
  whole-hour transfer is 622. At 14,000 each, built minimum falls to
  −$541,332 added NPV. Built usage stays at +$92,841. A fleet average
  cannot tell you how much the minimum protects.
- **Accuracy.** At $9, the largest missed shares that still cover all
  incremental costs are 3.07% manually, 2.28% licensed and 1.87% built,
  in 0.01 percentage point steps. At the assumed losses, the first rates
  that cover fixed rent and costs are $9.09, $8.89 and $8.86 respectively.
  At zero loss these rates fall to $8.73, $8.80 and $8.84.
  If all three meters capture every hour at unchanged costs, manual
  minimum leads at +$266,637. Test residual loss with an independent log
  before paying for automation.
- **Delivery.** Another $5,774 of build expense in month 3 nearly erases
  its lead over licensing. If the build starts billing in month 10 and
  fixed rent continues through month 9, with recurring costs also deferred,
  built minimum falls to +$177,314. Licensing then leads by $5,960.

## Keep the fleet in the comparison

Use the [36-month Spectrum-X scenario](../../economy/releases/2026-12-21.1.json).
Keep all 32 nodes wholesale through month 8. From month 9 remove eight
nodes’ share of wholesale receipts at the prevailing rate, including
operating-year declines. Assume allocated hours draw active power and
unallocated hours draw idle power. The eight nodes previously operated at
85% of 46,720 GPU-hours. Moving to 28,000 saves $1,796.74 monthly at
15 kW per node, 35% idle draw, PUE 1.25 and $0.1007/kWh. Power follows
actual allocation even when a meter misses an event or a minimum bills
unused hours. Leave shared overhead unchanged.

| Whole project | Ending cash | Pre-tax profit | Project NPV |
|---|---:|---:|---:|
| Original wholesale | $19,572,175 | −$5,427,825 | −$8,072,683 |
| Two fixed rentals | $20,112,862 | −$4,887,138 | −$7,662,483 |
| Licensed minimum | $20,344,830 | −$4,655,170 | −$7,479,209 |
| Built minimum | $20,365,662 | −$4,634,338 | −$7,473,596 |
| Tenant choice · fixed plus built usage | $18,579,822 | −$6,420,178 | −$8,921,773 |

Minimum cash stays $2,294,099 in month 2. Even the best incremental result
leaves the project underwater. Keep this study separate from portal and
inference comparisons that already charge integration or displace rent.

## What to verify before switching

Public documentation reviewed December 26, 2026. The
[OpenCost specification](https://opencost.io/docs/specification/) separates
allocation from usage in cost accounting. The customer agreement determines
which events earn revenue. [Stripe's metering guide](https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api)
describes asynchronous processing and duplicate prevention. Stripe sells
billing services. Neither source establishes these hypothetical costs,
losses, contract terms or willingness to pay. No supplier quote was used. The hypothetical license supplier earns
more as gross invoices rise above the fee floor.

Run shadow invoices without charging customers. Compare scheduler start
and release records with captured events by tenant and billing period.
Check duplicates, late arrivals, reversals, boundary-spanning allocations
and dispute outcomes. Reconcile to settled invoices before classifying a
gap as lost revenue. Track overbilling separately. Measure staff hours,
license scope and actual willingness to accept the minimum.

Run `node docs/research/metering.mjs` from the repository root to reproduce
the ledgers and threshold checks.
