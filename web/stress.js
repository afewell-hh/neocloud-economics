// Illustrative net prices. Keep the grid independent of simulator edits and saves.
const stressAxes={
 fill:[100,95,85,75,65,50], rate:[4.5,6.3,7.5,9,10.5],
 server:[450000,525000,600000,675000,750000], energy:[.06,.08,.1007,.14,.20]
};

function stressCase(engine,book,fabric,{server,energy,fill,rate}){
 const p=engine.params(book,{server,energy,fill,reserved:rate,discount:0,haircut:0});
 const {profit,npv,lowest,cash,feasible}=engine.project(p,fabric);
 return {server,energy,fill,rate,profit,npv,lowest,cash,feasible};
}

function stressGrid(engine,book,fabric){
 const cases=[];
 for(const server of stressAxes.server)for(const energy of stressAxes.energy)
  for(const fill of stressAxes.fill)for(const rate of stressAxes.rate)
   cases.push(stressCase(engine,book,fabric,{server,energy,fill,rate}));
 return cases;
}

// Revenue increases monotonically with net rate. Search whole cents directly
// so that rounding a displayed dollar result never determines break-even.
function stressThreshold(engine,book,fabric,point,metric){
 const clears=cents=>stressCase(engine,book,fabric,{...point,rate:cents/100})[metric]>=0;
 let low=0,high=Math.floor(book.inputs.find(x=>x.id==='reserved').max*100);
 if(!clears(high))return null;
 while(low<high){
  const mid=Math.floor((low+high)/2);
  if(clears(mid))high=mid;
  else low=mid+1;
 }
 return low/100;
}

// Same 36-month projection as the simulator. Each cell changes only the
// committed node count and hourly rate at the selected costs and calendar.
const contractAxes={
 reserved:[0,8,12,16,24,32],rate:[6,9,12,15,18],rent:[28000,35040,42000,49000,56000],
 used:[0,365,548,730]
};

function contractCase(engine,book,fabric,terms){
 const simulator=typeof module==='undefined'?PortfolioSimulator:require('./portfolio-simulator');
 const {server,energy,calendar,reserved,rate,rent,used}=terms;
 const p=engine.params(book,{server,energy,discount:0});
 if(!['peak','steady'].includes(calendar))throw Error('Check demand calendar');
 const [first,last]=calendar==='peak'?[32,8]:[20,20];
 const {result:r}=simulator.project(p,fabric,{reserved,rate,rent,used,first,last});
 const {ledger:l,energy:powerBill}=r.rows[r.q.delay];
 return {server,energy,calendar,reserved,rate,rent,used,profit:r.profit,npv:r.npv,
   lowest:r.lowest,cash:r.cash,feasible:r.feasible,denied:l.denied,metered:l.metered,
   billed:l.billed,allocated:l.allocated,idle:l.idle,powerBill};
}

function contractGrid(engine,book,fabric,terms){
 return contractAxes.reserved.flatMap(reserved=>contractAxes.rate.map(rate=>
   contractCase(engine,book,fabric,{...terms,reserved,rate})));
}

// Keep the other price fixed. No unit price threshold exists without sales.
function contractThreshold(engine,book,fabric,point,axis){
 if(axis!=='rent'&&axis!=='rate')throw Error('Check price axis');
 if(axis==='rent'?!point.reserved:!point.metered)return null;
 const scale=axis==='rent'?1:100;
 const clears=n=>contractCase(engine,book,fabric,{...point,[axis]:n/scale}).npv>=0;
 let low=0,high=axis==='rent'?200000:10000;
 if(!clears(high))return Infinity;
 while(low<high){
  const mid=Math.floor((low+high)/2);
  if(clears(mid))high=mid;
  else low=mid+1;
 }
 return low/scale;
}

if(typeof module!=='undefined')module.exports={stressGrid,stressThreshold,contractCase,contractGrid,contractThreshold};

const billedShare=fill=>fill+'% of online GPU-hours billed';
const netLaunchRate=rate=>usd(rate,2)+' net launch rate per billed GPU-hour';

function stressCheck(point){
 return point.feasible?'Cash and IT capacity pass':'Cash or IT capacity shortfall';
}

