import {adcWeight,finishedPropertyWeight,otherPropertyWeight,mixedPropertyWeight,sharedFinishedPropertyWeight,sharedMixedPropertyWeight} from './real-estate-2027.mjs';
import {specialisedWeight} from './specialised-lending-2027.mjs';
import {retailPortfolio,retailWeight,msmeRetailWeight} from './retail-2027.mjs';
import {financialCrm} from './financial-crm-2027.mjs';
import {registerWeight} from './rating-register-2027.mjs';
import {reportingRegime} from './rule-applicability.mjs';

export const creditRule = {
 id:'DOR.CRE.REC.5/21.06.201/2026-27', effective:'2027-04-01',
 source:'https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13399'
};

const present = x => typeof x==='string' && x.trim()!=='';
const money = x => (typeof x==='number'||present(x)) && Number.isFinite(Number(x)) && Number(x)>=0;
const ratings = {AAA:[20,.05,30],AA:[20,.10,50],A:[50,.20,75],BBB:[75,.40,100],BB:[100,1,150],
 B:[150,Infinity,150],C:[150,Infinity,150],D:[150,Infinity,150]};
const bands = [[.5,20,30],[.6,25,35],[.8,30,45],[.9,40,60]];

function registerMapping(input,odr){
 const rating=String(input??'').replace(/[+-]$/,'');
 const mapping=Object.hasOwn(ratings,rating)?ratings[rating]:null;
 if(!mapping||!money(odr)||Number(odr)>100)return null;
 const [baseRiskWeight,threshold,higher]=mapping;
 return {baseRiskWeight,riskWeight:Number(odr)>threshold?higher:baseRiskWeight,odrPct:Number(odr)};
}

const bankWeights={AAA:[20,20],AA:[20,20],A:[30,20],BBB:[50,20],BB:[100,50],
 B:[100,50],C:[150,150],D:[150,150],UNRATED:[100,50]};
const validBankDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;

function domesticBankWeight(row,asOf,ask){
 if(row.bankEligibility!=='DOMESTIC_BANK_SENIOR_FUNDED'||!present(row.bankEvidence)||
    Number(row.undrawn)!==0||row.guaranteeId||row.collateralId||row.financialCollateralId){
  return ask('bankEligibility','Provide evidence of an INR senior funded claim on a domestically incorporated bank without other protection.');
 }
 const {originationDate,facilityMaturity}=row;
 if(![originationDate,facilityMaturity,asOf].every(validBankDate)||originationDate>asOf||facilityMaturity<=asOf||
    !present(row.bankMaturityEvidence)){
  return ask('bankMaturity','Provide original transaction date and contractual maturity with evidence.');
 }
 const limit=months=>{
  const date=new Date(originationDate),day=date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth()+months);
  date.setUTCDate(Math.min(day,new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()));
  return date.toISOString().slice(0,10);
 };
 const short=facilityMaturity<=limit(3);
 if(!short&&facilityMaturity<=limit(12)){
  return ask('bankMaturity','Claims above three months and up to one year require a separate short-term treatment review.');
 }
 const rating=row.ratingStatus==='UNRATED'?'UNRATED':String(row.rating??'').replace(/[+-]$/,'');
 if(!Object.hasOwn(bankWeights,rating)||!present(row.ratingEvidence)||row.bankRatingReview!=='VERIFIED'||
    (rating!=='UNRATED'&&row.ratingStatus!=='SINGLE_LONG_TERM')){
  return ask('bankRating','Supply the evidenced applicable single bank credit rating or confirm the unrated treatment and check for alternative ratings.');
 }
 return {riskWeight:bankWeights[rating][short?1:0],clause:'11(1)–(2), Table 4',bankRating:rating,
  originalMaturityTreatment:short?'UP_TO_THREE_MONTHS':'OVER_ONE_YEAR'};
}

