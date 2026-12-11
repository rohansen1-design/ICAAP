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