function contractDetail(point,fabric,metrics){
 const other=contractCase(E,B,fabric,{...point,calendar:point.calendar==='peak'?'steady':'peak'});
 const change=other.npv-point.npv;
 const calendars=point.calendar==='peak'?[point,other]:[other,point];
 root.querySelector('#stressServed').innerHTML=`<h3>Hourly demand served · ${32-point.reserved} nodes available</h3>
 <small>Both calendars request 116,800 GPU-hours. Unfilled requests expire.</small>
 ${calendars.map(c=>`<div class="row"><span>${c.calendar==='peak'?'Peak':'Steady'}</span>
 <b>${fmt(c.metered)} GPU-h · ${fmt(100*c.metered/116800,1)}%</b></div>
 <svg aria-hidden="true" viewBox="0 0 500 8" width="100%"><rect width="500" height="8" fill="#e2eaf5"/>
 <rect width="${500*c.metered/116800}" height="8" fill="#173fff"/></svg>`).join('')}`;
 function threshold(axis){
  const v=contractThreshold(E,B,fabric,point,axis);
  if(v===null)return 'No sales';
  if(!Number.isFinite(v))return axis==='rent'?'Above $200,000':'Above $100';
  return usd(v,axis==='rate'?2:0);
 }
 return `<div class="label">Selected split · ${E.fabrics[fabric].name}</div>
 <h2>${point.reserved} monthly · ${32-point.reserved} hourly</h2>
 <small>${usd(point.rent)} per node-month · ${usd(point.rate,2)} per GPU-hour on demand</small>
 <p class="${point.feasible?'up':'down'}">${stressCheck(point)} · ${point.npv>=0?'Clears':'Below'} 12% hurdle</p>
 ${Object.entries(metrics).map(([k,label])=>row(label,usd(point[k]),tone(point[k]))).join('')}
 ${row('Ending cash',usd(point.cash),tone(point.cash))}
 <h3>Each rental month</h3>
 ${row('GPU-hours denied',fmt(point.denied))+row('Idle reserved GPU-hours',fmt(point.idle))+row('Electricity',usd(point.powerBill,2))}
 <h3>Launch prices for a 12% return</h3>
 <small>Vary one price at a time before checking funding. No sales means that price cannot change the result.</small>
 ${row('Per GPU-hour',threshold('rate'))+row('Per node-month',threshold('rent'))}
 <h3>Same requests, different timing</h3>
 <p>Switching to ${other.calendar==='peak'?'peaked':'steady'} demand ${change===0?'leaves NPV unchanged':(change>0?'raises':'lowers')+' NPV by '+usd(Math.abs(change))}.</p>`;
}

const contractInstructions=`<p class="sub">Rows count monthly nodes out of 32. Columns show the hourly launch price per GPU. The last row stays flat because every node is committed.</p>
 <p class="sub">Choose a cell for details, or use arrow keys and Enter.</p>`;
