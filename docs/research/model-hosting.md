# Can two managed model endpoints share one GPU node?

**Check the busiest interval before quoting a discount.** In this example two
customers each pay $32,000 monthly for shared hosting. With separate busy
windows, the operator can use one node and earn $532,953 more in present
value than wholesale. If even one hour overlaps every month, the same
contracts require a second node and lose $163,618 against wholesale.
Dedicated endpoints at $42,000 each then lead, adding $388,879.

That reversal depends on reserving whole nodes for a month. An operator
with reliable hourly capacity or permission to shift traffic should reprice
that alternative before applying this result. All offers, schedules, labor
and performance figures below are hypothetical. No buyer premium is inferred.

## What the customer gets

Two businesses each bring a model and buy a managed endpoint. The operator
deploys approved versions, monitors latency, handles rollbacks and provides
support. Each customer commits from service launch to month 36. Assume both
accept the indicated start date. The fee is per customer per month, even if
traffic falls. These are mutually exclusive offers. The [single-endpoint
study](managed-inference.md) separately tests token billing.

Each customer can send three requests per second during a scheduled
300-hour window each month, with no demand outside it. At full use that
is 3.24 million requests per customer. Each request has 2,000 input and
500 output tokens. Across both customers that is 12.96 billion input
and 3.24 billion output tokens. No additional token revenue is earned.

Suppose one eight-GPU server sustains four successful requests per second
at the agreed quality, with both models resident. Require a per-tenant
99th percentile time to first token of at most one second and completion
within 30 seconds at the 99th percentile. Assume smooth arrivals, no
deferral and no failover reserve. The rate must include overhead and
retries. A shared contract permits two nodes if needed.

| Monthly timing | Peak requests/s | Nodes reserved | Fleet capacity used by requests within the reserved nodes |
|---|---:|---:|---:|
| Separate windows | 3 | 1 | 61.6% |
| One hour of overlap | 6 | 2 | 30.8% |
| Identical windows | 6 | 2 | 30.8% |

Divide 6,480,000 requests by 730 × 3,600 × 4 × reserved nodes. This is
a share of assumed serving capacity. GPU utilization needs measurement.
Average traffic is only 2.47 requests/s in all three cases. The second
node must be ready for the peak even though it sits idle much of the month.
With two nodes, route one customer to each at peak. If one node passes
the same test at six requests/s including simultaneous traffic, the
one-node economics apply even with complete overlap.

Reject shared hosting if either buyer requires physical isolation or if
access controls, memory residency, model licenses, quality or latency fail
validation. Test simultaneous load, model reloads, upgrades and a noisy
neighbor. Verify dedicated throughput separately. Below three requests/s
per dedicated node this example defers both offers. A requirement for
redundancy, unpredictable bursts or round-the-clock peak access needs a
new capacity plan.

## What it costs to launch

Use the [December 21 snapshot](../../economy/releases/2026-12-21.1.json)
and its 32-node Spectrum-X wholesale fleet. All figures are nominal USD.
At the end of month 3 fund platform work at $120/hour and reliability
work at $160/hour, both fully loaded. Assume existing server hardware.
The operator continues wholesale until each launch.

| Offer | Platform hours | Reliability hours | Setup | Launch month | License minimum/month | Other operations/month |
|---|---:|---:|---:|---:|---:|---:|
| Dedicated per customer | 240 | 120 | $48,000 | 6 | $0 | $10,000 |
| License a shared platform | 300 | 150 | $60,000 | 6 | $6,000 | $8,000 |
| Combine licensed routing with in-house deployment | 500 | 250 | $100,000 | 7 | $2,000 | $8,000 |
| Build shared hosting internally | 900 | 450 | $180,000 | 9 | $0 | $8,000 |

Each row covers **both** endpoints. Platform hours include deployment,
routing and billing integration. Reliability hours include load testing,
monitoring and rollback exercises. The license covers both endpoints on
one or two nodes, with no usage fee. Assume $4,000 monthly for support
and on-call coverage, $2,000 for upgrades and $2,000 for storage and data
movement. Dedicated environments add $2,000 in separate release and
support work. These flat budgets assume the specified workload. Get
actual staffing, transfer and per-replica licensing terms before quoting.

