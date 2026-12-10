export const ratingRegisterFields='facilityId agency sourceType status rating odrPct asOf incSince withdrawalDate referenceBorrower referenceMaturity seniority issuerSeniorityBasis liabilityClass eligibilityEvidence odrEvidence statusEvidence crmReflected';
const grades=['AAA','AA','A','BBB','BB','B','C','D'];
const present=x=>typeof x==='string'&&x.trim()!=='';
const validDate=x=>/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
function sixMonthsAfter(iso){
 const date=new Date(iso),day=date.getUTCDate();
 date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+6);
 const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
 date.setUTCDate(Math.min(day,last));
 return date.toISOString().slice(0,10);
}
function selection(candidates){
 const sorted=[...candidates].sort((a,b)=>a.grade-b.grade||b.riskWeight-a.riskWeight);
 const considered=sorted.slice(0,2);
 return {considered,riskWeight:Math.max(...considered.map(row=>row.riskWeight))};
}

export function registerWeight(row,entries,asOf,ask,mapRating){
 if(!present(row.registerEvidence)||!['ISSUE','SUBSTITUTE'].includes(row.ratingRoute)||!entries.length)
  return ask('ratingRegister','Provide a complete dated eligible rating inventory and select issue or substitution treatment.');
 const candidates=[],activeInc=[];
 const agencies=new Set();
 for(const entry of entries){
  if(!present(entry.agency)||agencies.has(entry.agency)||entry.asOf!==asOf||!present(entry.eligibilityEvidence)||
     !present(entry.statusEvidence)||entry.referenceBorrower!==row.borrowerId||
     (row.ratingRoute==='ISSUE'?entry.sourceType!=='ISSUE':!['OTHER_ISSUE','ISSUER'].includes(entry.sourceType)))
   return ask('ratingRegister','Reconcile one eligible domestic long-term assessment per chosen agency to the same obligor and applicable rating route.');
  agencies.add(entry.agency);
  if(entry.status==='WITHDRAWN'){
   if(!validDate(entry.withdrawalDate)||entry.withdrawalDate>asOf)
    return ask('ratingWithdrawal','Provide the effective withdrawal date and ECRA withdrawal evidence.');
   if(entry.incSince&&(!validDate(entry.incSince)||entry.incSince>entry.withdrawalDate))
    return ask('ratingWithdrawal','Reconcile the INC start date to the subsequent withdrawal date.');
   continue;
  }
  if(entry.status==='INC'&&row.ratingRoute==='ISSUE'){
   if(!validDate(entry.incSince)||entry.incSince>asOf)
    return ask('ratingInc','Provide the ECRA-confirmed INC classification date.');
   activeInc.push({...entry,sixMonthDate:sixMonthsAfter(entry.incSince)});
   continue;
  }
  if(entry.status!=='ACTIVE'||!present(entry.odrEvidence))
   return ask('ratingRegister','Provide a supported active status and latest published agency ODR, or resolve the documented INC or withdrawal status.');
  const mapped=mapRating(entry.rating,entry.odrPct);
  const grade=grades.indexOf(String(entry.rating).replace(/[+-]$/,''));
  if(!mapped||grade<0)return ask('ratingOdr','Supply an eligible long-term rating and its observed default rate as a percentage.');
  candidates.push({...entry,...mapped,grade});
 }
 const expiredInc=activeInc.some(entry=>asOf>entry.sixMonthDate);
 const needUnrated=(!candidates.length&&!expiredInc)||row.ratingRoute==='SUBSTITUTE';
 let unrated;
 if(needUnrated){
  if(!present(row.systemEvidence)||!present(String(row.systemExposure??''))||
     !Number.isFinite(Number(row.systemExposure))||Number(row.systemExposure)<Number(row.drawn))
   return ask('systemExposure','Provide aggregate banking-system exposure and its source evidence for the unrated comparison.');
  unrated=Number(row.systemExposure)>500?150:100;
 }
 let chosen=candidates.length?selection(candidates):{considered:[],riskWeight:unrated};
 let applied=chosen.considered;
 let riskWeight=chosen.riskWeight;
 if(row.ratingRoute==='SUBSTITUTE'){
  if(activeInc.length||candidates.length!==1||!present(row.substitutionEvidence)||
     !['NEVER_RATED','WITHDRAWN'].includes(row.ratingHistory)||!present(row.historyEvidence)||
     (row.ratingHistory==='WITHDRAWN'&&!present(row.withdrawalReason)))
   return ask('ratingSubstitution','Document unrated history, withdrawal reason where applicable, and one equivalent eligible issuer or issue rating.');
  const [candidate]=candidates;
  if(!['SENIOR','PARI_PASSU','SUBORDINATE'].includes(candidate.seniority)||candidate.liabilityClass!=='GENERAL'||
     (candidate.sourceType==='ISSUER'&&candidate.issuerSeniorityBasis!=='SENIOR_UNSECURED')||
     (candidate.sourceType==='OTHER_ISSUE'&&(!validDate(candidate.referenceMaturity)||candidate.referenceMaturity<=asOf||!validDate(row.facilityMaturity)||row.facilityMaturity<=asOf)))
   return ask('ratingSubstitution','Provide seniority, liability class and applicable maturity evidence for this substitution.');
  const favourable=candidate.riskWeight<unrated;
  const applicable=candidate.sourceType==='OTHER_ISSUE'&&candidate.riskWeight===150||
   (favourable?candidate.seniority!=='SUBORDINATE'&&(candidate.sourceType==='ISSUER'||row.facilityMaturity<=candidate.referenceMaturity):
    candidate.seniority!=='SENIOR');
  riskWeight=applicable?candidate.riskWeight:unrated;
  applied=applicable?[candidate]:[];
 } else if(expiredInc) {
  riskWeight=150;
  applied=[];
 } else if(activeInc.length) {
  riskWeight=Math.max(100,riskWeight);
 } else if(!candidates.length&&row.ratingSubstitution!=='NONE_APPLICABLE') {
  return ask('ratingSubstitution','Confirm no eligible issuer or other issue rating applies after withdrawal.');
 }
 if((row.collateralId||row.guaranteeId)&&applied.some(entry=>entry.crmReflected!=='NO'))
  return ask('ratingCrm','Confirm whether protection is reflected in the rating. Resolve potential double counting before recognising CRM.');
 return {riskWeight,clause:'27 and 30–32',ratingWorking:{candidates,considered:chosen.considered,applied,activeInc,
  unrated:unrated??null,expiredInc,inventory:entries,evidence:row.registerEvidence}};
}
