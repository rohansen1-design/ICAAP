import {runIntegrated} from '../integrated.mjs';

export const ratingShockFields={
 ratingShockBorrowers:['borrower','openingRating','priority','evidence'],
 ratingShockControls:['severities','ratedBorrowers','excludedBorrowers','controlEvidence','approval']
};
const shocks={BASELINE:.05,MEDIUM:.10,SEVERE:.20};
const ladder=['AAA','AA+','AA','AA-','A+','A','A-','BBB+','BBB','BBB-','BB+','BB','BB-','B+','B','B-','CCC','CC','C','D'];
const upper=x=>String(x??'').trim().toUpperCase();
const text=x=>typeof x==='string'&&x.trim()!=='';
const number=x=>text(String(x??''))?Number(x):NaN;
const normBorrower=x=>String(x??'').trim();
const rated=f=>['CORPORATE','NBFC'].includes(upper(f.class))&&upper(f.status)==='PERFORMING'&&upper(f.ratingStatus)==='RATED';

export function calculateRatingShock(input,opening){
 const c=input.ratingShockControls,rows=input.ratingShockBorrowers??[];
 if(!c&&!rows.length)return {active:false,ready:false,questions:[],scenarios:[]};
 const questions=[];
 const issue=(section,row,field,message)=>questions.push({section,row,field,message,effect:'Annex IV rating downgrade'});
 const ask=(field,message)=>issue('ratingShockControls',null,field,message);
 const withheld=()=>({active:true,ready:false,questions,scenarios:[]});
 if(!c||!opening.readiness.capital||!opening.working.eligibleCapital?.ready){
  ask('approval','Complete opening capital and supply the rating shock scope and approval.');
  return withheld();
 }
 const keys=String(c.severities??'').split(',').map(upper);
 if(keys.some(k=>!Object.hasOwn(shocks,k))||new Set(keys).size!==keys.length)ask('severities','Select BASELINE, MEDIUM and/or SEVERE once each.');
 if(!text(c.approval)||!text(c.controlEvidence))ask('approval','Supply the approved external rating scale, named borrower allocation order, per-grade rounding and independent population controls.');
 const borrowers=new Map();
 for(const f of input.facilities){
  const name=normBorrower(f.borrower);
  const list=borrowers.get(name)??[];
  list.push(f);borrowers.set(name,list);
 }
 const eligible=new Map([...borrowers].filter(([,fs])=>fs.some(rated)));
 if(!eligible.size||number(c.ratedBorrowers)!==eligible.size||number(c.excludedBorrowers)!==borrowers.size-eligible.size)
  ask('ratedBorrowers','Reconcile unique rated in-scope and excluded borrower counts to the independent source controls.');
 const grades=new Map(),seen=new Set(),priorities=new Set();
 for(const [i,row] of rows.entries()){
  const borrower=normBorrower(row.borrower),fs=eligible.get(borrower),grade=upper(row.openingRating),priority=number(row.priority);
  const prompt=(field,message)=>issue('ratingShockBorrowers',i,field,borrower+' · '+message);
  if(!fs||seen.has(borrower)){prompt('borrower','Supply exactly one row per eligible borrower, using the facility extract ID.');continue;}
  seen.add(borrower);
  if(!ladder.includes(grade)||fs.some(f=>!rated(f)||upper(f.rating)!==grade)||!text(row.evidence)){
   prompt('openingRating','Reconcile the external rating and evidence for every linked facility. Mixed grades or treatments require a validated alternative.');
   continue;
  }
  const key=grade+':'+priority;
  if(!Number.isSafeInteger(priority)||priority<1||priorities.has(key)){
   prompt('priority','Record an approved positive and unique downgrade order within this rating grade.');
   continue;
  }
  priorities.add(key);
  const peers=grades.get(grade)??[];
  peers.push({borrower,grade,priority,evidence:row.evidence});
  grades.set(grade,peers);
 }
 if(seen.size!==eligible.size)ask('ratedBorrowers','Supply a rating shock source record for every in-scope borrower.');
 if(questions.length)return withheld();
 const openingRows=new Map(opening.details.workings.map(w=>[w.id,w]));
 const scenarios=keys.map(key=>{
  const fraction=shocks[key],chosen=[],allocations=[];
  for(const [grade,peers] of grades){
   const target=peers.length*fraction,count=Math.ceil(target);
   const next=ladder[ladder.indexOf(grade)+1];
   allocations.push({grade,borrowers:peers.length,target,selected:count,share:100*count/peers.length});
   if(!next){
    ask('approval',key+' · '+grade+' has no supported lower notch. Provide the stress default or floor treatment.');
    continue;
   }
   chosen.push(...peers.slice().sort((a,b)=>a.priority-b.priority).slice(0,count).map(x=>({...x,stressedRating:next})));
  }
  const selected=new Map(chosen.map(x=>[x.borrower,x]));
  const snapshot=structuredClone(input);
  for(const f of snapshot.facilities){
   const row=selected.get(normBorrower(f.borrower));
   if(row){f.rating=row.stressedRating;f.ratingEvidence='Annex IV one-notch scenario from '+row.grade+' · '+row.evidence;}
  }
  const stressed=runIntegrated(snapshot);
  if(!stressed.readiness.capital){
   for(const q of stressed.questions.filter(q=>q.effect!=='Stress and disclosure'))
    ask('approval',key+' · '+q.row+' · '+q.message);
   ask('approval',key+' requires a supported treatment for the downgraded exposures.');
   return null;
  }
  const e=stressed.working.eligibleCapital;
  if(e.at1>0&&e.conservation.ratios.cet1<=6.125)ask('approval',key+' requires an instrument-level AT1 loss-absorption assessment.');
  const portfolios=r=>{
   const i=r.working.irs.ccr,f=r.working.forwards;
   return {loan:r.creditRwa,ccr:(i?.defaultRwa??0)+(f.defaultRwa??0),
    cva:f.combined?.cvaRwa??i?.cvaRwa??0,posted:i?.postedReceivableRwa??0};
  };
  const before=portfolios(opening),after=portfolios(stressed);
  const counterparties=r=>r.working.forwards.combined?.counterparties??r.working.irs.ccr?.counterparties??[];
  const openingCounterparties=new Map(counterparties(opening).map(x=>[x.borrower,x]));
  const cvaBridge=counterparties(stressed).map(x=>({borrower:x.borrower,openingWeight:openingCounterparties.get(x.borrower)?.weight,
   stressedWeight:x.weight,exposure:x.exposure??x.eadBefore,weighted:x.weighted}));
  const rwaChange=Object.entries(after).reduce((a,[k,v])=>a+v-before[k],0);
  if(Math.abs(e.totalRwa-opening.capital.totalRwa-rwaChange)>1e-7)
   ask('approval',key+' loan RWA, CCR, CVA and receivable differences do not reconcile to total RWA.');
  const facilities=stressed.details.workings.filter(w=>selected.has(normBorrower(w.borrower))).map(w=>{
   const prior=openingRows.get(w.id);
   return {id:w.id,borrower:w.borrower,openingRw:prior.rw,stressedRw:w.rw,openingRwa:prior.after,stressedRwa:w.after};
  });
  return {key,requestedPct:100*fraction,actualPct:100*chosen.length/eligible.size,allocations,chosen,facilities,cvaBridge,before,after,rwaChange,
   totalRwa:e.totalRwa,cet1:e.cet1,tier2:e.tier2,capitalRatio:e.conservation.ratios.total};
 });
 return questions.length?withheld():{active:true,ready:true,questions,scenarios,
  method:'Annex IV ¶63(7). Point-in-time sensitivity on supported performing externally rated borrowers. Round each grade up to a whole borrower under the approved pilot convention. Recalculate loan RWA, CCR, CVA and the Tier 2 provision cap with fixed earnings, provisions and instrument maturities.'};
}
