# How many contracts pay for enterprise identity?

**Price the next contract against the simplest offer the buyer accepts.**
Suppose two organizations will each rent one eight-GPU node for $40,000
a month with single sign-on (SSO) and provider-managed access. Combined
identity and access tooling would also beat wholesale on those two
contracts, yet it would earn **$125,052 less in present value** than SSO
alone. What would justify the extra work?

In this example, one more 18-month contract requiring delegated controls
closes that gap at **$38,558 a month**. At $40,000 it puts the combined
approach $20,815 ahead. If the operator can allocate only two nodes,
qualifying for more bids creates no additional sales here.

Every buyer rule, award, cost and date below is illustrative. The model
solves for required business. It makes no estimate of how often buyers
require these capabilities or how much they will pay.

## Start with the acceptance checklist

The starting operator rents wholesale capacity and already has a
customer portal, basic accounts, tenant isolation, metering and operator
approval of resource changes. The [portal comparison](customer-portal.md)
assumes core identity already works. This decision concerns the extra
controls a new enterprise contract might require. Keep it separate from
the [value of public recognition](recognition.md).

Assume two types of procurement. Both require an organization account,
corporate SSO and a demonstrated access-removal process. The first accepts
the provider administering users and limits through support. The second
also requires **every** delegated capability below before its bid cutoff.

| Capability | What the operator must demonstrate for delegated access |
|---|---|
| Organization and SSO | The customer's identity provider signs users into the intended organization. Show account removal and support ownership. |
| Role-based access control | Owner, operator and viewer permissions agree across the portal, API and job scheduler. |
| Delegated administration | A customer administrator can assign approved roles within that organization and review membership without opening a ticket. |
| Quotas | The organization can divide its eight GPUs between projects. Aggregate allocations cannot exceed the contracted limit. Verify concurrent requests and released capacity. |
| Audit export | The customer can retrieve its own time-stamped membership, role, quota and job changes with actor and outcome. Agree on retention, export delay and support. |

Collect the written checklist and pass criteria for each opportunity.
Demonstrate the relevant controls before counting the offer as eligible.
If an implementation misses one required control, exclude it for that
buyer. Mandatory baseline protections apply even when the financial
return is negative. Decline work that cannot be served appropriately.

## What does the operator still have to build?

These alternative budgets each include the common integration once.
Fund platform engineering at $120/hour and assurance at $160/hour in
month 3. The ready month includes integration, operating procedures and
acceptance evidence. All costs are nominal USD for the whole service
unless marked per organization.

| Path | Platform hours | Assurance hours | Setup | Ready month | Operations/month | Supplier minimum/month | Per active organization/month |
|---|---:|---:|---:|---:|---:|---:|---:|
| SSO with operator administration | 200 | 100 | $40,000 | 6 | $2,000 | $1,000 | $500 |
| License an enterprise suite | 400 | 200 | $80,000 | 9 | $3,000 | $5,000 | $1,500 |
| Combine components and internal controls | 700 | 350 | $140,000 | 11 | $4,000 | $1,000 | $500 |
| Build the enterprise integration internally | 1,200 | 600 | $240,000 | 14 | $5,000 | $0 | $0 |

- **SSO** connects a managed federation service to organization accounts.
  Staff handle changes. Only the first buyer type accepts this path.
- **Suite** licenses federation, administration, policy and event tools.
  The operator still maps roles into GPU services, enforces quotas,
  supplies events, reconciles usage and tests the customer workflow.
- **Combine** licenses federation and builds the customer administration,
  role mappings, scheduler integration and export pipeline.
- **Build** maintains these integrations internally using established
  identity libraries. The assumed zero supplier charge requires confirming
  license terms and budgeting maintenance in operations.

Platform hours cover integration and automation. Assurance covers
acceptance testing, evidence and release exercises. Each operations
budget includes $500 monthly for compute, storage and export traffic,
$1,000 for support and the remainder for upgrades and monitoring.
Assume this supports up to four organizations, one identity connection
each, with no new hardware. Verify actual connections, event volumes,
retention and support commitments before relying on flat costs.

Pay operations plus the **greater** of the supplier minimum or per-account
charges from readiness through month 36, including months with no customers.
For example, the suite costs $5,000 in software for three active
organizations and $6,000 for four. The third account is inside the minimum.
The fourth raises the invoice by $1,000. No labor savings are assumed.

## Count contracts that can actually be served

Start with the [December 21 wholesale fleet](../../economy/releases/2026-12-21.1.json)
of 32 Spectrum-X nodes. At most four may switch to these offers. Assume
the rental commitments allow releasing and returning individual nodes
without penalties or harm to other bookings. Each new contract takes one
node for months 15–32 inclusive, then the node returns to wholesale.
There are no renewals, setup fees or separate identity charges.

For a **conditional four-award scenario**, assume two organizations accept
operator administration and two require delegation. Each would sign with
a qualifying provider at the offered price. This is a what-if input, not a
conversion forecast. All other requirements and terms are held equal.
Readiness by month 14 qualifies on timing. A missed deadline yields no
sales in this round. The calculation still charges costs if the operator
funds that path. Where bids alone are known, start with zero awards.

For each active organization collect $40,000 monthly. Deduct $2,000 for
incremental node delivery and customer support outside the identity
budget. Deduct displaced wholesale sales of $28,145.88 per node per
month in months 15–26 and $25,331.292 in months 27–32. Budget full
power on each reserved node. The extra draw above 85% wholesale occupancy
costs $134.39 per month. No other node costs are charged twice.

For the combined approach, month 15 adds four times
($40,000 − $2,000 − $28,145.88 − $134.39), less $4,000 operations and
$2,000 software, or about **$32,879**. In months 33–36 only the $5,000
monthly operations and minimum remain incremental.

