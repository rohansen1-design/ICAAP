import {anniversary} from './eligible-capital.mjs';

const text=value=>typeof value==='string'&&value.trim().length>0;
const number=value=>(typeof value==='number'||text(value))&&Number.isFinite(Number(value));
const equal=(a,b)=>number(a)&&number(b)&&Math.abs(Number(a)-Number(b))<1e-7;

const metrics={
 facilities:['drawn','undrawn'],ccrTrades:['notional','mtm'],irMarketPositions:['dirtyValue'],equityPositions:['value'],
 positions:['quantity'],options:['quantity','marketValueInrCrore'],capitalHoldings:['carryingValue'],capitalInstruments:['gross'],
 capitalAdjustments:['gross'],capitalHoldingExclusions:['excludedAmount'],
 finance:['interestIncome','interestExpense','interestAssets','dividendIncome','feeIncome','feeExpense','otherIncome','otherExpense','tradingPnl','bankingPnl']
};
const unsupportedClasses=['SECURITISATION','CCP_DEFAULT_FUNDS','OTHER_UNMODELLED_EXPOSURES'];
const dsibRates=[0,.2,.4,.6,.8,1];

const inventoryId=(group,row)=>group==='capitalHoldingExclusions'?row.holdingId:group==='finance'?row.yearEnd:row.id;

export function reconcileAprilInventory(data,control){
 const issues=[];
 const groups=[];
 if(control?.asOf!==data.asOf||control?.scope!==data.scope||!text(control?.bankId)||!text(control?.perimeterEvidence)||
    !Array.isArray(control?.groups)||!Array.isArray(control?.unsupported))
  return {ready:false,issues:['Bank-wide dated perimeter and independent inventory controls are missing.'],groups};
 const sourceIds=new Set();
 for(const [group,keys] of Object.entries(metrics)){
  const matches=control.groups.filter(g=>g?.group===group),g=matches[0];
  const expected=data[group]??[];
  const keyOf=r=>inventoryId(group,r);
  if(matches.length!==1||!Array.isArray(expected)||!Array.isArray(g.rows)||!text(g.evidence)||g.rows.length!==expected.length||
     new Set(g.rows.map(r=>r?.id)).size!==g.rows.length||new Set(expected.map(keyOf)).size!==expected.length){
   issues.push('Reconcile the independent '+group+' inventory.');
   continue;
  }
  const start=issues.length;
  for(const record of g.rows){
   const row=expected.find(r=>keyOf(r)===record?.id);
   if(!row||!text(record.id)||!text(record.sourceId)||sourceIds.has(record.sourceId)||
      !keys.every(key=>equal(row[key],record[key]))){
    issues.push('Unmatched, duplicated or misvalued '+group+' source record.');
    continue;
   }
   sourceIds.add(record.sourceId);
  }
  for(const key of keys){
   const total=expected.reduce((sum,row)=>sum+Number(row[key]),0);
   if(!equal(g.totals?.[key],total))issues.push('Independent '+group+' '+key+' total does not reconcile.');
  }
  groups.push({group,recordCount:g.rows.length,ready:issues.length===start});
 }
 if(control.groups.some(g=>!Object.hasOwn(metrics,g?.group)))issues.push('Unknown independent inventory group.');
 for(const kind of unsupportedClasses){
  const rows=control.unsupported.filter(r=>r?.kind===kind);
  if(rows.length!==1||rows[0].recordCount!==0||!equal(rows[0].grossAmount,0)||!text(rows[0].evidence))
   issues.push('Unresolved inventory for '+kind+'.');
 }
 if(control.unsupported.some(r=>!unsupportedClasses.includes(r?.kind)))issues.push('Unknown unsupported inventory class.');
 if(data.leverageSft&&['principal','master','agency'].some(key=>data.leverageSft[key]?.length))
  issues.push('SFTs need a reconciled credit and market-risk inventory before statutory release.');
 else if(!text(data.leverageControls?.noSftEvidence))issues.push('Evidence the absence of SFTs.');
 return {ready:issues.length===0,issues,groups,bankId:control.bankId,asOf:control.asOf,scope:control.scope};
}

