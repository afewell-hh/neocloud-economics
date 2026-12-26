# Should a dedicated GPU rental include server setup?

**At 12 paid setups a month, licensing adds $38,102 of net present value over customer setup.** Manual assistance adds $32,906. Just $200 more monthly support expense would reduce the licensed option to $32,616 and put manual assistance ahead. Get the full support terms before choosing.

This is a hypothetical exercise for a new operator. All service prices, demand, time estimates and costs below are invented for sensitivity testing. There are no vendor quotes, observed purchases or measured productivity gains here.

## What the customer buys

A tenant rents dedicated nodes and can install its own system. One paid job means preparing **one node** with an agreed image, checking that it starts and handing it back within the agreed maintenance window. A repeat request counts only if separately billable. Assume identical acceptance criteria, staffing coverage and rollback obligations for the three provider options. Exclude any option that cannot meet them.

Rent continues during setup. Finishing sooner gives the tenant time back, but earns the operator **zero extra rental hours**. The tenant still handles setup before a provider option launches. Assume the provider sells no interim manual service while waiting for automation. No credit for customer labor saved, renewals, higher GPU rates or utilization. Existing hardware and power use stay fixed.

## Where the choice changes

At $250 per accepted job, take a constant number of requests each service month. Test zero through 32 jobs, a scenario limit of one per fleet node per month. These counts describe events, independent of the share of GPU-hours billed.

| Jobs per month | Highest incremental NPV | Why |
|---|---|---|
| 0 | Customer setup | Avoid all provider setup costs. |
| 1–10 | Manual assistance | Low initial outlay and an earlier launch outweigh the labor cost. |
| 11–32 | License and integrate | Saved delivery labor covers the monthly minimum and the launch delay. |

Internal automation beats manual at 13 jobs, yet never leads all four options in the tested range. At 12 jobs it has the highest monthly margin and the lowest NPV of the three paid options. The two selling months lost relative to manual assistance and upfront engineering bill matter.

| Provider option | Minimum fee at 12 jobs | Minimum jobs at $250 | First volume matching or beating manual at $250 |
|---|---:|---:|---:|
| Manual | $153.46 | 1 | Same option |
| License | $134.25 | 6 | 11 |
| Build | $153.11 | 7 | 13 |

The first two thresholds match or exceed customer setup on incremental NPV. They say how much revenue is required. Whether anyone will pay remains open.

**How much room is there for error?** At 12 jobs and $250 per job, change one assumption at a time.

- With delivery labor at $75 per hour, license still beats manual with $189.42 of additional monthly support expense. At $189.43 extra, manual wins.
- With the original fixed costs, manual wins at $64.95 per delivery hour. License wins at $64.96. Only ongoing labor varies here. Startup engineering and training remain prepaid at the original amounts.

**What if setup is included for free?** At 12 jobs per month, incremental NPV falls to −$52,303 for manual, −$44,190 for license and −$48,628 for build. None pays back within 36 months. A bundled offer needs evidence of another benefit worth at least that much in present value. For example, count the incremental contribution from a retained contract only after deducting the alternative rental income it displaces.

## Assumptions and timing

Use the [2026-12-21.1 snapshot](../../economy/releases/2026-12-21.1.json) and [wholesale engine](../../economy/model.js) at base revision `cec2b45`. The 32-server Spectrum-X fleet starts with $25 million equity, no debt and a 36-month horizon. Rent starts in month 3 at $6.30 net per billed GPU-hour with 85% utilization and 10% annual operating-age decay. Keep the same wholesale business throughout. Setup is an add-on.

Pay and expense startup at the end of month 2. Assume prepaid project work, then collect fees and pay direct costs at each service month-end through month 36. All amounts are nominal pre-tax USD. Each incremental labor hour costs $75 fully loaded.

| Option | Startup work | Startup cost | First sales month | Fixed cost per live month | Delivery hours per job |
|---|---|---:|---:|---:|---:|
| Customer setup | None | $0 | None | $0 | 0 |
| Manual | 16 operations hours for procedures and checks | $1,200 | 3 | $0 | 2 |
| License | 60 engineering hours for integration | $4,500 | 4 | $1,000 license minimum | 0.5 |
| Build | 400 engineering hours for development and integration | $30,000 | 5 | $500 maintenance | 0.25 |

Assume parallel engineering capacity for the build, no additional hardware or license overages and routine support included in the stated costs. The labor savings require genuinely avoidable expense. If salaried hours are committed anyway, measure the alternative use of that time before treating it as cash saved.

## Cash and returns at 12 jobs × $250

Each provider option bills $3,000 per live month. Monthly gross profit deducts delivery labor and direct recurring costs. Startup is separate. Payback is the first calendar month when cumulative undiscounted incremental cash reaches zero after spending. Manual recovers exactly $1,200 in month 3 and first shows a surplus in month 4. The most negative incremental cash balance in these paid cases equals the startup outlay.

| Option | Monthly gross profit | Gross margin | Payback month | Added cash by month 36 | Added NPV |
|---|---:|---:|---:|---:|---:|
| Customer setup | $0 | — | — | $0 | $0 |
| Manual | $1,200 | 40.0% | 3 | $39,600 | $32,906 |
| License | $1,550 | 51.7% | 6 | $46,650 | $38,102 |
| Build | $2,275 | 75.8% | 18 | $42,800 | $30,776 |

**The fleet still misses its 12% hurdle in every case.** The combined project stays funded at order and each month-end. Combined cash reaches its minimum at the end of month 2 even with free setup. The free service alone keeps losing money through month 36, but wholesale cash receipts more than cover those monthly losses once rent begins. Intramonth liquidity is outside this exercise.

| Option | Minimum project cash | Ending cash | Pre-tax profit | Project NPV |
|---|---:|---:|---:|---:|
| Customer setup | $2,294,099 | $19,572,175 | −$5,427,825 | −$8,072,683 |
| Manual | $2,292,899 | $19,611,775 | −$5,388,225 | −$8,039,777 |
| License | $2,289,599 | $19,618,825 | −$5,381,175 | −$8,034,581 |
| Build | $2,264,099 | $19,614,975 | −$5,385,025 | −$8,041,907 |

## Reproduce the comparison

Run `node docs/research/server-setup.mjs` from the repository root. The [calculation](server-setup.mjs) checks each whole-cent threshold and the preceding cent, all 33 volumes and the support and labor cost reversals. Round only displayed results.

For license, monthly gross profit is 12 × ($250 − 0.5 × $75) − $1,000 = $1,550. Over 33 months that adds 33 × $1,550 − $4,500 = $46,650 to cash and profit. Discount the startup outlay by 1.12^(2/12) and each monthly gross profit by 1.12^(month/12). Add the difference to wholesale NPV. For minimum cash, add the accumulated setup flows to the wholesale balance **in each month** before finding the low point.

Before applying this to a real offer, verify billable requests per month, willingness to pay, acceptance failures and retries, labor availability, license minimums and the actual rental clock. If billing starts only after acceptance, rebuild the timing comparison using additional sold hours and their costs. No vendor relationship was reported for this exercise.
