# When does faster storage pay for a training cluster?

**Start with the contract and the time GPUs actually spend waiting.**
In this hypothetical rental, shared parallel storage frees 4,112 GPU-hours
per month. Under fixed rent the operator still earns $117,229 less in
present value than with direct object storage.

Suppose the customer instead pays an extra $2 per verified GPU-hour
recovered. Parallel storage now leads, but its advantage over a local NVMe
input cache disappears when training can run through just **20% of write
time** on every path. Measure that overlap before buying storage.

## Give all three designs the same job

One customer reserves four eight-GPU servers for $120,000 per month in
months 9–36. All 32 GPUs wait together during blocking transfers. The
customer has enough work to fill recovered time. Keep the same monthly
transfer counts and checkpoint policy across paths. Any extra compute fits
inside the existing intervals without creating more transfers.

- **Input staging.** Load a 3.6 TB dataset 40 times per month. Four
  successive versions each serve ten loads. The cache and parallel
  system fetch each version once from object storage. Assume the cold
  fetch feeds training and populates storage in one pass. This favors both
  upgrades. Measure any separate fill time and add it if training waits.
- **Durable writes.** Save 240 checkpoints of 1.8 TB each. Retain the
  latest two verified checkpoints while writing the next. Count a write
  complete only when the recovery copy can survive losing a compute node.
- **Recovery.** Read four complete checkpoints per month. Hold failure
  frequency, repair time and lost work constant. Only restore transfer
  time changes. No credit for preventing failures.

The storage tier needs 3.6 TB of current input and up to 5.4 TB of
checkpoints. Assume old versions expire before replacement, 12 TB usable
after protection, and no long-term archive. Local NVMe holds only replaceable
input, sharded across the four nodes on 4 TB of combined scratch space.
The parallel path includes persistent protection and retains the input
source in object storage. If an independent object copy of every checkpoint
is mandatory, exclude that path until its copy costs and time are measured.

| Path | Cold input GB/s | Repeat input GB/s | Durable write GB/s | Restore GB/s |
|---|---:|---:|---:|---:|
| Direct object | 1 | 1 | 1 | 1 |
| Local NVMe cache + object checkpoints | 1 | 8 | 1 | 1 |
| Shared parallel + object input source | 1 | 4 | 6 | 4 |

All figures are synthetic. Use decimal TB and aggregate end-to-end GB/s
for the **entire cluster**. Divide TB × 1,000 by GB/s and then by 3,600
to obtain hours. Never multiply the cluster throughput by the GPU count.

## Trace the wait and the invoice

Initially all transfers block training and occur separately. The cache
needs four hours for cold loads plus 36 × 1/8 hour for repeat loads.
Parallel storage stages more slowly than this cache but takes five minutes
to commit a checkpoint, compared with 30 minutes on the other paths.

| Path | Staging hours | Write hours | Restore hours | Total blocked hours | Extra productive GPU-hours vs direct |
|---|---:|---:|---:|---:|---:|
| Direct | 40 | 120 | 2 | 162 | 0 |
| Cache | 8.5 | 120 | 2 | 130.5 | 1,008 |
| Parallel | 13 | 20 | 0.5 | 33.5 | 4,112 |

Assume $10 per TB read from object storage and $2 per TB written to it.
Include all other transfers, storage power and support in the fixed
charges. The 432 TB of monthly writes measure traffic. Only a rolling
set of checkpoints occupies storage.

| Path | Object reads TB | Object writes TB | Movement cost | Fixed cost | Total per month |
|---|---:|---:|---:|---:|---:|
| Direct | 151.2 | 432 | $2,376 | $740 | $3,116 |
| Cache | 21.6 | 432 | $1,080 | $1,740 | $2,820 |
| Parallel | 14.4 | 0 | $144 | $6,080 | $6,224 |

The four restores read 7.2 TB from object storage on direct and cache,
adding $72 to each bill. If recovery traffic alone is bundled, monthly
costs fall to $3,044 and $2,748 respectively. Parallel restores stay on
the shared system, so its cost is unchanged. Its performance payment
thresholds then rise to $1.28 against direct and $1.62 against cache.

Direct and cache each include 12 TB of object capacity at $20/TB-month
and five hours of monthly operations at $100/hour. Cache adds a $1,000
monthly NVMe lease. Parallel includes 4 TB of source capacity at $20,
12 usable TB of managed parallel storage at $400/TB-month and twelve
hours of operations at $100/hour. Assume existing network capacity and
no additional equipment purchase. Replace these budgets with scoped offers
including request charges, traffic direction, endurance and service minimums.

## How does the operator capture value?

Use direct access as the existing implementation. Expense setup in month 3
at $100/hour. Cache needs 80 integration and 40 validation hours ($12,000).
Parallel needs 320 integration and 160 validation hours ($48,000). Monthly
expenses start at launch in month 9. Compare two separate contracts over
the same 28 payments. The bonus applies only to incremental productive
GPU-hours relative to direct access under the same overlap assumption.

