import {planSegmentDefault} from './segment-default-shock.mjs';
import {planGroupDefault} from './group-default-shock.mjs';
import {capitalConservation} from '../capital-buffer.mjs';
import {evaluateNpa} from './npa.mjs';

export const singleNameFields={
 singleNameBorrowers:['borrower','openingExposureControl','tiePriority','evidence'],
 singleNameLosses:['facilityId','lossPct','evidence'],
 singleNameControls:['severities','borrowerCount','exposureControl','scopeEvidence','approval']
};
const counts={BASELINE:1,MEDIUM:2,SEVERE:3};
const n=x=>x==null||String(x).trim()===''?NaN:Number(x);
const has=x=>typeof x==='string'&&x.trim()!=='';
const key=x=>String(x??'').trim();
const upper=x=>key(x).toUpperCase();
const sum=(rows,fn)=>rows.reduce((a,x)=>a+fn(x),0);
const near=(a,b)=>Math.abs(a-b)<1e-7;

export function calculateSingleNameShock(input,opening){
 const c=input.singleNameControls,rows=input.singleNameBorrowers??[],losses=input.singleNameLosses??[];
 if(!c&&!rows.length&&!losses.length&&!input.groupDefaultControls&&!input.groupMembers?.length&&!input.groupExposureControls?.length&&!input.segmentDefaultControls&&!input.defaultSegmentMembers?.length&&!input.defaultSegmentExposures?.length)return {active:false,ready:false,questions:[],scenarios:[]};
 const questions=[];
 const issue=(section,row,field,message)=>questions.push({section,row,field,message,effect:'Annex IV individual borrower default'});
 const ask=(field,message)=>issue('singleNameControls',null,field,message);
 const withheld=()=>({active:true,ready:false,questions,scenarios:[]});
 const e=opening.working.eligibleCapital;
 if(!c||!opening.readiness.capital||!e?.ready){
  ask('approval','Complete opening credit RWA and eligible capital and supply the Shock 7 approval and controls.');
  return withheld();
 }
 const severities=c.severities==='NONE'?[]:String(c.severities??'').split(',').map(upper);
 if(severities.some(k=>!Object.hasOwn(counts,k))||new Set(severities).size!==severities.length)
  ask('severities','Select BASELINE, MEDIUM and/or SEVERE once each.');
 if(!has(c.scopeEvidence)||!has(c.approval))
  ask('approval','Supply the ranking perimeter, tie procedure, default loss and provisioning assumptions and approval.');
 const names=new Map();
 const entry=name=>{
  const id=key(name);
  const g=names.get(id)??{borrower:id,loan:0,undrawn:0,treasury:0,facilities:[],npa:false};
  names.set(id,g);
  return g;
 };
 for(const w of opening.details.workings){
  const g=entry(w.borrower);
  g.loan+=n(w.inputs.drawn);g.undrawn+=n(w.inputs.undrawn);
  g.facilities.push(w);g.npa||=upper(w.inputs.status)==='NPA';
 }
 for(const x of opening.working.irs.ccr?.working??[])entry(x.borrower).treasury+=x.eadBefore;
 for(const x of opening.working.forwards.details??[])entry(x.row.borrower).treasury+=x.row.eadBefore;
 const pool=new Map([...names].filter(([,x])=>!x.npa&&x.loan+x.undrawn+x.treasury>0));
 if([...names.values()].some(x=>x.npa&&x.facilities.some(w=>upper(w.inputs.status)==='PERFORMING')))
  ask('scopeEvidence','Resolve any borrower with mixed performing and already-defaulted facilities before ranking.');
 const controls=new Set(), ranked=[];
 for(const [i,row] of rows.entries()){
  const borrower=key(row.borrower),g=pool.get(borrower);
  if(!g||controls.has(borrower)){
   issue('singleNameBorrowers',i,'borrower','Supply one opening exposure control per ranked performing borrower.');
   continue;
  }
  controls.add(borrower);
  const exposure=g.loan+g.undrawn+g.treasury;
  if(!has(row.evidence)||!near(n(row.openingExposureControl),exposure))
   issue('singleNameBorrowers',i,'openingExposureControl',borrower+' · Reconcile drawn balances, gross commitments and gross derivative credit exposure to the approved source.');
  ranked.push({...g,exposure,priority:n(row.tiePriority)});
 }
 ranked.sort((a,b)=>near(a.exposure,b.exposure)?a.priority-b.priority:b.exposure-a.exposure);
 if(controls.size!==pool.size||n(c.borrowerCount)!==pool.size||!near(n(c.exposureControl),sum(ranked,x=>x.exposure)))
  ask('exposureControl','Reconcile the complete approved performing population and total ranking exposure.');
 const lossById=new Map(),known=new Set(opening.details.workings.map(w=>w.id));
 for(const [i,row] of losses.entries()){
  if(!known.has(row.facilityId)||lossById.has(row.facilityId)||!(n(row.lossPct)>=0&&n(row.lossPct)<=100)||!has(row.evidence))
   issue('singleNameLosses',i,'lossPct','Use a unique facility ID, a loss from 0 to 100%, and approved recovery or loss evidence.');
  else lossById.set(row.facilityId,n(row.lossPct)/100);
 }
 const grouped=planGroupDefault(input,ranked,issue);
 const segment=planSegmentDefault(input,ranked,issue);
 if(!severities.length&&!grouped.active&&!segment.active)ask('severities','Select Shock 7, 8 or 9.');
 if(questions.length)return withheld();
 const grossGeneral=sum(e.working.filter(x=>x.kind==='GENERAL_PROVISION'),x=>x.gross);
 const individual=severities.map(key=>{
  const count=counts[key],selected=ranked.slice(0,count);
  if(selected.length!==count){ask('borrowerCount',key+' requires '+count+' eligible borrowers.');return null;}
  const cutoff=selected.at(-1).exposure;
  const tied=ranked.filter(x=>near(x.exposure,cutoff));
  if(tied.length>selected.filter(x=>near(x.exposure,cutoff)).length&&
   (tied.some(x=>!Number.isSafeInteger(x.priority)||x.priority<1)||new Set(tied.map(x=>x.priority)).size!==tied.length)){
   ask('scopeEvidence',key+' cutoff tie requires distinct approved priorities for '+tied.map(x=>x.borrower).join(', ')+'.');
   return null;
  }
  return {key,selected};
 });
 if(questions.length)return withheld();
 const scenarios=[...individual,...grouped.plans,...segment.plans].map(({key,selected,groupId,groupExposure,dimension,segments})=>{
  const facilityWork=[];
  for(const g of selected){
   if(g.treasury>0||g.undrawn>0||g.facilities.some(w=>upper(w.inputs.class)!=='CORPORATE'||w.inputs.currency!=='INR'||w.inputs.guaranteeId||w.cashCover>0||!lossById.has(w.id))){
    ask('approval',key+' · '+g.borrower+' is selected. Supply approved facility-level losses and a supported treatment for all exposures. This pilot supports funded unsecured INR corporate loans without treasury or guarantees.');
    continue;
   }
   const provision=sum(g.facilities,w=>n(w.inputs.drawn)*lossById.get(w.id));
   for(const w of g.facilities){
    const f=w.inputs,gross=n(f.drawn),specific=gross*lossById.get(w.id);
    const defaulted={...f,status:'NPA',npaBasis:'UNSECURED_FOR_CAPITAL',npaEvidence:'Approved Shock 7 simulated default',
     specificProvision:specific,partialWriteOff:0,npaGrossControl:g.loan,npaProvisionControl:provision};
    const x=evaluateNpa(defaulted,{gross:g.loan,provisions:provision},(_,message)=>ask('approval',key+' · '+w.id+' · '+message),input.asOf);
    facilityWork.push({id:w.id,borrower:g.borrower,segmentId:g.segmentId??null,gross,provision:specific,netExposure:x.ead,provisionPct:x.provisionPct,
     openingRw:w.rw,stressedRw:x.rw,openingRwa:w.after,stressedRwa:x.riskExposure*x.rw/100});
   }
  }
  const loss=sum(facilityWork,w=>w.provision),delta=sum(facilityWork,w=>w.stressedRwa-w.openingRwa);
  const creditRwa=e.creditRwa+delta,rwa=e.totalRwa+delta,cet1=e.cet1-loss;
  const tier2=e.tier2Debt+Math.min(grossGeneral,.0125*creditRwa);
  const conservation=capitalConservation(rwa,cet1,e.at1,tier2);
  if(e.at1>0&&conservation.ratios.cet1<=6.125)ask('approval',key+' requires a validated AT1 loss-absorption assessment.');
  return {key,dimension:dimension??null,segments:segments??[],groupId:groupId??null,groupExposure:groupExposure??null,borrowers:selected.map(({borrower,exposure})=>({borrower,exposure})),loss,delta,creditRwa,rwa,cet1,tier2,
   capitalRatio:conservation.ratios.total,facilityWork};
 });
 return questions.length?withheld():{active:true,ready:true,questions,scenarios,groupRanking:grouped.ranking,segmentRanking:segment.ranking,
  ranking:ranked.map(({borrower,loan,undrawn,treasury,exposure,priority})=>({borrower,loan,undrawn,treasury,exposure,priority})),
  method:'Annex IV ¶63(8)–(10). Rank opening performing borrowers by gross funded balances, gross undrawn commitments and gross derivative credit exposure. Model pre-tax default losses and provisions on supported funded unsecured loans only. Hold other provisions and debt maturities fixed and reapply the Tier 2 provision cap.'};
}
