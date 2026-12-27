# How much customer portal should a GPU operator build?

**Count the requests that actually cost you money.** In this hypothetical
fleet, eight requests per team per month favor keeping the support desk.
At nine, infrastructure self-service leads by $9,401 in present value.
At twelve, it beats the desk by $40,971. If payroll cannot change,
the same automation releases staff time but saves no cash.

The integrated developer portal handles requests fastest. At eight requests
it would need renewal to rise from 75% to **86.67%** to cover its cost
against the best alternative. That is a hurdle for evidence. The default
comparison gives every option exactly the same demand and renewal rate.

## What changes for a customer?

A training team rents two dedicated eight-GPU nodes. It periodically requests
an approved environment rebuild, a project access change or a usage report.
One request means one completed task, including retries and escalations.
Keep the mix and final deliverable identical across options.

| Path | Customer experience | Operator work |
|---|---|---|
| Assisted | Open a ticket and receive confirmation | Staff validate, execute and reconcile every request |
| Basic provisioning | Choose a standard image and follow request status | License a front end, connect the inventory and ticket queue, retain manual approvals |
| Infrastructure self-service | Make permitted changes, view usage and see quota errors in one portal | Combine the license with policy checks, orchestration, meter reconciliation and a support handoff |
| Integrated developer workflow | Launch the same actions from a versioned template or API and follow results in the portal | Build the interface, integrations and workflow runner, maintain templates and API compatibility |

Assume the operator already has identity, tenant isolation, a provisioning
backend, a scheduler, metering and invoicing. All four paths must enforce
the same permissions and quotas, preserve billing records and restore failed
changes within the same one-business-day commitment. Exclude a path if it
fails a rehearsal. If an API is mandatory, price that contract separately.
This comparison assumes the buyer accepts assisted delivery.