export function reconcileAprilOverlays(data,inventory){
 const o=data.statutoryControls?.overlays;
 const validRate=(value,maximum)=>number(value)&&Number(value)>=0&&Number(value)<=maximum;
 if(o?.asOf!==data.asOf||o?.scope!==data.scope||!inventory?.bankId||o?.bankId!==inventory.bankId||
    data.scope!=='SOLO'||o.institutionType!=='DOMESTIC_COMMERCIAL_BANK'||
    !Number.isInteger(o.dsibBucket)||o.dsibBucket<0||o.dsibBucket>=dsibRates.length||
    !validRate(o.cccb,2.5)||![o.supervisoryCet1,o.supervisoryTier1,o.supervisoryTotal].every(x=>validRate(x,100))||
    ![o.designationEvidence,o.cccbEvidence,o.supervisoryEvidence].every(text))
  return {ready:false,issues:['Reconcile the dated D-SIB designation, applicable CCCB determination and bank-specific supervisory decision.']};
 return {ready:true,issues:[],ccb:2.5,ccyb:Number(o.cccb),dsib:dsibRates[o.dsibBucket],
  supervisoryCet1:Number(o.supervisoryCet1),supervisoryTier1:Number(o.supervisoryTier1),
  supervisoryTotal:Number(o.supervisoryTotal),minimumLeverage:o.dsibBucket===0?3.5:4,evidence:[o.designationEvidence,o.cccbEvidence,o.supervisoryEvidence].join(' | ')};
}

export function reconcileAprilProvisionBasis(data,result,inventory){
 const basis=data.statutoryControls?.provisionBasis;
 const credit=result.bridge.rows.find(row=>row.id==='credit')?.rwa;
 const ccr=result.bridge.rows.find(row=>row.id==='ccr')?.rwa;
 if(!inventory?.ready||!number(credit)||Number(credit)<0||!number(ccr)||Number(ccr)<0||!text(basis?.evidence)||!equal(basis.creditRwa,credit)||!equal(basis.ccrRwa,ccr)||
    !['INCLUDED','EXCLUDED'].includes(basis.ccrTreatment)||!text(basis.ccrTreatmentEvidence))
  return {ready:false,issues:['Reconcile the standardised credit RWA basis and evidence the treatment of counterparty default RWA.']};
 const rwa=credit+(basis.ccrTreatment==='INCLUDED'?ccr:0);
 if(!Number.isFinite(rwa)||rwa<0)return {ready:false,issues:['Invalid standardised credit RWA basis.']};
 return {ready:true,issues:[],creditRwa:credit,ccrRwa:ccr,ccrTreatment:basis.ccrTreatment,rwa,cap:rwa*.0125,evidence:basis.evidence};
}


export const aprilRuleVerification=Object.freeze({
 version:'APRIL_2027_COVERED',
 issues:Object.freeze([
  'Verify operative source clauses and completeness for non-pilot credit, CCR, CVA, market and operational-risk treatments.',
  'Verify the statutory general-provision perimeter, including treatment of counterparty default RWA.',
  'Independently confirm institution-specific designations, active buffer decisions and supervisory requirements.'
 ])
});

const ccrClasses=[
 'BILATERAL_OTC','EXCHANGE_TRADED_BILATERAL','LONG_SETTLEMENT','SFT',
 'QCCP_TRADE','NON_QCCP_TRADE','QCCP_DEFAULT_FUND','NON_QCCP_DEFAULT_FUND','CASH_SETTLEMENT'
];
const supervisoryKinds=[['DSIB','dsib'],['CCCB','ccyb'],['SUPERVISORY_CET1','supervisoryCet1'],
 ['SUPERVISORY_TIER1','supervisoryTier1'],['SUPERVISORY_TOTAL','supervisoryTotal']];

export function aprilStatutoryControlsTemplate(data){
 const {asOf,scope}=data,bankId='';
 const blank=fields=>Object.fromEntries(fields.map(field=>[field,null]));
 const groups=Object.entries(metrics).map(([group,keys])=>({
  group,rows:(data[group]??[]).map(row=>({id:inventoryId(group,row),sourceId:'',...blank(keys)})),
  totals:blank(keys),evidence:''
 }));
 return {
  inventory:{asOf,scope,bankId,perimeterEvidence:'',groups,
   unsupported:unsupportedClasses.map(kind=>({kind,recordCount:null,grossAmount:null,evidence:''}))},
  overlays:{asOf,scope,bankId,institutionType:'',dsibBucket:null,cccb:null,designationEvidence:'',cccbEvidence:'',
   supervisoryCet1:null,supervisoryTier1:null,supervisoryTotal:null,supervisoryEvidence:''},
  provisionBasis:{creditRwa:null,ccrRwa:null,ccrTreatment:'',ccrTreatmentEvidence:'',evidence:''},
  releaseEvidence:{asOf,scope,bankId,inventoryReference:'',preparedBy:'',reviewedBy:'',reviewDate:'',
   ccrClasses:ccrClasses.map(kind=>({kind,positionIds:[],rwa:null,evidence:''})),
   supervisoryRegister:supervisoryKinds.map(([kind])=>({kind,bankId,scope,rate:null,effectiveFrom:'',effectiveThrough:'',
    reference:'',officialUrl:'',decision:''}))}
 };
}

