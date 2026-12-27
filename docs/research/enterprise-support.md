# What does 24/7 GPU support cost to include or sell?

**Count simultaneous incidents before choosing a support partner.**
At an illustrative $6,000 per account per month, outsourcing breaks
even at six subscribers, a hybrid desk at twelve and an internal desk
at twenty. Those thresholds assume one incident per subscriber per
month, with incidents arriving separately.

At twenty subscribers, outsourcing leads the hybrid desk by $38,883
in present value when all incidents arrive separately. Group just six
of those same twenty incidents into three simultaneous pairs each month
and the hybrid desk leads by **$1,988**. That small difference is a
reason to measure arrival patterns before signing a minimum commitment.

## What the customer buys

Keep any existing 24/7 infrastructure monitoring, fault escalation and
repair obligations in the rental baseline. Include their payroll and
supplier costs once when pricing the whole rental. This incremental
study does not estimate those costs. If the team already delivers the
promised response and resolution, price only uncovered work or added
capacity. A second full desk would overstate the cost.

Assume routine platform support is included in GPU rent.
The existing team handles routine work from 09:00 to 17:00 on weekdays
in one agreed time zone. Keep that service and its payroll in every
case. The operator can defer the upgrade or sell continuous human
coverage for critical, remotely resolvable platform incidents.

Use up to 24 existing rental accounts. Each subscriber pays the same
monthly add-on fee in months 9–36. No accounts churn or renew during
the term. The customer supplies a reachable contact and timely access.
The example keeps rentals, occupancy, power and hardware unchanged.
Do not count the rental a second time. Do not stack savings from
[node recovery](node-recovery.md) or [spare capacity](spare-capacity.md)
onto this decision.

The following are **hypothetical contract terms** for all premium paths.

- **Response within 30 elapsed minutes.** A qualified human contacts the
  customer and starts work. An automatic receipt does not count.
- **Resolution within 240 elapsed minutes.** Restore the affected service
  and confirm the agreed acceptance check. Both clocks start at the
  original report. Handoffs never restart them. Permanent engineering
  changes, hardware replacement and general uptime guarantees are separate.
- **Coverage requirement.** Demonstrate both deadlines for one incident
  at a time in the base case. If a buyer requires two or three simultaneous
  incidents, qualify against that load before comparing prices. Require
  buyer permission for third-party support and verify partner escalation,
  language coverage and access restrictions.
- **Remedy for misses.** Automatically credit 10% of that customer's
  monthly support fee for a late response and 20% for late resolution.
  Cap the sum at 25% per account per month. Apply the same remedies to
  incidents above the tested concurrency requirement. No rental credits
  or reimbursement from the support partner are assumed.

A credit compensates for a miss. It cannot make an unqualified offer
eligible. If none qualifies, retain business hours and decline the
premium commitment. Keep supporting existing customers under their
original terms.

## Put twenty incidents on a clock

Each subscribing account reports one critical incident in each service
month. Each group arrives together after hours. Separate groups by 24
hours so no unfinished work carries into the next group. Use a final
smaller group if needed. This is a repeated stress case with distinct
customers, not a measured arrival distribution.

A staffed seat handles one case continuously for 120 minutes, including
the first ten minutes to make contact. Work in arrival order, assigning
local staff first when both seats are free. The partner can resolve the
same class of case without consuming a second internal seat. For a pair
arriving at midnight, the customer clocks are:

| Seats available | Customer | First contact | Resolved | Credit at $6,000 |
|---|---|---|---|---:|
| One | First | 00:10 | 02:00 | $0 |
| One | Second | 02:10 | 04:00 | $600 |
| Two | Both, each | 00:10 | 02:00 | $0 |

With one seat, the second resolution meets the deadline exactly. Shorten
the resolution commitment to three hours and the second customer misses
both deadlines. The cap reduces the credit from $1,800 to $1,500.
Across ten pairs, credits rise from $6,000 to $15,000 per month.
The internal and hybrid desks still meet both clocks for pairs.

## Price coverage, including quiet hours

One continuous seat needs 730 hours of coverage per modeled month.
Budget 128 usable coverage hours per employee after leave, handoffs,
training and other work. Round 730 / 128 up to six employees per seat.
At $8,500 fully loaded per employee per month, one internal seat costs
$51,000. Two dedicated rotations cost $102,000. Twenty incidents consume
only 40 hours of direct work. Pricing payroll by those 40 hours would
omit the cost of being available.

The staffing calculation is a budget floor. Verify the actual roster,
absence cover, shift handoffs, peak arrivals and escalation capacity.
The synthetic exercise assumes qualified people are continuously
available at launch. No firm should promise these times from monthly
staff hours alone.

