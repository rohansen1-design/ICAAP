export const marginLookbackFields={
 marginLookbackControls:['targetId','observationCount','windowStart','windowEnd','currency','horizonDays','approval','calendarEvidence'],
 marginLookbackSets:['setId','signedTotal','evidence'],
 marginLookbackHistory:['date','setId','netOutflow','source']
};
const levels=[{name:'Baseline',perThousand:950},{name:'Medium',perThousand:990},{name:'Severe',perThousand:999}];
const text=x=>String(x??'').trim();
const n=x=>text(x)===''?NaN:Number(x);
const date=x=>/^\d{4}-\d\d-\d\d$/.test(x??'')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const near=(a,b)=>Math.abs(a-b)<1e-7;

export function calculateMarginLookback(input,opening){
 const c=input.marginLookbackControls, controls=input.marginLookbackSets??[],history=input.marginLookbackHistory??[];
 if(!c&&!controls.length&&!history.length)return {active:false,ready:false,questions:[],quantiles:[]};
 const questions=[];
 const ask=(section,row,field,message)=>questions.push({section,row,field,message,effect:'Derivative margin look-back'});
 const control=(field,m)=>ask('marginLookbackControls',null,field,m);
 const withheld=()=>({active:true,ready:false,questions,quantiles:[]});
 if(!c){control('approval','Supply reconciled scope and the historical margin window.');return withheld();}
 const sets=new Set((opening.working.irs.ccr?.sets??[]).filter(x=>['MARGINED','POSTED'].includes(x.mode)).map(x=>x.id));
 const margin=(input.liquidityPositions??[]).filter(x=>x.category==='MARGIN');
 if(!sets.size||!opening.working.irs.ready)control('approval','Reconcile eligible margin netting sets and their current legal evidence first.');
 if(margin.length!==1||margin[0].id!==c.targetId)control('targetId','Link the look-back output to exactly one portfolio MARGIN cash-flow row in the liquidity ladder.');
 if(c.currency!=='INR'||n(c.horizonDays)!==1||!text(c.approval)||!text(c.calendarEvidence))
  control('approval','Approve a one-day INR historical scenario series replayed on the current collateral perimeter, with evidenced date population and settlement netting rules.');
 const expected=n(c.observationCount);
 if(!Number.isSafeInteger(expected)||expected<1000||!date(c.windowStart)||!date(c.windowEnd)||c.windowStart>c.windowEnd||c.windowEnd>=input.asOf)
  control('observationCount','Supply at least 1,000 aligned historical dates with independently controlled count and a closed window before the assessment date.');
 const byDate=new Map(),signed=new Map();
 for(const [i,row] of history.entries()){
  const observed=n(row.netOutflow),bad=!sets.has(row.setId)||!date(row.date)||row.date<c.windowStart||row.date>c.windowEnd||!Number.isFinite(observed)||!text(row.source);
  const daily=byDate.get(row.date)??new Map();
  if(bad||daily.has(row.setId)){
   ask('marginLookbackHistory',i,'netOutflow','Provide one evidenced signed cash amount per date and eligible set, within the agreed window.');
   continue;
  }
  daily.set(row.setId,observed);byDate.set(row.date,daily);
  signed.set(row.setId,(signed.get(row.setId)??0)+observed);
 }
 const verified=new Set();
 for(const [i,row] of controls.entries()){
  if(!sets.has(row.setId)||verified.has(row.setId)||!near(n(row.signedTotal),signed.get(row.setId))||!text(row.evidence))
   ask('marginLookbackSets',i,'signedTotal','Reconcile the independently sourced historic signed total for this set.');
  verified.add(row.setId);
 }
 if([...sets].some(id=>!verified.has(id)))control('approval','Supply an independent signed-total control for every eligible margin set.');
 if(byDate.size!==expected||!byDate.has(c.windowStart)||!byDate.has(c.windowEnd)||[...byDate.values()].some(x=>x.size!==sets.size))
  control('observationCount','Reconcile a complete aligned panel with all margin sets represented on each controlled date.');
 if(questions.length)return withheld();
 const {quantiles,liquidityInput}=applyMarginQuantiles(input,c.targetId,byDate);
 return {active:true,ready:true,questions,quantiles,liquidityInput,observationCount:byDate.size,setIds:[...sets],
  method:'Annex IV ¶65(6) look-back pilot. Calculate nearest-rank 95%, 99% and 99.9% on historical one-day margin cash amounts from current-book scenario replay. Sum positive outflows across sets without crediting another set’s receipt.'};
}

export function applyMarginQuantiles(input,targetId,byDate){
 const ordered=[...byDate].map(([date,values])=>({date,outflow:[...values.values()].reduce((a,v)=>a+Math.max(0,v),0)}))
  .sort((a,b)=>a.outflow-b.outflow||a.date.localeCompare(b.date,'en'));
 const quantiles=levels.map(({name,perThousand})=>{
  const rank=Math.ceil(perThousand*ordered.length/1000),x=ordered[rank-1];
  return {name,confidencePct:perThousand/10,rank,date:x.date,outflow:x.outflow};
 });
 const liquidityInput={...input,liquidityPositions:input.liquidityPositions.map(x=>x.id===targetId?{
  ...x,...Object.fromEntries(quantiles.map(q=>['margin'+q.name,String(q.outflow)]))
 }:x)};
 return {quantiles,liquidityInput};
}
