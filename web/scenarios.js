// Only this capacity correction can reuse the preceding edition's inputs.
// Do not alias a future engine, alter old saves, or relabel exported forecasts.
function priorInputKey(key) {
  const edition='-2026-12-21.1-';
  const current=edition+'e235bc3c31c8f8baaa5f4ef6d6f24e51512d48a3f8af18717196e65294fe2180';
  const prior=edition+'5ed20dfc4dfe8343da874d6ec09cdc5b3f31359c8b874dbbe74aa59638f4c9c2';
  return key.endsWith(current)?key.slice(0,-current.length)+prior:null;
}
// Only the active simulator uses this record. Keep the raw source for a
// byte-for-byte comparison, including when a prior edition supplied the inputs.
function simulatorSave(engine,book,key,storage,locks) {
  const previous=priorInputKey(key);
  const initial={v:{},f:null,m:0,kind:'wholesale',d:0};
  let source=key, raw=null, status='saved';
  const read=()=>{
    const current=storage().getItem(key);
    if(current===null && previous) {
      const older=storage().getItem(previous);
      if(older!==null)return {source:previous,raw:older};
    }
    return {source:key,raw:current};
  };
  function valid(record) {
    if(!exactFields(record,Object.keys(initial)))return false;
    const {v,f,m,kind,d}=record;
    if(!v || typeof v!=='object' || Array.isArray(v) ||
       !Number.isInteger(m) || m<0 || m>36 || !Number.isInteger(d) || d>m)return false;
    const params=engine.params(book,v);
    if(f===null)return m===0 && kind==='wholesale' && d===0;
    if(typeof f!=='string' || !Object.hasOwn(engine.fabrics,f))return false;
    if(kind==='wholesale')return d===0;
    if(kind!=='buy' && kind!=='build')return false;
    engine.project(params,f,kind,d); // validates the transition month and lead time
    return true;
  }
  let state=initial;
  try { ({source,raw}=read()); } catch { status='temporary'; }
  if(raw!==null) {
    try {
      const record=JSON.parse(raw);
      if(valid(record))state=record;
      else status='unreadable';
    } catch { status='unreadable'; }
  }
  // Keep a separate snapshot for disclosure even after the first current save.
  // A second record is evidence only. Never merge it into the current record.
  function earlierEdition() {
    if(!previous || status!=='saved')return null;
    const fallback=source===previous;
    let original;
    try { original=fallback?raw:storage().getItem(previous); }
    catch { return null; }
    if(original===null)return null;
    const backup={source:previous,raw:original};
    try {
      const record=fallback?state:JSON.parse(original);
      if(!valid(record))return {backup};
      const p=engine.params(book,record.v);
      // Reproduce only 5ed20dfc's capacity comparison, never its decision.
      const oldDemand=p.nodes*p.power+p.extra;
      const current=engine.itCapacity(p);
      return {backup,oldDemand,oldFits:p.capacity>=oldDemand,current,reserved:p.capacity};
    } catch { return {backup}; }
  }
  const earlier=earlierEdition();
  function check() {
    if(status!=='saved')return;
    try {
      const now=read();
      if(now.source!==source || now.raw!==raw)status='conflict';
    } catch { status='temporary'; }
  }
  async function save(next) {
    if(status==='saved') {
      try {
        // A queued tab can acquire the lock before its storage view catches up.
        // Reject contention instead of letting that tab apply a stale edit.
        await locks().request(key,{ifAvailable:true},lock=>{
          if(!lock){status='conflict';return;}
          check();
          if(status!=='saved')return;
          const value=JSON.stringify(next);
          storage().setItem(key,value);
          source=key;
          raw=value;
        });
      } catch { status='temporary'; }
    }
    return status!=='conflict';
  }
  return {state,save,check,earlier,get status(){return status;},get backup(){return {source,raw};}};
}
// Bump the schema when procurement assumptions change independently of the engine.
const scenarioKey = (book,engineId)=>'procurement-v1-'+book.version+'-'+engineId;
const backupLimit = 16*1024*1024;
function exactFields(value,fields) {
  return value && typeof value==='object' && !Array.isArray(value) &&
    Object.keys(value).length===fields.length && fields.every(k=>Object.hasOwn(value,k));
}
function copyName(name,n) {
  const suffix = ' copy '+n;
  return name.slice(0,60-suffix.length)+suffix;
}
const scenarioFields = {
  bidNetwork:'Network',bidService:'Service',riskSide:'At risk',riskMonths:'Extra months',
  riskChance:'Delay chance (%)',lateCredit:'Credit ($/server)',creditTiming:'Credit paid',
  refundPercent:'Deposit refund (%)'
};
const bidFields = {price:'price ($)',included:'delivery included',freight:'delivery ($)',
  site:'site ($)',support:'support ($/mo)',deposit:'deposit (%)',slip:'delay (mo)'};
