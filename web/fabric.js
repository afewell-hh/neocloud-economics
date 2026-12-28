// Standalone, unsaved budget comparison. Both offers use the very same
// 12-switch Ethernet model. Names and sourcing labels never select prices.
const FabricQuotes=(()=>{
  const tiers={host:'Server to leaf',spine:'Leaf to spine'};
  const groups=256;
  const mediaTypes={mm:'Multimode fiber',sm:'Single-mode fiber',copper:'Copper assembly'};
  const policies={unknown:'Unspecified',original:'Original',other:'Third party',mixed:'Mixed'};
  const route=(tier,count=groups,type='mm',length='',end1='',end2='',cable='')=>
    ({tier,count,type,length,end1,end2,cable});

  function example(preset,p) {
    if(!['equal','catalog','mixed','blank'].includes(preset))throw Error('Unknown example');
    return ['sx','oc'].map((key,i)=>{
      const catalog=preset==='catalog',blank=preset==='blank',mixed=preset==='mixed'&&i===1;
      return {
        name:catalog?(i?'OCP whitebox':'Spectrum-X'):'',
        unit:blank?'':catalog?p[key]:60000,discount:mixed?10:0,
        license:blank?'':mixed?6000:0,spares:blank?'':mixed?8000:0,
        support:blank?'':mixed?14000:p[key+'Run'],monthly:blank?'':0,
        delay:blank?'':p[key+'Delay'],policy:'unknown',
        mode:mixed?'routes':'bundle',bundle:blank?'':p.etherMedia,optics:mixed?10:0,
        routes:mixed?[
          route('host',80,'copper',2,'','',300),
          route('host',176,'mm',20,500,500,50),
          route('spine',256,'sm',80,500,500,50)
        ]:[route('host'),route('spine')]
      };
    });
  }

  function number(x,label,max=1e9,step=0.01,min=0){
    if(!Number.isFinite(x)||x<min||x>max||Math.abs(x/step-Math.round(x/step))>1e-5)
      throw Error('Check '+label+'.');
    return x;
  }

  function media(v){
    if(v.mode==='bundle')return {total:number(v.bundle,'bundled media')};
    if(v.mode!=='routes')throw Error('Select a media method.');
    const multiplier=1-number(v.optics,'module discount',100)/100;
    const assigned={host:0,spine:0};
    let modules=0,fiber=0,copper=0,hostEnds=0,switchEnds=0,assemblies=0;
    for(const r of v.routes){
      if(!Object.hasOwn(tiers,r.tier)||!Object.hasOwn(mediaTypes,r.type))throw Error('Check route type.');
      const t=tiers[r.tier];
      const n=number(r.count,t+' group count',groups,1,1);
      assigned[r.tier]+=n;
      number(r.length,t+' route length',100000,0.01,0.01);
      if(r.type==='copper'){
        assemblies+=n;
        copper+=n*number(r.cable,t+' assembly price');
      }else{
        hostEnds+=r.tier==='host'?n:0;
        switchEnds+=r.tier==='host'?n:2*n;
        modules+=n*(number(r.end1,t+' first end')+number(r.end2,t+' second end'))*multiplier;
        fiber+=2*n*number(r.cable,t+' fiber price');
      }
    }
    for(const t of Object.keys(tiers))if(assigned[t]!==groups)
      throw Error(tiers[t]+' needs 256 groups. Currently '+assigned[t]+'.');
    return {total:modules+fiber+copper,modules,fiber,copper,hostEnds,switchEnds,assemblies};
  }

  function evaluate(engine,book,v){
    const unit=number(v.unit,'switch price')*(1-number(v.discount,'switch discount',100)/100);
    const parts=media(v);
    const license=number(v.license,'upfront software'),spares=number(v.spares,'spares and patching');
    const support=number(v.support,'monthly support'),monthly=number(v.monthly,'monthly software');
    const delay=number(v.delay,'commissioning months',12,1);
    // Upfront software and spares share the model's non-resold capital treatment.
    const params=engine.params(book,{sx:unit,sxDelay:delay,sxRun:support+monthly,
      etherMedia:parts.total,fit:engine.params(book).fit+license+spares});
    const project=engine.project(params,'sx');
    const switches=project.q.switches,upfront=switches+parts.total+license+spares;
    const operating=(monthly+support)*engine.months;
    return {switches,parts,license,spares,support,monthly,upfront,operating,
      total:upfront+operating,delay,project};
  }

  function show(){
    const base=E.params(B);
    let quotes=example('equal',base),source='Equal starting prices';
    const el=id=>root.querySelector('#'+id);
    root.innerHTML=`<div id="fq">
      <div class="head">
        <div class="line"><span class="label">32 nodes · dual-plane Ethernet · USD</span><a href="#sim">Back to simulator →</a></div>
        <h1>Compare Ethernet quotes</h1>
        <p>What changes when you price the same 12-switch fabric two ways? Start with equal offers, then vary one cost at a time. Changes stay here until you leave.</p>
      </div>
      <div class="actions" id="fqExamples">
        <button data-example="equal">Reset to equal prices</button>
        <button class="alt" data-example="catalog">Catalog prices</button>
        <button class="alt" data-example="mixed">Mixed cabling example</button>
        <button class="alt" data-example="blank">Blank quotes</button>
      </div>
      <small>Examples replace both offers. Prices are illustrative. Use non-sensitive figures only.</small>
      <section id="fqResult" aria-live="polite" aria-atomic="true"></section>
      <details id="fqBreakdown"><summary>Compare line items, cash, profit and NPV</summary><div id="fqDetail"></div></details>
      <p class="sub">Hedgehog sponsors NeoCloud Economics. Its estimates inform both catalog switch prices. The equal and mixed examples use invented switch prices.
        <a href="https://github.com/afewell-hh/neocloud-economics/blob/7ee89166f47fc56a60525d036e2f006717975810/docs/research/catalog-evidence.md">Check the price assumptions</a>.</p>
      <div class="line"><h2>Build your offers</h2><button class="alt" id="fqSwap">Swap A and B</button></div>
      <p>Enter a quoted unit price before any extra discount. Use 0 for costs already included. Leave unknown prices blank. Names and sourcing labels never set prices.</p>
      <button class="alt" id="fqMatch">Use A’s switch price and discount for B</button>
      <div id="fqOffers"></div>
      <div class="line"><button id="fqReview">Review comparison ↑</button><small>Unsaved · no changes to your company</small></div>
      ${fold('What counts as one route group?',`<p>Budget 256 groups from servers to leaves and 256 between leaves and spines, across both planes. One fiber group pairs two twin-port modules with two 400G fiber runs. The server tier uses a host and a leaf module. The spine tier uses a leaf and a spine module. Fully optical, that is 256 host and 768 switch modules.</p>
        <p>For copper, price all assemblies needed to replace a whole group once. Include any breakout in that price. Split groups by medium and length. Length documents your quoted reach and never selects a price. Check actual ports, plane separation, supported reach, cooling and firmware. These totals cannot validate a wiring plan.</p>
        <p>The <a href="https://docs.nvidia.com/reference-architectures/hgx-ai-factory/network-logical-architecture">reference design</a> has an ambiguous uplink label. We use its aggregate module counts. <a href="https://github.com/afewell-hh/neocloud-economics/blob/73029345b6f7875d1550198a6cd30a66d466358c/docs/research/ethernet-media.md">See counts and sourcing limits</a>.</p>`)}
      ${fold('How does this affect the project?',`<p>Both offers use the same wholesale project and 12-switch Ethernet design from snapshot ${esc(B.version)}. Compute fabric costs include purchase, media, spares and upfront software at order, plus 36 month-end payments for support and recurring software. The same other network, storage and fleet costs enter both projects. All network capital is depreciated without resale.</p>
        <p>Monthly support is for the entire network, separate from per-server support in procurement or managed customer software. Commissioning delays sales within the fixed 36 months. Project NPV discounts unlevered flows at ${fmt(base.hurdle)}% effective annual. A higher NPV can still be negative. Check funding and technical fit before use.</p>
        <p>This tool starts from catalog terms independently of simulator edits. The simulator and stress tests retain a shared ${usd(base.etherMedia)} Ethernet media allowance by default. It can fall short for all-optical routes. Quotes here never transfer to those tools or exports.</p>`)}
    </div>`;

    const field=(obj,key,label,max=1e9,step=0.01,min=0)=>`<label>${label}
      <input type="number" name="${key}" min="${min}" max="${max}" step="${step}" required placeholder="Unknown" value="${obj[key]}" autocomplete="off"></label>`;
    const select=(obj,key,label,options)=>`<label>${label}<select name="${key}">${Object.entries(options).map(([id,title])=>
      `<option value="${id}" ${obj[key]===id?'selected':''}>${title}</option>`).join('')}</select></label>`;
    const letter=i=>i?'B':'A';
    function routeForm(r,j){
      const copper=r.type==='copper';
      return `<fieldset data-route="${j}"><legend>${tiers[r.tier]} · route ${j+1}</legend>
        ${select(r,'type','Medium',mediaTypes)}
        <div class="fqGrid">
          ${field(r,'count','Groups',256,1,1)+field(r,'length','Length (m)',100000,.01,.01)}
          ${copper?'':field(r,'end1',r.tier==='host'?'Host module ($)':'Leaf module ($)')+
            field(r,'end2',r.tier==='host'?'Leaf module ($)':'Spine module ($)')}
        </div>
        ${field(r,'cable',copper?'Complete copper group ($)':'Fiber cable ($ per run, two per group)')}
        <button type="button" class="link" data-remove="${j}">Remove route ${j+1}</button>
      </fieldset>`;
    }
    function editor(v,i){
      return `<section class="card" data-side="${i}" aria-label="Offer ${letter(i)}">
        <div class="line"><h2>Offer ${letter(i)}</h2><button class="link" data-copy="${i}">Overwrite ${letter(1-i)} with ${letter(i)}</button></div>
        <label>Manufacturer or quote name (optional)<input name="name" maxlength="50" value="${esc(v.name)}" autocomplete="off" placeholder="Offer ${letter(i)}"></label>
        <div class="fqGrid">
          ${field(v,'unit','Price per switch ($)')+field(v,'discount','Switch discount (%)',100)}
          ${field(v,'support','Support & labor ($/mo)')+field(v,'monthly','Software ($/mo)')}
          ${field(v,'license','Software upfront ($)')+field(v,'delay','Months to launch',12,1)}
        </div>
        <h3>Compute links</h3>
        <div class="fqGrid">${select(v,'mode','Pricing method',{bundle:'Bundle',routes:'By route'})+
          select(v,'policy','Optics sourcing',policies)}</div>
        ${v.mode==='bundle'?field(v,'bundle','All modules and cables ($ per cluster)'):
          `${field(v,'optics','Module discount (%) · excludes cables',100)}
          <small>Two modules and two fiber runs per group, or one complete copper group. Enter unit prices at the quoted length.</small>
          ${Object.entries(tiers).map(([t,label])=>`<div class="fqTier">
            <h3>${label}</h3><small data-count="${t}"></small>
            ${v.routes.map((r,j)=>r.tier===t?routeForm(r,j):'').join('')}
            <button class="alt" data-add="${t}">+ Add ${label.toLowerCase()} route</button></div>`).join('')}`}
        ${field(v,'spares','Extra spares & patching ($ upfront)')}
        <div class="fqSubtotal" aria-live="polite"></div>
      </section>`;
    }
    function draw(){
      el('fqOffers').innerHTML=quotes.map(editor).join('');
      update();
    }
    const cash=x=>usd(Math.abs(x)<.005?0:x,Math.abs(x-Math.round(x))<.005?0:2);
    function update(){
      const results=quotes.map((v,i)=>{
        const panel=el('fqOffers').children[i];
        panel.querySelectorAll('[data-count]').forEach(tag=>{
          const assigned=v.routes.filter(r=>r.tier===tag.dataset.count).reduce((n,r)=>n+Number(r.count),0);
          tag.textContent=assigned+' / 256 groups · '+(assigned===groups?'complete':assigned>groups?'over budgeted count':'incomplete');
        });
        const status=panel.querySelector('.fqSubtotal');
        try{
          const result=evaluate(E,B,v);
          const m=result.parts;
          status.innerHTML=row('Upfront network cost',cash(result.upfront))+
            row('36-month network cost',cash(result.total))+
            (v.mode==='routes'?`<small>${m.hostEnds} host modules · ${m.switchEnds} switch modules · ${m.assemblies} copper groups</small>`+
              row('Modules after discount',cash(m.modules))+row('Fiber cables',cash(m.fiber))+row('Copper',cash(m.copper)):'');
          return result;
        }catch(error){
          status.textContent=error.message;
          return null;
        }
      });
      const detail=el('fqDetail'),summary=el('fqResult');
      const note=`<div class="label">${source} · 36 months</div>`;
      el('fqBreakdown').hidden=results.includes(null);
      if(results.includes(null)){
        summary.innerHTML=note+`<h2>Complete offer ${results[0]?'B':results[1]?'A':'A and B'}</h2><p>Fill the missing costs and check route counts below. No ranking until both offers are complete.</p>`;
        detail.innerHTML='';
        return;
      }
      const [a,b]=results;
      const label=i=>letter(i)+(quotes[i].name?' · '+esc(quotes[i].name):'');
      const categories=['Switches','Media','Spares & upfront software','36 months of operations'];
      const delta=b.total-a.total,net=b.project.npv-a.project.npv;
      const max=Math.max(a.total,b.total,1);
      const gap=Math.abs(delta)<.005?'Equal network costs':`Offer ${delta>0?'A':'B'} costs ${cash(Math.abs(delta))} less`;
      summary.innerHTML=note+`<h2>${gap}</h2>
        ${results.map((x,i)=>`<div class="line"><b>${label(i)}</b><b>${cash(x.total)}</b></div>
          <div class="fqTrack" aria-hidden="true">${[x.switches,x.parts.total,x.spares+x.license,x.operating].map((value,j)=>
            `<span class="fqC${j}" style="width:${value/max*100}%"></span>`).join('')}</div>`).join('')}
        <div class="fqLegend">${categories.map((c,i)=>`<span><i class="fqC${i}"></i>${c}</span>`).join('')}</div>
        <p>${Math.abs(net)<.005?'Equal wholesale project NPV':`Offer ${net>0?'B':'A'} has ${cash(Math.abs(net))} higher wholesale project NPV`}. ${a.project.npv<0&&b.project.npv<0?'Both projects miss the return target.':''}
        ${results.map((r,i)=>r.project.feasible?'':'Offer '+letter(i)+' has a funding or capacity gap.').join(' ')}</p>`;
      const metrics=[
        ['Switches',x=>x.switches],['Media',x=>x.parts.total],['Spares & patching',x=>x.spares],
        ['Upfront software',x=>x.license],['Network at order',x=>x.upfront],
        ['Support & labor / month',x=>x.support],['Software / month',x=>x.monthly],
        ['Network over 36 months',x=>x.total],['Project ending cash',x=>x.project.cash],
        ['Project pre-tax profit',x=>x.project.profit],['Project NPV',x=>x.project.npv]
      ];
      detail.innerHTML=`<div class="scroll" role="region" tabindex="0" aria-label="Offer amounts and differences">
        <table><caption>Network costs and whole-project results · USD</caption>
        <thead><tr><th scope="col">Measure</th><th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th></tr></thead>
        <tbody>${metrics.map(([title,get])=>`<tr><th scope="row">${title}</th><td>${cash(get(a))}</td><td>${cash(get(b))}</td><td>${cash(get(b)-get(a))}</td></tr>`).join('')}</tbody></table></div>
        <small>First sales in month ${a.delay+1} for A and month ${b.delay+1} for B. Network cost is undiscounted. Lower costs help, but later sales can reverse the project ranking.</small>`;
    }

    let edited=false;
    function markEdited(){
      if(!edited)source+=' · edited';
      edited=true;
    }
    function change(e){
      const input=e.target;
      if(!input.name)return;
      const v=quotes[input.closest('[data-side]').dataset.side];
      const routeTag=input.closest('[data-route]');
      const obj=routeTag?v.routes[routeTag.dataset.route]:v;
      markEdited();
      if(input.type==='number'){
        obj[input.name]=input.value===''?'':input.valueAsNumber;
        input.setAttribute('aria-invalid',String(!input.validity.valid));
      }else obj[input.name]=input.value;
      if(input.name==='mode'||input.name==='type'){
        if(input.name==='type')Object.assign(obj,{length:'',end1:'',end2:'',cable:''});
        const index=[...el('fqOffers').querySelectorAll('[name="'+input.name+'"]')].indexOf(input);
        draw();
        el('fqOffers').querySelectorAll('[name="'+input.name+'"]')[index].focus();
      }else update();
    }
    el('fqOffers').oninput=e=>{if(e.target.tagName==='INPUT')change(e);};
    el('fqOffers').onchange=e=>{if(e.target.tagName==='SELECT')change(e);};
    el('fqOffers').onclick=e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      const i=Number(btn.closest('[data-side]').dataset.side);
      const v=quotes[i],d=btn.dataset;
      let focus;
      if(d.copy!=null){
        quotes[1-i]=structuredClone(v);
        focus='[data-copy]';
      }else if(d.add){
        v.routes.push(route(d.add,''));
        focus='[data-route="'+(v.routes.length-1)+'"] [name="count"]';
      }else if(d.remove!=null){
        const [removed]=v.routes.splice(Number(d.remove),1);
        focus='[data-add="'+removed.tier+'"]';
      }else return;
      markEdited();
      draw();
      el('fqOffers').children[i].querySelector(focus).focus();
    };
    el('fqExamples').onclick=e=>{
      const btn=e.target.closest('[data-example]');
      if(!btn)return;
      const preset=btn.dataset.example;
      source=preset==='equal'?'Equal starting prices':btn.textContent;
      edited=false;
      quotes=example(preset,base);
      draw();
    };
    el('fqMatch').onclick=()=>{
      quotes[1].unit=quotes[0].unit;
      quotes[1].discount=quotes[0].discount;
      markEdited();
      draw();
    };
    el('fqSwap').onclick=()=>{quotes.reverse();markEdited();draw();};
    el('fqReview').onclick=()=>{
      el('fqResult').tabIndex=-1;
      el('fqResult').focus();
      el('fqResult').scrollIntoView();
    };
    draw();
  }
  return {example,media,evaluate,show};
})();
if(typeof module!=='undefined')module.exports=FabricQuotes;