### Returns against staying wholesale

| Path | Served | Month 15 margin added | Peak extra cash needed | Payback month | Added cash by month 36 | Added NPV |
|---|---:|---:|---:|---:|---:|---:|
| SSO | 2 | $16,439 | $67,000 | 19 | $250,685 | $190,744 |
| Suite | 4 | $29,879 | $128,000 | 19 | $445,371 | $338,491 |
| Combine | 4 | $32,879 | $160,000 | 19 | $479,371 | $357,427 |
| Build | 4 | $33,879 | $245,000 | 22 | $412,371 | $288,048 |

Payback is the first month cumulative incremental cash reaches zero or
above and stays there through month 36. Peak extra cash needed is the
largest cumulative shortfall against wholesale. Setup is expensed, so
the gain in pre-tax profit equals the gain in cash over the horizon.
Discount month-end flows at 12% effective annual. Fleet minimum cash is
$2,294,099 in all five cases. Every fleet NPV remains negative.

| Path | Ending cash | Pre-tax profit | Fleet NPV |
|---|---:|---:|---:|
| Wholesale | $19,572,175 | −$5,427,825 | −$8,072,683 |
| SSO | $19,822,860 | −$5,177,140 | −$7,881,938 |
| Suite | $20,017,546 | −$4,982,454 | −$7,734,191 |
| Combine | $20,051,546 | −$4,948,454 | −$7,715,256 |
| Build | $19,984,546 | −$5,015,454 | −$7,784,634 |

### Two different break-even questions

| Path | Total contracts vs wholesale at $40,000 | Monthly fee vs wholesale at the served count above | Extra delegated awards needed vs two SSO contracts at $40,000 | Third contract fee vs SSO |
|---|---:|---:|---:|---:|
| SSO | 1 | $33,393 | — | — |
| Suite | 2 | $34,138 | 1 | $39,370 |
| Combine | 2 | $33,810 | 1 | $38,558 |
| Build | 3 | $35,012 | 2 | $43,865 |

Count both accepted buyer types toward the total. For example, build
can recover its cost with two basic contracts and one delegated contract.
The first two numeric columns vary either the number of served contracts
or their common monthly fee. The last two hold the first two contracts
at $40,000 each. The final column varies only the third contract's price
with no fourth award. It includes any change to the supplier invoice.
For example, three combined contracts at $40,000 add $211,560 in NPV
versus wholesale. The advantage over SSO is about $20,815 using unrounded
values. Each monthly dollar on that third contract is worth $14.4347 in present value across
18 payments. Subtract the affordable discount from $40,000 and round
up to the first whole dollar. These thresholds do not imply a buyer premium.

### What if the platform is already funded?

Keep the first two contracts at $40,000 each and vary only the third.
For the fourth column below, keep three contracts at $40,000 and price
only the fourth. All entries are minimum USD per month.

| Path | Three contracts vs all wholesale | Third vs two on this path | Fourth vs three on this path |
|---|---:|---:|---:|
| Suite | $26,156 | $29,395 | $30,395 |
| Combine | $25,344 | $29,895 | $29,895 |
| Build | $30,651 | $29,395 | $29,395 |

On the combined path, a third contract at $28,000 leaves the overall
investment ahead of wholesale because the first two contracts earn
enough to absorb a loss. The operator would earn more by keeping that
third node wholesale. At $30,000 the order pays its own way on an
existing platform, yet falls short of the $38,558 needed to justify
choosing this platform over SSO in the first place. On the suite, the
fourth order must also cover the $1,000 increase in supplier charges.

## What could reverse the choice?

Change one assumption at a time from the four-award case.

- **One available node.** SSO adds $37,660. All three broader paths
  lose to wholesale.
- **No delegated awards, or only two available nodes.** SSO leads at
  +$190,744 versus +$65,693 for combining. A third node only helps
  if a third qualifying buyer signs.
- **Proof due in month 13.** Build misses the cutoff. Combine still leads.
- **Proof due in month 10.** With the same service start, the suite
  leads at +$338,491. Combine and build miss the cutoff. At month 8,
  only SSO qualifies for the first two buyers.
- **Zero awards.** Keeping wholesale leads. The combined path loses
  $240,476 in present value even if the implementation works.
- **Lower prices or more support.** At $38,000 for every contract,
  combined added NPV falls to $241,949. At the original price with
  $3,000 extra monthly operating cost from readiness, it falls to $294,795.

Before funding, record which requirements are mandatory, which deals
would already close, the date evidence is due, and which physical nodes
can be promised. Verify implementation hours and vendor minimums. Track
eligibility, bids, signed orders and served months separately. Count
only incremental contracts. A feature shared by several requirements
cannot claim each contract's value several times.

## Technical references and reproduction

Checked December 26, 2026 (Pacific time). The [WorkOS admin portal](https://workos.com/docs/admin-portal)
and [pricing page](https://workos.com/pricing) illustrate commercial
administration tooling and separate connection-based services. WorkOS
sells these products. The examples above are generic budgets with no
supplier quote or vendor comparison. Kubernetes project documentation
describes [role bindings](https://kubernetes.io/docs/reference/access-authn-authz/rbac/),
[resource quotas](https://kubernetes.io/docs/concepts/policy/resource-quotas/)
and [auditing](https://kubernetes.io/docs/tasks/debug/debug-cluster/audit/).
These describe components within Kubernetes. They cannot establish that
a provider's entire service meets a buyer's checklist. No customer data,
vendor relationship or observed purchase rate informed this example.

Run `node docs/research/enterprise-identity.mjs`. The [calculation](enterprise-identity.mjs)
prints the ledger and sensitivities, checks threshold predecessors and
tests deadlines, capacity limits and supplier minimums.