## Where the money goes

Assume the wholesale contract allows releasing individual nodes without
penalties. Never resell idle endpoint hours. Each reserved node displaces
one thirty-second of that month's wholesale sales. At 85% occupancy that
starts at 8 × 730 × 85% × $6.30 = $31,273.20 per month, falling to
$28,145.88 in month 15 and $25,331.292 in month 27. Budget full endpoint
power even outside busy periods. Only the extra 15% of the difference
between full and idle draw is incremental, or $134.39 per node per month.
Leave existing fleet costs in the baseline.

For the combined approach, month 7 adds $64,000 in fees less $10,000
in operations and licensing, $31,273.20 in displaced sales and $134.39
in extra power. The resulting $22,592.41 margin becomes a loss of
$8,815.17 if a second node is reserved. The operator still charges
the agreed shared price when the second node is needed.

### Separate busy windows

| Path | Added launch-month margin | Added NPV | Payback month | Ending cash | Pre-tax profit | Fleet NPV |
|---|---:|---:|---:|---:|---:|---:|
| Wholesale | $0 | $0 | — | $19,572,175 | −$5,427,825 | −$8,072,683 |
| Dedicated | $11,185 | $388,879 | 10 | $20,064,798 | −$4,935,202 | −$7,683,803 |
| License | $18,592 | $491,127 | 9 | $20,185,487 | −$4,814,513 | −$7,581,555 |
| Combine | $22,592 | $532,953 | 11 | $20,246,894 | −$4,753,106 | −$7,539,730 |
| Build | $24,592 | $458,504 | 16 | $20,177,709 | −$4,822,291 | −$7,614,179 |

Discount month-end differences at 12% effective annual through month 36.
Payback is the first service month with nonnegative cumulative incremental
cash. The largest incremental cash shortfall here equals each setup bill.
Fleet minimum cash stays $2,294,099 in every base and overlap case.
Setup is expensed, so incremental cash and profit change equally over
the project. Every whole-fleet NPV remains negative.

### Minimum monthly fee per shared customer

These are the first whole-dollar fees matching or exceeding the indicated
alternative's NPV. Both customers pay the same fee. Dedicated pricing
stays at $42,000 per customer.

| Implementation | One node vs wholesale | One node vs dedicated | Two nodes vs wholesale | Two nodes vs dedicated |
|---|---:|---:|---:|---:|
| License | $22,376 | $29,997 | $36,608 | $44,229 |
| Combine | $21,154 | $29,068 | $35,330 | $43,244 |
| Build | $21,904 | $30,467 | $35,954 | $44,518 |

With overlapping peaks, the combined approach needs **$43,244 each** to
match dedicated. That exceeds the dedicated price. At $32,000 each,
none of the shared paths pays back by month 36. The combined path reaches
a $201,248 incremental cash shortfall before recovering to a $170,561
shortfall at exit.

Change one assumption at a time with separate windows. For the combined
path, $5,000 more monthly operating cost reduces added NPV to $410,107.
A three-month launch delay with unchanged setup reduces it to $470,106.
A fee of $30,000 each reduces it to $434,676. These are requirements to
test with customers and suppliers. The model assigns no probability to
winning, retaining or expanding an account.

## Evidence to collect before committing

Ask for aligned traffic traces with authorized, anonymized timing and
token counts. Verify that scheduled windows are enforceable. Replay the
peak mix on the intended hardware and compare each tenant's latency,
errors, model load time and resource use. Confirm how long an extra node
must be held and which bookings would be displaced.

Technical references checked December 26, 2026 (Pacific time) are AWS
documentation for [multi-model endpoints](https://docs.aws.amazon.com/sagemaker/latest/dg/multi-model-endpoints.html)
and [CloudWatch serving metrics](https://docs.aws.amazon.com/sagemaker/latest/dg/monitoring-cloudwatch.html).
AWS sells managed hosting. Its guidance describes shared resources,
cold starts and observability. It supplies no price, performance result
or isolation guarantee for this example. No vendor relationship or
customer transaction was used.

Run `node docs/research/model-hosting.mjs` from the repository root.
The [calculation](model-hosting.mjs) prints both ledgers, tests boundary
rates and checks each fee against the preceding dollar.
