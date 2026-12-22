# Should we build it?

**Decision record proposed for [issue 4](https://github.com/afewell-hh/neocloud-economics/issues/4) · December 22, 2026**

Try one month, eight operators and a small number of reusable calculations. Keep the current release available. Cap the experiment at 20 human hours plus existing agent capacity, with no new subscriptions, paid feeds or standing backend. Reduce scope if the cap binds. Recruiting, permissions and access to real decisions are dependencies. The pilot has not started.

## What the reviews changed

| Challenge | Decision |
|---|---|
| The operator reviewer and [Claude's contract review](https://github.com/afewell-hh/neocloud-economics/issues/2#issuecomment-7944452588) favor a price floor. Confidential terms may make a public reference too generic. | Let people test their own terms privately. Separate a build decision from the marginal use of spare capacity. Ask whether readers actually reuse the result. |
| The editor favors a weekly publication. Claude expects a quarterly decision. | Test a short dated briefing against a reusable comparison sheet. A return on the next quote may be more valuable than weekly traffic. |
| The systems reviewer warns that optimizing a single bid misses the economy. | Begin with two-sided cash schedules. Use one concept across colocation, equipment finance and GPU contracts. Keep the cost directory accessible independently. |
| The methods reviewer and [Claude's benchmark review](https://github.com/afewell-hh/neocloud-economics/issues/3#issuecomment-7944454761) question changing sellers and incomplete history. | Make exclusions, missing periods and revisions first-class outputs. Test history before buying feeds. No token-to-GPU revenue inference without measured workloads. |
| The technical and product views disagree on the value of fabric comparisons. | Publish acceptance-price tradeoffs symmetrically. Require measured application results before claiming performance or a revenue premium. |

Four role-specific agent reviews and two separate Claude issue runs informed this proposal. They share context or model families and do not count as independent market observations, human interviews or financial sign-off. The two Claude reviews were based on repository reading. We checked their arithmetic and implementation claims separately.

**Where the reviews were wrong or incomplete**

- Claude's rough contract example used a hypothetical network allowance and peak power. Its undiscounted figure answers a different question from an investor's required rate. Use the [reproducible full model](issue-zero.md) and give both cash and return tests. All nine current default cases pass the cash and capacity flag while producing negative project NPV and negative profit.
- The watcher already differentiates source failures from unchanged results. The gap is longitudinal. [The observation job](../../.github/workflows/observe.yml) retains artifacts for 30 days. [The watcher](../../scripts/watch.js) compares router prices to the release and [the monitor](../../scripts/monitor.js) compares Oracle with a dated reference. Treasury also has a previous-observation comparison. The repository has no durable daily panel. A historical feed must distinguish these baselines.
- A public history file is publication. Start with rights-cleared fields and explicit review. A small fraction of successful event predictions, without a no-news baseline or controls for dependence, cannot validate a forecasting method.

## One bounded change at a time

**First live rehearsal.** On December 22, [EIA's calendar](https://www.eia.gov/electricity/monthly/) listed December 23, 2026 for the next release. If available, capture the new month and any revision to September separately. Otherwise use the next release or a dated archive. Lock the original power profile and the illustrative $14.50 premium before the check. Record the period, publication time if available, first check, source link, updated threshold and whether the preferred offer changed. An unchanged decision is a valid result. A missing release is a gap. No automatic publication.

| Window and owner | Work to commission after approval | Acceptance evidence |
|---|---|---|
| Week 1 · data steward and independent reviewer | **P1. Preserve history.** One monthly EIA series pair with a release calendar, archived reference cells, a rights record, and fixtures for a normal check, a repeated change, an unavailable source, missed run and revision. Check whether earlier first releases can be recovered. | Replay two cutoffs with different permitted knowledge. The old edition is identical after a correction. The same difference on two checks creates one change. A failure cannot refresh the date. |
| Week 1 · editor | **P2. Test a paper edition.** Use [three short examples](issue-zero.md) with four readers before designing a new homepage. | Record what each reader thinks is an observed price, a scenario, or an open question. Remove any claim likely to be misread before expanding. |
| Week 2 · model author and independent reviewer | **P3. Separate the profile from the economics.** Reproduce the power/rent threshold with just a meter load and contract. Reconcile the three-party ledger below. Keep the B300 release pinned. | Vary metered load with fixed billing, then billing with fixed load. Check a zero rate, bundled electricity, deposits and credits. Preserve the nine original outcomes. |
| Weeks 2–3 · publisher and operator reviewer | **P4. Compare two presentations.** Build one static mobile brief and a desktop comparison with source drill-down, corrections, a previous edition and a printable memo. Keep private inputs out of URLs. | Screen-reader labels, keyboard navigation, narrow phone and desktop checks. Eight readers including the first four, with comparable unseen cases, can use both formats. Log unaided attempts separately. |
| Week 4 · owner | **P5. Decide.** Inspect return behavior, errors, source coverage and cost. Release only through an explicit owner decision. | Record pass, narrow, revise or stop with counts, time and counterevidence. Decide whether a second data family earns the next ticket. |

P1 and the paper test can proceed independently. Wait for both before building the comparison. Use a short weekly check for *material* updates. A no-change entry is valid. Never fabricate a new observation to sustain a schedule.

## A small test of the twin

Use a synthetic buyer, operator and facility. The buyer commits to 100,000 GPU-hours per quarter at $2 per hour and prepays the fourth quarter at signing. The operator advances $300,000 against the last two quarterly hosting invoices of $150,000 each. Facility charges begin one month before customer acceptance, at an additional $50,000 for that month. The four quarters of service shift together. Ignore other expenses and assume simultaneous settlement at each date.

| Cash flows, thousands of USD | Buyer | Operator | Facility | Cumulative operator cash from zero | Remaining buyer / facility credits¹ |
|---|---:|---:|---:|---:|---:|
| Signing | −200 | −100 | +300 | −100 | 200 / 300 |
| Month 1, reserved and idle | 0 | −50 | +50 | −150 | 200 / 300 |
| Month 4 | −200 | +50 | +150 | −100 | 200 / 300 |
| Month 7 | −200 | +50 | +150 | −50 | 200 / 300 |
| Month 10 | −200 | +200 | 0 | +150 | 200 / 150 |
| Month 13 | 0 | 0 | 0 | +150 | 0 / 0 |

¹ The first balance is credit owed to the buyer. The second is credit owed by the facility to the operator. Each cash row must sum to zero and each advance must be applied once. Store the individual mirrored transfers behind the net columns. A one-month slip raises peak funding need from $100,000 to $150,000. The operator ends $150,000 ahead on these flows alone, before equipment, payroll and other costs.

Arithmetic is only the first test. With permission, freeze a meter or invoice prediction and scope before an operator independently compares it with a later reading. Record absolute error, missing terms and whether the decision changed. Keep private evidence off the site. Without an independent outcome, label the twin unvalidated even if the publication passes the demand test.

## How we test demand

Recruit eight people across at least four organizations with recent procurement, finance or infrastructure responsibility. Prefer some with no project affiliation. Ask for decisions and redacted outcomes only. Avoid collecting quotes or personal details in public tickets. No outreach is part of this proposal.

Alternate which format comes first. Give participants equivalent unseen cases. Compare their usual tool with the prototype, record time, correct units, the first ineligible input and what they would ask the supplier. Check 30 days after first exposure for actual reuse, separating prompted and unsolicited visits. A later participant's follow-up can extend past week four. Keep the decision provisional until every participant has the same window.

- **Continue** if six of eight can find and explain the threshold and exclude the bad comparison unassisted in three minutes, three return voluntarily with a second decision, two document a use in a real meeting or bid, and each new edition takes under three editor-hours. Compare against the incumbent on accuracy and time. Require at least equal accuracy and a measurable gain in time or reuse.
- **Narrow** if readers keep the memo but ignore the feed. Prioritize event-triggered comparisons. If readers use the source directory alone, test that product separately.
- **Stop expanding** with fewer than two repeat uses after two revisions, a persistent material interpretation error, or missing rights for a critical input. If the sample is incomplete or results are mixed, report inconclusive and hold expansion. Eight readers are directional evidence. Do not report population confidence.

## Operational handoff

Each ticket gets a decision question, allowed paths, output, invariant, time budget and named reviewer. A second reviewer reconstructs the result from units and inputs before looking at the explanation. Prefer a different model family and seek a domain reviewer for material claims. Log disagreements, conflicts and unresolved evidence. Automated PR review is an additional check. The owner approves evidence promotion, merges and publication separately.

For every edition, run tests, build, compare the nine baseline outcomes, replay the prior release and check rights and source links. Record the latest successful observation and the first publication date separately. Quarantine a bad update, keep the dated prior edition accessible where rights allow, publish a correction and rerun affected comparisons. Never substitute an agent's confidence for missing evidence.

After the pilot, prioritize the next cost family by the number of real decisions it could change, the cost of maintaining it, and available permission. Extend the history before forecasting. Start the [tracked news desk](research.md) only when there is an editor responsible for closing open claims. Defer new repositories until [the split criteria](README.md) hold.
