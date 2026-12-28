# Would the two Ethernet fabrics cost the same on matched bids?

**The available evidence cannot establish a fleet price advantage.** With equal switch counts, media costs, operating expenses and readiness, the modeled $691,200 advantage for the OCP example comes entirely from two switch price inputs. Set the prices equal and the 32-node Ethernet cases tie. The two public asking prices below are close together and do not corroborate the modeled gap. Their terms are too different to establish parity either. Before choosing, ask what each bid includes and when service can start.

Hedgehog sponsors NeoCloud Economics. Its published estimates supply both reference switch prices. This audit traces ten inputs citing sponsor material in [snapshot 2026-12-21.1](../../economy/releases/2026-12-21.1.json). It does not establish who chose the defaults or a market price. No customer or supplier quotes were provided.

## What changes the answer?

Use 12 switches per Ethernet fabric, equal $440,000 cluster media allowances, equal $12,000 monthly network operations from month one, two months of commissioning, no debt and a 12% annual effective hurdle. The 36-month project includes two commissioning months and 34 selling months. Monthly network expenses, including the extra costs tested below, are paid at the close of every month from 1 through 36. These are controlled tests, with no assumed advantage in delivered work or demand. Hardware qualification remains open.

**OCP example minus Spectrum-X**, USD. Positive means the OCP example leads on that measure. Each row changes only the named input relative to the reference. Figures round after subtraction.

| Test | Ending cash difference | Total pre-tax profit difference | Project NPV difference |
|---|---:|---:|---:|
| Reference, $38,400 vs $96,000 per switch | +691,200 | +691,200 | +691,200 |
| Match either unit price | 0 | 0 | 0 |
| Exchange the two prices | −691,200 | −691,200 | −691,200 |
| Additional $20,000/month on OCP | −28,800 | −28,800 | +83,705 |
| Additional $23,000/month on OCP | −136,800 | −136,800 | −7,419 |
| One extra month to OCP readiness | −95,032 | −95,032 | −101,248 |

The initial saving is 12 × ($96,000 − $38,400). The model resells servers only. Both projects fully depreciate the switch purchase and face the same other costs. The cash and profit advantage disappears at **$19,200 extra per month** over 36 months. For NPV, divide $691,200 by the sum of 1.12 raised to −m/12 over months 1–36, or 30.374754. The limit is **$22,755.74 extra per month**, equivalent to $34,755.74 total with the $12,000 base. A later cash payment weighs less in present value. These limits depend on the purchase gap, payment dates and hurdle.

The readiness test loses a selling month within the fixed horizon, changes power and moves repricing dates. It describes a consequence of delay, not which vendor ships faster. The reference wholesale NPVs are −$8,072,683 for Spectrum-X and −$7,381,483 for OCP. Neither clears the hurdle.

## Try two actual offers privately

1. Require the same endpoint coverage, throughput, availability, installation, acceptance date and service term. Check supported switch and adapter versions, breakout and optics counts, airflow, site power, spare units, software entitlements, renewal rates, support response and staff coverage. Exclude an unqualified design before comparing price.
2. Use **Edit prices and financing** in a fresh simulator session before ordering. For each fabric enter net USD per switch and total monthly network cost for the cluster, replacing the allowance. Include required licenses, support and labor exactly once. Do not add an included license again or confuse fabric software with the separate managed service fee.
3. The Ethernet media input is shared. If the two bills differ, run separate cases with each media amount and record the corresponding fabric's result. Different switch counts, uneven renewal schedules or bundled financing need a separately reconciled cash-flow comparison. Keep missing prices unknown. Use authorized figures locally and avoid sharing saved inputs or exports.
4. Check the sign against the cheaper of the feasible alternatives. In a synthetic input test, A at $60,000 per switch and $14,000 monthly versus B at $55,000 and $16,000 gives B $60,000 less upfront spend but $12,000 less ending cash and about $750 lower NPV. Reversing these inputs reverses the results.

## Trace the ten inputs

