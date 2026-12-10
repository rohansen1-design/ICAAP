import test from 'node:test';
import assert from 'node:assert/strict';
import {creditPortfolio} from '../credit-2027-samples/portfolio.mjs';
import {calculateCredit2027} from './credit-2027.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);

test('synthetic facilities reconcile to independent RWA benchmarks',()=>{
 const run=calculateCredit2027(creditPortfolio());
 assert.deepEqual(run.questions,[]);
 const [corp,nbfc,home,secured]=run.workings;
 assert.equal(corp.rwa,100);
 assert.equal(nbfc.rwa,525);
 near(home.ltv,.8);
 near(home.rwa,.24);
 assert.equal(secured.ead,26);
 assert.equal(secured.netEad,16);
 near(run.creditRwa,641.24);
});

test('holds totals for unresolved NBFC rating history, withdrawal, mortgage, collateral and reconciliation',()=>{
 for (const [change,field,id] of [
  [x=>delete x.facilities[1].ratingHistory,'ratingHistory','NBFC-1'],
  [x=>x.facilities[1].ratingHistory='WITHDRAWN','withdrawalReview','NBFC-1'],
  [x=>delete x.facilities[2].propertyEvidence,'housingEvidence','HOME-1'],
  [x=>delete x.collateral[0].evidence,'cashCollateral','CASH-1'],
  [x=>x.controls.drawn=0,'drawn',null]
 ]) {
  const input=creditPortfolio();
  change(input);
  const run=calculateCredit2027(input);
  assert.equal(run.creditRwa,null);
  assert.ok(run.questions.some(q=>q.field===field&&q.id===id));
 }
});

test('checks banking-system threshold, ODR threshold and transitional CCF boundary',()=>{
 const input=creditPortfolio();
 Object.assign(input.facilities[1],{systemExposure:500,ratingHistory:'WITHDRAWN',withdrawalReason:'Synthetic withdrawal',
  withdrawalReview:'CONFIRMED_UNRATED'});
 input.facilities[0].odrPct=.4;
 let run=calculateCredit2027(input);
 assert.equal(run.workings[0].riskWeight,75);
 assert.equal(run.workings[1].riskWeight,100);
 input.facilities[3].commitmentType='UNCONDITIONALLY_CANCELLABLE';
 assert.equal(calculateCredit2027(input).workings[3].ccf,5);
 input.controls.asOf=input.collateral[0].asOf=input.asOf='2030-04-01';
 assert.equal(calculateCredit2027(input).workings[3].ccf,10);
});

test('same-category property pool reconciles gross LTV and converted EAD',()=>{
 const property=(id,value)=>({propertyId:id,finishedPropertyType:'RESIDENTIAL',propertyPurpose:'EXISTING_PROPERTY',
 qualifyingProperty:'YES',propertyEvidence:'synthetic',originationValue:value,currentRealisableValue:value,
 periodicDebtService:10,propertyCashFlows:0,repaymentEvidence:'synthetic'});
 const row={id:'POOL',borrowerId:'B',source:'synthetic',currency:'INR',status:'PERFORMING',domesticScope:'VERIFIED',
 classification:'MIXED_PROPERTY',drawn:40,undrawn:20,commitmentType:'ORDINARY_OVER_ONE_YEAR',commitmentEvidence:'synthetic',
 economicActivityEvidence:'synthetic',mixedPropertyEvidence:'synthetic',propertyItems:[property('P1',60),property('P2',40)]};
 const asOf='2027-04-01',scope='SOLO';
 const input={asOf,scope,facilities:[row],controls:{asOf,scope,evidence:'synthetic',drawn:40,undrawn:20}};
 const run=calculateCredit2027(input,'OTHER_PROPERTY');
 assert.deepEqual(run.questions,[]);
 near(run.creditRwa,12);
 near(run.workings[0].ead,48);
 for(const p of run.workings[0].mixedPropertyWorking.parts)near(p.propertyWorking.ltv,.6);
 row.propertyItems[1].propertyId='P1';
 assert.equal(calculateCredit2027(input,'OTHER_PROPERTY').creditRwa,null);
});

test('shared property gross LTV retains facility-specific EAD and blocks incomplete groups',()=>{
 const common={borrowerId:'B',source:'synthetic',currency:'INR',status:'PERFORMING',domesticScope:'VERIFIED',
 classification:'FINISHED_PROPERTY',propertyId:'P',finishedPropertyType:'RESIDENTIAL',propertyPurpose:'EXISTING_PROPERTY',
 qualifyingProperty:'YES',propertyEvidence:'synthetic',originationValue:100,currentRealisableValue:100,
 periodicDebtService:10,propertyCashFlows:0,repaymentEvidence:'synthetic',economicActivityEvidence:'synthetic',
 sharedPropertyStatus:'VERIFIED_SAME_BANK_SEQUENTIAL',sharedPropertyEvidence:'synthetic',sharedPropertyFacilityCount:2};
 const asOf='2027-04-01',scope='SOLO';
 const input={asOf,scope,facilities:[{...common,id:'A',drawn:40,undrawn:0},{...common,id:'B',drawn:20,undrawn:20,
 commitmentType:'ORDINARY_OVER_ONE_YEAR',commitmentEvidence:'synthetic'}],controls:{asOf,scope,evidence:'synthetic',drawn:60,undrawn:20}};
 const run=calculateCredit2027(input,'OTHER_PROPERTY');
 assert.deepEqual(run.questions,[]);
 near(run.creditRwa,20.4);
 for(const p of run.workings)near(p.propertyWorking.ltv,.8);
 input.facilities[1].sharedPropertyFacilityCount=3;
 assert.equal(calculateCredit2027(input,'OTHER_PROPERTY').creditRwa,null);
});
