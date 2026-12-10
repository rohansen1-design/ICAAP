import {msmeRetailWeight} from './retail-2027.mjs';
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

export const finishedPropertyFields='propertyId finishedPropertyType propertyPurpose economicActivityEvidence periodicDebtService propertyCashFlows repaymentEvidence propertyCounterpartyClass';
const residentialBusiness=[[.50,20],[.60,25],[.80,30],[.90,40]];
const residentialProperty=[[.50,30],[.60,35],[.80,45],[.90,60],[1,75]];
const commercialProperty=[[.60,70],[.80,90],[1,110]];

export function finishedPropertyWeight(row,ask,counterpartyWeight,sharedGross=null){
 if(!present(row.propertyId)||!['RESIDENTIAL','COMMERCIAL'].includes(row.finishedPropertyType)||
    !['PURCHASE','EXISTING_PROPERTY'].includes(row.propertyPurpose)||row.qualifyingProperty!=='YES'||
    !present(row.propertyEvidence)||(sharedGross===null&&Number(row.undrawn)!==0)||row.guaranteeId||row.collateralId||row.financialCollateralId){
  return ask('finishedProperty','Provide one finished property, documented paragraph 16(2) eligibility and the funded loan and property purpose.');
 }
 const {originationValue,currentRealisableValue,purchasePrice,periodicDebtService,propertyCashFlows}=row;
 const valuations=[originationValue,currentRealisableValue,...(row.propertyPurpose==='PURCHASE'?[purchasePrice]:[])];
 if(!valuations.every(value=>amount(value)&&Number(value)>0))
  return ask('propertyValuation','Supply the origination and current realisable values, and the effective purchase price where applicable.');
 if(!amount(periodicDebtService)||Number(periodicDebtService)<=0||!amount(propertyCashFlows)||!present(row.repaymentEvidence))
  return ask('propertyRepayment','Provide the debt-service amount and property rent, lease or sale cash flows measured on a consistent basis.');
 const propertyValue=Math.min(...valuations.map(Number));
 const ead=sharedGross??Number(row.drawn);
 const ltv=ead/propertyValue;
 if(ead>propertyValue+8*Number.EPSILON*Math.max(ead,propertyValue))return ask('propertyLtv','Supply evidence for the applicable treatment of an exposure above 100% LTV.');
 const propertyDependent=Number(propertyCashFlows)>.5*Number(periodicDebtService);
 const propertyCashFlowShare=Number(propertyCashFlows)/Number(periodicDebtService);
 const commercial=row.finishedPropertyType==='COMMERCIAL';
 if(!propertyDependent&&!present(row.economicActivityEvidence))
  return ask('propertyRepayment','Document the qualifying economic activity expected to service the loan.');
 const working={propertyValue,ltv,propertyCashFlowShare,propertyDependent,...(sharedGross!==null?{sharedGross}: {})};
 if(commercial&&!propertyDependent){
  if(row.propertyCounterpartyClass!=='GENERAL_DOMESTIC_CORPORATE')
   return ask('propertyCounterparty','Confirm the applicable general domestic corporate counterparty treatment.');
  const counterparty=counterpartyWeight(row,ask);
  if(!counterparty)return undefined;
  const low=ead<=.6*propertyValue+8*Number.EPSILON*Math.max(ead,propertyValue);
  return {riskWeight:low?Math.min(60,counterparty.riskWeight):counterparty.riskWeight,
   clause:'16(7)(iv)(c), Table 14',propertyWorking:{...working,counterparty}};
 }
 const bands=commercial?commercialProperty:propertyDependent?residentialProperty:residentialBusiness;
 const band=bands.find(([limit])=>ead<=limit*propertyValue+8*Number.EPSILON*Math.max(ead,propertyValue));
 if(!band)return ask('propertyLtv','The LTV exceeds the supported table. Resolve the applicable alternative treatment.');
 return {riskWeight:band[1],clause:commercial?'16(7)(iv)(d), Table 15':
  propertyDependent?'16(7)(iv)(b), Table 13':'16(7)(iv)(a), Table 12',propertyWorking:{...working,ltvCeiling:band[0]}};
}

