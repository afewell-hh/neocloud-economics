# Economic reference standard · v0.1

The question for every value is what a competent operator can reasonably infer from it. A published price is evidence of an offer. A paid invoice is evidence of a transaction with specific terms.

## Scope

Use USD and dimensional units explicitly. The opening US scenario has 32 HGX B300 servers, eight GPUs per server and 730 hours per month. A price per token, a rental per GPU-hour, the cost of one server and the price of an entire cluster are separate quantities. Keep inbound and outbound tokens separate. Compare delivered tokens only after workload, quality, concurrency and throughput are measured.

Each release stores stable input IDs, input kinds, units, bounds, methods, observation links and a review interval. There are six categories. Specifications describe hardware. Listings show offers. Benchmarks give context. Models report a formula. Estimates extrapolate evidence. Assumptions require sensitivity checks. No missing price is replaced by zero. A zero assumed discount means the exercise takes no discount credit.

## Evidence and derivation

- Prefer anonymized, authorized transaction evidence, followed by comparable firm offers, then posted first-party prices. Keep analyst or vendor projections in their own group. Treat syndicated listings from one origin as one observation.
- Match product, memory, ports, quantity, service tier, location, date, currency, duration, minimum spend, uptime, operating costs and support. Identify exclusions. Record at least these fields in the review. Keep license-restricted raw records private.
- For a matched group of three or more independent sellers, publish the median of one comparable value per seller, minimum, maximum, count and period. With fewer sellers, identify available observations and use an explicit scenario. Do not silently mix spot, on-demand, reserved and wholesale. Use 1 − net/list only for paired terms. Quotes already net of concessions get no additional discount.
- Confirm GPU-hour normalization against the exact denominator. A per-node monthly charge converts by dividing by included GPUs and contracted hours, with add-ons separately allocated. A retail GPU price provides no automatic wholesale spread. A network design provides no automatic improvement in demand.
- Revisit the default GPU generation on a new product announcement, supplier lead-time change or loss of availability. Require actual supply and comparable pricing for the intended buyers before changing the reference platform. Put materially different hardware in a new model contract.

## Review and event handling

A daily job and explicit events collect evidence. Classify it as unchanged, proposed, review or unavailable. Deduplicate by event ID within a release. An unavailable input remains dated and becomes overdue. A new observation alone cannot re-date a model. The job posts a summary and a 30-day artifact. It does not issue quotes, modify assumptions, commit changes, send messages or deploy.

OpenRouter public pricing is normalized per million tokens. Treasury BC_3YEAR is funding context only. Oracle B112237 is a separate public cloud comparison, outside the default game. [Oracle API](https://docs.oracle.com/en-us/iaas/Content/Billing/Tasks/signingup_topic-Estimating_Costs.htm) · [Treasury XML](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed) · [OpenRouter models](https://openrouter.ai/api/v1/models). The Oracle parser has fixture coverage. The initial live run returned HTTP 403, so no live Oracle observation was adopted.

Check date and unit changes, zeros, scope changes and outliers manually. A 25% price move or 50 basis point daily yield move escalates review. These are editorial thresholds. For all other listings use their source-specific review dates. Analysts review expired offers and scenario assumptions manually. Require an independent reproduction for sign reversals or material changes to relative rankings. Track false alerts and missed changes.

## Model boundaries

A 36-month nominal, pre-tax project begins when equipment is ordered. Fixed costs and idle electricity accrue while commissioning. Operating revenue applies to sold hours only. Repricing follows operating anniversaries, including for managed products. Debt amortizes monthly from purchase. Depreciation runs from commissioning to the end of month 36. Resale occurs once at the modeled book value. Software development is expensed when funded. The full-fleet comparison assumes all nodes can switch at launch. Wholesale revenue then stops across the fleet. For a partial migration, check each contract’s release date and remove wholesale revenue only on nodes that move. Total cost excludes interest, includes software and reduces cost by resale. Project NPV discounts unlevered cash at the effective annual hurdle. Scenario results exclude taxes, working capital, defaults, exit costs, build delays beyond the parameter, and measured network performance differences. This model is for education and investigation.