for (const side of ['A','B']) for (const [field,label] of Object.entries(bidFields))
  scenarioFields[side+field] = side+' '+label;

const scenarioModel = typeof module==='undefined' ? {compareProcurement,procurementSummary} : require('./procurement');
function savedBidPaths(engine,book,values) {
  const {bidNetwork,bidService,riskSide,riskMonths,riskChance,lateCredit,creditTiming,refundPercent} = values;
  if (typeof bidNetwork!=='string' || !Object.hasOwn(engine.fabrics,bidNetwork) || !['buy','build','wholesale'].includes(bidService) ||
      !['missed','launch'].includes(creditTiming) || !Number.isInteger(lateCredit) ||
      !Number.isInteger(refundPercent) || refundPercent<0 || refundPercent>100)
    throw Error('Check the scenario settings.');
  const bid = side=>{
    const offer = Object.fromEntries(Object.keys(bidFields).map(k=>[k,values[side+k]]));
    if (!Number.isInteger(offer.deposit) || !Number.isInteger(offer.slip) ||
        !Number.isFinite(offer.freight) || offer.freight<0 || Number(offer.freight.toFixed(2))!==offer.freight)
      throw Error('Check the offer and delivery inputs.');
    return offer;
  };
  const comparison = scenarioModel.compareProcurement(engine,book,bidNetwork,bidService,bid('A'),bid('B'));
  const risk = comparison.deliveryRisk(riskSide,riskMonths,riskChance,lateCredit,creditTiming);
  const swap = risk.canSwitch ? risk.switchSupplier(refundPercent) : null;
  return {comparison,risk,swap};
}
function evaluateSavedBid(engine,book,values) {
  const {comparison,risk,swap} = savedBidPaths(engine,book,values);
  const {riskSide} = values;
  const summary = scenarioModel.procurementSummary(comparison,riskSide,risk,swap);
  const [a,b] = riskSide==='A'?[risk.expected,risk.other]:[risk.other,risk.expected];
  return {summary,a,b};
}

function libraryConflict() {
  const error=Error('Cannot confirm the latest library. Check for changes in another tab.');
  error.name='LibraryConflict';
  return error;
}

// A queued lock can arrive before this tab sees the other writer's storage
// event. Reject contention and recheck the exact records inside the lock.
function scenarioLocks() {
  try { return navigator.locks; } catch { return null; }
}
function withScenarioLock(key,write,locks=scenarioLocks()) {
  if (!locks) throw Error('Safe saving is unavailable in this browser. Download your inputs instead.');
  return locks.request(key,{ifAvailable:true},lock=>{
    if (!lock) throw libraryConflict();
    return write();
  });
}