| Path | Continuously staffed seats | Internal employees | Operations/month | Monthly partner charge |
|---|---|---:|---:|---|
| Business hours | No premium seats | 0 added | $0 added | $0 |
| Outsource | One partner | 0 | $4,000 | Greater of $24,000 or $3,000 per case |
| Hybrid | One internal plus one partner | 6 | $5,000 | Greater of $8,000 or $1,200 per overflow case |
| Internal | Two internal | 12 | $7,000 | $0 |

The outsourced service owns intake and case handling. The overflow
provider works inside the operator's existing intake process. These
are different assumed quotes. Confirm reserved concurrency, handoff
time and pricing for each. The hybrid minimum applies even with zero
overflow. Every path adds $150 per premium incident for diagnostics,
data handling and follow-up outside the staffed shift.

Each operations budget includes $1,000 monthly for support tools,
record storage and communications. The balance covers supervision,
upgrades and escalation readiness. No new GPU hardware is required.
Assume all recurring costs and subscription payments start in month 9.
Pay the following one-time budgets in month 3. They include integration
with the portal, paging, credit reconciliation, staffing preparation,
runbooks and acceptance exercises. Require a funded plan for any
additional pre-launch payroll.

| Path | Integration hours at $120 | Readiness hours at $160 | Setup |
|---|---:|---:|---:|
| Outsource | 200 | 100 | $40,000 |
| Hybrid | 400 | 200 | $80,000 |
| Internal | 800 | 400 | $160,000 |

## Why the hybrid advantage peaks at seven pairs

At twenty accounts the monthly invoice before credits is $120,000.
With separate arrivals, outsourcing costs $4,000 + $60,000 + $3,000.
Hybrid costs $51,000 + $5,000 + $8,000 + $3,000. Both leave $53,000
per month. Outsourcing needs $40,000 less setup.

Each simultaneous pair costs the outsourced desk a $600 credit.
The hybrid partner absorbs the second case under its minimum for the
first six pairs. At the seventh, the partner bill rises to $8,400.
Each further pair adds $1,200 of partner expense while avoiding just
$600 of credits relative to outsourcing. The hybrid lead peaks at seven
pairs and then narrows.

| Pairs per month | Separate incidents | Outsource credits/month | Hybrid partner/month | Hybrid NPV minus outsource |
|---:|---:|---:|---:|---:|
| 0 | 20 | $0 | $8,000 | −$38,883 |
| 2 | 16 | $1,200 | $8,000 | −$11,636 |
| 3 | 14 | $1,800 | $8,000 | +$1,988 |
| 7 | 6 | $4,200 | $8,400 | +$47,400 |
| 10 | 0 | $6,000 | $12,000 | +$6,529 |

These NPVs assume the same pattern repeats for 28 months. A single
unusual night over the entire contract has a different value. If the
customer requires demonstrated coverage for two simultaneous cases,
exclude outsourcing even when historical incidents were isolated.

## Project ledger with separate arrivals

Start from the [December 21 Spectrum-X fleet](../../economy/releases/2026-12-21.1.json).
All amounts are nominal USD. Expense setup immediately. Discount
month-end cash flows at 12% effective annual. Payback is the first month
cumulative added cash reaches zero or above. Peak incremental cash need
equals setup in the twenty-account base case. The lowest fleet cash
balance is $2,294,099 across these four paths.

| Path | Monthly margin added | Added cash and profit | Payback month | Added NPV | Ending fleet cash | Pre-tax profit | Fleet NPV |
|---|---:|---:|---:|---:|---:|---:|---:|
| Business hours | $0 | $0 | — | $0 | $19,572,175 | −$5,427,825 | −$8,072,683 |
| Outsource | $53,000 | $1,444,000 | 9 | $1,164,526 | $21,016,175 | −$3,983,825 | −$6,908,157 |
| Hybrid | $53,000 | $1,404,000 | 10 | $1,125,643 | $20,976,175 | −$4,023,825 | −$6,947,039 |
| Internal | $8,000 | $64,000 | 28 | $26,116 | $19,636,175 | −$5,363,825 | −$8,046,566 |

All whole-fleet NPVs remain negative. The comparison gives no credit
for avoided churn, higher occupancy, premium GPU rent or payroll savings.

## Minimum fees and paying accounts

| Path | Fee with separate arrivals | Fee with paired arrivals | Accounts at $6,000, separate | Accounts at $6,000, paired |
|---|---:|---:|---:|---:|
| Outsource | $3,436 | $3,617 | 6 | 6 |
| Hybrid | $3,522 | $3,722 | 12 | 12 |
| Internal | $5,943 | $5,943 | 20 | 20 |

