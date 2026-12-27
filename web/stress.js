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

if(typeof module!=='undefined')module.exports={stressGrid,stressThreshold};

function showStress(){
 const metrics={npv:'Project NPV',profit:'Pre-tax profit',lowest:'Minimum cash'};
 const reference={fabric:'sx',server:600000,energy:.1007,metric:'npv'};
 const options=(items,label)=>items.map(x=>`<option value="${x}">${label(x)}</option>`).join('');
 root.innerHTML=`<div class="head"><div class="line"><span class="label">Wholesale · 36 months · USD</span>
 <a href="#sim">Back to simulator →</a></div><h1>Wholesale stress test</h1>
 <p>Which rental rates cover costs and earn the target return? Explore 750 illustrative combinations per network. Counts depend on the prices and utilization tested here. They don’t predict likelihood.</p></div>
 <form id="stressFilters">
 <label>Network<select name="fabric">${options(Object.keys(E.fabrics),k=>E.fabrics[k].name)}</select></label>
 <label>Net price / server<select name="server">${options(stressAxes.server,v=>usd(v))}</select></label>
 <label>Power / kWh<select name="energy">${options(stressAxes.energy,v=>usd(v,4))}</select></label>
 <label>Map value<select name="metric">${options(Object.keys(metrics),k=>metrics[k])}</select></label>
 <button type="button" class="alt">Reset reference</button></form>
 <div id="stressTotals" class="stats"></div>
 <div class="stress-layout"><section class="card"><h2 id="stressTitle"></h2>
 <p class="sub">Each row uses the same percentage for billed hours and power above idle. Each column sets net launch rent per billed GPU-hour. A monthly average can hide peak demand and idle reservations.</p>
 <p class="sub">Choose a cell for details, or use arrow keys and Enter.</p>
 <table id="stressMap" role="grid" aria-labelledby="stressTitle"></table>
 <small>Green indicates zero or above. Orange indicates a loss or deficit. Striped cells with ! mark a cash shortfall at order or month-end. Values are rounded.</small></section>
 <section id="stressDetail" class="card"></section><span id="stressStatus" role="status"></span></div>
 ${fold('How to read the stress test',`<p>Each network has 6 utilization levels × 5 rents × 5 server prices × 5 power prices. The map shows 30 of those cases. Profit and NPV counts include cases that would need additional cash. The final count requires both funding and nonnegative project NPV.</p>
 <p>We use the <a href="#method">catalog model</a> with 32 servers, 256 GPUs, 730 hours per month and $25M equity. Rent starts in month 3 and falls 10% every 12 operating months. Utilization affects billing and electricity. Net prices already include concessions. Freight is separate. Annual parts cost is 1.5% of the net fleet price.</p>
 <p>Project net present value (NPV) discounts month-end operating flows at 12% effective annual and deducts initial capital. No debt or resale. Minimum cash includes the order and each month-end. A shortfall assumes operations continue for comparison. These scenarios use illustrative inputs and leave your simulation unchanged.</p>`)}`;
 const form=root.querySelector('#stressFilters'), map=root.querySelector('#stressMap');
 let grid,fill,rate;
 function reset(){
  for(const [k,v] of Object.entries(reference))form.elements[k].value=v;
  fill=85;rate=6.3;
  update(true);
 }
 function update(networkChanged){
  const {fabric,server,energy,metric}=Object.fromEntries(new FormData(form));
  if(networkChanged){
   grid=stressGrid(E,B,fabric);
   const count=predicate=>grid.filter(predicate).length;
   root.querySelector('#stressTotals').innerHTML=
    stat('Cases tested',grid.length,E.fabrics[fabric].name+' · all prices')+
    stat('Nonnegative profit',count(c=>c.profit>=0),'Before tax')+
    stat('Nonnegative NPV',count(c=>c.npv>=0),'12% annual hurdle')+
    stat('Funded + clears hurdle',count(c=>c.feasible&&c.npv>=0),count(c=>!c.feasible)+' cases need cash overall');
  }
  const slice=grid.filter(c=>c.server===Number(server)&&c.energy===Number(energy));
  root.querySelector('#stressTitle').textContent=metrics[metric]+' · USD millions';
  map.innerHTML='<thead><tr><th scope="col">Use</th>'+stressAxes.rate.map(r=>`<th scope="col">${usd(r,2)}</th>`).join('')+'</tr></thead>';
  const body=map.createTBody();
  let line;
  for(const point of slice){
   if(point.rate===stressAxes.rate[0]){
    line=body.insertRow();
    line.innerHTML=`<th scope="row">${point.fill}%</th>`;
   }
   const cell=document.createElement('button'), value=point[metric];
   cell.className=tone(value)+(point.feasible?'':' shortfall');
   cell.textContent=(value<0?'−':'')+fmt(Math.abs(value)/1e6,1);
   cell.setAttribute('aria-label',`${point.fill}% utilization, ${usd(point.rate,2)} per GPU-hour, ${metrics[metric]} ${usd(value)}, ${point.feasible?'funded':'cash shortfall'}`);
   cell.setAttribute('aria-pressed','false');
   cell.onclick=()=>select(point,cell);
   cell.tabIndex=-1;
   line.insertCell().append(cell);
   if(point.fill===fill&&point.rate===rate)select(point,cell);
  }
  function select(point,cell){
   fill=point.fill;rate=point.rate;
   map.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
   cell.setAttribute('aria-pressed','true');
   map.querySelector('[tabindex="0"]')?.setAttribute('tabindex','-1');
   cell.tabIndex=0;
   root.querySelector('#stressStatus').textContent='Selected '+cell.getAttribute('aria-label');
   const threshold=k=>{
    const v=stressThreshold(E,B,fabric,point,k);
    return v===null?'Above model range':usd(v,2);
   };
   root.querySelector('#stressDetail').innerHTML=`<div class="label">Selected case · ${E.fabrics[fabric].name}</div>
   <h2>${fill}% at ${usd(rate,2)} / GPU-hour</h2>
   <small>${usd(point.server)} per server · ${usd(point.energy,4)} / kWh</small>
   <p class="${point.feasible?'up':'down'}">${point.feasible?'Fully funded':'Cash shortfall'} · ${point.npv>=0?'Clears':'Below'} 12% hurdle</p>
   ${Object.entries(metrics).map(([k,label])=>row(label,usd(point[k]),tone(point[k]))).join('')}
   ${row('Ending cash',usd(point.cash),tone(point.cash))}
   <h3>Minimum launch rent</h3><small>Per GPU-hour at these costs and utilization, before checking funding.</small>
   ${row('Break even before tax',threshold('profit'))}
   ${row('Meet the 12% hurdle',threshold('npv'))}`;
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
 form.onchange=e=>update(e.target.name==='fabric');
 form.querySelector('button').onclick=reset;
 reset();
}
