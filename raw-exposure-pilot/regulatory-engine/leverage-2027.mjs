const rule='https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13743&Mode=0';
const factors={ORDINARY_UP_TO_ONE_YEAR:.4,ORDINARY_OVER_ONE_YEAR:.4,UNCONDITIONALLY_CANCELLABLE:.1,CC_OD_LARGE_WORKING_CAPITAL:.2};
const present=x=>typeof x==='string'&&x.trim()!=='';
const amount=x=>(typeof x==='number'||present(x))&&Number.isFinite(Number(x))&&Number(x)>=0;
const near=(a,b)=>Math.abs(a-Number(b))<1e-7;
export const legacyLeverageMarginModes=Symbol('legacy leverage margin modes');
export const legacyLeveragePresentation=Symbol('legacy leverage presentation');
export const leverageFields={
 leverageControls:'asOf scope grossAccountingAssets loanAssets otherAssets derivativeAssets assetDeduction evidence noSftEvidence obsScopeEvidence derivativePolicyEvidence',
 leverageMargins:'setId asOf treatment evidence nettingReview vmReview receivedCashVm postedCashVm postedVmReceivable vmAccountingEvidence vmNonSegregated vmDailyExchange vmCurrencyEligible vmFullSettlement vmSingleMna vmNotAlreadyInMtm nettingActivation activationEvidence vmActivation'
};

