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
  const keyOf=r=>group==='capitalHoldingExclusions'?r.holdingId:group==='finance'?r.yearEnd:r.id;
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
