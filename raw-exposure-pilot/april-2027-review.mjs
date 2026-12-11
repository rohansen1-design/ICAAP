import {createHash} from 'node:crypto';
import {legacyAprilEvidence,legacyAprilProvisionCalculation,legacyAprilReleaseAssessment,calculateApril,calculateAprilModules,calculateAprilV2,calculateAprilV3,calculateAprilV4,calculateAprilV5,calculateAprilV6,calculateAprilV7,calculateAprilV8,calculateAprilV9,calculateAprilV10,calculateAprilV11,calculateAprilV12,calculateAprilV13,calculateAprilV14,calculateAprilV15,calculateAprilV16,calculateAprilV17,calculateAprilV18,calculateAprilV19,calculateAprilV20,calculateAprilV21,calculateAprilV22,calculateAprilV23,inputs,single} from './april-2027.mjs';

import {legacyLeverageMarginModes,legacyLeveragePresentation} from './regulatory-engine/leverage-2027.mjs';

const version='april-2027-review.29';
const provisionReconciliationVersion='april-2027-review.28';
const sourceReconciliationVersion='april-2027-review.27';
const leverageModesVersion='april-2027-review.26';
const leveragePresentationVersion='april-2027-review.25';
const previousVersion='april-2027-review.24';
const finishedPropertyVersion='april-2027-review.23';
const adcVersion='april-2027-review.22';
const specialisedVersion='april-2027-review.21';
const msmeVersion='april-2027-review.20';
const retailVersion='april-2027-review.19';
const bankVersion='april-2027-review.18';
const sovereignVersion='april-2027-review.17';
const splitVersion='april-2027-review.16';
const financialCrmVersion='april-2027-review.15';
const ratingVersion='april-2027-review.14';
const guaranteeVersion='april-2027-review.13';
const disclosureVersion='april-2027-review.12';
const leverageVersion='april-2027-review.11';
const capitalVersion='april-2027-review.10';
const marketVersion='april-2027-review.9';
const irDerivativeVersion='april-2027-review.8';
const irCashVersion='april-2027-review.7';
const equityVersion='april-2027-review.6';
const cvaVersion='april-2027-review.5';
const ccrVersion='april-2027-review.4';
const operationalVersion='april-2027-review.3';
const bridgeVersion='april-2027-review.2';
const legacyVersion='april-2027-review.1';
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const newAprilReview=()=>({revision:0,status:'Draft',draft:null,drafts:[],submissions:[],audit:[]});
const reject=(status,message)=>{throw Object.assign(Error(message),{status});};
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
const open=review=>['Draft','Returned'].includes(review.status);

function validate(data) {
 if(!object(data)||typeof data.asOf!=='string'||!['SOLO','CONSOLIDATED'].includes(data.scope)) {
  reject(422,'Provide the reporting date and portfolio perimeter.');
 }
 for(const key of Object.keys(inputs)) {
  if(single.has(key)?!object(data[key]):!Array.isArray(data[key])||!data[key].every(object)) {
   reject(422,'Provide a valid '+key+' input group.');
  }
 }
 if(data.structural!=null&&!object(data.structural))reject(422,'Provide valid structural FX evidence.');
}

