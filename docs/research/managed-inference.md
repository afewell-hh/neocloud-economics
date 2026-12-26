# When should one GPU server switch to managed inference?

**At 85% wholesale occupancy, metered inference needs 4,623,586 paid requests per month to cover the value of keeping the server rented. Matching a signed $44,000 monthly hosting fee takes 5,500,000.** Between those thresholds, metering improves on wholesale while earning less than the fixed contract.

These are hypothetical requirements for one eight-GPU server. No model has been benchmarked. Neither the token prices nor the request volumes are evidence of a sale. Reject an offer if the workload fails its quality or latency target, even when the arithmetic looks favorable.

## Three ways to sell the same capacity

An operator with 32 servers can keep renting the entire fleet or reserve one server for a tenant's model endpoint. The two endpoint contracts have identical service obligations, costs and launch dates. Only billing changes.

- **Wholesale.** Keep the node available for rental. At 85% occupancy, it bills 8 × 730 × 85% = 4,964 GPU-hours per month.
- **Fixed hosting.** Collect $44,000 per month for reserving the endpoint, assuming a customer commits through month 36 and accepts the agreed capacity limits.
- **Metered inference.** Charge $2 per million input tokens and $8 per million output tokens. Assume each accepted, billable request uses 2,000 input and 500 output tokens. That earns $0.004 for input plus $0.004 for output. Failed requests, retries and cache hits generate no separate invoice here.

The endpoint occupies the entire node through month 36 even at zero traffic. There is no early exit. Never add wholesale rent on that node after activation. Other servers continue wholesale. Assume the rental contract permits releasing one node without penalties, lost cluster bookings or disruption to the remaining 31.

## What a benchmark would need to show

A month contains 730 hours. At 80% busy time, the node has 2,102,400 seconds to complete its paid requests. Divide monthly requests by that budget. The resulting rate is **aggregate successful requests per busy second across the node**. It is independent of the wholesale occupancy used to calculate lost rent.

| Paid requests per month | Input revenue | Output revenue | Required at 50% busy | At 80% | At 100% |
|---|---:|---:|---:|---:|---:|
| 4 million | $16,000 | $16,000 | 3.045 | 1.903 | 1.523 |
| 5.5 million | $22,000 | $22,000 | 4.186 | 2.617 | 2.093 |
| 6 million | $24,000 | $24,000 | 4.567 | 2.854 | 2.284 |

The 85% wholesale break-even volume requires at least 2.200 successful requests per busy second at 80% busy time, rounded up. Exactly 5.5 million requests ties the fixed contract. The next paid request puts metering ahead.

Rates round **up** to 0.001 request per second. Busy time is the share of wall time available for this traffic. It does not measure accelerator utilization. At six million requests, the two invoice lines correspond to 12 billion input and 3 billion output tokens. The fixed fee would still be $44,000 for that same workload if it fits the contract.

Before pricing a real endpoint, pin the model version, precision, context and response length distributions, cache policy, concurrency, batching and redundancy. Replay the arrival pattern. Record time to first token, streaming latency, quality, failures and successful billable completions under load. Count retries against capacity. Monthly averages cannot prove peak demand will fit. If a second node is required, rerun the economics with its displaced rental income.

## How valuable is the rental being displaced?

Each row changes wholesale occupancy while keeping the endpoint offer constant. The first three thresholds give nonnegative incremental net present value (NPV) versus wholesale. Monthly fees and output prices use whole cents. Request counts use whole requests at the unrounded token bill.

| Wholesale occupancy | Minimum fixed fee per month | Minimum metered requests per month | Minimum output price per million at 6M requests | Added NPV at $44,000/month |
|---|---:|---:|---:|---:|
| 60% | $28,880.22 | 3,610,027 | $1.63 | $385,766 |
| 85% | $36,988.69 | 4,623,586 | $4.33 | $178,887 |
| 100% | $41,853.77 | 5,231,721 | $5.96 | $54,759 |

