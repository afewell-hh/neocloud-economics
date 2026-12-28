# How many GPU nodes should stay available for hourly rentals?

**The same 14,600 requested node-hours can justify keeping eight nodes
or twenty on the hourly market.** In this example the difference is
when the requests arrive. Selling monthly contracts against average
hourly demand alone can leave money on the table.

## Two calendars, one operating month

Take 32 interchangeable nodes with eight GPUs each for 730 hours.
Assume enough independent monthly buyers to reserve any number of nodes
at the opening of the month. Hourly buyers request 32 nodes for the
first 365 hours and eight for the remaining 365. Compare that with a
steady twenty every hour. Both calendars request the same total.
Rejected requests expire. Buyers do not switch products.

All amounts are hypothetical USD. A dedicated monthly node costs the
buyer $35,040 upfront ($6 × 8 × 730). The buyer runs it for the first
548 hours. Keep the remaining 182 hours exclusive even while idle.
Hourly jobs last one hour and pay $9 per delivered GPU-hour at month end.
Use $1 of incremental expense per delivered GPU-hour and pay one shared
$67,000 support budget at month end across both products. Assume that
budget covers the entire workload under each split.

## What the next sale displaces

A commitment contributes $35,040 less 548 × 8 × $1, or **$30,656**
before shared support. An hourly node earns $64 per occupied hour
after usage expense. Keep it hourly if it can sell at least **480 hours**
($30,656 / $64 = 479 hours to tie).

Under the uneven calendar, eight nodes sell 730 hours each. Each
additional hourly node sells only 365. The 24th commitment adds $7,296
but the 25th costs $16,064 in monthly contribution. With steady demand
twenty nodes sell all 730 hours. The best split shifts from 24 monthly
nodes to twelve. The fixed desk affects the level of earnings equally.

| Monthly / hourly nodes, uneven calendar | Billed GPU-hours¹ | Delivered GPU-hours | Hourly GPU-hours turned away | Contribution after support |
|---|---:|---:|---:|---:|
| 0 / 32 | 116,800 | 116,800 | 0 | $867,400 |
| 23 / 9 | 183,960 | 150,472 | 67,160 | $1,035,208 |
| 24 / 8 | 186,880 | 151,936 | 70,080 | $1,042,504 |
| 25 / 7 | 186,880 | 150,480 | 75,920 | $1,026,440 |
| 32 / 0 | 186,880 | 140,288 | 116,800 | $913,992 |

¹ Monthly bills expressed as equivalent contracted GPU-hours plus
actual metered hours. At 24 commitments, $840,960 arrives upfront.
At close collect $420,480 and pay $151,936 plus $67,000, leaving
another $201,544. All capacity is billed while 34,944 GPU-hours sit
idle behind exclusive contracts. Protecting more hourly customers may
be worthwhile if rejection damages retention. No such penalty is assumed.

With the same uneven requests, cutting the hourly price to $6.24 favors
all monthly, while $6.25 favors 24 commitments. Raising it from $11.49
to $11.50 shifts the lead from 24 commitments to all hourly. These
thresholds assume unchanged demand even when price changes.

### How much does one hour of reserved work matter?

Hold the hourly price at $11.50 per GPU-hour and change only the job
hours on **each** monthly node. Its contribution before support is
$35,040 − 8 × $1 × job hours. Under uneven demand, the ninth through
32nd hourly nodes each earn 365 × 8 × ($11.50 − $1) = $30,660.
The two uses tie at ($35,040 − $30,660) / $8 = **547.5 hours**.

| Job hours per monthly node | Best monthly count, uneven | After support, uneven | Best monthly count, steady | After support, steady |
|---:|---:|---:|---:|---:|
| 547 | 24 | $1,159,496 | 12 | $1,527,368 |
| 547.5 | 0 through 24 | $1,159,400 | 12 | $1,527,320 |
| 548 | 0 | $1,159,400 | 12 | $1,527,272 |

At the tie, each additional reservation up to 24 brings $35,040
forward to the start of the month and displaces 365 hourly node-hours.
The endpoints collect $0 or $840,960 upfront and reject 0 or 8,760
node-hours respectively. The first eight hourly nodes each earn $61,320
over 730 hours, so a 25th reservation loses money relative to keeping
that node hourly. With steady demand twenty nodes earn that full amount
and the remaining twelve have no hourly orders.

The half-hour is an analytical boundary. The calculator accepts whole
hours. The extra idle hour at 547 remains exclusive. The operator saves
$8 in job costs per reservation and gains no resale capacity. This
comparison holds demand fixed and says nothing about renewal behavior.

## A four-hour failure

Fail the first node just before hourly dispatch at hour zero or 365.
If a monthly job needs it, move the job immediately to an available
hourly node before taking new orders. No running hourly job is evicted.
Assume compatible replacements, no restart delay and no repair expense.
Hourly billing stops for undelivered work. The monthly fee stays due.
In this invented SLA, missed requested hours above 0.5% of 730 trigger
a 10% credit on that node's rent. Assume a successful claim and full
use on next month's invoice. Deduct it from this month's contribution
while keeping the cash reduction in the following month.

| Commitments | Response | Peak contribution lost | Quiet contribution lost |
|---|---|---:|---:|
| 23 | Replace | $256 | $0 |
| 24 | Replace | $256 | $256 |
| 24 | Cannot replace | $3,472 | $3,472 |

At 23 commitments the ninth hourly node can cover a quiet failure.
At 24 the pool is full even in quiet hours. Displacing four hourly
node-hours loses $288 of sales and saves $32 of expense. Without a
replacement four missed hours trigger $3,504 of future credits and
save $32 today. Three missed hours earn no credit. A single quiet
failure saves only $256 from having that ninth node, far below the
$7,296 sacrificed by declining the 24th contract in this scenario.

## Before using the result

Record hourly requests including denials, actual reserved usage,
replacement times, claim terms and credit redemption. Test customer
eligibility, simultaneous failures, network constraints, restart delays
and staffing limits before promising replacement. No probability of
failure or customer willingness to pay is inferred.

This December 27, 2026 exercise uses synthetic terms throughout.
No vendor relationship or customer data informed these assumptions.
It ranks one month's contribution on an existing fleet. It excludes
common fleet costs, financing, setup, taxes and depreciation. It cannot
establish project profit, NPV or an investment recommendation.

Run `node docs/research/rental-mix.mjs` to reproduce the [comparison](rental-mix.mjs).
The script checks all 33 splits, physical capacity each hour, demand,
price boundaries, outage timing and credits. Time counts in the output
use node-hours except billed and delivered totals, which use GPU-hours.
