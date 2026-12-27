# What should a managed retrieval add-on cost?

**Quote a request allowance alongside the monthly fee.** Suppose two
customers already pay for dedicated model hosting. At an illustrative
$9,000 extra per customer per month and two million retrievals between
them, combining a licensed vector service with in-house integration adds
**$94,998 in present value** over hosting alone. At the maximum traffic
allowed by the same endpoints, that offer loses **$51,901**.

For this workload, a provider could test a contract with one million
retrievals per customer per month and a pooled allowance. Above the two
million total, the combined approach costs another **$1.505 per 1,000**
retrievals. A $1.51 overage per 1,000, prorated per request, preserves
the combined path’s monthly margin while infrastructure and support
budgets hold. Above that same allowance, licensing costs $4.505 per
1,000 and building costs $0.505 per 1,000. Each path needs its own rate. This is a cost-based negotiating threshold. Buyer acceptance
is unknown. The results below assume flat fees and **no overages**.

## What changes for the buyer?

Two businesses want answers grounded in their own document collections.
The operator offers a managed knowledge API with document ingestion,
embeddings, a searchable vector index, permission-aware retrieval,
source references and model generation. The customer owns content,
authorizes access and provides evaluation questions. The provider owns
updates, deletion propagation, monitoring, upgrades and incident support.

Start with the dedicated path in the [model hosting study](model-hosting.md).
On the [December 21 fleet](../../economy/releases/2026-12-21.1.json),
spend $48,000 in month 3. From months 6–36 collect $42,000 monthly
per customer and spend $10,000 monthly operating both endpoints. Each
reserves one fully powered eight-GPU node. Subtract the two nodes'
displaced wholesale sales and extra power above 85% occupancy once.
These flows continue unchanged in every case. Defer means keeping those
contracts alone.

Each tenant has 300 hours at three requests per second each month.
At most 3.24 million requests per tenant, or 6.48 million total, can use
retrieval. Split traffic as evenly as whole requests allow. One retrieval replaces one existing
generation request. The 2,000 input tokens include two 500-token source
chunks and 1,000 tokens for the remaining prompt. Keep the 500-token
output limit. Embed a 50-token search query separately. There is no
second generation invoice, new GPU reservation or assumed renewal benefit.

### Conditions for offering the service

- Replay simultaneous peak traffic at six retrievals per second across
  both customers while indexing updates. Verify end-to-end 99th percentile
  first token within one second and completion within 30 seconds per
  tenant, including retrieval. Require customer acceptance of answer
  quality and source accuracy on a held-out evaluation set.
- Require authorized data locations, tenant isolation, permission changes
  enforced before serving results, deletion tests and a validated restore
  procedure. Assume ordinary updates searchable within 24 hours. Measure
  the busiest refresh batch and check it can finish alongside serving.
- Confirm that parsing, embedding, search and storage fit the quoted
  capacity. External embedding costs are included. No OCR, reranking,
  extra GPU, failover reserve or on-premises installation is budgeted.
  Reprice any requirement that changes the scope. Exclude a path that
  cannot meet the promise. If none qualifies, stay with hosting.

## Implementation budget

All prices, effort, service targets and volumes are synthetic. Amounts
are nominal USD for both customers unless stated otherwise. Pay fully
loaded platform labor at $120/hour and reliability labor at $160/hour
in month 6. Platform work includes connectors, ingestion and API
integration. Reliability work covers isolation, evaluation, rollout and
recovery. Assume customers commit from each path's launch to month 36.

| Path | Platform hours | Reliability hours | Setup | Launch month | Monthly staffing | Monthly infrastructure | Supplier charge per month |
|---|---:|---:|---:|---:|---:|---:|---|
| License managed retrieval | 200 | 100 | $40,000 | 8 | $3,000 | $1,000 | Greater of $5,000 or $4 per 1,000 |
| Combine licensed vector search with internal pipelines | 450 | 225 | $90,000 | 10 | $4,000 | $2,000 | Greater of $2,000 or $1 per 1,000 |
| Build and operate the retrieval stack | 800 | 400 | $160,000 | 12 | $5,000 | $2,000 | $0 |

The supplier meters successful retrievals across both tenants. The
minimum includes usage up to its value. Staffing includes $2,000 monthly
for customer support on every path and the balance for monitoring,
upgrades and on-call work. Infrastructure covers rented CPU, memory
and local index capacity, including idle time. Assume no hardware purchase.
The internal path still pays the common embedding and data costs below.

### Data and request costs

Each tenant starts with ten million chunks. At 1,024 float32 dimensions
the two collections contain 81.92 decimal GB of raw vectors before index
overhead, text, metadata or replicas. Verify provisioned capacity separately.
The initial load processes 20 million chunks and ten billion tokens.
Pay $100 per million chunks for parsing and index writes plus $0.10 per
million embedding tokens. That is $2,000 + $1,000 = **$3,000** in the
month before launch, separate from setup. Assume commissioning access
is included until recurring supplier charges begin at launch.

