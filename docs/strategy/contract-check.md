# When does $8 earn more than $9 per GPU-hour?

**Operator exercise · December 23, 2026 · Hypothetical wholesale offers**

At a steady **75% use**, the $8 offer pays the operator **$9,344 more a month**. At a steady **76%**, the $9 offer pays **$7,475 more**.

**Check the reset period before picking an offer.** In this example the minimum applies each month. The monthly tie is 75.56% use. Apply the contract to each month separately. An annual average can point to the wrong choice.

## Compare the monthly invoices

Under either offer, a customer has exclusive access to 256 GPUs for 34 months after two months of setup. Both prices are fixed, net of concessions, in US dollars. Assume full collection at each month end, no credits, no rollover and no resale of unused hours.

- **A · $8 with a minimum.** Bill the greater of hours used and 85% of that month's available GPU-hours. Hours above the minimum also cost $8.
- **B · $9 as used.** Bill only hours used.

Each operating month has 32 servers × 8 GPUs × 730 hours = **186,880 available GPU-hours**. At 75% use the customer runs 140,160 GPU-hours.

| One month at 75% use | A · Minimum | B · As used |
|---|---:|---:|
| Billed GPU-hours | 158,848 | 140,160 |
| Paid but unused GPU-hours | 18,688 | 0 |
| Customer pays / operator receives | $1,270,784 | $1,261,440 |
| Customer cost per **used** GPU-hour | $9.07 | $9.00 |

The operator's extra $9,344 is the customer's extra bill. At 75% use, the same fleet draws an estimated 577.5 kW under either offer. The customer pays for the idle reservation under A.

## Would either contract cover a new build?

The 36-month scenario counts setup costs and discounts future cash flows at 12% a year. Positive project net present value (NPV) clears that modeled return requirement. The two price thresholds below use **billed** GPU-hours.

| At steady 75% use | A | B |
|---|---:|---:|
| Rate to cover undiscounted costs | $6.71 | $7.61 |
| Rate for zero NPV at 12% | $7.54 | $8.54 |
| Project NPV at the offered price | +$2.08M | +$1.82M |

The same $36.25M of ownership costs is spread over more billed hours under A. The rates are rounded for comparison. These are whole-project estimates. Pricing spare capacity on an existing fleet is a different decision.

## The same average use can reverse the result

At the tie, the $8 minimum and the $9 usage charge bring in the same amount per available GPU-hour. Divide $8 × 85% by $9 to get 75.56%. Above 85%, both offers bill the same hours and B pays more.

| Two months, both averaging 76% use | A receives | B receives | Higher receipts |
|---|---:|---:|---:|
| 76% then 76% | $2,541,568 | $2,556,518 | B by $14,950 |
| 60% then 92% | $2,646,221 | $2,556,518 | A by $89,702 |

A bills 85% in the quiet month and 92% in the busy one. B bills 60% and 92%. If the minimum applies across the two months together, A would bill 85% overall and the operator would earn more under B. Differences use unrounded invoices.

**Ask for the billing clause and a monthly demand profile.** Check downtime credits, how unused commitments expire and whether the operator can resell idle hours. A single annual average cannot settle this comparison.

**Evidence boundary.** Neither offer is a market observation. Usage is assumed. Power is estimated separately from billing. The [dated inputs](../../economy/releases/2026-12-21.1.json) include estimated hardware costs and a regional electricity benchmark. Actual demand, equipment quotes, tariff and meter readings are unknown. [Reproduce the numbers and inspect the assumptions](contract-math.md).