const iso=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&
 Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const dated=(row,asOf)=>iso(row?.effectiveFrom)&&iso(row?.effectiveThrough)&&
 row.effectiveFrom<=asOf&&asOf<=row.effectiveThrough;
const rbiSource=value=>{
 try{
  const url=new URL(value);
  return url.protocol==='https:'&&url.pathname!=='/'&&(url.hostname==='rbi.org.in'||url.hostname.endsWith('.rbi.org.in'));
 }catch{return false;}
};

export function assessAprilStatutoryEvidence(data,result,controls){
 const packet=data.statutoryControls?.releaseEvidence;
 const issues=[];
 const classes=packet?.ccrClasses;
 const register=packet?.supervisoryRegister;
 const id=controls.inventory.bankId;
 const {asOf,scope}=data;
 if(!packet||packet.asOf!==asOf||packet.scope!==scope||packet.bankId!==id||!text(id)||
    !text(packet.inventoryReference)||!text(packet.preparedBy)||!text(packet.reviewedBy)||
    packet.preparedBy.trim().toLowerCase()===packet.reviewedBy.trim().toLowerCase()||
    !iso(packet.reviewDate)||packet.reviewDate<asOf){
  issues.push('Supply the dated bank reconciliation and independent inventory reviewer.');
 }
 if(!Array.isArray(classes)||classes.length!==ccrClasses.length){
  issues.push('Reconcile the complete April counterparty default and cash settlement class schedule.');
 }else{
  for(const kind of ccrClasses){
   const matches=classes.filter(row=>row?.kind===kind),row=matches[0];
   if(matches.length!==1||!text(row.evidence)||!Array.isArray(row.positionIds)||!number(row.rwa)||Number(row.rwa)<0){
    issues.push('Missing or invalid independent CCR class control for '+kind+'.');
    continue;
   }
   if(kind==='BILATERAL_OTC'){
    const ids=data.ccrTrades.map(trade=>trade.id);
    if(row.positionIds.length!==ids.length||new Set(row.positionIds).size!==ids.length||
       ids.some(tradeId=>!row.positionIds.includes(tradeId))||!equal(row.rwa,result.ccr.rwa))
     issues.push('Bilateral OTC inventory or counterparty default RWA does not reconcile.');
   }else if(row.positionIds.length||Number(row.rwa)!==0){
    issues.push('Unsupported nonzero statutory exposure class: '+kind+'.');
   }
  }
 }
 const o=controls.overlays;
 const expected=supervisoryKinds;
 if(!Array.isArray(register)||register.length!==expected.length||!o.ready){
  issues.push('Supply dated, bank-specific evidence for each buffer and supervisory determination.');
 }else for(const [kind,rate] of expected){
  const matches=register.filter(row=>row?.kind===kind),row=matches[0];
  if(matches.length!==1||row.bankId!==id||row.scope!==scope||!dated(row,asOf)||!text(row.reference)||
     !equal(row.rate,o[rate])||
     ((kind==='DSIB'||kind==='CCCB')&&!rbiSource(row.officialUrl))||
     (kind.startsWith('SUPERVISORY_')&&row.decision!==(Number(row.rate)===0?'NO_ADDITIONAL_REQUIREMENT':'ACTIVE_REQUIREMENT')))
   issues.push('Unverified or inconsistent supervisory evidence for '+kind+'.');
 }
 if(controls.provisionBasis.ready&&controls.provisionBasis.ccrTreatment!=='INCLUDED')
  issues.push('The covered statutory basis requires the bilateral counterparty default RWA inclusion interpretation.');
 return {ready:issues.length===0,issues};
}

