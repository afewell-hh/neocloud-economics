# When does a larger fleet cost less per GPU?

[Research issue #10](https://github.com/afewell-hh/neocloud-economics/issues/10) · Review draft, December 23, 2026 · [Platform proposal](platform.md) · [Model](scale.js) · [Tests](../../../test/deployment-scale.test.js)

**Start with components and contract terms.** A reference design supplies quantities for a particular configuration. A game can choose a 32-server starting fleet. That choice says nothing about the minimum viable size of an operator.

## Read the comparison here

For the three HGX examples each additional eight-GPU server carries the same modeled proportion of compute switches. The subtotal per installed GPU therefore stays flat. That is a property of these selected costs. The table excludes many of the items where scale matters.

| New order | GPUs | Compute leaf + spine | North–south inter-switch cables | Base subtotal | Base per GPU |
|---:|---:|---:|---:|---:|---:|
| 32 servers | 256 | 8 + 4 | 26 | $20,432,000 | $79,812.50 |
| 64 servers | 512 | 16 + 8 | 256 | $40,864,000 | $79,812.50 |
| 128 servers | 1,024 | 32 + 16 | 512 | $81,728,000 | $79,812.50 |

**A different contract produces a different result.** Suppose all servers in a single order of 64 or more get 5% off. Suppose the smallest rentable IT block is 1 MW. Both terms are invented to test sensitivity.

| Order | Purchase subtotal | Per GPU | Difference per additional GPU vs preceding order | Reserved kW | Monthly rent per GPU |
|---:|---:|---:|---:|---:|---:|
| 32 | $20,432,000 | $79,812.50 | — | 1,000 | $781.25 |
| 64 | $38,944,000 | $76,062.50 | $72,312.50 | 1,000 | $390.63 |
| 128 | $77,888,000 | $76,062.50 | $76,062.50 | 2,000 | $390.63 |

The 64-server order saves $1.92M against the same order without a discount. The jump from 32 to 64 also spreads one assumed capacity commitment over twice as many GPUs. Moving to 128 needs another block. Future analysis should price an actual expansion separately. Two 32-server orders might earn no discount. Existing assets, spare ports, live migration and stranded commitments change that decision.

![Hypothetical five percent all-unit price break with 1 MW blocks](terms.png)

<details><summary>See the base order and 250 kW block comparison</summary>

![Three configurations at constant prices](compare.png)

</details>

## Where the numbers come from

- **Engineering.** [NVIDIA HGX logical design, Tables 6 and 7](https://docs.nvidia.com/reference-architectures/hgx-ai-factory/network-logical-architecture) and [appendix Table 9](https://docs.nvidia.com/reference-architectures/hgx-ai-factory/appendix-node-configurations) were checked on December 23, 2026. Both support the compute switch totals and the north–south inter-switch cable counts. Doubling server count from 32 to 64 takes that cable category from 26 to 256. It is unpriced here.
- **Conflict.** Table 7 implies 2, 6 and 12 converged switches. Table 9 lists 12, 24 and 48. The 64-node narrative describes two. Resolve the scope against an engineering bill of materials before including those switches. A cable count alone cannot determine media cost.
- **Pricing.** [Snapshot 2026-12-21.1](../../../economy/releases/2026-12-21.1.json) supplies estimated server and freight rates and a modeled compute switch rate. Subtotal = nodes × ($600,000 × (1 − discount) + $2,500) + (compute leaves + spines) × $96,000. A GPU here means an installed device. The denominator does not imply equal useful throughput. No matched volume transaction or entitlement to a discount has been verified.
- **Reconciliation.** At 32 nodes the original $21.952M capex less $440k media, $360k front-end network, $240k fit-out and $480k storage gives $20.432M. The omitted lines remain unknown at other sizes. The comparison excludes all of them at every size. This is neither a complete acquisition budget nor a TCO or profitability ranking.
- **Rent.** Round the aggregate server-only estimate of 15 kW × servers up to a whole block. Multiply by the assumed $200 per IT kW-month from the snapshot. Report monthly rent separately. The calculation excludes networking and storage power, reserve margins, cooling and usage charges. A 960 kW server estimate does not demonstrate that an entire 64-server deployment fits in 1 MW.
- **History.** Preserve this edition. Recheck quantity mappings when reference designs change, and price applicability on new offers or expiry. Record region, currency, cadence, quantity, included support, validity, discount basis and source rights. A missing or incompatible price stays missing.

## A second family shows a different step

The [RTX PRO reference design, Figure 4](https://docs.nvidia.com/reference-architectures/enterprise-reference-architecture-overview/reference-architectures-deep-dive) documents the 2-8-5-200 configuration in four-node increments from 4 through 32. At 16 nodes the networks still share a fabric. At the next published step, 20 nodes, they separate. These rows have no matching commercial inputs here. Applying HGX prices or assuming identical service output would be misleading.

![RTX PRO fabric transition at 20 servers](rtx.png)

## Keep the service experiment separate

The earlier single-fleet example explores managed demand, licensing and workforce cost using the original 32-node example. Its 75% and 65% managed sell-through assumptions reverse the build-versus-wholesale comparison. All three paths have negative project NPV at both settings. The 36-month model currently links billed share to power use. Avoid extrapolating it across sizes until staffing, service demand, actual load and contract timing can vary independently.

![Earlier service economics and evidence explorer](decision.png)

## Reproduction and review

The images and tables above are viewable directly on GitHub. For interactive controls, run the following from a full checkout with Node 22.13 or later and Git. The preview command prints a temporary folder containing both standalone pages. Open the generated `compare.html` there. Source templates in this directory need the build step. The preview uses the model from commit `92202cd5c2e5fc4c6c5b70b99ad0fbe3719cfae9`. The published Pages build is unchanged.

```sh
node --test test/deployment-scale.test.js
node docs/research/deployment-scale/preview.js
node docs/research/deployment-scale/ledger-check.mjs --detail
```

**Independent review pending.** Rebuild the two tables from the named inputs, confirm the configuration boundaries, reconcile the disputed switch scope and check matched terms before publication. Vendor references are disclosed above. No vendor endorsement or verified procurement is implied.

**Next useful evidence.** Obtain a comparable pair of itemized proposals at adjacent design steps with explicit inclusions and commitment sizes. Separate the effect of a quantity break from spreading shared facilities and staff. Report the smallest price change that would reverse the decision, and the missing costs that could overwhelm it.
