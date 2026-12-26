# When does faster node replacement pay?

**Check the monthly credit ledger before buying automation.** In this hypothetical
training contract, three incidents every month make licensed integration worth
$57,223 in added net present value (NPV). The same 102 incidents distributed
across alternate months make it lose $18,076 to $20,562. The customer still
gets time back. The difference comes from the monthly credit cap.

## One reliability capability

SemiAnalysis discusses automated replacement with a hot spare in its
[September 23, 2026 ClusterMAX 3.0 report](https://newsletter.semianalysis.com/p/clustermax-30-the-industry-standard)
under reliability. Its [overview](https://clustermax.semianalysis.com/overview)
describes a relative assessment across several dimensions. Neither source
establishes a numeric weight for this action, a change in tier or a buyer premium
for this fleet. The sources motivate the question only. All incident, contract
and automation inputs below are invented examples. No vendor quote, tested
product, sponsorship or relationship enters the calculation.

A training customer needs all 16 rented nodes available together. One failed
node pauses the job. Time runs from loss of service until the replacement
passes acceptance and the full allocation is available. Count one elapsed
contract hour for each hour lost, regardless of GPU count. Job restart,
checkpoint replay and actual useful work are separate measurements.

Assume one compatible, powered spare is already reserved. Each event affects
one node, occurs within one month and ends before the next event. The spare
pool is replenished in time. All paths meet the assumed four-hour maximum per
event and preserve the same tenant boundaries, storage access and performance.
If a buyer requires faster restoration, exclude any failing option before
ranking. Overlapping failures, unavailable spares or a second affected contract
require a different model.

## Common fleet and contract

Use the [2026-12-21.1 inputs](../../economy/releases/2026-12-21.1.json) and
[wholesale engine](../../economy/model.js). The 36-month Spectrum-X project
has 32 eight-GPU servers, $25M equity, no debt or resale and 85% billed
occupancy on 31 rentable nodes. The 16-node allocation fits within these
rentals. Rent starts in month 3 at $6.30 per GPU-hour and falls 10% every
12 operating months. All values are nominal pre-tax USD.

Keep all capital, idle draw and shared costs. From month 3 remove one node's
4,964 monthly billed GPU-hours and save only its above-idle electricity
(15 kW × 65% × 85% × 1.25 PUE × 730 hours × $0.1007/kWh).
That costs $30,512 of contribution in the first operating month and $940,450
over 34 months ($791,534 present value). Every path bears this once. This
comparison cannot justify acquiring a spare from scratch.

Rent continues during outages. Assume unchanged power budgets and repair costs.
Settle service credits in the same month. The sole cash benefit is avoided
credits on this contract. No labor reduction, resale of recovered hours,
retention, price uplift or rating effect is credited.

## Three delivery options

| Assumption | Manual | Integrate licensed tooling | Build internally |
|---|---:|---:|---:|
| Platform + reliability engineering hours at $100/hour | 0 extra | 80 + 40 | 350 + 150 |
| Setup expensed in month 3 | $0 | $12,000 | $50,000 |
| First month using this path | 3 | 6 | 10 |
| Flat monthly license minimum | $0 | $1,200 | $0 |
| Incremental upkeep and support at $100/hour | 0 hours/month | 6 hours/month | 9 hours/month |
| Outage hours per eligible event | 4 | 1 | 0.5 |

Assume existing detection, staffed response and spare provisioning. Integration
connects the licensed tool to scheduling and acceptance. Building also owns
the replacement workflow. Use manual response until launch. Monthly costs
start at launch even in incident-free months. No variable license charge.

For each month, credits equal the smaller of $6,000 and $500 times total
contract outage hours. Apply the cap **separately to each path before
subtracting**. At three events, integration cuts credits from $6,000 to
$1,500. Subtract $1,800 of recurring cost for $2,700 monthly contribution.
Across 31 live months that adds $71,700 after setup. Discount each month m
by dividing by 1.12^(m/12), including setup in month 3.

## Three incidents every operating month

| Measure | Manual | Integrate | Build |
|---|---:|---:|---:|
| Monthly credits after launch | $6,000 | $1,500 | $750 |
| Added monthly contribution after launch | $0 | $2,700 | $4,350 |
| Customer outage hours avoided over project | 0 | 279 | 283.5 |
| Peak incremental cash needed | $0 | $12,000 | $50,000 |
| Undiscounted payback, project month | — | 10 | 21 |
| Added ending cash and profit | $0 | $71,700 | $67,450 |
| Added NPV | $0 | $57,223 | $46,172 |
| Ending project cash | $18,427,725 | $18,499,425 | $18,495,175 |
| Project profit | −$6,572,275 | −$6,500,575 | −$6,504,825 |
| Project NPV | −$9,034,634 | −$8,977,411 | −$8,988,463 |

Minimum cash is $2,294,099 in month 2 throughout. Building restores slightly
more customer time but starts later and costs more upfront. Even the leading
option leaves project NPV negative.

## What changes the choice?

Highest NPV among eligible options for a constant whole incident count per
month, limited here to 0–16 for sensitivity testing.

| Credit terms | Manual | Integrate | Build |
|---|---|---|---|
| $500/hour capped at $6,000/month | 0–1 and 12–16 | 2–4 | 5–11 |
| $500/hour without a cap | 0–1 | 2–16 | — |
| No credits | 0–16 | — | — |

At 12 incidents the manual and integrated bills both hit the cap. Building
still saves $3,000 monthly before upkeep, but misses break-even by $2,850
in present value. High failure rates warrant root-cause work regardless
of the payout. With no credits, integration and building cost $57,590 and
$68,212 in present value. Those are the additional benefits required from
other sources to break even.

For the alternating case, six events generate only $3,000 in avoided credits
for integration and zero events save nothing. Average savings of $1,500
per month fall below $1,800 in recurring costs. Both starting orders favor
manual response. Run `node docs/research/node-recovery.mjs` to reproduce
the ledgers, both orders and all three credit schedules.

## What would change the evidence?

Request authorized, anonymized monthly counts, event timestamps, time to full
allocation, spare stockouts, false replacements, staffing costs and actual
invoice credits. Match coverage, exclusions, concurrency and cap resets.
Confirm support and integration scope with comparable offers. If records
are unavailable, retain scenarios and leave realized savings unknown.

To isolate the **rating itself**, compare otherwise identical offers with
and without visible recognition in a permitted buyer study. Hold measured
recovery, price, terms and provider identity fixed. Track shortlist and
contract decisions separately. A tier change alongside better service cannot
identify the visibility effect. Leave it unknown without matched evidence
and never count the same retained rental twice.
