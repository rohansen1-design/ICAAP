import {evaluateNpa,npaGroups} from './npa.mjs';
import {anniversary,tier2Recognition} from './eligible-capital.mjs';
import {capitalConservation} from '../capital-buffer.mjs';

export const shockFields={
 npaShockPositions:['facilityId','classification','standardProvision','migrationCapacity','evidence'],
 npaShockControls:['severities','netNpa','standardProvisions','doubtfulPct','approval','controlEvidence']
};
const levels={BASELINE:.5,MEDIUM:1,SEVERE:1.5};
const n=x=>x==null||String(x).trim()===''?NaN:Number(x);
const has=x=>typeof x==='string'&&x.trim()!=='';
const money=x=>Number.isFinite(n(x))&&n(x)>=0;
const sum=(xs,fn)=>xs.reduce((a,x)=>a+fn(x),0);
const near=(a,b)=>Math.abs(a-b)<1e-7;

export function calculateNpaShock(input,r){
 const c=input.npaShockControls, rows=input.npaShockPositions??[];
 if(!c&&!rows.length)return {active:false,ready:false,questions:[],scenarios:[]};
 const questions=[];
 const ask=(section,row,field,message)=>questions.push({section,row,field,message,effect:'Annex IV NPA shock'});
 const control=(field,message)=>ask('npaShockControls',null,field,message);
 const withheld=()=>({active:true,ready:false,questions,scenarios:[]});
 const eligible=r.working.eligibleCapital;
 if(!c||!r.readiness.capital||!eligible?.ready){control('approval','Complete the eligible capital and exposure calculations and supply the Annex IV controls.');return withheld();}
 const keys=String(c.severities??'').split(',').map(x=>x.trim().toUpperCase());
 const doubtful=n(c.doubtfulPct)/100;
 if(keys.some(k=>!Object.hasOwn(levels,k))||new Set(keys).size!==keys.length)control('severities','Select unique severities from BASELINE, MEDIUM, SEVERE.');
 if(!(doubtful>=0&&doubtful<1)||!has(c.approval))control('approval','Supply the approved migration pool, doubtful share below 100% and sensitivity assumptions.');
 const seen=new Set(), byId=new Map(r.details.workings.map(x=>[x.id,x])), existing=[], performing=[];
 const otc=new Set([...(input.derivatives??[]),...(input.forwards??[])].map(x=>x.borrower));
 const counts=new Map();
 for(const f of input.facilities)counts.set(f.borrower,(counts.get(f.borrower)??0)+1);
 for(const [i,row] of rows.entries()){
  const w=byId.get(row.facilityId);
  const prompt=(field,message)=>ask('npaShockPositions',i,field,row.facilityId+' · '+message);
  if(!w||seen.has(row.facilityId)){prompt('facilityId','Supply exactly one asset-quality row per facility.');continue;}
  seen.add(row.facilityId);
  const f=w.inputs,gross=n(f.drawn),cap=n(row.migrationCapacity),opening=n(row.standardProvision);
  const standard=!w.npa;
  if(!has(row.evidence)||!(standard?row.classification==='STANDARD':['SUBSTANDARD','DOUBTFUL'].includes(row.classification)))
   prompt('classification','Reconcile standard, substandard or doubtful status to the asset-quality extract.');
  if(!money(row.standardProvision)||opening>gross||(!standard&&opening!==0))
   prompt('standardProvision','Supply opening standard provisions, with zero for existing NPAs.');
  if(!money(row.migrationCapacity)||cap>gross||(cap>0&&(!standard||f.class!=='CORPORATE'||f.currency!=='INR'||w.cashCover>0||f.guaranteeId||n(f.undrawn)!==0||counts.get(f.borrower)!==1||otc.has(f.borrower))))
   prompt('migrationCapacity','Use a funded, sole-facility INR corporate borrower without protection, undrawn exposure or treasury trades in the migration pool.');
  if(standard)performing.push({w,gross,cap,opening});
  else existing.push({w,gross,floor:row.classification==='DOUBTFUL'?1:.3});
 }
 if(seen.size!==byId.size)control('controlEvidence','Reconcile every facility to a unique asset-quality input.');
 const openingNpa=sum(existing,x=>x.w.npa.ead),openingStandard=sum(performing,x=>x.opening);
 if(!(openingNpa>0)||!near(openingNpa,n(c.netNpa))||!near(openingStandard,n(c.standardProvisions))||!has(c.controlEvidence))
  control('controlEvidence','Supply independent controls for opening net NPAs before collateral and total standard provisions.');
 if(questions.length)return withheld();
 const stressed=existing.map(({w,gross,floor})=>({...w.inputs,specificProvision:Math.max(w.npa.specific,gross*floor-w.npa.writeOff)}));
 const groups=npaGroups(stressed);
 const existingWork=stressed.map((f,i)=>{
  const g=groups.get(f.borrower),w=existing[i].w;
  const assessed=evaluateNpa({...f,npaGrossControl:g.gross,npaProvisionControl:g.provisions},g,(_,message)=>control('approval',f.id+' · '+message),input.asOf);
  return {id:f.id,openingProvision:w.npa.specific,provision:f.specificProvision,netNpa:assessed.ead,openingRwa:w.after,rwa:assessed.riskExposure*assessed.rw/100};
 });
 const retainedNpa=sum(existingWork,x=>x.netNpa),capacity=sum(performing,x=>x.cap);
 const maturityDate=anniversary(input.asOf,1);
 const tier2Debt=sum(input.capitalInstruments.filter(x=>x.kind==='TIER2_DEBT'),x=>n(x.gross)*tier2Recognition(maturityDate,x.maturityDate));
 const grossGeneral=sum(eligible.working.filter(x=>x.kind==='GENERAL_PROVISION'),x=>x.gross);
 const scenarios=keys.map(key=>{
  const target=openingNpa*(1+levels[key]),required=(target-retainedNpa)/(.7*(1-doubtful));
  if(!(required>=0&&required<=capacity)){
   control('approval',key+' requires '+required.toFixed(4)+' crore migration against an approved pool of '+capacity+' crore.');
   return null;
  }
  const migrated=performing.map(({w,gross,cap,opening})=>{
   const grossMigration=capacity?required*cap/capacity:0,remaining=gross-grossMigration;
   const grossDoubtful=grossMigration*doubtful,substandard=grossMigration-grossDoubtful;
   const npaProvision=.3*substandard+grossDoubtful,netNpa=.7*substandard;
   const standardProvision=Math.max(.01*remaining,gross?opening*remaining/gross:0);
   const remainingRwa=grossMigration>0?remaining*w.rw/100:w.after;
   const npaRwa=netNpa*(2*npaProvision>=grossMigration?.5:1);
   return {id:w.id,grossMigration,substandard,grossDoubtful,npaProvision,netNpa,standardProvision,openingProvision:opening,remainingRwa,npaRwa,openingRwa:w.after};
  });
  const netNpa=retainedNpa+sum(migrated,x=>x.netNpa);
  const additionalProvision=sum(existingWork,x=>x.provision-x.openingProvision)+sum(migrated,x=>x.standardProvision+x.npaProvision-x.openingProvision);
  const rwaDelta=sum(existingWork,x=>x.rwa-x.openingRwa)+sum(migrated,x=>x.remainingRwa+x.npaRwa-x.openingRwa);
  const creditRwa=eligible.creditRwa+rwaDelta,rwa=eligible.totalRwa+rwaDelta,cet1=eligible.cet1-additionalProvision;
  const tier2=tier2Debt+Math.min(grossGeneral,.0125*creditRwa);
  const conservation=capitalConservation(rwa,cet1,eligible.at1,tier2);
  if(!near(target,netNpa))control('approval',key+' failed the net NPA target reconciliation.');
  if(eligible.at1>0&&conservation.ratios.cet1<=6.125)control('approval',key+' requires an instrument-level AT1 loss-absorption assessment.');
  return {key,target,netNpa,required,additionalProvision,rwaDelta,rwa,cet1,tier2,tier2Debt,totalRatio:conservation.ratios.total,existing:existingWork,migrated};
 });
 return questions.length?withheld():{active:true,ready:true,questions,scenarios,
  method:'Annex IV ¶63(2). One-year pre-tax sensitivity with no management offsets. Treasury RWA is fixed and eligible Tier 2 debt runs off contractually.'};
}