// Arithmetic preview only: eligibility, accounting treatment and applicable add-on must be established separately.
export function previewCashVmExposure({netMtm,receivedCashVm,postedCashVm,postedVmReceivable,aggregatedAddon,evidence}){
 const values=[netMtm,receivedCashVm,postedCashVm,postedVmReceivable,aggregatedAddon];
 if(values.some(x=>!Number.isFinite(x))||values.slice(1).some(x=>x<0)||postedVmReceivable>postedCashVm||!present(evidence))throw Error('Invalid cash VM reconciliation');
 const replacementCost=Math.max(0,netMtm-receivedCashVm+postedCashVm);
 const pfe=aggregatedAddon,exposure=1.4*(replacementCost+pfe);
 if(!Number.isFinite(exposure))throw Error('Invalid derivative exposure');
 return {replacementCost,pfe,exposure,postedVmReceivableAdjustment:postedVmReceivable,previewOnly:true,evidence};
}
// Restricted principal SFT preview: gross accounting assets before netting and no sale-accounting adjustment.
export function previewPrincipalSft(rows,{grossAssetControl,evidence}){
 if(!Array.isArray(rows)||!Number.isFinite(grossAssetControl)||grossAssetControl<0||!present(evidence))throw Error('Invalid SFT controls');
 const ids=new Set(),working=[];
 for(const r of rows){
  if(!present(r.id)||ids.has(r.id)||!['REPO','REVERSE_REPO','SECURITIES_LENDING','SECURITIES_BORROWING'].includes(r.product)||r.role!=='PRINCIPAL'||r.netting!=='NONE'||r.saleAccounting!=='NO'||!present(r.evidence)||[r.grossAsset,r.cashAndSecuritiesDelivered,r.cashAndSecuritiesReceived].some(x=>!Number.isFinite(x)||x<0))throw Error('Unsupported or invalid SFT: '+r.id);
  ids.add(r.id);
  const counterpartyExposure=Math.max(0,r.cashAndSecuritiesDelivered-r.cashAndSecuritiesReceived);
  working.push({...r,counterpartyExposure,exposure:r.grossAsset+counterpartyExposure});
 }
 const grossAssets=working.reduce((s,r)=>s+r.grossAsset,0);
 if(!near(grossAssets,grossAssetControl))throw Error('SFT accounting control mismatch');
 const counterpartyExposure=working.reduce((s,r)=>s+r.counterpartyExposure,0);
 if(!Number.isFinite(grossAssets+counterpartyExposure))throw Error('SFT exposure overflow');
 return {working,grossAssets,counterpartyExposure,exposure:grossAssets+counterpartyExposure,previewOnly:true};
}
// Preview only: legal enforceability and accounting netting are separate determinations.
export function previewSftMasterNetting(rows,controls){
 const ids=new Set(),sets=new Map();
 const gross=previewPrincipalSft(rows.map(r=>({...r,netting:'NONE'})),controls);
 for(const r of rows){
  if(r.netting!=='MASTER'||!present(r.setId)||!present(r.counterpartyId)||!present(r.legalEvidence)||r.enforceable!=='YES'||ids.has(r.id))throw Error('Unresolved SFT master netting eligibility');
  ids.add(r.id);
  const set=sets.get(r.setId)??{setId:r.setId,counterpartyId:r.counterpartyId,delivered:0,received:0};
  if(set.counterpartyId!==r.counterpartyId)throw Error('Mixed counterparties in SFT netting set');
  set.delivered+=r.cashAndSecuritiesDelivered;set.received+=r.cashAndSecuritiesReceived;sets.set(r.setId,set);
 }
 const working=[...sets.values()].map(s=>({...s,counterpartyExposure:Math.max(0,s.delivered-s.received)}));
 const counterpartyExposure=working.reduce((a,s)=>a+s.counterpartyExposure,0);
 if(!Number.isFinite(counterpartyExposure+gross.grossAssets))throw Error('SFT exposure overflow');
 return {working,grossAssets:gross.grossAssets,counterpartyExposure,exposure:gross.grossAssets+counterpartyExposure,previewOnly:true};
}
// Accounting cash netting preview; legal and settlement eligibility must be independently established.
export function previewSftCashNetting(rows){
 const ids=new Set(),working=[];
 for(const r of rows){
  if(!present(r.id)||ids.has(r.id)||!present(r.counterpartyId)||!present(r.evidence)||r.sameSettlementDate!=='YES'||r.enforceable!=='YES'||r.netOrSimultaneousSettlement!=='YES'||[r.cashReceivable,r.cashPayable].some(x=>!Number.isFinite(x)||x<0))throw Error('Unresolved SFT accounting netting eligibility');
  ids.add(r.id);
  working.push({...r,offset:Math.min(r.cashReceivable,r.cashPayable)});
 }
 return {working,offset:working.reduce((s,r)=>s+r.offset,0),previewOnly:true};
}
// Restricted agency SFT preview; only evidenced indemnity limited to counterparty shortfall.
export function previewAgencySft(rows){
 const ids=new Set(),working=[];
 for(const r of rows){
  if(!present(r.id)||ids.has(r.id)||r.role!=='AGENT'||r.indemnityScope!=='COUNTERPARTY_SHORTFALL_ONLY'||r.otherEconomicExposure!=='NO'||!present(r.evidence)||[r.delivered,r.received].some(x=>!Number.isFinite(x)||x<0))throw Error('Unsupported agency SFT: '+r.id);
  ids.add(r.id);
  working.push({...r,exposure:Math.max(0,r.delivered-r.received)});
 }
 const exposure=working.reduce((s,r)=>s+r.exposure,0);
 if(!Number.isFinite(exposure))throw Error('Agency exposure overflow');
 return {working,exposure,previewOnly:true};
}
// Preview: restore assets derecognised under sale accounting before principal SFT measurement.
export function previewSftSaleAccounting(rows,controls){
 const restored=rows.map(r=>{
  if(!['YES','NO'].includes(r.saleAccounting)||!Number.isFinite(r.restorationAmount)||r.restorationAmount<0||r.saleAccounting==='NO'&&r.restorationAmount!==0||r.saleAccounting==='YES'&&(!present(r.restorationEvidence)||r.restorationAmount<=0))throw Error('Unresolved SFT sale accounting: '+r.id);
  return {...r,grossAsset:r.grossAsset+r.restorationAmount,saleAccounting:'NO'};
 });
 const restoration=rows.reduce((s,r)=>s+r.restorationAmount,0);
 if(!Number.isFinite(controls.grossAssetControl)||controls.grossAssetControl<0||!near(rows.reduce((s,r)=>s+r.grossAsset,0),controls.grossAssetControl))throw Error('Original SFT GL control mismatch');
 const result=previewPrincipalSft(restored,{...controls,grossAssetControl:controls.grossAssetControl+restoration});
 return {...result,restoration,originalGrossAssets:controls.grossAssetControl};
}
// Restricted integrated preview: disjoint principal, master-netted and agency populations.
export function previewIntegratedSft({principal=[],master=[],agency=[],controls}){
 const all=[...principal,...master,...agency];
 if(new Set(all.map(r=>r.id)).size!==all.length||!present(controls?.evidence)||!Number.isFinite(controls.grossAssetControl)||controls.grossAssetControl<0)throw Error('Invalid integrated SFT inventory');
 const principalGross=principal.reduce((s,r)=>s+r.grossAsset,0),masterGross=master.reduce((s,r)=>s+r.grossAsset,0);
 if(!near(principalGross+masterGross,controls.grossAssetControl))throw Error('Integrated SFT GL mismatch');
 const p=previewSftSaleAccounting(principal,{...controls,grossAssetControl:principalGross});
 const m=previewSftMasterNetting(master,{...controls,grossAssetControl:masterGross});
 const a=previewAgencySft(agency);
 const exposure=p.exposure+m.exposure+a.exposure;
 if(!Number.isFinite(exposure))throw Error('Integrated SFT exposure overflow');
 return {principal:p,master:m,agency:a,exposure,alreadyInAccountingAssets:controls.grossAssetControl,incrementalExposure:exposure-controls.grossAssetControl,previewOnly:true};
}
export function calculateLeverage(data,{capital,credit,ccr}){
 const legacy=data[legacyLeveragePresentation];
 const legacyModes=data[legacyLeverageMarginModes]||legacy;
 const {asOf,scope,leverageControls:c={},leverageMargins=[]}=data;
 const questions=[];
 const ask=(field,question,row=null)=>questions.push({field,question,row});
 const fields=['grossAccountingAssets','loanAssets','otherAssets','derivativeAssets','assetDeduction'];
 if(c.asOf!==asOf||c.scope!==scope||scope!=='SOLO'||fields.some(key=>!amount(c[key]))||
    !present(c.evidence)||(legacy&&!present(c.noSftEvidence))||!present(c.obsScopeEvidence)||!present(c.derivativePolicyEvidence)){
  ask('leverageControls',legacy?'Supply the dated domestic solo accounting controls, confirm zero SFTs and other unsupported OBS items, and evidence the derivative accounting and leverage treatment.':'Supply the dated domestic solo accounting controls, confirm the scope of other OBS items, and evidence the derivative accounting and leverage treatment.');
 }
 const hasSftInventory=['principal','master','agency'].some(key=>Array.isArray(data.leverageSft?.[key])&&data.leverageSft[key].length>0);
 if(!legacy&&!hasSftInventory&&!present(c.noSftEvidence))ask('noSftEvidence','Evidence the absence of SFTs when no transactions are supplied.');
 if(!capital.ready)ask('leverageCapital','Resolve the eligible Tier 1 numerator and supported asset deductions.');
 if(credit.creditRwa===null)ask('leverageObs','Resolve the linked CBS inventory and commitment terms.');
 if(ccr.rwa===null)ask('leverageDerivatives','Resolve the linked SA-CCR treasury inventory.');
 const loans=(data.facilities??[]).reduce((s,r)=>s+Number(r.drawn)-Number(r.partialWriteOff||0),0);
 if((data.facilities??[]).some(r=>Number(r.partialWriteOff||0)>0))ask('leverageAssets','Reconcile accounting carrying amounts and specific provisions separately for written-off facilities before leverage calculation.');
 const grossPositiveMtm=(data.ccrTrades??[]).reduce((s,r)=>s+Math.max(0,Number(r.mtm)),0);
 if(!near(loans,c.loanAssets)||!near(grossPositiveMtm,c.derivativeAssets)||
    !near(Number(c.loanAssets)+Number(c.otherAssets)+Number(c.derivativeAssets),c.grossAccountingAssets)){
  ask('leverageAssets','Reconcile gross accounting assets to drawn CBS, other GL assets and positive derivative fair values. The supported case has no other accounting offsets.');
 }
 if(capital.ready&&(!near(capital.deducted,c.assetDeduction)||Number(c.assetDeduction)>Number(c.otherAssets))){
  ask('leverageDeduction','Reconcile qualifying Tier 1 asset deductions included in other assets to the capital working.');
 }
 const commitments=[];
 for(const row of data.facilities??[]){
  if(!(Number(row.undrawn)>0))continue;
  const factor=Object.hasOwn(factors,row.commitmentType)?factors[row.commitmentType]:null;
  if(factor===null||!present(row.commitmentEvidence)){
   ask('leverageObs','Supply a supported commitment classification and evidence.',row.id);
   continue;
  }
  commitments.push({id:row.id,notional:Number(row.undrawn),factor,exposure:Number(row.undrawn)*factor});
 }
 for(const row of leverageMargins){
  if(!(data.ccrSets??[]).some(set=>set.id===row.setId))
   ask('leverageMargin','Link the margin treatment to a unique source netting set.',row.setId);
 }
 const derivatives=[],nettingPreviews=[];
 let activeVmAdjustment=0;
 const reconciledTradeIds=new Set();
 for(const set of ccr.workings){
  const decisions=leverageMargins.filter(row=>row.setId===set.setId);
  const [decision]=decisions;
  if(decision?.treatment==='NETTING_OR_VM_RELIEF_CLAIMED'){
   const source=(data.ccrSets??[]).find(x=>x.id===set.setId);
   if(decisions.length===1&&decision.asOf===asOf&&present(decision.evidence)&&decision.nettingReview==='ELIGIBLE_CONFIRMED'&&decision.vmReview==='NO_VM_RELIEF'&&source?.nettingStatus==='ENFORCEABLE'&&new Set(set.trades.map(t=>t.product)).size===1&&source.marginMode===(legacyModes?'UNMARGINED':'UNMARGINED_NO_COLLATERAL')&&Number.isFinite(set.value)&&Number.isFinite(set.current?.addOn)&&set.current.addOn>=0){
    const replacementCost=Math.max(0,set.value),pfe=set.current.addOn;
    nettingPreviews.push({setId:set.setId,replacementCost,pfe,multiplier:1,alpha:1.4,exposure:1.4*(replacementCost+pfe),previewOnly:true});
   }
   if(decisions.length===1&&decision.asOf===asOf&&present(decision.evidence)&&decision.nettingReview==='ELIGIBLE_CONFIRMED'&&decision.vmReview==='CASH_VM_ELIGIBILITY_CONFIRMED'&&['vmNonSegregated','vmDailyExchange','vmCurrencyEligible','vmFullSettlement','vmSingleMna','vmNotAlreadyInMtm'].every(k=>decision[k]==='YES')&&source?.nettingStatus==='ENFORCEABLE'&&present(decision.vmAccountingEvidence)&&[decision.receivedCashVm,decision.postedCashVm,decision.postedVmReceivable].every(amount)){
    try{
     const preview=previewCashVmExposure({netMtm:set.value,receivedCashVm:Number(decision.receivedCashVm),postedCashVm:Number(decision.postedCashVm),postedVmReceivable:Number(decision.postedVmReceivable),aggregatedAddon:set.current?.addOn,evidence:decision.vmAccountingEvidence});
     nettingPreviews.push({setId:set.setId,...preview});
    }catch(e){ask('leverageMargin',e.message,set.setId);}
   }
   const candidate=nettingPreviews.find(p=>p.setId===set.setId);
   if(candidate&&(decision.vmReview==='NO_VM_RELIEF'||(decision.vmReview==='CASH_VM_ELIGIBILITY_CONFIRMED'&&decision.vmActivation==='INDEPENDENT_REVIEW_APPROVED'&&source?.marginMode===(legacyModes?'MARGINED':'DAILY_BILATERAL_CASH_INR')&&new Set(set.trades.map(t=>t.product)).size===1))&&decision.nettingActivation==='INDEPENDENT_REVIEW_APPROVED'&&present(decision.activationEvidence)&&set.trades.every(t=>present(t.id)&&!reconciledTradeIds.has(t.id)&&(data.ccrTrades??[]).filter(x=>x.id===t.id&&Number(x.mtm)===Number(t.mtm)).length===1)&&new Set(set.trades.map(t=>t.id)).size===set.trades.length){
    activeVmAdjustment+=candidate.postedVmReceivableAdjustment??0;
    for(const t of set.trades)reconciledTradeIds.add(t.id);
    derivatives.push({...candidate,id:set.setId,tradeIds:set.trades.map(t=>t.id),previewOnly:false,evidence:decision.activationEvidence});
    nettingPreviews.splice(nettingPreviews.indexOf(candidate),1);
   }else ask('leverageMargin','Leverage-specific netting or cash VM relief requires separate regulatory eligibility and calculation review.',set.setId);continue;
  }
  if(decisions.length!==1||decision.asOf!==asOf||decision.treatment!=='NO_VM_OFFSET'||
     !present(decision.evidence)||Number(set.evidence.variationMargin??0)<0){
   ask('leverageMargin','Provide dated leverage-specific evidence of unadjusted fair values, no posted margin adjustment and no claimed cash variation margin relief.',set.setId);
   continue;
  }
  for(const trade of set.trades){
   if(reconciledTradeIds.has(trade.id)||!(data.ccrTrades??[]).some(x=>x.id===trade.id)||!Number.isFinite(Number(trade.mtm))||!Number.isFinite(trade.addon)||trade.addon<0){ask('leverageDerivatives','Reconcile unique derivative trade, signed fair value and nonnegative add-on.',trade.id);continue;}
   reconciledTradeIds.add(trade.id);
   const replacementCost=Math.max(0,Number(trade.mtm));
   const pfe=trade.addon*Math.abs(trade.supervisoryDelta??1);
   if(!Number.isFinite(pfe)||pfe<0){ask('leverageDerivatives','Resolve supervisory delta and PFE.',trade.id);continue;}
   derivatives.push({id:trade.id,setId:set.setId,product:trade.product,replacementCost,pfe,
    multiplier:1,alpha:1.4,exposure:1.4*(replacementCost+pfe),evidence:decision.evidence});
  }
 }
 if(reconciledTradeIds.size!==(data.ccrTrades??[]).length)ask('leverageDerivatives','Reconcile every source derivative exactly once to the leverage workings.');
 if(activeVmAdjustment>Number(c.otherAssets)-Number(c.assetDeduction))ask('leverageAssets','Approved posted VM receivables exceed available reconciled accounting assets.');
 let onBalance=Number(c.grossAccountingAssets)-Number(c.derivativeAssets)-Number(c.assetDeduction)-activeVmAdjustment;
 const obs=commitments.reduce((s,r)=>s+r.exposure,0);
 const derivative=derivatives.reduce((s,r)=>s+r.exposure,0);
 let activeSft=0,sftAccountingAssets=0;
 let sftPreview=null;
 if(data.leverageSft){
  try{
   sftPreview=previewIntegratedSft(data.leverageSft);
   if(sftPreview.alreadyInAccountingAssets>Number(c.otherAssets))throw Error('SFT accounting assets exceed reconciled other assets');
   sftPreview={...sftPreview,indicativeDenominator:onBalance+obs+derivative+sftPreview.incrementalExposure};
  }catch(e){ask('leverageSft',e.message);sftPreview=null;}
  if(sftPreview&&data.leverageSft.controls.activation==='INDEPENDENT_REVIEW_APPROVED'&&present(data.leverageSft.controls.activationEvidence)&&sftPreview.alreadyInAccountingAssets<=Number(c.otherAssets)-Number(c.assetDeduction)-activeVmAdjustment){
   if(!legacy){
    sftAccountingAssets=sftPreview.alreadyInAccountingAssets;
    onBalance-=sftAccountingAssets;
   }
   activeSft=legacy?sftPreview.incrementalExposure:sftPreview.exposure;
   sftPreview={...sftPreview,activated:true};
  }else ask('leverageSft','Nonzero SFT perimeter requires regulatory eligibility and accounting reconciliation before live denominator release.');
 }
 const exposure=(onBalance+obs+derivative)+activeSft;
 if(!Number.isFinite(exposure)||exposure<=0)ask('leverageExposure','Supply a reconciled positive exposure denominator.');
 const previewSets=new Set(nettingPreviews.map(p=>p.setId));
 const grossCoverage=derivatives.flatMap(t=>t.tradeIds??[t.id]);
 const coveredIds=new Set(grossCoverage);
 const sourceIds=new Set((data.ccrTrades??[]).map(t=>t.id));
 let exactCoverage=sourceIds.size===(data.ccrTrades??[]).length&&coveredIds.size===grossCoverage.length;
 for(const set of ccr.workings)if(previewSets.has(set.setId))for(const trade of set.trades){
  if(coveredIds.has(trade.id)||!sourceIds.has(trade.id))exactCoverage=false;
  coveredIds.add(trade.id);
 }
 exactCoverage=exactCoverage&&coveredIds.size===sourceIds.size&&[...coveredIds].every(id=>sourceIds.has(id));
 const vmAdjustment=nettingPreviews.reduce((sum,p)=>sum+(p.postedVmReceivableAdjustment??0),0);
 const sftAdjustment=sftPreview?.activated?0:sftPreview?.incrementalExposure??0;
 const previewExposure=exposure+nettingPreviews.reduce((sum,p)=>sum+p.exposure,0)+sftAdjustment-vmAdjustment;
 const combinedPreview=(nettingPreviews.length||sftPreview)&&new Set(nettingPreviews.map(p=>p.setId)).size===nettingPreviews.length&&questions.every(q=>['leverageMargin','leverageSft','leverageDerivatives'].includes(q.field))&&exactCoverage&&(!data.leverageSft||sftPreview)&&vmAdjustment+(sftPreview?.alreadyInAccountingAssets??0)<=Number(c.otherAssets)-Number(c.assetDeduction)-activeVmAdjustment&&Number.isFinite(previewExposure)&&previewExposure>0?{exposure:previewExposure,vmAdjustment,sftAdjustment,indicativeRatioPct:capital.ready?100*capital.tier1/previewExposure:null,previewOnly:true,unresolvedQuestions:questions.length}:null;
 const quarterEnd=/(03-31|06-30|09-30|12-31)$/.test(asOf??'');
 const ready=!questions.length;
 const ratio=ready?100*capital.tier1/exposure:null;
 return {rule,clauses:'262(5), 265–267A and 269',questions,commitments,derivatives,nettingPreviews,sftPreview,combinedPreview,quarterEnd,
  result:ready?{onBalance,obs,derivative,activeVmAdjustment,...(legacy?{}:{sftAccountingAssets}),sft:activeSft,exposure,tier1:capital.tier1,
   indicativeRatioPct:ratio,quarterEndRatioPct:quarterEnd?ratio:null}:null};
}