export function assessAprilCashSettlements(data){
 const pack=data.statutoryControls?.cashSettlements;
 if(pack===undefined)return null;
 const issues=[],workings=[];
 const nonnegative=value=>number(value)&&Number(value)>=0;
 if(pack?.asOf!==data.asOf||pack?.scope!==data.scope||!text(pack?.evidence)||!text(pack?.calendarEvidence)||
    !Array.isArray(pack?.rows)||pack.rowCount!==pack.rows.length||!nonnegative(pack?.grossTransferred)){
  return {ready:false,issues:['Reconcile the dated cash settlement inventory, business-day calendar and independent transfer control.'],workings};
 }
 const ids=new Set();
 const ccrIds=new Set((data.ccrTrades??[]).map(trade=>trade.id));
 const classControl=data.statutoryControls?.releaseEvidence?.ccrClasses;
 if(Array.isArray(classControl)){
  const reported=classControl.find(row=>row?.kind==='CASH_SETTLEMENT')?.positionIds;
  if(!Array.isArray(reported)||reported.length!==pack.rows.length||new Set(reported).size!==reported.length||
     pack.rows.some(row=>!reported.includes(row?.id)))
   issues.push('Cash settlement position IDs do not reconcile to the independent CCR class schedule.');
 }
 for(const row of pack.rows){
  if(!text(row?.id)||ids.has(row.id)||ccrIds.has(row.id)||!['SECURITIES','FX','GOLD'].includes(row.product)||
     !['DVP','FREE_DELIVERY'].includes(row.method)||row.status!=='FAILED_OPEN'||!text(row.evidence)||
     !iso(row.dueDate)||row.dueDate>data.asOf||!Number.isInteger(row.daysOverdue)||row.daysOverdue<0||row.daysOverdue>(Date.parse(data.asOf)-Date.parse(row.dueDate))/86400000||
     !nonnegative(row.transferred)||!number(row.replacementCost)){
   issues.push('Reconcile unique open cash settlement failure, valuation and aging for '+(row?.id??'the source record')+'.');
   continue;
  }
  ids.add(row.id);
  const replacementCost=Math.max(0,Number(row.replacementCost));
  const transferred=Number(row.transferred),days=row.daysOverdue;
  if(row.method==='DVP'){
   if(transferred!==0){
    issues.push('Confirm simultaneous settlement and zero delivered amount for failed DvP '+row.id+'.');
    continue;
   }
   const factor=days<5?0:days<=15?.09:days<=30?.5:days<=45?.75:1;
   workings.push({id:row.id,method:row.method,days,replacementCost,factor,capitalCharge:replacementCost*factor,rwa:null});
   continue;
  }
  if(row.firstLegDelivered!=='YES'||row.sameValueDate!=='NO'||transferred<=0||
     (days<5&&(!nonnegative(row.counterpartyRiskWeightPct)||!text(row.riskWeightEvidence)))){
   issues.push('Evidence the delivered first leg, unresolved second leg and applicable counterparty risk weight for '+row.id+'.');
   continue;
  }
  const exposure=transferred+(days>=5?replacementCost:0);
  const riskWeightPct=days>=5?1250:Number(row.counterpartyRiskWeightPct);
  const rwa=exposure*riskWeightPct/100;
  if(!Number.isFinite(rwa)){
   issues.push('Resolve numeric range for '+row.id+'.');
   continue;
  }
  workings.push({id:row.id,method:row.method,days,exposure,riskWeightPct,capitalCharge:null,rwa});
 }
 const gross=pack.rows.reduce((sum,row)=>sum+Number(row?.transferred),0);
 if(!equal(gross,pack.grossTransferred))issues.push('Cash settlement delivered amounts do not reconcile to the independent control.');
 const dvpCapitalCharge=workings.reduce((sum,r)=>sum+(r.capitalCharge??0),0);
 const freeDeliveryRwa=workings.reduce((sum,r)=>sum+(r.rwa??0),0);
 if(![dvpCapitalCharge,freeDeliveryRwa].every(Number.isFinite))issues.push('Resolve settlement totals outside finite numeric range.');
 return {ready:issues.length===0,issues,workings,dvpCapitalCharge:issues.length?null:dvpCapitalCharge,
  freeDeliveryRwa:issues.length?null:freeDeliveryRwa,provisionCapMapped:false,
  source:'https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13159',clause:'86(3)–(5), Table 18'};
}

