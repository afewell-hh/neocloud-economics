// Each study is an independent change to the same wholesale fleet.
// Field tuple: label, default, minimum, maximum, step, optional choice labels.
const serviceStudies = {
 setup:{
  title:'Server setup', paper:'server-setup', question:'Who should prepare each rented node?',
  note:'Rent runs during setup. Faster delivery earns no extra GPU hours. One job prepares one node.',
  terms:'Pay startup in month 2. Manual service starts in month 3 with 2 hours per job. License starts in month 4 with 0.5 hours and build in month 5 with 0.25 hours. Build costs $500 monthly. No paid jobs before launch.',
  fields:{
   volume:['Jobs / month',12,0,32,1],fee:['Fee / job ($)',250,0,5000,0.01],
   wage:['Avoidable labor ($/h)',75,0,500,0.01],license:['License ($/month)',1000,0,20000,0.01]
  }
 },
 network:{
  title:'Network segmentation',paper:'tenant-segmentation',question:'When does automation beat templates?',
  note:'Assume equal isolation. Sell only newly billable time. Use 0% if rent already runs during handoffs.',
  terms:'Templates take 3 paid hours per four-node handoff from month 3. Pay startup in month 2 and keep templates until launch. License takes 0.5 hours from month 4 and build takes 0.25 hours from month 6 at $600 monthly. Each saves 3 elapsed hours on 32 GPUs. Additional sales use fleet rental rates less marginal power.',
  fields:{
   volume:['Handoffs / month',8,0,32,1],share:['Saved hours sold (%)',50,0,100,0.01],
   wage:['Avoidable labor ($/h)',80,0,500,0.01],license:['License ($/month)',1600,0,20000,0.01]
  }
 },
 cpu:{
  title:'Adjacent CPU',paper:'adjacent-cpu',question:'Own nearby servers or buy core-hours?',
  note:'Assume equal performance and a partner with 512 cores available. At 50% duty, peak demand doubles.',
  terms:'Pay $6,000 for integration plus $18,000 per 64-core host in month 2. Sell from month 3. Operations cost $450 monthly plus $400 for an owned pool and $200 per host. Each host draws 0.2 kW plus up to 0.6 kW with load. Buy overflow at the partner rate.',
  fields:{
   volume:['Average CPU cores',96,0,256,1],duty:['Busy time (50 or 100%)',100,50,100,50],
   price:['Sale ($/core-hour)',0.065,0,1,0.0001],partner:['Partner ($/core-hour)',0.045,0,1,0.0001]
  }
 },
 inference:{
  title:'Managed inference',paper:'managed-inference',question:'Rent one node, host it or meter tokens?',
  note:'Throughput is a requirement to benchmark. Both endpoint offers assume the same workload fits one eight-GPU server.',
  terms:'Pay startup in month 3. From month 6 replace one node’s rent with hosting or metered revenue. Deduct $7,000 monthly plus power to reach full load. Each paid request bills 2,000 input and 500 output tokens. Endpoint prices stay flat. No return to rental during idle time.',
  fields:{
   volume:['Paid requests / month',6000000,0,12000000,1],fixed:['Hosting ($/month)',44000,0,200000,0.01],
   input:['Input ($/million tokens)',2,0,100,0.01],output:['Output ($/million tokens)',8,0,100,0.01],
   fill:['Wholesale occupancy (%)',85,0,100,1],busy:['Busy time (%)',80,1,100,1]
  }
 },
 orchestration:{
  title:'Managed Kubernetes',paper:'managed-orchestration',question:'License a platform or build for existing renters?',
  note:'Each workspace adds a management fee on one rented eight-GPU node. Rent stays unchanged. Confirm isolation, support and simultaneous node availability before offering up to 16 workspaces.',
  terms:'Expense setup in month 3. From each launch through month 36, keep subscriptions and monthly costs flat. Integration also pays the higher of the monthly minimum and the GPU charge, even with zero subscribers. Building has no license fee. The break-even fee covers setup and operating costs at zero added NPV, rounded up to the cent.',
  fields:{
   volume:['Paid workspaces',8,0,16,1],fee:['Fee / workspace ($/mo)',4000,0,100000,0.01],
   fleet:['License coverage',0,0,1,1,['Managed GPUs','Entire fleet']],
   rate:['License / GPU ($/mo)',140,0,10000,0.01],minimum:['License minimum ($/mo)',8000,0,500000,0.01],
   integration:['Integration setup ($)',40000,0,5000000,0.01],integrateOps:['Integration operations ($/mo)',9000,0,500000,0.01],
   integrateMonth:['Integration launch month',6,4,36,1],
   build:['Build setup ($)',160000,0,5000000,0.01],buildOps:['Build operations ($/mo)',13000,0,500000,0.01],
   buildMonth:['Build launch month',10,4,36,1]
  }
 },
 recovery:{
  title:'Node recovery',paper:'node-recovery',question:'When does faster node replacement pay?',
  note:'One training contract needs all 16 nodes together. Manual recovery takes 4 hours per incident. Rent continues during outages. Try alternating busy and quiet months to see how a monthly credit cap changes the result.',
  terms:'Reserve one of 32 nodes from month 3. Remove its rent and above-idle power. Assume separate incidents and a ready spare each time. Alternating months double the average count in busy months and have zero incidents in quiet months. Start in month 3. Cap credits per contract each month unless uncapped. Expense setup in month 3. Use manual recovery until integration launches in month 6 or build in month 10. Pay monthly costs from launch even in quiet months. No rating or renewal benefit assumed.',
  fields:{
   volume:['Average incidents / month',3,0,16,1],
   pattern:['Incident timing',0,0,2,1,['Steady','Busy then quiet','Quiet then busy']],
   uncapped:['Credit terms',0,0,1,1,['Monthly cap','Uncapped']],
   rate:['Credit / outage hour ($)',500,0,10000,0.01],cap:['Monthly cap ($)',6000,0,1000000,0.01],
   integration:['Integration setup ($)',12000,0,5000000,0.01],integrateOps:['Integration ($/mo)',1800,0,500000,0.01],
   integrateHours:['Integration hours / incident',1,0,4,0.01],
   build:['Build setup ($)',50000,0,5000000,0.01],buildOps:['Build ($/mo)',900,0,500000,0.01],
   buildHours:['Build hours / incident',0.5,0,4,0.01]
  }
 },
 buyer:{
  title:'Network self-service',question:'Would more buyers choose self-service?',
  note:'Compare a network change requested by ticket with the same change through a portal or API. Keep isolation, delivery time, price and support identical. Buyer response is unknown. Start with costs alone.',
  terms:'One group of independent, equally likely prospects decides in month 6. Win rate means acceptance before capacity limits. Each served contract replaces one node of wholesale rental for months 6–17. Enter monthly contribution after delivery costs and displaced wholesale margin. Both offers include this contribution. Self-service adds setup in month 3 and fixed operations in months 6–17 only. No renewals or separate labor savings. Do not add the network segmentation results.',
  fields:{
   volume:['Qualified opportunities',20,0,100,1],slots:['Available nodes',6,0,32,1],
   baseRate:['Ticket win rate (%)',20,0,100,0.01],net:['Net $ / deal / month',3000,0,100000,0.01],
   channel:['Self-service channel',0,0,1,1,['Portal','API']],
   setup:['Extra setup ($)',20000,0,5000000,0.01],monthly:['Extra cost ($/month)',500,0,500000,0.01],
   response:['Buyer response',0,0,1,1,['Off · costs only','Test my assumption']],
   shift:['Win-rate change (percentage points)',0,-100,100,0.01]
  }
 },
 spares:{
  title:'Spare capacity',paper:'spare-capacity',question:'How many hot spares meet the recovery deadline?',
  note:'In months 3–36, two tenants each lose a node twice per month. A pair means both tenants lose one at once. Replacement takes 4 hours. Without a spare or guaranteed partner slot, repair takes 24 hours. Test the worst overlap your contract must cover. Each spare displaces wholesale rent here. In an hourly pool, check which orders would actually go unfilled.',
  terms:'Each tenant rents eight nodes. From month 3, reserve zero, one shared or two dedicated nodes from the 32 installed. Each spare loses one node’s rent and saves only above-idle power. Use local stock first, then guaranteed slots at a flat fee per dispatch. Repair alone bypasses both. With zero partner slots, on demand is unavailable and its reference cost equals repair alone. Replenish between groups and alternate priority across pairs. Rent continues. Credit all outage hours, capped per tenant per month. No retainer or additional setup cost. Rank only plans meeting the deadline, including equality.',
  fields:{
   volume:['Simultaneous pairs / month',1,0,2,1],slots:['Guaranteed partner slots',2,0,2,1],
   deadline:['Deadline per failure (h)',4,1,24,1],fee:['External dispatch ($)',16000,0,100000,0.01],
   rate:['Credit / outage hour ($)',500,0,10000,0.01],cap:['Monthly cap / tenant ($)',6000,0,1000000,0.01]
  }
 },
 recognition:{
  title:'Procurement & recognition',paper:'recognition',question:'Would presenting existing proof win enough business?',
  note:'Compare two separate uses of the same budget. Highlight proof for buyers already considering you, or document eligibility for bids that would otherwise be closed. Keep pricing and service quality fixed. The commercial effect of ClusterMAX recognition is unknown.',
  terms:'Pay once in month 3 to present evidence you already have permission to use. Exclude the cost of attaining a rating. Each independent buyer decides in month 6. Multiply shortlist probability by acceptance given a shortlist. For eligibility, keep ordinary buyers unchanged and add distinct bids at their overall acceptance rate. Cap each possible combined outcome at the available nodes before averaging. Each served deal uses one node in months 6–17. Enter monthly contribution after delivery costs and displaced wholesale margin. No renewals or waiting list. Cash and payback follow expected flows. Keep other studies separate.',
  fields:{
   volume:['Eligible buyers',20,0,100,1],slots:['Available nodes',6,0,32,1],
   net:['Net $ / deal / month',3000,0,100000,0.01],setup:['Proof budget ($)',12000,0,5000000,0.01],
   shortlist:['Shortlisted (%)',50,0,100,0.01],accept:['Accepted if shortlisted (%)',40,0,100,0.01],
   rate:['New bid acceptance (%)',25,0,100,0.01],
   response:['Buyer response',0,0,1,1,['Off · costs only','Test my assumptions']],
   visible:['With proof · shortlisted (%)',50,0,100,0.01],conversion:['With proof · accepted if shortlisted (%)',40,0,100,0.01],
   bids:['Newly eligible bids',0,0,100,1]
  }
 },
 portal:{
  title:'Customer portal',paper:'customer-portal',question:'How much customer portal should you build?',
  note:'Twelve teams each rent two GPU nodes. Compare staff handling tickets, a basic provisioning form, infrastructure self-service and an integrated developer portal with templates and an API. Each path delivers the same tasks.',
  terms:'Teams rent in months 7–18 and independently renew in month 19 through month 36. Each active team adds $4,000 monthly above displaced wholesale after other delivery costs. Assisted, basic, self-service and developer paths require 0.75, 0.50, 0.18 and 0.12 staff hours per completed request. Fixed payroll buys enough hours for all twelve teams on assisted service at the chosen volume every month from month 7, even after departures. Only avoidable hours generate savings. Charge one complete build budget in month 3. Use assisted service until launch in month 7, 9 or 11 plus the selected delay. From launch, maintenance and hosting cost $700, $1,500 or $3,500 monthly. Basic and self-service also pay the greater of the minimum or the per-team license charge, including the minimum at zero teams. Average the bill over all possible renewal counts. The developer break-even rate moves in 0.01 percentage point steps and the separate fee in cents per active team-month. Cash and payback use expected flows. Assume existing identity, scheduling, metering and billing. Exclude options that cannot meet the required service.',
  fields:{
   volume:['Requests / team / month',8,0,32,1],wage:['Support $ / hour',80,0,500,0.01],
   committed:['Staffing',0,0,1,1,['Avoidable hours','Fixed payroll']],
   delay:['Launch delay (months)',0,0,7,1],
   basic:['Basic build ($)',12000,0,5000000,1],self:['Self-service build ($)',40000,0,5000000,1],
   developer:['Developer build ($)',90000,0,5000000,1],
   minimum:['License minimum / month ($)',500,0,100000,0.01],
   license:['License / team / month ($)',50,0,10000,0.01],
   renewal:['Ordinary renewal (%)',75,0,100,0.01],
   response:['Developer renewal effect',0,0,1,1,['Off · same renewal','Test my assumption']],
   scenario:['Developer renewal (%)',75,0,100,0.01]
  }
 },
 metering:{
  title:'Metering & billing',paper:'metering',question:'When does flexible GPU billing pay for itself?',
  note:'Two tenants each reserve four eight-GPU nodes. Compare fixed rent with three ways to meter the same workloads. Try 14,000 GPU-hours each to redistribute the work without changing total demand.',
  terms:'Each tenant can allocate up to 23,360 GPU-hours monthly. From month 9 the eight nodes replace wholesale rent. Power follows actual allocation, including missed hours. Idle power and shared overhead remain. Fixed billing has no extra cost. Pay setup once in month 3. From launch, deduct monthly operations and any license fee. Only the build can slip beyond month 9. Until then collect fixed rent. Tenant choice compares full bills before errors. Ties prefer fixed, then usage. Missed hours reduce recorded allocations before each tenant’s minimum. Collect month-end with no later corrections. Even when a tenant stays fixed, the meter incurs full costs and the license percentage applies to combined receipts. No extra demand or resale. Usage thresholds vary one input at a time in cents or 0.01 percentage points against fixed NPV, including setup.',
  fields:{
   offer:['Contract for metered paths',0,0,2,1,['Both on minimum','Both on usage','Each picks cheapest']],
   volume:['Tenant A · GPU-hours / month',8000,0,23360,1],other:['Tenant B · GPU-hours / month',20000,0,23360,1],
   rent:['Fixed $ / tenant / month',120000,0,1000000,1],
   usage:['Usage $ / GPU-hour',9,0,100,0.01],rate:['Minimum plan $ / GPU-hour',8,0,100,0.01],
   floor:['Minimum GPU-hours / tenant',12000,0,23360,1],
   manual:['Manual setup ($)',6000,0,5000000,1],manualOps:['Manual $ / month',4000,0,500000,1],manualLoss:['Manual missed (%)',4,0,100,0.01],
   license:['License setup ($)',30000,0,5000000,1],licenseOps:['License operations $ / month',2500,0,500000,1],licenseLoss:['License missed (%)',1,0,100,0.01],
   build:['Build setup ($)',100000,0,5000000,1],buildOps:['Build $ / month',3000,0,500000,1],buildLoss:['Build missed (%)',0.25,0,100,0.01],
   minimum:['License minimum $ / month',1500,0,500000,1],share:['License % of receipts',1,0,100,0.01],
   delay:['Build delay (months)',0,0,27,1]
  }
 },
 scheduling:{
  title:'GPU scheduling',paper:'scheduling',question:'Which jobs fit before the cluster must return?',
  note:'A customer reserves 32 GPUs and leaves them idle for 160 hours a month. Test whether extra jobs can finish before each guaranteed start. The example assumes explicit permission and tested runtimes. Neither follows from idle capacity alone. The dedicated baseline leaves gaps idle. If hourly buyers could use them, compare job earnings with the margin those rentals would earn.',
  terms:'From month 9, replace four nodes of wholesale rent with $120,000 monthly. The primary customer uses all 32 GPUs for 570 hours. Hold the remaining 160 hours idle unless the customer releases them without early recall. Each month starts with independent jobs ready to run. Pack the earliest windows first, filling each physical GPU before opening another. Use the same runtime for a partial batch. Reserve the final return interval on every used window for all 32 GPUs. Count physical GPU power once, including return. No carryover, interrupted jobs or resale of unfinished work. Charge setup in month 3 and monthly costs plus the rent reduction in months 9–36. The license and build options both use fractional scheduling. Only use concurrency and time bounds verified for the same output, isolation and return requirements. Ineligible paths show costs if purchased despite the restriction. Break-even fees cover all incremental costs at the displayed job count. The rent limit is the largest total monthly concession that matches or beats dedicated NPV at the current fee, capped at full rent. A dash means no applicable threshold.',
  fields:{
   permission:['Customer release',1,0,1,1,['No reuse allowed','Explicit release']],
   windows:['Windows per month',0,0,2,1,['10 × 16 hours','20 × 8 hours','40 × 4 hours']],
   restore:['Return time (min)',60,1,960,1],
   qualified:['Fractional workload',1,0,1,1,['Not qualified','Assume validated']],
   wholeTime:['Whole GPU (min / job)',240,15,1440,1],
   fractionTime:['Shared GPU (min / batch)',300,15,1440,1],
   slots:['Jobs per shared GPU',2,1,8,1],
   volume:['Ready jobs / month',1400,0,5000,1],price:['Net $ / completion',12,0,10000,0.01],
   concession:['Rent reduction $ / month',0,0,120000,1],
   whole:['Whole GPU setup ($)',12000,0,5000000,1],license:['License setup ($)',36000,0,5000000,1],
   build:['Build setup ($)',100000,0,5000000,1],
   wholeOps:['Whole GPU $ / month',1500,0,500000,1],licenseOps:['License + ops $ / month',3000,0,500000,1],
   buildOps:['Build $ / month',1200,0,500000,1]
  }
 },
 storage:{
  title:'Training storage',paper:'storage',question:'Who benefits when GPUs spend less time waiting?',
  note:'Compare the same 32 GPUs under a fixed reservation. Faster storage gives the customer more training time. Test a separate performance payment to see what the provider could recover.',
  terms:'From month 9 through 36, four fully powered nodes replace wholesale sales with $120,000 monthly rent. Pay setup in month 3. Each month includes 40 reads of 3.6 decimal TB. Both upgrades fetch cold inputs from object storage and reuse warm copies. Direct storage reads every input from object storage. Each checkpoint and restore moves 1.8 TB. Local NVMe caches inputs only. Parallel storage keeps durable checkpoints without an object copy. Verify durability, capacity and sustained aggregate throughput before comparing. All GPUs wait together during serial transfers except writes hidden by training. Overlap leaves transfer charges unchanged. Only positive GPU-hour gains over direct earn the optional payment. All prices and performance are illustrative.',
  fields:{
   volume:['Checkpoints / month',240,0,600,1],restores:['Restores / month',4,0,40,1],
   cold:['Cold loads per 40 reads',4,4,40,1],hidden:['Write overlap (%)',0,0,100,1],
   objectRate:['Object read & write (GB/s)',1,1,100,0.1],cacheRate:['NVMe read (GB/s)',8,1,100,0.1],
   parallelRead:['Parallel read (GB/s)',4,1,100,0.1],parallelWrite:['Parallel write (GB/s)',6,1,100,0.1],
   readPrice:['Object read $ / TB',10,0,1000,0.01],writePrice:['Object write $ / TB',2,0,1000,0.01],
   bundled:['Object restores',0,0,1,1,['Charge reads','Bundled']],
   cache:['NVMe setup ($)',12000,0,5000000,1],cacheOps:['NVMe $ / month',1740,0,500000,1],
   parallel:['Parallel setup ($)',48000,0,5000000,1],parallelOps:['Parallel $ / month',6080,0,500000,1],
   response:['Contract',0,0,1,1,['Fixed rent','Test performance payment']],
   bonus:['$ / extra productive GPU-hour',0,0,1000,0.01]
  }
 },
 hosting:{
  title:'Model hosting',paper:'model-hosting',question:'Can two customers share one GPU node?',
  note:'Each customer sends 3 requests per second for 300 hours a month. Try one hour of overlap. If one node cannot handle both peaks, reserve a second for the whole month. No failover capacity is included.',
  terms:'Each request uses 2,000 input and 500 output tokens. Verify sustained throughput with both models resident, tenant isolation and agreed quality. Test each customer at the 99th percentile for first token within 1 second and completion within 30 seconds. Assume smooth arrivals and no queuing across windows. Below 3 requests/s per node, defer all endpoint offers. Dedicated always uses two nodes. With permission to share, a single node must sustain 6 requests/s during any overlap. Otherwise use one node per tenant at peak and keep the shared fee. Pay setup in month 3. Both customers commit from launch through month 36. License and dedicated launch in month 6, combined routing and in-house deployment in month 7, internal build in month 9. Monthly costs cover both customers including licensing, support, upgrades and data movement. Each fully powered node displaces its wholesale sales. No resale of idle time. Excluded plans stay wholesale. Prices and throughput are hypothetical.',
  fields:{
   volume:['Overlap (hours / month)',0,0,300,1],
   rate:['Requests / second per node',4,0,100,0.1],
   allowed:['Customer terms',1,0,1,1,['Physical isolation','Sharing allowed']],
   dedicatedFee:['Dedicated $ / customer',42000,0,500000,1],fee:['Shared $ / customer',32000,0,500000,1],
   dedicated:['Dedicated setup ($)',48000,0,5000000,1],license:['License setup ($)',60000,0,5000000,1],
   hybrid:['Combined setup ($)',100000,0,5000000,1],build:['Build setup ($)',180000,0,5000000,1],
   dedicatedOps:['Dedicated $ / month',10000,0,500000,1],licenseOps:['License $ / month',14000,0,500000,1],
   hybridOps:['Combined $ / month',10000,0,500000,1],buildOps:['Build $ / month',8000,0,500000,1]
  }
 },
 rag:{
  title:'Managed RAG',paper:'managed-rag',question:'How much retrieval can a flat fee cover?',
  note:'Two customers already pay for dedicated model hosting. Add retrieval-augmented generation (RAG) to ground answers in their documents. Try raising traffic, then charge $1.51 per 1,000 requests above the pooled allowance.',
  terms:'Keep two dedicated nodes from month 6 through 36 at $42,000 each per month. Pay $48,000 in month 3 and $10,000 monthly from launch, displacing wholesale and budgeting full power. Each retrieval replaces an existing request within 2,000 input and 500 output tokens. Split volume evenly across tenants, up to 3 requests/s each for 300 hours. Validate isolation, deletion, answer quality, latency, storage and refresh capacity before quoting. No new GPU or failover reserve. The subscription runs from launch even at zero use. Overage applies only above the shared allowance and is prorated per request. Pay setup in month 6 and initial ingestion one month before launch. Process 500 tokens per chunk at $100 per million chunks plus $0.10 per million embedding tokens. Each query embeds 50 tokens and costs $0.50 per thousand for API processing. Assume a fixed $300 monthly storage and transfer budget within tested capacity. License costs $4,000 monthly plus the greater of $5,000 or $4 per 1,000. Combine licensed vector search with internal pipelines for $6,000 plus the greater of $2,000 or $1 per 1,000. Build costs $7,000 monthly. All prices and demand are hypothetical.',
  fields:{
   volume:['Retrievals / month · total',2000000,0,6480000,1],
   chunks:['Chunks per customer',10000000,1,100000000,1],
   refresh:['Replaced monthly (%)',10,0,100,1],
   fee:['$ / customer / month',9000,0,100000,1],
   allowance:['Included requests · total',2000000,0,6480000,1],
   overage:['$ / 1,000 above allowance',0,0,100,0.001],
   support:['Extra support $ / month',0,0,100000,1],
   qualified:['Service requirements',1,0,1,1,['Cannot meet','Assume validated']]
  }
 },
 tuning:{
  title:'Fine-tuning',paper:'fine-tuning',question:'Which training orders can you deliver on time?',
  note:'One server has eight GPUs. A full fine-tune occupies all eight. Each LoRA adapter needs a pair. Try adding one minute to the adapter runtime, then see whether shifting the bookings can recover the lost orders.',
  terms:'Repeat the same booking 30 times per month. All jobs arrive at the start of each window. Changing its length shifts the next submission time too. Verify customer consent, maintenance time, isolation, quality and concurrent runtimes including staging, evaluation, retries and cleanup. Enter zero demand for unqualified jobs. LoRA updates an adapter for a specific base model. Full fine-tuning updates all weights. Bill only successful deliveries and assume all admitted jobs succeed. Decline excess requests before booking. No carryover or idle resale. Pick the highest monthly contribution after direct costs ($30 per adapter and $200 per full job), operations and software. Ties favor fewer full jobs, then fewer adapters. Fund setup in month 3. License launches in month 6 at $4,000 monthly plus the greater of $6,000 or 15% of sales. Combine licensed scheduling with an internal API from month 8 at $5,000 plus the greater of $3,000 or 5%. Build from month 10 at $7,000 monthly. Add extra operating costs to each path from launch. Displace one node of wholesale rent and budget full power for all 730 hours from launch. All prices, durations and demand are illustrative.',
  fields:{
   volume:['LoRA orders / window',8,0,16,1],
   full:['Full orders / window',1,0,1,1],
   parallel:['Concurrent LoRA jobs',2,0,2,1,['1 job','2 jobs','4 jobs']],
   minutes:['LoRA duration (min)',360,1,1460,1],
   fullMinutes:['Full duration (min)',720,1,1460,1],
   window:['Booking length (min)',1440,720,1460,1],
   adapterFee:['$ / LoRA delivery',130,0,100000,1],
   fullFee:['$ / full delivery',1050,0,100000,1],
   extraOps:['Extra costs $ / month',0,0,100000,1],
   license:['License setup ($)',40000,0,5000000,1],
   combine:['Combined setup ($)',90000,0,5000000,1],
   build:['Build setup ($)',160000,0,5000000,1]
  }
 },
 identity:{
  title:'Enterprise identity',paper:'enterprise-identity',question:'Which contracts would pay for delegated access?',
  note:'Basic buyers accept single sign-on (SSO) with provider-managed access. Delegated buyers also require customer-managed roles, project quotas and audit exports. Enter hypothetical awards if qualified. If you only know the bid count, try zero awards.',
  terms:'Each organization reserves one node for months 15–32. Assign basic awards first, then delegated awards up to the node limit. All paths require organization accounts and access removal. SSO alone cannot serve delegated buyers. The suite licenses enterprise controls. Combine licenses federation and adds internal controls. Build maintains integrations internally. Require evidence by the cutoff month. A missed deadline leaves the funded platform with costs and no contracts. Spend $40,000 / $80,000 / $140,000 / $240,000 respectively in month 3. Monthly operations cost $2,000 / $3,000 / $4,000 / $5,000 plus any extra cost. Pay software minimums of $1,000 / $5,000 / $1,000 / $0 or $500 / $1,500 / $500 / $0 per active organization, whichever is higher. Both costs run from readiness through month 36. Each active contract displaces one node of wholesale sales and adds $2,000 monthly delivery expense plus power up to full draw. Return nodes to wholesale after month 32. No renewal, premium or labor saving is assumed.',
  fields:{
   basic:['Basic awards if qualified',2,0,4,1],
   volume:['Delegated awards if qualified',2,0,4,1],
   capacity:['Available nodes',4,0,4,1],
   fee:['Basic $ / node / month',40000,0,200000,1],
   delegatedFee:['Delegated $ / node / month',40000,0,200000,1],
   extraOps:['Extra operations $ / month',0,0,100000,1],
   cutoff:['Proof due by month',14,1,14,1],
   sso:['SSO ready month',6,4,36,1],
   suite:['Suite ready month',9,4,36,1],
   combine:['Combine ready month',11,4,36,1],
   build:['Build ready month',14,4,36,1]
  }
 }
};