function scenarioBook(storage,key,validate,fields=Object.keys(scenarioFields),guard=withScenarioLock) {
  let raw = storage.getItem(key);
  const priorKey=priorInputKey(key);
  const fallback=raw===null && priorKey?storage.getItem(priorKey):null;
  let items = JSON.parse(raw??fallback??'[]');
  const validName = name=>typeof name==='string' && name.length>0 && name.length<=60 && name.trim()===name;
  if (!Array.isArray(items)) throw Error('Invalid scenario list.');
  const names = new Set(['current inputs']);
  for (const item of items) {
    if (!validName(item.name) || names.has(item.name.toLowerCase())) throw Error('Invalid scenario name.');
    names.add(item.name.toLowerCase());
    validate(item.values);
  }
  function checkCurrent() {
    if (storage.getItem(key)!==raw || (raw===null && priorKey && storage.getItem(priorKey)!==fallback)) throw libraryConflict();
  }
  function commit(next,result) {
    const expected=raw;
    const json=JSON.stringify(next);
    return guard(key,()=>{
      if (raw!==expected) throw libraryConflict();
      checkCurrent();
      storage.setItem(key,json);
      if (storage.getItem(key)!==json) throw libraryConflict();
      raw=json;
      items=next;
      return result;
    });
  }
  function localCopy(index) {
    const selected=index===undefined?items:[items[index]];
    if (!selected.length || !selected[0]) throw Error('Save a scenario first.');
    return {format:key,scenarios:selected.map(({name,values})=>({name,values:{...values}}))};
  }
  const taken = name=>items.some(item=>item.name.toLowerCase()===name.toLowerCase());
  function add(name,values) {
    name = name.trim();
    if (!validName(name)) throw Error('Use a name with 1 to 60 characters.');
    if (taken(name) || name.toLowerCase()==='current inputs')
      throw Error('Choose a different name to keep both scenarios.');
    validate(values);
    return commit([...items,{name,values:{...values}}],items.length);
  }
  return {
    get items(){return items;},
    add,checkCurrent,localCopy,
    update(index,values) {
      validate(values);
      return commit(items.map((item,i)=>i===index?{name:item.name,values:{...values}}:item));
    },
    copy(index) {
      const {name,values} = items[index];
      let n=1,copy;
      do { copy = copyName(name,n++); } while (taken(copy));
      return add(copy,values);
    },
    backup(index) {
      checkCurrent();
      return localCopy(index);
    },
    restore(text,approve) {
      checkCurrent();
      let file;
      try { file = JSON.parse(text); }
      catch { throw Error('Choose a valid JSON scenario backup.'); }
      if (!exactFields(file,['format','scenarios']) || (file.format!==key && (!priorKey || file.format!==priorKey)) ||
          !Array.isArray(file.scenarios) || !file.scenarios.length)
        throw Error('Choose a nonempty backup from this edition and model for the current study.');
      const existing = new Map(items.map(item=>[item.name.toLowerCase(),item.values]));
      const pending = [];
      let renamed = 0;
      for (const item of file.scenarios) {
        if (!exactFields(item,['name','values']) || !validName(item.name) ||
            item.name.toLowerCase()==='current inputs' || !exactFields(item.values,fields))
          throw Error('A saved name or input list is invalid. Nothing was imported.');
        validate(item.values);
        let name = item.name, n = 1;
        while (existing.has(name.toLowerCase())) {
          const prior = existing.get(name.toLowerCase());
          if (fields.every(k=>prior[k]===item.values[k])) break;
          name = copyName(item.name,n++);
        }
        if (existing.has(name.toLowerCase())) continue;
        if (name!==item.name) renamed++;
        pending.push({name,values:item.values});
        existing.set(name.toLowerCase(),item.values);
      }
      const added = pending.length, skipped = file.scenarios.length-added;
      if (!added) return {added,skipped,renamed};
      if (!approve({added,skipped,renamed})) return null;
      // One storage write only after the entire file validates.
      const index = items.length;
      return commit([...items,...pending],{added,skipped,renamed,index});
    },
    remove(index){return commit(items.filter((_,i)=>i!==index));}
  };
}

function printScenarioReport(report,status) {
  // Some browsers return from print() before preview has rendered.
  const clean = ()=>{
    report.remove();
    window.removeEventListener('afterprint',clean);
    window.removeEventListener('hashchange',clean);
    window.removeEventListener('pointerdown',clean);
    window.removeEventListener('keydown',clean);
  };
  document.body.append(report);
  window.addEventListener('afterprint',clean);
  window.addEventListener('hashchange',clean);
  window.addEventListener('pointerdown',clean);
  window.addEventListener('keydown',clean);
  try { window.print(); } catch {
    clean();
    status.textContent = 'Print preview could not open in this browser.';
  }
}

// Check only mounted libraries and replays, including restored browser pages.
if (typeof window!=='undefined') {
  const refreshLibraries=()=>document.querySelectorAll('[data-library-check]').forEach(el=>el.checkLibrary());
  window.addEventListener('storage',refreshLibraries);
  window.addEventListener('pageshow',refreshLibraries);
}