export function replayApril(submission) {
 if(!submission||submission.hash!==digest(submission.payload))reject(409,'Snapshot integrity check failed.');
 const {data,result,engineVersion}=submission.payload;
 if(![version,provisionReconciliationVersion,sourceReconciliationVersion,leverageModesVersion,leveragePresentationVersion,previousVersion,finishedPropertyVersion,adcVersion,specialisedVersion,msmeVersion,retailVersion,bankVersion,sovereignVersion,splitVersion,financialCrmVersion,ratingVersion,guaranteeVersion,disclosureVersion,leverageVersion,capitalVersion,marketVersion,irDerivativeVersion,irCashVersion,equityVersion,cvaVersion,ccrVersion,operationalVersion,bridgeVersion,legacyVersion].includes(engineVersion))reject(409,'Use the engine version recorded with this snapshot.');
 const recalculate=engineVersion===legacyVersion?calculateAprilModules:engineVersion===bridgeVersion?calculateAprilV2:engineVersion===operationalVersion?calculateAprilV3:engineVersion===ccrVersion?calculateAprilV4:engineVersion===cvaVersion?calculateAprilV5:engineVersion===equityVersion?calculateAprilV6:engineVersion===irCashVersion?calculateAprilV7:engineVersion===irDerivativeVersion?calculateAprilV8:engineVersion===marketVersion?calculateAprilV9:engineVersion===capitalVersion?calculateAprilV10:engineVersion===leverageVersion?calculateAprilV11:engineVersion===disclosureVersion?calculateAprilV12:engineVersion===guaranteeVersion?calculateAprilV13:engineVersion===ratingVersion?calculateAprilV14:engineVersion===financialCrmVersion?calculateAprilV15:engineVersion===splitVersion?calculateAprilV16:engineVersion===sovereignVersion?calculateAprilV17:engineVersion===bankVersion?calculateAprilV18:engineVersion===retailVersion?calculateAprilV19:engineVersion===msmeVersion?calculateAprilV20:engineVersion===specialisedVersion?calculateAprilV21:engineVersion===adcVersion?calculateAprilV22:engineVersion===finishedPropertyVersion?calculateAprilV23:calculateApril;
 const replayData=engineVersion===version?data:{...data,[legacyAprilEvidence]:true,[legacyAprilProvisionCalculation]:engineVersion!==provisionReconciliationVersion,[legacyAprilReleaseAssessment]:![provisionReconciliationVersion,sourceReconciliationVersion].includes(engineVersion),[legacyLeveragePresentation]:![provisionReconciliationVersion,sourceReconciliationVersion,leverageModesVersion,leveragePresentationVersion].includes(engineVersion),[legacyLeverageMarginModes]:![provisionReconciliationVersion,sourceReconciliationVersion,leverageModesVersion].includes(engineVersion)};
 if(digest(recalculate(replayData))!==digest(result))reject(409,'Recalculated outputs differ from the snapshot.');
 return result;
}

function compareApprovedQuarters(review,current) {
 if(review.status!=='Approved')reject(409,'Approve the current quarter before exporting comparative LR2.');
 const approved=hash=>review.audit.some(event=>event.action==='Approve'&&event.hash===hash);
 if(!current||!approved(current.hash))reject(409,'No approved current snapshot is available.');
 const {asOf,scope}=current.payload.data;
 const date=new Date(asOf);
 const previousDate=new Date(Date.UTC(date.getUTCFullYear(),Math.floor(date.getUTCMonth()/3)*3,0))
  .toISOString().slice(0,10);
 const prior=review.submissions.findLast(item=>approved(item.hash)&&item.payload.data.asOf===previousDate&&
  item.payload.data.scope===scope);
 if(!prior)reject(409,'No approved same-perimeter prior quarter was found for '+previousDate+'.');
 const currentPack=replayApril(current).leverageDisclosure;
 const priorPack=replayApril(prior).leverageDisclosure;
 if(!currentPack?.currentReady||!priorPack?.currentReady)reject(409,'Both approved snapshots need reconciled quarter-end LR1 and LR2 workings.');
 const priorRows=new Map(priorPack.lr2.map(row=>[row.row,row.current]));
 const lr2=currentPack.lr2.map(row=>{
  const priorValue=priorRows.get(row.row);
  if(row.row==='28'&&(row.current===null||priorValue===null))return {...row,prior:priorValue,change:null};
  if(!Number.isFinite(row.current)||!Number.isFinite(priorValue))reject(409,'Comparative LR2 row '+row.row+' is unavailable.');
  return {...row,prior:priorValue,change:row.current-priorValue};
 });
 const movement=Object.fromEntries(lr2.filter(row=>['7','13','18','22','23','24','25'].includes(row.row))
  .map(row=>[row.row,row.change]));
 if(Math.abs(movement['7']+movement['13']+movement['18']+movement['22']-movement['24'])>1e-7)
  reject(409,'Exposure movements do not reconcile to the total change.');
 return {asOf,priorAsOf:previousDate,scope,method:currentPack.method,basis:currentPack.basis,
  currentHash:current.hash,priorHash:prior.hash,lr2,movement,
  note:'Comparative quantitative working. Confirm the period-on-period narrative before publication.'};
}