function strategyDefaults(id) {
 return Object.fromEntries(Object.entries(serviceStudies[id].fields).map(([key,f])=>[key,f[1]]));
}

function validateStrategyInputs(id,values) {
 if (!Object.hasOwn(serviceStudies,id)) throw Error('Unknown study');
 const study=serviceStudies[id];
 for (const [key,[label,,min,max,step]] of Object.entries(study.fields)) {
  const v=values[key];
  if (!Number.isFinite(v)||v<min||v>max||Math.abs(v/step-Math.round(v/step))>1e-7)
   throw Error(`${label} needs a value from ${min} to ${max} in steps of ${step}.`);
 }
 if (id==='storage' && !values.response && values.bonus!==0)
  throw Error('Use zero performance payment for fixed rent.');
 if (id==='portal' && !values.response && values.scenario!==values.renewal)
  throw Error('Use ordinary renewal when the developer renewal effect is off.');
 if (id==='recognition' && !values.response &&
     (values.visible!==values.shortlist || values.conversion!==values.accept || values.bids!==0))
  throw Error('Keep rates unchanged and newly eligible bids at zero when response is off.');
 if (id==='buyer') {
  const rate=Math.round((values.baseRate+values.shift)*100);
  if (rate<0 || rate>10000 || (!values.response && values.shift!==0))
   throw Error('Keep the resulting win rate between 0% and 100% and use zero change when response is off.');
 }
}

// Expected min(acceptances, slots). Each prospect wins with probability p.
// For each remaining capacity k, a win earns one deal and leaves k-1 slots.
function servedDeals(count,slots,p,extra=0,otherRate=0) {
 const served=Array(Math.min(count+extra,slots)+1).fill(0);
 for (let i=0;i<count+extra;i++) {
  const probability=i<count?p:otherRate;
  for (let k=served.length-1;k>0;k--)
   served[k]+=probability*(1+served[k-1]-served[k]);
 }
 return served.at(-1);
}

function backfill(v,n,shared) {
 const windows=[10,20,40][v.windows];
 const width=160*60/windows;
 const duration=shared?v.fractionTime:v.wholeTime;
 const slots=shared?v.slots:1;
 const blocked=!v.permission?'No release':shared && !v.qualified?'Not qualified':'';
 const waves=blocked?0:Math.max(0,Math.floor((width-v.restore)/duration));
 const perWindow=waves*32*slots;
 const jobs=Math.min(n,perWindow*windows);
 const used=jobs?Math.ceil(jobs/perWindow):0;
 // Full windows end on a GPU boundary. Only the last GPU can be partly full.
 const active=(Math.ceil(jobs/slots)*duration+used*32*v.restore)/60;
 return {windows,width,duration,slots,blocked,perWindow,jobs,used,active};
}

// Compare exclusive alternatives for the same four nodes. The rest of the
// fleet serves hourly demand first. Identical windows can be pooled only
// after rounding each rental down and reserving its own return interval.
function schedulingPortfolio(engine,book,v,{demand,spares,rate}) {
 if (!Number.isInteger(demand)||demand<0||demand>64||
     !Number.isInteger(spares)||spares<0||spares>28||
     !Number.isFinite(rate)||rate<0||rate>100||Math.abs(rate*100-Math.round(rate*100))>1e-7)
  throw Error('Check hourly demand, spare nodes and the hourly price.');
 const {rows}=strategyComparison(engine,book,'scheduling',v,false);
 const p=engine.params(book);
 const ledger=typeof module==='undefined'?PortfolioEconomics:require('../economy/portfolio');
 const {windows,width}=rows[1];
 const usable=v.permission?Math.max(0,width-v.restore):0;
 const hours=Math.floor(usable/60)*windows;
 const ids=[0,1,2,3];
 function dispatch(released) {
  const intervals=[{hours:570,jobs:ids,demand:0,load:1}];
  if (hours) intervals.push({hours,jobs:[],released,demand,load:1});
  intervals.push({hours:160-hours,jobs:[],demand:0,load:0});
  return ledger.month(p,{reserved:4,spares,replace:false,intervals,
   rent:30000,rate,support:0,usageCost:0,thresholdBps:0,creditPct:0});
 }
 const idle=dispatch([]),rent=dispatch(v.permission?ids:[]);
 const sold=rent.metered-idle.metered;
 const restore=hours?sold/hours*windows*v.restore/60:0;
 const power=(sold+restore)*p.power*(1-p.idle/100)*p.pue*p.energy/p.perNode;
 const margin=rent.hourly-idle.hourly-power-(sold?v.concession:0);
 let weight=0;
 for(let m=9;m<=engine.months;m++) weight+=(1+p.hurdle/100)**(-m/12);
 const displaced=Math.max(0,margin);
 const options=[{name:'Idle',npv:0}];
 if (sold) options.push({name:'Hourly',npv:margin*weight});
 for (const r of rows.slice(1)) {
  if (r.eligible && r.jobs) options.push({name:r.name,npv:r.npv});
 }
 const best=Math.max(...options.map(r=>r.npv));
 return {eligible:usable*windows*32/60,hours,sold,restore,power,margin,displaced,
  baseline:margin>0?'Hourly':'Idle',
  leaders:options.filter(r=>best-r.npv<1e-6).map(r=>r.name),
  options:options.map(r=>({...r,added:r.npv-displaced*weight}))};
}