function libraryActions(panel,status,library,draft) {
  const notice=document.createElement('div');
  notice.className='warn';
  notice.setAttribute('role','alert');
  notice.hidden=true;
  panel.querySelector('summary').after(notice);
  const show=message=>{
    notice.hidden=false;
    notice.textContent=message+' Keep a local copy before reloading. Import it into the same study and edition to recover inputs.';
    const actions=document.createElement('div');
    actions.className='actions';
    function offer(label,read,file) {
      const button=document.createElement('button');
      button.type='button';
      button.className='alt';
      button.textContent=label;
      button.onclick=()=>{
        try { download(read(),file+'-'+B.version); }
        catch (err) { status.textContent=err.message; }
      };
      actions.append(button);
    }
    if (library?.items.length) offer('Download this tab’s library',()=>library.localCopy(),'library-copy');
    offer('Download current inputs',draft,'scenario-inputs');
    notice.append(actions);
  };
  if (!library) {
    show('The saved library could not be read. Existing data was left untouched.');
    return;
  }
  panel.dataset.libraryCheck='';
  panel.checkLibrary=()=>{
    try { library.checkCurrent(); }
    catch {
      status.textContent='';
      show('The list in this tab may be outdated. It shows local copies only.');
    }
  };
  if (!scenarioLocks()) show('Safe saving is unavailable in this browser.');
  return async action=>{
    try { await action(); }
    catch (err) {
      if (err instanceof DOMException) {
        status.textContent=err.name==='QuotaExceededError'?'Storage is full. The change was not saved.':'The browser could not complete this operation.';
        show('Check the latest saved list before trying again.');
      } else {
        if (err.name==='LibraryConflict') show('The list in this tab may be outdated. It shows local copies only.');
        status.textContent=err.message;
      }
    }
  };
}

function scenarioDraft(key,name,values,validate) {
  if (!values) throw Error('Correct the inputs before downloading.');
  validate(values);
  const label=name.trim();
  return {format:key,scenarios:[{name:label && label.toLowerCase()!=='current inputs'?label:'Recovered inputs',values}]};
}

function bindScenarioImport(picker,panel,status,library,list,attempt) {
  picker.onchange = async ()=>{
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    if (file.size>backupLimit) {
      status.textContent = 'Choose a JSON file up to 16 MiB.';
      return;
    }
    let text;
    try { text = await file.text(); }
    catch { status.textContent = 'Could not read this file. Nothing was imported.'; return; }
    if (!panel.isConnected) return;
    await attempt(async()=>{
      const result = await library.restore(text,({added,renamed,skipped})=>confirm(
        'Import '+added+' saved scenario(s)? '+renamed+' will get new names and '+skipped+
        ' identical entries will be skipped. Existing saves and current inputs stay unchanged.'));
      if (!result) {
        status.textContent = 'Import cancelled.';
      } else if (!result.added) {
        status.textContent = 'All scenarios in this file are already saved.';
      } else {
        list(result.index);
        status.textContent = 'Imported '+result.added+'. Renamed '+result.renamed+'. Skipped '+result.skipped+'. Current inputs are unchanged.';
      }
    });
  };
}

