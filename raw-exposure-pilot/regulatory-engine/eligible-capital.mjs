import {calculateHoldingThresholds,previewCombinedHoldings} from './holding-thresholds.mjs';
import {reconcileHoldingDeductions,applyCorrespondingDeductions,reconcileResidualCoverage,reconcileHoldingLeverage,calculateBankingHoldingResiduals} from './capital-deduction-waterfall.mjs';
import {reportingRegime} from './rule-applicability.mjs';
import {capitalConservation} from '../capital-buffer.mjs';

export const capitalFields={
 capitalHoldings:['id','issuerId','instrumentId','tier','carryingValue','ownershipPct','reciprocal','book','eligibility','significantEligibility','evidence'],
 capitalInstruments:['id','kind','gross','issueDate','maturityDate','paidUp','rupee','perpetual','subordinated','unsecured','noFunding','lossAbsorption','noRedemptionIncentive','discretionaryPayments','eligibleTerms','evidence'],
 capitalAdjustments:['id','kind','gross','dtl','dtlExtinguished','notAlreadyReflected','evidence'],
 capitalControls:['asOf','scope','scopeEvidence','commonEquity','reserves','at1Debt','tier2Debt','generalProvisions','grossGoodwill','grossIntangible','lossDta','eligibleDtl','controlEvidence','bufferScope','creditRwaEvidence','projectionApproval','leverageAssetEvidence','holdingsGross','holdingsEvidence','holdingsAdjustedCet1','holdingsCapitalBasis','holdingsBasisEvidence','significantAdjustedCet1','holdingLeverageAssetDeduction','holdingLeverageEvidence','holdingActivation','holdingActivationEvidence','timingDtaGross','dtaDtlPools']
};
const treatment={
 COMMON_EQUITY:['commonEquity','¶12'],
 RESERVES:['reserves','¶12'],
 AT1_DEBT:['at1Debt','¶16(iii), ¶20 and ¶26'],
 TIER2_DEBT:['tier2Debt','¶21(ii), ¶24 Table 2 and ¶26'],
 GENERAL_PROVISION:['generalProvisions','¶21(i)'],
 GOODWILL:['grossGoodwill','¶28(1)'],
 INTANGIBLE:['grossIntangible','¶28(1)'],
 LOSS_DTA:['lossDta','¶28(2)(i)'],
 TIMING_DTA:['timingDtaGross','¶28(2)(ii)–(vi)']
};
const n=x=>x==null||String(x).trim()===''?NaN:Number(x);
const has=x=>typeof x==='string'&&x.trim()!=='';
const money=x=>Number.isFinite(n(x))&&n(x)>=0;
const yes=(r,keys)=>keys.every(k=>r[k]==='YES');
const date=x=>/^\d{4}-\d\d-\d\d$/.test(x??'')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const near=(a,b)=>Math.abs(a-b)<1e-7;

export function anniversary(iso,years){
 const [y,m,d]=iso.split('-').map(Number);
 const end=new Date(Date.UTC(y+years,m,0)).getUTCDate();
 return new Date(Date.UTC(y+years,m-1,Math.min(d,end))).toISOString().slice(0,10);
}
export function tier2Recognition(asOf,maturity){
 if(!date(asOf)||!date(maturity))return null;
 for(let year=5;year>0;year--)if(maturity>=anniversary(asOf,year))return year/5;
 return 0;
}

