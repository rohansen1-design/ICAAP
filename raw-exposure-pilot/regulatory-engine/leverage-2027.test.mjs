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

import {calculateLeverage} from './leverage-2027.mjs';
import {leverageDisclosure} from './leverage-disclosure-2027.mjs';
test('combined denominator counts netted derivatives and incremental SFT once',()=>{
 const asOf='2027-04-01',scope='SOLO';
 const trades=[{id:'T1',mtm:20,addon:10},{id:'T2',mtm:-15,addon:8}];
 const data={asOf,scope,facilities:[],ccrTrades:trades,ccrSets:[{id:'S',nettingStatus:'ENFORCEABLE',marginMode:'UNMARGINED_NO_COLLATERAL'}],leverageControls:{asOf,scope,grossAccountingAssets:1020,loanAssets:0,otherAssets:1000,derivativeAssets:20,assetDeduction:0,evidence:'Synthetic',noSftEvidence:'Synthetic',obsScopeEvidence:'Synthetic',derivativePolicyEvidence:'Synthetic'},leverageMargins:[{setId:'S',asOf,treatment:'NETTING_OR_VM_RELIEF_CLAIMED',nettingReview:'ELIGIBLE_CONFIRMED',vmReview:'NO_VM_RELIEF',evidence:'Synthetic'}],leverageSft:{principal:[{id:'P',product:'REVERSE_REPO',role:'PRINCIPAL',netting:'NONE',saleAccounting:'NO',restorationAmount:0,grossAsset:100,cashAndSecuritiesDelivered:100,cashAndSecuritiesReceived:98,evidence:'Synthetic'}],controls:{grossAssetControl:100,evidence:'Synthetic'}}};
 const deps={capital:{ready:true,deducted:0,tier1:100},credit:{creditRwa:0},ccr:{rwa:10,workings:[{setId:'S',trades,value:5,current:{addOn:6},evidence:{}}]}};
 const r=calculateLeverage(data,deps);
 assert.equal(r.result,null);
 assert.ok(Math.abs(r.combinedPreview.exposure-1017.4)<1e-8);
 assert.equal(r.combinedPreview.sftAdjustment,2);
 assert.equal(r.combinedPreview.previewOnly,true);
 Object.assign(data.leverageSft.controls,{activation:'INDEPENDENT_REVIEW_APPROVED',activationEvidence:'Synthetic review'});
 Object.assign(data.leverageMargins[0],{nettingActivation:'INDEPENDENT_REVIEW_APPROVED',activationEvidence:'Synthetic review'});
 delete data.leverageControls.noSftEvidence;
 const sftLive=calculateLeverage(data,deps);
 assert.deepEqual(sftLive.questions,[]);
 assert.ok(Math.abs(sftLive.result.exposure-1017.4)<1e-8);
 assert.equal(sftLive.result.sft,102);
 assert.equal(sftLive.result.onBalance,900);
 delete data.leverageSft;
 assert.ok(calculateLeverage(data,deps).questions.some(q=>q.field==='noSftEvidence'));
 data.leverageControls.noSftEvidence='Synthetic zero SFT control';
 Object.assign(data.leverageMargins[0],{nettingActivation:'INDEPENDENT_REVIEW_APPROVED',activationEvidence:'Synthetic review'});
 const live=calculateLeverage(data,deps);
 assert.deepEqual(live.questions,[]);
 assert.ok(Math.abs(live.result.exposure-1015.4)<1e-8);
 assert.equal(live.derivatives.length,1);
 assert.deepEqual(live.derivatives[0].tradeIds,['T1','T2']);
 data.ccrSets[0].marginMode='DAILY_BILATERAL_CASH_INR';
 Object.assign(data.leverageMargins[0],{vmReview:'CASH_VM_ELIGIBILITY_CONFIRMED',vmActivation:'INDEPENDENT_REVIEW_APPROVED',vmNonSegregated:'YES',vmDailyExchange:'YES',vmCurrencyEligible:'YES',vmFullSettlement:'YES',vmSingleMna:'YES',vmNotAlreadyInMtm:'YES',receivedCashVm:3,postedCashVm:2,postedVmReceivable:2,vmAccountingEvidence:'Synthetic'});
 const vm=calculateLeverage(data,deps);
 assert.deepEqual(vm.questions,[]);
 assert.equal(vm.result.activeVmAdjustment,2);
 assert.ok(Math.abs(vm.result.exposure-(998+1.4*(4+6)))<1e-8);
 data.leverageMargins[0].vmDailyExchange='NO';
 assert.equal(calculateLeverage(data,deps).result,null);
 data.leverageMargins[0].vmDailyExchange='YES';
 data.ccrTrades=[...trades,{...trades[0]}];
 assert.equal(calculateLeverage(data,deps).result,null);
});

test('RBI paragraph 268(5) Bank A gross SFT example reconciles LR1 and LR2',()=>{
 const asOf='2027-06-30',scope='SOLO';
 const data={asOf,scope,
  leverageControls:{asOf,scope,grossAccountingAssets:203,loanAssets:0,otherAssets:203,derivativeAssets:0,assetDeduction:0,
   evidence:'RBI Bank A example',obsScopeEvidence:'Zero OBS',derivativePolicyEvidence:'Zero derivatives'},
  leverageSft:{
   principal:[
    {id:'REV',product:'REVERSE_REPO',role:'PRINCIPAL',netting:'NONE',saleAccounting:'NO',restorationAmount:0,grossAsset:100,cashAndSecuritiesDelivered:100,cashAndSecuritiesReceived:104,evidence:'RBI example'},
    {id:'REPO',product:'REPO',role:'PRINCIPAL',netting:'NONE',saleAccounting:'NO',restorationAmount:0,grossAsset:0,cashAndSecuritiesDelivered:53,cashAndSecuritiesReceived:50,evidence:'RBI example'}
   ],
   controls:{grossAssetControl:100,evidence:'RBI example',activation:'INDEPENDENT_REVIEW_APPROVED',activationEvidence:'Benchmark inputs'}
  },
  disclosureControls:{asOf,scope,regime:'DOMESTIC_NON_DSIB_NO_OVERLAYS',policyEvidence:'Test perimeter',statementEvidence:'RBI example',adjustmentNarrative:'SFT counterparty exposure of 3'}
 };
 const deps={capital:{ready:true,deducted:0,tier1:153},credit:{creditRwa:0},ccr:{rwa:0,workings:[]}};
 const leverage=calculateLeverage(data,deps);
 assert.deepEqual(leverage.questions,[]);
 assert.equal(leverage.result.onBalance,103);
 assert.equal(leverage.result.sft,103);
 assert.equal(leverage.result.exposure,206);
 const disclosure=leverageDisclosure(data,leverage);
 assert.deepEqual(disclosure.questions,[]);
 const lr1=Object.fromEntries(disclosure.lr1.map(row=>[row.row,row.value]));
 const lr2=Object.fromEntries(disclosure.lr2.map(row=>[row.row,row.current]));
 assert.equal(lr1['9'],3);
 assert.equal(lr1['13'],206);
 assert.equal(lr2['14'],100);
 assert.equal(lr2['16'],3);
 assert.equal(lr2['18'],103);
 assert.equal(lr2['24'],206);
 assert.equal(lr2['25'],100*153/206);
 data.leverageControls.otherAssets=99;
 data.leverageControls.grossAccountingAssets=99;
 assert.equal(calculateLeverage(data,deps).result,null);
});