The snapshot lists four sponsor sources. Three appear in input source arrays. The [planner](https://plan.hedgehog.cloud/) is a methodology reference with no direct input links. Its live page yielded no verifiable numerical terms in this check. A source link can supply context without supplying the number.

| Inputs | Source contribution | Decision for the next review |
|---|---|---|
| `sx`, `oc` | [Sponsor network model](https://hedgehog.cloud/blog/network-capex-is-the-smallest-line-on-your-ai-cluster-bom-and-the-one-that-determines-what-every-other-dollar-can-earn) supplies approximately $1,500 and $600 per 800G port. Each is multiplied by 64. [NVIDIA](https://docs.nvidia.com/reference-architectures/hgx-ai-factory/network-logical-architecture) and [OCP](https://www.opencompute.org/documents/ocp-open-cluster-designs-aligned-ai-training-fabric-ra-pdf) provide design context. Matching switch count and radix on OCP is a scenario choice. | Keep the dated examples. Flag shared provenance beside comparisons. A matched current fleet cost remains unknown. Require comparable offers before replacing either value. |
| `sxDelay`, `ocDelay`, `ibDelay` | [Sponsor timing example](https://hedgehog.cloud/blog/time-to-gpu-value-what-reference-architecture-zero-touch-provisioning-is-worth) discusses a two-month deployment case. Equal two-month readiness across three fabrics is a site assumption. | Retain as an equal-start control. Substitute actual funding, delivery and acceptance milestones. No supplier speed claim. |
| `fill` | The timing example uses 85% utilization in revenue calculations. The simulator converts that to sell-through and also uses it to scale power above idle. | Clarify both uses. Obtain billed hours and power measurements separately. |
| `hurdle` | The timing example discusses a 12% cost of capital. The site uses 12% as an annual effective unlevered discount rate. | Retain as an editable scenario. Use the operator's investment criterion. A borrowing rate alone does not establish it. |
| `reserved` | [Sponsor rental model](https://hedgehog.cloud/blog/the-sell-math-how-clustermax-2-0-ratings-translate-into-revenue?hs_amp=true) gives a $7 B300 one-year example per GPU-hour. [Avaron](https://avaron.ai/gpu/b300) provides term context and requires a quote. | Keep labeled as modeled. Actual negotiated proceeds are unknown. |
| `haircut` | The 10% reduction is a site assumption. Neither term context nor tier modeling establishes a discount. | Show the net starting rate of $6.30 and a zero-discount control. Avoid applying the reduction to an already net offer. |
| `premium` | The $9 managed rate is an assumption, distinct from the sponsor's $9.31 tier example and [Runpod's](https://www.runpod.io/gpu-models/b300) $9.29 public, uncommitted B300 rate. | Keep realized proceeds unknown until workload, duration, availability and service coverage match. No automatic rating benefit. |

## Public evidence screen

Checked 2026-12-28 UTC. No transactions verified. These observations are excluded from the calculations. Amounts are displayed asking prices in USD. For both switch pages, tax, freight, duration of software entitlement, support coverage, destination and 12-unit stock were unverified. No adjustment to normalize these gaps is assumed.

| Event | Source and coverage | Value | Terms and limits | Fallback |
|---|---|---|---|---|
| SN5600-7C0-20261228 | [NVIDIA ordering guide](https://networking-docs.nvidia.com/sn5000hw/ordering-information), AC SKU 920-9N42F-00RI-7C0 | End of life | One part number. The reference specifies a family. No support end date inferred. | Check current ordering status under [#200](https://github.com/afewell-hh/neocloud-economics/issues/200). |
| ITBC-7C0-20261228 | [IT Bargain Center](https://www.itbargaincenter.com/collections/nvidia-spectrum-4-sn5000-switches/products/920-9n42f-00ri-7c0), same SKU | $70,003 per switch | New, availability requires confirmation. Cumulus authentication alone does not establish the service term. | Withhold fleet price pending matched offers. |
| AIS800-64O-20261228 | [Colfax Direct](https://www.colfaxdirect.com/store/pc/viewPrd.asp?idcategory=7&idproduct=4174), Edgecore AIS800-64O-AF-UN | $70,550 per switch | 64 OSFP800 ports. Condition and availability unconfirmed. No qualification for the modeled deployment established. | Withhold fleet price pending qualification and matched offers. |
| RUNPOD-B300-20261228 | Runpod B300 link above | $9.29 per GPU-hour | On demand, billed per second, no commitment. Region, capacity, taxes and fleet support unverified. | Leave realized managed rate unknown. |
| AVARON-B300-20261228 | Avaron B300 link above | Quote only | Dedicated, 1–5 years. Quantity, start, taxes and support require offer terms. | Leave wholesale price unknown. |

Do not subtract these listings to rank the vendors. The commercial scope is unmatched. The [evidence standard](../../STANDARD.md) requires comparable independent sellers before aggregating a market range.

## Could the service decision change?

Run `node docs/research/catalog-evidence.mjs` to [reproduce the controls](catalog-evidence.mjs). Tests use the pinned data and repository model. The following are isolated assumptions, not confidence intervals. Service investment occurs at the first selling month's close, as in the impact report.

- Holding other inputs fixed, raising the reserved reference from $7 to $8 lifts Spectrum-X wholesale NPV from −$8,072,683 to −$4,355,362. Wholesale then beats building the managed platform at −$4,647,980. At the original $7, building leads at −$5,593,761.
- Separately, cutting the managed rate from $9 to $8 reduces build NPV to −$8,310,957. Wholesale again leads. These are relative rankings among three negative-NPV choices.
- With 75% and 95% wholesale fill, wholesale NPV spans −$11,052,577 to −$5,092,788. The change includes both sales and power. Changing only the hurdle from 8% to 16% moves NPV from −$7,285,617 to −$8,782,562 with unchanged cash and profit.
- The script also varies the haircut, tests a delay on each fabric and reports ending cash and pre-tax profit. Common revenue changes cancel between equally ready Ethernet fleets on the same service path.

## Where the inputs travel

At [77d37a5](https://github.com/afewell-hh/neocloud-economics/tree/77d37a504e35dda8ced3ef9b84120e1519d4967b), distinguish a displayed source, a calculated dependency and a value stored for replay.

| Surface | Inheritance and limits |
|---|---|
| Reference catalog, simulator and company export | The catalog carries all ten. The selected fabric uses its switch price and delay, with a separate InfiniBand price. Wholesale uses reserved price, haircut and fill. Managed periods use premium and separate managed fill. Hurdle affects discounted results. The company export includes the snapshot and state. |
| Procurement and Service Strategy | Procurement uses the selected fabric and catalog service path with bid overrides. Strategy starts from Spectrum-X wholesale and its hurdle. Individual studies can override fill or replace revenue. Shared capital can cancel in incremental results while still affecting project value. |
| Services and market outlook | Services uses the selected fabric, wholesale baseline and hurdle, with an explicit managed rate and share. Outlook precomputes Spectrum-X cases with its own $9 rate. A repeated number alone does not prove a live input link. |
| Stress tests | Wholesale sweeps net rate and fill with no haircut. Contract stress and the mixed rental simulator use their own billing and workload inputs, retaining fleet costs, readiness and discounting. The projection export carries parameters beyond those driving sales. |
| Articles and one-month Explorer | The one-month split uses standalone terms. The hourly article links a separate pinned 36-month comparison using Spectrum-X costs, delay and hurdle. The return-window example embeds precomputed results. Article text and embedded tables require review if assumptions change. |
| Backups, print and shared cases | Procurement, strategy and service cases can bind selections to snapshot versions. Preserve replay and source context. Explain funding and assumptions beside exported results without modifying old payloads. |

See [#195](https://github.com/afewell-hh/neocloud-economics/issues/195) for disclosure scope and [#199](https://github.com/afewell-hh/neocloud-economics/issues/199) for the proposed site notice. No snapshot or live setting changes here.
