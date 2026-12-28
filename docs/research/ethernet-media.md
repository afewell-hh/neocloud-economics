# What changes the price of a 32-node GPU fabric?

**Ask for two prices on the same switch design before changing hardware.** Price the approved original optics, then an explicitly supported alternative on the same routes. Repeat on the competing fabric. This separates a chassis decision from an optics purchasing decision.

In one seller's examples, the NVIDIA SN5600 costs $11,251 more per switch than a 64-port open-network alternative. Across 12 switches that is $135,012. If both options qualify for the same job and the buyer can use third-party optics, a $440 difference per switch-side transceiver adds up to $337,920 across 768 modules. A fabric that accepts the same optics as its competitor gets no such advantage.

Hedgehog sponsors NeoCloud Economics. This follow-up to the [catalog audit](catalog-evidence.md) uses public listings and NVIDIA's design counts. No sponsor price estimates enter the calculations. No fleet quote, measured performance, discount entitlement or guaranteed compatibility is established.

## How much room is there to discount switches?

The table compares public unit asks within a seller. Each row has a different product or commercial scope. A positive difference means NVIDIA is higher. These are 64-port 800G Ethernet examples. They do not establish equal performance or software rights.

| Seller | NVIDIA | Alternative | Difference per switch |
|---|---:|---:|---:|
| NADDOD | SN5600 $55,250 | N9500-64OC $43,999 | +$11,251 |
| NADDOD | SN5610 $71,999 | N9500-64OC $43,999 | +$28,000 |
| Colfax Direct | SN5610 $68,000 | Edgecore AIS800-64O $70,550 | −$2,550 |

Even with the same SN5610 order code, changing sellers and alternative products changes the sign. The N9500 is the seller's own offering. The site models SN5600. SN5610 is a separate procurement lead, with no automatic substitution. The [NVIDIA ordering guide](https://networking-docs.nvidia.com/sn5000hw/ordering-information) marks the AC SN5600 part below end of life. Remaining support and fleet availability require confirmation.

Hardware Nation shows a **26.39% reduction** from its stated $87,125 MSRP to $64,129.33 for SN5610. That is one public markdown. It does not establish what another buyer can negotiate, whether the seller has 12 units or whether whitebox suppliers offer less discount. Do not subtract it again from a web price.

**How much further would the higher ask need to fall?** Calculate one minus the alternative's net price divided by the starting NVIDIA ask. Keep each seller's pair intact.

| NADDOD pair | Alternative unchanged | Alternative also discounted 10% |
|---|---:|---:|
| SN5600 vs N9500 | 20.36% | 28.33% |
| SN5610 vs N9500 | 38.89% | 45.00% |
| 50 m original vs compatible module | 36.70% | 43.03% |
| 100 m original vs compatible module | 68.21% | 71.39% |

Read each row from left to right. The first percentage holds the alternative at its posted price. The last percentage assumes the alternative gets 10% off. These are break-even requirements. Actual net terms remain unknown.

## Count the two ends correctly

