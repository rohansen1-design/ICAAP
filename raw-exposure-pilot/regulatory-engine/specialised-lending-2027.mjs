export const specialisedFields='specialisedType specialisedEvidence projectPhase phaseEvidence commercialOperationsDate cashFlowCoversObligations interestRepaymentStarted principalRepaymentStarted operationalEvidence infrastructure eligibleDebtServiceResilience noMaterialCovenantBreach creditorProtectiveCovenants contingencyFunding eligibleRevenueModel eligibleConcessionGrantor fullTermRights escrow pariPassuCharge earlyTerminationProtection highQualityEvidence';
const present=x=>typeof x==='string'&&x.trim()!=='';
const yesNo=x=>x==='YES'||x==='NO';
const validDate=x=>/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const quality=['infrastructure','eligibleDebtServiceResilience','noMaterialCovenantBreach','creditorProtectiveCovenants',
 'contingencyFunding','eligibleRevenueModel','eligibleConcessionGrantor','fullTermRights','escrow','pariPassuCharge','earlyTerminationProtection'];
function anniversary(iso){
 const date=new Date(iso),day=date.getUTCDate();
 date.setUTCDate(1);date.setUTCFullYear(date.getUTCFullYear()+1);
 const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
 date.setUTCDate(Math.min(day,last));
 return date.toISOString().slice(0,10);
}

export function specialisedWeight(row,asOf,ask,ratedWeight){
 if(!['OBJECT_FINANCE','PROJECT_FINANCE'].includes(row.specialisedType)||!present(row.specialisedEvidence)||
    Number(row.undrawn)!==0||row.collateralId||row.financialCollateralId||row.guaranteeId){
  return ask('specialisedEvidence','Confirm the non-real-estate specialised lending type and provide the funded facility and classification evidence.');
 }
 if(row.ratingStatus==='SINGLE_LONG_TERM'){
  const rated=ratedWeight(row,ask);
  return rated?{...rated,clause:'12(4)(iii), '+rated.clause}:undefined;
 }
 if(row.ratingStatus!=='UNRATED'||row.ratingSubstitution!=='NONE_APPLICABLE'||!present(row.ratingEvidence)||
    !['NEVER_RATED','WITHDRAWN'].includes(row.ratingHistory)||!present(row.historyEvidence)||
    (row.ratingHistory==='WITHDRAWN'&&(!present(row.withdrawalReason)||row.withdrawalReview!=='CONFIRMED_UNRATED'))){
  return ask('specialisedRating','Document whether this specific issue is rated, including any withdrawal and unresolved INC status.');
 }
 const base={clause:'12(4), Table 7',specialisedType:row.specialisedType};
 if(row.specialisedType==='OBJECT_FINANCE')return {...base,riskWeight:100};
 if(!['PRE_OPERATIONAL','OPERATIONAL'].includes(row.projectPhase)||!present(row.phaseEvidence))
  return ask('projectPhase','Supply the project phase and supporting documentation.');
 if(row.projectPhase==='PRE_OPERATIONAL')return {...base,riskWeight:130,phaseTreatment:'PRE_OPERATIONAL'};
 if(!validDate(asOf)||!validDate(row.commercialOperationsDate)||row.commercialOperationsDate>asOf||
    !['cashFlowCoversObligations','interestRepaymentStarted','principalRepaymentStarted'].every(key=>yesNo(row[key]))||
    !present(row.operationalEvidence)){
  return ask('projectOperations','Provide commercial operations date, positive net cash flow sufficiency and evidence of principal and interest repayment.');
 }
 if([row.cashFlowCoversObligations,row.interestRepaymentStarted,row.principalRepaymentStarted].includes('NO'))
  return {...base,riskWeight:130,phaseTreatment:'OPERATIONAL_CONDITIONS_UNMET'};
 if(asOf<anniversary(row.commercialOperationsDate))
  return {...base,riskWeight:100,phaseTreatment:'OPERATIONAL_LESS_THAN_ONE_YEAR'};
 if(!quality.every(key=>yesNo(row[key]))||!present(row.highQualityEvidence))
  return ask('projectQuality','Provide the evidenced decisions on infrastructure eligibility, covenants, revenue, funding, concession and lender protection.');
 const failedQualityCriteria=quality.filter(key=>row[key]==='NO');
 return {...base,riskWeight:failedQualityCriteria.length?100:80,
  phaseTreatment:failedQualityCriteria.length?'OPERATIONAL_STANDARD':'OPERATIONAL_HIGH_QUALITY',failedQualityCriteria};
}