function validateDtaOffsets(adjustments,control){
 const taxRows=adjustments.filter(r=>['LOSS_DTA','TIMING_DTA'].includes(r.kind));
 const claims=taxRows.filter(r=>Number(r.dtl)>0);
 if(!claims.length&&!has(control))return;
 const pools=JSON.parse(control);
 if(!Array.isArray(pools)||!pools.length||new Set(pools.map(p=>p?.id)).size!==pools.length||new Set(pools.map(p=>p?.taxAuthority)).size!==pools.length)
  throw Error('Supply unique, independently reconciled DTL pools.');
 const covered=new Set();
 for(const p of pools){
  if(!has(p.id)||!has(p.taxAuthority)||p.sameTaxAuthority!=='YES'||p.offsetPermitted!=='YES'||p.excludedFromOtherDeductions!=='YES'||!has(p.evidence)||
     !money(p.amount)||!Array.isArray(p.dtaIds)||!p.dtaIds.length)
   throw Error('Evidence same tax authority, permitted offset and no reuse of DTL for other deductions.');
  const rows=p.dtaIds.map(id=>{
   const matches=taxRows.filter(r=>r.id===id);
   if(matches.length!==1||covered.has(id)||!money(matches[0].gross)||!money(matches[0].dtl))throw Error('Invalid or duplicate DTA pool member.');
   covered.add(id);
   return matches[0];
  });
  const gross=rows.reduce((sum,r)=>sum+Number(r.gross),0);
  if(!(gross>0)||Number(p.amount)>gross||rows.some(r=>!near(Number(r.dtl),Number(p.amount)*Number(r.gross)/gross)))
   throw Error('Reconcile the DTL pool and allocate offsets pro rata to gross DTA.');
 }
 if(taxRows.some(r=>Number(r.gross)>0&&!covered.has(r.id)))throw Error('Reconcile every positive DTA with exactly one tax authority pool, including zero-offset pools.');
}

