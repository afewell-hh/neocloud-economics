# When does tenant turnover justify on-demand network segmentation?

**At eight handoffs per month, keep the existing templates if rent already runs during the change.** If faster handoffs create extra paid usage, the choice can swing twice. In this worked example, building automation leads at 10% of saved time sold. Licensing leads at 50% because it starts earning two months sooner.

All staffing, timing, costs and sales scenarios below are hypothetical. The comparison makes no claim about a vendor's capabilities or prices.

## Start with the contract

A handoff transfers one block of four eight-GPU servers from one tenant to another. Count the completed transfer once, including removal of the previous assignment, application of the new tenant policy and acceptance checks. The operator already has a fabric and approved templates. Compare those with an integrated licensed service and an internally built service that can allocate segments on demand.

Require equivalent tenant isolation, policy coverage, audit records, recovery procedures and delivery deadlines. Exclude any option that fails a requirement before comparing cost. Assume the same fabric supports all three without new equipment. No value is assigned to any particular protocol, throughput increase or customer premium.

Each automated handoff saves **three elapsed hours × 32 GPUs = 96 GPU-hours**. Staff effort is measured separately. Eight handoffs release 768 GPU-hours a month.

- If the tenant already pays through the change, the earlier handoff adds no rent. Use zero also when the next tenant is unavailable or another task delays acceptance.
- If billing starts on acceptance and the booking ends at a fixed time, count only additional sold hours. At 50% recovery the operator bills 384 extra GPU-hours per month. Moving an unchanged booking earlier adds zero hours.
- Do not add the same hours to [server setup](server-setup.md). If both tasks run in parallel, only the change in the actual start of billing counts.

## Which option leads?

The table ranks 36-month net present value (NPV) at each whole monthly count from 0 to 32. The upper limit represents four changes per four-node block per month on average. Hold volume constant. A sold share is a fraction of saved hours, never a probability.

| Saved hours sold | Keep templates | License and integrate | Build internally |
|---|---:|---:|---:|
| 0% | 0–9 | Never leads | 10–32 |
| 50% | 0–4 | 5–32 | Never leads |
| 100% | 0–2 | 3–32 | Never leads |

**At eight handoffs**, build first beats templates at 8.88% recovery and license first beats templates at 9.99%. License only overtakes build at **23.44%**. These are the first qualifying shares in steps of 0.01 percentage point. The figures show where the arithmetic switches under these assumptions. Actual demand is unknown. The choice changes because the earlier launch matters more as each hour becomes more valuable.

**What if payroll stays fixed?** Remove all incremental handoff wages from every option, keeping startup and recurring platform costs. At eight handoffs the minimum recovery to beat templates rises to 47.23% for license and 50.14% for build. Without new billings or avoidable expense, both investments lose money.

## What changes in the ledger?

All figures below use eight handoffs per month. Added gross profit in month 6 includes avoided labor and additional rent less incremental power and direct recurring expense. Payback is the first calendar month when cumulative undiscounted cash relative to templates reaches zero after investment. Dashes mean no payback through month 36.

| Sold | Option | Added gross profit in month 6 | Payback month | Added cash by month 36 | Added NPV |
|---|---|---:|---:|---:|---:|
| 0% | License | $0 | — | −$12,000 | −$11,775 |
| 0% | Build | $1,160 | — | −$4,040 | −$9,655 |
| 50% | License | $2,360 | 9 | $58,390 | $47,161 |
| 50% | Build | $3,520 | 17 | $61,629 | $44,757 |
| 100% | License | $4,721 | 6 | $128,780 | $106,097 |
| 100% | Build | $5,881 | 12 | $127,299 | $99,169 |

At 50% recovery, build adds more ending cash, while license earns more in present value. The following table includes the whole project at that same recovery. **Every option stays funded and misses the 12% hurdle.** The low point is month 2, when investment also creates the largest cash gap relative to templates. Balances include the order and month-ends only.

| Option | Minimum cash | Ending cash | Pre-tax profit | Project NPV |
|---|---:|---:|---:|---:|
| Templates | $2,294,099 | $19,506,895 | −$5,493,105 | −$8,127,216 |
| License | $2,282,099 | $19,565,285 | −$5,434,715 | −$8,080,055 |
| Build | $2,254,099 | $19,568,524 | −$5,431,476 | −$8,082,459 |

## Reproduce the decision

Run `node docs/research/tenant-segmentation.mjs` from the repository root. The [calculation](tenant-segmentation.mjs) uses the [2026-12-21.1 snapshot](../../economy/releases/2026-12-21.1.json) and [wholesale engine](../../economy/model.js) at revision `fcd1770`. It checks all 33 volumes at each tabulated share, adjacent share thresholds, energy, repricing, payback and cash. Amounts are nominal pre-tax USD, rounded for display.

| Option | Prepaid work at end of month 2 | First month in use | Monthly platform cost | Paid staff hours per handoff |
|---|---:|---:|---:|---:|
| Existing templates | $0 | 3 | $0 | 3 |
| License | 150 integration hours × $80 = $12,000 | 4 | $1,600 | 0.5 |
| Build | 500 engineering hours × $80 = $40,000 | 6 | $600 | 0.25 |

Expense startup when paid. Use templates from month 3 until automation goes live. Platform cost starts at launch and includes support and maintenance. Assume sufficient engineering capacity. No extra setup fee, renewal benefit or change in rental price is assumed. Treat $80 per staff hour as avoidable contractor expense **outside** existing staffing and fabric support. At eight changes, templates add $1,920 monthly expense for 34 months to the base wholesale ledger. Comparing automation directly to the unadjusted fleet would omit that expense from the alternative.

For license in month 6 at 50%, saved labor is 8 × (3 − 0.5) × $80 = $1,600, exactly covering the platform bill. Incremental electricity per sold GPU-hour is 15 kW per server × 65% above idle × 1.25 facility multiplier × $0.1007/kWh ÷ 8 GPUs = $0.15341015625. Assume only paid extra hours move from idle to active power. The 384 extra hours contribute 384 × ($6.30 − $0.15341015625) = $2,360.29.

Use the same net rental rate as the fleet, falling to $5.67 in month 15 and $5.103 in month 27 regardless of automation launch. Discount month-end differences by dividing each by 1.12^(month/12), including startup. There is no debt, tax or resale. At 85% baseline utilization the fleet has 256 × 730 × 15% = 28,032 unbilled GPU-hours per operating month. The largest scenario adds 3,072. Aggregate headroom alone cannot establish that four adjacent nodes and a buyer are available together.

Before using the comparison, check the contract clock, actual handoff log, next booking, critical path, staffing invoices, implementation schedule and full platform terms. Measure any retries, overages or hardware changes separately. Demand and vendor suitability remain open. No vendor relationships were reported.
