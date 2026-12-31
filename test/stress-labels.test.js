const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const E=require('../economy/model');
const {book:B}=require('../scripts/catalog');

// Exercise showStress and its selection handlers with the real projection and
// threshold search. Capture the table buttons and live region without a browser.
function dashboard(metric='npv'){
 const cells=[],detail={},status={};
 const line={insertCell:()=>({append:button=>cells.push(button)})};
 const map={
  createTBody:()=>({insertRow:()=>line}),
  querySelector:s=>cells.find(c=>s==='[aria-pressed=true]'?c['aria-pressed']==='true':c.tabIndex===0)
 };
 const form={elements:{fabric:{},server:{},energy:{},metric:{}},querySelector:()=>({})};
 const nodes={'#stressMap':map,'#stressFilters':form,'#stressDetail':detail,'#stressStatus':status};
 const root={querySelector:s=>nodes[s]??{}};
 const document={createElement:()=>({
  setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k];}
 })};
 const fmt=(v,n=0)=>v.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
 const context={
  E,B,root,document,metric,fmt,usd:(v,n)=>(v<0?'−':'')+'$'+fmt(Math.abs(v),n),
  FormData:class{constructor(f){return Object.entries(f.elements).map(([k,x])=>[k,x.value]);}},
  row:(label,value)=>label+' '+value+' ',tone:()=>'',stat:()=>'',fold:()=>'',catalogCapacity:()=>''
 };
 vm.runInNewContext(fs.readFileSync(require.resolve('../web/stress'),'utf8')+'\nshowStress(false,{metric});',context);
 return {cells,status,detail:()=>detail.innerHTML.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')};
}

test('wholesale grid announces billed share, net launch rate, metric and funding check',()=>{
 const {cells,status}=dashboard();
 assert.equal(cells.length,30);
 for(const c of cells)assert.match(c['aria-label'],/^\d+% of online GPU-hours billed, \$\d+\.\d\d net launch rate per billed GPU-hour, Project NPV .+, Cash (and IT capacity pass|or IT capacity shortfall)$/);
 assert.match(status.textContent,/Selected 85% .*\$6\.30 .*Project NPV −\$8,072,683/);
});

test('selected wholesale case separates the launch price from both net thresholds',()=>{
 const {detail}=dashboard();
 assert.match(detail(),/85% of online GPU-hours billed/);
 assert.match(detail(),/\$6\.30 net launch rate per billed GPU-hour/);
 assert.match(detail(),/Minimum net launch rate per billed GPU-hour/);
 assert.match(detail(),/Break even before tax \$7\.41 .*Meet the 12% hurdle \$8\.26/);
 assert.match(detail(),/wholesale concession to 0%/i);
 assert.match(detail(),/rental report cannot override its catalog concession/i);
});

test('selecting another row updates the visible case, thresholds and announcement together',()=>{
 const {cells,detail,status}=dashboard('profit');
 const other=cells[26]; // 50% billed, second price column
 other.onclick();
 assert.equal(status.textContent,'Selected '+other['aria-label']);
 assert.match(status.textContent,/50% of online GPU-hours billed, \$6\.30 .*Pre-tax profit −\$17,819,636/);
 assert.match(detail(),/50% of online GPU-hours billed/);
 assert.match(detail(),/Break even before tax \$12\.48 .*Meet the 12% hurdle \$13\.92/);
});
