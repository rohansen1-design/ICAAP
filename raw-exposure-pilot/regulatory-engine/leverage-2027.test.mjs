import test from 'node:test';
import assert from 'node:assert/strict';
import {previewCashVmExposure as preview} from './leverage-2027.mjs';
test('cash VM arithmetic preview and accounting controls',()=>{
 const input={netMtm:20,receivedCashVm:15,postedCashVm:0,postedVmReceivable:0,aggregatedAddon:10,evidence:'Synthetic'};
 assert.equal(preview(input).replacementCost,5);
 assert.equal(preview({...input,receivedCashVm:25}).replacementCost,0);
 assert.equal(preview({...input,postedCashVm:5,postedVmReceivable:5}).postedVmReceivableAdjustment,5);
 assert.throws(()=>preview({...input,postedVmReceivable:1}));
 assert.throws(()=>preview({...input,receivedCashVm:-1}));
});
