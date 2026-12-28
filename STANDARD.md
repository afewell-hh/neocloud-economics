# Economic reference standard · v0.1

The question for every value is what a competent operator can reasonably infer from it. A published price is evidence of an offer. A paid invoice is evidence of a transaction with specific terms.

## Scope

Use USD and dimensional units explicitly. The opening US scenario has 32 HGX B300 servers, eight GPUs per server and 730 hours per month. A price per token, a rental per GPU-hour, the cost of one server and the price of an entire cluster are separate quantities. Keep inbound and outbound tokens separate. Compare delivered tokens only after workload, quality, concurrency and throughput are measured.

Each release stores stable input IDs, input kinds, units, bounds, methods, observation links and a review interval. There are six categories. Specifications describe hardware. Listings show offers. Benchmarks give context. Models report a formula. Estimates extrapolate evidence. Assumptions require sensitivity checks. No missing price is replaced by zero. A zero assumed discount means the exercise takes no discount credit.

## GPU capacity and utilization

Ask which decision the percentage supports. For a fleet share, divide the sum of GPU-hours in the measure by installed GPU-hours over the same period. Compute installed hours as the sum of installed GPUs × elapsed hours in each interval, including downtime. Split intervals whenever rights, assignments, demand or health change. Report the product, location, time zone, interval and denominator. Keep unlike GPU types separate. Use actual elapsed time for observations and 730 hours for the reference month. Leave a ratio undefined when its denominator is zero.

| Measure | What to count in each interval | Evidence to check |
|---|---|---|
| Contracted entitlement | GPUs promised for the interval × hours, even when unused. State which contracts are included. A spending minimum alone grants no particular nodes unless the terms say so. | Contract, reservation and release terms |
| Billed equivalents | Apply metering, rounding and minimums to each customer's billing period before summing. Express a dedicated rental as included GPUs × contracted hours. Keep unconvertible charges, fees and credits in USD. | Invoice lines reconciled to rate terms and meter records |
| Allocated | Count distinct GPU time assigned to jobs, including time spent waiting within a job. Reconcile shared devices once by physical GPU and interval. | Scheduler assignments and allocation logs |
| Physically active | Multiply measured busy fraction by covered GPU-hours using a named hardware metric and sampling window. Report busy GPU-hours over measured GPU-hours and the share of installed hours covered. Leave missing telemetry unknown. | Device counters for activity and separate energy meters for kWh |
| Available to sell | At the stated decision time, count healthy, compatible GPUs that can accept the proposed job for its entire window. State whether this is before or after dispatch. | Inventory, health, holds, booking calendar and return deadlines |

These measures overlap. A single GPU-hour may be promised, billed, allocated and busy. Billing equivalents can exceed installed hours under customer minimums. The current single-product simulator uses sell-through for both billing and the fraction of the power range above idle. That relationship is a scenario assumption. Label every input observed, assumed or derived, cite its basis and date, and report gaps in coverage.

For each product and requested window, record requested GPU-hours once, including rejected requests. Split partial fills into served and unserved units. With immediate expiry, requested equals served plus denied. Track pending, cancelled and deferred work separately when applicable. Divide denied hours by requested hours for the denial rate. A rejection does not establish willingness to pay.

Reconcile inventory before summing across time. Remove failed devices and replacement holds from sale once. Keep an exclusive idle reservation unavailable unless its owner authorizes backfill that can finish and return the nodes on time. A replacement consumes inventory even when it prevents a missed delivery. Check the contract separately for billing stops and credits.

### Worked example with hypothetical inputs

Consider 32 nodes × 8 GPUs × 730 hours = 186,880 installed GPU-hours, with no outages. Monthly customers exclusively reserve 24 nodes and run jobs for the first 548 hours. Hourly customers request 32 nodes for the first 365 hours and eight for the remaining 365. Unfilled requests expire each hour.

