# Does a $96 rental advantage survive the power bill?

**At 547 job hours and the default 100% above-idle load, the 24-reservation
mix leads by $96 before electricity and trails by $5,264.76 in first-month
pre-tax profit.** At that load, collecting rent early gives the mix a
higher net present value (NPV) if prices stay flat. With 10% annual price
declines, the mix trails by $26,175. At 0% above-idle load those same
declines leave the mix ahead by $126,086. Both projects have negative
NPV in every case below.

All differences are **24 monthly plus 8 hourly nodes minus 32 hourly
nodes**, in illustrative USD. This compares two choices on the same
fleet. It does not rank every split or predict contract renewals.

## Follow the first payment

Use the [Peak calendar](rental-mix.md) with 32 requests for the first
365 hours and eight for the last 365. Each of the 24 nodes under
consideration would sell 365 hours at the hourly rate. Assume eight GPUs per node,
exclusive monthly access, unchanged requests and no outages.

| Change in month 3, the first selling month | 547 job hours per monthly node | 548 hours |
|---|---:|---:|
| Opening rent, 24 × $35,040 | +840,960 | +840,960 |
| Hourly receipts forgone at close, 24 × 365 × 8 × $11.50 | −805,920 | −805,920 |
| Additional job expense at $1 per GPU-hour | −34,944 | −35,136 |
| **Contribution difference before electricity** | **+96** | **−96** |
| Additional electricity | −5,360.76 | −5,390.22 |
| **Change in cash and pre-tax profit for the month** | **−5,264.76** | **−5,486.22** |

At 547 hours, the reservations add 24 × (547 − 365) = 4,368 occupied
node-hours. Multiply by eight for job expense. For energy, the 15 kW
rating already covers a whole node. Multiply **once** by 4,368 hours,
15 kW, the 65% above idle, 1.25 facility power usage effectiveness and
$0.1007/kWh. The $1 fee excludes metered electricity. At 0% above-idle
load this extra electricity vanishes. Both fleets still draw idle power.

Both pay the same $67,000 extra support budget once per selling month.
Common costs, depreciation, interest, debt payments and resale cancel
between fleets. That is why the cash and profit **differences** coincide
here even though the cash and profit levels differ.

## When does advance payment outweigh the costs?

The 36-month Spectrum-X example has two commissioning months. At the
default 10% decline, both rental prices fall together in months 15 and
27. The $35,040 revenue advantage therefore falls to $31,536 and then
$28,382.40. Job expense and electricity stay constant. At 547 hours and
full above-idle load, the monthly profit difference falls from −$5,264.76
to −$8,768.76 and finally −$11,922.36.

Discount unlevered cash flows at 12% effective annual from order. First
put all receipts at month end to isolate operations. Moving rent to
the opening of month m adds that month's rent times
`1.12^(-(m−1)/12) − 1.12^(−m/12)` to NPV. This changes neither the
invoice nor the profit. The simulator always collects rent upfront.
The closing case is a calculation for comparison only.

| Job hours | Above-idle load | Annual price decline | Total profit and ending cash difference | NPV if rent paid at close | Value of earlier rent | NPV with upfront rent |
|---:|---:|---:|---:|---:|---:|---:|
| 547 | 0% | 0% | +3,264 | +2,727 | +226,646 | +229,373 |
| 547 | 0% | 10% | −105,360 | −81,402 | +207,488 | +126,086 |
| 547 | 100% | 0% | −179,002 | −149,534 | +226,646 | +77,112 |
| 547 | 100% | 10% | −287,626 | −233,663 | +207,488 | −26,175 |
| 548 | 0% | 0% | −3,264 | −2,727 | +226,646 | +223,920 |
| 548 | 0% | 10% | −111,888 | −86,855 | +207,488 | +120,633 |
| 548 | 100% | 0% | −186,531 | −155,824 | +226,646 | +70,822 |
| 548 | 100% | 10% | −295,155 | −239,953 | +207,488 | −32,465 |

Columns round independently to whole dollars. At 547 hours, 100% load
and 10% declines, project NPV is −$4,231,526 with 24 reservations and
−$4,205,351 with none. Check supplier bills, measured incremental draw,
payment dates and repricing clauses before using this comparison.

## Reproduce the comparison

Run `node docs/research/rental-timing.mjs` from the repository root.
The [check](rental-timing.mjs) compares the one-month calculator with
the [pinned assumptions](../../economy/releases/2026-12-21.1.json) and
the simulator, checking all 36 monthly differences in each case. The
0% load case isolates energy sensitivity. It is not a measurement.
No customer data or vendor relationship informed this exercise.