Fees are monthly per account at twenty subscribers. Divide monthly
cost plus the discounted setup cost spread over discounted service
months by the number of full fees retained after credits. For example,
ten 10% credits leave 19 fee equivalents on the outsourced plan.
Round up to the first whole dollar matching business-hours NPV.
For the account threshold, test each whole count from zero to 24,
regroup incidents and recalculate the partner bill. These are required
sales, not forecasts.

Change one condition at a time from separate arrivals:

- **No third-party handling.** Only the internal upgrade qualifies.
  Its $26,116 gain at twenty subscribers leaves little room for error.
- **Three simultaneous cases required.** Even two seats leave a third
  customer waiting 130 minutes for contact. Decline this premium offer.
- **More usable coverage hours.** At 146 hours per person, five people
  cover the arithmetic for one seat. At 145 hours it takes six. Verify
  a workable roster before removing anyone from the budget.
- **$4,000 monthly fee.** Outsourcing needs eight accounts, hybrid needs
  eighteen and internal cannot break even within the 24-account pool.
- **Zero subscribers after committing.** Hybrid loses $1,530,938 in
  present value. Require evidence of paid commitments before funding.

## What if support comes with the rental?

Keep all twenty accounts covered with twenty separate cases every month.
If rent stays flat and the operator adds the entire outsourced desk,
monthly contribution falls by $67,000. Including $40,000 setup, cash
and profit each fall $1,916,000 over the term and NPV falls $1,560,173.
With identical collection dates and no missed deadlines, recovering
$3,436 per account per month through higher rent meets the same hurdle
as a separate fee. The six-subscriber result assumes only six accounts
generate premium work. It cannot price universal coverage.

Consider a synthetic split. Ten monthly customers each pay $4,000 more
in rent for coverage. The other ten pay for metered usage. Collect both
in each service month. For outsourcing, subtract the $40,000 monthly
recovery from monthly cost plus the setup allowance above. Divide the
remainder by **billed GPU-hours across the hourly customers only**.

| Billed GPU-hours each month | Minimum additional rent per billed GPU-hour |
|---:|---:|
| 100,000 | $0.29 |
| 75,000 | $0.39 |

Round up to cents. This allocates the same support budget across two
billing units. It isolates support recovery, holding base rental economics
fixed. The volume cases do not predict downtime, demand or total margin.
If no hourly units bill, the monthly contracts alone leave a shortfall.
For a real outage, determine which hours stop billing, which commitments
remain payable and which charges qualify for credits. A bundled contract
may base credits on rent. Recalculate that exposure before using the
paired-case results.

## Evidence and reproduction

Public terms checked December 27, 2026 illustrate different promises.

- [Crusoe support tiers](https://docs.crusoecloud.com/resources/support_tiers/index.html)
  list best-effort Basic P1 response and one-hour Enterprise P1 response
  around the clock. Qualifying commitments or reservations include
  Enterprise at no extra charge. Response starts the support process.
  [Crusoe reservations](https://docs.crusoecloud.com/usage-billing/reservations/overview/index.html)
  also allow on-demand overages without carrying unused capacity forward.
- [DigitalOcean GPU Droplets](https://www.digitalocean.com/sla/gpu-droplets)
  specify 99% monthly uptime per node using five-minute external
  connectivity intervals, with exclusions and a 24-hour notice
  requirement for credits. That metric cannot establish job completion.
- [Amazon EC2](https://aws.amazon.com/compute/sla/) separately waives
  a single instance's hourly charge automatically after more than six
  minutes of qualifying unavailability in that clock hour. Check each
  contract before applying that rule elsewhere.

These providers sell the services described. Their terms illustrate
contract design. They establish neither market prevalence nor achieved
availability.

Technical references checked December 27, 2026 (Pacific time).
[Microsoft Azure's support terms](https://azure.microsoft.com/en-us/support/plans/response/)
distinguish the start of support work and customer availability by
severity. [Google Cloud's support guidelines](https://cloud.google.com/terms/tssg)
describe initial response targets. Both suppliers sell support.
[Google's SRE chapter on on-call work](https://sre.google/sre-book/being-on-call/)
discusses rotation workload. It is practitioner guidance from the same
organization as Google Cloud. Continuous staffed shifts and on-call
rotations have different costs. None of these sources establishes the
staff counts, incident durations, resolution promise, credit rates,
prices or buyer demand modeled here. No vendor relationship or customer
record informed the assumptions.

Before quoting, collect anonymized incident arrival, first-contact and
resolution timestamps by severity, affected account, after-hours status
and partner handoff. Reconcile issued credits with invoices. Test the
actual shifts and obtain comparable partner commitments.

Run `node docs/research/enterprise-support.mjs`. The [calculation](enterprise-support.mjs)
checks fee predecessors, staffing boundaries, incident clocks, credits,
qualification and the change in leader at three pairs.
