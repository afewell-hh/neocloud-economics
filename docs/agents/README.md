# Commission one specialist

[Open work](https://github.com/afewell-hh/neocloud-economics/issues) · [Issue workflow](../../CONTRIBUTING.md) · [Role instructions](roles.json) · [Queue summaries](https://github.com/afewell-hh/neocloud-economics/actions/workflows/work-queue.yml)

Start by finding the canonical issue, checking related evidence and confirming the scope. A local session can use the matching instructions from roles.json. For Claude on GitHub, a maintainer can begin a **new issue comment** with one of the commands below. The form itself is passive. Keep instructions short and include the decision, input revision, exact deliverable, exclusions and stop condition.

| Command | Question the response must answer |
|---|---|
| `@claude role:planner` | What is the next decision blocker and which work should wait? |
| `@claude role:steward` | Can we use this observation given its provenance, scope and age? |
| `@claude role:analyst` | What would make an operator reject this comparison? |
| `@claude role:modeler` | Do the units, time periods and totals reconcile? |
| `@claude role:engineer` | Which design constraint or measurement determines feasibility? |
| `@claude role:builder` | What is the smallest authorized implementation and regression check? |
| `@claude role:reviewer` | What result can a fresh reader reproduce or falsify? |
| `@claude role:editor` | Which claim could a reader misinterpret and how should it change? |

### Example assignment

```text
@claude role:steward
Check the latest completed electricity review against the previous accepted period.
Cite the run, dates, series, terms and gaps. Explain whether the evidence changes a decision.
Return one issue comment. No edits, publication, outreach or follow-up calls. Stop there.
```

Roles are distinct instructions within the existing Claude GitHub Action. No extra accounts, custom model servers, team mode or API keys are required. The issue router supplies behavioral instructions and denies delegation tools. For non-builders it also denies shell, file editing and the action's file commit and deletion tools. The response channel remains available. This limits tools for issue roles, without changing native PR behavior. If you cannot inspect a linked source with the available tools, report the gap. The app's permissions and the owner's authority remain separate. A label, a mention or an apparent deadline cannot grant a write. Only a builder with an explicit issue grant may propose scoped file changes. Keep independent PR review in a separate session from the writer. Never claim blind review after seeing an answer.

### Trigger rules

- On a new issue, start either the title or body with the command. For a form submission, use a separate comment. An ordinary leading mention without a role requests planning. Use lowercase names. Unknown roles, repeated commands in the same field and multiple role declarations in the command are skipped. Check the Claude job log for the selected role or the Actions summary for a skipped request, then correct the request in a new comment. Never paste an active command as the first line of an example in an issue.
- Edits, assignment, labels and schedules cannot start this issue specialist. PR comments and reviews retain their existing native mention behavior. Follow the [Claude Action documentation](https://code.claude.com/docs/en/github-actions) and [CLI reference](https://code.claude.com/docs/en/cli-reference) for subscription OAuth and appended instructions. Usage counts against applicable plan limits. No API key fallback is configured here. Stop on quota exhaustion.
- The [queue workflow](../../.github/workflows/work-queue.yml) adds missing classification labels on opening only. A simultaneous opening mention can run before labels arrive. Use the issue scope and recheck classification at handoff. For planned work, dispatch in a separate comment after intake. The queue produces a job summary on issue changes, manually, weekly and after the three main-branch data workflows complete. The summary links to collector runs. Inspect the underlying evidence before opening or updating an incident. No automatic model calls or automatic changes to research data occur in that workflow.
- Duplicate hints cover exact work keys and explicitly listed shared assets on open issues. Check PR files, history, aliases and implicit overlaps manually. Neither a clean report nor a queue label reserves a file. An unclassified or conflicting label needs human or delegated steward reconciliation.
- A state change means updating the issue record and replacing its state label. A closed issue preserves the outcome and evidence. Reopening requires a fresh scope check.

### When another role is worth the cost

Start with the one question blocking a decision. Add a second session for a distinct uncertainty, a material claim, or independent review. Give it original inputs and a reproducible check. Capture the issue and run links, result, concrete defect or change, intervention count, elapsed time and any available quota evidence. Mark unavailable measurements unknown. Compare accepted outcomes with a single writer plus review before expanding.

### Acceptance on the default branch

After owner-approved integration, test an unmentioned plain issue, a form issue, and one explicitly requested read-only assignment on real work. Check classification, summary and role marker. Verify no second Claude invocation on reassignment. Confirm that PR review still works at the next authorized review. Keep observed results separate from the pre-merge [inline pilots](https://github.com/afewell-hh/neocloud-economics/issues/12).
