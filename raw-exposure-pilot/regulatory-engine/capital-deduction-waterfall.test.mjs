import test from 'node:test';
import assert from 'node:assert/strict';
import {applyCorrespondingDeductions as apply} from './capital-deduction-waterfall.mjs';
test('deductions cascade from Tier 2 through AT1 to CET1',()=>{
 const r=apply({CET1:100,AT1:10,TIER2:5},{CET1:2,AT1:3,TIER2:20});
 assert.deepEqual(r.remaining,{CET1:90,AT1:0,TIER2:0});
 assert.equal(r.total,90);
});
test('sufficient tier balances preserve other tiers',()=>{
 assert.deepEqual(apply({CET1:100,AT1:10,TIER2:20},{CET1:2,AT1:3,TIER2:4}).remaining,{CET1:98,AT1:7,TIER2:16});
});
test('negative CET1 is not artificially floored',()=>{
 assert.equal(apply({CET1:1,AT1:0,TIER2:0},{CET1:0,AT1:0,TIER2:5}).remaining.CET1,-4);
});
test('reject invalid deductions',()=>assert.throws(()=>apply({CET1:100,AT1:10,TIER2:5},{CET1:0,AT1:-1,TIER2:0})));

import {reconcileResidualCoverage} from './capital-deduction-waterfall.mjs';
test('residual coverage reconciles by book and rejects double counting',()=>{
 const holdings=[{id:'a',book:'BANKING'},{id:'b',book:'HFT'},{id:'c',book:'HFT'}];
 const working=[{holdingId:'a',residual:30},{holdingId:'b',residual:15},{holdingId:'c',residual:0}];
 const allocations=[{holdingId:'a',book:'BANKING',exposure:30,rwa:75,evidence:'Synthetic'},{holdingId:'b',book:'HFT',exposure:15,rwa:20,evidence:'Synthetic'}];
 const r=reconcileResidualCoverage(working,holdings,allocations);
 assert.equal(r.creditRwa,75);assert.equal(r.marketRwa,20);
 assert.throws(()=>reconcileResidualCoverage(working,holdings,[...allocations,allocations[0]]));
 assert.throws(()=>reconcileResidualCoverage(working,holdings,allocations.slice(0,1)));
 assert.throws(()=>reconcileResidualCoverage(working,holdings,[{...allocations[0],exposure:50},allocations[1]]));
 assert.throws(()=>reconcileResidualCoverage(working,holdings,[{...allocations[0],book:'HFT'},allocations[1]]));
});

import {applyCorrespondingDeductions,reconcileHoldingLeverage} from './capital-deduction-waterfall.mjs';
test('holding leverage bridge includes cascading Tier 2 shortfall but excludes direct Tier 2 reduction',()=>{
 const w=applyCorrespondingDeductions({CET1:100,AT1:5,TIER2:20},{CET1:3,AT1:2,TIER2:30});
 const r=reconcileHoldingLeverage(w,{accountingAssetDeduction:15,evidence:'Synthetic accounting reconciliation'});
 assert.equal(r.tier1Reduction,15);
 assert.equal(r.unallocatedTier1Reduction,0);
 assert.throws(()=>reconcileHoldingLeverage(w,{accountingAssetDeduction:35,evidence:'Synthetic'}));
 assert.throws(()=>reconcileHoldingLeverage(w,{accountingAssetDeduction:15,evidence:''}));
});

import {calculateBankingHoldingResiduals} from './capital-deduction-waterfall.mjs';
test('banking holding residual RWA uses only approved weights on undeducted exposure',()=>{
 const holdings=[{id:'H',book:'BANKING'}],working=[{holdingId:'H',residual:80}];
 const weights=[{holdingId:'H',riskWeightPct:250,approval:'INDEPENDENT_REVIEW_APPROVED',evidence:'Synthetic'}];
 assert.equal(calculateBankingHoldingResiduals(working,holdings,weights).creditRwa,200);
 assert.throws(()=>calculateBankingHoldingResiduals(working,holdings,[]));
 assert.throws(()=>calculateBankingHoldingResiduals(working,[{id:'H',book:'HFT'}],weights));
 assert.throws(()=>calculateBankingHoldingResiduals(working,holdings,[...weights,...weights]));
});