function schedulingPanel() {
 return `<section class="card" id="scheduleFleet">
  <div class="label">Separate portfolio test · illustrative · unsaved</div>
  <h2>Would hourly customers take these windows?</h2>
  <p>Keep four nodes reserved. Serve hourly buyers from the other 28 nodes first, holding any spares aside. With explicit release and no early recall, compare leaving the windows idle, renting to overflow buyers or reserving all four nodes for jobs. This test assumes permission for either use separately. Fractional jobs also need a qualified workload.</p>
  <div class="formgrid">
   <label>Hourly nodes requested per window<input name="demand" type="number" required min="0" max="64" value="31"></label>
   <label>Nodes held as spares<input name="spares" type="number" required min="0" max="28" value="0"></label>
   <label>Hourly price ($/GPU-hour)<input name="rate" type="number" required min="0" max="100" step="0.01" value="3"></label>
  </div>
  <div id="fleetResult" aria-live="polite"></div>
  <p>Can you rent some nodes while running jobs on others? Check consent for simultaneous use, then <a href="blog-return.html">try a split in the return-time example</a>. It uses its own inputs.</p>
  <details><summary>What counts as displaced work?</summary>
   <p>Assume the selected release permits both uses without recall. Each overflow buyer takes a full node for every whole hour that fits before return. Power includes return on rented nodes. Scheduled jobs reserve the entire pool, including unused time. Each reuse option pays the selected rent reduction once per month.</p>
   <p>Pay scheduling setup in month 3. Repeat demand, prices and operating cash flows in months 9–36. Compare options within one split. Changing the spare count does not value the spare itself. Discount monthly margins at 12% effective annual. Monthly rent, idle power and shared support are unchanged. Assume no failures. Spares stay unavailable. Saved cases and the dedicated comparison exclude this test.</p>
  </details>
  <details><summary>Which records would change the decision?</summary>
   <p>Check <button type="button" class="link" data-related="metering">metering</button> against each tenant’s invoice minimum and usage. Match <button type="button" class="link" data-related="hosting">model hosting</button> request timestamps to see which peaks overlap. Use failure and repair intervals in <button type="button" class="link" data-related="spares">hot spares</button> to find simultaneous outages.</p>
   <p>Each study can claim the same capacity or invoice. Reconcile assignments and bills on one timeline before combining gains.</p>
  </details>
 </section>`;
}

function bindSchedulingPanel(body,v,open,edits) {
 const panel=body.querySelector('#scheduleFleet');
 const result=panel.querySelector('#fleetResult');
 panel.querySelectorAll('[data-related]').forEach(btn=>btn.onclick=()=>{
  open(btn.dataset.related);
  root.querySelector('[data-study][aria-pressed="true"]').focus();
 });
 const fields=[...panel.querySelectorAll('input')];
 for (const f of fields) if (f.name in edits) f.value=edits[f.name];
 panel.oninput=()=>{
  for (const f of fields) {
   edits[f.name]=f.value;
   f.setAttribute('aria-invalid',String(!f.validity.valid));
  }
  if (fields.some(f=>!f.validity.valid)) {
   result.textContent='Check hourly demand, spare nodes and price.';
   return;
  }
  const inputs=Object.fromEntries(fields.map(f=>[f.name,f.valueAsNumber]));
  const x=schedulingPortfolio(E,B,v,inputs);
  result.innerHTML=`<h3>Highest unsplit NPV · ${x.leaders.join(' / ')}</h3>
   <p>${v.permission?`${fmt(x.eligible,2)} GPU-hours remain after return. Hourly buyers would take ${fmt(x.sold)} additional GPU-hours. Return uses another ${fmt(x.restore,2)} GPU-hours.`:'No customer release. All 5,120 idle GPU-hours remain exclusive.'}</p>
   <p>${x.sold?`Hourly margin after power and rent reduction is ${usd(x.margin,2)} per month.`:''} Scheduling displaces <strong>${usd(x.displaced,2)} per month</strong>. Compare against ${x.baseline==='Idle'?'leaving the windows idle':'hourly overflow'}.</p>
   <table><caption>Added NPV vs. ${x.baseline} · 36 months</caption><tbody>${x.options.map(r=>
    `<tr><th scope="row">${r.name}</th><td>${usd(r.added,2)}</td></tr>`).join('')}</tbody></table>
   <small>These differences measure the value of switching uses, not total project NPV. The job fee and rent thresholds below compare scheduling with dedicated idle time, even when hourly wins.</small>`;
 };
 panel.oninput();
}

function meterPlans(v,discount) {
 const tenants=[v.volume,v.other].map(hours=>{
  const prices=[v.rent*100,hours*Math.round(100*v.usage),Math.max(hours,v.floor)*Math.round(100*v.rate)];
  // Choose using full invoices in cents, before any missed events.
  const cheapest=prices.indexOf(Math.min(...prices));
  const contract=v.offer===2?cheapest:2-v.offer;
  return {hours,contract,expected:prices[contract]/100};
 });
 const service=2*v.rent;
 return ['manual','license','build'].map(key=>{
  const loss=v[key+'Loss'];
  const start=9+(key==='build'?v.delay:0);
  const weight=discount.slice(start-1).reduce((a,b)=>a+b,0);
  const cost=gross=>v[key+'Ops']+(key==='license'?Math.max(v.minimum,gross*v.share/100):0);
  const bills=tenants.map(({hours,contract,expected})=>{
   const captured=hours*(1-loss/100);
   const billed=contract===2?Math.max(captured,v.floor):captured;
   return {plan:['Fixed','Usage','Minimum'][contract],expected,
    amount:contract===0?v.rent:billed*(contract===1?v.usage:v.rate)};
  });
  const gross=bills[0].amount+bills[1].amount;
  const leak=Math.max(0,bills[0].expected+bills[1].expected-gross);
  // Usage-only thresholds stay comparable even when the selected offer changes.
  function covers(rate,missed) {
   const receipts=(v.volume+v.other)*(1-missed/100)*rate;
   return (receipts-cost(receipts)-service)*weight-v[key]*discount[2]>=-1e-7;
  }
  function first(predicate) {
   let lo=0,hi=10001;
   while (lo<hi) {
    const mid=Math.floor((lo+hi)/2);
    if (predicate(mid/100)) hi=mid;
    else lo=mid+1;
   }
   return lo;
  }
  const cents=first(rate=>covers(rate,loss));
  const limit=first(missed=>!covers(v.usage,missed))-1;
  return {name:{manual:'Manual',license:'License',build:'Build'}[key],setup:v[key],start,
   bills,gross,leak,billing:cost(gross),price:cents>10000?null:cents/100,limit:limit<0?null:limit/100};
 });
}

function portalPlans(v,n,discount) {
 const rate=v.renewal/100;
 const bill=count=>Math.max(v.minimum,count*v.license);
 // Average the invoice after applying its floor to each possible cohort.
 const mass=[1];
 for (let i=1;i<=12;i++) {
  mass.push(0);
  for (let k=i;k>0;k--) mass[k]=mass[k]*(1-rate)+mass[k-1]*rate;
  mass[0]*=1-rate;
 }
 const expectedBill=mass.reduce((sum,p,k)=>sum+p*bill(k),0);
 const labor=(count,hours)=>n*v.wage*(v.committed?12*0.75:count*hours);
 const assisted=count=>4000*count-labor(count,0.75);
 const plans=[['Assisted',0,7,0.75,0,false],['Basic',v.basic,7,0.50,700,true],
  ['Self-service',v.self,9,0.18,1500,true],['Developer',v.developer,11,0.12,3500,false]];
 const options=plans.map(([name,setup,start,hours,fixed,licensed],i)=>{
  const first=start+(i?v.delay:0);
  const count=12*(i===3?v.scenario/100:rate);
  const margin=(teams,invoice)=>4000*teams-labor(teams,hours)-fixed-(licensed?invoice:0);
  return {name,setup,first,hours,fixed,invoice:licensed?expectedBill:0,
   before:margin(12,bill(12))-assisted(12),
   after:margin(count,expectedBill)-assisted(12*rate)};
 });
 const beforePV=first=>discount.slice(first-1,18).reduce((a,b)=>a+b,0);
 const afterPV=discount.slice(18).reduce((a,b)=>a+b,0);
 // Compare identical realized cohorts, including the floor at zero renewals.
 const self=options[2];
 const early=self.before*beforePV(self.first)-self.setup*discount[2];
 const chance=mass.reduce((sum,p,k)=>{
  const saved=labor(k,options[0].hours)-labor(k,self.hours);
  const gain=early+(saved-self.fixed-bill(k))*afterPV;
  return gain>1e-6?sum+p:sum;
 },0);
 const dev=options[3];
 // Extra renewals incur support work. There is no displaced ticket for a lost team.
 const slope=12*afterPV*(4000-(v.committed?0:n*v.wage*dev.hours));
 const feeWeight=12*(beforePV(dev.first)+rate*afterPV);
 return {options,slope,feeWeight,chance,baseline:m=>m<7?0:assisted(m<19?12:12*rate)};
}

function recognitionCase(v,discount) {
 const deals=(s,a,n=0)=>servedDeals(v.volume,v.slots,s*a/10000,n,v.rate/100);
 const ordinary=deals(v.shortlist,v.accept);
 const cost=v.setup*discount[2];
 const worth=v.net*discount.slice(5,17).reduce((a,b)=>a+b,0);
 // Vary only one input from ordinary selling, irrespective of scenario edits.
 function first(start,end,count) {
  if ((count(end)-ordinary)*worth<cost) return null;
  while (start<end) {
   const mid=Math.floor((start+end)/2);
   if ((count(mid)-ordinary)*worth>=cost) end=mid;
   else start=mid+1;
  }
  return start;
 }
 return {ordinary,visibility:deals(v.visible,v.conversion),eligibility:deals(v.shortlist,v.accept,v.bids),
  cost,shortlist:first(Math.round(v.shortlist*100),10000,x=>deals(x/100,v.accept)),
  accept:first(Math.round(v.accept*100),10000,x=>deals(v.shortlist,x/100)),
  bids:first(0,serviceStudies.recognition.fields.bids[3],x=>deals(v.shortlist,v.accept,x))};
}

function buyerCase(v,discount) {
 const base=Math.round(v.baseRate*100);
 const deals=bp=>servedDeals(v.volume,v.slots,bp/10000);
 const ticket=deals(base),self=deals(base+Math.round(v.shift*100));
 const weight=discount.slice(5,17).reduce((a,b)=>a+b,0);
 const cost=v.setup*discount[2]+v.monthly*weight;
 const value=count=>(count-ticket)*v.net*weight;
 // Search the same 0.01 percentage-point grid the user can enter.
 let lo=base,hi=10001;
 while (lo<hi) {
  const mid=Math.floor((lo+hi)/2);
  if (value(deals(mid))>=cost) hi=mid;
  else lo=mid+1;
 }
 return {ticket,self,cost,benefit:value(self),threshold:lo>10000?null:(lo-base)/100};
}

// Month 3 starts the first two-month pair. Preserve the same incident total.
function incidentPair(average,pattern) {
 if (pattern===0) return [average,average];
 return pattern===1?[2*average,0]:[0,2*average];
}

function sparePlans(pairs,v) {
 const plans=['On demand','Shared','Dedicated','Repair only'];
 return plans.map((name,i)=>{
  const local=i===3?0:i;
  const slots=i===3?0:v.slots;
  // One spare covers all isolated events but leaves one failure per pair.
  // With a single available replacement, alternate the waiting tenant.
  const needed=capacity=>capacity===0?4:capacity===1?pairs:0;
  const repairs=needed(local+slots);
  const calls=needed(local)-repairs;
  const hours=[Math.floor(repairs/2),Math.ceil(repairs/2)].map(count=>8+20*count);
  const credits=hours.reduce((sum,h)=>sum+Math.min(v.cap,h*v.rate),0);
  const misses=v.deadline<4?4:v.deadline<24?repairs:0;
  const unavailable=i===0 && !slots;
  return {name,local,calls,hours,credits,misses,unavailable,eligible:!unavailable && !misses,
   monthly:credits+calls*v.fee};
 });
}

function spareStatus(r) {
 if (r.unavailable) return 'No partner slots';
 return r.misses?r.misses+' missed / month':'Meets deadline';
}

// Each full job blocks every pair. Identical adapters then fit in waves.
function tuningSchedule(v,demand,fixed,minimum,share,required) {
 const pairs=2**v.parallel;
 let best,adapterFloor=Infinity,fullFloor=Infinity;
 for (let f=0;f<=v.full;f++) {
  const remaining=v.window-f*v.fullMinutes;
  if (remaining<0) continue;
  const limit=Math.min(demand,pairs*Math.floor(remaining/v.minutes));
  for (let a=0;a<=limit;a++) {
   const revenue=30*(a*v.adapterFee+f*v.fullFee);
   const direct=30*(a*30+f*200);
   const supplier=Math.max(minimum,revenue*share);
   const costs=direct+fixed+v.extraOps;
   const contribution=revenue-costs-supplier;
   if (!best || contribution>best.contribution) {
    const elapsed=f*v.fullMinutes+Math.ceil(a/pairs)*v.minutes;
    const gpuHours=30*(2*a*v.minutes+8*f*v.fullMinutes)/60;
    best={a,f,pairs,elapsed,gpuHours,revenue,direct,supplier,contribution};
   }
   // Revenue must cover both the supplier minimum and percentage tests.
   // Minimize over every feasible schedule, including ones that lose today.
   const needed=Math.max(required+costs+minimum,(required+costs)/(1-share));
   if (!a && contribution>=required) adapterFloor=0;
   if (!f && contribution>=required) fullFloor=0;
   if (a) adapterFloor=Math.min(adapterFloor,(needed-30*f*v.fullFee)/(30*a));
   if (f) fullFloor=Math.min(fullFloor,(needed-30*a*v.adapterFee)/(30*f));
  }
 }
 const floor=value=>Number.isFinite(value)?Math.max(0,Math.ceil(value-1e-8)):null;
 return {...best,adapterFloor:floor(adapterFloor),fullFloor:floor(fullFloor)};
}

