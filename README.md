# NeoCloud Economics

NeoCloud Economics provides web-based business intelligence tools for GPU cloud operators. Compare infrastructure costs, forecast monthly cash flow and evaluate wholesale and managed services. The open-format catalog and financial model run locally without API keys.

**Research preview.** Snapshot 2026-12-21.1 contains 57 inputs, including 36 scenario assumptions, plus 20 source records. No 32-node purchase or wholesale transaction has been verified. Never promote modeled discounts to observed prices.

**[Electricity history pilot](history/eia/README.md)** · Compare 13 EIA releases, replay a revised month, or generate a local SQLite database. These observations are separate from the published simulator.

**[Find or claim work](CONTRIBUTING.md)** · [Choose a specialist](docs/agents/README.md) · [Open intake](https://github.com/afewell-hh/neocloud-economics/issues/new?template=work.yml) · [Current issues](https://github.com/afewell-hh/neocloud-economics/issues)

## Start locally

Use Node.js 22.13 or later. There are no packages to install.

```sh
node --test
node scripts/build.js
node scripts/impact.js
```

To compare a wholesale rate with each cost per billed hour, run `node scripts/rental-cost.js --fabric sx --rate 6 --fill 60` from the repository root. It prints a read-only Markdown report. `--fabric` takes `sx` (default), `ib` or `oc`. `--rate` is USD per GPU-hour before concessions. `--fill` and optional `--resale` are percentages.

To ask when the same fleet should stay wholesale, license a managed service or build one, run `node scripts/service-choice.js --fabric sx --rate 9 --fill 75`. It is read-only and defaults to Spectrum-X with the decision at the close of the first selling month. `--rate` is the managed base USD per billed GPU-hour before operating-age decay and `--fill` is the managed share billed, in percent. The report shows each path's launch month, fees, project NPV and incremental NPV, and the rate or fill at which a managed path matches wholesale or reaches zero project NPV. It is a comparison, not an investment recommendation.

Open `dist/index.html`. Try changing reserved IT capacity from 1,000 to 600 kW. Compare the three networks on the same wholesale terms, commission a cluster and decide whether to license or build managed services after first rent. Inspect the ledger and export your scenario before resetting it.

## Replay private market checks

Use a full Git checkout, Node, GitHub CLI with Actions read access and `unzip`. Select completed runs from [Review market evidence](https://github.com/afewell-hh/neocloud-economics/actions/workflows/observe.yml), including failures. Before the 30-day archives expire, run these commands from the repository root. Replace the example IDs and dates for a later batch.

```sh
folder="$HOME/Documents/NeoCloud-Economics/market-review"
(umask 077 && mkdir -p "$folder")
gh run list --workflow observe.yml --branch main --limit 60
node scripts/history/market.js capture "$folder" 51155359370 51421105811 51536309629
node scripts/history/market.js report "$folder" 2026-12-22 2026-12-23
```

To recover everything in a window without choosing run IDs, fetch main first so each run's commit is present (`git fetch origin main`), then sync by run **creation** date. The dates are explicit, inclusive UTC days, at most 30. Report dates are a different thing: they are UTC evidence cutoffs, so a later report can cover fewer or more days than the sync.

```sh
git fetch origin main
node scripts/history/market.js sync "$folder" 2026-12-20 2026-12-24   # runs created 20–24 Dec
node scripts/history/market.js report "$folder" 2026-12-22 2026-12-23 # evidence cutoff 23 Dec
```

Sync lists observe.yml runs on main (read-only `gh api`) by **creation** date, in UTC days, and imports each completed success or failure through the same checks as capture. Before writing it also requires the receipt's run ID, trigger, commit and conclusion to match the listing, and rejects reruns. Pending runs are deferred, cancelled or skipped runs have no evidence, and a failed collector with a verified artifact is saved and labelled. Anything unverifiable (expired or missing artifact, rerun, mismatch, missing commit, conflicting file) prints `IMPORT FAILED` with a fixed reason, never raw error text, and exits 1; other runs still import. A bad listing writes nothing. Repeating the command is safe. Limitations: creation dates differ from the report's evidence cutoff, a day without a scheduled run is a gap in the list rather than proof of an outage, and existing local files are compared, not re-verified against GitHub. Output holds IDs, dates, states and counts, no prices.

Capture verifies each selected main-branch run, its artifact digest and the catalog at that commit. A failed run can still contain useful observations. Reruns, expired or missing evidence, and conflicts require review. Keep the private directory outside Git. Identical deliveries leave the file intact. Files saved before an error remain available. Each receipt holds provenance, Treasury dates and changes, source statuses and failure reasons. It omits commercial amounts. Retain the receipts locally for research only.

Report works offline. It groups checks by UTC retrieval day and excludes artifacts created after the last requested UTC day. A repeat marks a Treasury observation already present in the local history. The basis-point columns compare that observation with the preceding publication and with the release, respectively. Router coverage counts individual pricing fields, not independent suppliers. A missing record can also mean an incomplete import. Compare against the run list before concluding a scheduled run was missed. Manual checks do not establish scheduled delivery. Collection grants no approval and changes no release dates.

## Update one reference

1. Run `node scripts/watch.js`. The runner writes a local `events.json`. The observation workflow runs daily at 13:23 UTC, on manual dispatch and on the external event types defined in [observe.yml](.github/workflows/observe.yml). External events only request fresh checks. Their supplied prices never enter the model.
2. Verify a candidate against the [economic standard](STANDARD.md). Compare physical and commercial scope. Record any review gap and update the methodology alongside the evidence.
3. Copy the current JSON to a new dated file in `economy/releases`. Change its version, asOf, observed dates and affected rows. Leave earlier files intact. Set `economy/CURRENT` to the new identifier and run the three commands above. Compare impact against the base revision.
4. Open a pull request. Obtain independent review on the exact revision. After acceptance, consumers can opt in. To roll back, change CURRENT to a prior valid release.

### Distribution

The build produces a static `index.html`, a `release.json` pointer, a `model.js` file and versioned catalog JSON. A consuming repository should pin the snapshot and Git revision, verify the model's SHA-256 against the manifest, and save both with the scenario. Keep old snapshots available. No request-time dependency on a changing market feed.

For GitHub Pages choose GitHub Actions as the publishing source, review the site's audience, then manually run **Publish approved research** on main. Distribution includes only dist. A private source repository does not guarantee a private Pages audience. The private ChatGPT Site is a separate preview. No automatic deployment to that preview occurs on push.

## First research ticket

Source two independent, comparable 32-node HGX B300 quotations with matching service scope. Record host adapters, support, lead time, delivery, supplier independence, currency and term. Obtain a separate take-or-pay wholesale offer before modeling discounts as observed. Keep commercial documents and any customer-identifying terms outside Git. Report the change in the three-year decision for each offer.
