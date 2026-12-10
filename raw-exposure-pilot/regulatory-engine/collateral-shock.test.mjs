import test from 'node:test';
import assert from 'node:assert/strict';
import {collateralShockCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));

test('independent mortgage and special collateral benchmark reconciles all three severities',()=>{
 const p=reportPack(collateralShockCase(),example),e=p.eligibleCapital;
 assert.deepEqual(p.questions,[]);
 for(const [i,x] of p.collateralShock.scenarios.entries()){
  const [home,land,plant]=x.working;
  const decline=[.1,.15,.2][i];
  near(home.stressedLtv,100*.8/(1.12*(1-decline)));
  near(land.stressedEligibleValue,22*(1-decline));
  near(plant.stressedEligibleValue,Math.min(24*(1-decline),21));
  assert.equal(land.stressedRw,150);
  assert.equal(plant.stressedRw,i===2?150:100);
  const delta=17*.5+(i>0?.8*.15:0)+(i===2?17*.5:0);
  near(x.creditRwaChange,delta);near(x.totalRwa,e.totalRwa+delta);near(x.cet1,190);
  near(x.capitalRatio,100*(202+12+Math.min(11,.0125*(e.creditRwa+delta)))/(e.totalRwa+delta));
 }
});
test('unsupported stressed mortgage bands and missing scope evidence withhold Shock 5',()=>{
 const d=collateralShockCase();d.facilities.find(x=>x.id==='HOME-01').propertyValue='1';
 let p=reportPack(d,example);
 assert.equal(p.collateralShock.ready,false);
 assert.ok(p.metrics.rwa>0&&p.questions.some(x=>x.message.includes('HOME-01')));
 const missing=collateralShockCase();delete missing.collateralShockControls.npaMortgageTreatment;
 p=reportPack(missing,example);
 assert.equal(p.calculationReady,false);
 assert.ok(p.questions.some(x=>x.section==='collateralShockControls'));
});
test('selected severity and approved collateral workings replay',async()=>{
 const d=collateralShockCase();d.collateralShockControls.severities='SEVERE';
 const s=await submitReview(newReview(),'Maker',{input:d,narrative:example},'Shock 5 ready');
 const a=await decideReview(s,'Approver','Approve','Validated');
 const r=a.submissions.at(-1),p=await verifySubmission(r);
 assert.deepEqual(p.collateralShock.scenarios.map(x=>x.key),['SEVERE']);
 assert.match(exportHtml(p,a.status,a.events,r.hash),/Full coverage lost/);
});
