# A public reference for the cost of running AI infrastructure

**Proposal for [issue 4](https://github.com/afewell-hh/neocloud-economics/issues/4) · December 22, 2026 · Decision requested on a four-week pilot only**

[Read a sample edition](issue-zero.md) · [Inspect the research rules](research.md) · [Run the pilot](pilot.md)

An operator should be able to bring a quote here, find out which lines deserve a second call, and take the evidence into a meeting. A researcher should be able to reconstruct the same comparison a year later. A student should be able to change the terms and discover why the answer changes.

The long-term platform is **a digital twin of the AI economy**. NeoCloud Economics should own one part of it, the costs, contracts and operating conditions of supplying AI infrastructure. Its public product is a reference publication. A cluster simulator is one way to explore it. NeoCloud Tycoon can consume its dated releases alongside other tools.

## The editorial bet

Make the unit of comparison **a service delivered on specific terms**. Follow a dollar in both directions. One party's revenue is another party's bill. A prepaid contract finances the seller. An idle reserved server can generate revenue and consume electricity while delivering no useful computation. The distinction can be worth more than a discount on equipment.

Give each material input a permanent page answering four questions.

1. What exactly does this buy, where, when and for how long?
2. What evidence exists, how independent is it, and what is missing?
3. What else has to move for this change to matter to me?
4. What did we say last time, and how did that turn out?

Our hypothesis is that the third and fourth answers earn repeat visits. A well-maintained spreadsheet plus a broker is the incumbent to beat.

| Product to test | Strong prior work | Our choice |
|---|---|---|
| Price comparison | [Silicon Data](https://www.silicondata.com/products/silicon-index) lists daily accelerator indexes. [Ornn](https://data.ornn.com/markets) describes transaction benchmarks. | Refer readers to specialists. Build matched offer comparisons only where we can establish origin, terms and rights. |
| Ownership model | [SemiAnalysis](https://semianalysis.com/ai-cloud-tco-model/) already covers equipment, pricing, utilization and financing. | Make individual calculations inspectable, portable and useful with a reader's own inputs. Test whether a versioned comparison beats a spreadsheet. |
| Measurement publication | [Artificial Analysis](https://artificialanalysis.ai/) compares results across common tasks and explains [its methods](https://artificialanalysis.ai/methodology). | Borrow the discipline of comparable tasks. For infrastructure, fix the workload, delivery date, service guarantee and commercial terms. |
| News and forecasts | First-party notices and specialist reporting often have better access. | Link to the original. Own the question, exposed cost lines, expected consequence and subsequent public check. |

These are comparisons of publishers' stated offerings, checked December 22, 2026. Whether readers value the proposed difference is unproven.

## What a visitor sees

**Front page** — A dated, cross-market briefing above a searchable directory. A reader can browse power, funding or labor without ever choosing a GPU. Lead with a consequence, its evidence class and a source link. Show changes since a selected edition, including withdrawals and unchanged decisions. At launch, say “First edition” where no earlier observation exists.

**Cost pages** — Each has a stable address, a unit and scope selector, history with gaps, sample and exclusion counts, competing offers on their own terms, a worked consequence and a link to the original source next to the number. Separate observed offers, completed transactions, reference statistics and modeled results visually and in exports. Show last checked, effective period and last approved separately.

**Compare** — A phone shows the threshold, one editable driver, the caveat most likely to reverse the conclusion and a tap through to evidence. On desktop, compare line items, switch between scenarios, inspect changes from the last edition and print a one-page decision memo. Keep private terms in local memory by default. Never place them in links, logs or telemetry. Export only by explicit choice. Preserve a path to the existing simulator.

**Research and corrections** — Permanent editions, source directory, calculation notebooks or runnable examples, corrections, model scorecards and an eventual event tracker. An assistant can explain a row from a cited release, name an unknown and call a deterministic calculator. Defer chat until those answers can be tested against the same inputs as the site.

## Coverage map

This is a backlog. The first edition tests three questions across the map. We should publish a visible coverage register before claiming comprehensive coverage.

| Area | Natural unit and scope | Decision it serves |
|---|---|---|
| Sites and power | Deliverable IT kW, facility kWh, peak kW, reservation per kW-month, cooling, interconnect date | Is lower energy worth higher rent or a later start? |
| Compute and capacity | Delivered node, working GPU, warranty, taxes, spares, lead time and resale | Buy, lease, defer or extend an older generation? |
| Fabric and storage | Complete bill of materials, optics, cabling, qualified adapters, storage throughput and support | What acceptance delay erases savings? |
| Connectivity | Commits, transit, burst rules, cross-connects, egress per GB | What is the cost of moving the workload? |
| People and services | Loaded role-month, on-call coverage, software, reliability, security and compliance | Which services can the team profitably operate? |
| Capital and risk | Payment calendar, deposits, interest, fees, insurance, tax, replacement and default | Who funds the build and who bears unused capacity? |
| Capacity sales | Net proceeds per billed GPU-hour by size, service tier, location, minimum and duration | What does a new build require? What contribution can spare capacity earn? |
| Workloads and APIs | Dollars per successful job or per million delivered tokens under a latency and quality target | Does managed service improve margin after retries, idle capacity and support? |

## What makes this a twin

Start with a small, checkable set of accounts. A utility supplies energy to a site, a site supplies capacity to an operator, and the operator sells a service to a buyer. Record the **physical flow**, the **obligation** and the **cash settlement** separately. Give each simulated transaction a common ID on both sides. Count it once when consolidating. Record explicit unknown counterparties. Never infer that two public disclosures refer to the same deal.

A subsystem earns the name “twin” here when it has a defined real counterpart, stated refresh interval, versioned state, capacity and cash checks, and prospective comparisons with outcomes. Publish the error and retire an invalid mapping. This is our working definition, informed by [NIST's digital twin guidance](https://www.nist.gov/digital-twins/essential-elements). Today we have a scenario model. A full economy also needs demand, substitution, scarcity and price feedback. A supply catalog alone cannot reveal how many customers a price cut will win.

| Boundary | Start now | Split when justified |
|---|---|---|
| Evidence and history | Rights register, source adapters, approved observations and release manifest in this repo. Restricted evidence stays outside all public infrastructure. | Extract a shared data repository when two independent consumers need the same release or access controls diverge. |
| Models and accounts | Isolate reusable calculations from hardware profiles. Preserve the existing B300 contract and tests. | Create a model package when another subsite must replay identical calculations on a different release schedule. |
| Publication | Keep GitHub Pages, static assets, stable relative paths and owner-controlled releases. | Separate editorial site when independent editors need a different publishing cadence. |
| Consumers | Define the interface now. A future game, engineering lab or analysis tool pins an approved manifest. | Give each its own repository and deployment when it has a user, a maintainer and a passing compatibility test. |

The first cross-project test is simple. Two independent readers load the same permitted data version, model revision, profile and overrides. They reproduce the same totals to a cent offline. A correction creates a new selectable release. An old game or board memo stays reproducible. Do not create empty repositories to reserve these boundaries.