function strategyComparison(engine,book,id,values,includeBands=true) {
 validateStrategyInputs(id,values);
 const study=serviceStudies[id];
 const p=engine.params(book,id==='inference'?{fill:values.fill}:{});
 const base=engine.project(p,'sx');
 const power=p.power*(1-p.idle/100)*p.pue*p.energy;
 const decision=id==='rag'?6:['inference','orchestration','recovery','buyer','recognition','portal','metering','scheduling','storage','hosting','tuning','identity'].includes(id)?3:2;
 const discount=base.rows.map(r=>(1+p.hurdle/100)**(-r.m/12));
 const serviceWeight=discount.slice(8).reduce((a,b)=>a+b,0);

 function run(n) {
  const rows=[];
  // Charge the baseline once per project. Each option adds only its difference.
  const templates=id==='network'?n*values.wage*3:0;
  let baselineCost=()=>templates;
  function add(name,startup,first,margin,prelaunch=0) {
   let delta=0,npv=0,projectNPV=base.npv,low=base.q.cash,cash=base.q.cash,payback=null;
   for (const [i,r] of base.rows.entries()) {
    const flow=(r.m===decision?-startup:r.m>=first?margin(r):0)-(r.m===first-1?prelaunch:0);
    const net=flow-(r.m>base.q.delay?baselineCost(r):0);
    delta+=flow;
    npv+=flow*discount[i];
    projectNPV+=net*discount[i];
    cash+=r.net+net;
    low=Math.min(low,cash);
    if (r.m>=first && delta>=0 && payback===null) payback=r.m;
    // Identity operating costs continue after the last contract ends.
    if (id==='identity' && delta<0) payback=null;
   }
   rows.push({name,startup,first,npv,delta,payback,low,cash,projectNPV,profit:base.profit+cash-base.cash});
  }
  const v=values;
  if (id==='setup') {
   add('Customer setup',0,Infinity);
   add('Manual',1200,3,()=>n*(v.fee-2*v.wage));
   add('License',4500,4,()=>n*(v.fee-0.5*v.wage)-v.license);
   add('Build',30000,5,()=>n*(v.fee-0.25*v.wage)-500);
  } else if (id==='network') {
   const sold=96*n*v.share/100;
   const extra=r=>sold*(r.rate-power/p.perNode);
   add('Templates',0,Infinity);
   add('License',12000,4,r=>extra(r)+n*2.5*v.wage-v.license);
   add('Build',40000,6,r=>extra(r)+n*2.75*v.wage-600);
  } else if (id==='identity') {
   add('Wholesale',0,Infinity);
   const active=r=>r.m>=15 && r.m<=32;
   const delivery=r=>2000+r.sales/p.nodes+power*engine.hours*(1-r.occupancy);
   const weight=discount.slice(14,32).reduce((a,b)=>a+b,0);
   const unitPV=base.rows.reduce((sum,r,i)=>sum+(active(r)?delivery(r)*discount[i]:0),0);
   const ceil=x=>Math.max(0,Math.ceil(x-1e-8));
   function offer(name,ready,setup,ops,minimum,perOrg,delegates) {
    const onTime=ready<=v.cutoff;
    const basic=onTime?Math.min(v.capacity,v.basic):0;
    const delegated=onTime && delegates?Math.min(v.capacity-basic,n):0;
    const served=basic+delegated;
    const supplier=count=>Math.max(minimum,count*perOrg);
    const revenue=basic*v.fee+delegated*v.delegatedFee;
    const monthly=r=>active(r)?revenue-served*delivery(r)-supplier(served): -minimum;
    const flow=r=>monthly(r)-ops-v.extraOps;
    let balance=-setup,peakNeed=setup;
    add(name,setup,ready,r=>{
     const amount=flow(r);
     balance+=amount;
     peakNeed=Math.max(peakNeed,-balance);
     return amount;
    });
    const r=rows.at(-1);
    const feeFloor=served?ceil((revenue-r.npv/weight)/served):null;
    const marginal=count=>ceil(unitPV/weight+supplier(count)-supplier(count-1));
    const room=onTime && delegates && basic<v.capacity;
    // Isolate a single additional delegated buyer, holding basic awards fixed.
    const basicPV=r.npv-delegated*(v.delegatedFee*weight-unitPV)+
     (supplier(served)-supplier(basic))*weight;
    const firstPV=basicPV-unitPV-(supplier(basic+1)-supplier(basic))*weight;
    const firstVsSSO=room && rows[1].eligible?ceil((rows[1].npv-firstPV)/weight):null;
    const noAwards=r.npv-revenue*weight+served*unitPV+(supplier(served)-minimum)*weight;
    let contracts=null;
    for (let count=1;count<=served;count++) {
     const sales=Math.min(count,basic)*v.fee+Math.max(0,count-basic)*v.delegatedFee;
     if (noAwards+weight*(sales-supplier(count)+minimum)-count*unitPV>=-1e-6) {
      contracts=count;
      break;
     }
    }
    Object.assign(r,{eligible:onTime,blocked:onTime?'':'Missed cutoff',basic,delegated,served,contracts,peakNeed,
     supplier:supplier(served),launchMargin:ready<=15?flow(base.rows[14]):0,feeFloor,
     firstMarginal:room?marginal(basic+1):null,firstVsSSO,
     firstVsWholesale:room?ceil(-firstPV/weight):null,
     lastMarginal:served?marginal(served):null});
   }
   offer('SSO',v.sso,40000,2000,1000,500,false);
   offer('Suite',v.suite,80000,3000,5000,1500,true);
   offer('Combine',v.combine,140000,4000,1000,500,true);
   offer('Build',v.build,240000,5000,0,0,true);
  } else if (id==='tuning') {
   add('Wholesale',0,Infinity);
   const displaced=r=>r.sales/p.nodes+power*engine.hours*(1-r.occupancy);
   function offer(name,setup,launch,fixed,minimum,share) {
    let hurdle=setup*discount[decision-1],weight=0;
    for (let i=launch-1;i<base.rows.length;i++) {
     hurdle+=displaced(base.rows[i])*discount[i];
     weight+=discount[i];
    }
    const schedule=tuningSchedule(v,n,fixed,minimum,share,hurdle/weight);
    add(name,setup,launch,r=>schedule.contribution-displaced(r));
    Object.assign(rows.at(-1),schedule,{launchMargin:schedule.contribution-displaced(base.rows[launch-1])});
   }
   offer('License',v.license,6,4000,6000,0.15);
   offer('Combine',v.combine,8,5000,3000,0.05);
   offer('Build',v.build,10,7000,0,0);
  } else if (id==='rag') {
   // Dedicated hosting continues unchanged, including the two displaced rentals.
   baselineCost=r=>r.m===3?48000:r.m<6?0:
    10000-84000+2*(r.sales/p.nodes+power*engine.hours*(1-r.occupancy));
   add('Hosting only',0,Infinity);
   const initial=2*v.chunks*(100+500*0.10)/1e6;
   const refreshCost=initial*v.refresh/100;
   const queries=n*(50*0.10/1e6+0.50/1000);
   const overage=Math.max(0,n-v.allowance)*v.overage/1000;
   function retrieval(name,setup,launch,fixed,minimum,perK) {
    if (!v.qualified) {
     add(name,0,Infinity);
     Object.assign(rows.at(-1),{eligible:false,blocked:'Requirements unmet'});
     return;
    }
    const supplier=Math.max(minimum,n*perK/1000);
    const cost=fixed+supplier+refreshCost+queries+300+v.support;
    const monthly=2*v.fee+overage-cost;
    add(name,setup,launch,()=>monthly,initial);
    const plan=rows.at(-1);
    const weight=discount.slice(launch-1).reduce((a,b)=>a+b,0);
    const floor=Math.max(0,Math.ceil(v.fee-plan.npv/(2*weight)-1e-8));
    Object.assign(plan,{initial,refreshCost,queries,supplier,cost,overage,monthly,feeFloor:floor});
   }
   retrieval('License',40000,8,4000,5000,4);
   retrieval('Combine',90000,10,6000,2000,1);
   retrieval('Build',160000,12,7000,0,0);
  } else if (id==='hosting') {
   add('Wholesale',0,Infinity);
   const peak=n>0?6:3;
   function host(name,key,launch) {
    const shared=key!=='dedicated';
    const blocked=v.rate<3?'Below 3 requests/s':shared && !v.allowed?'Isolation required':'';
    if (blocked) {
     add(name,0,Infinity);
     Object.assign(rows.at(-1),{blocked,eligible:false});
     return;
    }
    const nodes=shared && v.rate>=peak?1:2;
    const fee=shared?v.fee:v.dedicatedFee;
    const cost=v[key+'Ops'];
    const contribution=r=>2*fee-cost-nodes*(r.sales/p.nodes+power*engine.hours*(1-r.occupancy));
    add(name,v[key],launch,contribution);
    const plan=rows.at(-1);
    const weight=discount.slice(launch-1).reduce((a,b)=>a+b,0);
    // Both tenants pay the same monthly fee. Round up to the first whole dollar.
    const floor=target=>Math.max(0,Math.ceil(fee+(target-plan.npv)/(2*weight)-1e-8));
    Object.assign(plan,{nodes,fee,cost,firstMargin:contribution(base.rows[launch-1]),
     capacity:2*300*3/(engine.hours*nodes*v.rate),vsWholesale:floor(0),
     vsDedicated:shared?floor(rows[1].npv):null});
   }
   host('Dedicated','dedicated',6);
   host('License','license',6);
   host('Combine','hybrid',7);
   host('Build','build',9);
  } else if (id==='storage') {
   // Even at 1 GB/s the input bounds allow at most 360 hours of serial transfers.
   const hours=(tb,rate)=>tb*1000/rate/3600;
   const writes=n*1.8,restores=v.restores*1.8;
   function path(name,startup,fixed,cold,read,write,parallel=false) {
    const stage=hours(cold*3.6,v.objectRate)+hours((40-cold)*3.6,read);
    const writeTime=hours(writes,write);
    const blockedWrite=writeTime*(1-v.hidden/100);
    const restore=hours(restores,parallel?read:v.objectRate);
    const stalled=stage+blockedWrite+restore;
    const billedReads=cold*3.6+(parallel||v.bundled?0:restores);
    const transfer=billedReads*v.readPrice+(parallel?0:writes*v.writePrice);
    const cost=fixed+transfer;
    const direct=rows[0];
    const gained=direct?(direct.stalled-stalled)*4*p.perNode:0;
    const payment=Math.max(0,gained)*v.bonus;
    if (!direct) {
     baselineCost=r=>r.m<9?0:r.sales*4/p.nodes-120000+cost+4*power*engine.hours*(1-r.occupancy);
     add(name,0,Infinity);
    } else add(name,startup,9,()=>direct.cost-cost+payment);
    const fixedNPV=direct?(direct.cost-cost)*serviceWeight-startup*discount[2]:0;
    Object.assign(rows.at(-1),{stage,writeTime,blockedWrite,restore,stalled,transfer,cost,gained,payment,fixedNPV});
   }
   path('Direct object',0,740,40,v.objectRate,v.objectRate);
   path('NVMe cache',v.cache,v.cacheOps,v.cold,v.cacheRate,v.objectRate);
   path('Parallel storage',v.parallel,v.parallelOps,v.cold,v.parallelRead,v.parallelWrite,true);
   function threshold(a,b) {
    const extra=Math.max(0,a.gained)-Math.max(0,b.gained);
    if (a.fixedNPV>=b.fixedNPV) return 0;
    if (extra<=1e-9) return null;
    return Math.ceil((b.fixedNPV-a.fixedNPV)*100/(extra*serviceWeight)-1e-8)/100;
   }
   for (const r of rows.slice(1)) r.threshold=threshold(r,rows[0]);
   rows[2].vsCache=threshold(rows[2],rows[1]);
  } else if (id==='scheduling') {
   baselineCost=r=>r.m<9?0:r.sales*4/p.nodes-120000+
    4*power*(engine.hours-160-engine.hours*r.occupancy);
   add('Dedicated',0,Infinity);
   Object.assign(rows[0],{jobs:0,used:0,active:0,energy:0,blocked:'',fee:null});
   for (const [key,name] of [['whole','Whole GPU'],['license','License'],['build','Build']]) {
    const plan=backfill(v,n,key!=='whole');
    const energy=plan.active*power/p.perNode;
    const costs=v[key+'Ops']+energy+(v.permission?v.concession:0);
    const fee=plan.jobs?Math.ceil(100*(costs+v[key]*discount[2]/serviceWeight)/plan.jobs-1e-8)/100:null;
    add(name,v[key],9,()=>plan.jobs*v.price-costs);
    const ceiling=Math.floor(v.concession+rows.at(-1).npv/serviceWeight+1e-8);
    const reduction=plan.jobs && ceiling>=0?Math.min(120000,ceiling):null;
    Object.assign(rows.at(-1),plan,{eligible:!plan.blocked,energy,fee,reduction});
   }
  } else if (id==='metering') {
   const rent=2*v.rent;
   baselineCost=r=>r.m<9?0:r.sales*8/p.nodes-rent+
    (v.volume+v.other-8*p.perNode*engine.hours*r.occupancy)*power/p.perNode;
   add('Fixed rent',0,Infinity);
   const fixed={plan:'Fixed',amount:v.rent,expected:v.rent};
   Object.assign(rows[0],{gross:rent,billing:0,leak:0,bills:[fixed,fixed]});
   for (const plan of meterPlans(v,discount)) {
    add(plan.name,plan.setup,plan.start,()=>plan.gross-plan.billing-rent);
    Object.assign(rows.at(-1),plan);
   }
  } else if (id==='portal') {
   const {options,slope,feeWeight,chance,baseline}=portalPlans(v,n,discount);
   baselineCost=r=>-baseline(r.m);
   for (const option of options) {
    add(option.name,option.setup,option.first,r=>r.m<19?option.before:option.after);
    Object.assign(rows.at(-1),option);
   }
   const best=Math.max(...rows.slice(0,3).map(r=>r.npv));
   const rival=rows.slice(0,3).filter(r=>best-r.npv<1e-6).map(r=>r.name).join(' / ');
   const gap=best-rows[3].npv;
   const target=Math.max(0,Math.ceil(v.scenario*100+gap*10000/slope-1e-8));
   const equalGap=gap+(v.scenario-v.renewal)*slope/100;
   const fee=Math.max(0,Math.ceil(equalGap*100/feeWeight-1e-8))/100;
   for (const r of rows) r.portal={rival,chance,target:target>10000?null:target/100,fee};
  } else if (id==='recognition') {
   const result=recognitionCase(v,discount);
   const active=r=>r.m>=6 && r.m<=17;
   baselineCost=r=>active(r)?-result.ordinary*v.net:0;
   for (const [name,served,spend] of [['Ordinary sales',result.ordinary,0],
     ['Visibility',result.visibility,v.setup],['Eligibility',result.eligibility,v.setup]]) {
    add(name,spend,6,r=>active(r)?(served-result.ordinary)*v.net:0);
    Object.assign(rows.at(-1),{served,recognition:result});
   }
  } else if (id==='buyer') {
   const result=buyerCase(v,discount);
   const active=m=>m>=6 && m<=17;
   // Common ticket contribution adds to wholesale. Only the difference
   // in expected served deals belongs in the self-service increment.
   baselineCost=r=>active(r.m)?-result.ticket*v.net:0;
   add('Ticket',0,Infinity);
   add('Self-service',v.setup,6,r=>active(r.m)?(result.self-result.ticket)*v.net-v.monthly:0);
   rows[0].served=result.ticket;
   rows[1].served=result.self;
   for (const row of rows) row.buyer=result;
  } else if (id==='cpu') {
   add('GPU only',0,Infinity);
   for (const hosts of [0,2,4,8]) {
    const hours=engine.hours;
    const local=Math.min(n,hosts*64*v.duty/100)*hours;
    const energy=(0.2*hosts*hours+0.6*local/64)*p.pue*p.energy;
    const costs=450+(hosts?400+200*hosts:0)+energy+(n*hours-local)*v.partner;
    add(hosts?hosts+' hosts':'Partner only',6000+18000*hosts,3,()=>n*hours*v.price-costs);
    rows.at(-1).overflow=n*hours-local;
   }
  } else if (id==='spares') {
   const plans=sparePlans(n,v);
   const reserve=r=>r.sales/p.nodes-power*r.occupancy*engine.hours;
   baselineCost=()=>plans[0].monthly;
   for (const plan of plans) {
    add(plan.name,0,3,r=>plans[0].monthly-plan.monthly-plan.local*reserve(r));
    Object.assign(rows.at(-1),plan,{payback:null});
   }
   const weights=discount.slice(2);
   const pv=weights.reduce((sum,d,i)=>sum+d*reserve(base.rows[i+2]),0);
   const equivalent=pv/weights.reduce((a,b)=>a+b,0);
   for (const i of [1,2]) {
    const prev=rows[i-1],next=rows[i];
    const avoided=prev.calls-next.calls;
    next.breakEven=prev.eligible && next.eligible && avoided>0
     ? (equivalent+next.credits-prev.credits)/avoided : null;
    next.reservePV=i*pv;
   }
  } else if (id==='recovery') {
   const pair=incidentPair(n,v.pattern);
   const incidents=m=>pair[(m-3)%2];
   const credit=(count,hours)=>Math.min(v.uncapped?Infinity:v.cap,count*hours*v.rate);
   // Keep idle electricity and all installed capital in the common fleet.
   baselineCost=r=>r.sales/p.nodes-power*r.occupancy*engine.hours+credit(incidents(r.m),4);
   function recovery(name,setup,first,monthly,hours) {
    let hoursSaved=0,creditsSaved=0;
    add(name,setup,first,r=>{
     const count=incidents(r.m);
     const savings=credit(count,4)-credit(count,hours);
     hoursSaved+=count*(4-hours);
     creditsSaved+=savings;
     return savings-monthly;
    });
    Object.assign(rows.at(-1),{hoursSaved,creditsSaved});
   }
   recovery('Manual',0,Infinity,0,4);
   recovery('Integrate',v.integration,6,v.integrateOps,v.integrateHours);
   recovery('Build',v.build,10,v.buildOps,v.buildHours);
  } else if (id==='orchestration') {
   const covered=(v.fleet?p.nodes:n)*p.perNode;
   const license=Math.max(v.minimum,covered*v.rate);
   function managed(name,setup,first,cost) {
    const margin=n*v.fee-cost;
    add(name,setup,first,()=>margin);
    const weight=discount.slice(first-1).reduce((sum,d)=>sum+d,0);
    const floor=n ? (cost+setup*discount[decision-1]/weight)/n : null;
    Object.assign(rows.at(-1),{margin,floor});
   }
   add('Defer',0,Infinity);
   managed('Integrate',v.integration,v.integrateMonth,v.integrateOps+license);
   Object.assign(rows.at(-1),{covered,license});
   managed('Build',v.build,v.buildMonth,v.buildOps);
  } else {
   const cost=r=>7000+power*(1-p.fill/100)*engine.hours+r.sales/p.nodes;
   const revenue=n*(2000*v.input+500*v.output)/1e6;
   add('Wholesale',0,Infinity);
   add('Fixed hosting',40000,6,r=>v.fixed-cost(r));
   add('Metered',40000,6,r=>revenue-cost(r));
  }
  const eligible=rows.filter(r=>r.eligible!==false);
  const top=Math.max(...eligible.map(r=>r.npv));
  const leaders=eligible.filter(r=>top-r.npv<1e-6);
  return {rows,leaders,label:leaders.map(r=>r.name).join(' / ') || 'No eligible plan'};
 }
 if (!includeBands || id==='buyer' || id==='recognition' || id==='storage' || id==='metering') return run(values.volume);
 const bands=[];
 const max=study.fields.volume[3];
 function append(start,end) {
  const {label}=run(start);
  if (bands.at(-1)?.label===label) bands.at(-1).end=end;
  else bands.push({start,end,label});
 }
 if (id==='rag') {
  // Between supplier minimums and the allowance every NPV is affine in
  // volume. A leader at both ends must lead throughout that interval.
  const knots=[...new Set([0,1250000,2000000,values.allowance,max])].sort((a,b)=>a-b);
  function split(lo,hi,left,right) {
   if (left===right || lo===hi) return append(lo,hi);
   const mid=Math.floor((lo+hi)/2);
   split(lo,mid,left,run(mid).label);
   split(mid+1,hi,run(mid+1).label,right);
  }
  const curve=knots.map(n=>({n,npvs:run(n).rows.map(r=>r.npv)}));
  for (let i=1;i<knots.length;i++) {
   const lo=knots[i-1]+(i===1?0:1),hi=knots[i];
   split(lo,hi,run(lo).label,run(hi).label);
  }
  return {...run(values.volume),bands,curve};
 } else if (id==='hosting') {
  // With whole-month reservations only the presence of overlap changes capacity.
  append(0,0);
  append(1,max);
 } else if (id==='inference') {
  // Only metering varies with requests. Find the first count where it shares
  // the lead or wins, retaining a one-request tie as its own band.
  const leads=n=>run(n).leaders.some(r=>r.name==='Metered');
  let lo=0,hi=max+1;
  while (lo<hi) {
   const mid=Math.floor((lo+hi)/2);
   if (leads(mid)) hi=mid;
   else lo=mid+1;
  }
  if (lo>0) append(0,lo-1);
  if (lo<=max) append(lo,lo);
  if (lo<max) append(lo+1,max);
 } else {
  for (let n=0;n<=max;n++) append(n,n);
 }
 return {...run(values.volume),bands};
}