[NVIDIA HGX AI Factory, tables 5 and 6](https://docs.nvidia.com/reference-architectures/hgx-ai-factory/network-logical-architecture) gives the following aggregate counts across both compute planes for 32 B300 servers. The eight leaves and four spines have 768 switch cages in total. Each server has eight compute adapters. The reference splits each 800G port into two 400G connections.

| Compute segment | Host modules | Switch modules | Cable counts in table 6 |
|---|---:|---:|---:|
| Servers to leaves | 256 | 256 | 512 |
| Leaves to spines | 0 | 512 | 512 |
| Total | 256 | 768 | 1,024 |

The 512 switch-to-switch modules already include both ends. Do not double them again. Table 6 also labels 32 uplinks per leaf at 400G, which does not reconcile literally with 512 switch-to-switch cables across eight leaves. We use its explicit module totals, cross-checked against 12 × 64 cages. Obtain a port map before ordering. Management, storage and north-south networks are outside these totals.

## What the optics comparison can support

Compare original and third-party modules marketed against the same NVIDIA part number at the same seller. Both pairs are finned twin-port OSFP products with two 400G optical paths. [NVIDIA's single-mode guide](https://networking-docs.nvidia.com/800gmms4x00ns/overview) describes use with Spectrum-4. Seller descriptions of the compatible products include Ethernet capability, although the selected listings are headed as InfiniBand. Require the exact Ethernet qualification, coding, connector, cooling and firmware combination. Vendor coding alone does not prove fit to a different switch.

| NADDOD module comparison | Original | Compatible | Per module | 512 interswitch ends | All 768 switch ends |
|---|---:|---:|---:|---:|---:|
| 50 m multimode, 2×SR4 | $1,199 | $759 | $440 | $225,280 | $337,920 |
| 100 m single-mode, 2×DR4 | $2,199 | $699 | $1,500 | $768,000 | $1,152,000 |

The 100 m price spread reflects these specific offers. Do not extrapolate it to other distances, other part suffixes or a typical whitebox discount. As a separate cross-check, the N9500 page itself illustrates a $799 50 m module labeled for Arista. This is neither the $759 part nor evidence that either is supported in a particular deployment.

- **Same qualified optics on both switches.** The optics difference is zero. The SN5600 versus N9500 chassis difference remains $135,012.
- **Different sourcing policies.** If only the 512 interswitch ends change from original to compatible, the combined switch and module difference becomes $360,292 for 50 m or $903,012 for 100 m. If all 768 change it becomes $472,932 or $1,287,012. These are conditional purchase differences, excluding licenses, support, cables, installation and spares. They are not qualified bills of materials.
- **Different layouts.** Hold host optics fixed only if both designs really use the same adapters and compatible counterparts. A direct-attach cable replaces the relevant pluggables and fiber. Remove them from the counts and price the cable assembly once. Price actual lengths and breakout groups separately. Do not multiply a finned switch price by all 1,024 modules.

The [snapshot](../../economy/releases/2026-12-21.1.json) uses one $440,000 Ethernet media allowance for the cluster. Dividing by 768 leaves **$572.92 per switch module** before a single host module or cable. At the selected compatible asks the switch modules alone cost $582,912 multimode or $536,832 single-mode. This calls for a route-specific allowance in an all-optical case. It does not rule out a lower negotiated, bundled or mixed-copper design.

## Evidence log and fallback

Observed December 28, 2026 UTC. Event IDs below share the prefix EM-20261228-. Values are public USD unit asks from opened pages, excluding any unverified adjustment for tax, shipping, geography, stock, quantity or negotiated terms. A page and its search snippet can differ. Preserve the dated observation for comparison only. If terms change or disappear, leave current pricing unknown and request comparable written offers before relying on it. No purchase or outreach was made.

| ID | Seller and part | USD each | Coverage and limits |
|---|---|---:|---|
| N1 | [NADDOD SN5600](https://www.naddod.com/products/nvidia-networking/102424) 920-9N42F-00RI-7C0 | 55,250 | AC, Cumulus authentication, seller describes one year of service. Confirm lifecycle. |
| N2 | [NADDOD SN5610](https://www.naddod.com/products/nvidia-networking/104503) 920-9N42F-00RI-3C1 | 71,999 | AC, Cumulus authentication, seller describes three years of service. |
| N3 | [NADDOD N9500-64OC](https://www.naddod.com/products/102322.html) | 43,999 | Tomahawk 5. Listing references Enterprise SONiC and ONIE. Verify included license and service separately. |
| C1 | [Colfax SN5610](https://www.colfaxdirect.com/store/pc/viewPrd.asp?idcategory=7&idproduct=4326) 920-9N42F-00RI-3C1 | 68,000 | Support and entitlement scope unconfirmed. |
| C2 | [Colfax Edgecore](https://www.colfaxdirect.com/store/pc/viewPrd.asp?idcategory=0&idproduct=4174) AIS800-64O-AF-UN | 70,550 | ONIE, 64 OSFP800 cages. Software bundle and support unconfirmed. |
| H1 | [Hardware Nation SN5610](https://hardwarenation.com/products/switches-bridges/nvidia-switches/page/4/?page=1) 920-9N42F-00RI-3C1 | 64,129.33 | Category listing. MSRP $87,125. Verify SKU if pagination changes. |
| H2 | [Hardware Nation Celestica DS5000](https://hardwarenation.com/products/switches-bridges/800g-ethernet-switches/?page=1) R4028-F9001-A1 | 58,822.08 | 64 OSFP, check availability and entitlements. Independent alternative to the Edgecore example. |
| I1 | [IT Bargain Center SN5600](https://www.itbargaincenter.com/collections/nvidia-spectrum-switches/products/920-9n42f-00ri-7c0) | 61,775 | New, call for availability. [Another path](https://www.itbargaincenter.com/collections/nvidia-spectrum-4-sn5000-switches/products/920-9n42f-00ri-7c0) displayed $70,003 for the same part. Treat as one inconsistent source. |
| M1 | [NADDOD NVIDIA MMA4Z00-NS](https://www.naddod.com/products/nvidia-networking/102807) | 1,199 | Original, 850 nm, 50 m. |
| M2 | [NADDOD compatible MMA4Z00-NS](https://www.naddod.com/products/101489.html) | 759 | OSFP-800G-2xSR4H, 850 nm, 50 m. |
| S1 | [NADDOD NVIDIA MMS4X00-NS](https://www.naddod.com/products/nvidia-networking/102215) | 2,199 | Original, 1310 nm, 100 m. |
| S2 | [NADDOD compatible MMS4X00-NS](https://www.naddod.com/products/101945.html) | 699 | OSFP-800G-2xDR4H, 1310 nm, 100 m. |

For written comparisons require identical service windows, network operating system rights, replacement turnaround, acceptance tests and firmware support. [NVIDIA's third-party policy](https://docs.nvidia.com/enterprise-support-and-services-user-guide/references-and-guidelines/) excludes coverage of third-party products themselves. It does not by itself establish loss of support for an entire fabric. Obtain the escalation boundary in writing. Compare any extra support cost with the upfront difference over the same term.

Run `node docs/research/ethernet-media.mjs` for the [arithmetic checks](ethernet-media.mjs). No market average is calculated from unmatched offers.
