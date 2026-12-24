# When a revised electricity price changes the answer

**Pilot evidence · December 22, 2026**
[Source and rights](source.json) · [Archived observations](backfill.json) · [Daily checks](checks/) · [Research ticket](https://github.com/afewell-hh/neocloud-economics/issues/6)

Would cheaper energy cover an extra **$14.50 per reserved IT kW-month** in facility rent? Two publications of the very same September 2025 period give opposite answers. A historical simulation that uses only the latest data can make a decision look easier than it was.

| EIA issue | Data month | Nevada industrial | Texas industrial | Rent covered per reserved kW-month | Monthly savings after premium |
|---|---|---:|---:|---:|---:|
| [Nov 25, 2025](https://www.eia.gov/electricity/monthly/archive/november2025.pdf) | Sep 2025 · preliminary | 9.83¢ | 6.74¢ | $13.91 | **−$593.61** |
| [Nov 24, 2026](https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_6_a) | Sep 2025 · final | 10.01¢ | 6.56¢ | $15.53 | **+$1,026.55** |
| Nov 24, 2026 | Sep 2026 · preliminary | 10.07¢ | 6.99¢ | $13.86 | −$638.61 |

All electricity prices are cents per kWh. One statistical publisher supplies both states. These industrial averages illustrate a sensitivity only. A real site comparison needs tariffs, demand charges, load curves, capacity commitments and confirmation that electricity is billed separately.

**Reproduce by hand.** Hold metered demand at 616.5 kW for 730 hours with 1,000 IT kW reserved. The illustrative premium costs $14,500 per month. The first row saves 450,045 kWh × $0.0309/kWh = $13,906.39 before rent. Divide by 1,000 to get the maximum premium. The second row changes only the price spread. Across the 13 issues, only June 2026 among the 13 leading months cleared the premium. This short, seasonal sample gives no probability of future savings.

## Source and timing

Credit goes to the U.S. Energy Information Administration, [Electric Power Monthly](https://www.eia.gov/electricity/monthly/), Table 5.6.A, November 2025 through November 2026 inclusive. Calculations by NeoCloud Economics. [EIA reuse terms](https://www.eia.gov/about/copyrights_reuse.php) cover the agency-produced data. No images or third-party content are included.

The 13 issues contain 52 state prices across 25 distinct months. Each issue supplies the current period and its year-ago comparison. The two September 2025 pairs are preserved separately. Rechecking the same values does not add another independent source. The November 2026 issue is where this sample observes the final pair. The first time a correction appeared elsewhere is unknown.

1. For any archive ID, open its ZIP link in [backfill.json](backfill.json). When the current issue moves, look up the identical filename in [Back issues](https://www.eia.gov/electricity/monthly/backissues.php). Verify the companion release calendar, data month and sector. Never infer publication dates from file timestamps.
2. In `Table_5_06_A.xlsx`, verify the title and unit, F3 industrial, F4/G4 month labels, F49/G49 Texas, F55/G55 Nevada and A67 preliminary/final note. For an independent byte check use `unzip -p november2025.zip Table_5_06_A.xlsx | shasum -a 256`. The archived digest covers the workbook member. A live digest covers the complete HTML response. A change in page layout alone is not a price change.
3. The rolling page includes only two same-month pairs. A new October table cannot prove whether September was revised. Determine revisions only from explicit repeat observations. The November 2026 issue announced December 23 as its next release. An announced date is a comparison point, never proof of publication.

## Replay from the repository root

Use Node.js 22.13+ with no packages. All commands except collection and artifact download work offline. Pin the Git revision for a reproducible record of reviewed evidence. The source and scenario settings belong to that revision.

```sh
node scripts/history.js summary
node scripts/history.js replay issue 2025-11-25 2025-09
node scripts/history.js replay issue 2026-11-24 2025-09
node scripts/history.js replay seen 2026-12-21 2025-09
node scripts/history.js replay seen 2026-12-22 2025-09
node --test test/history.test.js
```

- **issue** reconstructs the archived editions attributable to the specified issue date or earlier. It assumes the archived file represents that issue. This cannot certify the precise first public availability of individual cells. A later live correction enters only on its capture date.
- **seen** selects only the evidence captured by the end of the specified UTC date. It correctly returns no data before the December 22 backfill. The repository commit is the separate boundary for review. Neither clock recreates a historical approval the project did not make.
- **value** is the requested month. **latest** and **versusReference** describe the leading month and its Nevada-minus-Texas spread against the fixed November 2026 issue. The reference is hidden before it becomes eligible. The first event that established an unchanged value retains its ID. A correction references the earlier ID.
- An unavailable source carries a null observation and reason. A regression or inconsistent issue and table waits for review. The dated last valid pair remains visible with the latest attempt and overdue flag. Do not use a fallback as fresh evidence.

## Collect and review

The [scheduled workflow](../../.github/workflows/eia.yml) runs at 21:41 UTC on the default branch once merged. It reads one public page and saves a small normalized artifact for up to 60 days. The collector fails visibly on unavailable, regressed, inconsistent or overdue data after writing its evidence. Each run compares only with committed history. Two pending artifacts may show the same deviation. Count movements only after replaying the ordered batch.

The [weekly review](weekly.md) prepares one batch from the daily artifacts and checks proposals against the original files. The owner reviews the pull request before merging. The daily and weekly workflows use read-only GitHub permissions.

For local inspection or recovery, run a local check with `node scripts/history.js collect eia-inbox`. Keep this local check separate from the download directory for any review. Use the trusted workflow run ID from this repository. Download each run in the batch, including failed attempts, into its own fresh subdirectory. For example, set RUN_ID to the numeric run ID in the URL.

```sh
gh run download "$RUN_ID" --repo afewell-hh/neocloud-economics --pattern 'eia-check-*' --dir "eia-inbox/$RUN_ID"
node scripts/history.js stage eia-inbox
node scripts/history.js gaps 2026-12-22 2026-12-28
node scripts/history.js changes 2026-12-22 2026-12-28
node --test
```

Use completed UTC dates for the actual review window. **gaps** reports days without a stored live check. Verify missing artifacts against Actions before attributing a missed run. **changes** includes failures, revisions and new periods, excluding unchanged checks. **stage** validates and copies files locally. It never commits. Identical duplicates are harmless. A conflicting event ID stops the batch. Review the source, permissions, dates, terms and financial effect independently, then open one pull request for the new check files. Never place raw feeds or customer data in the inbox or Git.

Weekly proposals use a separate assistant to open the pull request. Unimported artifacts can expire. Prior observations are guarded against edit or deletion in pull requests. Correct a value by adding a verified observation. Updating the public site or simulator requires its own owner decision.

## Why files and SQLite

The initial JSON records and source register total about 11 KB. At the first live record's size, another 365 successful checks would add about 208 KiB in payload before Git overhead. Generate a disposable SQLite file when doing exploratory work. The exporter refuses to overwrite an existing file. All checks are represented, including unsuccessful ones. The prices table includes repeated evidence. Do not treat daily repeats as monthly samples.

```sh
node scripts/history.js sqlite eia.sqlite
```

```sql
SELECT published_on, period, state, cents_per_kwh, quality
FROM prices JOIN checks USING (event_id)
WHERE adapter = 'xlsx-v1' AND period = '2025-09'
ORDER BY published_on, state;
```

Keep a single writer through reviewed pull requests. Measure replay and checkout time as coverage grows. If routine replay exceeds five seconds, try an indexed read model or partitioned files first. Reconsider managed storage when we need simultaneous writers, access-controlled evidence, a low-latency API, or persistent collection without weekly review. Compare the maintenance hours, backup and recovery needs and full monthly cost before provisioning. Keep any confidential ingestion entirely separate from the public repository.

## Review a monthly workbook without changing history

An operator can check an official EIA issue separately when the live table is unavailable. This local command writes a review report to standard output. It never stages a record, satisfies a missing daily check, or changes the published simulator. A workbook and an HTML page from the same publisher count as one statistical source.

Use Node.js 22.13 or later plus Python 3.9 or later on PATH as `python3` for the workbook reader and its offline tests. Both use standard libraries only. Run from the repository root. Choose the actual publication date from the [dated EIA update](https://www.eia.gov/electricity/monthly/update/archive/december2026/). A previously announced release date may differ.

```sh
node scripts/history/monthly.js 2026-12-22 current_month
node --test test/monthly.test.js
```

Use `archive` instead of `current_month` for a ZIP listed under [back issues](https://www.eia.gov/electricity/monthly/backissues.php). The command requests only the dated calendar and the selected ZIP. If either is missing, redirected or inconsistent, stop and verify the issuer's links. No automatic retry or substitute feed is used. Raw data stays in memory. Keep any saved report outside the repository.

1. Check the candidate's workbook digest, publication and capture dates, next release and normalized cells against the steps above. The digest identifies the workbook member inside the ZIP. A conflicting record ID requires investigation. A repeated observation is not another monthly sample.
2. Compare `inDatedEdition` with `existingHistory` and `withCandidate`. The first reports the workbook's leading period. The latter two replay local knowledge through the UTC day of local review (capturedAt), before and after adding the candidate in memory. The calendar gives a publication date without an exact time. See `timingWarnings` for checks that still saw the preceding issue that day. Date-based ordering alone cannot establish that the publisher reverted to older data. Inspect `changes` separately for each period. A new month and a revision of a year-ago month are separate events. A later observation may supersede the dated value.
3. Reconstruct the monthly example independently using the kWh load and rent in [source.json](source.json). Report both the rent threshold and whether the decision changes. Escalate disagreements about quality, scope or a reversal. The monthly table cannot establish a facility tariff or a revision for an unlisted month.
4. Keep failed main-branch attempts in the weekly review. This tool has no path to publication. Accepting new history requires separate review and an owner decision. Never edit the original backfill or place workbook records under `checks/`.
