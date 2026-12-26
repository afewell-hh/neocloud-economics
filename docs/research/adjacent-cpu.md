# Should a GPU operator own nearby CPU servers?

**Ask for peak concurrency and a partner capacity commitment before ordering servers.** In this hypothetical example, a tenant buys 70,080 physical CPU core-hours per month for agent orchestration. Two owned servers lead when requests arrive steadily. Buying every hour from a nearby partner narrowly wins when the same work arrives in bursts.

This exercise tests the cost of delivering an optional service alongside an existing GPU rental. It assigns no additional GPU sales, renewal benefit or price premium to proximity. All CPU prices, capacity, staffing and demand are illustrative. No supplier quote or benchmark is implied.

## Same invoice, different fleet

Assume the tenant needs x86 capacity near its GPUs for orchestration and data preparation. One billed unit reserves one physical core for one hour, with the same usable memory, performance and network service across options. The work can be split across hosts and cannot be delayed. CPU and GPU hours are billed independently.

| Monthly demand | Steady | Burst |
|---|---:|---:|
| Concurrent cores when busy | 96 | 192 |
| Busy hours out of 730 | 730 | 365 |
| Customer bill at $0.065 per core-hour | $4,555.20 | $4,555.20 |
| Hours served by two 64-core hosts | 70,080 | 46,720 |
| Hours purchased for overflow | 0 | 23,360 |
| Unused owned core-hours | 23,360 | 46,720 |
| Owned utilization | 75% | 50% |

Two servers have 93,440 core-hours of monthly capacity. During the burst they still lack 64 simultaneous cores. Unused time later cannot serve that earlier request. Both profiles average about 0.44 CPU core-hours per billed GPU-hour on the reference fleet (70,080 ÷ 158,848). That ratio alone cannot size the pool.

## What pays over 36 months?

Keep GPU-only rental as the zero-increment alternative. Every CPU offer uses owned capacity first and buys any shortfall from a same-site partner at $0.045 per physical core-hour. Assume up to 512 partner cores are available on demand, with power and networking included and no minimum commitment.

| CPU offer | Initial spend | Monthly gross profit | Payback month | Added NPV | Minimum sale price per core-hour |
|---|---:|---:|---:|---:|---:|
| Partner only, either profile | $6,000 | $952 | 9 | $21,140 | $0.0544 |
| Two hosts, steady | $42,000 | $3,186 | 16 | $49,270 | $0.0403 |
| Two hosts, burst | $42,000 | $2,162 | 22 | $20,196 | $0.0549 |
| Four hosts, either profile | $78,000 | $2,749 | 31 | $1,539 | $0.0643 |
| Eight hosts, either profile | $150,000 | $1,875 | None by month 36 | −$93,924 | $0.1122 |

Gross profit here means monthly CPU sales less direct operating costs before depreciation. As a share of CPU sales, it is 20.9% for resale versus 69.9% for two hosts under steady demand and 47.5% under burst demand. Payback is the first calendar month with nonnegative cumulative undiscounted incremental cash after investment. The minimum sale price covers the 12% hurdle on the CPU investment alone at the stated volume. Prices are tested in $0.0001 steps. A positive incremental net present value (NPV) can still leave another option ahead.

**The burst case is close.** Resale leads two hosts by about $944 in NPV. Two hosts generate more monthly cash but require $36,000 more upfront. A common increase in the customer price raises both NPVs equally at fixed volume. It cannot close this gap. Change one supply condition at a time.

- **Partner price.** If both resale and overflow prices rise from $0.0450 to $0.0458 per core-hour, two hosts pull ahead for burst demand. At $0.0457 resale still leads. For steady demand, the first price favoring two hosts over resale is $0.0309.
- **Guaranteed availability.** With only 64 partner cores available at peak, two owned hosts plus overflow can still deliver 192 cores. Partner-only service cannot. With just 63 partner cores, four owned hosts lead among the tested feasible choices. Require full delivery or decline the CPU work.

## Where the choice changes