// Advance the schema if a study's option order or cash-flow rules change.
function strategyLibrary(storage,engine,book,engineId,id) {
 const create=typeof module==='undefined'?scenarioBook:require('./scenarios').scenarioBook;
 const plans=strategyComparison(engine,book,id,strategyDefaults(id),false).rows;
 const fields=Object.keys(serviceStudies[id].fields);
 return create(storage,`strategy-v1-${id}-${book.version}-${engineId}`,values=>{
  if (!values || Array.isArray(values) || Object.keys(values).length!==fields.length+2 ||
      !fields.every(k=>Object.hasOwn(values,k)) || !Number.isInteger(values.plan) || !plans[values.plan] ||
      values.planName!==plans[values.plan].name)
   throw Error('Invalid saved option or assumptions.');
  validateStrategyInputs(id,values);
 },[...fields,'plan','planName']);
}

function strategySnapshot(engine,book,id,values) {
 const {rows,label}=strategyComparison(engine,book,id,values,false);
 return {values,leader:label,baseline:rows[0],option:rows[values.plan]};
}

if (typeof module!=='undefined') module.exports={schedulingPortfolio,strategyDefaults,strategyComparison,strategyLibrary,strategySnapshot};

function identityTimeline(v,rows) {
 const end=Math.max(14,...rows.slice(1).map(r=>r.first));
 return `<section class="card identity-chart"><h2>Who can meet the proof deadline?</h2>
  <p class="sub">The vertical line marks the end of month ${v.cutoff}. Each organization needs one node. Basic awards take priority.</p>
  ${rows.slice(1).map(r=>`<div class="identity-path">
   <strong>${r.name} · M${r.first}</strong>
   <div class="identity-track" aria-hidden="true"><span class="${r.eligible?'ready':'late'}" style="width:${100*r.first/end}%"></span><i style="left:${100*v.cutoff/end}%"></i></div>
   <span>${r.eligible?`${r.basic} basic + ${r.delegated} delegated`:'Missed cutoff · 0 served'}</span>
  </div>`).join('')}
  <p class="sub">Up to ${v.capacity} nodes available. Only the suite, combined and internal paths offer delegated controls. A missed deadline still incurs the costs of a funded platform.</p>
  <div class="strategy-bands">${[8,10,14].map(m=>`<button type="button" class="alt" data-cutoff="${m}" aria-pressed="${m===v.cutoff}">Proof by month ${m}</button>`).join('')}</div>
 </section>`;
}

function tuningTimeline(v,r,wholesale) {
 const time=m=>Math.floor(m/60)+':'+String(m%60).padStart(2,'0');
 const width=m=>100*m/v.window;
 const full=r.f*v.fullMinutes;
 const spare=v.window-r.elapsed;
 const missing=v.minutes-spare;
 const tracks=Array.from({length:4},(_,pair)=>{
  const count=pair<r.pairs?Math.max(0,Math.ceil((r.a-pair)/r.pairs)):0;
  return `<div class="tuning-lane"><span>GPU ${pair*2+1}–${pair*2+2}</span><div>
   ${full?`<i class="tuning-full" style="width:${width(full)}%" title="Full fine-tune · 0:00–${time(full)}"></i>`:''}
   ${Array.from({length:count},(_,wave)=>{
    const start=full+wave*v.minutes;
    return `<i class="tuning-adapter" style="width:${width(v.minutes)}%" title="LoRA · ${time(start)}–${time(start+v.minutes)}"></i>`;
   }).join('')}
  </div></div>`;
 }).join('');
 return `<h2>One booking window · ${r.name}</h2>
  ${wholesale?'<p class="sub">Wholesale selected. This schedule shows the highest NPV managed alternative.</p>':''}
  <div class="tuning-key"><span>Full fine-tune</span><span>LoRA adapter</span><span>Unused</span></div>
  <div aria-hidden="true">${tracks}
   <div class="hosting-scale"><span>0:00</span><span>${time(Math.floor(v.window/2))}</span><span>${time(v.window)}</span></div>
  </div>
  <p role="status"><strong>${r.a} of ${v.volume} LoRA · ${r.f} of ${v.full} full</strong> per window.
   Finish at ${time(r.elapsed)} with ${fmt(spare)} minutes left.
   ${r.a<v.volume && missing>0 && r.a%r.pairs===0?`The next LoRA batch needs ${fmt(missing)} more minutes.`:''}</p>
  <p class="sub">30 windows leave ${fmt(730-v.window/2,1)} hours for maintenance this month.
   ${v.window>1440?'Later starts require customer agreement. Keeping the same daily arrivals can create a queue.':v.window===1440?'Each window starts 24 hours after the last.':'Each window starts as the previous one ends.'}</p>
  <div class="strategy-bands">${['360 min · 24 h','361 min · 24 h','361 min · 24 h 2 min'].map((label,i)=>
   `<button type="button" class="alt" data-timing="${i}">${label}</button>`).join('')}</div>
  <small>Try a LoRA duration and booking length. Other inputs stay unchanged.</small>`;
}

function retrievalChart(curve,rows,v,label) {
 if (!v.qualified) return '<p class="warn">Keep dedicated hosting until the retrieval service meets customer requirements.</p>';
 const colors=['#405069','#265bc1','#08735f','#b34816'];
 const amounts=curve.flatMap(point=>point.npvs);
 const high=Math.max(...amounts),low=Math.min(...amounts);
 const x=n=>n/curve.at(-1).n*1000;
 const y=value=>10+(high-value)/Math.max(1,high-low)*180;
 return `<p class="sub">Added NPV over hosting alone · 36 months. The dashed line marks zero. The vertical marker follows monthly retrievals.</p>
  <div class="rag-bound">${usd(high)}</div>
  <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
   ${rows.map((r,i)=>`<polyline points="${curve.map(p=>x(p.n)+','+y(p.npvs[i])).join(' ')}"
    fill="none" stroke="${colors[i]}" stroke-width="${i?3:1.5}" stroke-dasharray="${i?'none':'5 4'}" vector-effect="non-scaling-stroke"/>`).join('')}
   <line x1="${x(v.volume)}" x2="${x(v.volume)}" y1="0" y2="200" stroke="#26364c" vector-effect="non-scaling-stroke"/>
   ${rows.map((r,i)=>`<circle cx="${x(v.volume)}" cy="${y(r.npv)}" r="3" stroke="${colors[i]}" stroke-width="5" fill="${colors[i]}" vector-effect="non-scaling-stroke"/>`).join('')}
  </svg>
  <div class="rag-bound">${usd(low)}</div>
  <div class="hosting-scale"><span>0</span><span>3.24M requests</span><span>6.48M</span></div>
  <div class="rag-key">${rows.map((r,i)=>`<span style="--path:${colors[i]}">${r.name} <b>${usd(r.npv)}</b></span>`).join('')}</div>
  <p role="status">Highest NPV at ${fmt(v.volume)} retrievals · <strong>${label}</strong></p>`;
}

function hostingTimeline(v,shared) {
 const start=300-v.volume;
 const lane=(name,offset)=>`<div class="hosting-track">
  <span style="left:${offset/730*100}%">${name} · ${offset}–${offset+300} h</span>
  ${v.volume?`<i aria-hidden="true" style="left:${start/730*100}%;width:${v.volume/730*100}%"></i>`:''}</div>`;
 return `<section class="card hosting-timeline"><h2>Demand over 730 hours</h2>
  <p class="sub">6.48 million requests per month · 2.47 per second on average. The striped interval shows simultaneous demand.</p>
  ${lane('A',0)}${lane('B',start)}
  <div class="hosting-scale"><span>0 h</span><span>365 h</span><span>730 h</span></div>
  <p role="status"><strong>${v.volume} h overlap · peak ${v.volume?6:3} requests/s</strong> ·
   ${shared.blocked?shared.blocked+' · shared offers excluded':shared.nodes===1?'One node can serve both customers':'Reserve two nodes for the full month'}</p>
  <div class="strategy-bands">${[0,1,300].map((h,i)=>`<button class="alt" type="button" data-volume="${h}">${['Separate windows','Overlap by 1 hour','Full overlap'][i]}</button>`).join('')}</div>
 </section>`;
}

function storageChart(rows) {
 const max=Math.max(...rows.map(r=>r.stalled));
 const parts=[['stage','Input reads'],['blockedWrite','Checkpoint writes'],['restore','Restores']];
 return `<section class="card storage-chart"><h2>Monthly wait across 32 GPUs</h2>
  <p class="sub">All GPUs pause together. Each bar shows elapsed hours on the same scale. Overlapping writes reduce the wait while the same bytes still move.</p>
  ${rows.map(r=>`<div class="storage-path">
   <strong>${r.name} · ${fmt(r.stalled,2)} h</strong>
   <div class="storage-bar" aria-hidden="true">${parts.map(([key])=>`<i style="width:${r[key]/max*100}%"></i>`).join('')}</div>
   <div class="storage-key">${parts.map(([key,label])=>`<span>${label} ${fmt(r[key],2)} h</span>`).join('')}</div>
   ${r===rows[0]?'':`<b>${fmt(Math.abs(r.gained),2)} ${r.gained<0?'fewer':'extra'} productive GPU-hours vs direct</b>`}
  </div>`).join('')}</section>`;
}

function reservationTimeline(rows,v,index,lanesOnly=false) {
 const {width,windows}=rows[1];
 const time=m=>Math.floor(m/60)+'h '+(m%60)+'m';
 const lane=(r,label)=>{
  const jobs=Math.max(0,Math.min(r.perWindow,r.jobs-index*r.perWindow));
  const batches=Math.ceil(jobs/(32*r.slots));
  const work=batches*r.duration;
  const restore=jobs?v.restore:0;
  const free=width-work-restore;
  const pct=m=>100*m/width+'%';
  const status=r.blocked || (!r.perWindow?'No batch fits':!jobs?'Queue empty':
   fmt(jobs)+' jobs · '+batches+' × '+time(r.duration)+' · '+time(free)+' spare');
  return `<div class="window-lane">
   <div class="line"><strong>${label}</strong><span>${status}</span></div>
   <div class="window-track" aria-hidden="true">
    ${Array.from({length:batches},(_,i)=>`<span style="width:${pct(r.duration)}">${r.duration/width>=0.16?Math.min(32*r.slots,jobs-i*32*r.slots):''}</span>`).join('')}
    <i style="width:${pct(free)}"></i><b style="width:${pct(restore)}"></b>
   </div></div>`;
 };
 const lanes=lane(rows[1],'Whole GPU')+lane(rows[2],'Fractional · license or build');
 if (lanesOnly) return lanes;
 return `<section class="card window-chart">
  <div class="line"><h2>Reservation timeline</h2>
   <label>Inspect window <select id="windowIndex">${Array.from({length:windows},(_,i)=>
    `<option value="${i}" ${i===index?'selected':''}>${i+1} of ${windows}</option>`).join('')}</select></label></div>
  <div class="window-key"><span>Job batches</span><span>Idle</span><span>Return · ${v.restore} min when used</span></div>
  <div class="window-lanes" aria-live="polite">${lanes}</div>
  <div class="line"><small>Window opens</small><small>Customer resumes at +${time(width)}</small></div>
  <p class="sub">Each row uses the same 32 GPUs in a separate scenario. Numbers inside batches count jobs. ${!v.permission?'No capacity can be reused without permission.':
   'Work must finish before the return interval. Check the slowest supported job and recovery time.'}</p>
 </section>`;
}

function rentLimit(r) {
 return r.reduction==null?'—':usd(r.reduction);
}

function scheduleFee(r) {
 return r.fee===null?'—':usd(r.fee,2);
}

function portalTarget({target}) {
 return target===null?'Unreachable':fmt(target,2)+'%';
}

function proofTargets({shortlist,accept,bids}) {
 const percent=x=>x===null?'Unreachable':fmt(x/100,2)+'%';
 return [percent(shortlist),percent(accept),bids??'None within 100'];
}

function buyerThreshold({threshold}) {
 return threshold===null?'Unreachable':threshold===0?'No increase needed':'+'+fmt(threshold,2)+' percentage points';
}

function buyerResearch() {
 return `<section class="card"><div class="label">Research note · Reviewed December 26, 2026</div>
  <h2>What would make a buyer switch?</h2>
  <p>A portal lets an engineer initiate a change. An API can let a deployment pipeline do it. A ticket can give someone the reassurance of human review. Check whether each route offers clear status, rollback and escalation. If an API is mandatory for procurement, evaluate that segment separately.</p>
  <p><a href="https://dora.dev/capabilities/platform-engineering/">DORA’s platform engineering guidance</a> links clear feedback about task outcomes to better developer experience in its <a href="https://dora.dev/survey/">2025 survey</a>. Google Cloud runs DORA. This association concerns internal platforms and does not estimate GPU cloud purchases or a price premium.</p>
  <p><strong>Test locally.</strong> Define qualified opportunities before showing the offer. Compare like buyers in the same period, ideally assigning equally deliverable offers at random. Track accepted offers, capacity refusals and signed contracts separately. Record bundled changes, timing and sample uncertainty before attributing any difference to the interface.</p></section>`;
}

