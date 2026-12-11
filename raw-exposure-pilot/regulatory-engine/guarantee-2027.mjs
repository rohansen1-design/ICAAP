export const guaranteeFields='id facilityId asOf scope guarantorType currency coveredAmount coverage direct irrevocable unconditional timelyPayment enforceability noMismatch noMaterialityThreshold evidence';
const present=x=>typeof x==='string'&&x.trim()!=='';
const positive=x=>(typeof x==='number'||present(x))&&Number.isFinite(Number(x))&&Number(x)>0;
const flags=['direct','irrevocable','unconditional','timelyPayment','enforceability','noMismatch','noMaterialityThreshold'];

export function applyGuarantees(data,credit,useSplitCrm=false){
 const {facilities=[],guarantees=[],asOf,scope}=data;
 const questions=[...credit.questions];
 const blocked=new Set();
 const ask=(id,field,question)=>{blocked.add(id);questions.push({id,field,question});};
 const allocations=new Map();
 for(const guarantee of guarantees){
  const linked=facilities.filter(row=>row.guaranteeId===guarantee.id);
  if(!present(guarantee.id)||!present(guarantee.facilityId)||linked.length!==1||
     linked[0].id!==guarantee.facilityId||guarantees.filter(row=>row.id===guarantee.id).length!==1){
   ask(guarantee.facilityId,'guaranteeLink','Allocate each guarantee once and link it to exactly one matching source facility.');
  }
 }
 for(const facility of facilities.filter(row=>present(row.guaranteeId))){
  const g=guarantees.find(row=>row.id===facility.guaranteeId);
  if(!g||g.facilityId!==facility.id||g.asOf!==asOf||g.scope!==scope||!positive(g.coveredAmount)||
     !['CENTRAL_GOVT','STATE_GOVT'].includes(g.guarantorType)||g.currency!=='INR'||g.coverage!=='PRO_RATA_ALL_PAYMENTS'||
     !present(g.evidence)||!flags.every(key=>g[key]==='YES')){
   ask(facility.id,'guaranteeEvidence','Supply the dated central or state guarantee and legal evidence for direct, irrevocable, unconditional and timely pro-rata cover without mismatch or materiality threshold.');
   continue;
  }
  const split=useSplitCrm&&present(facility.financialCollateralId);
  const collateralAllocation=split?credit.workings.find(row=>row.id===facility.id)?.financialCrm?.allocation:null;
  if(split&&(!collateralAllocation||collateralAllocation.collateralExposure+Number(g.coveredAmount)>Number(facility.drawn))){
   ask(facility.id,'crmAllocation','Reconcile the separate collateral and guarantee amounts to the gross funded exposure.');
   continue;
  }
  if(facility.status!=='PERFORMING'||!['CORPORATE','NBFC'].includes(facility.classification)||present(facility.collateralId)||(!split&&present(facility.financialCollateralId))||Number(facility.undrawn)!==0){
   ask(facility.id,'guaranteeScope','This treatment requires a performing drawn corporate or NBFC facility and a single guarantee without other protection.');
   continue;
  }
  if(Number(g.coveredAmount)>Number(facility.drawn)){
   ask(facility.id,'guaranteeAmount','Reconcile the allocated cover to the funded exposure. The allocated amount cannot exceed the exposure.');
   continue;
  }
  allocations.set(facility.id,g);
 }
 const workings=credit.workings.map(row=>{
  if(blocked.has(row.id))return {...row,rwa:null};
  const g=allocations.get(row.id);
  if(!g)return row;
  const protectedEad=Number(g.coveredAmount);
  if(!Number.isFinite(row.netEad)||protectedEad>row.netEad+1e-9){ask(row.id,'guaranteeAmount','Guarantee allocation exceeds residual exposure after recognised collateral.');return {...row,rwa:null};}
  const unprotectedEad=Math.max(0,row.netEad-protectedEad);
  const guarantorRiskWeight=g.guarantorType==='STATE_GOVT'?20:0;
  const protectedRwa=protectedEad*guarantorRiskWeight/100;
  const unprotectedRwa=unprotectedEad*row.riskWeight/100;
  return {...row,rwa:protectedRwa+unprotectedRwa,guarantee:{id:g.id,protectedEad,unprotectedEad,
   guarantorRiskWeight,protectedRwa,unprotectedRwa,clause:'7 and 39(4)–(7)',evidence:g,...(row.financialCrm?.allocation?{
    allocation:{...row.financialCrm.allocation,guaranteedExposure:protectedEad,
     uncoveredExposure:row.ead-row.financialCrm.allocation.collateralExposure-protectedEad},
    collateralResidualRwa:(row.financialCrm.allocation.collateralExposure-row.financialCrm.eligibleCollateral)*row.riskWeight/100,
    uncoveredRwa:(row.ead-row.financialCrm.allocation.collateralExposure-protectedEad)*row.riskWeight/100
   }:{})}};
 });
 const creditRwa=workings.reduce((sum,row)=>sum+row.rwa,0);
 return {...credit,questions,workings,creditRwa:questions.length||!Number.isFinite(creditRwa)?null:creditRwa};
}
