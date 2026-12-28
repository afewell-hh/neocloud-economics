// Synthetic USD, one planning year. No catalog defaults or product scores.
import assert from 'node:assert/strict';

const paths=[
  {name:'Keep',    fixed:0,    perBuild:0,   routine:12, revision:8},
  {name:'Improve', fixed:1200, perBuild:0,   routine:8,  revision:4},
  {name:'Adopt', adoption:true,   fixed:4200, perBuild:100, routine:6,  revision:1}
];

function compare(n,r,rate=100,options=paths) {
  assert.ok(Number.isInteger(n) && n>0 && Number.isInteger(r) && r>=0 && r<=n);
  assert.ok(Number.isFinite(rate) && rate>=0);
  assert.equal(options.length,3);
  const target=options.findIndex(p=>p.adoption);
  assert.equal(options.filter(p=>p.adoption).length,1);
  const rows=options.map(p=>{
    const hours=n*p.routine+r*p.revision;
    const variable=n*p.perBuild+hours*rate;
    return {hours,variable,cash:p.fixed+variable};
  });
  const costs=rows.map(x=>x.cash);
  const best=Math.min(...costs);
  const winners=costs.flatMap((cost,i)=>cost===best?[i]:[]);
  const ceiling=Math.min(...costs.filter((_,i)=>i!==target))-rows[target].variable;
  return {rows,costs,winners,ceiling};
}

const examples=[
  [1,0,[1200,2000,4900],[0]],
  [12,0,[14400,10800,12600],[1]],
  [12,5,[18400,12800,13100],[1]],
  [12,6,[19200,13200,13200],[1,2]],
  [12,7,[20000,13600,13300],[2]],
  [12,12,[24000,15600,13800],[2]]
];
console.table(examples.map(([n,r,costs,winners])=>{
  const result=compare(n,r);
  assert.deepEqual(result.costs,costs);
  assert.deepEqual(result.winners,winners);
  return {n,r,keep:costs[0],improve:costs[1],adopt:costs[2],
    best:winners.map(i=>paths[i].name).join(' / '),maxFixed:result.ceiling};
}));

// Check boundaries, including a competent incumbent with equivalent hours.
const relabeled=paths.map((p,i)=>({...p,name:paths[2-i].name}));
const experienced=[{...paths[0],routine:6,revision:1},...paths.slice(1)];
for(let n=1;n<=48;n++) for(let r=0;r<=n;r++) {
  const result=compare(n,r);
  const [k,i,a]=result.costs;
  assert.equal(k-i,400*(n+r)-1200);
  assert.equal(i-a,100*n+300*r-3000);
  assert.equal(k-a,500*n+700*r-4200);
  assert.equal(result.ceiling-4200,Math.min(k,i)-a);
  assert.deepEqual(compare(n,r,100,relabeled),result);
  // Reverse presentation order and map lowest-cost positions back to the original paths.
  const reversed=compare(n,r,100,[...paths].reverse());
  assert.equal(reversed.ceiling,result.ceiling);
  assert.deepEqual(reversed.winners.map(i=>2-i).reverse(),result.winners);
  if(r===0 && n>=4 && n!==30) assert.deepEqual(result.winners,[n<30?1:2]);
  assert.deepEqual(compare(n,r,0).winners,[0]);
  assert.deepEqual(compare(n,r,100,experienced).winners,[0]);
}
assert.deepEqual(compare(3,0).winners,[0,1]);
assert.deepEqual(compare(30,0).winners,[1,2]);
const [keep,improve,adopt]=compare(12,7).costs;
assert.deepEqual([keep-adopt,keep-improve,improve-adopt],[6700,6400,300]);
for(const [revision,cost] of [[1,13300],[2,14000],[3,14700],[4,15400]]) {
  const trial=compare(12,7,100,[...paths.slice(0,2),{...paths[2],revision}]);
  assert.equal(trial.costs[2],cost);
  assert.deepEqual(trial.winners,[revision===1?2:1]);
}
assert.deepEqual(compare(12,12,70).winners,[1,2]);
assert.deepEqual(compare(12,12,50).winners,[1]);
assert.deepEqual([4,5,6].map(h=>h*100-500),[-100,0,100]);
assert.throws(()=>compare(1,2));