export function viewApril(review,actor) {
 return {...review,draft:actor.role==='Maker'?review.draft:null,drafts:undefined};
}

export function updateApril(review,action,actor,body) {
 const required={rollover:'Maker',save:'Maker',submit:'Maker',decision:'Approver'};
 if(Object.hasOwn(required,action)&&actor.role!==required[action])reject(403,'This action requires '+required[action]+' access.');
 if(body.revision!==review.revision)reject(409,'The workbench changed. Refresh before retrying.');
 const now=new Date().toISOString();
 const comment=typeof body.comment==='string'?body.comment.trim():'';
 if(comment.length>4000)reject(422,'Use a note of up to 4,000 characters.');
 let submission=review.submissions.at(-1);
 let comparison;
 if(action==='rollover'){
  if(review.status!=='Approved'||!submission)reject(409,'Approve the current run before opening another period.');
  if(!comment)reject(422,'Enter a note for the new period.');
  review.status='Draft';
  review.draft=null;
 }else if(action==='save') {
  if(!open(review))reject(409,'The submitted revision is frozen.');
  validate(body.data);
  const lastApproval=review.audit.findLast(event=>event.action==='Approve');
  const lastApproved=review.submissions.find(item=>item.hash===lastApproval?.hash);
  if(lastApproved&&(body.data.scope!==lastApproved.payload.data.scope||body.data.asOf<=lastApproved.payload.data.asOf))
   reject(422,'The next run must have a later reporting date and use the same perimeter as the last approved snapshot.');
  review.draft=body.data;
  review.drafts.push({revision:review.revision+1,actor:actor.email,at:now,data:review.draft,comment});
 }else if(action==='submit') {
  if(!open(review)||!review.draft)reject(409,'Save a draft before submitting.');
  if(!comment)reject(422,'Enter a submission note.');
  const result=calculateApril(review.draft);
  if(!result.leverage.result||!result.capital.ready||result.bridge.coveredSubtotal===null||result.equity.baseCharge===null||result.irMarket.generalCharge===null)reject(422,'Resolve the credit, FX, operational-risk, counterparty credit, CVA, equity and interest-rate market risk and eligible capital and leverage questions before submitting.');
  const payload={engineVersion:version,data:review.draft,result,maker:actor.email,submittedAt:now};
  submission={payload,hash:digest(payload)};
  review.submissions.push(submission);
  review.status='Submitted';
 }else if(action==='decision') {
  if(review.status!=='Submitted'||!submission)reject(409,'There is no submitted revision awaiting review.');
  if(submission.payload.maker===actor.email)reject(403,'A separate named Approver is required.');
  if(!['Approve','Return'].includes(body.decision)||!comment)reject(422,'Choose Approve or Return and provide a reason.');
  replayApril(submission);
  review.status=body.decision==='Approve'?'Approved':'Returned';
 }else if(action==='compare'){
  comparison=compareApprovedQuarters(review,submission);
 }else if(action==='verify'||action==='export') {
  if(!submission||action==='export'&&review.status!=='Approved')reject(409,'An eligible submitted snapshot is required.');
  replayApril(submission);
 }else {
  reject(404,'Unknown April workbench action.');
 }
 review.revision++;
 review.audit.push({action:action==='decision'?body.decision:action,actor:actor.email,at:now,
  revision:review.revision,hash:action==='save'?null:submission?.hash,comment});
 return comparison??(action==='export'?review:viewApril(review,actor));
}