At six million requests and 85% rental occupancy, the input line stays at $24,000. Charging **$4.33 per million output tokens** covers the wholesale alternative. To match fixed hosting requires **$6.67**, since the remaining $20,000 must come from 3,000 million output tokens. Changing request lengths changes both the invoice and the performance test.

## Cash and returns at 85% rental occupancy

Amounts below are incremental to wholesale. Payback is the first calendar month when cumulative undiscounted incremental cash reaches zero after the initial spend. A dash means no payback through month 36. The launch contribution deducts direct service costs, extra power and forgone rent.

| Endpoint contract | Monthly revenue | Launch contribution | Payback month | Added cash by month 36 | Added NPV |
|---|---:|---:|---:|---:|---:|
| Metered, no traffic | $0 | −$38,408 | — | −$1,133,688 | −$943,729 |
| Metered, 4M | $32,000 | −$6,408 | — | −$141,688 | −$127,281 |
| Fixed | $44,000 | $5,592 | 13 | $230,312 | $178,887 |
| Metered, 6M | $48,000 | $9,592 | 10 | $354,312 | $280,943 |

The launch contribution measures the change in monthly gross profit before unchanged fleet costs and startup expense. At four million requests, the $32,000 invoice exceeds the $31,273.20 in lost launch rent. Power and support still leave a monthly loss relative to rental.

The largest cash shortfall relative to wholesale is the initial $40,000 for fixed hosting and six million metered requests. For zero and four million requests, it grows to the full cash loss shown above. All cases stay funded at order and month-ends, with minimum project cash of $2,294,099 in month 2.

**Even six million monthly requests leave the fleet below its 12% return target.** These are total project results, including the other 31 servers.

| Contract | Ending cash | Pre-tax profit | Project NPV |
|---|---:|---:|---:|
| All wholesale | $19,572,175 | −$5,427,825 | −$8,072,683 |
| Metered, no traffic | $18,438,487 | −$6,561,513 | −$9,016,412 |
| Metered, 4M | $19,430,487 | −$5,569,513 | −$8,199,964 |
| Fixed | $19,802,487 | −$5,197,513 | −$7,893,796 |
| Metered, 6M | $19,926,487 | −$5,073,513 | −$7,791,740 |

## Reproduce the switch

Run `node docs/research/managed-inference.mjs` from the repository root. The [calculation](managed-inference.mjs) uses the [2026-12-21.1 snapshot](../../economy/releases/2026-12-21.1.json) and [Spectrum-X wholesale model](../../economy/model.js) at base revision `aaba9e5`. It checks both sides of the price and request thresholds and reconstructs each monthly change from the stated units.

1. Start with $25 million equity and 36 calendar months, no debt, tax or resale. Rent starts in month 3. Expense $40,000 at the end of month 3 for 500 engineering hours at $80. Keep collecting wholesale rent through month 5 while preparing the service.
2. Switch at the start of month 6. Budget $7,000 monthly for incremental operations, software, networking and support through month 36. Assume no further variable fees or new equipment. Keep CPU and network investments from other studies separate.
3. Budget the dedicated server at its full 15 kW IT draw throughout, even at zero demand. Wholesale already accounts for 35% idle power plus 65% scaled by occupancy. At 85%, extra monthly power costs 15 × 0.65 × (1 − 0.85) × 1.25 × 730 × $0.1007 = $134.39. This conservative ceiling avoids claiming measured power savings.
4. Subtract one node's rent at $6.30 net per billed GPU-hour, falling to $5.67 in month 15 and $5.103 in month 27. Endpoint prices stay constant by assumption. Fixed hosting adds $44,000 − $7,000 − $134.39 − 4,964 × $6.30 = $5,592.41 in month 6.
5. Discount each incremental month-end flow by dividing by 1.12^(month/12). Add the result to wholesale NPV. Keep the existing depreciation and shared costs unchanged. All amounts are nominal USD, calculated before display rounding.

No vendor relationships were reported. Demand, model rights, serving performance, contract terms and costs require verification before applying these thresholds.