- Monthly entitlement is 24 × 8 × 730 = 140,160 GPU-hours. Jobs receive 24 × 8 × 548 = 105,216. The remaining 34,944 stay exclusive.
- Hourly requests total (32 + 8) × 8 × 365 = 116,800 GPU-hours. Eight nodes serve 46,720 hours. The peak leaves 70,080 denied.
- Billing covers 140,160 + 46,720 = 186,880 GPU-hours. Allocations cover 105,216 + 46,720 = 151,936. After dispatch zero hours remain for another sale. Physical activity is unknown.

For related decisions see [customer minimums](https://github.com/afewell-hh/neocloud-economics/issues/119), [backfill windows](https://github.com/afewell-hh/neocloud-economics/issues/123), [overlapping requests](https://github.com/afewell-hh/neocloud-economics/issues/131) and [concurrent failures](https://github.com/afewell-hh/neocloud-economics/issues/107).

## Evidence and derivation

- Prefer anonymized, authorized transaction evidence, followed by comparable firm offers, then posted first-party prices. Keep analyst or vendor projections in their own group. Treat syndicated listings from one origin as one observation.
- Match product, memory, ports, quantity, service tier, location, date, currency, duration, minimum spend, uptime, operating costs and support. Identify exclusions. Record at least these fields in the review. Keep license-restricted raw records private.
- For a matched group of three or more independent sellers, publish the median of one comparable value per seller, minimum, maximum, count and period. With fewer sellers, identify available observations and use an explicit scenario. Do not silently mix spot, on-demand, reserved and wholesale. Use 1 − net/list only for paired terms. Quotes already net of concessions get no additional discount.
- Confirm GPU-hour normalization against the exact denominator. A per-node monthly charge converts by dividing by included GPUs and contracted hours, with add-ons separately allocated. A retail GPU price provides no automatic wholesale spread. A network design provides no automatic improvement in demand.
- Revisit the default GPU generation on a new product announcement, supplier lead-time change or loss of availability. Require actual supply and comparable pricing for the intended buyers before changing the reference platform. Put materially different hardware in a new model contract.

## Review and event handling

A daily job and explicit events collect evidence. Classify it as unchanged, proposed, review or unavailable. Deduplicate by event ID within a release. An unavailable input remains dated and becomes overdue. A new observation alone cannot re-date a model. The job posts a summary and a 30-day artifact. It does not issue quotes, modify assumptions, commit changes, send messages or deploy.

OpenRouter public pricing is normalized per million tokens. Treasury BC_3YEAR is funding context only. Oracle B112237 is a separate public cloud comparison, outside the reference scenario. [Oracle API](https://docs.oracle.com/en-us/iaas/Content/Billing/Tasks/signingup_topic-Estimating_Costs.htm) · [Treasury XML](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed) · [OpenRouter models](https://openrouter.ai/api/v1/models). The Oracle parser has fixture coverage. The initial live run returned HTTP 403, so no live Oracle observation was adopted.

Check date and unit changes, zeros, scope changes and outliers manually. A 25% price move or 50 basis point daily yield move escalates review. These are editorial thresholds. For all other listings use their source-specific review dates. Analysts review expired offers and scenario assumptions manually. Require an independent reproduction for sign reversals or material changes to relative rankings. Track false alerts and missed changes.

## Model boundaries

A 36-month nominal, pre-tax project begins when equipment is ordered. Fixed costs and idle electricity accrue while commissioning. Operating revenue applies to sold hours only. Repricing follows operating anniversaries, including for managed products. Debt amortizes monthly from purchase. Depreciation runs from commissioning to the end of month 36. Resale occurs once at the modeled book value. Software development is expensed when funded. The full-fleet comparison assumes all nodes can switch at launch. Wholesale revenue then stops across the fleet. For a partial migration, check each contract’s release date and remove wholesale revenue only on nodes that move. Total cost excludes interest, includes software and reduces cost by resale. Project NPV discounts unlevered cash at the effective annual hurdle. Scenario results exclude taxes, working capital, defaults, exit costs, build delays beyond the parameter, and measured network performance differences. This model is for education and investigation.
