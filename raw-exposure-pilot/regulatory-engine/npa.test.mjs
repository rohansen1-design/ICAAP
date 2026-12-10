import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateNpa} from './npa.mjs';
import {runIntegrated} from '../integrated.mjs';
import {npaCase,npaCollateralCase,eligibleCapitalCase} from '../integrated-demo.mjs';
import {newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
test('NPA band boundaries and borrower versus mortgage provisioning basis',()=>{
 for(const [p,unsecured,mortgage] of [[19.99,150,100],[20,100,75],[49.99,100,75],[50,50,50]]){
  for(const housing of [false,true]){
   const f={...npaCase().facilities.at(-1),class:housing?'HOUSING':'CORPORATE',npaBasis:housing?'QUALIFYING_RESIDENTIAL':'UNSECURED_FOR_CAPITAL',
    drawn:'100',specificProvision:String(p-1),partialWriteOff:'1',npaGrossControl:'100',npaProvisionControl:String(p)};
   const out=evaluateNpa(f,{gross:100,provisions:p},(_,message)=>assert.fail(message));
   near(out.ead,100-p);assert.equal(out.rw,housing?mortgage:unsecured);
  }
 }
});
test('NPA gross to net ties to RWA, leverage and stressed provision cap',()=>{
 const d=npaCase(),r=runIntegrated(d),base=runIntegrated(eligibleCapitalCase());
 assert.deepEqual(r.questions,[]);
 assert.deepEqual(r.details.workings.slice(-3).map(x=>[x.ead,x.rw,x.after]),[[17,100,17],[7,100,7],[8,75,6]]);
 near(r.creditRwa,base.creditRwa+30);
 near(r.capital.totalRwa,base.capital.totalRwa+30);
 near(r.leverage.denominator,base.leverage.denominator+32);
 near(r.leverage.npaAssetReduction,8);
 near(r.stress[2].rwa,base.stress[2].rwa+30);
 near(r.stress[2].capitalStack.provisionCap,base.stress[2].capitalStack.provisionCap+30*.0125);
 assert.ok(r.details.risk.every(x=>!x.id.startsWith('NPA-')));
});
test('missing borrower control or unsupported NPA security withholds dependent totals',()=>{
 const d=npaCase();d.facilities.at(-2).npaGrossControl='29';
 let r=runIntegrated(d);assert.equal(r.readiness.capital,false);
 assert.ok(r.questions.some(q=>q.row==='NPA-02'&&q.field==='npaGrossControl'));
 d.facilities.at(-2).npaGrossControl='30';d.facilities.at(-2).npaBasis='SECURED';
 r=runIntegrated(d);assert.equal(r.readiness.capital,false);assert.equal(r.readiness.disclosure,false);
});
test('scenario evidence gates NPA stress while the approved report reproduces',async()=>{
 const input=npaCase(),s=await submitReview(newReview(),'Maker',{input,narrative:example},'NPA pack ready');
 const a=await decideReview(s,'Approver','Approve','Reconciled');
 const p=await verifySubmission(a.submissions.at(-1));
 near(p.workings.disclosure.npaRwa,30);
 delete input.plan.existingNpaApproval;
 assert.deepEqual(runIntegrated(input).readiness,{capital:true,leverage:true,stress:false,disclosure:false});
});

test('cash relief and full-coverage exception feed separate RWA and leverage bridges',()=>{
 const r=runIntegrated(npaCollateralCase()),baseline=runIntegrated(npaCase());
 assert.ok(Object.values(r.readiness).every(Boolean));
 const rows=r.details.workings.filter(x=>x.npa);
 const [cash,,,land,plant]=rows;
 assert.deepEqual([cash.ead,cash.cashCover,cash.npa.riskExposure,cash.after],[17,6,11,11]);
 assert.deepEqual([land.npa.specialValue,land.npa.specialApplied,land.after],[22,true,17]);
 assert.deepEqual([plant.npa.specialValue,plant.npa.specialApplied,plant.after],[21,true,17]);
 near(r.creditRwa,baseline.creditRwa-6+34);near(r.leverage.denominator,baseline.leverage.denominator+34);
 near(r.disclosure.npaRwa,58);
});
test('physical collateral availability and date limits require targeted evidence',()=>{
 for(const [id,field,value,question] of [
  ['NPA-LAND','npaValuationDate','2023-10-06','npaValuationDate'],
  ['NPA-LAND','npaTitleEvidence','','npaTitleEvidence'],
  ['NPA-PLANT','npaAuditDate','2025-04-06','npaAuditDate'],
  ['NPA-PLANT','npaAuditedBookValue','19','npaCollateralValue'],
  ['NPA-PLANT','npaWorkingCondition','NO','npaAuditDate'],
  ['NPA-PLANT','npaCollateralId','LAND-01','npaCollateralId']
 ]){
  const d=npaCollateralCase();d.facilities.find(x=>x.id===id)[field]=value;
  const r=runIntegrated(d);
  assert.equal(r.readiness.capital,false);
  assert.ok(r.questions.some(q=>q.row===id&&q.field===question));
 }
});
test('a fully secured NPA just below 15% retains the ordinary risk weight',()=>{
 const d=npaCollateralCase(),row=d.facilities.find(x=>x.id==='NPA-LAND');
 row.specificProvision=row.npaProvisionControl='2.99';
 d.balance.glAssets=String(Number(d.balance.glAssets)+.01);
 const r=runIntegrated(d),w=r.details.workings.find(x=>x.id===row.id);
 assert.deepEqual(r.questions,[]);
 assert.equal(w.npa.specialApplied,false);
 assert.equal(w.rw,150);near(w.after,17.01*1.5);
});
test('missing cash record blocks covered position and excess coverage cannot create negative RWA',()=>{
 const d=npaCollateralCase(),deposit=d.protection.at(-1);
 deposit.amount='30';d.balance.protectionControl='40';
 const full=runIntegrated(d).details.workings.find(x=>x.id==='NPA-01');
 near(full.cashCover,17);near(full.after,0);
 d.protection.pop();d.balance.protectionControl='10';
 const r=runIntegrated(d);
 assert.equal(r.readiness.capital,false);
 assert.ok(r.questions.some(q=>q.row==='NPA-01'&&q.field==='npaBasis'));
});
