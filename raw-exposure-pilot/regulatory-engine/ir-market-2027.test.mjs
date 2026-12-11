import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateIrMarket} from './ir-market-2027.mjs';
const asOf='2027-04-01',scope='SOLO';
const base={id:'B',instrument:'B',issuerType:'CORPORATE',currency:'INR',side:'LONG',asOf,scope,book:'HFT',faceValue:100,couponPct:5,paymentsPerYear:2,yieldPct:5,dirtyValue:100,termsEvidence:'Synthetic',valuationEvidence:'Synthetic',specificCategory:'QUALIFYING',rating1:'AAA',rating2:'AA',agency1:'A',agency2:'B',ratingEvidence:'Synthetic'};
function run(changes){
 return calculateIrMarket({asOf,scope,irMarketPositions:[{...base,...changes}],irMarketControls:{asOf,scope,rowCount:1,grossDirtyValue:100,scopeEvidence:'Synthetic',reconciliationEvidence:'Synthetic'}});
}
test('corporate specific risk maturity boundaries and rating categories',()=>{
 for(const [maturity,expected] of [['2027-10-01',.25],['2027-10-02',1],['2029-04-01',1],['2029-04-02',1.6]]){
  const r=run({maturity});assert.deepEqual(r.questions,[]);assert.ok(Math.abs(r.specificCharge-expected)<1e-8);
 }
 for(const [rating1,expected] of [['BB',8],['B',12],['UNRATED',8]]){
  const r=run({maturity:'2032-04-01',specificCategory:'OTHER',rating1});assert.deepEqual(r.questions,[]);assert.equal(r.specificCharge,expected);
 }
 assert.equal(run({maturity:'2032-04-01',agency2:'A'}).specificCharge,null);
 assert.equal(run({maturity:'2032-04-01',rating2:'BB'}).specificCharge,null);
});
