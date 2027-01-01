const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const {book}=require('../scripts/catalog');

const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const engineId=crypto.createHash('sha256').update(read('economy/model.js')).digest('hex');

// Run the real model, save layer and simulator UI against minimal DOM stubs.
// Only unrelated browser startup is stubbed. The hash selects the simulator page.
function simulator(values={}){
  const modal={innerHTML:'',open:false,showModal(){this.open=true;},close(){this.open=false;},scrollTop:0};
  const app={innerHTML:'',insertAdjacentHTML(where,html){this.innerHTML=html+this.innerHTML;}};
  const none={textContent:'',innerHTML:'',classList:{toggle(){}},scrollIntoView(){}};
  const store=new Map([['x','y']]);store.clear();
  const document={
    querySelector:s=>s==='#app'?app:s==='#modal'?modal:none,
    querySelectorAll:()=>[],addEventListener(){},
    createElement:()=>({click(){}})
  };
  const window={addEventListener(){},scrollTo(){}};
  const ctx=vm.createContext({
    document,window,history:{state:null,replaceState(){}},
    location:{hash:'#sim'},navigator:{},
    localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,v)},
    setTimeout,console,Blob:class{},URL:{createObjectURL:()=>'',revokeObjectURL(){}},FormData:class{}
  });
  const key='economics-'+book.version+'-'+engineId;
  if(Object.keys(values).length)store.set(key,JSON.stringify({v:values,f:null,m:0,kind:'wholesale',d:0}));
  const core='const ENGINE='+JSON.stringify(engineId)+';const CATALOG='+JSON.stringify(book)+';\n'+read('economy/model.js')+'\n';
  vm.runInContext(core+read('web/procurement.js')+'\n'+read('web/scenarios.js')+'\n'+read('web/ui.js'),ctx);
  const run=code=>vm.runInContext(code,ctx);
  const text=html=>html.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
  return {
    run,
    page:()=>{run('render()');return app.innerHTML;},
    pageText(){return text(this.page());},
    // Open the rental-terms editor and the Spectrum-X network review.
    editor:()=>{run("fields('reserved')");return modal.innerHTML;},
    editorText(){return text(this.editor());},
    review:()=>{run("offer('sx')");return text(modal.innerHTML);},
    card:html=>{const m=html.match(/<div class="stat"><span class="sub">([^<]*)<\/span><b class="value[^"]*">([^<]*)<\/b><small>([^<]*)<\/small>/g)||[];return m.map(text);}
  };
}
const field=(html,id)=>{
  const m=html.match(new RegExp('<label>((?:(?!</label>).)*?name="'+id+'"(?:(?!</label>).)*)</label>','s'));
  assert(m,'missing field '+id);
  return {label:m[1].replace(/<input[^>]*>/,'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim(),input:m[1].match(/<input[^>]*>/)[0],html:m[1]};
};
const cardFor=(s,title)=>s.card(s.page()).find(x=>x.includes(title));

test('rental inputs name the basis while keeping IDs and catalog source',()=>{
  const s=simulator();
  const html=s.editor();
  const gross=field(html,'reserved'),conc=field(html,'haircut');
  assert.match(gross.label,/(Gross wholesale rate|Wholesale rate before concession \(gross\))/i);
  assert.match(gross.label,/USD per (billed )?GPU-hour/i);
  assert.match(gross.label,/B300 reserved reference/,'catalog source stays visible as secondary text');
  assert.match(gross.input,/name="reserved"/);
  assert.match(conc.label,/Wholesale concession/i);
  assert.match(conc.input,/name="haircut"/);
  assert.match(conc.label,/%/);
  const discount=field(html,'discount');
  assert.match(discount.label,/Fleet purchase discount/);
  assert.doesNotMatch(discount.label,/concession|wholesale/i,'purchase discount stays distinct');
});

test('net-quote guidance is limited to wholesale terms and states the report limit',()=>{
  const s=simulator();
  const html=s.editor(),text=s.editorText();
  assert.match(text,/net quote[^.]*concession to 0%/i);
  assert.match(text,/rental report[^.]*(no override|cannot override|has no)/i);
  assert.doesNotMatch(text,/Enter a net quote with zero extra discount/,'generic dialog sentence is replaced');
  // The guidance sits with the Revenue group, not the purchase-discount (Compute) group.
  const group=name=>(html.match(new RegExp('<details[^>]*><summary>'+name+'</summary>.*?</details>','s'))||[''])[0];
  const revenue=group('Revenue'),compute=group('Compute');
  assert.match(revenue,/net quote/i);
  assert.doesNotMatch(compute,/net quote|set the wholesale concession/i);
});

test('$8 gross at 10% concession shows $7.20 net launch rate on card and review',()=>{
  const s=simulator({reserved:8});
  const text=cardFor(s,'$7.20');
  assert(text,'card shows net $7.20');
  assert.match(text,/Net wholesale rate at launch/i);
  assert.match(text,/85%/);
  assert.doesNotMatch(text,/^Wholesale price/);
  const review=s.review();
  assert.match(review,/Net wholesale rate at launch/i);
  assert.match(review,/\$7\.20/);
  assert.match(review,/first 12 operating months/i);
  assert.match(review,/per billed GPU-hour/i);
  assert.doesNotMatch(review,/\$8\.00\s*\/GPU/,'gross is not presented as the launch rate');
});

test('zero concession leaves gross and net equal at $8',()=>{
  const s=simulator({reserved:8,haircut:0});
  const text=cardFor(s,'Net wholesale rate at launch');
  assert(text);
  assert.match(text,/\$8\.00/);
  assert.match(s.review(),/Net wholesale rate at launch[^$]*\$8\.00/i);
});

test('zero fill is labelled a price term only, not a realized rate',()=>{
  const s=simulator({reserved:8,fill:0});
  const text=cardFor(s,'Net wholesale rate at launch');
  assert(text);
  assert.match(text,/\$7\.20/);
  assert.match(text,/price term only/i);
  assert.match(text,/no (GPU-)?hours are billed/i);
  assert.doesNotMatch(text,/0% of hours sold/);
});

test('zero rate with billed hours is a $0 rate, not a price-term-only case',()=>{
  const s=simulator({reserved:0,fill:85});
  const text=cardFor(s,'Net wholesale rate at launch');
  assert(text);
  assert.match(text,/\$0\.00/);
  assert.match(text,/85%/);
  assert.doesNotMatch(text,/price term only|no (GPU-)?hours are billed/i);
});

function monthlyCard(s,m,kind='wholesale'){
  const state={f:'sx',m,kind,d:kind==='wholesale'?0:3};
  s.run('Object.assign(state,'+JSON.stringify(state)+')');
  const match=s.pageText().match(new RegExp('Month '+m+' · (.*?) Operating expenses'));
  assert(match,'missing monthly cash flow card');
  return match[1];
}

test('wholesale month shows the current net rate at launch and repricing',()=>{
  const s=simulator({reserved:8});
  for(const [m,rate,rent] of [[3,'7.20','1,143,706'],[14,'7.20','1,143,706'],[15,'6.48','1,029,335']]){
    assert.equal(monthlyCard(s,m),'Wholesale Billed GPU-hours × net rate this month 158,848 × $'+rate+' Rent collected $'+rent);
  }
});

test('monthly rate wording follows the operating stage through licensing',()=>{
  const s=simulator({reserved:8});
  assert.equal(monthlyCard(s,2),'Commissioning Billed hours × rate 0 × $0.00 Rent collected $0');
  assert.equal(monthlyCard(s,5,'buy'),'Wholesale Billed GPU-hours × net rate this month 158,848 × $7.20 Rent collected $1,143,706');
  assert.equal(monthlyCard(s,6,'buy'),'Managed Billed hours × rate 140,160 × $9.00 Rent collected $1,261,440');
});

// #273. Scope each check to one render root. The open review dialog and the
// page behind it each have their own launch disclosure.
const plain=html=>html.replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
function disclosure(html,title){
  const matches=[...html.matchAll(/<details\b([^>]*)>\s*<summary\b[^>]*>(.*?)<\/summary>/gs)]
    .filter(m=>plain(m[2])===title);
  assert.equal(matches.length,1,'expected one '+title);
  const [m]=matches;
  assert.doesNotMatch(m[1],/\bopen\b/,'initially collapsed');
  // Trace every dollar contains a nested launch disclosure.
  const body=html.slice(m.index+m[0].length);
  let depth=1;
  for(const tag of body.matchAll(/<\/?details\b[^>]*>/g)){
    depth+=tag[0].startsWith('</')?-1:1;
    if(!depth)return body.slice(0,tag.index);
  }
  assert.fail('unclosed disclosure: '+title);
}

function checkTokens(body,labels,values){
  const list=body.match(/<dl\b[^>]*>(.*?)<\/dl>/s);
  assert(list,'expected labeled calculation values');
  const pairs=[...list[1].matchAll(/<dt\b[^>]*>(.*?)<\/dt>\s*<dd\b[^>]*>(.*?)<\/dd>/gs)];
  assert.equal(pairs.length,values.length);
  return pairs.map(([,dt,dd],i)=>{
    for(const pattern of labels[i])assert.match(plain(dt),pattern);
    const token=plain(dd);
    assert.equal(token,JSON.stringify(values[i]),plain(dt));
    return JSON.parse(token);
  });
}

function checkLaunch(html,inputs,rate){
  const body=disclosure(html,'Check launch rate');
  assert.match(plain(body),/wholesale/i);
  assert.match(plain(body),/12 operating months/i);
  const unit=[/USD/i,/billed GPU-hour/i];
  checkTokens(body,[[/gross/i,...unit],[/concession/i,/%/],[/net/i,...unit]],
    [inputs.reserved,inputs.haircut,rate]);
}

test('launch summary separates rates that round alike on opposite sides of zero NPV',()=>{
  const s=simulator({reserved:9.17163});
  for(const [gross,sign] of [[9.17163,-1],[9.171645,1]]){
    s.run('state.v.reserved='+gross);
    const inputs=s.run('p()'),r=s.run("E.project(p(),'sx')");
    assert.equal(Math.sign(r.npv),sign);
    const html=s.page(),tile=s.card(html).find(t=>t.includes('Net wholesale rate at launch'));
    assert.match(tile,/\$8\.25/);
    checkLaunch(html,inputs,r.rows[r.q.delay].rate);
    assert.match(tile,/rounded/i);
  }
});

test('launch terms preserve a net quote entered with zero concession',()=>{
  const s=simulator({reserved:8.26,haircut:0});
  const inputs=s.run('p()'),r=s.run("E.project(p(),'sx')");
  assert.equal(r.rows[r.q.delay].rate,8.26);
  checkLaunch(s.page(),inputs,r.rows[r.q.delay].rate);
  checkLaunch(s.run("offer('sx');modal.innerHTML"),inputs,r.rows[r.q.delay].rate);
});

for(const fabric of ['sx','ib','oc']){
  test(fabric+' review exposes the launch terms even when zero fill blocks commitment',()=>{
    const s=simulator({reserved:8.26,fill:0});
    const r=s.run("E.project(p(),'"+fabric+"')");
    assert.equal(r.feasible,false);
    const html=s.run("offer('"+fabric+"');modal.innerHTML");
    assert.match(html,/No GPU-hours are billed/i);
    checkLaunch(html,s.run('p()'),r.rows[r.q.delay].rate);
    assert.match(html,/Net wholesale rate at launch<\/span>.*?<small>[^<]*rounded/is);
  });
}

function checkMonth(s,m,expected,kind='wholesale'){
  s.run('Object.assign(state,'+JSON.stringify({m,f:'sx',kind,d:kind==='wholesale'?0:3})+')');
  const snapshot=()=>s.run('JSON.stringify({state,forecast:scenario()})');
  const before=snapshot(),html=s.page();
  assert.equal(snapshot(),before,'render changed the scenario');
  const {forecast}=JSON.parse(before),index=forecast.rows.findIndex(r=>r.m===m);
  const row=forecast.rows[index],values=[row.volume,row.rate,row.sales];
  // Decimal controls are independent of the serialization check below.
  expected.forEach((n,i)=>assert(Math.abs(values[i]-n)<1e-8,'month '+m+' control '+i));
  const start=html.indexOf('<h3>Month '+m+' ·');
  assert(start>=0,'missing monthly cash flow card');
  const card=html.slice(start).split(/<h2>|<details[^>]*>\s*<summary>Trace every dollar/)[0];
  const title='Check month '+m+' rent';
  const body=disclosure(card,title),text=plain(body);
  assert.equal((html.match(/Check month \d+ rent/g)||[]).length,1);
  assert.equal(disclosure(html,'Check launch rate'),
    disclosure(disclosure(html,'Trace every dollar'),'Check launch rate'));
  assert(text.includes('forecast.rows['+index+']'));
  assert.match(text,new RegExp(row.stage,'i'));
  assert.match(text,/12 operating months/i);
  assert.match(text,/multipl|×/i);
  assert.match(text,/round/i);
  const [hours,rate,sales]=checkTokens(body,[
    [/volume/i,/billed GPU-hours/i],[/rate/i,/USD/i,/billed GPU-hour/i],[/sales/i,/rent/i,/USD/i]
  ],values);
  assert.equal(hours*rate,sales);
  const tile=s.card(html).find(t=>t.includes('Month '+m+' rent'));
  assert.match(tile,/rounded/i);
  assert.match(plain(card.split('<details')[0]),/rounded/i);
  if(hours===0)assert.match(text,/no GPU-hours are billed/i);
  if(hours>0&&rate===0)assert.match(text,/zero rate/i);
  if(row.stage==='Managed'){
    assert.doesNotMatch(text,/wholesale|gross|concession/i);
    checkLaunch(html,s.run('p()'),forecast.rows[forecast.q.delay].rate);
  }
}

for(const [delay,launch] of [[0,1],[2,3],[5,6]]){
  test('month '+launch+' marks wholesale availability even without payment',()=>{
    for(const [terms,expected] of [
      [{},[158848,7.2,1143705.60]],
      [{fill:0},[0,7.2,0]],
      [{reserved:0},[158848,0,0]],
      [{haircut:100},[158848,0,0]]
    ]){
      const s=simulator({budget:50000000,sxDelay:delay,reserved:8,...terms});
      for(let m=0;m<=delay;m++){
        s.run("Object.assign(state,{f:'sx',m:"+m+"})");
        const html=s.page(),head=html.split('<div class="stats">')[0];
        assert(plain(head).includes('Wholesale rentals can begin in month '+launch+'.'));
        assert.doesNotMatch(head,/rental revenue starts/i);
        assert.equal(head.includes('Facility and staffing costs accrue'),delay>0);
        assert.match(html,new RegExp('data-do="advance:'+(launch-m)+'"[^>]*>View first rental month'));
      }
      checkMonth(s,launch,expected);
      assert.match(s.page(),/<h1>First rental month<\/h1>/);
      assert.doesNotMatch(s.page(),/Wholesale rentals can begin/);
    }
  });
}

for(const [name,inputs,expected] of [
  ['sub-cent price',{reserved:8.26},[158848,7.434,1180876.032]],
  ['no concession',{reserved:8.26,haircut:0},[158848,8.26,1312084.48]],
  ['fractional hours',{reserved:8,fill:85.01},[158866.688,7.2,1143840.1536]],
  ['zero hours',{reserved:8,fill:0,budget:50000000},[0,7.2,0]],
  ['zero rate',{reserved:0,budget:50000000},[158848,0,0]],
  ['exponent notation',{reserved:1e-8,budget:50000000},[158848,9e-9,0.001429632]]
]){
  test('rent uses exported numbers for '+name,()=>checkMonth(simulator(inputs),3,expected));
}

test('monthly calculation follows operating anniversaries after a commissioning delay',()=>{
  for(const sxDelay of [2,4]){
    const s=simulator({reserved:8,sxDelay});
    for(const [age,rate,sales] of [[12,7.2,1143705.6],[13,6.48,1029335.04],
      [24,6.48,1029335.04],[25,5.832,926401.536]]){
      checkMonth(s,sxDelay+age,[158848,rate,sales]);
    }
  }
});

test('monthly calculation follows the service stage and preserves historical launch terms',()=>{
  const s=simulator({reserved:8});
  for(const m of [0,2]){
    s.run("state.f='sx';state.m="+m);
    assert.doesNotMatch(s.page(),/Check month \d+ rent/);
  }
  checkMonth(s,5,[158848,7.2,1143705.6],'buy');
  checkMonth(s,6,[140160,9,1261440],'buy');
});

test('the wholesale ledger identifies collection timing and the fleet explanation links to a fresh projection',()=>{
  const s=simulator();
  const ledger=s.run("ledger(E.project(p(),'sx'))");
  assert.match(ledger,/Wholesale rent is collected at the end of the month it is billed/);
  const fold=s.page().split('How can a fully booked fleet have idle GPUs?</summary>')[1].split('</details>')[0];
  assert.match(fold,/rent and power above idle/);
  assert.match(fold,/href="#sim-portfolio">Simulate mixed rentals<\/a>/);
  assert.match(fold,/fresh (forecast|projection)/i);
  assert.match(fold,/load separately/i);
  assert.match(fold,/after concessions/i);
  assert.match(fold,/annual price/i);
  assert.match(fold,/allocated GPU-hour/);
  assert.match(fold,/extra support/i);
});