Hold price and service terms fixed. For each whole average from 0 to 256 cores, sell average cores × 730 hours. Burst customers require twice that average during half the month. The table ranks incremental NPV across the five tested choices. These are scenario boundaries, with no assumed probability of sales.

| Highest NPV | Steady average cores | Burst average cores |
|---|---:|---:|
| GPU-only | 0–45 | 0–45 |
| Partner only | 46–65 | 46–117 |
| Two hosts plus overflow | 66–180 | Never leads |
| Four hosts plus overflow | 181–256 | 118–233 |
| Eight hosts plus overflow | Never leads | 234–256 |

At zero demand every CPU offer incurs losses. At low demand the partner avoids hardware expense, but integration and support still need paying. A burst too large for two hosts can justify four while leaving the smaller pool behind resale.

## Whole-project cash at 96 average cores

Use the [2026-12-21.1 snapshot](../../economy/releases/2026-12-21.1.json) and [Spectrum-X wholesale model](../../economy/model.js) at base revision `320b336`. Start with $25 million of equity, no debt or resale. Keep the 32 GPU servers at 85% billed utilization after commissioning. Both CPU profiles leave the underlying rental unchanged.

| Offer | Minimum project cash | Ending cash | Pre-tax profit | Project NPV |
|---|---:|---:|---:|---:|
| GPU-only | $2,294,099 | $19,572,175 | −$5,427,825 | −$8,072,683 |
| Partner only | $2,288,099 | $19,598,529 | −$5,401,471 | −$8,051,542 |
| Two hosts, steady | $2,252,099 | $19,638,490 | −$5,361,510 | −$8,023,412 |
| Two hosts, burst | $2,252,099 | $19,603,687 | −$5,396,313 | −$8,052,487 |
| Four hosts | $2,216,099 | $19,587,640 | −$5,412,360 | −$8,071,144 |
| Eight hosts | $2,144,099 | $19,485,941 | −$5,514,059 | −$8,166,607 |

All remain funded at order and each month-end. Cash is lowest at month 2. None meets the whole-project hurdle. Figures use full precision before display rounding.

## Reproduce the decision

Run `node docs/research/adjacent-cpu.mjs` from the repository root. The [calculation](adjacent-cpu.mjs) checks all 514 demand cases, adjacent price steps, payback, capacity and project cash.

1. Pay $6,000 for integration (75 engineering hours at $80) plus $18,000 per installed server at the end of month 2. Assume procurement and testing finish before month 3. Expense integration and fully depreciate hardware over months 3–36. No residual value. All amounts are nominal pre-tax USD.
2. Collect fees monthly from months 3–36 at a constant CPU rate. Pay $450 per month for operations on every CPU offer. If owning servers, add $400 monthly for shared network and support costs plus $200 per server for maintenance. These are incremental costs outside GPU staffing and support.
3. For each owned server, IT draw is 0.2 kW idle plus 0.6 kW times the fraction of cores busy. Apply the fleet's 1.25 facility multiplier and $0.1007/kWh. Two hosts in the burst case cost (2 × 0.2 × 730 + 0.6 × 46,720 ÷ 64) × 1.25 × $0.1007 = $91.89 monthly for power. Even eight add only 6.4 kW peak IT to 540 kW against 1,000 kW contracted. Assume spare rack space, ports and network capacity. The partner uses separately provisioned capacity.
4. For that burst case, monthly gross profit is $4,555.20 − 23,360 × $0.045 − $1,250 − $91.89 = $2,162.11. Discount each month-end cash flow by dividing by 1.12^(month/12), including the month-2 outlay. Add cumulative CPU cash to GPU cash each month before finding the minimum.

Before relying on this result, measure concurrent requests, memory per core, network delay and throughput on the tenant's actual workload. Confirm that overflow can meet the same requirements at peak. Reprice any reserved capacity, redundancy, bandwidth charges, licensing or delivery delay. Exclude unsuitable options even if their modeled margin leads. No vendor relationships were reported.