| Common monthly item | Calculation at two million retrievals | Cost |
|---|---|---:|
| Replace 10% of chunks, constant collection size | 2 million writes and 1 billion embedding tokens | $300 |
| Embed search queries | 100 million tokens × $0.10 per million | $10 |
| API processing and telemetry | 2 million × $0.50 per 1,000 | $1,000 |
| Source and backup storage | 2 decimal TB × $100/TB-month | $200 |
| Data movement budget | 5 decimal TB × $20/TB | $100 |
| **Total** | | **$1,610** |

Assume the storage and transfer budgets are flat reservations covering
the tested range. Above two million retrievals, each additional 1,000
costs the combined path $1 for vector search, $0.50 for API processing
and $0.005 for embedding 50,000 query tokens. The overage example assumes
no retries, capacity upgrades or additional support demand.

## Returns above existing hosting

At the example volume, the combined path collects $18,000 monthly and
spends $4,000 + $2,000 + $2,000 + $1,610 = $9,610. Its $8,390 monthly
margin runs for 27 months. Subtract setup and first ingestion to get
$133,530 added cash and pre-tax profit. Payback is the first month
cumulative additional cash reaches zero or above.

| Path | Monthly cost | Monthly margin | Peak additional cash needed | Payback month | Added NPV | Minimum monthly fee per customer |
|---|---:|---:|---:|---:|---:|---:|
| License | $13,610 | $4,390 | $43,000 | 17 | $63,145 | $7,665 |
| Combine | $9,610 | $8,390 | $93,000 | 21 | $94,998 | $6,820 |
| Build | $8,610 | $9,390 | $163,000 | 29 | $33,686 | $8,157 |

Discount month-end cash flows at 12% effective annual. The fee floor
is the first whole dollar per customer matching or beating hosting NPV.
Divide the present value of all add-on expenses by twice the sum of
discount factors from launch through month 36. All setup is expensed.

| Path | Ending fleet cash | Pre-tax fleet profit | Fleet NPV |
|---|---:|---:|---:|
| Hosting alone | $20,064,798 | −$4,935,202 | −$7,683,803 |
| License | $20,149,108 | −$4,850,892 | −$7,620,659 |
| Combine | $20,198,328 | −$4,801,672 | −$7,588,805 |
| Build | $20,136,548 | −$4,863,452 | −$7,650,117 |

Minimum fleet cash remains $2,294,099 in all four cases. The add-on
improves the base case while the overall fleet still has negative NPV.

## How much traffic can a flat fee absorb?

Keep the $9,000 subscription fixed, including when customers use none
of their allowance. Change only monthly retrieval count. The supplier
minimums stop absorbing additional usage at 1.25 million for licensing
and two million for the combined path.

| Monthly retrievals across both customers | Highest NPV | Why |
|---|---|---|
| 0–1,666,332 | License | Earlier launch and lower setup outweigh metered cost |
| 1,666,333–4,700,743 | Combine | Lower supplier rate offsets later launch |
| 4,700,744–5,339,214 | Build | Avoiding per-query supplier charges covers internal work |
| 5,339,215–6,480,000 | Hosting alone | No add-on recovers its investment at this fee |

Treat these exact boundaries as arithmetic checks on hypothetical inputs.
At four million requests, the combined path adds $29,418 and needs
$8,325 per customer. At 6.48 million even the internal path requires
$9,289 each. Higher usage earns no incremental revenue here.

Return to two million requests and change one factor at a time. Replacing
the entire corpus monthly raises the combined fee floor to $8,170.
An extra $5,000 in monthly support instead raises it to $9,320 and turns
added NPV negative at −$13,939. If buyers only accept $6,000 each, all
three lose to hosting. Measure actual update volume, requests, supplier
minimums and support time before quoting.

## Sources and reproduction

Technical references checked December 26, 2026 (Pacific time) include
[AWS on knowledge-base retrieval](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-how-it-works.html)
and [AWS on ingestion and synchronization](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-data-source-sync-ingest.html).
AWS sells managed services. These two pages from one supplier describe
the processing stages and why changed documents may need fresh embeddings.
They provide no independent price, throughput or demand evidence here.
No customer transaction or vendor relationship informed the assumptions.

Run `node docs/research/managed-rag.mjs`. The [calculation](managed-rag.mjs)
reconstructs hosting, prints sensitivities and checks both sides of the
fee and traffic boundaries. Compare against the dedicated row of
`node docs/research/model-hosting.mjs`. Do not add returns from the two
studies to the same fleet twice.