| Contract | Upgrade | Monthly gain | Added cash and pre-tax profit | Added NPV | Simple payback |
|---|---|---:|---:|---:|---|
| Fixed rent | Cache | $296 | −$3,712 | −$4,944 | None by month 36 |
| Fixed rent | Parallel | −$3,108 | −$135,024 | −$117,229 | None by month 36 |
| $2 performance bonus | Cache | $2,312 | $52,736 | $40,831 | Month 14 |
| $2 performance bonus | Parallel | $5,116 | $95,248 | $69,504 | Month 18 |

Payback is the first project month through month 36 when cumulative
undiscounted added cash recovers setup. Discount
month-end cash at 12% effective annual. The monthly gain has a present
value multiplier of 22.705822. Subtract setup discounted by 1.12 raised to
−3/12. For parallel at $2, multiply 4,112 by $2 and deduct $3,108 in extra
monthly cost. Do not also book resale, higher occupancy or renewal revenue.
The GPUs remain reserved.

At cent increments the cache first beats direct at **$0.22** per recovered
GPU-hour. Parallel beats direct at $1.26 but only passes the cache at
**$1.60**. These are required payments. Buyer willingness to pay is unknown.

## Test what could reverse the choice

- **Overlap.** Hide the same share of each write behind useful compute,
  keeping all bytes, durability deadlines and bills unchanged. At $2,
  parallel leads cache by $1,062 NPV at 19% overlap. At 20%, cache leads
  by $391. At 75%, parallel saves just 1,712 GPU-hours relative to direct,
  loses $39,484 NPV and needs $3.02 per recovered GPU-hour to beat direct
  and $7.03 to beat cache.
  Cache still saves 1,008 hours because its checkpoint path matches direct.
- **Reuse.** If all 40 loads miss the cache, it saves no time or transfer
  dollars. Cache NPV falls to −$34,371 even at $2. Confirm the working
  set fits each host and measure eviction, replacement and invalidation.
- **Transfer terms.** With the original 36 hits, cache avoids 129.6 TB
  of object reads a month. Under fixed rent it first pays at $11.69/TB
  in read charges. If reads are bundled, its transfer savings disappear.

## Reconcile the project

Use the [36-month Spectrum-X release](../../economy/releases/2026-12-21.1.json).
Keep 32 nodes wholesale through month 8. Replace four nodes’ share of
wholesale receipts at the prevailing rate with the reservation from month
9. Budget full compute-node power throughout the reservation, including
stalls, against 85% wholesale occupancy. Keep shared overhead unchanged.
The same power allowance cancels when comparing storage options.

| Project under fixed rent | Ending cash | Pre-tax profit | Project NPV |
|---|---:|---:|---:|
| Original wholesale | $19,572,175 | −$5,427,825 | −$8,072,683 |
| Direct | $19,715,065 | −$5,284,935 | −$7,970,938 |
| Cache | $19,711,353 | −$5,288,647 | −$7,975,881 |
| Parallel | $19,580,041 | −$5,419,959 | −$8,088,166 |

Minimum cash stays $2,294,099 in month 2, before setup. Compared with
direct access, the largest cumulative cash shortfall for cache is $12,000
under either contract. For parallel it reaches $135,024 at month 36 with
fixed rent. With the $2 bonus it peaks at the $48,000 setup expense.
Even the positive bonus cases
leave project NPV negative. Keep scheduling and node recovery calculations
separate when they draw on the same machines or downtime.

## Evidence to collect before investing

Public sources checked December 26, 2026. The [PyTorch asynchronous
checkpoint guide](https://docs.pytorch.org/tutorials/recipes/distributed_async_checkpoint_recipe.html)
describes CPU buffering and management of concurrent saves. AWS documents
[instance store lifetime](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instance-store-lifetime.html)
and [parallel file system deployment options](https://docs.aws.amazon.com/fsx/latest/LustreGuide/what-is.html).
AWS sells infrastructure and PyTorch documents its own framework. These
examples inform design questions only. None validates these rates, costs,
reliability assumptions or performance payments. No supplier quote or commercial relationship with the hypothetical operator
is assumed.

Replay the same training trace on each option. Time the slowest worker,
actual training pauses, durable completion and recovery from a lost node.
Check that writes drain before the next save, restore the intended training
state and preserve throughput under contention. Measure useful training
steps at equivalent quality. Reconcile transferred bytes to invoices and
agree on how the customer verifies extra work before enabling a bonus.
If a path fails the recovery requirement, remove it from the comparison.

Run `node docs/research/storage.mjs` from the repository root to reproduce
the ledgers, overlap and transfer sensitivities, and price thresholds.
