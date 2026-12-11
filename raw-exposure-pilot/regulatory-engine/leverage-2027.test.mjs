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

import {previewPrincipalSft} from './leverage-2027.mjs';
test('principal SFT exposure and accounting reconciliation',()=>{
 const base={product:'REVERSE_REPO',role:'PRINCIPAL',netting:'NONE',saleAccounting:'NO',evidence:'Synthetic'};
 const rows=[{...base,id:'A',grossAsset:100,cashAndSecuritiesDelivered:100,cashAndSecuritiesReceived:98},{...base,id:'B',grossAsset:200,cashAndSecuritiesDelivered:200,cashAndSecuritiesReceived:205}];
 const controls={grossAssetControl:300,evidence:'Synthetic'};
 const r=previewPrincipalSft(rows,controls);
 assert.equal(r.counterpartyExposure,2);assert.equal(r.exposure,302);
 assert.throws(()=>previewPrincipalSft(rows,{...controls,grossAssetControl:299}));
 assert.throws(()=>previewPrincipalSft([...rows,rows[0]],controls));
 assert.throws(()=>previewPrincipalSft([{...rows[0],netting:'MASTER'},rows[1]],controls));
});
