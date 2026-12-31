const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../economy/model');
const {project}=require('../web/portfolio-simulator');
const p=E.params(require('../economy/releases/2026-12-21.1.json'));
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,x+' differs from '+y);

test('first payment and capacity measures reconcile over 36 months',()=>{
  const {result:r,capacity}=project(p,'sx');
  assert.equal(r.rows.length,36);
  assert.equal(capacity,186880);
  assert.equal(r.rows[1].ledger,null);
  const first=r.rows[2];
  assert.deepEqual([first.opening,first.closing,first.sales],[840960,420480,1261440]);
  const l=first.ledger;
  assert.deepEqual([l.entitlement,l.billed,l.allocated,l.free,l.idle],[140160,186880,151936,0,34944]);
  close(first.kw*730,(32*15*.35+60)*730*1.25+18992*15*.65*1.25);
  close(first.cash,r.rows[1].cash+first.sales-first.op);
  close(r.rows[14].opening,840960*.9);
  close(r.npv,-7274842.87112841);
  close(r.rows.at(-1).cumulativePV,r.npv);
});

test('exclusive use and load move electricity independently from pricing',()=>{
  const month=opts=>project(p,'sx',opts).result.rows[2];
  const base=month({}),less=month({used:400}),lighter=month({load:50}),higher=month({rent:36000,rate:10});
  assert.equal(less.opening,base.opening);
  assert.equal(less.sales,base.sales);
  close(base.energy-less.energy,24*148*15*.65*1.25*.1007);
  close(less.net-base.net,24*148*8+base.energy-less.energy);
  assert.equal(lighter.ledger.allocated,base.ledger.allocated);
  close(lighter.ledger.loadHours,base.ledger.allocated/2);
  assert.equal(lighter.sales,base.sales);
  assert.ok(lighter.energy<base.energy);
  assert.equal(higher.kw,base.kw);
  assert.equal(higher.ledger.allocated,base.ledger.allocated);
  assert.equal(higher.sales-base.sales,960*24+46720);
});

test('one launch credit reduces profit once and settles next opening',()=>{
  const plain=project(p,'sx').result;
  for(const outage of ['miss','replace']){
    const {result:r,withoutFailure}=project(p,'sx',{outage});
    const a=r.rows[2],next=r.rows[3],credit=outage==='miss'?3504:0;
    assert.equal(a.ledger.credit,credit);
    assert.equal(a.creditPaid,0);
    assert.equal(a.pending,credit);
    assert.equal(next.creditPaid,credit);
    assert.equal(next.opening,840960-credit);
    assert.equal(next.sales,1261440);
    assert.equal(next.ledger.offline,0);
    const expenseSaved=32+4*15*.65*1.25*.1007;
    const change=expenseSaved-(credit||288);
    close(r.profit-plain.profit,change);
    close(r.cash-plain.cash,change);
    close(a.cash-plain.rows[2].cash,change+credit);
    close(next.cash-plain.rows[3].cash,change);
    close(r.npv-withoutFailure,change/1.12**(3/12));
    close(r.rows.at(-1).cumulativePV,r.npv);
  }
});

test('commissioning follows the selected network and active company inputs stay intact',()=>{
  for(const k of Object.keys(E.fabrics)){
    const edited={...p,server:610000,[k+'Delay']:0,debt:50,resale:20};
    const saved=E.project(edited,k);
    const {result:r}=project(Object.freeze(edited),k,{outage:'miss',used:3});
    assert.equal(r.q.capex,saved.q.capex);
    assert.equal(r.rows[0].ledger.missed,24);
    assert.equal(r.rows[0].ledger.credit,0);
    close(r.npv,r.rows.at(-1).cumulativePV);
    assert.deepEqual(E.project(edited,k),saved);
  }
});

test('boundary inputs preserve inventory or reject invalid terms',()=>{
  for(const used of [0,4,365,730])for(const reserved of [0,32]){
    const {result:r,capacity}=project(p,'sx',{used,reserved,outage:'replace'});
    const l=r.rows[2].ledger;
    assert.equal(l.allocated+l.free+l.idle+l.offline,capacity);
    assert.equal(l.offline,32);
  }
  for(const v of [{rate:9.001},{used:731},{first:1.5},{load:-1},{rent:NaN},{outage:'bad'}])
    assert.throws(()=>project(p,'sx',v));
});

