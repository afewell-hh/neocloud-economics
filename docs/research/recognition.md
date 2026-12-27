# Does recognition help a GPU provider win business?

**Start with the buyer's rule.** If a buyer requires specific evidence,
document which bids it opens. If the buyer already considers the provider,
test whether showing existing proof changes decisions. If the operator
needs to improve the service to qualify, budget that work separately.

The commercial effect of ClusterMAX recognition remains **unknown**. In the
hypothetical example below, spending $12,000 to present existing evidence
requires just over 0.36 extra served contracts in expectation. One nearly
full sales allocation makes even that small hurdle impossible.

## What the evidence supports

Public sources reviewed December 26, 2026.

- SemiAnalysis operates ClusterMAX. Its [overview](https://clustermax.semianalysis.com/overview)
  describes a comparative assessment across several capabilities and
  restrictions on reuse. Its [participant guidance](https://clustermax.semianalysis.com/prospective-participants)
  describes testing without a testing fee. Staff time and access to
  infrastructure can still displace other work or rental income. The
  publisher has an interest in program adoption.
- [vCluster, June 8, 2026](https://www.vcluster.com/blog/clustermax-named-vcluster-security-requirement)
  describes enterprise shortlisting while promoting its own software.
  That gives us a procurement question to investigate. The sources reviewed
  supplied neither a buyer-issued mandatory rule with documented exceptions
  nor comparable bid outcomes isolating recognition.
- [Elfenbein, Fisman and McManus, November 2015](https://doi.org/10.1257/mic.20130182)
  studied certification on a UK online marketplace. The effect varied with
  seller history and the prevalence of certification among competitors.
  This suggests measuring prior familiarity and competing proof separately.
  The market and purchasing process differ too much to transfer an effect size.

No vendor quote, sponsorship assumption, program data, logo, rating level
or implied endorsement enters this example. Confirm rights before presenting
any real evidence. The analysis assumes existing authorized proof. It leaves
the cost and probability of attaining recognition open.

## A hypothetical sales decision

Start with the Spectrum-X wholesale case in release 2026-12-21.1, 32 nodes
of eight GPUs, 85% utilization, 36 months, no debt or resale. Assume six
nodes can be reassigned from wholesale for months 6 through 17 inclusive.
Each signed and served contract uses one node for the entire period and
adds $3,000 per month **after** displaced wholesale contribution and all
incremental delivery costs. No price change, renewal, waiting list or
additional capacity. Buyers above the limit cannot be served.

Ordinary selling reaches 20 independent eligible accounts. Each has a 50%
chance of shortlisting the provider and a 40% chance of accepting conditional
on shortlisting. Keep provider identity, reputation, service, support,
recovery, network, product experience, timing, other evidence and terms fixed.
Compare ordinary selling with a one-time incremental expense in month 3
of 80 hours preparing evidence and 40 hours reviewing it at $100 per hour.
All inputs are invented for sensitivity analysis. The default response is zero.

- **Visibility** changes the shortlist rate or conditional acceptance among
  the same eligible accounts. Buyer confidence is a possible explanation.
  Assigning it separate revenue would count the same decision twice.
- **Eligibility** instead leaves those 20 accounts unchanged and opens four
  distinct bids through required documentation. Each has a 25% overall
  acceptance probability. Count only opportunities otherwise excluded.
  Pay the expense once in each alternative.

For each possible acceptance count, cap served deals at six before averaging.
With four expected ordinary acceptances, the average served is only 3.8679
because some cohorts exceed capacity. For eligibility, add the independent
counts from both groups before applying the common limit.

## What the effort would have to earn

Discount month-end cash at 12% effective annually. One served contract is
worth $3,000 times the sum of 1.12^(-m/12) over months 6–17, or $32,312
today. The expense is worth $11,665 today. Divide the unrounded expense
by contract value to get **0.361003 additional expected served deals**.

| Alternative | Expected served | Change in ending cash and pre-tax profit | Change in NPV | Simple payback month |
|---|---:|---:|---:|---:|
| Ordinary selling | 3.8679 | $0 | $0 | — |
| Expense only | 3.8679 | −$12,000 | −$11,665 | Never |
| Shortlist falls to 45% | 3.5224 | −$24,439 | −$22,830 | Never |
| Shortlist rises to 60% | 4.4868 | +$10,280 | +$8,333 | 12 |
| Conditional acceptance rises to 48% | 4.4868 | +$10,280 | +$8,333 | 12 |
| Both increases | 5.0758 | +$31,485 | +$27,366 | 9 |
| Four newly eligible bids | 4.6041 | +$14,505 | +$12,125 | 11 |

Payback uses cumulative undiscounted expected flows from project start.
The two single increases both produce 24% overall acceptance. Together
they produce 28.8%. Recompute the joint probability and capacity allocation
before subtracting one expense. Adding the two NPV changes would miss both
the interaction and the shared expense.

Varying one input at a time in 0.01 percentage point steps, the first
nonnegative NPV change occurs at **55.63% shortlisting** or **44.50%
conditional acceptance**. Alternatively, **two** newly eligible bids at
25% suffice. With one slot the ordinary group fills it with probability
1 − 0.8^20. Even perfect demand adds at most 0.01153 expected deals.
Correlated bids, different contract sizes or delivery dates would require
a new allocation model.

| Expected project totals | Ending cash | Pre-tax profit | NPV |
|---|---:|---:|---:|
| Wholesale alone | $19,572,175 | −$5,427,825 | −$8,072,683 |
| Ordinary selling | $19,711,419 | −$5,288,581 | −$7,947,702 |
| 60% shortlisting with expense | $19,721,699 | −$5,278,301 | −$7,939,369 |

Minimum cash stays $2,294,099 in month 2. Even the favorable scenarios
leave project NPV negative. Keep these alternatives separate from any
self-service or recovery study drawing on the same buyers or nodes.

## How an operator could learn the effect

1. Audit eligibility by buyer, dated rule, accepted substitutes, exceptions
   and actual exclusion decisions. If equivalent proof already suffices,
   exclude that bid from the newly eligible group.
2. For optional evidence, preregister an account-level comparison of ordinary
   proposals and identical proposals with more prominent truthful proof.
   Always provide mandatory disclosures. Randomize by buying organization,
   keeping repeat contacts together. Record prior awareness and cross-group
   exposure. Set a decision window, minimum detectable change and sample size
   before launch. Twenty accounts here illustrate economics only.
3. Count shortlists, acceptances, losses, unresolved bids, capacity refusals,
   fulfilled contracts and realized contribution per assigned account.
   Compare all assigned accounts over the same window with uncertainty
   intervals. A change in who gets shortlisted can change conditional
   conversion by itself. Measure confidence separately through a survey.
   Keep allocation rules consistent and report contention for shared slots.
4. If randomization is infeasible, match on customer segment, relationship,
   product, region, price and date. Report changes in supply and competing
   offers. Treat residual differences as observational. A visibility test
   alone cannot establish the value of earning a rating.

Revisit the zero-response assumption when buyer rules or credible controlled
outcomes emerge. Run `node docs/research/recognition.mjs` from the repository
root to reproduce both capacity cases. The first two threshold outputs are
basis points and the third counts bids.
