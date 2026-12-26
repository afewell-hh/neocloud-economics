# Should an operator manage Kubernetes for existing GPU renters?

**Ask which GPUs count toward the license before comparing engineering budgets.**
At eight paying workspaces in this hypothetical example, integrating a licensed
platform adds $319,334 in net present value (NPV) when the license covers 64 GPUs.
Covering all 256 at the same unit rate loses $366,482 versus leaving tenants in
charge. Building adds $258,428 in either case. Even the best of these options
leaves the whole project with negative NPV.

## What the tenant buys

An existing renter running batch training keeps a dedicated eight-GPU node.
The operator manages a Kubernetes workspace, upgrades, quotas, scheduling
and incident response. Tenants share management infrastructure and retain
responsibility for applications and data. No GPU is shared between tenants.
Deferral means tenants keep managing their own clusters.

Require a tenant-approved isolation boundary, identity and network separation,
auditable usage, tested recovery and an agreed upgrade window and support
response time. Reject any option that cannot meet those commitments. This
exercise assumes the [network prerequisites](tenant-segmentation.md) and
[node setup](server-setup.md) are already covered. Price any gaps once before
using these results. If managed service is mandatory to keep the rental, model
the lost contract separately.

## Hypothetical contract and costs

All amounts are nominal pre-tax USD. No observed fees, supplier quotes or
vendor endorsements enter this exercise. No vendor relationship is assumed.
Start with the [2026-12-21.1 snapshot](../../economy/releases/2026-12-21.1.json)
and [model](../../economy/model.js), Spectrum-X wholesale, 32 nodes, 85% sold
hours, 730 hours/month, first rent month 3, $25 million equity, no debt or
resale. Existing customers pay a separate flat $4,000 per workspace-month
from launch through month 36, regardless of hours used. Assume a constant
0–16 subscriptions at launch, capped by the hypothetical support team.
Confirm simultaneous node availability from bookings before selling.
Average utilization alone cannot establish it.

This is an optional management fee on unchanged rentals. There is no second
GPU sale, displacement, higher fill, renewal credit or fleet-wide managed
conversion. No additional GPU hardware is required. Use a different comparison
if the operator [repurposes a rental node](managed-inference.md).

| Incremental cost or milestone | Integrate licensed components | Build the operator platform |
|---|---:|---:|
| Platform engineering at $100/hour | 240 hours | 1,200 hours |
| Reliability engineering and acceptance at $100/hour | 160 hours | 400 hours |
| Total setup expensed in month 3 | $40,000 | $160,000 |
| First full billing month | 6 | 10 |
| Monthly upgrades and on-call allocation at $100/hour | 50 hours | 90 hours |
| Monthly tenant support at $100/hour | 30 hours | 30 hours |
| Monthly external control-plane compute and storage | $1,000 | $1,000 |
| Monthly software license | Greater of $8,000 or $140 per covered GPU | No separate fee assumed |

Both require operator work on identity, customer access, metering, billing
and support. Building adds lifecycle and tenancy engineering. Hours represent
loaded incremental effort with an existing support rotation. All recurring
costs start at launch even at zero sales. Assume flat prices, no ramp,
cancellations, migration costs or terminal value.

## How many commitments justify starting?

Choose the highest incremental NPV including zero for deferral. With eight
GPUs per workspace the license minimum binds through seven workspaces.

| GPUs covered | Defer | Integrate | Build |
|---|---:|---:|---:|
| Managed nodes only | 0–4 | 5–12 | 13–16 |
| Entire installed fleet | 0–5 | Never in range | 6–16 |

With managed-node licensing, integration first clears zero at five subscriptions
and building at six. Fleet licensing pushes integration's own threshold to
twelve, where building already earns more. At thirteen, building leads
$694,174 to $686,735. A slip from month 10 to 11 reduces build NPV to
$658,689 even with no extra engineering expense. That reverses the choice.

## Eight subscriptions in detail

| USD rounded to whole dollars except fee | Defer | Integrate 64 GPUs | Integrate 256 GPUs | Build |
|---|---:|---:|---:|---:|
| Monthly license | 0 | 8,960 | 35,840 | 0 |
| Monthly contribution after recurring costs | 0 | 14,040 | −12,840 | 19,000 |
| Break-even fee per workspace-month, rounded up | — | 2,435.50 | 5,795.50 | 2,517.33 |
| First undiscounted payback month from project start | — | 8 | None | 18 |
| Peak incremental cash required | 0 | 40,000 | 438,040 | 160,000 |
| Incremental ending cash and profit change | 0 | 395,240 | −438,040 | 353,000 |
| Incremental NPV | 0 | 319,334 | −366,482 | 258,428 |
| Incremental NPV if provided free | 0 | −497,114 | −1,182,930 | −438,765 |
| Project ending cash at $4,000 fee | 19,572,175 | 19,967,415 | 19,134,135 | 19,925,175 |
| Project profit | −5,427,825 | −5,032,585 | −5,865,865 | −5,074,825 |
| Project NPV | −8,072,683 | −7,753,349 | −8,439,165 | −7,814,254 |

Minimum project cash stays $2,294,099 in month 2, before setup.
At eight subscriptions integration on managed GPUs collects $32,000 less
$9,000 operations and $8,960 licensing each month. Its 31 payments yield
31 × $14,040 less $40,000 setup. Building has only 27 payments.

For each month m use discount factor 1.12^(-m/12). Sum factors from launch
through month 36 to get W. Incremental NPV equals monthly contribution times
W less the discounted month 3 setup. Divide discounted setup by W, add
monthly costs and divide by paying workspaces for the fee floor. There is
no finite fee floor at zero subscriptions.

Run `node docs/research/managed-orchestration.mjs` for every integer count,
the eight-workspace ledgers and the delay check. Before committing, obtain
authorized evidence for paid take-up, minimum term, license coverage during
rollout, staffing and launch readiness. Without it these thresholds cannot
establish buyer demand or rank vendors.