function weight(row, ask) {
 if (row.classification==='HOUSING') {
  const {originationValue,currentRealisableValue,purchasePrice,loanOrdinal,propertyEvidence}=row;
  if (![originationValue,currentRealisableValue,purchasePrice].every(x=>money(x)&&Number(x)>0) ||
      !Number.isInteger(loanOrdinal)||loanOrdinal<1||!present(propertyEvidence)||row.qualifyingPurchase!=='YES') {
   return ask('housingEvidence','Provide the qualifying ready-built purchase, first sole lien, affordability and valuation evidence, and the banking-system loan ordinal including co-applicants.');
  }
  const propertyValue=Math.min(originationValue,currentRealisableValue,purchasePrice);
  const loanAmount=Number(row.drawn)+Number(row.undrawn);
  const ltv=loanAmount/propertyValue;
  const band=bands.find(([limit])=>loanAmount<=limit*propertyValue);
  if (!band) return ask('ltv','Resolve the housing exposure outside the supported LTV bands.');
  return {riskWeight:band[loanOrdinal<=2?1:2]+(loanAmount>=3?5:0),
   ltv,propertyValue,loanAmount,clause:'16(1), 16(2), 16(5), Tables 9–10'};
 }
 if (row.classification==='NBFC_CIC') return {riskWeight:100,clause:'12(3), note (d)'};
 if (row.ratingStatus==='SINGLE_LONG_TERM') {
  const rating=String(row.rating??'').replace(/[+-]$/,'');
  const mapping=Object.hasOwn(ratings,rating)?ratings[rating]:null;
  if (!mapping || !money(row.odrPct)||Number(row.odrPct)>100||!present(row.ratingEvidence)||
      !present(row.odrEvidence)||row.ratingEligibility!=='VERIFIED') {
   return ask('ratingEvidence','Provide the eligible solicited issue rating, evidence it is the only applicable rating, and the latest ECRA one-year ODR in percent.');
  }
  const [baseRiskWeight,threshold,higher]=mapping;
  const odrPct=Number(row.odrPct);
  return {riskWeight:odrPct>threshold?higher:baseRiskWeight,baseRiskWeight,odrPct,clause:'12(3), 27, Tables 20–21'};
 }
 if (row.ratingStatus!=='UNRATED') return ask('ratingStatus','Confirm whether the facility has one applicable domestic long-term issue rating or is unrated. Other rating cases require a separate rule.');
 if (!['NEVER_RATED','WITHDRAWN'].includes(row.ratingHistory)||!present(row.historyEvidence)) {
  return ask('ratingHistory','Was the facility previously rated and subsequently withdrawn? Supply the rating-history or withdrawal notice and reason.');
 }
 if (row.ratingHistory==='WITHDRAWN' && (!present(row.withdrawalReason)||row.withdrawalReview!=='CONFIRMED_UNRATED')) {
  return ask('withdrawalReview','Provide the withdrawal reason and confirm whether any INC or other applicable rating still affects this exposure.');
 }
 if (row.ratingSubstitution!=='NONE_APPLICABLE'||!present(row.ratingEvidence)) {
  return ask('ratingSubstitution','Check the issuer and other issue ratings, including adverse ratings, and document whether any applies.');
 }
 if (!money(row.systemExposure)||Number(row.systemExposure)<Number(row.drawn)||!present(row.systemEvidence)) {
  return ask('systemExposure','Provide aggregate banking-system exposure to this borrower and its source evidence.');
 }
 return {riskWeight:Number(row.systemExposure)>500?150:100,systemExposure:Number(row.systemExposure),
  ratingHistory:row.ratingHistory,clause:'12(3), notes (a)–(c), Chapter IV'};
}