export const otherPropertyFields='otherPropertyType existingOwnership otherPropertyBorrowerType otherPropertyRetailProduct otherPropertyRetailEvidence';
export function otherPropertyWeight(row,ask,counterpartyWeight,retail){
 if(!present(row.propertyId)||!['UNFINISHED','SEMI_FINISHED','EXISTING_LAND','NON_QUALIFYING_PROPERTY',
    'BUSINESS_CONSTRUCTION_ON_EXISTING_LAND'].includes(row.otherPropertyType)||
    row.existingOwnership!=='VERIFIED'||!present(row.propertyEvidence)||
    !['GENERAL_DOMESTIC_CORPORATE','MSME','INDIVIDUAL'].includes(row.otherPropertyBorrowerType)||
    Number(row.undrawn)!==0||row.guaranteeId||row.collateralId||row.financialCollateralId){
  return ask('otherProperty','Provide evidence of one existing borrower-owned property, its condition or construction purpose, and the funded claim and borrower classification.');
 }
 const {periodicDebtService,propertyCashFlows}=row;
 if(!amount(periodicDebtService)||Number(periodicDebtService)<=0||!amount(propertyCashFlows)||!present(row.repaymentEvidence))
  return ask('propertyRepayment','Provide evidenced periodic debt service and attributable property cash flows on a consistent basis.');
 const propertyDependent=Number(propertyCashFlows)>.5*Number(periodicDebtService);
 const propertyWorking={propertyDependent,propertyCashFlowShare:Number(propertyCashFlows)/Number(periodicDebtService),
  propertyType:row.otherPropertyType,borrowerType:row.otherPropertyBorrowerType};
 if(propertyDependent){
  if(row.otherPropertyType==='BUSINESS_CONSTRUCTION_ON_EXISTING_LAND')
   return ask('otherProperty','Resolve the property-dependent repayment source against the existing-land business construction classification.');
  return {riskWeight:150,clause:'16(7)(iv)(f), Table 17',propertyWorking};
 }
 if(!present(row.economicActivityEvidence))
  return ask('propertyRepayment','Document the economic activity or other supported repayment source for the loan.');
 if(row.otherPropertyBorrowerType==='INDIVIDUAL'){
  if(row.otherPropertyRetailProduct==='QUALIFYING'&&present(row.otherPropertyRetailEvidence)){
   const matched=retail?.ids.get(row.id);
   if(!retail?.ready||!matched||matched.beneficiaryId!==row.beneficiaryId||
      matched.orientation!=='INDIVIDUAL'||matched.product!=='QUALIFYING'||matched.performing!=='YES'||
      matched.exposureBasis!=='NON_REDRAW_TERM'||matched.value!==Number(row.drawn))
    return ask('otherPropertyRetail','Reconcile the qualifying non-redraw loan to the complete retail eligibility population.');
   const aggregated=retail.groups.get(row.beneficiaryId),limit=retail.denominator*.002;
   const eligible=aggregated<=10&&retail.denominator>0&&aggregated<=limit+1e-9;
   return {riskWeight:eligible?75:125,clause:'16(7)(iv)(e), (g), Table 16; 14(3)',
    propertyWorking:{...propertyWorking,retailEligible:eligible,aggregated,limit,portfolioBeforeGranularity:retail.denominator}};
  }
  if(row.otherPropertyRetailProduct!=='NON_QUALIFYING'||!present(row.otherPropertyRetailEvidence))
   return ask('otherPropertyRetail','Document the paragraph 14(3) product criterion failure; other retail eligibility cases require portfolio reconciliation.');
  return {riskWeight:125,clause:'16(7)(iv)(e), (g), Table 16; 14(3)(ii)',
   propertyWorking:{...propertyWorking,retailEligible:false,retailReason:'Non-qualifying product',retailEvidence:row.otherPropertyRetailEvidence}};
 }
 if(row.otherPropertyBorrowerType==='MSME'&&
    (!['SINGLE_LONG_TERM','UNRATED'].includes(row.ratingStatus)||!present(row.msmeEvidence)||!present(row.msmePolicyEvidence)))
  return ask('otherPropertyMsme','Provide the supported rated MSME evidence or resolve the applicable unrated MSME treatment.');
 const counterparty=counterpartyWeight(row,ask);
 if(!counterparty)return undefined;
 if(row.otherPropertyBorrowerType==='MSME'&&row.ratingStatus==='UNRATED'){
  if(counterparty.riskWeight===150)
   return ask('otherPropertyMsmeLarge','Resolve the interaction of the banking-system exposure proviso and Table 16 cap before computing RWA.');
  const mapped=msmeRetailWeight(row,retail,ask,counterparty);
  if(!mapped)return undefined;
  return {riskWeight:Math.min(85,mapped.riskWeight),clause:'16(7)(iv)(e), (g), Table 16; '+mapped.clause,
   propertyWorking:{...propertyWorking,counterparty:mapped}};
 }
 return {riskWeight:row.otherPropertyBorrowerType==='MSME'?Math.min(85,counterparty.riskWeight):counterparty.riskWeight,
  clause:'16(7)(iv)(e), (g), Table 16',propertyWorking:{...propertyWorking,counterparty}};
}