Public examples checked December 26, 2026 include the
[OpenStack Horizon instance dashboard](https://docs.openstack.org/horizon/latest/user/launch-instances.html)
for launch and status, and [Backstage software templates](https://backstage.io/docs/features/software-templates/)
for repeatable developer workflows. These projects document their own tools.
The examples illustrate interface scope only. Neither supplies the GPU
integration, labor estimates, license terms or buyer outcomes used here.
No commercial relationship is assumed. All portal inputs below are synthetic.

## Price each alternative once

Use the [36-month fleet](../../economy/releases/2026-12-21.1.json) with
32 Spectrum-X nodes, 85% wholesale utilization, no debt or resale and a
12% effective annual hurdle. In months 7–18, twelve teams rent 24 of the
nodes. In month 19 each independently renews with 75% probability for
another 18 months. Returned nodes revert to the wholesale baseline.
No new teams enter. Each active team contributes $4,000 per month above
displaced wholesale margin after other delivery costs and before request
handling and portal costs. The rental clock runs during changes.

| Path | Platform / integration / QA hours | Month 3 expense | Launch month | Fixed per month | License | Staff hours per request |
|---|---:|---:|---:|---:|---|---:|
| Assisted | 0 / 0 / 0 | $0 | 7 | $0 | None | 0.75 |
| Basic | 40 / 60 / 20 | $12,000 | 7 | $700 | Yes | 0.50 |
| Self-service | 140 / 180 / 80 | $40,000 | 9 | $1,500 | Yes | 0.18 |
| Developer | 400 / 300 / 200 | $90,000 | 11 | $3,500 | None | 0.12 |

Each row is a complete alternative. Charge $100 per engineering hour once,
including integration tests and rollout. Continue assisted service until
launch. From launch through month 36, fixed costs cover 5, 12 or 30 hours
of maintenance, upgrades and on-call work at $100, plus $200, $300 or
$500 of hosting respectively. Assume no extra hardware. A license costs
the greater of $500 per month or $50 per active team. Fixed costs and
minimums persist even with no renewals. Handle requests at $80 per
avoidable contractor hour, separate from maintenance.

At twelve teams the license costs $600. After renewal the average team
count is nine, but the expected bill is **$509.50**. Start with $500 and
add $50 times the probability of exactly eleven renewals and $100 times
the probability of twelve. Applying the minimum to average demand would
miss both surcharges.

## What the operator earns

For self-service in months 9–18, twelve teams × eight requests ×
(0.75 − 0.18) hours × $80 saves $4,377.60 monthly. Subtract $1,500 and
$600 to keep **$2,277.60**. In months 19–36 the expected monthly gain
falls to **$1,273.70**. Discount each month-end flow by 1.12 raised to
the power of −month/12, including the month 3 expense.

| Path | Monthly gain after launch through month 18 | Monthly gain after renewal | Added cash and profit | Added NPV | Simple payback |
|---|---:|---:|---:|---:|---|
| Assisted | $0 | $0 | $0 | $0 | Baseline |
| Basic | $620 | $230 | −$411 | −$1,846 | None by month 36 |
| Self-service | $2,278 | $1,274 | +$5,703 | −$1,122 | Month 32 |
| Developer | $1,338 | $129 | −$76,974 | −$76,357 | None by month 36 |

Simple payback uses cumulative undiscounted expected cash. Self-service
recovers its expense late enough that it still misses the hurdle. Self-service beats assisted on NPV when at least ten teams
renew, a 39.1% chance under the assumed independent renewals. Holding
the other inputs fixed, a month 3 budget of **$38,846** would clear it.

| Whole project | Ending cash | Pre-tax profit | Project NPV |
|---|---:|---:|---:|
| Wholesale alone | $19,572,175 | −$5,427,825 | −$8,072,683 |
| Assisted | $20,649,295 | −$4,350,705 | −$7,181,664 |
| Basic | $20,648,884 | −$4,351,116 | −$7,183,510 |
| Self-service | $20,654,997 | −$4,345,003 | −$7,182,786 |
| Developer | $20,572,320 | −$4,427,680 | −$7,258,021 |

Minimum cash remains $2,294,099 in month 2. Every project NPV remains
negative. Compare the portal paths against assisted sales so that the
rental contribution enters the project once. Avoid adding savings from
the [setup](server-setup.md), networking or recognition studies.

## What reverses the decision?

- **Workload.** Basic and self-service first cover their costs at nine
  whole requests per team per month. Basic adds $3,217 there. Developer
  first covers its cost at sixteen. Even at twenty it adds $49,944 against
  assisted while self-service adds $125,156. More activity can justify
  automation without justifying every feature.
- **Committed staff.** Keep all 72 hours per month on payroll from month 7
  regardless of renewals or tooling. At eight requests the NPV changes
  fall to −$42,347, −$85,307 and −$160,557 respectively. Require an avoided
  invoice, shift or hire before booking savings.
- **Delay.** Moving self-service launch three months later with the same
  setup expense and no operating costs until launch cuts added NPV to
  −$7,339. A contractor overrun would deepen that loss.
- **Optional buyer response.** Change developer renewal alone. Each extra
  renewed team contributes $4,000 less eight × 0.12 × $80 per month.
  The alternative loses that team, so there is no assisted labor cost to
  avoid on an extra renewal. At 85% renewal the developer path still trails self-service by $9,798.
  At 86.50% it catches self-service, yet assisted remains ahead until
  86.67%. Alternatively, keep renewal at 75% and charge a net fee from
  launch per active team-month. It takes $360.27 to catch self-service
  and $365.64 to catch assisted. These are independent tests in steps of
  0.01 percentage points or one cent. Neither assumes a measured premium.

Before committing, sample completed tasks by type, recording paid handling
minutes, retries, escalations and concurrent demand. Reprice the actual
license scope and separate reusable integration from new work. To investigate
renewal, predefine eligible accounts and compare randomized rollout groups
where contracts allow. Track renewal by assigned team, including nonusers,
and hold price, capacity and support commitments fixed. Twelve teams are
too few to treat this scenario as evidence of a causal lift. Eligibility,
time saved by customers, higher utilization and new sales receive no credit.

Run `node docs/research/customer-portal.mjs` from the repository root to
reproduce the monthly ledger totals, stress cases and threshold checks.