function showStrategy() {
 const studies=Object.entries(serviceStudies);
 const selections={};
 const scenarios=Object.fromEntries(studies.map(([id])=>[id,strategyDefaults(id)]));
 root.innerHTML=`<section id="strategy">
  <div class="head"><div class="line"><span class="label">Service economics · 36 months · USD</span>
  <a href="services.html">Fleet-wide comparison →</a></div>
  <h1>Service Strategy Explorer</h1>
  <p>Choose a service and change the assumptions to see when it pays. Each study has its own baseline. Keep the results separate to avoid counting the same revenue twice.</p></div>
  <div class="strategy-choices" role="group" aria-label="Service decision">${studies.map(([id,s],i)=>
   `<button type="button" data-study="${id}"><span>${String(i+1).padStart(2,'0')}</span>${s.title}</button>`).join('')}</div>
  <div id="strategyBody"></div></section>`;
 const choices=root.querySelectorAll('[data-study]');
 const body=root.querySelector('#strategyBody');
 function open(id) {
  const study=serviceStudies[id];
  choices.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.study===id)));
  body.innerHTML=`<section class="card">
   <div class="line"><h2>${study.question}</h2><button class="link" id="strategyReset">Reset this study</button></div>
   <p class="sub">${study.note}</p>
   ${id==='network'?'<button type="button" class="link" id="buyerLink">Explore buyer response to self-service →</button>':''}
   ${id==='buyer'?'<p class="sub">Model one group of prospects and twelve months of service. Each deal uses one node. Enter net contribution after delivery costs and displaced wholesale margin. Only your inputs change the result when switching between portal and API.</p>':''}
   ${id==='metering'?'<button type="button" class="link" id="splitHours">Split total hours evenly between tenants</button>':''}
   <form id="strategyInputs" data-service="${id}">${Object.entries(study.fields).map(([key,[label,,min,max,step,options]])=>{
    const value=scenarios[id][key];
    const control=options
     ? `<select name="${key}">${options.map((s,i)=>`<option value="${i}" ${i===value?'selected':''}>${s}</option>`).join('')}</select>`
     : `<input name="${key}" type="number" required min="${min}" max="${max}" step="${step}" value="${value}">`;
    const threshold=id==='buyer' && key==='response'?'<div id="buyerThreshold" role="status"></div>':'';
    const guide=id==='recognition' && key==='response'
     ? '<div id="proofTargets" role="status"></div>':'';
    const group=id==='portal'?({
     basic:'One-time engineering budgets · choose one path',
     minimum:'License terms · basic and self-service only',
     renewal:'Renewal in month 19 · buyer response is unknown'
    })[key]:id==='metering'?({
     rent:'Monthly offers · minimum applies to each tenant',
     manual:'Meter costs and share of allocated hours missed',
     minimum:'License fee · greater of minimum or percentage · build timing'
    })[key]:id==='identity'?({
     fee:'18-month contracts · months 15–32',
     cutoff:'Procurement deadline and delivery dates · month of the project'
    })[key]:id==='tuning'?({
     minutes:'Timing · include staging, evaluation and delivery',
     adapterFee:'Customer prices and operating costs',
     license:'Implementation costs · month 3'
    })[key]:id==='rag'?({
     fee:'Subscription and overage · two customers share the allowance',
     support:'Operating assumptions · both customers'
    })[key]:id==='hosting'?({
     dedicatedFee:'Monthly fee per customer · two customers',
     dedicated:'One-time implementation costs · month 3',
     dedicatedOps:'Monthly costs for both customers · include license fees'
    })[key]:id==='storage'?({
     objectRate:'Sustained throughput across all 32 GPUs',
     readPrice:'Object transfer charges',
     cache:'Setup and fixed costs before transfers · direct costs $740 monthly',
     response:'Optional payment above fixed rent'
    })[key]:id==='scheduling'?({
     wholeTime:'Runtime and capacity · include staging and delivery',
     volume:'Batch demand and cost of release rights',
     whole:'Setup in month 3 · recurring costs from month 9'
    })[key]:null;
    return (group?`<div class="label">${group}</div>`:'')+threshold+guide+`<label>${label}${control}</label>`;
   }).join('')}</form>
   <small>Illustrative inputs · Edits leave your simulator and saved copies unchanged.</small>
   <div role="alert" class="down" id="strategyError"></div>
  </section>
  <details class="panel" id="strategySaves">
   <summary>Save and compare scenarios <span id="caseCount"></span></summary>
   <div id="caseTools"></div><p role="status" id="caseStatus"></p>
  </details>
  ${id==='rag'?`<section class="card" id="ragChart">
   <h2>How traffic changes the return</h2>
   <div id="ragPlot"></div>
   <label for="ragVolume">Monthly retrievals across both customers</label>
   <input type="range" id="ragVolume" min="0" max="6480000" step="1">

  </section>`:''}
  <div id="strategyResults"></div>
  ${id==='buyer'?buyerResearch():''}
  ${id==='recognition'?`<section class="card"><div class="label">Research note · Reviewed December 26, 2026</div>
   <h2>What would count as evidence?</h2>
   <p><strong>Eligibility.</strong> Check the buyer’s written rule, accepted substitutes and exceptions. Only count bids that would otherwise be excluded. <a href="https://www.vcluster.com/blog/clustermax-named-vcluster-security-requirement">vCluster describes shortlist use</a> while promoting its software. The claim alone cannot establish a buyer requirement.</p>
   <p><strong>Visibility.</strong> Among eligible buyers, randomly vary how prominently you present optional proof. Keep mandatory disclosures, price and delivery identical. Track acceptance and fulfilled contracts per assigned account over the same period. Different shortlist mixes can change conditional acceptance. Measure confidence separately to avoid counting the same sale twice.</p>
   <p><a href="https://clustermax.semianalysis.com/overview">SemiAnalysis runs ClusterMAX</a> and sets terms for reuse. No rating data or estimated premium enters this study.</p></section>`:''}
  ${fold('Assumptions and calculation',`<p>${study.terms}</p><div id="strategyMethod">
   <p>Spectrum-X · 32 servers · 256 GPUs · 730 hours/month · $25M equity · no debt or resale. Wholesale starts in month 3 at $6.30 net per billed GPU-hour and falls 10% every 12 operating months. ${id==='inference'?'Use your selected wholesale occupancy.':'Wholesale occupancy is 85%.'}</p>
   <p>Net present value (NPV) discounts month-end cash flows at 12% effective annual. Added NPV and cash are relative to the first option. Payback is the first calendar month after spending when cumulative undiscounted added cash reaches zero or above${id==='identity'?' and stays there through month 36':''}. Rankings compare NPV before funding checks. Minimum cash includes the order and month-ends. Values are rounded for display.</p></div>
   ${id==='buyer'?'<p>For each offer, take the binomial distribution of acceptances and cap each possible outcome at available nodes before averaging. Multiply the difference in expected deals by net monthly contribution and discount months 6–17. Break-even is the smallest win-rate increase in steps of 0.01 percentage points that covers discounted costs. Cash, funding and payback reflect an expected path. Individual outcomes can differ.</p>':
   `<a href="https://github.com/afewell-hh/neocloud-economics/blob/${id==='identity'?'8ae2e4cee2912bb68b9926e8f819a27331d09cc7':id==='tuning'?'7078da3de6b386e1d05c5cdd2e195d64f1f89580':id==='rag'?'2741c992e8bf79ab0f1b6a1b9903459ec0a0975c':id==='hosting'?'b74a355738ac04c892c271df9320f9fcc9cbab1d':id==='storage'?'f6e1ca323c5edb5ec66f69d32901d1103ed81e9b':'28db04817209e2d1247dd075842ff5968e2c9033'}/docs/research/${study.paper}.md">Read the original study and its limits ↗</a>`}`)}`;
  if (id==='network') body.querySelector('#buyerLink').onclick=()=>{
   open('buyer');
   body.querySelector('[name=volume]').focus();
  };
  const form=body.querySelector('form'),results=body.querySelector('#strategyResults');
  const fleetEdits={};
  let selected=selections[id],windowIndex=0;
  const refresh=setupStrategyLibrary(body,id,values=>{
   const {plan,planName,...inputs}=values;
   selected=plan;
   for (const field of form.elements) field.value=inputs[field.name];
   update();
  });
  function update() {
   if (id==='storage') {
    const {response,bonus}=form.elements;
    bonus.disabled=response.value==='0';
    if (bonus.disabled) bonus.value=0;
   }
   if (id==='portal') {
    const {response,renewal,scenario}=form.elements;
    scenario.disabled=response.value==='0';
    if (scenario.disabled) scenario.value=renewal.value;
   }
   if (id==='recognition') {
    const {response,visible,conversion,bids,shortlist,accept}=form.elements;
    const off=response.value==='0';
    for (const field of [visible,conversion,bids]) field.disabled=off;
    if (off) {
     visible.value=shortlist.value;
     conversion.value=accept.value;
     bids.value=0;
    }
   }
   if (id==='buyer') {
    const {response,shift,baseRate}=form.elements;
    shift.disabled=response.value==='0';
    if (shift.disabled) shift.value=0;
    const rate=baseRate.validity.valid?baseRate.valueAsNumber:0;
    shift.min=(-rate).toFixed(2);
    shift.max=(100-rate).toFixed(2);
   }
   if (id==='recovery') {
    const cap=form.elements.cap;
    if (!cap.validity.valid && form.elements.uncapped.value==='1') cap.value=scenarios[id].cap;
    cap.disabled=form.elements.uncapped.value==='1';
   }
   const fields=[...form.elements];
   const values=Object.fromEntries(fields.map(el=>[el.name,el.type==='select-one'?Number(el.value):el.valueAsNumber]));
   const error=body.querySelector('#strategyError');
   const invalid=fields.find(el=>!el.validity.valid);
   fields.forEach(el=>el.setAttribute('aria-invalid',String(!el.validity.valid)));
   if (id==='metering') body.querySelector('#splitHours').disabled=Boolean(invalid);
   if (id==='rag') body.querySelector('#ragChart').hidden=Boolean(invalid);
   if (invalid) {
    if (id==='recognition') body.querySelector('#proofTargets').replaceChildren();
    if (id==='buyer') body.querySelector('#buyerThreshold').replaceChildren();
    error.textContent=study.fields[invalid.name][0]+' · '+invalid.validationMessage;
    refresh(null);
    results.replaceChildren();
    return;
   }
   error.textContent='';
   scenarios[id]=values;
   const {rows,leaders,label,bands,curve}=strategyComparison(E,B,id,values);
   if (id==='rag') {
    body.querySelector('#ragVolume').value=values.volume;
    body.querySelector('#ragPlot').innerHTML=retrievalChart(curve,rows,values,label);
   }
   const lead=leaders[0],v=values;
   const span=Math.max(1,...rows.map(r=>Math.abs(r.npv)));
   const nearTie=lead && rows.some(r=>lead.npv-r.npv>1e-6&&lead.npv-r.npv<1);
   const signed=x=>(x>0?'+':'')+usd(x,nearTie||Math.abs(x)<1&&x!==0?2:0);
   const insight={
    identity:()=>{
     const price=x=>x===null?'—':usd(x);
     return `<h3>Price the first delegated contract</h3>
      <p>What monthly price covers adding the node? What price justifies the platform over SSO?</p>
      <table class="identity-prices" aria-label="First delegated contract minimum monthly fees">
       <thead><tr><th>Path</th><th>Add a node</th><th>Invest vs SSO</th></tr></thead>
       <tbody>${rows.slice(2).map(r=>`<tr><td>${r.name}</td><td>${price(r.firstMarginal)}</td><td>${price(r.firstVsSSO)}</td></tr>`).join('')}</tbody>
      </table>
      <p>Keep basic contracts at their entered price. Test one delegated buyer, regardless of the current delegated count. A dash means no spare node or a missed deadline.</p>
      <p>These thresholds measure costs. They do not predict awards or buyer willingness to pay.</p>`;
    },
    tuning:()=>`<h3>Fee to match wholesale NPV</h3>
     <p>LoRA / full fine-tune · per completed job</p>
     ${rows.slice(1).map(r=>row(r.name,[r.adapterFloor,r.fullFloor].map(f=>f===null?'—':usd(f)).join(' / '))).join('')}
     <p>Change one price at a time and reselect orders. Zero means the other jobs can cover the investment. A dash means the job is unavailable or cannot fit. Demand stays fixed.</p>`,
    rag:()=>v.qualified?`<h3>Minimum subscription per customer</h3>
     ${rows.slice(1).map(r=>row(r.name,usd(r.feeFloor))).join('')}
     <p>First whole monthly dollar to match hosting NPV after overages. Both customers pay the same subscription. Buyer acceptance is unknown.</p>
     <p>Beyond two million requests, each extra 1,000 costs $4.505 to license, $1.505 to combine or $0.505 to build. Check that capacity and support costs hold.</p>`:
     'Excluded options retain the original hosting cash flows.',
    hosting:()=>{
     if (rows[2].blocked) return 'Excluded options keep the wholesale cash flows. '+(v.rate<3?'Each customer needs at least 3 requests per second on its own node.':'Physical isolation rules out the shared contracts.');
     return `<h3>Shared fee to match dedicated</h3>
      ${rows.slice(2).map(r=>row(r.name,usd(r.vsDedicated))).join('')}
      <p>Minimum monthly payment per customer to match dedicated NPV, rounded up to whole dollars. Compare with wholesale too. These thresholds do not predict buyer demand.</p>`;
    },
    storage:()=>{
     const [,cache,parallel]=rows;
     const fee=x=>x===null?'Unreachable':usd(x,2);
     return `<h3>Minimum payment per extra GPU-hour</h3>
      ${row('NVMe vs direct',fee(cache.threshold))}
      ${row('Parallel vs direct',fee(parallel.threshold))}
      ${row('Parallel vs NVMe',fee(parallel.vsCache))}
      <p>First whole cent that matches or beats the other option on NPV. A payment of zero means fixed rent already suffices. Unreachable means a higher payment cannot close the gap.</p>
      <p>${v.response?'Testing '+usd(v.bonus,2)+' per extra GPU-hour.':'Fixed rent pays nothing for saved time.'} These thresholds do not estimate buyer demand.</p>`;
    },
    scheduling:()=>{
     const [,whole,license]=rows;
     return `<h3>Completed jobs per month</h3>
      ${row('Whole GPU',whole.blocked||fmt(whole.jobs))}
      ${row('Fractional',license.blocked||fmt(license.jobs))}
      <p>${!v.permission?'The customer retains exclusive use. Blocked options show the cost of investing anyway.':
       !v.qualified?'Fractional options require a qualified workload. Blocked options earn no revenue.':
       'Only completed jobs earn revenue. The same jobs and runtimes apply to both fractional paths.'}</p>`;
    },
    metering:()=>{
     const bills=rows[1].bills;
     const free=v.offer===2;
     return `<h3>Before missed hours</h3>
      ${bills.map((b,i)=>row('Tenant '+(i?'B':'A')+' · '+b.plan,usd(b.expected,2))).join('')}
      <p>${free?'Each tenant chooses its cheapest full bill. Actual customer choices are unknown.':
       bills.some(b=>b.expected>v.rent)?'At least one tenant would pay more than fixed rent. Try “Each picks cheapest” to test whether this gain survives.':'Both tenants must accept this offer. Test their other options with “Each picks cheapest”.'}</p>
      <p>Fixed rent totals ${usd(2*v.rent)} per month. Power follows ${fmt(v.volume+v.other)} allocated GPU-hours across all paths.</p>`;
    },
    portal:()=>{
     const portal=rows[3].portal;
     return `<h3>How much do renewals matter?</h3>
      <p>At ${fmt(v.renewal,2)}% renewal per team, self-service has a <strong>${fmt(portal.chance*100,2)}% chance</strong> of beating assisted delivery on NPV across the possible numbers of returning teams.</p>
      <h3>What would justify the developer portal?</h3>
      <p>Match the best alternative · <strong>${portal.rival}</strong></p>
      ${row('Minimum developer renewal',portalTarget(portal))}
      ${row('Or net fee / active team / month',usd(portal.fee,2))}
      <p>Test renewal alone at unchanged prices, or charge the fee from launch with all paths at ${fmt(v.renewal,2)}% renewal. The ranking includes no fee.</p>
      <p>${v.committed?'Fixed payroll keeps support spending unchanged across paths. Time saved frees staff for other work.':'Count only hours that reduce a bill or avoid a hire.'} ${v.response?'Developer renewal is your assumption.':'All paths use the same renewal rate.'}</p>`;
    },
    recognition:()=>{
     const b=rows[0].recognition;
     const [shortlist,accept,bids]=proofTargets(b);
     body.querySelector('#proofTargets').innerHTML=`
      <div class="label">Break-even targets · change one input at a time</div>
      <div><span>Shortlisted<strong>${shortlist}</strong></span>
       <span>Accepted if shortlisted<strong>${accept}</strong></span>
       <span>New bids at ${fmt(v.rate,2)}%<strong>${bids}</strong></span></div>
      Starting from ordinary sales, cover ${usd(b.cost,2)} in present costs. Rates move in 0.01 percentage point steps. Each target stands alone.`;
     return `<h3>Expected deals served</h3>
      ${rows.map(r=>row(r.name,fmt(r.served,4))).join('')}
      <p>${v.response?'Your assumptions are active.':'Response is off. Both alternatives incur only the proof budget.'} Each deal requires one of ${v.slots} available nodes. Compare the alternatives separately.</p>`;
    },
    spares:()=>{
     const fee=r=>r.breakEven===null?'—':usd(r.breakEven,2);
     return `<h3>Break-even dispatch fee</h3>
      ${row('On demand → shared',fee(rows[1]))}
      ${row('Shared → dedicated',fee(rows[2]))}
      <p>Above each fee, the extra spare pays for itself against the preceding plan. A dash means a plan is ineligible or no dispatch is avoided.</p>`;
    },
    buyer:()=>{
     const b=rows[1].buyer;
     const channel=study.fields.channel[5][v.channel];
     const rate=v.baseRate+v.shift;
     return `<p>${channel} win rate · ${fmt(rate,2)}% ${v.response?'(your assumption)':'(response off)'}</p>
      ${row('Expected deals · ticket',fmt(b.ticket,3))}
      ${row('Expected deals · '+channel,fmt(b.self,3))}
      ${row('Self-service costs only · NPV',usd(-b.cost,2))}
      ${row('Buyer response alone · NPV',usd(b.benefit,2))}
      ${row('Combined change · NPV',usd(rows[1].npv,2))}`;
    },
    recovery:()=>{
     const pair=incidentPair(v.volume,v.pattern);
     const timing=v.pattern?'Alternate '+pair.join(' and ')+' starting in month 3.':v.volume+' each month.';
     const terms=v.uncapped?'Credits have no cap.':'The credit cap resets every month.';
     return `${fmt(34*v.volume)} incidents in 34 rental months. ${timing} ${terms} All options reserve one spare.`;
    },
    orchestration:()=>`${usd(v.volume*v.fee,2)} in monthly fees. Integration covers ${rows[1].covered} GPUs and costs ${usd(rows[1].license,2)} per month in licenses${rows[1].covered*v.rate<v.minimum?' at the contract minimum':''}.`,
    setup:()=>`${fmt(v.volume)} jobs × ${usd(v.fee,2)} = ${usd(v.volume*v.fee,2)} gross sales per live month.`,
    network:()=>`${fmt(96*v.volume*v.share/100,2)} additional billed GPU-hours per month after automation launches.`,
    cpu:()=>`${fmt(v.volume*E.hours)} core-hours per month · ${fmt(v.volume*100/v.duty)} cores at peak.`,
    inference:()=>`${usd(v.volume*2000*v.input/1e6,2)} input + ${usd(v.volume*500*v.output/1e6,2)} output per month. Requires ${fmt(Math.ceil(v.volume/(E.hours*3600*v.busy/100)*1000)/1000,3)} successful requests per busy second across the node.`
   };
   if (id==='buyer') {
    const b=rows[1].buyer;
    body.querySelector('#buyerThreshold').innerHTML=`<div class="label">Break-even change in win rate</div>
     <strong>${buyerThreshold(b)}</strong>
     <div>${b.threshold===null?'Even 100% acceptance cannot cover the extra cost at this capacity and contribution.':
      `From ${fmt(v.baseRate,2)}% to ${fmt(v.baseRate+b.threshold,2)}% to cover ${usd(b.cost,2)} in present costs.`} Actual buyer response is unknown.</div>`;
   }
   const ranking=(id==='spares'||id==='hosting'||id==='rag'||id==='identity')?'Highest eligible NPV':'Highest NPV';
   const rankLabel=leaders.length>1?'Tied for '+ranking.replace('Highest','highest'):ranking;
   if (id==='scheduling') windowIndex=Math.min(windowIndex,rows[1].windows-1);
   results.innerHTML=`${id==='identity'?identityTimeline(v,rows):''}${id==='tuning'?'<section class="card" id="tuningTimeline"></section>':''}${id==='scheduling'?reservationTimeline(rows,v,windowIndex)+schedulingPanel():id==='storage'?storageChart(rows):id==='hosting'?hostingTimeline(v,rows[2]):''}<div class="strategy-layout"><section class="card">
    <h2>Added NPV</h2><p class="sub">Baseline · ${rows[0].name} · Select an option for its cash flows.</p>
    ${id==='spares' && !rows[0].eligible?`<p class="warn">On demand is ineligible. Its cash flows include repair for uncovered failures and serve only as a reference.</p>`:''}
    <div class="strategy-lines">${rows.map((r,i)=>`<button type="button" data-plan="${i}"${r.eligible===false?' class="ineligible"':''}>
      <span>${r.name}${r.blocked?`<small class="down">${r.blocked}</small>`:''}${id==='spares'?`<small class="${r.eligible?'up':'down'}">${spareStatus(r)}</small>`:''}</span><span class="strategy-axis" aria-hidden="true"><i class="${tone(r.npv)}" style="width:${Math.abs(r.npv)/span*50}%"></i></span>
      <b class="${tone(r.npv)}">${signed(r.npv)}</b></button>`).join('')}</div>
    <p role="status" class="strategy-lead">${rankLabel} · <strong>${label}</strong></p>
    ${leaders.some(r=>r.low<0)?'<p class="warn">A leading option needs additional funding. Check minimum cash before committing.</p>':''}
    <div class="sub">${insight[id]()}</div>
   </section><section class="card" id="strategyDetail" aria-live="polite"></section></div>
   ${id==='metering'?`<section class="card"><h2>Can usage billing match fixed rent?</h2>
    <p class="sub">Assume both tenants pay per GPU-hour without a minimum. Each threshold includes setup and ongoing costs. Change one assumption at a time.</p>
    <div class="meter-limits">${rows.slice(1).map(r=>`<div><h3>${r.name}</h3>
     ${row('Lowest $ / GPU-hour',r.price===null?'None up to $100':usd(r.price,2))}
     ${row('Max missed at '+usd(v.usage,2),r.limit===null?'Even 0% loses':fmt(r.limit,2)+'%')}</div>`).join('')}</div></section>`:''}
   ${bands?`<section class="card"><h2>Where the choice changes</h2>
   <p class="sub">${study.fields.volume[0]} · ${ranking} at each whole value. Choose a range to test its first value.</p>
   <div class="strategy-bands">${bands.map(b=>`<button type="button" class="alt" data-volume="${b.start}">
    <b>${fmt(b.start)}${b.start===b.end?'':' – '+fmt(b.end)}</b>${b.label}</button>`).join('')}</div></section>`:''}`;
   if (id==='scheduling') {
    bindSchedulingPanel(body,v,open,fleetEdits);
    const select=results.querySelector('#windowIndex');
    select.onchange=()=>{
     windowIndex=Number(select.value);
     results.querySelector('.window-lanes').innerHTML=reservationTimeline(rows,v,windowIndex,true);
    };
   }
   results.querySelectorAll('[data-cutoff]').forEach(btn=>btn.onclick=()=>{
    form.elements.cutoff.value=btn.dataset.cutoff;
    update();
    results.querySelector(`[data-cutoff="${btn.dataset.cutoff}"]`).focus();
   });
   const buttons=results.querySelectorAll('[data-plan]');
   function inspect(index) {
    const r=rows[index];
    if (id==='tuning') {
     const chart=results.querySelector('#tuningTimeline');
     const best=rows.slice(1).reduce((a,b)=>a.npv>=b.npv?a:b);
     chart.innerHTML=tuningTimeline(v,index?r:best,index===0);
     chart.querySelectorAll('[data-timing]').forEach(button=>button.onclick=()=>{
      const preset=Number(button.dataset.timing);
      form.elements.minutes.value=preset===0?360:361;
      form.elements.window.value=preset===2?1442:1440;
      update();
      results.querySelector(`[data-timing="${preset}"]`).focus();
     });
    }
    selections[id]=selected;
    refresh({...values,plan:index,planName:r.name});
    buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===index)));
    results.querySelector('#strategyDetail').innerHTML=`
     <div class="label">Selected option</div><h2>${r.name}</h2>
     ${id==='spares'?`
      ${row('Recovery commitment',spareStatus(r),r.eligible?'up':'down')}
      ${row('Local spares',fmt(r.local))}
      ${row('Reserve cost · present value',usd(r.reservePV??0))}
      ${row('Dispatches / month',fmt(r.calls))}
      ${row('Partner cost / month',usd(r.calls*v.fee,2))}
      ${row('Outage hours / month · A / B',r.hours.join(' / '))}
      ${row('Credits / month',usd(r.credits,2))}`:
      r.blocked && id==='rag'?'<p class="warn">Service requirements unmet · keep hosting</p>':
      r.blocked && id==='hosting'?`<p class="warn">${r.blocked} · stay wholesale</p>`:
      row('Initial spend',usd(r.startup))+(index?row(id==='identity'?'Platform ready month':'First service month',r.first):'')}
     ${id==='identity' && index?`<h3>Enterprise contracts</h3>
      ${r.blocked?`<p class="warn">Missed cutoff · costs only</p>`:''}
      ${row('Contracts served',r.served)}
      ${row('Peak extra cash needed',usd(r.peakNeed))}
      ${row('Monthly software when active',usd(r.supplier))}
      ${row('Added margin in month 15',usd(r.launchMargin,2))}
      ${row('Contracts to match wholesale',r.contracts??'Not reached')}
      ${row('Uniform fee vs wholesale',r.feeFloor===null?'—':usd(r.feeFloor))}
      ${row('Last contract on this platform',r.lastMarginal===null?'—':usd(r.lastMarginal))}
      ${r.firstVsWholesale===null?'':row('First delegated fee vs wholesale',usd(r.firstVsWholesale))}
      <p class="sub">Contract count uses available awards in priority order. The uniform fee prices all served nodes equally. The last contract fee covers adding the final node to the same platform.</p>`:''}
     ${id==='tuning' && index?`<h3>Monthly training orders</h3>
      ${row('LoRA deliveries',fmt(r.a*30))}
      ${row('Full deliveries',fmt(r.f*30))}
      ${row('GPU-hours occupied',fmt(r.gpuHours,1))}
      ${row('Job revenue',usd(r.revenue))}
      ${row('Direct expenses',usd(r.direct))}
      ${row('Software fee',usd(r.supplier,2))}
      ${row('Operations',usd(r.revenue-r.direct-r.supplier-r.contribution))}
      ${row('Added launch-month margin',usd(r.launchMargin,2))}`:''}
     ${id==='rag' && r.initial!==undefined?`
      ${row('Initial ingestion · month '+(r.first-1),usd(r.initial,2))}
      <h3>Monthly retrieval service</h3>
      ${row('Subscriptions',usd(2*v.fee))}
      ${row('Overage revenue',usd(r.overage,2))}
      ${row('Supplier charge',usd(r.supplier,2))}
      ${row('Document updates',usd(r.refreshCost,2))}
      ${row('Query embeddings and API',usd(r.queries,2))}
      ${row('Other operations and data',usd(r.cost-r.supplier-r.refreshCost-r.queries,2))}
      ${row('Total monthly cost',usd(r.cost,2))}
      ${row('Added monthly margin',usd(r.monthly,2))}`:''}
     ${id==='hosting' && r.nodes?`<h3>Endpoint contract</h3>
      ${row('Reserved nodes',r.nodes)}
      ${row('Serving capacity used',fmt(r.capacity*100,1)+'%')}
      ${row('Monthly fees collected',usd(2*r.fee))}
      ${row('Monthly service costs',usd(r.cost))}
      ${row('Added launch-month margin',usd(r.firstMargin,2))}
      ${row('Fee vs wholesale / customer',usd(r.vsWholesale))}`:''}
     ${id==='storage'?`<h3>Monthly storage</h3>
      ${row('Write time hidden (h)',fmt(r.writeTime-r.blockedWrite,2))}
      ${row('Productive GPU-hours',fmt((E.hours-r.stalled)*32,2))}
      ${row('Object transfers',usd(r.transfer,2))}
      ${row('Storage incl. transfers',usd(r.cost,2))}
      ${row('Performance payment',usd(r.payment,2))}
      ${row('Added monthly margin',usd(rows[0].cost-r.cost+r.payment,2))}`:''}
     ${id==='scheduling'?`<h3>Monthly backfill</h3>
      ${r.blocked?`<p class="warn">${r.blocked} · excluded from ranking</p>`:''}
      ${row('Jobs completed',fmt(r.jobs))}
      ${row('Windows used',fmt(r.used))}
      ${row('Active GPU-hours incl. return',fmt(r.active,2))}
      ${row('Incremental energy cost',usd(r.energy,2))}
      ${row('Net fee / job to match idle',scheduleFee(r))}
      ${row('Max monthly rent reduction vs. idle',rentLimit(r))}
      <h3>Investment</h3>`:''}
     ${id==='metering'?`<h3>Monthly billing after launch</h3>
      ${r.bills.map((bill,i)=>row('Tenant '+(i?'B':'A')+' · '+bill.plan,usd(bill.amount,2))).join('')}
      ${row('Receipts',usd(r.gross,2))}
      ${row('Lost to missed hours',usd(r.leak,2))}
      ${row('Billing cost',usd(r.billing,2))}
      ${row('Gain vs fixed rent',usd(r.gross-r.billing-2*v.rent,2))}
      <h3>Investment</h3>`:''}
     ${id==='portal'?row('Staff hours / request',fmt(r.hours,2))+
      row('Expected license / month after renewal',usd(r.invoice,2))+
      row('Added monthly cash · launch to month 18',usd(r.before,2))+
      row('Added monthly cash · months 19–36',usd(r.after,2)):''}
     ${id==='recovery'?row('Customer outage hours avoided',fmt(r.hoursSaved,2))+
      row('Credits saved by month 36',usd(r.creditsSaved,2)):''}
     ${r.margin===undefined?'':row('Monthly contribution',usd(r.margin,2))+
      row('Break-even fee / workspace / mo',r.floor===null?'No subscribers':usd(Math.ceil(r.floor*100-1e-8)/100,2))}
     ${row('Added cash by month 36',signed(r.delta))}
     ${id==='spares'?'':row('Payback',index===0?'Baseline':(id==='hosting'||id==='rag') && r.blocked?'Excluded':r.payback?'Month '+r.payback:'None by month 36')}
     ${r.overflow===undefined?'':row('Partner core-hours / month',fmt(r.overflow))}
     <h3>Whole project</h3>
     ${row('Minimum cash',usd(r.low),tone(r.low))}
     ${row('Ending cash',usd(r.cash))}
     ${row('Pre-tax profit',usd(r.profit),tone(r.profit))}
     ${row('Project NPV',usd(r.projectNPV),tone(r.projectNPV))}
     ${r.low<0?'<strong class="down">Additional funding needed</strong>':''}`;
   }
   buttons.forEach((btn,i)=>btn.onclick=()=>{selected=i;inspect(i);});
   inspect(selected??(lead?rows.indexOf(lead):0));
   results.querySelectorAll('[data-volume]').forEach(btn=>btn.onclick=()=>{
    form.elements.volume.value=btn.dataset.volume;
    update();
    if (id==='rag') {
     body.querySelector('#ragVolume').focus();
    } else if (id==='hosting') {
     results.querySelector(`.hosting-timeline [data-volume="${btn.dataset.volume}"]`).focus();
    } else form.elements.volume.focus();
   });
  }
  if (id==='metering') body.querySelector('#splitHours').onclick=()=>{
   const {volume,other}=form.elements;
   const total=volume.valueAsNumber+other.valueAsNumber;
   volume.value=Math.floor(total/2);
   other.value=Math.ceil(total/2);
   update();
   volume.focus();
  };
  if (id==='rag') body.querySelector('#ragVolume').oninput=event=>{
   form.elements.volume.value=event.target.value;
   update();
  };
  form.oninput=update;
  form.onsubmit=e=>e.preventDefault();
  body.querySelector('#strategyReset').onclick=()=>{
   delete selections[id];
   scenarios[id]=strategyDefaults(id);
   open(id);
   body.querySelector('#strategyReset').focus();
  };
  update();
 }
 choices.forEach(btn=>btn.onclick=()=>open(btn.dataset.study));
 open('setup');
}

