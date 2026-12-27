# When can a GPU operator sell the gaps in a reservation?

**Get permission first. Then measure the length of each gap.** A team
releases its four-node cluster for 160 hours a month. In ten 16-hour
windows, a licensed scheduler running two compatible jobs per GPU adds
$265,263 in present value. In forty four-hour windows, no job fits and
the operator should keep the capacity idle.

These are synthetic scenarios. The dollars depend on permission to reuse
the nodes, a queue of paying jobs and a tested bound on the time to return
the cluster. None of those follows from observing low GPU utilization.

## Decide which work is eligible

A training customer pays $120,000 monthly for four eight-GPU nodes from
month 9 through month 36. It can use all 32 GPUs together. In this example
the customer agrees in advance to specific release intervals, cannot recall
them early and pays the same rent throughout. It uses the nodes for the
remaining 570 hours of each 730-hour month. If the agreement promises
continuous exclusive access, **keep the reservation dedicated**. A quiet
dashboard does not authorize another tenant's job.

A separate batch customer has 1,400 independent jobs ready at the start
of each month. It buys up to that many accepted results for $12 each,
with no minimum, queue guarantee or carryover. Each job produces the same
validated output on either path. Assume the fee is net of job-specific
storage and transfer costs. Reject workloads that require the entire
cluster, miss the output standard or cannot be safely separated.

- **Dedicated** leaves every gap idle. No new setup or recurring cost.
- **Whole GPU** uses the existing scheduler with new admission rules.
  Each job occupies one physical GPU for four hours.
- **Fractional GPU** uses licensed scheduling with operator integration,
  or an in-house implementation. Both assume two concurrent jobs fit
  on each GPU and take five hours together. A lone job in a partial
  batch also takes five hours. The underlying hardware is unchanged.

The durations include staging, startup, processing and result delivery.
Use a conservative upper bound. For each used window, keep the final
hour free of batch work to drain the queue, clear tenant state, restore
the primary configuration and verify readiness on all four nodes. Start
no job unless it can finish before that hour. No pausing, migration or
credit for partial work. If this return procedure cannot be demonstrated
within the deadline, exclude the path before comparing money.

## Count completions and physical GPU-hours separately

Fill the earliest released windows first. For each window, subtract
one hour, divide by the batch duration and round down to whole batches.
Each batch fits 32 whole-GPU jobs or 64 fractional jobs. Stop at the
queue limit and pack the final batch onto the fewest physical GPUs.

| Same 160 released hours | Whole jobs served | Fractional jobs served | Whole added NPV | Licensed added NPV | Best use |
|---|---:|---:|---:|---:|---|
| 10 × 16 hours | 960 | 1,400 | +$201,357 | +$265,263 | License |
| 20 × 8 hours | 640 | 1,280 | +$117,511 | +$232,274 | License |
| 40 × 4 hours | 0 | 0 | −$45,724 | −$103,112 | Dedicated |

The last row shows the cost of investing despite having no usable
windows. Avoid those expenses by deferring. For the first row, the
fractional path could serve 1,920 jobs, but only 1,400 are available.
It uses seven full windows and 56 jobs in the eighth. The last batch
needs 28 GPUs. Total incremental active time is 700 physical GPU batches
of five hours each plus eight cluster returns of 32 GPU-hours each,
or **3,756 physical GPU-hours**. Whole-GPU backfill uses 960 × 4 plus
10 × 32, or 4,160 physical GPU-hours. Charging twice for the power on a
shared GPU would overstate its cost.

## Price the scheduler and the return guarantee

All costs and timings are illustrative USD. Expense engineering once in
month 3 at $100 per hour. The first service month is 9 for all paths.
Assume the operator already has appropriate hardware, storage, isolation,
monitoring, usage records and invoicing. No new capital or incremental
staff savings enter the comparison.

| Path | Engineering / validation hours | Setup | Monthly operations | Monthly license |
|---|---:|---:|---:|---:|
| Whole | 80 / 40 | $12,000 | $1,500 | $0 |
| License | 240 / 120 | $36,000 | $1,000 | $2,000 |
| Build | 700 / 300 | $100,000 | $1,200 | $0 |

Operations cover 15, 10 or 12 hours respectively at $100 for support,
monitoring, upgrades and recovery drills. The hypothetical flat license
covers the 32 GPUs. All recurring costs continue through month 36 even
when no jobs run. Use the fleet's incremental power cost of 15 kW per
node × 65% above idle × 1.25 PUE × $0.1007 per kWh ÷ 8 GPUs. Each
occupied physical GPU-hour costs $0.15341015625, including during return.
Unoccupied GPUs stay at idle draw. Validate that power approximation
with the actual workload.