export function assessEligibleCapital(input,{totalRwa,creditRwa,numeratorOnly=false,aprilProvisionBasis=null}){
 const {capitalInstruments:instruments=[],capitalAdjustments:adjustments=[],capitalHoldings:holdings=[],capitalResidualAllocations=[],capitalHoldingRiskWeights=[],capitalHoldingMarketPositions,capitalControls:c={}}=input;
 const active=input.capitalEngineScope==='SOLO_CAPITAL'||input.capitalControls!==undefined||instruments.length>0||adjustments.length>0;
 if(!active)return {active:false,ready:false,questions:[],working:[]};
 const questions=[],working=[],ids=new Set();
 const ask=(section,row,field,message)=>questions.push({section,row,field,message,effect:'Regulatory capital assessment'});
 const asOf=input.asOf;
 const control=(field,message)=>ask('capitalControls',null,field,message);
 if(numeratorOnly){
  if(reportingRegime(asOf).id!=='APRIL_2027'||c.asOf!==asOf)control('asOf','Provide same-date April 2027 capital controls.');
  if(input.scope!=='SOLO')control('scopeEvidence','The supported capital numerator requires the domestic solo perimeter.');
  if(money(c.generalProvisions)&&n(c.generalProvisions)>0&&!aprilProvisionBasis?.ready)
   control('generalProvisions','Recognition requires the final eligible credit RWA cap basis. The numerator is withheld for a nonzero claim.');
 }else if(asOf!=='2026-10-07'||c.asOf!==asOf)control('asOf','Use same-date controls for the 7 October 2026 rule pack.');
 if(c.scope!=='DOMESTIC_SOLO'||!has(c.scopeEvidence))control('scopeEvidence','Confirm domestic solo scope and document that no unsupported instruments, deductions or prudential adjustments are omitted.');
 if(!numeratorOnly&&c.bufferScope!=='DOMESTIC_CCB_ONLY')control('bufferScope','Confirm CCB-only applicability. D-SIB, countercyclical and supervisory overlays require a separate determination.');
 if(!numeratorOnly&&(!Number.isFinite(totalRwa)||totalRwa<=0||!Number.isFinite(creditRwa)||creditRwa<0||creditRwa>totalRwa||!has(c.creditRwaEvidence)))
  control('creditRwaEvidence','Reconcile total RWA and the applicable standardised credit RWA basis from the integrated engine. Document the provision cap perimeter.');
 if(!has(c.controlEvidence))control('controlEvidence','Supply the independently signed finance GL and instrument register control.');
 const holdingIds=new Set(),holdingWorking=[];
 if(holdings.length||c.holdingsGross!==undefined){
  if(!money(c.holdingsGross)||!has(c.holdingsEvidence))control('holdingsGross','Provide independent financial institution capital holdings GL reconciliation.');
  for(const [i,h] of holdings.entries()){
   if(!has(h.id)||holdingIds.has(h.id)||!has(h.issuerId)||!has(h.instrumentId)||!['CET1','AT1','TIER2'].includes(h.tier)||!money(h.carryingValue)||!money(h.ownershipPct)||n(h.ownershipPct)>100||!['YES','NO'].includes(h.reciprocal)||!['HFT','BANKING'].includes(h.book)||!has(h.evidence)){
    ask('capitalHoldings',i,'evidence','Supply unique holding ID, issuer, instrument, capital tier, carrying amount, ownership, reciprocal status, book and evidence.');continue;
   }
   holdingIds.add(h.id);holdingWorking.push({...h,carryingValue:n(h.carryingValue),ownershipPct:n(h.ownershipPct)});
  }
  if(!near(holdingWorking.reduce((a,h)=>a+h.carryingValue,0),n(c.holdingsGross)))control('holdingsGross','Reconcile all holding carrying values to independent GL total.');

 }
 const allowTaxOffsets=numeratorOnly&&c.holdingActivation==='COVERED_BANKING_HOLDINGS';
 if(allowTaxOffsets){
  try{validateDtaOffsets(adjustments,c.dtaDtlPools);}
  catch(error){control('dtaDtlPools',error instanceof SyntaxError?'Enter valid DTL pool JSON.':error.message);}
 }
 const sums=Object.fromEntries([...Object.values(treatment).map(([k])=>k),'eligibleDtl'].map(k=>[k,0]));
 const assets=['GOODWILL','INTANGIBLE','LOSS_DTA'];
 const adjustmentTypes=[...assets,'TIMING_DTA'];
 for(const [section,rows] of [['capitalInstruments',instruments],['capitalAdjustments',adjustments]]){
  for(const [i,row] of rows.entries()){
   const start=questions.length;
   const prompt=(field,message)=>ask(section,i,field,(row.id||'Source row')+' · '+message);
   if(!has(row.id)||ids.has(row.id))prompt('id','Supply a globally unique source line ID.');
   ids.add(row.id);
   const map=Object.hasOwn(treatment,row.kind)?treatment[row.kind]:null;
   if(!map||adjustmentTypes.includes(row.kind)!==(section==='capitalAdjustments')){
    prompt('kind','Classify the source line under a supported capital, provision or deduction type.');
    continue;
   }
   const [key,reference]=map;
   if(!money(row.gross)||!has(row.evidence))prompt('evidence','Supply the non-negative GL amount in ₹ crore and source evidence.');
   const gross=n(row.gross);
   let recognised=gross,dtl=0;
   if(row.kind==='AT1_DEBT'||row.kind==='TIER2_DEBT'){
    const common=['paidUp','rupee','subordinated','unsecured','noFunding','lossAbsorption','noRedemptionIncentive','eligibleTerms'];
    if(!yes(row,common)||!date(row.issueDate)||row.issueDate>asOf)
     prompt('eligibleTerms','Confirm paid-up INR issue, subordination, unsecured terms, no bank funding or redemption incentive, loss absorption and approved terms; provide the issue date.');
    if(row.kind==='AT1_DEBT'&&(row.maturityDate||!yes(row,['perpetual','discretionaryPayments'])))
     prompt('perpetual','Provide evidence of perpetual terms and fully discretionary distributions. Leave maturity blank.');
    if(row.kind==='TIER2_DEBT'){
     if(!date(row.maturityDate)||row.maturityDate<=asOf||date(row.issueDate)&&row.maturityDate<anniversary(row.issueDate,5))
      prompt('maturityDate','Provide a live maturity and verify original tenor of at least five years.');
     recognised=gross*tier2Recognition(asOf,row.maturityDate);
    }
   }else if(section==='capitalAdjustments'){
    dtl=n(row.dtl);
    if(row.kind==='TIMING_DTA'&&(!numeratorOnly||c.holdingActivation!=='COVERED_BANKING_HOLDINGS'))
     prompt('dtl','Timing-difference DTA requires the covered April treatment.');
    if(!money(row.dtl)||dtl>gross||(dtl>0&&(['TIMING_DTA','LOSS_DTA'].includes(row.kind)?!allowTaxOffsets:row.dtlExtinguished!=='YES')))
     prompt('dtl','Enter zero or reconcile an eligible associated DTL that extinguishes on impairment or derecognition. DTA offsets require qualifying tax pool evidence.');
    if(row.notAlreadyReflected!=='YES')prompt('notAlreadyReflected','Confirm this deduction has not already been reflected in reported CET1 sources.');
    recognised=gross-dtl;
   }else if(row.eligibleTerms!=='YES')
    prompt('eligibleTerms','Certify the eligible equity or reserve treatment. For general provisions confirm unidentified losses and no offset against gross NPAs.');
   if(questions.length!==start)continue;
   sums[key]+=gross;sums.eligibleDtl+=dtl;
   working.push({id:row.id,kind:row.kind,gross,dtl,recognised,reference,evidence:row.evidence});
  }
 }
 if(!instruments.some(x=>x.kind==='COMMON_EQUITY'))ask('capitalInstruments',null,'kind','Supply the qualifying issued common equity line.');
 for(const [key,value] of Object.entries(sums))
  if(!(key==='timingDtaGross'&&value===0&&!has(String(c[key]??'')))&&(!money(c[key])||!near(n(c[key]),value)))control(key,'Reconcile the independent gross control for '+key+' to the source rows. Enter zero explicitly if absent.');
 if(questions.length)return {active:true,ready:false,questions,working,holdingWorking};
 const amount=kind=>working.filter(x=>x.kind===kind).reduce((a,x)=>a+x.recognised,0);
 const deducted=assets.reduce((a,kind)=>a+amount(kind),0);
 let cet1=amount('COMMON_EQUITY')+amount('RESERVES')-deducted;
 let at1=amount('AT1_DEBT');const tier2Debt=amount('TIER2_DEBT');
 const provisionCap=numeratorOnly?aprilProvisionBasis?.cap??null:.0125*creditRwa;
 const provisions=provisionCap===null?0:Math.min(amount('GENERAL_PROVISION'),provisionCap);
 let tier2=tier2Debt+provisions,holdingAssessment=null;
 const timingDta=working.filter(w=>w.kind==='TIMING_DTA'&&w.gross>0);
 if(numeratorOnly&&((c.holdingActivation==='COVERED_BANKING_HOLDINGS'&&(timingDta.length||holdingWorking.some(h=>h.carryingValue>0)))||aprilProvisionBasis?.ready)){
  return {active:true,ready:false,questions,working,holdingWorking,preHoldingCapital:{CET1:cet1,AT1:at1,TIER2:tier2},deducted,...(timingDta.length?{timingDta}:{}),...(aprilProvisionBasis?.ready?{grossGeneralProvisions:amount('GENERAL_PROVISION')}: {})};
 }
 if(holdingWorking.some(h=>h.carryingValue>0)){
  try{
   if(!numeratorOnly||!has(c.holdingsBasisEvidence)||!money(c.holdingsAdjustedCet1)||!money(c.holdingsCapitalBasis))throw Error('Restricted April numerator preview requires independently evidenced threshold bases');
   const basis={adjustedCet1:n(c.holdingsAdjustedCet1),totalCapitalBeforeHoldings:n(c.holdingsCapitalBasis)};
   const thresholds=holdingWorking.some(h=>h.reciprocal==='NO'&&h.ownershipPct>10)?previewCombinedHoldings(holdingWorking,{...basis,significantAdjustedCet1:n(c.significantAdjustedCet1),basisEvidence:c.holdingsBasisEvidence}):calculateHoldingThresholds(holdingWorking,basis);
   const reconciliation=reconcileHoldingDeductions(holdingWorking,thresholds.decisions);
   const waterfall=applyCorrespondingDeductions({CET1:cet1,AT1:at1,TIER2:tier2},reconciliation.deductions);
   holdingAssessment={thresholds,reconciliation,waterfall,previewOnly:true};
   if(capitalHoldingRiskWeights.length&&capitalResidualAllocations.length)throw Error('Use one residual RWA allocation method only');
   const trading=capitalHoldingMarketPositions&&!capitalResidualAllocations.length&&reconciliation.working.some(w=>w.residual>0&&holdingWorking.some(h=>h.id===w.holdingId&&h.book==='HFT'));
   if(trading){
    const banking=holdingWorking.filter(h=>h.book==='BANKING');
    const working=reconciliation.working.filter(w=>banking.some(h=>h.id===w.holdingId));
    holdingAssessment.residualCoverage=calculateBankingHoldingResiduals(working,banking,capitalHoldingRiskWeights.map(w=>({...w,riskWeightPct:n(w.riskWeightPct)})));
    holdingAssessment.residualCoverage.tradingRwaPending=true;
   }else{
    holdingAssessment.residualCoverage=capitalHoldingRiskWeights.length?calculateBankingHoldingResiduals(reconciliation.working,holdingWorking,capitalHoldingRiskWeights.map(w=>({...w,riskWeightPct:n(w.riskWeightPct)}))):reconcileResidualCoverage(reconciliation.working,holdingWorking,capitalResidualAllocations);
   }
   if(c.holdingLeverageAssetDeduction!==undefined||c.holdingLeverageEvidence!==undefined)holdingAssessment.leverage=reconcileHoldingLeverage(waterfall,{accountingAssetDeduction:n(c.holdingLeverageAssetDeduction),evidence:c.holdingLeverageEvidence});
  }catch(e){control('holdingsEvidence',e.message);}
  if(!questions.length&&holdingAssessment?.leverage&&c.holdingActivation==='INDEPENDENT_REVIEW_APPROVED'&&has(c.holdingActivationEvidence)&&holdingWorking.every(h=>h.reciprocal==='YES')&&holdingAssessment.reconciliation.working.every(h=>h.residual===0)&&near(holdingAssessment.leverage.unallocatedTier1Reduction,0)){
   const w=holdingAssessment.waterfall;
   return {active:true,ready:false,questions:[{section:'capitalControls',row:null,field:'holdingActivation',message:'Approved fully deducted reciprocal holdings: downstream leverage and exposure exclusion linkage required before release.',effect:'Regulatory capital assessment'}],working,holdingWorking,holdingAssessment,approvedHoldingCapital:{cet1:w.remaining.CET1,at1:w.remaining.AT1,tier1:w.tier1,tier2:w.remaining.TIER2,total:w.total,leverageAssetDeduction:holdingAssessment.leverage.accountingAssetDeduction}};
  }
  control('holdingsEvidence','Holding deduction preview only: regulatory basis and residual RWA linkage require release validation.');
  return {active:true,ready:false,questions,working,holdingWorking,holdingAssessment};
 }
 const tier1=cet1+at1,total=tier1+tier2;
 return {active:true,ready:true,questions,working,holdingWorking,cet1,at1,tier1,tier2Debt,tier2,total,deducted,provisions,provisionCap,
  totalRwa,creditRwa,conservation:numeratorOnly?null:capitalConservation(totalRwa,cet1,at1,tier2)};
}

