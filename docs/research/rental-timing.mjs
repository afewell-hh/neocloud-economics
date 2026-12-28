// Run from the repository root with node docs/research/rental-timing.mjs.
// USD differences: 24 reservations plus 8 hourly nodes less 32 hourly nodes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {portfolioMonth}=require('../../web/portfolio');
const {project}=require('../../web/portfolio-simulator');
const p=require('../../economy/model').params(require('../../economy/releases/2026-12-21.1.json'));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5, `${a} differs from ${b}`);
const pv=m=>1.12**(-m/12);
const report=[];

for (const used of [547,548]) {
  const terms={used,rate:11.50};
  const rent=24*35040;
  const lost=24*365*8*terms.rate;
  const extraHours=24*(used-365);
  const usage=extraHours*8; // $1 per additional GPU-hour
  const contribution=rent-lost-usage;
  const {rows}=portfolioMonth(terms);
  near((rows[24].net-rows[0].net)/100,contribution);

  for (const load of [0,100]) for (const decay of [0,10]) {
    const energy=extraHours*15*0.65*1.25*0.1007*load/100;
    const [mix,hourly]=[24,0].map(reserved=>
      project({...p,decay},'sx',{...terms,load,reserved}).result);
    let profit=0,atClose=0,advance=0;
    for (let m=1;m<=36;m++) {
      const a=mix.rows[m-1],b=hourly.rows[m-1];
      const delta=k=>a[k]-b[k];
      // Two commissioning months, then 12, 12 and 10 months of sales.
      const factor=!decay || m<15 ? 1 : m<27 ? 0.9 : 0.81;
      const open=m<3?0:rent*factor;
      const close=m<3?0:-lost*factor;
      const costs=m<3?0:usage+energy;
      const net=open+close-costs;
      profit+=net;
      atClose+=net*pv(m);
      advance+=open*(pv(m-1)-pv(m));
      near(delta('opening'),open);
      near(delta('closing'),close);
      near(delta('energy'),m<3?0:energy);
      near(delta('op'),costs);
      near(delta('net'),net);
      near(delta('profit'),net);
      near(delta('cash'),profit);
      near(delta('cumulativePV'),atClose+advance);
    }
    near(mix.profit-hourly.profit,profit);
    near(mix.cash-hourly.cash,profit);
    near(mix.npv-hourly.npv,atClose+advance);
    report.push({used,load,decay,contribution,energy:energy.toFixed(2),
      first:(contribution-energy).toFixed(2),profit:Math.round(profit),
      atClose:Math.round(atClose),advance:Math.round(advance),
      npv:Math.round(atClose+advance),mixNPV:Math.round(mix.npv),hourlyNPV:Math.round(hourly.npv)});
  }
}
console.table(report);
