# Weekly electricity review

[Scope and acceptance](https://github.com/afewell-hh/neocloud-economics/issues/8) · [Collector](../../.github/workflows/eia.yml) · [Review workflow](../../.github/workflows/eia-weekly.yml) · [Source and example](README.md)

The operator should see one decision per batch. Preserve the checks, investigate a flagged issue, or hold the proposal. Merging only appends evidence. Prices in a published simulation stay pinned.

## Responsibilities

1. **GitHub Actions** collects daily at 21:41 UTC. On Monday at 05:17 UTC the weekly job reads completed dates through Sunday. It verifies the daily workflow, run, attempt, artifact identity, digest, single ZIP entry, timestamp and normalized fields. It reads failed runs too. Only a successful weekly job on main can supply a proposal. Its summary is visible under Actions and the corresponding `eia-weekly-RUN-ATTEMPT` artifact contains `eia-weekly.json` for 14 days.
2. **The scheduled assistant** runs separately on Monday morning Pacific time. It uses the connected GitHub account to turn the verified packet into one pull request. It checks for pending reviews before starting. This separate task is configured outside GitHub. Copying this repo alone will only produce a packet. An unavailable connection or approval prompt must be reported. No tokens need to be added to the repository.
3. **Codex** reviews the opened pull request. **Claude** receives one explicit review request per batch. The assistant checks for both results on the proposed revision and reports any missing reviews. Agreement between reviewers cannot substitute for a missing observation.
4. **The owner** reads the exception summary and checks the actual results of both reviewers and validation. Verify any decision reversal independently, check source terms and investigate any missing evidence. Merge only the reviewed changes. No automatic approval, merge, publication or change to economic assumptions.

## What deserves attention

The report compares the previous leading month with the result after chronological replay. Read each row as well. A price revision to an older month, a change in finality or a temporary reversal can matter even when the last price stays the same. One check can change two months. An unchanged observation can still change the release calendar.

- **Missing day** means no stored check for a UTC day. **Missing attempt** means a known workflow attempt lacks an available artifact. **Unavailable** means the collector recorded a failed request or parse. Preserve valid failure records. Never fill gaps from a later page.
- **Review** and **regression** leave the last valid observation in force. **Release overdue** uses the last valid next-release date. A calendar shift within an issue needs investigation even if it clears an overdue flag.
- **Decision reversal** concerns only the fixed example in [source.json](source.json). Confirm both the historical value and the leading month. Recompute the Nevada-minus-Texas spread in cents per kWh, divide by 100 and multiply by metered kWh. Compare with the premium times reserved IT kW. These are state averages from one publisher. No facility rate or commercial offer was observed.

## Handoff and recovery

A reviewer can reproduce the handoff without the scheduled assistant.

1. Select the successful main-branch [weekly run](https://github.com/afewell-hh/neocloud-economics/actions/workflows/eia-weekly.yml) for the intended cutoff. Verify the artifact SHA-256 against GitHub's metadata and read only the single JSON file. Use the latest attempt. Confirm version 1, the run commit, end date and that main has not changed since the run. If it has, run the workflow manually on main to refresh the packet.
2. If a review branch or pull request for this cutoff exists, inspect it. Never overwrite an open proposal or reopen a rejected batch automatically. If there are no files, report the reason and any missing days. If the packet is missing, invalid or has conflicting IDs, stop and inspect the job. Failures are visible under Actions.
3. From that base, create `review/eia-YYYY-MM-DD` using the packet end date. Copy each `files[].content` verbatim into its new `history/eia/checks/epm-YYYYMMDDTHHMMSSsssZ.json` path. Run `node --test`, `node scripts/build.js`, `node scripts/impact.js` and `git diff --check`. Compare the nine financial cases and site with the base. Open a pull request with the packet summary, source run link and #8. The weekly check on the pull request rebuilds the expected files from daily artifacts and compares the paths, modes and bytes. The Actions summary is the authoritative report. The original calendar window stays fixed to the branch date.
4. Check automatic Codex review and post this request once as a comment, substituting the full commit ID.

> @claude Independently audit this weekly EIA history pull request at COMMIT. Read only. Recompute each changed pair and any sign reversal from the original units and fixed scenario before comparing with the report. For unchanged weeks check the leading pair. Inspect dates, revisions, failures, gaps and duplication. State precisely what you verified or could not verify. Report discrepancies and the reviewed commit in one short comment. No edits, merges, publication or external messages.

The window includes seven complete days, extended back to the last committed check date to recover missed batches. The first week starts on December 22, 2026. Daily artifacts last at most 60 days. An outstanding review delays the next proposal, so resolve it promptly. If coverage exceeds 55 days, stop automatic import and recover available records before expiry in a separately reviewed change. Keep the missing dates visible. A new check cannot recover a lost historical observation. Never disable the comparison to get a green check.

For a delayed schedule use **Run workflow** on main. Dispatch uses yesterday UTC as cutoff. If the underlying run changes after the packet was generated, regenerate and inspect differences. Use a separate ticket for any collector, schema, rights or model change.