// Covered April scenario for direct banking-book positions within paragraph 28(8).
export function assessCoveredBankingHoldings(input,holdings,capital,timingDta=[]){
 const {capitalControls:c,capitalHoldingRiskWeights:weights=[],capitalResidualAllocations=[]}=input;
 const significantDebt=h=>h.eligibility==='DIRECT_SIGNIFICANT_NON_EQUITY_NO_MANDATORY_CET1_DEDUCTION'&&
  h.significantEligibility==='INDEPENDENTLY_CONFIRMED'&&h.reciprocal==='NO'&&['AT1','TIER2'].includes(h.tier);
 const significantEquity=h=>h.eligibility==='DIRECT_SIGNIFICANT_COMMON_SHARES_NO_MANDATORY_CET1_DEDUCTION'&&
  h.significantEligibility===(timingDta.length?'INDEPENDENTLY_CONFIRMED_JOINT_TIMING_DTA':'INDEPENDENTLY_CONFIRMED_NO_TIMING_DTA')&&h.reciprocal==='NO'&&h.tier==='CET1';
 const significantHolding=h=>significantDebt(h)||significantEquity(h);
 if(((holdings.length||timingDta.length)&&!has(c.holdingActivationEvidence))||capitalResidualAllocations.length||holdings.some(h=>(h.book!=='BANKING'&&(h.book!=='HFT'||significantHolding(h)))||
    (!significantHolding(h)&&(h.ownershipPct>10||h.eligibility!=='DIRECT_NONAFFILIATE_NO_MANDATORY_CET1_DEDUCTION'))))
  throw Error('Confirm a supported direct holding and book classification and review mandatory CET1 deduction exceptions.');
 if(new Set(holdings.map(h=>h.instrumentId)).size!==holdings.length)throw Error('Duplicate holding instrument.');
 const significant=holdings.filter(significantHolding);
 const commonShares=significant.filter(significantEquity);
 const eligible=holdings.filter(h=>!significantHolding(h)).map(h=>({...h,eligibility:'DIRECT_OUTSIDE_CONSOLIDATION_CONFIRMED'}));
 const ordinary=eligible.filter(h=>h.reciprocal==='NO');
 const reciprocalDeductions={CET1:0,AT1:0,TIER2:0};
 for(const h of eligible.filter(h=>h.reciprocal==='YES'))reciprocalDeductions[h.tier]+=h.carryingValue;
 const adjustedCet1=Math.max(0,applyCorrespondingDeductions(capital,reciprocalDeductions).remaining.CET1);
 const totalCapitalBeforeHoldings=capital.CET1+capital.AT1+capital.TIER2;
 const thresholds=calculateHoldingThresholds(eligible,{adjustedCet1,totalCapitalBeforeHoldings});
 const timingDtaAmount=timingDta.reduce((sum,w)=>sum+w.recognised,0);
 let timingDtaDeduction=0,timingDtaRwa=0;
 if(significant.length||timingDta.length){
  const gross=holdings.reduce((sum,h)=>sum+h.carryingValue,0);
  if(!Number.isFinite(gross)||gross>thresholds.limit+1e-8)throw Error('Overall investment limit breached; separate treatment required');
  thresholds.gross=gross;
  const debtDecisions=significant.filter(significantDebt).map(h=>({holdingId:h.id,tier:h.tier,amount:h.carryingValue,evidence:h.evidence}));
  thresholds.decisions.push(...debtDecisions);
  if(commonShares.length||timingDta.length){
   const prior=reconcileHoldingDeductions([...eligible,...significant.filter(significantDebt)],thresholds.decisions);
   const cet1BeforeCommonShares=applyCorrespondingDeductions(capital,prior.deductions).remaining.CET1;
   const commonShareAmount=commonShares.reduce((sum,h)=>sum+h.carryingValue,0);
   const cet1AfterFullDeduction=cet1BeforeCommonShares-commonShareAmount-timingDtaAmount;
   // RBI C-2 and D-1 use the same opening CET1 basis for the ordinary and significant share thresholds.
   const individualLimit=.1*Math.max(0,ordinary.length?adjustedCet1:cet1BeforeCommonShares);
   const timingDtaIndividualLimit=.1*Math.max(0,cet1BeforeCommonShares);
   const aggregateLimit=Math.max(0,cet1AfterFullDeduction)*15/85;
   const equityBeforeAggregate=Math.min(commonShareAmount,individualLimit);
   const dtaBeforeAggregate=Math.min(timingDtaAmount,timingDtaIndividualLimit);
   const beforeAggregate=equityBeforeAggregate+dtaBeforeAggregate;
   const scale=beforeAggregate>aggregateLimit?aggregateLimit/beforeAggregate:1;
   const recognised=equityBeforeAggregate*scale;
   const timingDtaRecognised=dtaBeforeAggregate*scale;
   timingDtaDeduction=timingDtaAmount-timingDtaRecognised;
   timingDtaRwa=timingDtaRecognised*2.5;
   if(timingDta.length){
    thresholds.limit=.1*(totalCapitalBeforeHoldings-timingDtaDeduction);
    if(gross>thresholds.limit+1e-8)throw Error('Overall investment limit breached after timing-difference DTA deduction.');
   }
   if(timingDta.length)thresholds.timingDifferenceDta={amount:timingDtaAmount,individualLimit:timingDtaIndividualLimit,recognised:timingDtaRecognised,deducted:timingDtaDeduction,rwa:timingDtaRwa};
   const deducted=commonShareAmount-recognised;
   if(commonShares.length)thresholds.significantCommonShares={commonShareAmount,cet1BeforeCommonShares,cet1AfterFullDeduction,individualLimit,aggregateLimit,recognised,deducted};
   thresholds.decisions.push(...commonShares.map(h=>({holdingId:h.id,tier:h.tier,amount:commonShareAmount?h.carryingValue*(deducted/commonShareAmount):0,evidence:h.evidence})));
  }
 }
 const reconciliation=reconcileHoldingDeductions(holdings,thresholds.decisions);
 const waterfall=applyCorrespondingDeductions(capital,{...reconciliation.deductions,CET1:reconciliation.deductions.CET1+timingDtaDeduction});
 const bankHoldings=holdings.filter(h=>h.book==='BANKING');
 const residualHoldings=[...ordinary,...commonShares].filter(h=>h.book==='BANKING');
 const riskWeights=residualHoldings.filter(h=>h.carryingValue>0).map(h=>{
  const matches=weights.filter(w=>w.holdingId===h.id);
  const weight=matches[0],expected=h.tier==='CET1'?250:150;
  if(matches.length!==1||n(weight.riskWeightPct)!==expected||weight.approval!=='INDEPENDENT_REVIEW_APPROVED'||!has(weight.evidence))
   throw Error('Verify the applicable April residual risk weight for '+h.id);
  return {...weight,riskWeightPct:expected};
 });
 if(weights.some(w=>!residualHoldings.some(h=>h.id===w.holdingId)))throw Error('Orphan residual risk weight.');
 // RBI's C-3 illustration apportions the residual by tier before book allocation.
 // This banking-book path verifies a single risk weight within each supported tier.

 const residual=calculateBankingHoldingResiduals(reconciliation.working.filter(w=>bankHoldings.some(h=>h.id===w.holdingId)),bankHoldings,riskWeights.filter(w=>reconciliation.working.some(r=>r.holdingId===w.holdingId&&r.residual>0)));
 if(timingDta.length){
  residual.timingDtaCreditRwa=timingDtaRwa;
  residual.creditRwa+=timingDtaRwa;
 }
 return {preHoldingCapital:capital,thresholds,reconciliation,waterfall,residual};
}

