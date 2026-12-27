# Can a managed fine-tuning API beat GPU rent?

**Time the whole job before promising next-day delivery.** In this
illustrative case, two six-hour batches of adapter jobs and one 12-hour
full fine-tune fit on a single server in 24 hours. Combining licensed
scheduling with an internal API adds **$222,923 in present value** over
wholesale rental. At six hours and one minute per adapter batch, the
second batch misses the deadline. The same offer now loses **$57,483**
against rental. All three managed implementations lose at that runtime.

The extra minute matters because orders are indivisible and the deadline
is strict. If customers can move their submission times, thirty successive
24-hour **and two-minute** booking windows use 721 hours of a 730-hour
month. That restores the original economics while leaving nine hours
for maintenance. It also moves the last delivery an hour later. Confirm
that both the customer and operations team can accept that change.
Adding two minutes to a deadline while keeping the same daily arrivals
would leave a growing queue.

## What the operator sells

Suppose application teams submit approved training data and a versioned
base model through an API. The operator validates inputs, schedules
training, evaluates the result, exports an artifact and deletes temporary
data. Inference hosting is separate. Bill once per accepted result.
There is no charge for attempts or for declined requests. All prices,
arrival patterns and job durations below are hypotheses.

| Order | Deliverable | GPUs held together | Elapsed time | Customer fee | Direct expense |
|---|---|---:|---:|---:|---:|
| LoRA | Adapter and base model reference | 2 | 360 minutes | $130 | $30 |
| Full fine-tune | Updated model weights | 8 | 720 minutes | $1,050 | $200 |

Low-rank adaptation (LoRA) freezes the underlying weights and trains
smaller updates. Full fine-tuning updates all model parameters. A buyer
requiring full weights may reject an adapter. Price and qualify the two
orders independently. Neither runtime follows from the parameter count.

Define one order here as one approved training recipe on a 10-million-token
dataset for three passes. Record model revision, sequence lengths,
precision, adapter rank, optimizer, batch size, evaluation set and target
quality before comparing runs. At the assumed times, the training work
alone requires at least 30 million / 21,600 = 1,389 tokens per second
per adapter job and 30 million / 43,200 = 694.44 tokens per second for
the full job, rounded. Staging and evaluation leave fewer training seconds.
Test four simultaneous adapters with the intended storage and network.

Include validation, staging, checkpoint writes, evaluation, transfer,
cleanup and retry allowance in each elapsed bound. Verify isolation,
memory fit, licensing, data retention, artifact reload and the buyer's
acceptance test. If a type fails, remove its demand. If independent
concurrent work cannot be qualified, reduce concurrency or stay wholesale.
The example assumes every admitted job succeeds within its reserved
time. There is no spare for outages and no slack within the base window.
A mean training time alone cannot support the promise.

## Which jobs should be admitted?

At the start of each of 30 windows, eight adapter requests and one
full-model request are ready. Accept or decline before promising delivery.
Repeat one booking pattern each window. No interruption, carryover,
backfill rental or billing of unfinished work. Four pairs of GPUs can
work independently. A full job requires the entire node.

| Window schedule | Full job | First four adapters | Next four adapters | Completed per month |
|---|---|---|---|---:|
| 360 minutes per adapter | 00:00–12:00 | 12:00–18:00 | 18:00–24:00 | 240 adapters + 30 full |
| 361 minutes, strict return | 00:00–12:00 | 12:00–18:01 | Decline before admission | 120 adapters + 30 full |
| 361 minutes, shifted bookings | 00:00–12:00 | 12:00–18:01 | 18:01–24:02 | 240 adapters + 30 full |

Times are elapsed from each booking start. The base plan uses 5,760
GPU-hours. The strict slower case uses 4,324. It leaves 359 minutes per
window, two short of the next batch. The shifted plan uses 5,768
GPU-hours. The operating budgets assume the same monthly reservation.

For each implementation, try zero or one full job. Divide remaining
minutes by the adapter duration, round down and multiply by the number
of qualified GPU pairs. Enumerate all adapter counts up to that limit
and available demand. Choose the repeated template with the greatest
monthly contribution after supplier fees. Ties favor fewer full jobs,
then fewer adapter jobs. Mixing templates across windows could change a
monthly license minimum calculation and is outside this offer.

At 361 minutes, accepting the full job displaces four adapters. On the
combined path, each adapter earns $100 after direct expense. With both
templates at the supplier minimum, the full order must cover its own
$200 expense plus $400 forgone. At $600 they tie. At $601 the full
order wins that slot. **Winning a slot does not pay for the service.**
At the stated adapter price it takes $1,132 per full order for the
combined product to recover the investment and displaced rental.

## Implementation and operating costs

