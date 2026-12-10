export const adcFields='adcPurpose adcRepayment adcScopeEvidence residentialFsiPct zoningEvidence qualifyingProperty reraStatus reraEvidence borrowerUpfrontContribution homebuyerPaymentsIncluded projectCostExLand landPurchasePrice landCircleValue projectCostEvidence';
const present=x=>typeof x==='string'&&x.trim()!=='';
const amount=x=>(typeof x==='number'||present(x))&&Number.isFinite(Number(x))&&Number(x)>=0;

export function adcWeight(row,ask){
 if(!['DEVELOPMENT','CONSTRUCTION','ACQUISITION_AND_DEVELOPMENT'].includes(row.adcPurpose)||
    row.adcRepayment!=='PROPERTY_DEPENDENT'||!present(row.adcScopeEvidence)||
    Number(row.undrawn)!==0||row.guaranteeId||row.collateralId||row.financialCollateralId){
  return ask('adcScope','Provide evidence of a funded commercial development or construction exposure repaid from the underlying property.');
 }
 if(!amount(row.residentialFsiPct)||Number(row.residentialFsiPct)>100||!present(row.zoningEvidence))
  return ask('adcZoning','Supply the approved residential share of floor space index and source evidence.');
 const fsi=Number(row.residentialFsiPct);
 const base={clause:'16(6), Table 11',adcWorking:{residentialFsiPct:fsi}};
 const other=(reason,workings={})=>({...base,riskWeight:150,adcWorking:{...base.adcWorking,category:'OTHER_CRE_ADC',reason,...workings}});
 if(fsi<90)return other('Residential FSI below 90%');
 if(!['YES','NO'].includes(row.qualifyingProperty)||!present(row.propertyEvidence))
  return ask('adcProperty','Document whether the qualifying property requirements in paragraph 16(2) are met.');
 if(row.qualifyingProperty==='NO')return other('Property eligibility conditions unmet');
 if(!['REGISTERED','NOT_MANDATORY','REQUIRED_NOT_REGISTERED'].includes(row.reraStatus)||!present(row.reraEvidence))
  return ask('adcRera','Provide RERA registration or the documented applicability determination.');
 if(row.reraStatus==='REQUIRED_NOT_REGISTERED')return other('Mandatory RERA registration absent');
 if(![row.borrowerUpfrontContribution,row.projectCostExLand,row.landPurchasePrice,row.landCircleValue].every(amount)||
    row.homebuyerPaymentsIncluded!=='NO'||!present(row.projectCostEvidence))
  return ask('adcContribution','Provide borrower-funded upfront contribution excluding homebuyer payments, and reconcile project cost and both land values.');
 const landValue=Math.max(Number(row.landPurchasePrice),Number(row.landCircleValue));
 const projectCost=landValue+Number(row.projectCostExLand);
 if(!Number.isFinite(projectCost)||projectCost<=0)return ask('adcContribution','Reconcile a positive total project cost.');
 const contribution=Number(row.borrowerUpfrontContribution);
 const workings={landValue,projectCost,contribution,contributionPct:100*contribution/projectCost};
 if(contribution<.25*projectCost)return other('Borrower contribution below 25%',workings);
 return {...base,riskWeight:100,adcWorking:{...base.adcWorking,category:'CRE_RH_ADC',...workings}};
}