// The provision raises pre-deduction Tier 2 and can change the credit residual.
export function assessCoveredCapitalWithProvisions(input,holdings,gross,timingDta,basis){
 if(!basis)return assessCoveredBankingHoldings(input,holdings,gross,timingDta);
 const {creditRwa,ccrRwa,ccrTreatment,grossProvisions}=basis;
 if(![creditRwa,ccrRwa,grossProvisions].every(x=>Number.isFinite(x)&&x>=0)||
    !['INCLUDED','EXCLUDED'].includes(ccrTreatment))throw Error('Resolve the general-provision basis.');
 const base=creditRwa+(ccrTreatment==='INCLUDED'?ccrRwa:0);
 let amount=grossProvisions;
 for(let i=0;i<48;i++){
  const result=assessCoveredBankingHoldings(input,holdings,{...gross,TIER2:gross.TIER2+amount},timingDta);
  const rwa=base+result.residual.creditRwa,cap=rwa*.0125;
  const next=Math.min(grossProvisions,cap);
  if(near(next,amount))return {...result,preHoldingCapital:gross,provision:{...basis,rwa,cap,recognised:amount}};
  amount=next;
 }
 throw Error('General-provision recognition and holding deductions did not reconcile.');
}

export function projectEligibleCapital(input,capital,point,openingCet1,loanCreditRwa){
 if(capital.holdingAssessment||input.capitalHoldings?.some(h=>Number(h.carryingValue)>0))throw Error('Investment deductions require a separately reconciled annual holding and threshold projection; static Tier 2 reconstruction is not supported.');
 const asOf=anniversary(input.asOf,point.year);
 const creditRwa=(point.projectedCreditRwa??loanCreditRwa*point.growth)+(capital.creditRwa-loanCreditRwa);
 const provisionCap=.0125*creditRwa;
 const grossProvisions=capital.working.filter(x=>x.kind==='GENERAL_PROVISION').reduce((a,x)=>a+x.gross,0);
 const provisions=Math.min(grossProvisions,provisionCap);
 const debt=input.capitalInstruments.filter(x=>x.kind==='TIER2_DEBT').map(x=>{
  const factor=tier2Recognition(asOf,x.maturityDate);
  return {id:x.id,maturityDate:x.maturityDate,factor,recognised:n(x.gross)*factor};
 });
 const tier2=provisions+debt.reduce((a,x)=>a+x.recognised,0);
 const scenario=(previous,rwa)=>{
  const cet1=capital.cet1+(previous-openingCet1),at1=capital.at1;
  const tier1=cet1+at1,total=tier1+tier2;
  return {cet1,at1,tier1,tier2,total,conservation:capitalConservation(rwa,cet1,at1,tier2)};
 };
 return {asOf,creditRwa,provisionCap,provisions,debt,
  base:scenario(point.baseCapital,point.baseRwa??point.rwa),stress:scenario(point.stressedCapital,point.rwa)};
}

 // Annual management preview: gross pre-holding capital and residual RWA bases must be independently reconciled.
 export function previewAnnualHoldingCapital(periods){
 if(!Array.isArray(periods)||periods.length<1||periods.length>5)throw Error('Supply one to five annual periods');
 return periods.map((p,i)=>{
  if(p.year!==i+1||!has(p.evidence)||!Number.isFinite(p.baseRwaExcludingHoldings)||p.baseRwaExcludingHoldings<=0)throw Error('Invalid annual holding projection controls');
  const thresholds=previewCombinedHoldings(p.holdings,p.basis);
  const reconciliation=reconcileHoldingDeductions(p.holdings,thresholds.decisions);
  const waterfall=applyCorrespondingDeductions(p.preHoldingCapital,reconciliation.deductions);
  const residual=reconcileResidualCoverage(reconciliation.working,p.holdings,p.residualAllocations);
  const rwa=p.baseRwaExcludingHoldings+residual.creditRwa+residual.marketRwa;
  if(!Number.isFinite(rwa)||rwa<=0)throw Error('Invalid projected RWA');
  return {year:p.year,thresholds,reconciliation,waterfall,residual,rwa,cet1Ratio:100*waterfall.remaining.CET1/rwa,tier1Ratio:100*waterfall.tier1/rwa,crar:100*waterfall.total/rwa,previewOnly:true};
 });
 }
