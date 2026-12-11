import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateHoldingThresholds as calculate} from './holding-thresholds.mjs';
import {reconcileHoldingDeductions,applyCorrespondingDeductions} from './capital-deduction-waterfall.mjs';
const h=(id,tier,carryingValue,extra={})=>({id,issuerId:id,tier,carryingValue,ownershipPct:5,reciprocal:'NO',eligibility:'DIRECT_OUTSIDE_CONSOLIDATION_CONFIRMED',evidence:'Synthetic',...extra});
const basis={adjustedCet1:800,totalCapitalBeforeHoldings:1200};
test('proportionate deductions reconcile through waterfall',()=>{
 const holdings=[h('a','CET1',50),h('b','AT1',30),h('c','TIER2',20)];
 const result=calculate(holdings,basis);
 assert.equal(result.excess,20);
 const {deductions,working}=reconcileHoldingDeductions(holdings,result.decisions);
 assert.deepEqual(deductions,{CET1:10,AT1:6,TIER2:4});
 assert.equal(working.reduce((s,x)=>s+x.residual,0),80);
 assert.equal(applyCorrespondingDeductions({CET1:800,AT1:200,TIER2:200},deductions).total,1180);
});
test('reciprocal holdings fully deducted outside threshold pool',()=>{
 const r=calculate([h('a','AT1',20,{reciprocal:'YES'}),h('b','CET1',80)],basis);
 assert.equal(r.excess,0);assert.equal(r.decisions[0].amount,20);
});
test('exact threshold, overall limit and unsupported significant holdings',()=>{
 assert.equal(calculate([h('a','CET1',80)],basis).excess,0);
 assert.throws(()=>calculate([h('a','CET1',121)],basis));
 assert.throws(()=>calculate([h('a','CET1',20,{ownershipPct:11})],basis));
});

import {previewCombinedHoldings} from './holding-thresholds.mjs';
test('combined holdings reconcile disjoint deductions and residuals',()=>{
 const holdings=[h('a','CET1',100),h('b','AT1',20,{reciprocal:'YES'}),h('c','CET1',150,{ownershipPct:15,significantEligibility:'INDEPENDENTLY_CONFIRMED'}),h('d','TIER2',30,{ownershipPct:15,significantEligibility:'INDEPENDENTLY_CONFIRMED'})];
 const controls={adjustedCet1:800,totalCapitalBeforeHoldings:4000,significantAdjustedCet1:1000,basisEvidence:'Synthetic'};
 const r=previewCombinedHoldings(holdings,controls);
 const result=reconcileHoldingDeductions(holdings,r.decisions);
 assert.deepEqual(result.deductions,{CET1:70,AT1:20,TIER2:30});
 assert.equal(result.working.reduce((s,x)=>s+x.residual,0),180);
 assert.equal(r.significant.indicativeResidualEquityRwa,250);
 assert.throws(()=>previewCombinedHoldings([...holdings,holdings[0]],controls));
 assert.throws(()=>previewCombinedHoldings(holdings,{...controls,totalCapitalBeforeHoldings:2000}));
});