export function mixedPropertyWeight(row,ask,counterpartyWeight,ccf=0,sharedGross=null){
 const items=row.propertyItems;
 if(!Array.isArray(items)||items.length<2||
    !items.every(x=>x&&['RESIDENTIAL','COMMERCIAL'].includes(x.finishedPropertyType)&&present(x.propertyId))||
    new Set(items.map(x=>x.propertyId)).size!==items.length||!present(row.mixedPropertyEvidence)||
    !amount(row.undrawn)||!amount(ccf)||ccf>100||row.guaranteeId||row.collateralId||row.financialCollateralId)
  return ask('mixedProperty','Supply uniquely identified finished residential or commercial properties, allocation evidence and an evidenced exposure without additional protection.');
 const values=items.map(x=>{
  const v=[x.originationValue,x.currentRealisableValue,...(x.propertyPurpose==='PURCHASE'?[x.purchasePrice]:[])];
  return v.every(y=>amount(y)&&Number(y)>0)?Math.min(...v.map(Number)):NaN;
 });
 const total=values.reduce((a,b)=>a+b,0);
 if(!Number.isFinite(total)||total<=0)return ask('mixedPropertyValue','Reconcile positive prudent property values.');
 const parts=[];
 for(let i=0;i<items.length;i++){
  const item=items[i],share=values[i]/total,drawn=Number(row.drawn)*share,undrawn=Number(row.undrawn)*share,ead=drawn+undrawn*ccf/100;
  const mapped=finishedPropertyWeight({...row,propertyId:item.propertyId,finishedPropertyType:item.finishedPropertyType,
   propertyPurpose:item.propertyPurpose,qualifyingProperty:item.qualifyingProperty,propertyEvidence:item.propertyEvidence,
   originationValue:item.originationValue,currentRealisableValue:item.currentRealisableValue,purchasePrice:item.purchasePrice,
   periodicDebtService:item.periodicDebtService,propertyCashFlows:item.propertyCashFlows,repaymentEvidence:item.repaymentEvidence,
   drawn:drawn+undrawn,undrawn:0},ask,counterpartyWeight,sharedGross===null?null:sharedGross*share);
  if(!mapped)return undefined;
  parts.push({propertyId:item.propertyId,share,drawn,undrawn,ead,ccf,propertyValue:values[i],...mapped,rwa:ead*mapped.riskWeight/100});
 }
 const expectedEad=Number(row.drawn)+Number(row.undrawn)*ccf/100;
 const reconciles=(actual,expected)=>Number.isFinite(actual)&&Math.abs(actual-expected)<=1e-9*Math.max(1,Math.abs(expected));
 if(!reconciles(parts.reduce((n,p)=>n+p.drawn,0),Number(row.drawn))||!reconciles(parts.reduce((n,p)=>n+p.undrawn,0),Number(row.undrawn))||!reconciles(parts.reduce((n,p)=>n+p.ead,0),expectedEad))return ask('mixedPropertyReconciliation','Reconcile allocated funded, undrawn and converted exposure totals.');
 return {riskWeight:parts.reduce((sum,p)=>sum+p.share*p.riskWeight,0),clause:'16(7)(ii), Tables 12–15',mixedPropertyWorking:{total,parts,...(sharedGross===null?{}:{sharedGross})}};
}