export function assessAprilBilateralRepo(data,credit){
 const pack=data.statutoryControls?.bilateralRepo;
 if(pack===undefined)return null;
 const issues=[],workings=[];
 const positive=value=>number(value)&&Number(value)>0;
 if(pack?.asOf!==data.asOf||!iso(data.asOf)||pack?.scope!==data.scope||!text(pack?.evidence)||
    !Array.isArray(pack?.rows)||pack.rowCount!==pack.rows.length||
    !number(pack?.grossCash)||!number(pack?.grossSecurities))
  return {ready:false,issues:['Supply the dated bilateral repo inventory and independent gross cash and security totals.'],workings};
 const ids=new Set();
 const cashRows=data.statutoryControls?.cashSettlements?.rows;
 const otherIds=new Set([...(data.ccrTrades??[]),...(Array.isArray(cashRows)?cashRows:[])].map(row=>row?.id));
 const classSchedule=data.statutoryControls?.releaseEvidence?.ccrClasses;
 if(Array.isArray(classSchedule)){
  const reported=classSchedule.find(row=>row?.kind==='SFT')?.positionIds;
  if(!Array.isArray(reported)||reported.length!==pack.rows.length||new Set(reported).size!==reported.length||
     pack.rows.some(row=>!reported.includes(row?.id)))issues.push('Bilateral repo IDs do not reconcile to the independent SFT class schedule.');
 }
 for(const row of pack.rows){
  const counterparty=credit.workings.find(w=>w.id===row?.riskFacilityId&&w.borrowerId===row?.borrowerId);
  if(!text(row?.id)||ids.has(row.id)||otherIds.has(row.id)||!['REPO','REVERSE_REPO'].includes(row.product)||
     row.currency!=='INR'||row.securityType!=='CENTRAL_GOVERNMENT_INR'||row.settlement!=='BILATERAL_OPEN'||
     row.netting!=='NONE'||row.dailyRemargining!=='YES'||row.dailyValuation!=='YES'||row.collateralEligible!=='YES'||
     !['BANKING','HFT'].includes(row.book)||!iso(row.securityMaturity)||row.securityMaturity<=data.asOf||
     !positive(row.cash)||!positive(row.securityValue)||!text(row.evidence)||!text(row.riskWeightEvidence)||
     !Number.isFinite(credit.creditRwa)||!Number.isFinite(counterparty?.riskWeight)||counterparty.riskWeight<0||counterparty.evidence?.status!=='PERFORMING'){
   issues.push('Reconcile supported INR repo terms, eligible collateral, daily margin and counterparty risk weight for '+(row?.id??'the source record')+'.');
   continue;
  }
  ids.add(row.id);
  const haircut10=row.securityMaturity<=anniversary(data.asOf,1)?.005:row.securityMaturity<=anniversary(data.asOf,5)?.02:.04;
  const securityHaircut=haircut10*Math.sqrt(5/10);
  const cash=Number(row.cash),securityValue=Number(row.securityValue);
  const adjustedExposure=row.product==='REPO'?securityValue*(1+securityHaircut):cash;
  const adjustedCollateral=row.product==='REPO'?cash:securityValue*(1-securityHaircut);
  const exposure=Math.max(0,adjustedExposure-adjustedCollateral);
  const rwa=exposure*counterparty.riskWeight/100;
  if(!Number.isFinite(rwa)){
   issues.push('Resolve repo numeric range for '+row.id+'.');
   continue;
  }
  workings.push({id:row.id,product:row.product,haircut10,securityHaircut,adjustedExposure,adjustedCollateral,exposure,
   riskWeightPct:counterparty.riskWeight,rwa});
 }
 for(const [key,control] of [['cash','grossCash'],['securityValue','grossSecurities']])
  if(!equal(pack.rows.reduce((sum,row)=>sum+Number(row?.[key]),0),pack[control]))
   issues.push('Bilateral repo '+key+' does not reconcile to the independent control.');
 const rwa=workings.reduce((sum,row)=>sum+row.rwa,0);
 if(!Number.isFinite(rwa))issues.push('Resolve repo totals outside finite numeric range.');
 return {ready:issues.length===0,issues,workings,rwa:issues.length?null:rwa,provisionCapMapped:false,
  source:'https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13159',clause:'162–164, Tables 27 and 29'};
}
