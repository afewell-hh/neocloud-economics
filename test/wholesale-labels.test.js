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
