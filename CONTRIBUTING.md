# Find the next piece of work

The canonical GitHub issue holds the decision, current scope and next action. A PR holds the change and verification. A Project can show views across issues. Keep every meaningful decision discoverable from the issue, including work that ends without a PR.

[All open work](https://github.com/afewell-hh/neocloud-economics/issues?q=is%3Aissue+is%3Aopen) · [Open PRs](https://github.com/afewell-hh/neocloud-economics/pulls) · [Unassigned](https://github.com/afewell-hh/neocloud-economics/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee) · [Recent history](https://github.com/afewell-hh/neocloud-economics/issues?q=is%3Aissue+is%3Aclosed+sort%3Aupdated-desc) · [Intake](https://github.com/afewell-hh/neocloud-economics/issues/new?template=work.yml)

[Choose a specialist](docs/agents/README.md) · [Review the queue](https://github.com/afewell-hh/neocloud-economics/actions/workflows/work-queue.yml)

## Find or route

1. Read the relevant parent, its ordered children, latest accepted state and linked PRs. Search issues and PRs across **all states** for the stable work key, old names, input IDs and write targets. Check open PR file lists and active branches too. Try [a subject search](https://github.com/afewell-hh/neocloud-economics/issues?q=in%3Atitle%2Cbody%2Ccomments+%22managedFill%22). A missing search hit does not establish exclusive access.
2. Join the existing issue for the same outcome. Link duplicates to it and preserve any new evidence. A materially different decision on the same subject gets a linked issue with the same key. Use the intake form for new requests. Accept plain issues too. Treat missing fields, unclear authority or unknown scope as intake.
3. For an existing project, link the parent and register a child. A standalone fix needs only its own issue. Promote it to a parent if multiple deliverables need sequencing. A proposed project starts with a decision, intended user, success test, exclusions and a first small deliverable. Approval of a proposal stays with the owner.
4. Use the form's type and primary area. Work keys identify subjects across projects, such as `services-managed-demand-b300-us`. Never put an agent, run ID or state in a key. Cross-repo dependencies get reciprocal links and one owning issue per deliverable in the repository that owns it. Exchange versioned outputs.

## Choose and claim

Each project parent lists its objective, success measure, scope limit, steward, ordered open children, current blocker and next decision. A steward can be the existing maintainer or a delegated planning session. Spend effort on the earliest ready item that removes a decision blocker. Put correctness incidents affecting released conclusions first.

Keep one current block in the issue body, or link the latest accepted update if body edits are unavailable. Append a short dated comment for state changes, preserving prior evidence.

```text
State = intake | ready | active | review | blocked | done
Parent = URL | standalone | proposed     Work key = stable subject
Writer = account / unique session / branch     Base = commit or dataset version
Writes = exact files, partitions, issue sections or release pointer
Depends on = links     Reviewer = independent session or pending
Last evidence = URL or reproducible check     Next = one action + owner
```

- **Ready** requires a scoped outcome, dependencies satisfied, allowed writes, evidence test and stop condition. A single delegated steward serializes grants across overlapping assets, including across parents. For routine work the steward can preassign a ready scope to one named session. That session records its start and rechecks assignment, scope, open PRs and base before writing. Shared logins require separate session IDs. A mention, proposed claim, label or timer alone grants nothing.
- **Active** has one confirmed writer per asset. Other sessions can read, review or request distinct scopes. If two claims conflict, pause the disputed edit and keep both branches. The steward reconciles the writers, base and outstanding changes, then records the resolution. On inactivity check the branch, PR and writer before explicit handoff. Never reclaim by elapsed time. If the issue cannot be updated, prepare read-only findings and leave shared writes pending.
- **Review** links the exact commit, evidence and remaining uncertainty. A reviewer reconstructs the result first, then checks the explanation against [the standard](STANDARD.md). Record discrepancies, corrections and reruns. Refresh checks if the base or result changes. Serialize integration where assets interact.
- **Blocked** names the missing evidence or dependency, who can clear it and the next check. **Done** records the accepted result or explicit decision to stop, evidence and any follow-up. Update the parent order and release the claim. A merged collector does not establish recurring data quality. Only the owner authorizes release and publication.

## When a finding may affect published content

As soon as a finding could change how an operator interprets another page, calculator, study or recommendation, open a review issue even if the implication is uncertain. Search open and closed work first. Update an existing open issue when it covers the same decision.

- Link the source issue and evidence revision. Explain what changed, which assumptions matter and what decision a reader might make differently. Distinguish illustrative results from observations.
- List the affected pages or outputs and the checks needed to decide whether each should change. Link back from the source issue and register the review on the parent backlog for sprint planning.
- Prioritize confirmed errors in published conclusions. For each affected item, record the correction, clarification, cross-link or reason to retain it. Link evidence and any remaining work before closing the review.

For example, the [phased launch study](https://github.com/afewell-hh/neocloud-economics/issues/157) prompted a [review of full-fleet switching guidance](https://github.com/afewell-hh/neocloud-economics/issues/167). A follow-up ticket preserves the question without expanding the current release.

## Keep the queue small

At triage and handoff, scan **all** open issues for missing state, off-form requests, blocked dependencies and orphan PRs. At each milestone or material new fact, review the parent with a second reader. Reorder, narrow or stop work against the success test. Record what changed and why. Use time targets to trigger a check-in. Preserve explicit budgets and holds.

The queue applies missing classification labels when issues open. Maintain one `type:<form value>`, one `area:<form value>` and one `state:<state>` per open issue. Record overlapping paths or dataset IDs under `### Shared assets` as a comma-separated list. Use `### Work key` followed by one lowercase hyphenated identifier on its own line. Check [unclassified work](https://github.com/afewell-hh/neocloud-economics/issues?q=is%3Aopen+is%3Aissue+-label%3Astate%3Aintake+-label%3Astate%3Aready+-label%3Astate%3Aactive+-label%3Astate%3Areview+-label%3Astate%3Ablocked) even when default labels already exist. Reconcile drift from the issue. Add a Project only when multiple queues need a shared view. Group by parent and filter for intake, ready, active by writer, blocked, and awaiting review. Avoid separate spreadsheets and a second manually maintained status.

## Repeated events

Collectors keep individual observations and failed checks in their permitted history. Group routine changes into a review batch. Deduplicate delivery retries by event ID. Route related failures by series, terms and failure mode. A second parser failure for the same listing belongs on the open incident with both dates preserved. A different collector changing the same parser must wait for that writer or agree a split. A normal refresh on a separate series can proceed. Re-fetch trusted sources, preserve the last valid observation with its age and record gaps. A source event cannot authorize a release or start a paid worker.

## Adoption examples

[Strategy #4](https://github.com/afewell-hh/neocloud-economics/issues/4) is a proposed pilot. [Contract #2](https://github.com/afewell-hh/neocloud-economics/issues/2) and [benchmark #3](https://github.com/afewell-hh/neocloud-economics/issues/3) contain relevant prior analysis. Read it before commissioning more. Check [weekly reconciliation #8](https://github.com/afewell-hh/neocloud-economics/issues/8) and [PR #9](https://github.com/afewell-hh/neocloud-economics/pull/9) before changing the electricity workflow. Verify live state at pickup.