function showStress(contracts=false,carry={}){
 const metrics={npv:'Project NPV',profit:'Pre-tax profit',lowest:'Minimum cash'};
 const reference={fabric:'sx',server:600000,energy:.1007,metric:'npv'};
 const options=(items,label)=>items.map(x=>`<option value="${x}">${label(x)}</option>`).join('');
 const rates=contracts?contractAxes.rate:stressAxes.rate;
 const extra=contracts?`<label>Demand (nodes)<select name="calendar"><option value="peak">32 then 8</option><option value="steady">20 then 20</option></select></label>
 <label>Rent / node-month<select name="rent">${options(contractAxes.rent,v=>usd(v))}</select></label>
 <label>Reserved use<select name="used">${options(contractAxes.used,v=>v+' h / node')}</select></label>`:'';
 const intro=contracts?'Compare 30 illustrative splits and prices at the selected costs. Demand shows the nodes requested each hour in the first and second halves of the month. Counts do not predict likelihood.':
   'Which rental rates cover costs and earn the target return? Explore 750 illustrative combinations per network. Counts depend on the prices and billed shares tested here. They don’t predict likelihood.';
 const method=contracts?fold('How to read the contract comparison',`<p>Six allocations × five hourly prices at one hardware and power price. Each row assumes enough monthly buyers. For the two 365-hour periods, hourly customers request either 32 then eight nodes or a steady twenty. Unfilled orders expire. Reserved nodes stay exclusive even when idle.</p>
 <p>Use the <a href="#sim-portfolio">36-month rental simulator</a> assumptions with no outage. Collect monthly rent upfront and hourly sales at close. Both prices fall 10% every twelve operating months. Model full load on assigned GPUs and idle power elsewhere. Pay $1 per allocated GPU-hour plus $67,000 monthly support during operations, in addition to fleet costs and electricity.</p>
 <p>Discount unlevered cash at 12% effective annual. Thresholds use whole monthly dollars or hourly cents. A $0 threshold means the other product already covers the hurdle. Costs continue through funding gaps. Rejected requests are potential demand. Your scenario stays unchanged.</p>`):null;
 root.innerHTML=`<div class="head"><div class="line"><span class="label">Stress test · 36 months · USD</span>
 <a href="#sim">Back to simulator →</a></div><h1>${contracts?'Contract':'Wholesale'} stress test</h1>
 <p>${intro}</p>
 <p class="sub">${catalogCapacity()}</p>
 <div class="actions"><button type="button" id="stressMode">${contracts?'Return to wholesale grid':'Compare monthly and hourly contracts'}</button></div></div>
 <form id="stressFilters">
 <label>Network<select name="fabric">${options(Object.keys(E.fabrics),k=>E.fabrics[k].name)}</select></label>
 <label>Net price / server<select name="server">${options(stressAxes.server,v=>usd(v))}</select></label>
 <label>Electricity / kWh<select name="energy">${options(stressAxes.energy,v=>usd(v,4))}</select></label>
 <label>Map value<select name="metric">${options(Object.keys(metrics),k=>metrics[k])}</select></label>
 ${extra}<button type="button" class="alt">Reset reference</button></form>
 <div id="stressTotals" class="stats"></div>
 <div class="stress-layout"><section class="card"><h2 id="stressTitle"></h2>
 <p class="sub">Rows show the share of online GPU-hours billed (fill). The model uses this share to estimate power above idle. Columns show the net launch rate per billed GPU-hour. A monthly average can hide peak demand and idle reservations.</p>
 <p class="sub">Choose a cell for details, or use arrow keys and Enter.</p>
 <table id="stressMap" role="grid" aria-labelledby="stressTitle"></table>
 <small>Green indicates zero or above. Orange indicates a loss or deficit. Striped cells with ! flag insufficient cash or reserved IT capacity. Values are rounded.</small></section>
 <section id="stressDetail" class="card"></section><span id="stressStatus" role="status"></span></div>
 ${method??fold('How to read the stress test',`<p>Each network has 6 billed shares × 5 launch rates × 5 server prices × 5 power prices. The map shows 30 of those cases. Profit and NPV counts include cases that fail the cash or IT capacity check. The final count requires passing both checks and nonnegative project NPV.</p>
 <p>We use the <a href="#method">catalog model</a> with 32 servers, 256 GPUs, 730 hours per month and $25M equity. Rent starts in month 3 and falls 10% every 12 operating months. Net prices already include concessions. Freight is separate. Annual parts cost is 1.5% of the net fleet price.</p>
 <p>Project net present value (NPV) discounts month-end operating flows at 12% effective annual and deducts initial capital. No debt or resale. Minimum cash includes the order and each month-end. A shortfall assumes operations continue for comparison. These scenarios use illustrative inputs and leave your simulation unchanged.</p>`)}`;
 const form=root.querySelector('#stressFilters'), map=root.querySelector('#stressMap');
 if(contracts){
  const panel=map.closest('section');
  panel.querySelectorAll('p.sub').forEach(p=>p.remove());
  map.insertAdjacentHTML('beforebegin',contractInstructions);
  panel.insertAdjacentHTML('beforeend','<div id="stressServed"></div>');
 }
 let grid,selectedRow,rate;
 function reset(initial={}){
  const defaults=contracts?{...reference,calendar:'peak',rent:35040,used:548}:reference;
  for(const [k,v] of Object.entries(defaults))form.elements[k].value=initial[k]??v;
  selectedRow=contracts?12:85;
  rate=contracts?9:6.3;
  update(true);
 }
 root.querySelector('#stressMode').onclick=()=>{
  showStress(!contracts,Object.fromEntries(new FormData(form)));
  root.querySelector('#stressMode').focus();
 };
 function update(refresh){
  const {fabric,server,energy,metric,calendar,rent,used}=Object.fromEntries(new FormData(form));
  if(refresh){
   grid=contracts?contractGrid(E,B,fabric,{server:+server,energy:+energy,calendar,rent:+rent,used:+used}):
     stressGrid(E,B,fabric);
   const count=predicate=>grid.filter(predicate).length;
   root.querySelector('#stressTotals').innerHTML=
    stat('Cases tested',grid.length,E.fabrics[fabric].name+(contracts?' · this map':' · all prices'))+
    stat('Nonnegative profit',count(c=>c.profit>=0),'Before tax')+
    stat('Nonnegative NPV',count(c=>c.npv>=0),'12% annual hurdle')+
    stat('Passes checks + hurdle',count(c=>c.feasible&&c.npv>=0),count(c=>!c.feasible)+' fail cash or IT checks');
  }
  const slice=grid.filter(c=>c.server===Number(server)&&c.energy===Number(energy));
  root.querySelector('#stressTitle').textContent=metrics[metric]+' · USD millions';
  map.innerHTML='<thead><tr><th scope="col">'+(contracts?'Nodes':'Fill')+'</th>'+rates.map(r=>`<th scope="col">${usd(r,contracts?0:2)}</th>`).join('')+'</tr></thead>';
  const body=map.createTBody();
  let line;
  for(const point of slice){
   const rowValue=contracts?point.reserved:point.fill;
   if(point.rate===rates[0]){
    line=body.insertRow();
    line.innerHTML=`<th scope="row">${rowValue}${contracts?'':'%'}</th>`;
   }
   const cell=document.createElement('button'), value=point[metric];
   cell.className=tone(value)+(point.feasible?'':' shortfall');
   cell.textContent=(value<0?'−':'')+fmt(Math.abs(value)/1e6,1);
   const terms=contracts?`${rowValue} monthly nodes, ${usd(point.rate,2)} per GPU-hour`:
     billedShare(rowValue)+', '+netLaunchRate(point.rate);
   cell.setAttribute('aria-label',`${terms}, ${metrics[metric]} ${usd(value)}, ${stressCheck(point)}`);
   cell.setAttribute('aria-pressed','false');
   cell.onclick=()=>select(point,cell);
   cell.tabIndex=-1;
   line.insertCell().append(cell);
   if(rowValue===selectedRow&&point.rate===rate)select(point,cell);
  }
  function select(point,cell){
   selectedRow=contracts?point.reserved:point.fill;rate=point.rate;
   map.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
   cell.setAttribute('aria-pressed','true');
   map.querySelector('[tabindex="0"]')?.setAttribute('tabindex','-1');
   cell.tabIndex=0;
   root.querySelector('#stressStatus').textContent='Selected '+cell.getAttribute('aria-label');
   if(contracts){
    root.querySelector('#stressDetail').innerHTML=contractDetail(point,fabric,metrics);
    return;
   }
   const threshold=k=>{
    const v=stressThreshold(E,B,fabric,point,k);
    return v===null?'Above model range':usd(v,2);
   };
   root.querySelector('#stressDetail').innerHTML=`<div class="label">Selected case · ${E.fabrics[fabric].name}</div>
   <h2>${netLaunchRate(rate)}</h2>
   <div>${billedShare(selectedRow)}</div>
   <small>${usd(point.server)} per server · ${usd(point.energy,4)} / kWh</small>
   <p class="${point.feasible?'up':'down'}">${stressCheck(point)} · ${point.npv>=0?'Clears':'Below'} 12% hurdle</p>
   ${Object.entries(metrics).map(([k,label])=>row(label,usd(point[k]),tone(point[k]))).join('')}
   ${row('Ending cash',usd(point.cash),tone(point.cash))}
   <h3>Minimum net launch rate per billed GPU-hour</h3>
   <small>These thresholds hold costs and fill fixed. Check funding separately.</small>
   ${row('Break even before tax',threshold('profit'))}
   ${row('Meet the 12% hurdle',threshold('npv'))}
   <small>These rates already include any concession. To test a rate in the <a href="#sim">simulator</a>, match the network, costs and billed share, enter the rate and set the wholesale concession to 0%. The rental report cannot override its catalog concession and requires a gross rate.</small>`;
  }
 }
 map.onkeydown=e=>{
  const step={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key];
  if(!step||e.target.tagName!=='BUTTON')return;
  e.preventDefault();
  const td=e.target.parentNode;
  const next=map.rows[td.parentNode.rowIndex+step[0]]?.cells[td.cellIndex+step[1]]?.querySelector('button');
  if(next){
   e.target.tabIndex=-1;
   next.tabIndex=0;
   next.focus();
  }
 };
 form.onchange=e=>update(e.target.name==='fabric'||(contracts&&e.target.name!=='metric'));
 form.querySelector('button').onclick=()=>reset();
 reset(carry);
}