export function sharedFinishedPropertyWeight(row,group,ask,counterpartyWeight){
 const fields=['borrowerId','finishedPropertyType','propertyPurpose','qualifyingProperty','originationValue','currentRealisableValue','purchasePrice'];
 if(group.length<2||!group.every(x=>x.classification==='FINISHED_PROPERTY'&&
   x.sharedPropertyStatus==='VERIFIED_SAME_BANK_SEQUENTIAL'&&present(x.sharedPropertyEvidence)&&
   x.sharedPropertyEvidence===row.sharedPropertyEvidence&&x.sharedPropertyFacilityCount===group.length&&
   amount(x.drawn)&&amount(x.undrawn)&&(Number(x.undrawn)===0||(['ORDINARY_UP_TO_ONE_YEAR','ORDINARY_OVER_ONE_YEAR','UNCONDITIONALLY_CANCELLABLE','CC_OD_LARGE_WORKING_CAPITAL'].includes(x.commitmentType)&&present(x.commitmentEvidence)))&&!x.guaranteeId&&!x.collateralId&&!x.financialCollateralId&&
   fields.every(f=>String(x[f]??'')===String(row[f]??''))))
  return ask('propertyLink','Reconcile the complete same-bank sequential facility group, common valuations and legal evidence.');
 const gross=group.reduce((sum,x)=>sum+Number(x.drawn)+Number(x.undrawn),0);
 if(!Number.isFinite(gross))return ask('propertyLink','Resolve shared gross exposure overflow.');
 const mapped=finishedPropertyWeight(row,ask,counterpartyWeight,gross);
 if(!mapped)return undefined;
 return {...mapped,propertyWorking:{...mapped.propertyWorking,sharedFacilityIds:group.map(x=>x.id),sharedPropertyEvidence:row.sharedPropertyEvidence}};
}

export function sharedMixedPropertyWeight(row,group,ask,counterpartyWeight,ccf){
 const keys=['propertyId','finishedPropertyType','propertyPurpose','qualifyingProperty','originationValue','currentRealisableValue','purchasePrice'];
 const signature=x=>JSON.stringify(x.propertyItems.map(p=>keys.map(k=>String(p?.[k]??''))).sort((a,b)=>a[0].localeCompare(b[0])));
 if(!Array.isArray(row.propertyItems)||group.length<2||!group.every(x=>x.classification==='MIXED_PROPERTY'&&
   x.borrowerId===row.borrowerId&&x.sharedPropertyStatus==='VERIFIED_SAME_BANK_SEQUENTIAL'&&
   present(x.sharedPropertyEvidence)&&x.sharedPropertyEvidence===row.sharedPropertyEvidence&&
   x.sharedPropertyFacilityCount===group.length&&Array.isArray(x.propertyItems)&&signature(x)===signature(row)&&
   amount(x.drawn)&&amount(x.undrawn)&&!x.guaranteeId&&!x.collateralId&&!x.financialCollateralId&&
   (Number(x.undrawn)===0||(['ORDINARY_UP_TO_ONE_YEAR','ORDINARY_OVER_ONE_YEAR','UNCONDITIONALLY_CANCELLABLE','CC_OD_LARGE_WORKING_CAPITAL'].includes(x.commitmentType)&&present(x.commitmentEvidence)))))
  return ask('propertyLink','Reconcile identical complete mixed-property pools and same-bank sequential facility evidence; partial overlaps are unsupported.');
 const gross=group.reduce((sum,x)=>sum+Number(x.drawn)+Number(x.undrawn),0);
 if(!Number.isFinite(gross))return ask('propertyLink','Resolve shared gross exposure overflow.');
 const mapped=mixedPropertyWeight(row,ask,counterpartyWeight,ccf,gross);
 if(!mapped)return undefined;
 return {...mapped,mixedPropertyWorking:{...mapped.mixedPropertyWorking,sharedFacilityIds:group.map(x=>x.id),sharedPropertyEvidence:row.sharedPropertyEvidence}};
}
