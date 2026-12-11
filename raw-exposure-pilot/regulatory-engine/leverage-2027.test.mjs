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

import {previewSftMasterNetting,previewSftCashNetting} from './leverage-2027.mjs';
test('SFT master netting retains gross assets and segregates counterparties',()=>{
 const b={product:'REVERSE_REPO',role:'PRINCIPAL',netting:'MASTER',saleAccounting:'NO',evidence:'Synthetic',setId:'S',counterpartyId:'C',legalEvidence:'Synthetic',enforceable:'YES'};
 const rows=[{...b,id:'A',grossAsset:100,cashAndSecuritiesDelivered:100,cashAndSecuritiesReceived:90},{...b,id:'B',grossAsset:200,cashAndSecuritiesDelivered:200,cashAndSecuritiesReceived:215}];
 const c={grossAssetControl:300,evidence:'Synthetic'};
 assert.equal(previewSftMasterNetting(rows,c).exposure,300);
 assert.throws(()=>previewSftMasterNetting([rows[0],{...rows[1],counterpartyId:'D'}],c));
});
test('cash netting preview requires settlement and legal evidence',()=>{
 const r={id:'A',counterpartyId:'C',cashReceivable:100,cashPayable:80,sameSettlementDate:'YES',enforceable:'YES',netOrSimultaneousSettlement:'YES',evidence:'Synthetic'};
 assert.equal(previewSftCashNetting([r]).offset,80);
 assert.throws(()=>previewSftCashNetting([{...r,sameSettlementDate:'NO'}]));
 assert.throws(()=>previewSftCashNetting([r,r]));
});

import {previewAgencySft} from './leverage-2027.mjs';
test('agency SFT limited indemnity preview rejects wider economic exposure',()=>{
 const r={id:'A',role:'AGENT',indemnityScope:'COUNTERPARTY_SHORTFALL_ONLY',otherEconomicExposure:'NO',evidence:'Synthetic',delivered:100,received:95};
 assert.equal(previewAgencySft([r]).exposure,5);
 assert.equal(previewAgencySft([{...r,received:105}]).exposure,0);
 assert.throws(()=>previewAgencySft([{...r,otherEconomicExposure:'YES'}]));
 assert.throws(()=>previewAgencySft([r,r]));
});

import {previewIntegratedSft} from './leverage-2027.mjs';
test('integrated SFT exposure excludes accounting assets already counted',()=>{
 const principal=[{id:'P',product:'REPO',role:'PRINCIPAL',netting:'NONE',saleAccounting:'YES',restorationAmount:100,restorationEvidence:'Synthetic',grossAsset:0,cashAndSecuritiesDelivered:100,cashAndSecuritiesReceived:95,evidence:'Synthetic'}];
 const master=[{id:'M',product:'REVERSE_REPO',role:'PRINCIPAL',netting:'MASTER',saleAccounting:'NO',grossAsset:200,cashAndSecuritiesDelivered:200,cashAndSecuritiesReceived:205,evidence:'Synthetic',setId:'S',counterpartyId:'C',legalEvidence:'Synthetic',enforceable:'YES'}];
 const agency=[{id:'A',role:'AGENT',indemnityScope:'COUNTERPARTY_SHORTFALL_ONLY',otherEconomicExposure:'NO',evidence:'Synthetic',delivered:100,received:95}];
 const controls={grossAssetControl:200,evidence:'Synthetic'};
 const r=previewIntegratedSft({principal,master,agency,controls});
 assert.equal(r.exposure,310);assert.equal(r.incrementalExposure,110);
 assert.throws(()=>previewIntegratedSft({principal,master,agency,controls:{...controls,grossAssetControl:199}}));
 assert.throws(()=>previewIntegratedSft({principal,master,agency:[{...agency[0],id:'P'}],controls}));
});
