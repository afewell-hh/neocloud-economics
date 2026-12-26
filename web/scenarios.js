// Bump the schema when procurement assumptions change independently of the engine.
const scenarioKey = (book,engineId)=>'procurement-v1-'+book.version+'-'+engineId;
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
function evaluateSavedBid(engine,book,values) {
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
  const summary = scenarioModel.procurementSummary(comparison,riskSide,risk,swap);
  const [a,b] = riskSide==='A'?[risk.expected,risk.other]:[risk.other,risk.expected];
  return {summary,a,b};
}

function scenarioBook(storage,key,validate) {
  let raw = storage.getItem(key);
  let items = raw===null?[]:JSON.parse(raw);
  const validName = name=>typeof name==='string' && name.length>0 && name.length<=60 && name.trim()===name;
  if (!Array.isArray(items)) throw Error('Invalid scenario list.');
  const names = new Set(['current inputs']);
  for (const item of items) {
    if (!validName(item.name) || names.has(item.name.toLowerCase())) throw Error('Invalid scenario name.');
    names.add(item.name.toLowerCase());
    validate(item.values);
  }
  function commit(next) {
    if (storage.getItem(key)!==raw) throw Error('Saved scenarios changed in another tab. Reload before saving.');
    const json = JSON.stringify(next);
    storage.setItem(key,json);
    raw = json;
    items = next;
  }
  const taken = name=>items.some(item=>item.name.toLowerCase()===name.toLowerCase());
  function add(name,values) {
    name = name.trim();
    if (!validName(name)) throw Error('Use a name with 1 to 60 characters.');
    if (taken(name) || name.toLowerCase()==='current inputs')
      throw Error('Choose a different name to keep both scenarios.');
    validate(values);
    commit([...items,{name,values:{...values}}]);
    return items.length-1;
  }
  return {
    get items(){return items;},
    add,
    update(index,values) {
      validate(values);
      commit(items.map((item,i)=>i===index?{name:item.name,values:{...values}}:item));
    },
    copy(index) {
      const {name,values} = items[index];
      let n=1,copy;
      do {
        const suffix = ' copy '+n++;
        copy = name.slice(0,60-suffix.length)+suffix;
      } while (taken(copy));
      return add(copy,values);
    },
    remove(index){commit(items.filter((_,i)=>i!==index));}
  };
}

function setupProcurementScenarios(get,update) {
  const panel = get('bidLibrary'), status = get('scenarioStatus');
  const left = get('savedScenario'), right = get('compareScenario'), results = get('scenarioResults');
  const evaluate = values=>evaluateSavedBid(E,B,values);
  let library;
  try {
    library = scenarioBook(localStorage,scenarioKey(B,ENGINE),evaluate);
  } catch {
    status.textContent = 'Browser storage is unavailable or saved inputs could not be read. Existing data was left untouched. You can still edit offers.';
    get('scenarioForm').hidden = true;
    return ()=>{};
  }
  const ids = Object.keys(scenarioFields);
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
  function refresh() {
    if (!panel.open || !library.items.length) return;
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
    results.innerHTML = `
      <strong>${esc(headline)}</strong>
      <p>Each decision shows the leader and its NPV. Negative values miss the target. Once delay is confirmed, compare waiting with a replacement order.</p>
      <table><thead><tr><th>USD</th><th>${esc(first.name)}</th><th>${esc(second.name)}</th></tr></thead><tbody>
        ${line('On schedule',decision(x.summary.schedule),decision(y.summary.schedule))}
        ${line('Expected',decision(x.summary.expected),decision(y.summary.expected))}
        ${line('Delay confirmed',decision(x.summary.confirmed),decision(y.summary.confirmed))}
        ${line('Cash or power failures',funding(x.summary),funding(y.summary))}
        ${['a','b'].map(k=>line(k.toUpperCase()+' expected end cash',usd(x[k].cash),usd(y[k].cash))+
          line(k.toUpperCase()+' expected profit',usd(x[k].profit),usd(y[k].profit))).join('')}
        <tr><th colspan="3">${changes.length?'Changed inputs':'Identical inputs'}</th></tr>
        ${changes.map(id=>line(scenarioFields[id],format(id,first.values[id]),format(id,second.values[id]))).join('')}
      </tbody></table>`;
  }
  function list(index=0) {
    const items = library.items;
    get('scenarioCount').textContent = items.length?'('+items.length+')':'';
    get('scenarioTools').hidden = !items.length;
    left.replaceChildren();
    right.replaceChildren(new Option('Current inputs',''));
    items.forEach(({name},i)=>{
      left.add(new Option(name,i));
      right.add(new Option(name,i));
    });
    left.selectedIndex = index;
    refresh();
  }
  function attempt(action) {
    try {action();}
    catch (err) {
      status.textContent = err instanceof DOMException?'Browser storage could not save the change. Existing saves are unchanged.':err.message;
    }
  }
  get('scenarioForm').onsubmit = event=>{
    event.preventDefault();
    attempt(()=>{
      const name = get('scenarioName');
      list(library.add(name.value,current()));
      name.value = '';
      status.textContent = 'Saved '+left.selectedOptions[0].text+' in this browser.';
    });
  };
  get('copyScenario').onclick = ()=>attempt(()=>{
    const original = left.value;
    list(library.copy(original));
    right.value = original;
    refresh();
    status.textContent = 'Duplicated as '+left.selectedOptions[0].text+'. Load the copy to start editing.';
  });
  get('updateScenario').onclick = ()=>attempt(()=>{
    const index = left.selectedIndex;
    const name = library.items[index].name;
    const values = current();
    evaluate(values);
    if (!confirm('Replace “'+name+'” with the current inputs?')) return;
    library.update(index,values);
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
  get('deleteScenario').onclick = ()=>attempt(()=>{
    const name = library.items[left.value].name;
    if (!confirm('Delete “'+name+'” from this browser?')) return;
    library.remove(Number(left.value));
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
if (typeof module!=='undefined') module.exports = {scenarioKey,scenarioBook,evaluateSavedBid};