With ten long windows, licensed backfill earns $16,800 per month. Deduct
$576.21 of power and $3,000 of recurring costs. Discount each month-end
gain at 12% effective annually and subtract the month 3 expense in
present dollars. The 28 service months have a discount weight of 22.705822.

| Path | Monthly gain | Added cash and pre-tax profit | Added NPV | Simple payback | Minimum net fee per job |
|---|---:|---:|---:|---|---:|
| Dedicated | $0 | $0 | $0 | Baseline | — |
| Whole | $9,382 | $250,691 | $201,357 | Month 10 | $2.77 |
| License | $13,224 | $334,266 | $265,263 | Month 11 | $3.66 |
| Build | $15,024 | $320,666 | $243,921 | Month 15 | $4.33 |

Payback uses cumulative undiscounted incremental cash. Fee thresholds
are the first cent that covers costs against dedicated service at the
stated queue. The build saves $1,800 monthly against licensing, worth
about $42,045 of extra setup in month 3. Its $64,000 extra setup exceeds
that budget. Both paths serve the same jobs, so more demand alone cannot
change their ordering under these cost assumptions.

## Where the choice changes

- **Price of permission.** Suppose the primary customer wants a lower rent
  in exchange for release rights. Divide added NPV by the 28-payment
  discount weight. With the same long windows and 1,400 jobs, the license
  supports a monthly reduction of at most $11,682 in whole dollars.
  At $11,683 the operator earns less in present value than it would
  keeping full rent and leaving those same hours idle.
- **Queue depth.** In the ten-window case at $12 per job, keep the
  reservation idle through 177 jobs per month. Use whole GPUs from 178
  through 1,157. At 1,158 the license leads whole GPUs by $187 in NPV.
  At 500 jobs, whole GPUs already complete every job. Paying for higher
  concurrency would buy no additional output.
- **Runtime.** With the original 1,400 jobs, three five-hour batches
  exactly fill 15 available hours. At five hours and one minute only two
  fit. At 5.1 hours the license still leads at $233,165. At 7.6 hours,
  only one batch fits and licensed NPV falls to $61,683. Whole GPUs win.
- **Return margin.** Even with a five-hour batch, extending return time
  from 60 to 61 minutes cuts fractional output to 1,280 jobs. Rehearse
  the slowest supported return and budget extra time for uncertainty.
  The example pays nothing for violating a guarantee because it excludes
  work that would cross the boundary.

## Reconcile the whole fleet

Start with the [36-month Spectrum-X release](../../economy/releases/2026-12-21.1.json).
Keep all 32 nodes wholesale through month 8. From month 9, remove four
nodes' share of wholesale receipts at the prevailing rate and replace
it once with the reserved rent. Adjust active energy on those four nodes
from 85% occupancy to 570 primary hours per GPU plus the backfill and
return hours actually used. Leave idle draw, shared overhead and the other
28 nodes unchanged. Avoid adding results from the billing, spare capacity
or portal studies for the same resources.

| Whole project · ten windows | Ending cash | Pre-tax profit | NPV |
|---|---:|---:|---:|
| Original wholesale | $19,572,175 | −$5,427,825 | −$8,072,683 |
| Dedicated | $19,824,306 | −$5,175,694 | −$7,882,352 |
| Whole | $20,074,996 | −$4,925,004 | −$7,680,995 |
| License | $20,158,572 | −$4,841,428 | −$7,617,089 |
| Build | $20,144,972 | −$4,855,028 | −$7,638,431 |

Minimum cash stays $2,294,099 in month 2. No path clears the whole
project hurdle. The positive increments measure the narrower decision
to schedule additional work on this fleet.

## What an operator needs to verify

Public documentation reviewed December 26, 2026. [SchedMD's Slurm guide](https://slurm.schedmd.com/sched_config.html)
explains why backfill decisions depend on resource requirements and
credible time limits. [NVIDIA's GPU sharing guide](https://docs.nvidia.com/datacenter/cloud-native/gpu-operator/latest/gpu-sharing.html)
distinguishes hardware partitioning from time-slicing, including differences
in memory and fault isolation. Both suppliers document their own technology.
Neither source validates these runtimes, job prices, license costs or
reservation rights. No supplier quote or commercial relationship is assumed.

Before investing, replay a dated calendar of permitted releases against
actual arrivals. Test whole and paired execution on the target configuration
with the same output criteria. Record peak memory, contention, completion
time, cleanup time, power, rejected jobs and primary start times. Include
late arrivals and short gaps. Count only accepted completions and check
whether the primary customer requires a rent concession.

Run `node docs/research/scheduling.mjs` from the repository root to
reproduce the comparison, minute boundaries and whole-job sweep.
