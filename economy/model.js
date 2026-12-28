// Monthly project model. All values in nominal USD, retained at full precision.
const Economics = (() => {
  const months=36, hours=8760/12;
  const fabrics={
    sx:{name:'Spectrum-X',count:12,design:'8 leaf + 4 spine · 64 × 800G',note:'Dual-plane Ethernet. NVIDIA’s 32-node compute design. Each GPU has 400G to each plane.'},
    ib:{name:'InfiniBand',count:6,design:'4 leaf + 2 spine · 144 × 800G',note:'Illustrative XDR port budget. Each leaf serves 64 endpoints plus 64 uplinks. Each spine terminates 128 links. Confirm rails, adapter modes and optics.'},
    oc:{name:'OCP whitebox',count:12,design:'8 leaf + 4 spine · 64 × 800G',note:'Open Compute Project aligned Ethernet scenario with matched port capacity. Validate the software, qualification and support agreement.'}
  };
  function params(book,changes={}){
    const p={};
    for(const x of book.inputs){
      const n=Object.hasOwn(changes,x.id)?changes[x.id]:x.value;
      if(!Number.isFinite(n)||n<x.min||n>x.max||(['people','months','nodes','GPUs'].includes(x.unit)&&!Number.isInteger(n)))throw Error('Check '+x.label);
      p[x.id]=n;
    }
    if(Object.keys(changes).some(k=>!Object.hasOwn(p,k)))throw Error('Unknown input');
    return p;
  }
  // Compare the decimal values represented by the inputs. A tolerance would
  // also admit real shortfalls. Keep scaled integers out of serialized quotes.
  function itCapacity({nodes,power,extra,capacity}){
    const parts=[power,extra,capacity].map(value=>{
      const [digits,exponent]=value.toString().split('e');
      const [whole,fraction='']=digits.split('.');
      return {units:BigInt(whole+fraction),places:fraction.length-Number(exponent||0)};
    });
    const places=Math.max(0,...parts.map(x=>x.places));
    const [server,other,reserved]=parts.map(x=>x.units*10n**BigInt(places-x.places));
    const demand=BigInt(nodes)*server+other;
    const digits=demand.toString().padStart(places+1,'0');
    const exact=places?(digits.slice(0,-places)+'.'+digits.slice(-places)).replace(/\.?0+$/,''):digits;
    return {exact,fits:reserved>=demand};
  }
  function quote(p,key){
    const f=fabrics[key];
    if(!f)throw Error('Unknown fabric');
    const gpus=p.nodes*p.perNode,servers=p.nodes*p.server*(1-p.discount/100);
    const capacity=itCapacity(p),peak=Number(capacity.exact);
    const switches=f.count*p[key],media=key==='ib'?p.ibMedia:p.etherMedia;
    const fabric=switches+media;
    const capex=servers+p.nodes*p.freight+fabric+p.front+p.fit+p.storage;
    const debt=capex*p.debt/100;
    const delay=p[key+'Delay'];
    const cash=p.budget-capex+debt;
    return {key,gpus,peak,servers,switches,media,fabric,capex,debt,cash,delay,
      rent:p.colo*p.capacity,support:p[key+'Run'],repairs:servers*p.parts/1200,
      enough:cash>=0&&capacity.fits};
  }
  function platform(p,kind){
    const wages=p.wage*p.burden/12;
    if(kind==='buy')return {fee:p.buySetup,lead:p.buyTime,monthly:p.license*p.nodes*p.perNode+p.buyTeam*wages};
    if(kind==='build')return {fee:wages*p.buildTeam*p.buildTime,lead:p.buildTime,monthly:p.runTeam*wages};
    if(kind!=='wholesale')throw Error('Unknown service');
    return {fee:0,lead:0,monthly:0};
  }
  function project(p,key,kind='wholesale',decision=0){
    const q=quote(p,key),sw=platform(p,kind), rows=[];
    if(kind!=='wholesale'&&(!Number.isInteger(decision)||decision<=q.delay||decision+sw.lead>=months))throw Error('Choose a viable investment month');
    const apr=p.apr/1200, payment=apr===0?q.debt/months:q.debt*apr/(1-(1+apr)**(-months));
    let cash=q.cash,loan=q.debt,received=0,billed=0,ops=0,interest=0,npv=-q.capex,lowest=cash;
    const residual=q.servers*p.resale/100;
    const costs=q.rent+p.staff+p.other+q.support+q.repairs;
    for(let m=1;m<=months;m++){
      const age=m-q.delay,online=age>0;
      // Decision at close of month D. D+1 through D+lead remain wholesale.
      const managed=kind!=='wholesale'&&m>decision+sw.lead;
      const fee=m===decision?sw.fee:0;
      const occupancy=online?(managed?p.managedFill:p.fill)/100:0;
      const factor=(1-p.decay/100)**Math.max(0,Math.floor((age-1)/12));
      const rate=online?(managed?p.premium:p.reserved*(1-p.haircut/100))*factor:0;
      const volume=q.gpus*hours*occupancy;
      const sales=volume*rate;
      const kw=(p.nodes*p.power*(p.idle/100+(1-p.idle/100)*occupancy)+p.extra)*p.pue;
      const energy=kw*hours*p.energy,software=managed?sw.monthly:0;
      const op=costs+energy+software;
      const int=loan*apr,principal=m===months?loan:Math.min(loan,payment-int);
      const sale=m===months?residual:0;
      const depreciation=online?(q.capex-residual)/(months-q.delay):0;
      const profit=sales-op-int-depreciation-fee;
      const net=sales-op-int-principal-fee+sale;
      loan-=principal;cash+=net;received+=sales;ops+=op;interest+=int;billed+=volume;
      lowest=Math.min(lowest,cash);
      npv+=(sales-op-fee+sale)/(1+p.hurdle/100)**(m/12);
      rows.push({m,sale,stage:managed?'Managed':online?'Wholesale':'Commissioning',occupancy,rate,volume,sales,kw,energy,software,op,fee,principal,int,depreciation,profit,net,cash,loan});
    }
    const tco=q.capex+ops+sw.fee-residual;
    const profit=received-tco-interest;
    return {q,sw,residual,rows,tco,received,ops,interest,billed,profit,npv,cash,lowest,
      feasible:q.enough&&lowest>=-0.00001,unitCost:billed?tco/billed:null};
  }
  return {months,hours,fabrics,params,itCapacity,quote,platform,project};
})();
if(typeof module!=='undefined')module.exports=Economics;