test('mixed rental terms explain payments and charges before the projection results',()=>{
  // Capture the initial form before event handlers need a browser DOM.
  const source=require('node:fs').readFileSync(require.resolve('../web/portfolio-simulator'),'utf8');
  const root={},stop=new Error('form rendered');
  const context={root,E,p,PortfolioEconomics:require('../economy/portfolio'),fmt:String,
    fold:()=>'',document:{getElementById(){throw stop;}}};
  assert.throws(()=>require('node:vm').runInNewContext(source+"\nPortfolioSimulator.show(p,'sx')",context),e=>e===stop);
  const terms=root.innerHTML.split('<form')[1].split('</form>')[0];
  const visible=terms.split('<details>')[0];
  assert.match(visible,/monthly rent per node after concessions/i);
  assert.match(visible,/start of each month/i);
  assert.match(visible,/hourly .*month.end/i);
  assert.match(visible,/\$1 per allocated GPU-hour/);
  assert.match(terms,/modeled load/i);
  assert.match(terms,/activity is unknown/);
  assert.match(terms,/extra support .*\$0.*\$1/i);
});

// Exercise the live form and its download without changing the projection API.
function costPanel(){
  const source=require('node:fs').readFileSync(require.resolve('../web/portfolio-simulator'),'utf8');
  const root={},elements={},defaults={fabric:'sx',reserved:24,used:548,rent:35040,rate:9,
    first:32,last:8,load:100,support:67000,outage:'none'};
  let terms={...defaults},valid=true,exported;
  const el=id=>elements[id]??={setAttribute(){}};
  const form=el('psTerms');
  form.reset=()=>{terms={...defaults};};
  form.checkValidity=()=>valid;
  const fmt=(v,n=0)=>v.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
  const context={root,E,p,PortfolioEconomics:require('../economy/portfolio'),fmt,
    usd:(x,n)=>'$'+fmt(x,n),fold:()=>'',row:()=>'',tone:()=>'',document:{getElementById:el},
    FormData:class {get(key){return terms[key];}},B:{version:'test'},ENGINE:'e',PORTFOLIO_ENGINE:'pe',
    download:data=>{exported=JSON.parse(JSON.stringify(data));}};
  require('node:vm').runInNewContext(source+"\nPortfolioSimulator.show(p,'sx')",context);
  return {
    html:root.innerHTML,el,
    text:()=>el('psCosts').innerHTML?.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')??'',
    edit(changes,ok=true){
      valid=ok;Object.assign(terms,changes);
      form.oninput({target:{name:Object.keys(changes)[0]}});
    },
    download(){el('psExport').onclick();return exported;}
  };
}

test('project costs distinguish billed equivalents from allocation across the full forecast',()=>{
  const panel=costPanel();
  const details=panel.html.split('id="psDetails"')[1].split('id="psExport"')[0];
  assert.match(details,/id="psCosts"/);
  assert.match(details,/aria-live="polite"|role="status"/);
  const text=panel.text();
  for(const value of ['$43,758,536.73','6,353,920','$6.89','5,165,824','$8.47'])assert(text.includes(value),value);
  const card=details+' '+text;
  for(const term of [/billed/i,/allocated/i,/GPU-hour/i,/commissioning/i,/result\.unitCost/,/activity/i,/\$1 per allocated GPU-hour/i])assert.match(card,term);
  panel.el('psMonth').value=1;
  panel.el('psMonth').oninput();
  assert.equal(panel.text(),text);
  panel.edit({rate:0,rent:0});
  assert.equal(panel.text(),text);
});

test('zero assigned hours and zero billing make only the corresponding costs unavailable',()=>{
  const panel=costPanel();
  panel.edit({first:0,last:0,used:0});
  assert.match(panel.text(),/4,765,440/);
  assert.match(panel.text(),/\$7\.93/);
  assert.equal(panel.text().match(/Unavailable/g)?.length,1);
  panel.edit({reserved:0});
  assert.equal(panel.text().match(/Unavailable/g)?.length,2);
  assert.match(panel.text(),/\$37,800,222\.86/);
  assert.doesNotMatch(panel.text(),/NaN|Infinity|∞|\$0\.00/);
});

test('project costs follow network, load, outage, validity and reset without changing the export',()=>{
  const panel=costPanel();
  const initial=panel.text();
  panel.edit({fabric:'oc'});
  assert.match(panel.text(),/\$43,067,336\.73/);
  panel.edit({fabric:'sx',load:25});
  assert.match(panel.text(),/\$43,164,169\.33/);
  assert.match(panel.text(),/5,165,824/);
  for(const outage of ['miss','replace']){
    panel.edit({load:100,outage});
    assert.match(panel.text(),/5,165,792/);
    assert(panel.text().includes(outage==='miss'?'6,353,920':'6,353,888'));
    const {result,terms}=panel.download();
    assert.deepEqual(result,JSON.parse(JSON.stringify(project(p,'sx',terms).result)));
  }
  panel.edit({used:731},false);
  assert.equal(panel.el('psDetails').hidden,true);
  panel.edit({used:0});
  assert.equal(panel.el('psDetails').hidden,false);
  panel.el('psReset').onclick();
  assert.equal(panel.text(),initial);
});