function setupProcurementScenarios(get,update) {
  const panel = get('bidLibrary'), status = get('scenarioStatus');
  const left = get('savedScenario'), right = get('compareScenario'), results = get('scenarioResults');
  const evaluate = values=>evaluateSavedBid(E,B,values);
  const ids = Object.keys(scenarioFields);
  const key=scenarioKey(B,ENGINE);
  const draft=()=>scenarioDraft(key,get('scenarioName').value,current(),evaluate);
  let library;
  try {
    library = scenarioBook(localStorage,key,evaluate);
  } catch {
    libraryActions(panel,status,null,draft);
    get('scenarioForm').hidden = true;
    get('scenarioFiles').hidden = true;
    return ()=>{};
  }
  function current() {
    return Object.fromEntries(ids.map(id=>{
      const el = get(id);
      // Preserve the separate freight quote even when delivery is included.
      const value = el.type==='checkbox'?el.checked:el.tagName==='SELECT'?el.value:
        el.disabled && el.dataset.separate ? Number(el.dataset.separate) : el.valueAsNumber;
      return [id,value];
    }));
  }
  let loaded = current();
  const matches = (a,b)=>ids.every(id=>a[id]===b[id]);
  const labels = {wholesale:'Wholesale',build:'Build',buy:'License',missed:'First missed rent',launch:'Actual first rent'};
  function format(id,value) {
    if (id==='bidNetwork') return E.fabrics[value].name;
    if (typeof value==='boolean') return value?'Yes':'No';
    if (typeof value==='number') return fmt(value,Number.isInteger(value)?0:2);
    return labels[value] || value;
  }
  function refresh(print=false) {
    if (!panel.open || !library.items.length) return;
    get('printCases').disabled = true;
    const first = library.items[left.value], second = library.items[right.value] || {name:'Current inputs',values:current()};
    let x,y;
    try {
      x = evaluate(first.values);
      y = evaluate(second.values);
    } catch (err) {
      results.textContent = 'Cannot compare yet. '+err.message;
      return;
    }
    const line = (label,a,b)=>'<tr><th scope="row">'+esc(label)+'</th><td>'+esc(a)+'</td><td>'+esc(b)+'</td></tr>';
    const decision = d=>d?(d.winner || 'Tie')+' · '+usd(d.best).replace('−','−\u2060'):'Unavailable';
    const funding = s=>s.failures.map(f=>f.label).join(', ') || 'None';
    const changes = ids.filter(id=>first.values[id]!==second.values[id]);
    const delta = y.summary.expected.best-x.summary.expected.best;
    const headline = Math.abs(delta)<0.005?'Best expected NPVs tie to the cent.':
      'Best expected NPV is '+usd(Math.abs(delta),Math.abs(delta)<100?2:0)+' higher for '+(delta>0?second.name:first.name)+'.';
    const decisions = `
      <strong>${esc(headline)}</strong>
      <p>Each decision shows the leader and its NPV. Negative values miss the target. Once the delay is confirmed, compare waiting with a replacement order. Saved rankings exclude the cost of covering signed rental starts and any credits owed to customers.</p>
      <table><thead><tr><th>USD</th><th>${esc(first.name)}</th><th>${esc(second.name)}</th></tr></thead><tbody>
        ${line('On schedule',decision(x.summary.schedule),decision(y.summary.schedule))}
        ${line('Expected',decision(x.summary.expected),decision(y.summary.expected))}
        ${line('Delay confirmed',decision(x.summary.confirmed),decision(y.summary.confirmed))}
        ${line('Cash or IT capacity failures',funding(x.summary),funding(y.summary))}
        ${['a','b'].map(k=>line(k.toUpperCase()+' expected end cash',usd(x[k].cash),usd(y[k].cash))+
          line(k.toUpperCase()+' expected profit',usd(x[k].profit),usd(y[k].profit))).join('')}
        ${line('A expected NPV',usd(x.a.npv),usd(y.a.npv))}
        ${line('B expected NPV',usd(x.b.npv),usd(y.b.npv))}
      </tbody></table>`;
    const assumptions = fields=>fields.map(id=>line(scenarioFields[id],
      format(id,first.values[id]),format(id,second.values[id]))).join('');
    results.innerHTML = decisions+`<table><tbody>
      <tr><th colspan="3">${changes.length?'Changed inputs':'Identical inputs'}</th></tr>
      ${assumptions(changes)}</tbody></table>`;
    get('printCases').disabled = false;
    if (print===true) {
      const report = document.createElement('article');
      report.id = 'scenarioReport';
      const edition = `NeoCloud Economics · Edition ${esc(B.version)} · ${E.months} months · USD`;
      const printed = (values,id)=>id.endsWith('freight') && values[id[0]+'included']
        ? 'Included' : format(id,values[id]);
      const inputs = ids.map(id=>{
        const a = printed(first.values,id), b = printed(second.values,id);
        return line((a===b?'':'* ')+scenarioFields[id],a,b);
      }).join('');
      report.innerHTML = `<section>
        <div class="label">${edition}</div>
        <h1>Procurement decision report</h1>
        ${decisions}
        <h2>How to read the results</h2>
        <p>${catalogCapacity()}</p>
        <p>Hypothetical offers for ${E.params(B).nodes} servers. Project NPV discounts cash at ${E.params(B).hurdle}% effective annual. Expected values weight the planned and late outcomes without automatic cancellation. Profit is pre-tax.</p>
        <p>The confirmed case assumes the delay is known before the month 1 balance is due. Only waiting earns the late credit. Switching assumes an immediate refund and a replacement order. Check funding separately before acting on a higher NPV.</p>
        <p>Educational scenarios only. Prices, delay probabilities and contract terms are unverified.</p>
      </section><section>
        <div class="label">${edition}</div>
        <h1>Scenario inputs</h1>
        <p>An asterisk marks a difference. Offer amounts are per server. Extra months apply only in the late case. The deposit refund is a share of the original server payment.</p>
        <table><thead><tr><th>Input</th><th>${esc(first.name)}</th><th>${esc(second.name)}</th></tr></thead>
        <tbody>${inputs}</tbody></table>
        <p>Model SHA-256 · ${esc(ENGINE)}</p>
      </section>`;
      printScenarioReport(report,status);
    }
  }
  function list(index=0) {
    const items = library.items;
    get('scenarioCount').textContent = items.length?'('+items.length+')':'';
    get('scenarioTools').hidden = !items.length;
    get('backupCases').disabled = !items.length;
    left.replaceChildren();
    right.replaceChildren(new Option('Current inputs',''));
    items.forEach(({name},i)=>{
      left.add(new Option(name,i));
      right.add(new Option(name,i));
    });
    left.selectedIndex = index;
    refresh();
  }
  const attempt=libraryActions(panel,status,library,draft);
  get('printCases').onclick = ()=>refresh(true);
  get('runSupplier').onclick = ()=>attempt(()=>openSupplierReplay(library,left.selectedIndex));
  get('backupCases').onclick = ()=>attempt(()=>download(library.backup(),'procurement-library-'+B.version));
  get('exportCase').onclick = ()=>attempt(()=>download(library.backup(left.selectedIndex),'procurement-scenario-'+B.version));
  const picker = get('scenarioFile');
  get('importCases').onclick = ()=>picker.click();
  bindScenarioImport(picker,panel,status,library,list,attempt);
  get('scenarioForm').onsubmit = event=>{
    event.preventDefault();
    attempt(async()=>{
      const name = get('scenarioName');
      const label=name.value;
      list(await library.add(label,current()));
      if (name.value===label) name.value = '';
      status.textContent = 'Saved '+left.selectedOptions[0].text+' in this browser.';
    });
  };
  get('copyScenario').onclick = ()=>attempt(async()=>{
    const original = left.value;
    list(await library.copy(original));
    right.value = original;
    refresh();
    status.textContent = 'Duplicated as '+left.selectedOptions[0].text+'. Load the copy to start editing.';
  });
  get('updateScenario').onclick = ()=>attempt(async()=>{
    const index = left.selectedIndex;
    const name = library.items[index].name;
    const values = current();
    evaluate(values);
    if (!confirm('Replace “'+name+'” with the current inputs?')) return;
    await library.update(index,values);
    refresh();
    status.textContent = 'Updated '+name+'.';
  });
  get('openScenario').onclick = ()=>attempt(()=>{
    const {name,values} = library.items[left.value];
    const edits = current();
    if (!matches(edits,loaded) && !matches(edits,values) && !library.items.some(item=>matches(item.values,edits)) &&
        !confirm('Discard unsaved inputs and load “'+name+'”?')) return;
    for (const id of ids) {
      const el = get(id);
      if (el.type==='checkbox') el.checked = values[id];
      else {
        // Let update() capture the restored quote before zeroing included delivery.
        if (id.endsWith('freight')) el.disabled = false;
        el.value = values[id];
      }
    }
    right.value = '';
    update();
    loaded = current();
    status.textContent = 'Loaded '+name+'. Comparing with current inputs. Edits stay separate until you save or update.';
  });
  get('deleteScenario').onclick = ()=>attempt(async()=>{
    const name = library.items[left.value].name;
    if (!confirm('Delete “'+name+'” from this browser?')) return;
    await library.remove(Number(left.value));
    list();
    status.textContent = 'Deleted '+name+'. Current inputs are unchanged.';
  });
  left.onchange = right.onchange = ()=>{
    status.textContent = '';
    if (left.value===right.value) {
      right.value = '';
      status.textContent = 'You selected the same scenario twice. Comparing with current inputs instead.';
    }
    refresh();
  };
  panel.ontoggle = refresh;
  list();
  return refresh;
}
if (typeof module!=='undefined') module.exports = {withScenarioLock,scenarioDraft,simulatorSave,priorInputKey,scenarioKey,scenarioBook,evaluateSavedBid,savedBidPaths};
