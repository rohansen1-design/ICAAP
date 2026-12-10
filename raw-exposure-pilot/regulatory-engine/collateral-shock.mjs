import {runIntegrated} from '../integrated.mjs';

export const collateralShockFields={
 collateralShockControls:['severities','scopeEvidence','approval','cashTreatment','npaMortgageTreatment']
};
const rates={BASELINE:.1,MEDIUM:.15,SEVERE:.2};
const mortgage=f=>String(f.status).trim().toUpperCase()==='PERFORMING'&&String(f.class).trim().toUpperCase()==='HOUSING';
const has=x=>typeof x==='string'&&x.trim()!=='';

export function calculateCollateralShock(input,opening){
 const c=input.collateralShockControls;
 if(!c)return {active:false,ready:false,questions:[],scenarios:[]};
 const questions=[];
 const ask=(field,message)=>questions.push({section:'collateralShockControls',row:null,field,message,effect:'Annex IV collateral depletion'});
 const keys=String(c.severities??'').split(',').map(x=>x.trim().toUpperCase());
 if(keys.some(k=>!Object.hasOwn(rates,k))||new Set(keys).size!==keys.length)
  ask('severities','Select BASELINE, MEDIUM and/or SEVERE once each.');
 if(!opening.readiness.capital||!opening.working.eligibleCapital?.ready)
  ask('approval','Complete opening credit RWA and reconciled eligible capital first.');
 if(!has(c.scopeEvidence)||!has(c.approval)||c.cashTreatment!=='NOMINAL_INR'||c.npaMortgageTreatment!=='HOLD_ELIGIBILITY')
  ask('approval','Record the collateral perimeter and approve the point-in-time RWA-only sensitivity. Confirm same-currency cash stays at nominal value and residential NPA classification remains valid after revaluation.');
 const byId=new Map(opening.details.workings.map(w=>[w.id,w]));
 if(!input.facilities.some(f=>f.npaBasis==='SPECIAL_FULL_COLLATERAL'||mortgage(f)))
  ask('scopeEvidence','Supply at least one reconciled mortgage or physical collateral record in the supported shock perimeter.');
 if(questions.length)return {active:true,ready:false,questions,scenarios:[]};
 const scenarios=keys.map(key=>{
  const decline=rates[key],snapshot=structuredClone(input),working=[];
  for(const f of snapshot.facilities){
   const prior=byId.get(f.id);
   if(mortgage(f)){
    const openingValue=Number(f.propertyValue),stressedValue=openingValue*(1-decline);
    f.propertyValue=String(stressedValue);
    working.push({id:f.id,openingValue,stressedValue,openingRw:prior.rw,openingRwa:prior.after,openingLtv:prior.ltv,treatment:'Recalculate mortgage LTV and risk weight'});
   }
   if(f.npaBasis==='SPECIAL_FULL_COLLATERAL'){
    const openingValue=Number(f.npaCollateralValue),stressedValue=openingValue*(1-decline);
    const value=f.npaCollateralKind==='PLANT_MACHINERY'?Math.min(stressedValue,Number(f.npaAuditedBookValue)):stressedValue;
    const remainsCovered=value>=Number(f.drawn);
    f.npaCollateralValue=String(stressedValue);
    if(!remainsCovered){
     f.npaBasis='UNSECURED_FOR_CAPITAL';
     delete f.npaCollateralId;
    }
    working.push({id:f.id,openingValue,stressedValue,openingEligibleValue:prior.npa.specialValue,stressedEligibleValue:value,
     openingRw:prior.rw,openingRwa:prior.after,treatment:remainsCovered?'Retain special coverage':'Full coverage lost; apply ordinary NPA band'});
   }
  }
  const stressed=runIntegrated(snapshot);
  if(!stressed.readiness.capital){
   for(const q of stressed.questions.filter(q=>q.effect!=='Stress and disclosure'))
    ask('approval',key+' · '+q.row+' · '+q.message);
   ask('approval',key+' requires a supported stressed collateral treatment before capital can be published.');
   return null;
  }
  const after=new Map(stressed.details.workings.map(w=>[w.id,w]));
  for(const x of working){
   const w=after.get(x.id);
   Object.assign(x,{stressedRw:w.rw,stressedRwa:w.after,stressedLtv:w.ltv});
  }
  const e=stressed.working.eligibleCapital,creditRwaChange=stressed.creditRwa-opening.creditRwa;
  if(e.at1>0&&e.conservation.ratios.cet1<=6.125)ask('approval',key+' requires an instrument-level AT1 loss-absorption assessment.');
  const sum=working.reduce((a,x)=>a+x.stressedRwa-x.openingRwa,0);
  if(Math.abs(sum-creditRwaChange)>1e-7)ask('approval',key+' facility RWA deltas do not reconcile to portfolio credit RWA.');
  return {key,decline:decline*100,creditRwaChange,totalRwa:e.totalRwa,cet1:e.cet1,tier2:e.tier2,capitalRatio:e.conservation.ratios.total,working};
 });
 return {active:true,ready:!questions.length,questions,scenarios:questions.length?[]:scenarios,
  method:'Annex IV ¶63(6). Point-in-time credit RWA sensitivity. Revalue physical security, hold INR cash at nominal value and retain evidenced residential NPA eligibility. Keep earnings, provisions and instrument maturities fixed and recompute the Tier 2 provision cap.'};
}
