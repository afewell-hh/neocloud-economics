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

To compare wholesale receipts with costs, run `node scripts/rental-cost.js --fabric sx --rate 8 --fill 85` from the repository root. It prints a read-only Markdown report. `--fabric` takes `sx` (default), `ib` or `oc`. `--fill` is the percentage of online GPU-hours billed. Optional `--resale` is the percentage of net server cost recovered at the end of the forecast.

Use the **gross wholesale rate** in USD per billed GPU-hour for `--rate`. In this example, the catalog's 10% concession reduces $8.00 to $7.20 at launch. Entering $7.20 would apply the concession again and give $6.48.

Only `--fabric`, `--rate`, `--fill` and `--resale` can change in this report. Check that the remaining catalog assumptions, including the concession and annual repricing, match your simulation. To model a net quote directly in the simulator, set the wholesale concession to 0%. Look for **Wholesale channel discount** or **Wholesale concession** under Revenue.

If you repeat a flag, the last value applies. The CLI reads plain decimals at JavaScript `Number` precision, so distinct decimal strings can produce the same input.

In Node.js, call `require('./scripts/rental-cost').analyze({fabric:'sx', rate:8, fill:85})`. Pass a plain object with only the fields `fabric`, `rate`, `fill` and `resale`. Use a string for the fabric and numbers for the other fields. Omitted or `undefined` fields use defaults. Both interfaces reject unknown options. The report cannot load a deployment profile or change the server count or price.

The launch rate covers the first 12 operating months. The report divides total receipts by billed GPU-hours to show the average across all operating months, including later price changes. At zero fill the report shows the scheduled rate and marks the average as unavailable.

To repeat a rental forecast, copy the command under **Reproduce this scenario**. It includes all four inputs at model precision. Retyping a rounded rate can change receipts. Save the source revision (`git rev-parse HEAD`) and Node.js version (`node --version`) with the report. Run the command from the repository root using the same revision, runtime and catalog version. The command uses the active catalog and cannot select a historical version.

To ask when the same fleet should stay wholesale, license a managed service or build one, run `node scripts/service-choice.js --fabric sx --rate 9 --fill 75`. It is read-only and defaults to Spectrum-X with the decision at the close of the first selling month. `--rate` is the managed base USD per billed GPU-hour before operating-age decay and `--fill` is the managed share billed, in percent. The report shows each path's launch month, fees, project NPV and incremental NPV, and the rate or fill at which a managed path matches wholesale or reaches zero project NPV. It is a comparison, not an investment recommendation.

Open `dist/index.html`. Try changing reserved IT capacity from 1,000 to 600 kW. Compare the three networks on the same wholesale terms, commission a cluster and decide whether to license or build managed services after first rent. Inspect the ledger and export your scenario before resetting it.

## Reopen an archived Services decision

In **Services → Saved in other editions**, match the electricity region, month, publication date, status and price. These labels describe the saved inputs. Only a compatible reader can validate the file. **Download original inputs** preserves the stored text, including for editions with no listed reader.

For catalog `2026-12-21.1`, the following revisions have opened representative decisions in formats 1–5. Match the complete model identifier.

| Model identifier | Tested source revision |
| --- | --- |
| `5ed20dfc4dfe8343da874d6ec09cdc5b3f31359c8b874dbbe74aa59638f4c9c2` | [2c2e1a5](https://github.com/afewell-hh/neocloud-economics/tree/2c2e1a56f3bb8446a9ae44ce0f84d41718946c77) |
| `e235bc3c31c8f8baaa5f4ef6d6f24e51512d48a3f8af18717196e65294fe2180` | [3f78b41](https://github.com/afewell-hh/neocloud-economics/tree/3f78b4170d428304d31512b76b3cc4dfb703e9c3) |

Download the matching source ZIP and extract it in a separate folder. With Node.js 22.13 or later, run `node scripts/build.js` there. Open `dist/services.html` locally and choose **Open file**. Keep your JSON private and unchanged. If the reader rejects it, check the catalog, model, format and electricity observation before continuing.

Each file contains one scenario. In a price revision comparison, **Download original** keeps the baseline and **Download inputs** keeps the current scenario. Open the preliminary file and choose **Replay original with updated price** when available. Check the publication date and price against the intended revision. The final file alone cannot recreate the pairing.

A successful import recalculates a scenario. The model identifier covers only `economy/model.js`. Keep the original report, app revision and evidence for historical verification. Record temporary migration settings separately.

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
