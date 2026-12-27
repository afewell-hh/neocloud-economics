# How many hot spares should a GPU operator reserve?

**Ask how many compatible replacements can arrive together within the
contract deadline.** At the same four failures per month, a shared spare
saves $571,803 in present value versus buying every replacement externally
when two failures coincide once a month. When they coincide twice, dedicating
a spare to each tenant beats sharing by $117,357.

These results assume $16,000 per external dispatch and guaranteed service
for two simultaneous requests. All service terms and incident patterns are
hypothetical. No supplier offer, measured failure rate, vendor relationship,
rating benefit or buyer premium enters the calculation.

## Make the service promise explicit

The [node recovery study](node-recovery.md) fixed one spare and varied
automation for one tenant. Here we hold manual restoration at four hours
and vary the reserves for **two eight-node training contracts**. Both need
their full allocation restored within four hours of each failure. Confirm
that replacements preserve tenant isolation, storage access, fabric
connectivity and performance. A provider that cannot guarantee that outcome
is ineligible, even if paying credits looks cheaper.

Each tenant loses a single node twice per operating month. A pair is one
simultaneous failure on each contract. All other failures are isolated.
Repairs take 24 hours. Stock and partner capacity fully recover between
groups, within the same month. Exclude simultaneous failures within a
tenant, common fabric outages and any outage of a spare itself.

| Plan | Installed nodes held back | External dispatches with 0 / 1 / 2 pairs per month |
|---|---:|---:|
| On demand | 0 | 4 / 4 / 4 |
| Shared pool with overflow | 1 | 0 / 1 / 2 |
| Dedicated, one per tenant | 2 | 0 / 0 / 0 |

Assume a partner can supply a compatible node on site through repair and
return, with a flat fee per successful dispatch, no minimum or retainer.
The same four hours include placement and acceptance for either source.
A spare temporarily takes the failed node's place. Budget the same active
draw and repair costs across plans. Assume existing integration and staffing,
no new setup expense and no second rental sale. A standby fee, additional
power or integration expense would need a separate deduction.

## When does the second spare earn its keep?

Under the [published wholesale assumptions](../../economy/releases/2026-12-21.1.json),
all 32 Spectrum-X nodes stay on the books. Each reserve removes one node's
expected rental contribution from months 3–36. The remaining rentable nodes
keep 85% occupancy. Month 3 illustrates the calculation.

- Forgone rent is 8 GPUs × 730 hours × 85% × $6.30 = $31,273.20.
- Above-idle power saved is 15 kW × 65% × 85% × 730 hours × 1.25 PUE ×
  $0.1007/kWh = $761.53. Keep idle power, capital and shared overhead.
- Net opportunity cost is $30,511.67. Rent falls 10% after each 12 operating
  months. Holding one spare costs $940,450 nominally or $791,534 in present
  value over 34 rental months.

Divide that present cost by the sum of the month-end discount factors
1.12^(-m/12) for months 3–36 (28.402865). A steady **$27,868.12 per month**
has the same present cost. With k pairs each month, the first spare avoids
4 − k dispatches and the second avoids k. Divide the monthly equivalent
by each count for the two break-even fees. No avoided call means no saving.

| Pairs per month | Fee where the first spare pays | Fee where the second pays | Best at $8,000 | Best at $16,000 |
|---:|---:|---:|---|---|
| 0 | $6,967.03 | Never | Shared | Shared |
| 1 | $9,289.37 | $27,868.12 | On demand | Shared |
| 2 | $13,934.06 | $13,934.06 | On demand | Dedicated |

Fees are rounded to the nearest cent. At the exact threshold adjacent
plans tie. With two pairs all three tie at the same fee. These comparisons
require two guaranteed external slots. Choose a fixed reserve policy for
the full term. Year-by-year switching and uncertain replenishment are outside
this calculation.

## Where a cheap plan fails

Rent continues during interruptions. Each tenant receives $500 per outage
hour up to $6,000 per month. Two four-hour outages per tenant cost $8,000
in total credits per month across all eligible plans. Credits cancel in
the comparison but reduce every project's cash and profit.

Without a local or external replacement, repair alone takes 24 hours.
Both tenants lose 48 hours each per month and credits total just $12,000.
The extra $4,000 in credits understates the **80 extra tenant-hours** of
downtime. Repair alone breaks the promise and cannot win.

| Guaranteed simultaneous external slots | No overlap | At least one overlapping pair |
|---:|---|---|
| 2 | All three eligible | All three eligible |
| 1 | All three eligible | Shared or dedicated |
| 0 | Shared or dedicated | Dedicated only |

For example, with one shared spare, one pair and no external coverage, one
tenant loses 8 hours and the other 28. Credits reach $10,000. For two pairs
the script alternates first access so each tenant loses 28 hours. Apply the
credit cap to each contract separately. Use the largest overlap the service
must cover for eligibility, even if it has yet to appear in a monthly log.

## Project ledger with one pair per month

Two external slots guaranteed at $16,000 per dispatch. Nominal pre-tax USD,
$25M equity, no debt or resale, 12% effective annual hurdle. Deltas use
on-demand replacement as the baseline.

| Measure | On demand | Shared | Dedicated |
|---|---:|---:|---:|
| Monthly external spend | $64,000 | $16,000 | $0 |
| Monthly credits | $8,000 | $8,000 | $8,000 |
| Added ending cash and profit | $0 | $691,550 | $295,100 |
| Added NPV | $0 | $571,803 | $234,715 |
| Ending cash | $17,124,175 | $17,815,725 | $17,419,275 |
| Project profit | −$7,875,825 | −$7,184,275 | −$7,580,725 |
| Project NPV | −$10,117,689 | −$9,545,886 | −$9,882,974 |

Minimum cash stays $2,294,099 in month 2. Both reserve plans improve cash
from month 3 in this example. There is no added upfront outlay to repay.
Even the best eligible plan leaves the project below the hurdle. Do not
stack these totals with the recovery study, which already charges for a spare.

Run `node docs/research/spare-capacity.mjs` to reproduce all nine combinations
of overlap and external capacity, including missed deadlines, and test both
sides of each fee threshold. Before using this framework, obtain authorized
event and replenishment timestamps, matched rental margins, contract credit
terms and written concurrent-delivery guarantees. Treat unverified partner
capacity as unavailable for a hard commitment and test it separately as a
scenario. Rebuild the event groups if a node remains busy into the next
failure or the two customers require incompatible hardware.
