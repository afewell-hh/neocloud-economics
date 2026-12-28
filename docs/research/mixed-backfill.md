# Which jobs should share a released GPU reservation?

**Try one hourly node and three licensed scheduling nodes** in the example below.
Three nodes can finish all 1,400 jobs. The fourth can sell time without
displacing any of them. That adds **$77,282 in 36-month NPV** over the best
single-use assignment. Giving hourly customers first pick of three nodes
instead cuts job completions to 480 and earns less than scheduling alone.

This is a synthetic test of [the scheduling study](scheduling.md) and
[the Explorer’s separate hourly comparison](../../web/strategy.js).
There are no observed customer permissions, job times, prices or demand here.
The figures are changes from leaving the reservation idle between uses.
They do not establish a positive project return.

## Check the release first

A primary buyer pays $120,000 per month for four eight-GPU nodes. Its jobs
use 570 of 730 hours. For the other 160 hours, check two permissions
separately. Can the operator rent whole nodes to another tenant? Can it
schedule independent jobs? Even with both permissions, require simultaneous
use on separate nodes, no early recall and independent isolation and return.
If either use is prohibited, drop that use. If simultaneous use is prohibited,
compare the single-use rows only. With neither permission the added value is zero.

Assume ten 16-hour windows per month. Keep the final hour of each used
window for draining, clearing state, restoring and verifying readiness.
Choose a fixed count for hourly work, scheduled work and idle capacity
across all windows. Do not move a node between pools or sell gaps inside a
pool. A different split for every window could change the result.

- **Hourly.** Of 31 simultaneous requests, 28 other nodes can serve 28.
  At most three additional nodes earn $3 per GPU-hour for each whole hour
  before return. Turned-away requests expire. No existing sale is counted.
- **Scheduled.** Start each month with 1,400 ready jobs paying $12 per
  completion after job-specific costs. Pack the earliest windows first.
  A whole GPU finishes one job in four hours. With validated sharing, a GPU
  finishes two in five hours. A partial batch takes the full time. No
  carryover, partial credit or work across windows.
- **Costs.** Whole-GPU scheduling costs $12,000 upfront and $1,500 monthly.
  Licensing costs $36,000 and $3,000. Building costs $100,000 and $1,200.
  Both shared options use the same runtime. Each scheduler has one fixed
  price for any pool size. No scheduler purchase is needed for hourly work.

## Compare the same four nodes

All figures are incremental USD, rounded independently. Cash and pre-tax
profit change by the same amount because setup is expensed immediately,
payments settle at month close and there is no additional financing or
depreciation. The first four rows reproduce the published alternatives.
The other rows allow smaller job pools.

| Hourly / jobs / idle nodes | Plan | Hourly GPU-hours per month | Jobs per month | 36-month cash and profit change | Added NPV |
|---|---|---:|---:|---:|---:|
| 0 / 0 / 4 | Idle | 0 | 0 | $0 | $0 |
| 3 / 0 / 1 | Hourly | 3,600 | 0 | $285,905 | $231,847 |
| 0 / 4 / 0 | Whole GPU | 0 | 960 | $250,691 | $201,357 |
| 0 / 4 / 0 | License | 0 | 1,400 | $334,266 | $265,263 |
| 0 / 3 / 1 | License | 0 | 1,400 | $334,335 | $265,318 |
| 3 / 1 / 0 | License | 3,600 | 480 | $321,687 | $255,062 |
| 2 / 2 / 0 | License | 2,400 | 960 | $382,167 | $304,107 |
| **1 / 3 / 0** | **License** | **1,200** | **1,400** | **$429,637** | **$342,601** |
| 1 / 3 / 0 | Build | 1,200 | 1,400 | $416,037 | $321,259 |

Three licensed nodes can handle 24 GPUs × 3 batches × 2 jobs × 10 windows
= 1,440 jobs. Four nodes finish the same 1,400 orders in eight windows.
Returning 24 GPUs ten times takes 240 GPU-hours versus 32 GPUs eight times
for 256. That small difference explains why leaving one node idle slightly
improves the jobs-only result. The saving requires independent returns.

The winning split uses 700 five-hour GPU batches, 240 GPU-hours of job-pool
return, 1,200 metered GPU-hours and 80 GPU-hours of hourly return. That is
5,020 of 5,120 available GPU-hours. Charge power once per physical GPU,
including return. The [reference assumptions](../../economy/releases/2026-12-21.1.json)
give 15 kW × 65% above idle × 1.25 PUE × $0.1007/kWh ÷ 8 GPUs.
At $0.15341015625 per GPU-hour, incremental power costs about $770.
Monthly contribution is $16,800 from jobs plus $3,600 hourly less $3,000
for licensing and operations and that power bill.

This calculation follows the original study and charges the final
partially occupied node for the physical GPUs running batches. If the
last four busy GPUs instead draw the power of eight for all five hours,
add 20 GPU-hours. The winning split stays the same and loses about $70
of NPV. Validate both power and runtime with representative workloads.

Pay setup at the end of month 3. Repeat operating flows at the end of months
9–36. Discount each month m by dividing by 1.12 raised to m/12. The primary
rent, shared support desk and idle power stay in the baseline. The example
assumes no concession. If required, subtract one total monthly concession
from each reuse alternative, including mixed use. Add only genuinely new
support costs. If running both products costs an extra **$3,403.64 a month**,
jobs alone win. At $3,403.63, mixed use still leads.

## What could reverse the decision?

| Change one assumption | Best hourly / jobs / idle | Added NPV vs idle | Why |
|---|---|---:|---|
| Return takes 61 minutes | 0 / 4 / 0 licensed | $233,370 | Only two five-hour batches and 14 whole rental hours fit per window. Four job nodes deliver 1,280 jobs. |
| Forty four-hour windows | 3 / 0 / 1 | $182,802 | Three hours remain each time. No complete scheduled job fits. Defer setup. |
| Shared execution fails qualification | 3 / 1 / 0 whole GPU | $247,894 | One node can still finish 240 whole-GPU jobs. |
| One of the other 28 nodes held as a spare | 1 / 3 / 0 licensed | $342,601 | Hourly alone now earns $309,129 NPV, narrowing the mixed advantage to $33,471. |

The spare comparison holds the spare policy fixed within each ranking.
It assigns no value to avoiding downtime and makes no recommendation to
hold a spare. Verify demand at the actual window times, net fees, batch
performance under concurrent tenants, return deadlines and any extra
support or concession before relying on the ranking. The 61-minute result
comes from discrete admission rules. It is not a general estimate of the
cost of a minute of downtime.

## Reproduce the comparison

Run `node docs/research/mixed-backfill.mjs` from the repository root.
The [calculation](mixed-backfill.mjs) lists 34 base alternatives including
idle, three hourly-only counts and ten job-pool splits for each of three
schedulers. It checks the released endpoints, separate permissions, support,
concession, partial batches, spares and deadlines. [Review #181](https://github.com/afewell-hh/neocloud-economics/issues/181)
tracks where the narrower published choices need explanation.
