const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {portfolioMonth}=require('../web/portfolio');
const {project}=require('../web/portfolio-simulator');
const E=require('../economy/model');
const reference=require('../economy/releases/2026-12-21.1.json');

const html=readFileSync(require.resolve('../web/blog-hourly.html'),'utf8');
const text=s=>s.replace(/<[^>]*>/g,'').replace(/\s+/g,' ');
const sections=html.split('<h2>');
const sectionFor=route=>text(sections.find(s=>s.includes('href="index.html#'+route+'"'))||'');
const month=sectionFor('portfolio');
const forecast=sectionFor('sim-portfolio');

test('the $11.50 example flips only Peak and uses whole hours',()=>{
  for(const [used,winner,lead] of [[548,0,-96],[547,24,96]]){
    const options={rate:11.50,used};
    const {winners,rows}=portfolioMonth(options);
    assert.deepEqual(winners,[winner]);
    assert.equal(rows[24].net-rows[0].net,lead*100);
    assert.deepEqual(portfolioMonth({...options,first:20,second:20}).winners,[12]);
  }
  assert.throws(()=>portfolioMonth({used:547.5}),/Job hours/);
});

test('the published NPV gaps compare 24 monthly nodes with zero at 547 hours',()=>{
  const p=E.params(reference);
  assert.equal(p.decay,10);
  for(const [decay,gap] of [[10,-26175],[0,77112]]){
    const [mix,hourly]=[24,0].map(reserved=>project({...p,decay},'sx',{reserved,rate:11.50,used:547}).result);
    assert.ok(mix.npv<0 && hourly.npv<0);
    assert.equal(Math.round(mix.npv-hourly.npv),gap);
    assert.ok(forecast.includes('$'+Math.abs(gap).toLocaleString('en-US')));
  }
});

test('the monthly walkthrough identifies the unit and separates interpolation from inputs',()=>{
  assert.match(html,/href="index.html#portfolio"/);
  assert.match(month,/547\.5.{0,90}interpolat/i);
  assert.match(month,/Job hours per monthly node/);
  assert.match(month,/node-hour.{0,50}(8|eight) GPU-hours/i);
  assert.match(month,/one-month contribution/i);
  assert.match(month,/Reset.*Peak.*Steady/);
});

test('the project walkthrough distinguishes inherited repricing from fresh rental terms',()=>{
  assert.match(html,/href="index.html#sim-portfolio"/);
  assert.match(forecast,/default.{0,50}10%/i);
  assert.match(forecast,/Annual repricing decline.{0,40}\b0%/);
  assert.match(forecast,/Apply to simulation.*Simulate mixed rentals/);
  assert.match(forecast,/re-enter.{0,80}\$11\.50.{0,80}547/i);
  assert.match(forecast,/36-month.*NPV/);
  assert.match(forecast,/subtract.{0,80}zero.{0,80}24/i);
});
