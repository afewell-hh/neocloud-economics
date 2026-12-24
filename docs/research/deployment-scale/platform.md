# NeoCloud Economics as the reference for an AI infrastructure economy

**Design proposal · 23 December 2026 · review draft**
[Compare deployment sizes](README.md) · [Current strategy proposal](https://github.com/afewell-hh/neocloud-economics/issues/4)

## One promise to the reader

**For a given fleet, contract and date, what would change my decision, and what would I need to verify before acting?** Give a useful answer in one screen. Let a reader reconstruct it down to a meter reading, contract term, dated listing or clearly identified assumption. Preserve the answer they could have reached last year.

Economics is an independent research publication. Its readers can use it without a game account. Its durable output is a set of reproducible economic findings, versioned data and tested models. Every current page, formula and default is open to replacement. Preserve historical editions and the ability to explain a change.

Take two design cues. [Artificial Analysis](https://artificialanalysis.ai/methodology) defines the conditions and units behind price and performance comparisons. [SemiAnalysis](https://semianalysis.com/ai-cloud-tco-model/) describes the breadth of ownership economics worth covering. Treat both as reference points. Neither establishes the completeness or accuracy of our model.

## The unit of analysis

Keep observations at their native unit. Bind a dated architecture to quantities, then apply commercial terms to the relevant order, facility, site or contract. Record shared fixed costs, per-device costs, capacity steps, utilization charges and volume discounts independently. Add the actual allocation basis, effective dates, unsupported sizes and exclusions. A reference profile can be replicated only when interconnect, power, support and workload constraints permit it.

Use [the deployment comparison](README.md) to see two hardware families with different steps. Preserve 32 nodes as one reproducible case. A consumer can choose it as a starting configuration without imposing a minimum on the reference library.

## One service decision

The [service example](decision.png) embeds the [released catalog](https://github.com/afewell-hh/neocloud-economics/blob/92202cd5c2e5fc4c6c5b70b99ad0fbe3719cfae9/economy/releases/2026-12-21.1.json) and [monthly model](https://github.com/afewell-hh/neocloud-economics/blob/92202cd5c2e5fc4c6c5b70b99ad0fbe3719cfae9/economy/model.js) unchanged. Start with 32 eight-GPU servers, Spectrum-X, $25M equity, no debt and 36 months. Decide at the close of month three. The licensed platform goes live in month six and the in-house service in month ten.

| Share of managed hours sold at an initial $9 | Wholesale NPV | License NPV | Build NPV | Build less wholesale |
|---|---:|---:|---:|---:|
| 75% | −$8.07M | −$6.46M | −$5.59M | +$2.48M |
| 65% | −$8.07M | −$10.27M | −$8.79M | −$0.72M |

With other assumptions fixed the two paths cross around 67.2% sold by linear interpolation between the modeled endpoints. This is a relative threshold. Every path above misses the 12% hurdle. The model presumes purchase in all paths. A new investor also needs a defer or decline option. An operator with an existing fleet needs incremental cash flows from today, with sunk costs excluded and alternative uses priced.

**First research priority** is how much capacity can actually be sold under comparable terms at that realized rate. There is no source attached to managed demand. A posted price does not verify realized revenue. Test price and demand together, including ramp and churn. Avoid presenting an hourly rental as inference revenue. Require comparable workload, quality, concurrency, input and output mix, latency target, measured throughput, uptime and serving overhead before ranking endpoints.

## How the twin fits together

| Owner | Durable output | Boundary |
|---|---|---|
| Economics | Observations, peer groups, contracts, reference scenarios, models, release notes and corrections | Owns economic meaning, evidence and uncertainty. Editorial review gates publication. |
| Technical domain teams | Versioned hardware configurations, constraints, workload and performance measurements with reproducible protocols | Identify physical topology, redundancy, bottlenecks and the conditions measured. No automatic price uplift. |
| Tycoon | Scenario saves, player choices, treasury, progression and optional difficulty rules | Pins a reference edition. Keeps starting capital, game incentives and fictional events distinct from estimates. |
| Engineering education | Lab tasks, environment versions, skill assessments and signed-off results | Can change a learner's sandbox readiness and measured capacity. Generalizing a result requires separate review. |

Start with files. A consumer pins the release ID and content digest, model revision, scenario schema and unit versions, knowledge cutoff, regional and contract scope, local overrides, and any randomness seed. Record resulting ledger and provenance links. Replaying the same manifest must reproduce the same result. A correction yields a new edition and a visible difference report. Existing saves can opt in. Do not rewrite decisions, past balances or scores.

For example, an executive can compare reserving 256 GPUs to selling a managed product. An engineer can configure a 32-node environment and demonstrate storage throughput or fabric failover under a named workload. A failed test can delay acceptance in that simulation. Contract rules determine whether the operator still gets paid, incurs credits, or pays for idle hosting. A lab score alone never changes reference costs.

## What to model next

Separate installed capacity, usable capacity, reserved hours, billable hours, actual load, useful work, invoicing and cash settlement. Map the buyer's payment to the operator's receipt, then to hosting, suppliers, lenders and staff. Record obligations and service delivery separately from money. Support mixed allocation with explicit capacity limits before promising that a fleet can serve multiple businesses. Allocate shared costs once. Include an unallocated balance. Model stranded capacity, redundancy, deployment delays and service guarantees.

The current model uses one share for billing and power. [Run the isolated example](ledger-check.mjs) with `node docs/research/deployment-scale/ledger-check.mjs --detail`. It checks the [pilot's](https://github.com/afewell-hh/neocloud-economics/blob/main/docs/strategy/pilot.md) three-party cash transfers and advances. A one-month slip raises peak funding from $100k to $150k. Separately, dropping sold share from 75% to 65% changes a synthetic month's receipts by $168,192 at fixed power. Dropping meter load by 100 kW changes energy cost by $7,300 at fixed sales at $0.10/kWh. These tests verify arithmetic on invented terms. Real contract validation and independent review remain open.

## A reference library that can grow

Maintain the following records independently. Generate search pages and historical comparisons from them.

| Record | Fields that matter |
|---|---|
| Driver | Stable ID, definition, dimension, units, currency, geography, comparable contract terms, applicable quantity, inclusions, exclusions, owner, dependencies, review trigger and freshness limit |
| Source | Origin and syndication group, permitted use, retention rights, extraction procedure, expected schedule, reviewer and fallback |
| Observation | Series and event IDs, value or gap, applicable period, publication date, first seen, captured and checked times, source locator, quality and superseded record |
| Estimate or assumption | Method, evidence status, assumptions, range, correlations, sensitivity, valid scope, expiry and what evidence would replace it |
| Calculation | Versioned formula, input IDs, conversions, allocation rule, tests, eligible comparisons and known exclusions |
| Release | Immutable manifest, evidence cutoff, review receipt, coverage and changes, downstream impacts, public correction links |

Start coverage with compute and spares, fabrics and optics, storage and data movement, power and cooling, facilities and construction, platform licenses, staff and support, sales and service delivery, financing, taxes, insurance and end of life. Then reconcile three statements, working capital and downside liquidity. For every line have an explicit treatment for bundled, incremental, shared, unavailable and inapplicable costs. Check for double counting across hosting, power, software, warranty and labor.

### Maintenance by source and exposure

- **Collect once per source family.** Follow listing changes and expiry, monthly utility releases and revisions, equipment launches and quotes, wage survey editions and financing resets. Recheck assumptions at decision reviews or after relevant new evidence. Select intervals from observed change rates, rights, exposure and cost. A scheduled check is not a new observation.
- **Record history.** Append permitted observations and revisions. Keep effective time separate from when evidence became available. Preserve as-known and latest-corrected views. A failed check creates a gap, never a refreshed value. Durable history needs an explicit retention decision beyond transient workflow artifacts.
- **Route exceptions.** Deduplicate event retries, normalize units, test comparability and recompute only affected conclusions from versioned dependencies. Aggregate uneventful updates into one review batch. Escalate reversals, stale high-impact inputs, coverage loss and broken ingestion. Apply the existing [economic standard](https://github.com/afewell-hh/neocloud-economics/blob/main/STANDARD.md). Never auto-publish a candidate.
- **Measure trust.** For each decision show the share of modeled spend covered by current comparable evidence, the top uncertainties by plausible dollar swing and unpriced exclusions. Report revenue uncertainty separately. Freeze predictions before new evidence arrives, evaluate errors and interval coverage on later periods, and compare against carrying the previous observation forward. Record misses, sample size, correlated sources and revisions. Do not call an unmeasured range a confidence interval.

## Operating plan

Use GitHub issues and a single ordered list under each outcome. Assign a planning steward when competing work needs triage. The steward's deliverable is a short, accurate queue and resolved collisions. They do not approve their own research. A data specialist establishes comparability, a modeler shows the calculation, an independent reader tries to disprove it, and the owner decides whether to publish. One person can fill several non-conflicting roles. Reserve extra reviewers for material claims and hard disagreements. No standing team, new subscription or automated dispatch required.

1. **Reconcile current work.** Verify [electricity handoff #8](https://github.com/afewell-hh/neocloud-economics/issues/8) against [PR #9](https://github.com/afewell-hh/neocloud-economics/pull/9). Preserve any missing release as a gap. Use the existing history pilot as the first source family. Index the findings in #2 and #3 under #4 if adopted.
2. **Run the paper test first.** The [proposed paper test](../../strategy/pilot.md) fits the proposed four-reader check. Keep this local prototype out of the first unaided attempt. No live redesign is implied. Keep the existing proposed pilot limits of eight readers and 20 human hours across four weeks if approved.
3. **Validate the economic model.** Independently reconstruct the separate billing, power and credit examples. Test against a permitted meter or invoice on a later period. Keep real data separate from synthetic calculations. Only then consider an opt-in successor model and consumer replay tests.
4. **Choose what scales.** Inspect repeated decision use, misunderstanding of evidence, unresolved dollar exposure, stale high-impact series, human review hours and corrections. Track duplicate starts, blocked handoffs, rework and subscription consumption per accepted result. Compare a single owner plus independent review against additional specialization on comparable work. Keep extra coordination only if it reduces errors or human effort enough to justify the cost.

Use [GitHub Projects views](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/best-practices-for-projects) when multiple active parents or repositories need a combined view. Avoid a ticket per price, a board per dataset or a meeting per refresh. Reuse the workflow in other repositories after testing a fresh agent's ability to find and safely continue work here.
