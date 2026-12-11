import {reportingRegime} from './rule-applicability.mjs';

export const financeFields='yearEnd scope interestIncome interestExpense interestAssets dividendIncome feeIncome feeExpense otherIncome otherExpense tradingPnl bankingPnl mappingEvidence reconciliationEvidence';
const amounts=financeFields.split(' ').slice(2,-2);
const present=x=>typeof x==='string'&&x.trim()!=='';
const numeric=x=>(typeof x==='number'||present(x))&&Number.isFinite(Number(x));
const mean=values=>values.reduce((sum,x)=>sum+x,0)/values.length;

export function progressiveBic(bi){
 if(!Number.isFinite(bi)||bi<0)throw Error('Invalid business indicator');
 const bands=[{amount:Math.min(bi,8000),rate:.12},{amount:Math.min(Math.max(bi-8000,0),232000),rate:.15},{amount:Math.max(bi-240000,0),rate:.18}].map(x=>({...x,charge:x.amount*x.rate}));
 return {bucket:bi<=8000?1:bi<=240000?2:3,bands,bic:bands.reduce((s,x)=>s+x.charge,0)};
}
// Standalone Basel-style ILM arithmetic; applicability and loss perimeter require regulatory confirmation.
export function lossMultiplierPreview(bic,annualLosses){
 if(!Number.isFinite(bic)||bic<=0||!Array.isArray(annualLosses)||annualLosses.length<5||annualLosses.length>10||annualLosses.some(x=>!Number.isFinite(x)||x<0))throw Error('Invalid BIC or annual loss history');
 const averageAnnualLoss=mean(annualLosses),lossComponent=15*averageAnnualLoss;
 const ilm=Math.log(Math.E-1+(lossComponent/bic)**.8);
 const capitalCharge=bic*ilm;
 if(!Number.isFinite(capitalCharge))throw Error('Invalid loss multiplier result');
 return {averageAnnualLoss,lossComponent,ilm,capitalCharge,rwa:capitalCharge*12.5,previewOnly:true};
}
// Annual loss history reconciliation, not a regulatory eligibility determination.
export function reconcileAnnualLossHistory(rows,{asOf,scope,years,controlTotal,evidence}){
 if(![5,6,7,8,9,10].includes(years)||!present(evidence)||!numeric(controlTotal)||Number(controlTotal)<0||!/^\d{4}-\d\d-\d\d$/.test(asOf)||!Number.isFinite(Date.parse(asOf)))throw Error('Invalid loss history controls');
 const y=Number(asOf.slice(0,4))-(asOf.slice(5)<'03-31'?1:0);
 const expected=Array.from({length:years},(_,i)=>(y-i)+'-03-31');
 if(rows.length!==years)throw Error('Incomplete annual loss history');
 const annual=expected.map(yearEnd=>{
  const matches=rows.filter(r=>r.yearEnd===yearEnd);
  const r=matches[0];
  if(matches.length!==1||r.scope!==scope||!present(r.evidence)||!numeric(r.grossLoss)||!numeric(r.recoveries)||Number(r.grossLoss)<0||Number(r.recoveries)<0||Number(r.recoveries)>Number(r.grossLoss))throw Error('Unreconciled annual loss: '+yearEnd);
  return {yearEnd,grossLoss:Number(r.grossLoss),recoveries:Number(r.recoveries),netLoss:Number(r.grossLoss)-Number(r.recoveries),evidence:r.evidence};
 });
 const total=annual.reduce((s,r)=>s+r.netLoss,0);
 if(Math.abs(total-Number(controlTotal))>1e-7)throw Error('Loss history control total mismatch');
 return {annual,total,annualLosses:annual.map(r=>r.netLoss),previewOnly:true};
}
export function calculateOperationalRisk({asOf,scope,finance=[],opControls={},opLossHistory=[],opLossControls={}}) {
 const questions=[];
 const ask=(field,question,row=null)=>questions.push({field,question,row});
 const rule={clause:'Chapter IV, 24–35 and amended Table 8',
  base:'https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13137',
  source:'https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13744&Mode=0'};
 const withheld=()=>({rule,questions,result:null});
 if(reportingRegime(asOf).id!=='APRIL_2027') {
  ask('asOf','Supply an applicable reporting date from 1 April 2027.');
  return withheld();
 }
 if(scope!=='SOLO'||!['YES','NO'].includes(opControls.standaloneBucket1)||opControls.noScopeAdjustments!=='YES'||!present(opControls.evidence)) {
  ask('opControls','Confirm standalone bucket 1 applicability, group allocation and scope adjustments. Supply the approved scope evidence.');
 }
 const y=Number(asOf.slice(0,4))-(asOf.slice(5)<'03-31'?1:0);
 const expected=[0,1,2].map(i=>(y-i)+'-03-31');
 if(finance.length!==3||expected.some(date=>finance.filter(row=>row.yearEnd===date).length!==1)) {
  ask('finance','Supply one mapped finance record for each year end: '+expected.join(', ')+'.');
 }
 for(const row of finance) {
  if(row.scope!==scope||!present(row.mappingEvidence)||!present(row.reconciliationEvidence)) {
   ask('financeEvidence','Provide the same-perimeter amended Table 8 mapping and financial-statement reconciliation references.',row.yearEnd);
  }
  for(const field of amounts) {
   if(!numeric(row[field])||(!field.endsWith('Pnl')&&Number(row[field])<0)) {
    ask(field,'Enter the reconciled INR crore amount, including explicit zero where applicable.',row.yearEnd);
   }
  }
 }
 if(questions.length)return withheld();
 const annual=expected.map(date=>{
  const row=finance.find(item=>item.yearEnd===date);
  const values=Object.fromEntries(amounts.map(key=>[key,Number(row[key])]));
  return {yearEnd:date,...values,absoluteNetInterest:Math.abs(values.interestIncome-values.interestExpense),
   absoluteTradingPnl:Math.abs(values.tradingPnl),absoluteBankingPnl:Math.abs(values.bankingPnl),
   mappingEvidence:row.mappingEvidence,reconciliationEvidence:row.reconciliationEvidence};
 });
 const avg=key=>mean(annual.map(row=>row[key]));
 const interestCap=.0225*avg('interestAssets');
 const ildc=Math.min(avg('absoluteNetInterest'),interestCap)+avg('dividendIncome');
 const sc=Math.max(avg('feeIncome'),avg('feeExpense'))+Math.max(avg('otherIncome'),avg('otherExpense'));
 const fc=avg('absoluteTradingPnl')+avg('absoluteBankingPnl');
 const businessIndicator=ildc+sc+fc;
 if(!Number.isFinite(businessIndicator)||businessIndicator<0) {
  ask('businessIndicator','Resolve invalid business indicator.');
  return withheld();
 }
 const assessment=progressiveBic(businessIndicator);
 if(assessment.bucket!==1){
  let lossPreview=null;
  if(opControls.standaloneBucket1==='NO'&&opLossControls.method==='BIC_ONLY'&&Number.isInteger(opLossControls.qualifyingYears)&&opLossControls.qualifyingYears>=0&&opLossControls.qualifyingYears<5&&opLossControls.noSupervisoryOverride==='YES'&&present(opLossControls.eligibilityEvidence)){
   return {rule,questions,result:{annual,interestCap,ildc,sc,fc,businessIndicator,bucket:assessment.bucket,bands:assessment.bands,bic:assessment.bic,ilm:1,capitalCharge:assessment.bic,multiplier:12.5,rwa:assessment.bic*12.5}};
  }
  try{
   if(opControls.standaloneBucket1!=='NO')throw Error('Reconcile declared bucket to calculated business indicator');
   const history=reconcileAnnualLossHistory(opLossHistory,{...opLossControls,asOf,scope});
   lossPreview={history,...lossMultiplierPreview(assessment.bic,history.annualLosses)};
   if(opLossControls.method==='LOSS_BASED'&&opLossControls.paragraph39Validated==='YES'&&opLossControls.noSupervisoryOverride==='YES'&&present(opLossControls.eligibilityEvidence)&&(opLossControls.years===10||opLossControls.transitionWindowConfirmed==='YES')){
    return {rule,questions,result:{annual,interestCap,ildc,sc,fc,businessIndicator,bucket:assessment.bucket,bands:assessment.bands,bic:assessment.bic,ilm:lossPreview.ilm,capitalCharge:lossPreview.capitalCharge,multiplier:12.5,rwa:lossPreview.rwa,lossHistory:history,lossComponent:lossPreview.lossComponent}};
   }
  }catch(e){ask('opLossHistory',e.message);}
  ask('businessIndicator','Bucket 2 or 3 requires verified RBI loss eligibility and supervisory ILM treatment before release.');return {...withheld(),bicPreview:assessment,lossPreview};
 }
 if(opControls.standaloneBucket1!=='YES'){ask('opControls','Reconcile declared bucket to calculated business indicator.');return withheld();}
 const capitalCharge=assessment.bic;
 return {rule,questions,result:{annual,interestCap,ildc,sc,fc,businessIndicator,
  bucket:assessment.bucket,bands:assessment.bands,bic:capitalCharge,ilm:1,capitalCharge,multiplier:12.5,rwa:capitalCharge*12.5}};
}
