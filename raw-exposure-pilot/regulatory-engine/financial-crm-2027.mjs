export const financialCrmFields='id facilityId asOf type currency marketValueInr instrumentMaturity protectionStart protectionEnd revaluationDays valuationEvidence fxEvidence maturityEvidence legalEvidence custodyEvidence eligible';
const present=x=>typeof x==='string'&&x.trim()!=='';
const validDate=x=>/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const number=x=>(typeof x==='number'||present(x))&&Number.isFinite(Number(x));
const yearFraction=(start,end)=>(Date.parse(end)-Date.parse(start))/31536000000;
function addMonths(iso,months){
 const date=new Date(iso),day=date.getUTCDate();
 date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+months);
 const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
 date.setUTCDate(Math.min(day,last));
 return date.toISOString().slice(0,10);
}

export function financialCrm(facility,record,asOf,ead,ask,allocation=null){
 if(!record||record.facilityId!==facility.id||record.asOf!==asOf||
    !['INR_GOVT_SECURITY','OWN_BANK_TERM_DEPOSIT'].includes(record.type)||record.eligible!=='YES'||
    !present(record.legalEvidence)||!present(record.custodyEvidence)){
  return ask('financialCollateral','Provide a unique linked sovereign security or own-bank term deposit and evidence of eligible lien, enforceability, custody and timely liquidation.');
 }
 if(!['CORPORATE','NBFC'].includes(facility.classification)||facility.collateralId||(!allocation&&facility.guaranteeId)||Number(facility.undrawn)>0||
    facility.crmRatingReview!=='NOT_REFLECTED'){
  return ask('financialCollateralScope','Confirm standalone funded protection and document that this collateral benefit is not already reflected in the rating.');
 }
 const {currency,marketValueInr,valuationEvidence,fxEvidence,protectionStart,protectionEnd,instrumentMaturity,
  maturityEvidence,revaluationDays}=record;
 if(!/^[A-Z]{3}$/.test(currency)||record.type==='INR_GOVT_SECURITY'&&currency!=='INR'||
    currency!=='INR'&&!present(fxEvidence)||!number(marketValueInr)||Number(marketValueInr)<0||
    !present(valuationEvidence)||!number(revaluationDays)||!Number.isInteger(Number(revaluationDays))||Number(revaluationDays)<1){
  return ask('financialValuation','Provide the dated INR-equivalent valuation, business days between revaluations and, where currencies differ, evidence of FX translation.');
 }
 const exposureEnd=facility.facilityMaturity;
 if(![asOf,exposureEnd,protectionStart,protectionEnd,instrumentMaturity].every(validDate)||
    exposureEnd<=asOf||protectionStart>asOf||protectionEnd<=asOf||protectionEnd>instrumentMaturity||!present(maturityEvidence)){
  return ask('financialMaturity','Provide the latest contractual exposure maturity and the earliest effective collateral expiry, supported by the terms and option review.');
 }
 const residualYears=yearFraction(asOf,instrumentMaturity);
 const baseCollateralHaircut=record.type==='OWN_BANK_TERM_DEPOSIT'?0:
  instrumentMaturity<=addMonths(asOf,12)?.005:instrumentMaturity<=addMonths(asOf,60)?.02:.04;
 const baseFxHaircut=currency===facility.currency?0:.08;
 const scale=Math.sqrt((Number(revaluationDays)+20-1)/10);
 const collateralHaircut=baseCollateralHaircut*scale,fxHaircut=baseFxHaircut*scale;
 const haircutAdjusted=Number(marketValueInr)*Math.max(0,1-collateralHaircut-fxHaircut);
 const mismatch=protectionEnd<exposureEnd;
 const T=Math.min(5,yearFraction(asOf,exposureEnd));
 const t=Math.min(T,yearFraction(asOf,protectionEnd));
 const originalTooShort=protectionEnd<addMonths(protectionStart,12);
 const residualTooShort=protectionEnd<=addMonths(asOf,3);
 // No deposit renewal exception is claimed in this supported treatment.
 const maturityFactor=!mismatch?1:originalTooShort||residualTooShort?0:Math.max(0,Math.min(1,(t-.25)/(T-.25)));
 const eligibleCollateral=Math.min(allocation?.collateralExposure??ead,haircutAdjusted*maturityFactor);
 return {id:record.id,residualYears,baseCollateralHaircut,baseFxHaircut,holdingDays:20,scale,
  collateralHaircut,fxHaircut,haircutAdjusted,mismatch,t,T,maturityFactor,eligibleCollateral,
  exposureHaircut:0,...(allocation?{allocation}:{}),clause:'34–37 and Tables 25 and 27',evidence:record};
}
