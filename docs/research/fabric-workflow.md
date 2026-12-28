# When do repeat GPU fabric builds and late changes justify a new workflow?

**For 12 builds in a year, improve the existing process if five need a late wiring change. At six, the two upgrades tie. At seven, switching saves just $300 over improving the current process.** Those thresholds assume every hour avoided cuts an invoice by $100. With fixed payroll and no other cash benefit, keep the current process.

These are hypothetical decisions for one year in USD, without discounting. No field timings, supplier quotes or measured savings enter the example. The useful output for a buyer is a spending limit.

Hedgehog sponsors NeoCloud Economics. The [original request](https://github.com/afewell-hh/neocloud-economics/issues/191) proposed studying its wiring workflow. The three options are generic. None of the example hours or costs describes a named product.

## Start with the installed network

Take the site's 32-node NVIDIA Spectrum-X Ethernet example. An experienced team already maintains a port-by-port wiring list (the cut sheet), checks it before installation and verifies the installed links. A late rack change can force the team to revise the list, review it again and repeat acceptance checks. How much would it cost to handle that work next year?

First inventory the deployed switches, network operating system, adapters, firmware, management software, support entitlements and scripts. Check whether a capability is already paid for and whether it covers the required endpoints. This example holds equipment, design, workload and acceptance criteria constant. An option requiring a different fabric needs a separate comparison. Qualify InfiniBand separately.

* **Keep** the existing checks, including automation the team already trusts.
* **Improve** the existing process by generating repeatable cut sheets and comparing proposed changes against an approved design.
* **Adopt** a different workflow for maintaining wiring definitions, validating changes and generating handoff records. Include migration, integration and support.

Any path must pass the same technical tests before cost can decide. No path gets faster acceptance, extra rent, a hardware discount or fewer faults by default.

## Set a spending limit before asking for quotes

Count builds of the same design in a year as N. Count builds with one late revision as R, between zero and N. Each revised build incurs the routine work once and the extra work once. Include review, corrections and retesting in person-hours. Hold common rack installation and physical repair costs outside the difference.

| Assumption | Keep | Improve | Adopt |
|---|---:|---:|---:|
| Integration and migration, once | $0 | $600 | $2,000 |
| Training, once | $0 | $300 | $1,000 |
| Additional support and maintenance for the year | $0 | $300 | $1,200 |
| Additional nonlabor cost per build | $0 | $0 | $100 |
| Routine person-hours per build | 12 | 8 | 6 |
| Extra person-hours per revised build | 8 | 4 | 1 |

The example assumes a $1,200 improvement can save four hours on every build and four more on every revision. Test that assumption against a real change log. The fixed amounts are incremental cash outlays, separate from delivery labor. Existing common commitments cancel. For another year, price the remaining obligations again. Do not repeat one-time charges automatically.

At $100 per avoidable person-hour, annual cash costs for the work in scope are:

- Keep = $1,200 × N + $800 × R
- Improve = $1,200 + $800 × N + $400 × R
- Adopt = $4,200 + $700 × N + $100 × R

The maximum **total first-year fixed cost** for adoption is the cheaper of Keep and Improve, less adoption's per-build and revision costs. Subtract any training, integration and support already budgeted from that ceiling before pricing another fee. A negative ceiling rules out adoption even at zero fixed cost.

| Builds | Revised builds | Keep | Improve | Adopt | Cheapest | Adoption ceiling |
|---:|---:|---:|---:|---:|---|---:|
| 1 | 0 | $1,200 | $2,000 | $4,900 | Keep | $500 |
| 12 | 0 | $14,400 | $10,800 | $12,600 | Improve | $2,400 |
| 12 | 5 | $18,400 | $12,800 | $13,100 | Improve | $3,900 |
| 12 | 6 | $19,200 | $13,200 | $13,200 | Tie between upgrades | $4,200 |
| 12 | 7 | $20,000 | $13,600 | $13,300 | Adopt | $4,500 |
| 12 | 12 | $24,000 | $15,600 | $13,800 | Adopt | $6,000 |

At seven revisions, comparing adoption only with Keep would suggest $6,700 in savings. Improving the existing system captures $6,400 of that. **Only $300 remains to cover unexpected switching costs.**

For unchanged builds, Keep and Improve tie at three builds. Improve leads from four through 29. Improve and Adopt tie at 30 and Adopt leads from 31. With revisions, Improve beats Keep when N + R exceeds 3. Adopt must beat both alternatives, so N + 3R must exceed 30 and $500 × N + $700 × R must exceed $4,200.

## What could reverse the choice?

- **Revisions take longer.** Hold the 12 builds and seven revisions fixed. If Adopt takes one, three or four hours per revision, it costs $13,300, $14,700 or $15,400 respectively. Improve stays at $13,600. Even two hours per revision would put Improve ahead by $400.
- **Existing automation already works.** If the installed process takes six routine hours and one extra hour per revision, Keep costs less at every tested volume. All three paths can catch the same fault.
- **Hours have different cash values.** With 12 revised builds, Improve takes 144 hours and Adopt takes 84. The 60 hours saved must cover $4,200 of extra fixed and per-build spending. At $70 per avoidable hour the upgrades tie. At $50, Improve wins by $1,200. With no avoidable wages or contractor charges, report the hours freed separately. A simple check for any $500 expense at $100 per hour gives a $100 loss at four hours, a tie at five and a $100 gain at six.
- **A cable must physically move.** A drawing change cannot fix an unauthorized connection. Price the physical correction and retest under every affected path. If only a drawing is stale, require evidence that the installed design is approved before updating records.
- **Someone else controls the start.** If fabric acceptance moves from hour 12 to hour 6 but buyer approval takes 15 hours, both handovers happen at hour 15. Count zero earlier rent. If a contractual cutoff actually moves, compare the two invoice and cost timelines once, including any final billing date. A shifted payment alone changes timing. Do not also claim the same hours in [server setup](server-setup.md) or [tenant segmentation](tenant-segmentation.md).

## What to measure before choosing a product

Give equally trained teams the same approved dual-plane design and an unseen change. Rotate the order of trials. Test a clean repeat, a revised rack assignment, a wrong-plane connection that preserves port counts and a physical fault. Require identical endpoint and plane checks, independent sign-off, a rollback record and the operator's normal service tests. A clean generated file alone cannot establish what is plugged in.

Record versions, operator experience, training effort, hands-on minutes by role, elapsed time, failed checks, rework, support escalations, invoice changes and actual billing eligibility. Keep failed trials and show ranges across repetitions. If measured hours vary by team, run the spending limit at both ends of the range. Obtain comparable support and license terms before ranking products. If those records are unavailable, use the thresholds above and leave the product decision open.

## Which checks do the documents describe?

Inventory both preparation and verification under every option. An installed tool may cover one of these steps already. No product here is scored or assumed to replace another.

Documentation reviewed December 27, 2026. These are vendor descriptions, with no independent field validation for this fleet.

- [NVIDIA HGX AI Factory architecture](https://docs.nvidia.com/reference-architectures/hgx-ai-factory/network-logical-architecture) supplies the reference design context. The [site snapshot](../../economy/releases/2026-12-21.1.json) identifies the 32-node case. No equipment price enters the calculation.
- [NVIDIA Cumulus NetQ 4.15 topology checks](https://docs.nvidia.com/networking-ethernet-software/cumulus-netq-415/Validate-Operations/Validate-Network-Protocol-and-Service-Operations/) compare LLDP neighbor data with a supplied blueprint. Check link coverage, endpoint identifiers and entitlements if this is already installed. A check against a stale blueprint can miss a design error.
- [Hedgehog installation guide](https://docs.hedgehog.cloud/latest/install-upgrade/install/) from the site sponsor describes generating wiring and validating supplied configurations with hhfab. The guide is a rolling edition. Pin the actual release and verify hardware and support before a trial. Configuration validation and checking observed links answer different questions.

These documents establish neither compatibility between products nor measured labor savings. Seek independent evidence for any commercial comparison. No NVIDIA endorsement is implied.

Run `node docs/research/fabric-workflow.mjs` from the repository root to [check the arithmetic](fabric-workflow.mjs). The check covers one through 48 builds and every allowed revision count, including name swaps and fixed payroll.