export function calculateCredit2027({asOf,scope,facilities=[],collateral=[],controls={},ratingRegister=[],financialCollateral=[],retailUniverse=[],retailControls},useRegister=false) {
 const questions=[], workings=[];
 const ask=(field,question,id=null)=>{questions.push({field,question,id});};
 if (reportingRegime(asOf).id!=='APRIL_2027') ask('asOf','Supply a valid April 2027 or later reporting date.');
 if (!['SOLO','CONSOLIDATED'].includes(scope)||!facilities.length||!present(controls.evidence)||
     controls.scope!==scope||controls.asOf!==asOf) ask('controls','Supply the nonempty dated source extract and independent controls for this perimeter.');
 for (const field of ['drawn','undrawn']) {
  const actual=facilities.reduce((sum,row)=>sum+Number(row[field]),0);
  if (!money(controls[field])||Math.abs(actual-Number(controls[field]))>1e-7) {
   ask(field,'Reconcile this extract amount to the independent source total.');
  }
 }
 for (const cash of collateral) {
  if (!present(cash.id)||collateral.filter(x=>x.id===cash.id).length!==1||
      facilities.filter(x=>x.collateralId===cash.id).length!==1) {
   ask('collateralLink','Link each cash deposit uniquely to one source exposure.',cash.id);
  }
 }
 if(useRegister)for(const entry of ratingRegister){
  if(!facilities.some(row=>row.id===entry.facilityId&&row.ratingStatus==='REGISTER'&&['CORPORATE','NBFC'].includes(row.classification)))
   ask('ratingRegister','Link the rating record to a supported facility using the rating register.',entry.facilityId);
 }
 const useSplitCrm=['SPLIT_CRM','SOVEREIGN','BANK','RETAIL','MSME','SPECIALISED','ADC','FINISHED_PROPERTY','OTHER_PROPERTY'].includes(useRegister);
 const useSovereigns=['SOVEREIGN','BANK','RETAIL','MSME','SPECIALISED','ADC','FINISHED_PROPERTY','OTHER_PROPERTY'].includes(useRegister);
 const useFinancialCrm=useRegister==='CRM'||useSplitCrm||useSovereigns;
 if(useFinancialCrm)for(const record of financialCollateral){
  if(!present(record.id)||financialCollateral.filter(x=>x.id===record.id).length!==1||
     facilities.filter(x=>x.financialCollateralId===record.id&&x.id===record.facilityId).length!==1||
     facilities.filter(x=>x.financialCollateralId===record.id).length!==1)
   ask('financialCollateralLink','Reconcile the unique collateral allocation to its linked exposure.',record.facilityId);
 }
 const needsRetail=['RETAIL','MSME','SPECIALISED','ADC','FINISHED_PROPERTY','OTHER_PROPERTY'].includes(useRegister)&&facilities.some(row=>
  row.classification==='INDIVIDUAL_RETAIL'&&row.retailProduct==='EDUCATION_TERM'||
  useRegister==='OTHER_PROPERTY'&&row.classification==='OTHER_PROPERTY'&&row.otherPropertyBorrowerType==='INDIVIDUAL'&&
   row.otherPropertyRetailProduct==='QUALIFYING'&&money(row.periodicDebtService)&&money(row.propertyCashFlows)&&
   Number(row.propertyCashFlows)<=.5*Number(row.periodicDebtService)||
  ['MSME','SPECIALISED','ADC','FINISHED_PROPERTY','OTHER_PROPERTY'].includes(useRegister)&&(row.classification==='DOMESTIC_MSME'||useRegister==='OTHER_PROPERTY'&&row.classification==='OTHER_PROPERTY'&&row.otherPropertyBorrowerType==='MSME'&&money(row.periodicDebtService)&&money(row.propertyCashFlows)&&Number(row.propertyCashFlows)<=.5*Number(row.periodicDebtService))&&row.ratingStatus==='UNRATED'&&
   money(row.systemExposure)&&Number(row.systemExposure)<=500&&money(row.msmeGroupTurnover)&&Number(row.msmeGroupTurnover)<=500);
 const retail=needsRetail?retailPortfolio({asOf,scope,retailUniverse,retailControls},ask):null;
 const ids=new Set();
 for (const row of facilities) {
  const question=(field,message)=>ask(field,message,row.id);
  if (!present(row.id)||ids.has(row.id)||!present(row.borrowerId)||!present(row.source)||
      row.currency!=='INR'||!['PERFORMING','NPA','STAGE3'].includes(row.status)||row.domesticScope!=='VERIFIED'||
      !['CORPORATE','NBFC','NBFC_CIC','HOUSING',...(useSovereigns?['DOMESTIC_SOVEREIGN']:[]),...(['BANK','RETAIL','MSME','SPECIALISED','ADC','FINISHED_PROPERTY','OTHER_PROPERTY'].includes(useRegister)?['DOMESTIC_BANK']:[]),...(['RETAIL','MSME','SPECIALISED','ADC','FINISHED_PROPERTY','OTHER_PROPERTY'].includes(useRegister)?['INDIVIDUAL_RETAIL']:[]),...(['MSME','SPECIALISED','ADC','FINISHED_PROPERTY','OTHER_PROPERTY'].includes(useRegister)?['DOMESTIC_MSME']:[]),...(['SPECIALISED','ADC','FINISHED_PROPERTY','OTHER_PROPERTY'].includes(useRegister)?['SPECIALISED_LENDING']:[]),...(['ADC','FINISHED_PROPERTY','OTHER_PROPERTY'].includes(useRegister)?['CRE_ADC']:[]),...(['FINISHED_PROPERTY','OTHER_PROPERTY'].includes(useRegister)?['FINISHED_PROPERTY']:[]),...(useRegister==='OTHER_PROPERTY'?['OTHER_PROPERTY','MIXED_PROPERTY']:[])].includes(row.classification)||!money(row.drawn)||!money(row.undrawn)) {
   question('facility','Provide a unique, evidenced domestic INR exposure in a supported class.');
   continue;
  }
  ids.add(row.id);
  if (Number(row.undrawn)>0 && (!['ORDINARY_UP_TO_ONE_YEAR','ORDINARY_OVER_ONE_YEAR','UNCONDITIONALLY_CANCELLABLE','CC_OD_LARGE_WORKING_CAPITAL'].includes(row.commitmentType)||
      !present(row.commitmentEvidence))) {
   question('commitment','Provide contractual evidence of the commitment and its cancellation terms.');
   continue;
  }
  const sovereign=row.classification==='DOMESTIC_SOVEREIGN';
  if(sovereign&&(!['CENTRAL_GOVT','STATE_GOVT','RBI','DICGC'].includes(row.sovereignType)||
     !present(row.sovereignEvidence)||row.directClaim!=='YES'||row.guaranteeId||row.collateralId||
     row.financialCollateralId||Number(row.undrawn)!==0)){
   question('sovereignClaim','Provide evidence of a funded direct performing claim on the Central Government, a State Government, RBI or DICGC.');
   continue;
  }
  const msme=row.classification==='DOMESTIC_MSME';
  if(msme&&(row.msmeTreatment!=='GENERAL_FUNDED_TERM'||!present(row.msmeEvidence)||
     !present(row.msmePolicyEvidence)||Number(row.undrawn)!==0||row.collateralId||row.financialCollateralId||row.guaranteeId||
     !['SINGLE_LONG_TERM','UNRATED'].includes(row.ratingStatus))){
   question('msmeEvidence','Confirm MSME classification, general funded term-loan treatment and applicable standard weights. Other rating, real-estate, specialised and capital-market treatments require separate review.');
   continue;
  }
  const links=x=>[...(x.propertyId?[x.propertyId]:[]),...(Array.isArray(x.propertyItems)?x.propertyItems.map(p=>p.propertyId):[])];
  const own=links(row);
  const shared=facilities.filter(x=>own.some(id=>links(x).includes(id)));
  const supportedShared=useRegister==='OTHER_PROPERTY'&&row.classification==='FINISHED_PROPERTY'&&shared.length>1&&
   shared.every(x=>x.classification==='FINISHED_PROPERTY'&&x.propertyId===row.propertyId&&links(x).length===1);
  const supportedMixedShared=useRegister==='OTHER_PROPERTY'&&row.classification==='MIXED_PROPERTY'&&shared.length>1&&shared.every(x=>x.classification==='MIXED_PROPERTY');
  if(['MIXED_PROPERTY','FINISHED_PROPERTY','OTHER_PROPERTY','HOUSING'].includes(row.classification)&&shared.length>1&&!supportedShared&&!supportedMixedShared){
   question('propertyLink','Shared property requires reconciled allocation before recognition.');
   continue;
  }
  const transitional=asOf<'2030-04-01';
  const factors={ORDINARY_UP_TO_ONE_YEAR:transitional?30:40,ORDINARY_OVER_ONE_YEAR:40,
   UNCONDITIONALLY_CANCELLABLE:transitional?5:10,CC_OD_LARGE_WORKING_CAPITAL:20};
  const ccf=Number(row.undrawn)>0?factors[row.commitmentType]:0;
  const convertedUndrawn=Number(row.undrawn)*ccf/100;
  const ead=Number(row.drawn)+convertedUndrawn;
  if(row.status!=='PERFORMING'){
   if(Number(row.undrawn)!==0){question('npaCommitment','Funded NPA treatment requires zero undrawn commitments; reconcile remaining commitments separately before calculation.');continue;}
   const writeOff=row.partialWriteOff==null||row.partialWriteOff===''?0:Number(row.partialWriteOff);
   if(!money(writeOff)||!money(row.specificProvision)||Number(row.specificProvision)+writeOff>ead||
      (writeOff>0&&(row.npaGrossBasis!=='BEFORE_WRITE_OFF' || !present(row.writeOffEvidence)))){
    question('partialWriteOff','Reconcile gross exposure before partial write-offs and separately evidenced specific provisions and write-offs.');continue;
   }
   if(row.classification==='HOUSING'){
    if(row.npaSecurity!=='QUALIFYING_RESIDENTIAL'||row.propertyDependentRepayment!=='NO'||row.qualifyingPurchase!=='YES'||!present(row.propertyEvidence)||!present(row.npaEvidence)||row.collateralId||row.financialCollateralId||row.guaranteeId||!money(row.specificProvision)||Number(row.specificProvision)>ead||ead<=0||![row.originationValue,row.currentRealisableValue,row.purchasePrice].every(x=>money(x)&&Number(x)>0)){
     question('npaEvidence','Provide evidenced paragraph 16(2) qualifying residential exposure, non-property-dependent repayment and specific provisions including partial write-offs.');continue;
    }
    const provision=Number(row.specificProvision)+writeOff,netEad=ead-provision;
    workings.push({id:row.id,borrowerId:row.borrowerId,source:row.source,clause:'17(2)',riskWeight:100,ccf,convertedUndrawn,ead,netEad,rwa:netEad,specificProvision:Number(row.specificProvision),partialWriteOff:writeOff,totalDeduction:provision,coverage:provision/ead,cashValue:0,evidence:{...row}});continue;
   }
   if(!['CORPORATE','NBFC'].includes(row.classification)||row.guaranteeId||own.length||!['FULLY_UNSECURED','ELIGIBLE_CASH','ELIGIBLE_FINANCIAL'].includes(row.npaSecurity)||!present(row.npaEvidence)||!money(row.specificProvision)||Number(row.specificProvision)>ead||ead<=0){
    question('npaEvidence','Supply evidenced fully unsecured NPA/Stage 3 corporate or NBFC exposure and specific provisions; secured cases require separate treatment.');continue;
   }
   let cashValue=0;
   if(row.npaSecurity==='ELIGIBLE_CASH'){
    const cash=collateral.find(x=>x.id===row.collateralId);
    if(!cash||cash.type!=='OWN_CASH_DEPOSIT'||cash.currency!=='INR'||!money(cash.amount)||cash.eligibility!=='VERIFIED_NO_MATURITY_MISMATCH'||!present(cash.evidence)||cash.asOf!==asOf){question('cashCollateral','Supply eligible dated own-bank cash protection.');continue;}
    cashValue=Math.min(ead-Number(row.specificProvision)-writeOff,Number(cash.amount));
   }else if(row.collateralId){question('npaSecurity','Reconcile linked cash protection to NPA classification.');continue;}
   const provision=Number(row.specificProvision)+writeOff;
   let crm=null;
   if(row.npaSecurity==='ELIGIBLE_FINANCIAL'){
    if(!useFinancialCrm||row.collateralId||!present(row.financialCollateralId)){question('npaSecurity','Supply standalone eligible financial collateral.');continue;}
    const matched=financialCollateral.filter(x=>x.id===row.financialCollateralId);
    if(matched.length!==1||facilities.filter(x=>x.financialCollateralId===row.financialCollateralId).length!==1){
     question('financialCollateralLink','Supply a single uniquely allocated NPA financial collateral record.');continue;
    }
    crm=financialCrm(row,matched[0],asOf,ead-provision,question);
    if(!crm)continue;
   }else if(row.financialCollateralId){question('npaSecurity','Reconcile linked financial protection to NPA classification.');continue;}
   const coverage=provision/ead,riskWeight=coverage>=.5?50:coverage>=.2?100:150,netEad=Math.max(0,ead-provision-cashValue-(crm?.eligibleCollateral??0));
   workings.push({id:row.id,borrowerId:row.borrowerId,source:row.source,clause:'17(1), 17(3), 37(6)–(7)',riskWeight,ccf,convertedUndrawn,ead,netEad,rwa:netEad*riskWeight/100,specificProvision:Number(row.specificProvision),partialWriteOff:writeOff,totalDeduction:provision,coverage,cashValue,...(crm?{financialCrm:crm}:{}),evidence:{...row}});continue;
  }
  let mapped=row.classification==='MIXED_PROPERTY'?(supportedMixedShared?sharedMixedPropertyWeight(row,shared,question,weight,ccf):mixedPropertyWeight(row,question,weight,ccf)):row.classification==='OTHER_PROPERTY'?otherPropertyWeight(row,question,weight,retail):row.classification==='FINISHED_PROPERTY'?(supportedShared?sharedFinishedPropertyWeight(row,shared,question,weight):finishedPropertyWeight(row,question,weight)):row.classification==='CRE_ADC'?adcWeight(row,question):row.classification==='SPECIALISED_LENDING'?specialisedWeight(row,asOf,question,weight):row.classification==='INDIVIDUAL_RETAIL'?retailWeight(row,retail,question):sovereign?{riskWeight:0,clause:'7(1)–(3), (6)',sovereignType:row.sovereignType}:row.classification==='DOMESTIC_BANK'?domesticBankWeight(row,asOf,question):useRegister&&row.ratingStatus==='REGISTER'&&['CORPORATE','NBFC'].includes(row.classification)
   ?registerWeight(row,ratingRegister.filter(entry=>entry.facilityId===row.id),asOf,question,registerMapping):weight(row,question);
  if(msme&&mapped) mapped=row.ratingStatus==='UNRATED'?msmeRetailWeight(row,retail,question,mapped):
   {...mapped,clause:"15(1)(iii), "+mapped.clause};
  if (!mapped) continue;
  let cashValue=0;
  let cashEvidence=null;
  if (present(row.collateralId)) {
   const cash=collateral.find(x=>x.id===row.collateralId);
   if (!cash||cash.type!=='OWN_CASH_DEPOSIT'||cash.currency!=='INR'||!money(cash.amount)||
       cash.eligibility!=='VERIFIED_NO_MATURITY_MISMATCH'||!present(cash.evidence)||cash.asOf!==asOf) {
    question('cashCollateral','Supply the dated own-bank INR deposit balance and evidence of enforceability, eligible allocation and no maturity mismatch.');
    continue;
   }
   cashValue=Number(cash.amount);
   cashEvidence=cash.evidence;
  }
  let crm;
  if(useFinancialCrm&&present(row.financialCollateralId)){
   if(mapped.ratingWorking?.applied.some(entry=>entry.crmReflected!=='NO')){
    question('ratingCrm','Resolve whether the financial collateral is already reflected in the selected rating.');
    continue;
   }
   const matched=financialCollateral.filter(x=>x.id===row.financialCollateralId);
   if(matched.length!==1||facilities.filter(x=>x.financialCollateralId===row.financialCollateralId).length!==1){
    question('financialCollateralLink','Supply a single, uniquely allocated financial collateral record.');
    continue;
   }
   let allocation=null;
   if(useSplitCrm&&present(row.guaranteeId)){
    const supplied=row.collateralExposure;
    if(!money(supplied)||Number(supplied)<=0||Number(supplied)>=ead||
       row.crmAllocationStatus!=='NON_OVERLAPPING'||!present(row.crmAllocationEvidence)){
     question('crmAllocation','Supply the collateralised exposure amount and evidence that the legal protection portions do not overlap.');
     continue;
    }
    allocation={collateralExposure:Number(supplied),status:row.crmAllocationStatus,evidence:row.crmAllocationEvidence};
   }
   crm=financialCrm(row,matched[0],asOf,ead,question,allocation);
   if(!crm)continue;
  }
  const netEad=Math.max(0,ead-cashValue-(crm?.eligibleCollateral??0));
  const rwa=netEad*mapped.riskWeight/100;
  if (![ead,rwa].every(Number.isFinite)) {
   question('facility','Resolve numeric overflow in the exposure working.');
   continue;
  }
  workings.push({id:row.id,borrowerId:row.borrowerId,source:row.source,...mapped,ccf,
   ccfClause:'22, Table 19',convertedUndrawn,ead,cashValue,cashEvidence,crmClause:cashEvidence?'37(6)–(8)':null,netEad,rwa,evidence:{...row},...(crm?{financialCrm:crm}:{})});
 }
 const creditRwa=workings.reduce((sum,row)=>sum+row.rwa,0);
 if (!Number.isFinite(creditRwa)) ask('controls','Resolve numeric overflow in total credit RWA.');
 return {rule:creditRule,asOf,scope,questions,workings,creditRwa:questions.length?null:creditRwa};
}