function setupStrategyLibrary(body,id,load) {
 const study=serviceStudies[id];
 const panel=body.querySelector('#strategySaves');
 const tools=panel.querySelector('#caseTools'),status=panel.querySelector('#caseStatus');
 let library,current;
 try {
  library=strategyLibrary(localStorage,E,B,ENGINE,id);
 } catch {
  status.textContent='Browser storage is unavailable or the saved list is unreadable. Existing data is untouched. You can still edit this study.';
  return ()=>{};
 }
 tools.innerHTML=`<p class="sub">Stored only in this browser for ${study.title} · ${esc(B.version)}. Use a non-sensitive name. Save edits under a new name to keep both versions.</p>
  <div id="caseOption" class="sub"></div>
  <form id="caseSave" class="case-actions">
   <label>Scenario name<input required maxlength="60" autocomplete="off" placeholder="e.g. September forecast"></label>
   <button>Save scenario</button>
  </form>
  <div class="case-files">
   <div class="actions">
    <button type="button" class="alt" id="caseImport">Import JSON</button>
    <input id="caseFile" type="file" hidden accept=".json,application/json">
    <button type="button" class="alt" id="caseBackup">Export all saves for this study</button>
   </div>
   <small>Files contain names, selected options and inputs. Review them before sharing. Import into the same study, edition and model. Existing saves are kept.</small>
  </div>
  <div id="caseLibrary">
   <div class="case-actions">
    <label>A · Saved scenario<select id="caseA"></select></label>
    <label>B · Compare with<select id="caseB"></select></label>
    <button class="alt" id="caseLoad">Load A</button>
    <button class="alt" id="caseExport">Export A</button>
    <button class="link" id="caseDelete">Delete A</button>
   </div>
   <div class="line">
    <h3>Investment comparison</h3>
    <button id="casePrint">Print or save PDF</button>
   </div>
   <div id="caseResults"></div>
  </div>`;
 const get=selector=>tools.querySelector(selector);
 const a=get('#caseA'),b=get('#caseB'),save=get('#caseSave'),name=save.querySelector('input');
 save.after(status);
 const output=get('#caseResults');
 function compare() {
  get('#casePrint').disabled=true;
  if (!panel.open || !library.items.length) { output.replaceChildren(); return; }
  if (!current && b.value==='live') {
   output.textContent='Fix the current inputs or choose another saved scenario for B.';
   return;
  }
  const left=library.items[Number(a.value)];
  const right=b.value==='live'?{name:'Current inputs',values:current}:library.items[Number(b.value)];
  const [x,y]=[left,right].map(item=>strategySnapshot(E,B,id,item.values));
  const metric=(label,l,r,changed=false)=>`<tr class="${changed?'case-changed':''}"><th scope="row">${esc(label)}</th><td>${esc(l)}</td><td>${esc(r)}</td></tr>`;
  const amount=(label,key)=>metric(label,usd(x.option[key],2),usd(y.option[key],2));
  const difference=key=>{
   const diff=y.option[key]-x.option[key];
   if (Math.abs(diff)<0.005) return '<b>$0.00</b>';
   return `<b class="${tone(diff)}">${diff>0?'+':''}${usd(diff,2)}</b>`;
  };
  const payback=s=>s.values.plan===0?'Baseline':s.option.payback?'Month '+s.option.payback:'None by month 36';
  const baselineDiff=Math.abs(x.baseline.projectNPV-y.baseline.projectNPV)>=0.005;
  const hostingFee=value=>value==null?'—':usd(value);
  output.innerHTML=`<div class="case-delta"><span>B − A · Added NPV ${difference('npv')}</span>
   <span>B − A · Project NPV ${difference('projectNPV')}</span>
   <span>B − A · Ending cash ${difference('cash')}</span></div>
   ${baselineDiff?'<p class="warn">The baselines differ. Added NPV uses each scenario’s own baseline. Project NPV includes the change in that baseline.</p>':''}
   <p class="sub">Figures use the selected options. ${id==='spares'?'Only eligible plans can lead. The on-demand baseline includes repair for uncovered failures even if ineligible.':'The highest NPV row shows which option leads under each set of assumptions.'}</p>
   <table aria-label="Scenario comparison"><thead><tr><th scope="col">Measure</th><th scope="col">A · ${esc(left.name)}</th><th scope="col">B · ${esc(right.name)}</th></tr></thead>
   <tbody>
   ${metric('Selected option',x.option.name,y.option.name,x.values.plan!==y.values.plan)}
   ${metric((id==='spares'||id==='hosting'||id==='rag'||id==='identity')?'Highest eligible NPV':'Highest NPV',x.leader,y.leader)}
   ${metric('Baseline',x.baseline.name,y.baseline.name)}
   ${metric('Baseline NPV',usd(x.baseline.projectNPV,2),usd(y.baseline.projectNPV,2))}
   ${amount('Added NPV','npv')}${amount('Added cash','delta')}
   ${id==='identity'?metric('Proof deadline',x.option.blocked||(x.option.first===Infinity?'—':'Met'),y.option.blocked||(y.option.first===Infinity?'—':'Met'))+
    metric('Contracts served',x.option.served??0,y.option.served??0)+
    metric('Uniform fee vs wholesale',hostingFee(x.option.feeFloor),hostingFee(y.option.feeFloor))+
    metric('First delegated fee on existing platform',hostingFee(x.option.firstMarginal),hostingFee(y.option.firstMarginal))+
    metric('First delegated fee vs SSO',hostingFee(x.option.firstVsSSO),hostingFee(y.option.firstVsSSO)):''}
   ${id==='tuning'?metric('LoRA deliveries / month',30*(x.option.a??0),30*(y.option.a??0))+
    metric('Full deliveries / month',30*(x.option.f??0),30*(y.option.f??0))+
    metric('GPU-hours occupied / month',fmt(x.option.gpuHours??0,1),fmt(y.option.gpuHours??0,1))+
    metric('LoRA fee vs wholesale',hostingFee(x.option.adapterFloor),hostingFee(y.option.adapterFloor))+
    metric('Full fee vs wholesale',hostingFee(x.option.fullFloor),hostingFee(y.option.fullFloor)):''}
   ${id==='rag'?metric('Service status',x.option.blocked||'Eligible',y.option.blocked||'Eligible')+
    metric('Minimum subscription / customer',hostingFee(x.option.feeFloor),hostingFee(y.option.feeFloor))+
    ['initial','overage','cost','monthly'].map((key,i)=>{
     const value=r=>r[key]===undefined?'—':usd(r[key],2);
     return metric(['Initial ingestion','Overage / month','Cost / month','Added margin / month'][i],value(x.option),value(y.option));
    }).join(''):''}
   ${id==='hosting'?metric('Hosting status',x.option.blocked||'Eligible',y.option.blocked||'Eligible')+
    metric('Nodes reserved for hosting',x.option.nodes??0,y.option.nodes??0)+
    metric('Fee vs wholesale / customer',hostingFee(x.option.vsWholesale),hostingFee(y.option.vsWholesale))+
    metric('Fee vs dedicated / customer',hostingFee(x.option.vsDedicated),hostingFee(y.option.vsDedicated)):''}
   ${id==='storage'?metric('Wait hours / month',fmt(x.option.stalled,2),fmt(y.option.stalled,2))+
    metric('GPU-hours gained / month',fmt(x.option.gained,2),fmt(y.option.gained,2))+
    amount('Storage / month','cost')+amount('Performance payment / month','payment'):''}
   ${id==='scheduling'?metric('Monthly completions',x.option.jobs,y.option.jobs)+
    metric('Windows used',x.option.used,y.option.used)+
    metric('Net fee / job to match idle',scheduleFee(x.option),scheduleFee(y.option))+
    metric('Max monthly rent reduction vs. idle',rentLimit(x.option),rentLimit(y.option))+
    amount('Extra monthly power cost','energy'):''}
   ${id==='metering'?['A','B'].map((tenant,i)=>{
    const bill=s=>s.option.bills[i].plan+' · '+usd(s.option.bills[i].amount,2);
    return metric('Tenant '+tenant+' / month',bill(x),bill(y));
   }).join('')+amount('Monthly receipts','gross')+amount('Monthly leakage','leak')+
    amount('Monthly billing cost','billing'):''}
   ${id==='portal'?metric('Chance self-service beats assisted',fmt(x.option.portal.chance*100,2)+'%',fmt(y.option.portal.chance*100,2)+'%')+
     metric('Developer alternative',x.option.portal.rival,y.option.portal.rival)+
     metric('Minimum developer renewal',portalTarget(x.option.portal),portalTarget(y.option.portal))+
     metric('Or fee per team-month at equal renewal',usd(x.option.portal.fee,2),usd(y.option.portal.fee,2))+
     amount('Expected license per month after renewal','invoice'):''}
   ${id==='recognition'?metric('Expected deals served',fmt(x.option.served,4),fmt(y.option.served,4))+
     ['Break-even shortlist','Break-even conditional acceptance','Break-even new bids'].map((label,i)=>
       metric(label,proofTargets(x.option.recognition)[i],proofTargets(y.option.recognition)[i])).join(''):''}
   ${id==='buyer'?metric('Expected deals',fmt(x.option.served,3),fmt(y.option.served,3))+
    metric('Self-service break-even',buyerThreshold(x.option.buyer),buyerThreshold(y.option.buyer)):''}
   ${id==='recovery'?metric('Customer outage hours avoided',fmt(x.option.hoursSaved,2),fmt(y.option.hoursSaved,2))+
    amount('Credits saved','creditsSaved'):''}
   ${id==='spares'?metric('Recovery commitment',spareStatus(x.option),spareStatus(y.option))+
     metric('Baseline commitment',spareStatus(x.baseline),spareStatus(y.baseline))+
     metric('Dispatches / month',x.option.calls,y.option.calls)+amount('Credits / month','credits'):
     amount('Initial spend','startup')+metric('Payback',payback(x),payback(y))}
   ${amount('Project NPV','projectNPV')}${amount('Pre-tax profit','profit')}
   ${amount('Ending cash','cash')}${amount('Minimum cash','low')}
   ${metric('Funding',x.option.low<0?'Shortfall':'Funded',y.option.low<0?'Shortfall':'Funded')}
   </tbody></table>
   <h3>Assumptions</h3><small>Changed inputs are marked with an asterisk.</small>
   <table aria-label="Scenario assumptions"><thead><tr><th scope="col">Input</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
   <tbody>${Object.entries(study.fields).map(([key,[label]])=>{
    const format=values=>id==='recovery' && key==='cap' && values.uncapped?'Unused':
      study.fields[key][5]?.[values[key]]??values[key].toLocaleString('en-US',{maximumFractionDigits:4});
    const a=format(x.values),b=format(y.values);
    return metric(label+(a!==b?' *':''),a,b,a!==b);
   }).join('')}</tbody></table>`;
  get('#casePrint').disabled=false;
 }
 function chooseB(index) {
  b.replaceChildren(new Option('Current inputs','live'));
  library.items.forEach((item,i)=>{
   if (String(i)!==a.value) b.add(new Option(item.name,String(i)));
  });
  b.value=index===undefined?'live':String(index);
  compare();
 }
 function list(left=0,right) {
  const {items}=library;
  panel.querySelector('#caseCount').textContent='('+items.length+')';
  get('#caseLibrary').hidden=!items.length;
  get('#caseBackup').disabled=!items.length;
  a.replaceChildren(...items.map((item,i)=>new Option(item.name,String(i))));
  a.value=String(left);
  chooseB(right);
 }
 function write(action) {
  try { action(); }
  catch (error) {
   const cause=error.name==='QuotaExceededError'?'Storage is full.':error.name==='SecurityError'?'Access is blocked.':'';
   status.textContent=error.name==='Error'?error.message:
    'Cannot write browser storage. '+cause+' Your saved scenarios have not changed.';
  }
 }
 const picker=get('#caseFile');
 get('#caseImport').onclick=()=>picker.click();
 bindScenarioImport(picker,panel,status,library,list,write);
 get('#caseBackup').onclick=()=>write(()=>download(library.backup(),id+'-library-'+B.version));
 get('#caseExport').onclick=()=>write(()=>download(library.backup(Number(a.value)),id+'-scenario-'+B.version));
 get('#casePrint').onclick=()=>{
  compare();
  if (get('#casePrint').disabled) return;
  const report=document.createElement('article');
  report.id='scenarioReport';
  report.className='strategy-report';
  const edition=`NeoCloud Economics · ${esc(B.version)} · 36 months · USD`;
  report.innerHTML=`<section>
   <div class="label">${edition}</div>
   <h1>${study.title} investment comparison</h1>
   <p>${study.question}</p>
   <div class="report-results"></div>
   <p>Differences use unrounded cash flows. Funding covers the order and month-end balances. A higher NPV can still require additional funding.</p>
   <p>Hypothetical inputs. Verify demand, performance and commercial terms before relying on these results.</p>
  </section><section>
   <div class="label">${edition}</div>
   <h1>${study.title} assumptions</h1>
   <p>An asterisk marks a changed input. The two columns use the selected options on page one.</p>
   <div class="report-inputs"></div>
   <h2>Operating assumptions</h2>
   <p>${study.note} ${study.terms}</p>
   <div class="report-method"></div>
   <p>Model SHA-256 · ${esc(ENGINE)}</p>
  </section>`;
  // Freeze the visible pair and its exact labels, without controls or other saves.
  const inputs=report.querySelector('.report-inputs');
  for (const child of output.children) {
   if (child.matches('h3,small')) continue;
   const target=child.matches('table[aria-label="Scenario assumptions"]')?inputs:report.querySelector('.report-results');
   target.append(child.cloneNode(true));
  }
  const headings=report.querySelectorAll('.report-results thead th');
  inputs.querySelectorAll('thead th').forEach((th,i)=>{
   if (i) th.textContent=headings[i].textContent;
  });
  const method=report.querySelector('.report-method');
  for (const paragraph of body.querySelectorAll('#strategyMethod p')) method.append(paragraph.cloneNode(true));
  printScenarioReport(report,status);
 };
 save.onsubmit=e=>{
  e.preventDefault();
  if (!current) return;
  write(()=>{
   const index=library.add(name.value,current);
   name.value='';
   list(Number(a.value),index===0?undefined:index);
   status.textContent='Saved '+library.items[index].name+' in this browser.';
  });
 };
 a.onchange=()=>chooseB();
 b.onchange=compare;
 get('#caseLoad').onclick=()=>{
  const item=library.items[Number(a.value)];
  load(item.values);
  chooseB();
  status.textContent='Loaded '+item.name+'. Editing the inputs leaves the saved copy unchanged.';
 };
 get('#caseDelete').onclick=()=>{
  const index=Number(a.value),item=library.items[index];
  if (!confirm('Delete “'+item.name+'” from this browser?')) return;
  write(()=>{
   library.remove(index);
   list();
   status.textContent='Deleted '+item.name+'.';
   name.focus();
  });
 };
 list();
 panel.ontoggle=compare;
 return values=>{
  current=values;
  get('#caseOption').textContent=current?'Selected for saving · '+current.planName+'. Choose a different option under Added NPV below.':'Fix the inputs above before saving.';
  save.querySelector('button').disabled=!current;
  compare();
 };
}
