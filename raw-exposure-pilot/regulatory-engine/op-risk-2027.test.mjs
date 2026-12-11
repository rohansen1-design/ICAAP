import test from 'node:test';
import assert from 'node:assert/strict';
import {progressiveBic} from './op-risk-2027.mjs';
test('RBI progressive BIC boundaries and official illustration',()=>{
 for(const [bi,bucket,bic] of [[0,1,0],[8000,1,960],[8001,2,960.15],[240000,2,35760],[240001,3,35760.18],[350000,3,55560]]){
 const r=progressiveBic(bi);assert.equal(r.bucket,bucket);assert.ok(Math.abs(r.bic-bic)<1e-8);
 }
 assert.throws(()=>progressiveBic(-1));
});

import {lossMultiplierPreview} from './op-risk-2027.mjs';
test('ILM neutral, low and high loss sensitivity',()=>{
 const neutral=lossMultiplierPreview(1500,Array(10).fill(100));
 assert.equal(neutral.ilm,1);assert.equal(neutral.rwa,18750);
 assert.ok(lossMultiplierPreview(1500,Array(10).fill(0)).ilm<1);
 assert.ok(lossMultiplierPreview(1500,Array(10).fill(200)).ilm>1);
 assert.throws(()=>lossMultiplierPreview(1500,[100]));
 assert.throws(()=>lossMultiplierPreview(1500,Array(10).fill(-1)));
});

import {calculateOperationalRisk,reconcileAnnualLossHistory} from './op-risk-2027.mjs';
test('larger bank BIC and ILM preview reconciles financial and loss histories',()=>{
 const asOf='2027-04-01',scope='SOLO';
 const finance=[2027,2026,2025].map(y=>({yearEnd:y+'-03-31',scope,interestIncome:10000,interestExpense:0,interestAssets:1000000,dividendIncome:0,feeIncome:0,feeExpense:0,otherIncome:0,otherExpense:0,tradingPnl:0,bankingPnl:0,mappingEvidence:'Synthetic',reconciliationEvidence:'Synthetic'}));
 const opLossHistory=Array.from({length:10},(_,i)=>({yearEnd:(2027-i)+'-03-31',scope,grossLoss:100,recoveries:16, evidence:'Synthetic'}));
 const opLossControls={years:10,controlTotal:840,evidence:'Synthetic'};
 const r=calculateOperationalRisk({asOf,scope,finance,opControls:{standaloneBucket1:'NO',noScopeAdjustments:'YES',evidence:'Synthetic'},opLossHistory,opLossControls});
 assert.equal(r.result,null);
 assert.equal(r.bicPreview.bic,1260);
 assert.equal(r.lossPreview.lossComponent,1260);
 assert.ok(Math.abs(r.lossPreview.ilm-1)<1e-10);
 assert.equal(r.lossPreview.rwa,15750);
 const input={asOf,scope,finance,opControls:{standaloneBucket1:'NO',noScopeAdjustments:'YES',evidence:'Synthetic'},opLossHistory};
 const eligible={...opLossControls,method:'LOSS_BASED',paragraph39Validated:'YES',noSupervisoryOverride:'YES',eligibilityEvidence:'Synthetic'};
 const live=calculateOperationalRisk({...input,opLossControls:eligible});
 assert.equal(live.result.rwa,15750);
 assert.equal(calculateOperationalRisk({...input,opLossControls:{...eligible,noSupervisoryOverride:'NO'}}).result,null);
 const fallback=calculateOperationalRisk({...input,opLossHistory:[],opLossControls:{method:'BIC_ONLY',qualifyingYears:4,noSupervisoryOverride:'YES',eligibilityEvidence:'Synthetic'}});
 assert.equal(fallback.result.rwa,15750);
 const shortHistory=opLossHistory.slice(0,5),shortControls={...eligible,years:5,controlTotal:420};
 assert.equal(calculateOperationalRisk({...input,opLossHistory:shortHistory,opLossControls:shortControls}).result,null);
 assert.equal(calculateOperationalRisk({...input,opLossHistory:shortHistory,opLossControls:{...shortControls,transitionWindowConfirmed:'YES'}}).result.rwa,15750);
 assert.throws(()=>reconcileAnnualLossHistory(opLossHistory.slice(1),{...opLossControls,asOf,scope}));
});