Start from the [December 21 fleet](../../economy/releases/2026-12-21.1.json).
Keep the 32-node Spectrum-X wholesale business or convert one existing
eight-GPU node at launch. Fund setup at the end of month 3. Platform
engineering costs $120/hour for the API, job orchestration, metering and
delivery. Reliability engineering costs $160/hour for qualification,
cleanup and recovery. All amounts are nominal USD.

| Implementation | Platform hours | Reliability hours | Setup | Launch month | Fixed operations/month | Software charge/month |
|---|---:|---:|---:|---:|---:|---|
| License the service platform | 200 | 100 | $40,000 | 6 | $4,000 | Greater of $6,000 or 15% of sales |
| Combine licensed scheduling with an internal API | 450 | 225 | $90,000 | 8 | $5,000 | Greater of $3,000 or 5% of sales |
| Build and operate internally | 800 | 400 | $160,000 | 10 | $7,000 | $0 |

Each monthly operating budget includes $1,000 for CPU and storage
reservations, $2,000 for support and the remainder for upgrades and
on-call operations. Software percentages apply to fine-tuning sales only.
The $30 adapter expense includes $10 for data movement and temporary
storage and $20 for evaluation and delivery labor. Full orders budget
$80 and $120 respectively. Assume no additional hardware purchase.
Costs start at launch except setup. No recurring value is assigned to
renewal, customer acquisition or serving the resulting model.

Wholesale continues until activation. Assume a node can be released
without penalties or harm to the other 31. Deduct one thirty-second of
monthly wholesale sales thereafter. At 85% occupancy this is $31,273.20
initially, $28,145.88 from month 15 and $25,331.292 from month 27.
Budget full power on the reserved node throughout all 730 hours.
Only the difference from wholesale draw adds cost, $134.39 per month.

### Base monthly ledger and 36-month return

The combined path bills 240 × $130 + 30 × $1,050 = $62,700. Deduct
$13,200 direct expense, $5,000 operations and $3,135 software. The
remaining $41,365 less displaced rent and added power gives $9,957.41
in incremental margin at launch.

| Path | Added launch-month margin | Added cash by month 36 | Payback month | Added NPV | Ending fleet cash | Pre-tax profit | Fleet NPV |
|---|---:|---:|---:|---:|---:|---:|---:|
| Wholesale | $0 | $0 | — | $0 | $19,572,175 | −$5,427,825 | −$8,072,683 |
| License | $4,687 | $202,257 | 14 | $155,797 | $19,774,432 | −$5,225,568 | −$7,916,886 |
| Combine | $9,957 | $295,712 | 16 | $222,923 | $19,867,887 | −$5,132,113 | −$7,849,760 |
| Build | $11,092 | $236,442 | 22 | $161,228 | $19,808,617 | −$5,191,383 | −$7,911,455 |

Discount month-end incremental flows at 12% effective annual through
month 36. Expense setup immediately. Incremental profit equals added
cash over the horizon. Payback is the first service month cumulative
added cash reaches zero or above. Peak incremental cash need equals
setup in the base case. Minimum fleet cash remains $2,294,099.
Every whole-fleet NPV remains negative.

### Minimum fee per completed order to match wholesale NPV

Vary one fee at a time, holding the other at $130 or $1,050. Recalculate
the schedule and supplier bill at every price. Each threshold is the
first whole dollar that covers the investment. No demand response is
assumed.

| Path | Adapter at 360 min | Full at 360 min | Adapter at 361 min | Full at 361 min |
|---|---:|---:|---:|---:|
| License | $101 | $811 | $165 | $1,190 |
| Combine | $91 | $732 | $151 | $1,132 |
| Build | $100 | $804 | $169 | $1,204 |

The column times refer to adapter duration. Full jobs always take 720
minutes. Return to 360 minutes and change one condition at a time.
With just four adapters requested per window, combined added NPV falls
to −$57,483. With only one concurrent adapter permitted it falls to
−$199,282. An extra $5,000 monthly operating expense instead leaves
+$104,757. Verify qualified concurrency and the order book before
choosing a supplier.

## Evidence and reproduction

Checked December 26, 2026 (Pacific time). The [original LoRA paper](https://arxiv.org/abs/2106.09685)
describes the method and reports the authors' own experiments.
[Hugging Face's PEFT checkpoint documentation](https://huggingface.co/docs/peft/en/developer_guides/checkpoint)
explains the adapter artifact. The authors developed the method and
Hugging Face maintains the tooling. Neither source validates these
job times, fees or customer preferences. No vendor relationship or
customer transaction informed this example.

Run `node docs/research/fine-tuning.mjs`. The [calculation](fine-tuning.mjs)
prints schedules, fees and sensitivities, checks each fee and its
preceding dollar, and tests the one-minute and two-minute extensions.
