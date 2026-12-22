# Research and publication rules to test

**Proposal · December 22, 2026** · [Strategy](README.md) · [Pilot](pilot.md)

The existing [economic standard](../../STANDARD.md) governs the current release. These are proposed additions for a wider publication. Pilot thresholds are editorial choices open to revision, with a dated explanation. Statistical claims require more evidence than passing a checklist.

## 1. Choose the correct kind of number

| Output | Example | Publication rule |
|---|---|---|
| External reference | A government electricity series | Use the responsible publisher, period and revision. Mirrors add no independent evidence. |
| Market comparison | Matched on-demand offers | Preserve offer type and scope. A listing never becomes a transaction through averaging. |
| Derived measure | Power savings expressed as affordable rent | Join differently dimensioned inputs by a public formula. Identify each observation, assumption and source family. |
| Conditional model | Minimum starting price for a project return | Publish inputs, exclusions, sensitivity and an independently reproducible test. |
| Prediction | Next published electricity spread | Freeze inputs and target in advance. Publish performance against simple baselines, including misses. |

**Example of a withheld statistic.** [Runpod](https://www.runpod.io/articles/guides/nvidia-b300) distinguishes on-demand pods from reserved multi-node inquiries. [AWS](https://aws.amazon.com/ec2/capacityblocks/pricing/) lists Capacity Blocks for specific instances and regions. A per-GPU conversion does not remove contract differences. Neither establishes a 32-node operator's wholesale proceeds. Show a comparison of terms, a link and the missing evidence. No average. The snapshot's $7 reference is a vendor model.

## 2. Pay upstream publishers back with attention

Give every source a direct article or dataset link, publisher, effective date, access date and a reason to read the original. Carry credit into charts, print views and permitted exports. Link licensed reporting at the claim it informs. Publish original analysis. Invite corrections, supplier-submitted scope sheets and opt-in feeds. Track corrected observations and referral clicks only in aggregate if enabled. Sponsors cannot buy inclusion, weighting or vetoes. Disclose affiliations and seek an independent second source where a party sells the outcome.

Before integrating a source, record owner, terms URL, check date, expiration, allowed frequency, attribution and separate rights for retrieval, retention, transformation, display, download, redistribution and AI use. Treat unverified rights as link-only for that activity. Recheck at license, ownership or terms changes. A public Git history is durable publication, including CI logs and artifacts. Never ingest private quotes, restricted payloads or private user scenarios there.

| Candidate | Proposed first use | Boundary |
|---|---|---|
| [EIA](https://www.eia.gov/about/copyrights_reuse.php) | Attributed monthly industrial averages, preserving vintage | Agency-produced data only. Geography and sector are proxies. |
| [Treasury](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed) | Test daily history and holiday gaps | Display as financing context after source review. No automatic mapping to loan rates. |
| [Artificial Analysis](https://artificialanalysis.ai/data-api) and [Ornn](https://data.ornn.com/terms) | Direct outbound links | Check redistribution rights for Artificial Analysis. Exclude Ornn data from calculations and publication without written rights. |
| [SemiAnalysis](https://semianalysis.com/ai-cloud-tco-model/), specialist reporting and interviews | Direct readers to the specific reporting | Record an original question and look for confirmatory primary evidence. No mirrored articles or paywalled inputs. |
| First-party cloud catalogs, OpenRouter and supplier feeds | Audit scope, terms and origin first | Existing monitors do not establish syndication rights. No new public history or feed until cleared. |

For permitted live information use scheduled ingestion, a visible freshness limit and a last-success time. Show stale or unavailable states explicitly. Never silently refresh the approved scenario. An authorized feed may link to a live source when embedding is unavailable.

## 3. Preserve what could actually be known

Keep six related records with stable identifiers. Start with versioned files and validators.

- **Source** — publisher, underlying seller and inventory owner, syndication family, permissions and conflicts.
- **Check** — expected run, actual retrieval time in UTC, adapter version, result, failure reason and last successful check. Reconcile missed runs against the expected calendar.
- **Observation** — raw and normalized units and values where permitted, currency, denominator, product, geography, quantity, term, payment schedule, availability, inclusions, class, effective period, first published, first seen, approved time, revision parent and source locator. Unknown dates stay unknown.
- **Series** — inclusion rules, seller panel, unit conversion, aggregation method, freshness, minimum evidence, revision policy and exclusions with reasons.
- **Scenario** — immutable baseline, physical profile, obligations, override values, payment dates, assumptions, sensitivities and model revision. Never silently overwrite observed values.
- **Edition** — cutoff, included observation IDs, dataset and code digests, exclusions, results, attribution, reviewers and correction links. Pin data, contract and code independently.

A successful check can confirm an old price. It does not change that price's effective date. Preserve separate differences **from the last comparable check** and **from the approved edition**. A quote of 8 followed by 9 and 9 against an approved 8 creates one movement, two deviations and three observations. A timeout is a fourth check with a null value. A missing run is distinct from that timeout. Do not forward-fill either as new evidence.

Publish corrections as linked replacements. Replay an edition using only facts visible and approved by its cutoff. A corrected view shows its new vintage explicitly. An “as originally known” backtest requires archived vintages or dated records of actual availability. See [the St. Louis Fed's real-time periods](https://fred.stlouisfed.org/docs/api/fred/realtime_period.html). Record stale and retracted claims beside old results. On a rights lapse stop distribution and reassess archive permissions.

## 4. Defend every comparison

Define a cohort before collecting prices. Freeze accelerator and memory, quantity, location, network, delivery window, support and uptime, contract length, buyer type, billing increment, currency, fees, egress, discount basis and payment timing. Keep retail, spot, committed, prepaid and realized wholesale series distinct. Split unavailable listings from currently procurable inventory. Require one preselected comparable observation per independent originating seller. A reseller and its upstream supplier count once. Quarantine unknown origins and duplicate offers until resolved.

- **Level** — For at least three independent valid sellers and at least 80% of a preregistered eligible panel, report an equal-seller median, range, date, count, coverage and exclusions. Otherwise suppress the aggregate. A small panel describes that panel only.
- **Change** — Match identical offers across both dates. Require at least three pairs and at least 80% retention against each date's eligible observed sellers, plus the level gate at both dates. For positive prices use the geometric mean of paired current/prior ratios minus one. Label this series separately from changes in the cross-sectional median. Show entrants and exits. Start a new series for material quality or contract changes. See [BLS quality adjustment](https://www.bls.gov/ppi/quality-adjustment/).
- **Failure fixture** — If sellers at $6, $8 and $10 become $6 and $8, a naive median falls from $8 to $7. Both retained offers are unchanged. The proposed publication suppresses both the new level and the movement. Document why. Never relax the rule to fill a chart.

Withhold the paired change if any matched price at either date is zero or negative. Never remove that pair silently. Test $6, $8, $10 becoming $6, $8, $0. Confirm promotional terms and units before deciding whether the offer still belongs in the level.

For operating models distinguish reserved, available, billed and productive hours, plus metered power. A take-or-pay customer may pay for idle time. Check peak power against contracted IT capacity, and reconcile invoices and credits on both sides. Display capital feasibility, liquidity, operating contribution, profit and project NPV separately. Before a service comparison require a common successful workload, latency and quality target, throughput, failed requests, cache mix and input/output prices.

## 5. Score the forecast against a baseline

First candidate for a shadow experiment is the **next first-published Nevada minus Texas industrial electricity spread**, in cents per kWh. Set the cutoff after each EIA release. Predict the next observed period's first printing, regardless of later revisions. Use a frozen simple candidate, the last spread plus the median same-season monthly change over the preceding five complete years. Use training-only errors to form an 80% interval. Compare with the latest value and the same month one year earlier on identical dates. Never fill unavailable vintages with today's revised series.

Allow roughly ten years of dated vintages for training, calibration and evaluation. First assemble five past instances of each month-to-month transition. Then collect at least 24 earlier [rolling-origin](https://otexts.com/fpptr/tscv.html) errors per method on common dates before evaluating any intervals. For each method separately, add the nearest-rank 10th and 90th percentiles of its calibration errors (actual minus predicted) to its point prediction. Freeze those offsets before the holdout. If vintages or history are missing, publish the gap and keep the forecast private.

Require 36 eligible monthly holdouts, report missing windows, and test whether mean absolute error improves at least 10% against both baselines. Require 70–90% empirical coverage and better interval scores than baseline intervals constructed the same way. Score width plus ten times the distance outside the interval. Report paired uncertainty with time blocks and sensitivity to block length. Withhold superiority claims when uncertainty includes no improvement. Freeze a prospective test for another 12 releases before public promotion. Suspend if the advantage disappears. These gates favor restraint, with no guarantee that a model will pass.

Report errors in decision units as well. A one-cent spread error means about $4,500 a month at 616.5 kW and 730 hours. If a forecast never improves a real choice, keep the history and drop the prediction.

## 6. Put news on the record

Score evidence maturity, exposure and testability separately, each from 0 to 2. A claim, a documented term and independently measured delivery earn progressively stronger evidence. A vague topic, an affected input and a quantified sensitivity earn progressively stronger exposure. An untestable statement, a named outcome and a dated comparison earn progressively stronger testability. **Never sum these into a probability.** Require at least one point on every dimension and two on testability for the tracked desk. Other stories may merit a direct reading link.

For example, link a new accelerator cost claim to the original announcement and the best independent analysis. Log who said what, availability, affected service, counterevidence, current baseline, precise workload, direction, horizon and comparison hardware before scoring. A launch, shipment, validated benchmark and customer invoice are different events. Group coverage of one announcement under one event ID. A claim alone never edits a cost line.

At 30 and 90 days report whether matched hardware was available, what independent measurements found, what remained missing, and any overlapping shocks. Keep unresolved cases and misses visible. Test news features against the identical forecast without them on unseen time periods. Label associations as such. A causal claim needs a defensible counterfactual and confounder review. Even short windows can overlap other news, as [this Boston Fed study](https://www.bostonfed.org/publications/research-department-working-paper/2013/not-so-fast-high-frequency-financial-data-for-macroeconomic-event-studies.aspx) illustrates.
