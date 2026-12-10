export const liquidityFields={
 liquidityControls:['openingCash','currency','perimeterEvidence','cashEvidence','calendarEvidence','holidays','approval'],
 liquidityScenarios:['type','severity','endDate','approval'],
 liquidityPositions:['id','sourceId','category','amount','institutionDate','marketDate','combinedDate','marginBaseline','marginMedium','marginSevere','evidence'],
 liquidityReconciliation:['category','amount','records','evidence']
};
const out={
 RETAIL_STABLE:[5,10,20],RETAIL_UNSTABLE:[10,20,40],WHOLESALE_STABLE:[5,10,20],WHOLESALE_UNSTABLE:[10,20,40],
 REPO_CORPORATE_BOND:[15,30,60],REPO_SPECIFIED_COUNTERPARTY:[25,50,100],REPO_SECURITISED:[25,50,100],
 REPO_OTHER_LEVEL_2B:[50,75,100],REPO_OTHER:[100,100,100],
 COMMIT_RETAIL_SMALL:[5,10,20],COMMIT_CORPORATE_PSE_MDB:[10,20,40],COMMIT_BANK:[40,70,100],
 COMMIT_OTHER_FINANCIAL:[40,80,100],LIQUIDITY_OTHER_FINANCIAL:[100,100,100],
 LIQUIDITY_CORPORATE_PSE_MDB:[30,60,100],COMMIT_OTHER_ENTITY:[100,100,100],CONTRACT_OUT:[100,100,100]
};
const haircut={HFT_BOND_AA:[15,30,60],HFT_BOND_A_BBB:[50,75,100],HFT_SECURITISED:[25,50,100],HFT_EQUITY:[50,100,100],
 MATURING_BOND_AA:[15,30,60],MATURING_BOND_A_BBB:[50,75,100],MATURING_SECURITISED:[25,50,100],CONTRACT_IN:[0,0,0],ENCUMBERED:[100,100,100]};
const types={INSTITUTION:'institutionDate',MARKET:'marketDate',COMBINED:'combinedDate'};
const severities=['BASELINE','MEDIUM','SEVERE'],marginFields=['marginBaseline','marginMedium','marginSevere'];
const day=864e5;
const s=x=>String(x??'').trim();
const n=x=>s(x)===''?NaN:Number(x);
const good=x=>Number.isFinite(n(x))&&n(x)>=0;
const dates=x=>/^\d{4}-\d\d-\d\d$/.test(x??'')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const iso=t=>new Date(t).toISOString().slice(0,10);
const near=(a,b)=>Math.abs(a-b)<1e-7;

function monthAfter(asOf){
 const d=new Date(asOf),date=d.getUTCDate();
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);
 const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
 d.setUTCDate(Math.min(date,end));return +d;
}
function businessHorizon(begin,holidays){
 let t=begin,count=0;
 while(count<5){
  t+=day;
  const week=new Date(t).getUTCDay();
  if(week!==0&&week!==6&&!holidays.has(iso(t)))count++;
 }
 return t;
}

export function calculateLiquidityStress(input){
 const c=input.liquidityControls,scopes=input.liquidityScenarios??[],rows=input.liquidityPositions??[],recon=input.liquidityReconciliation??[];
 if(!c&&!scopes.length&&!rows.length&&!recon.length)return {active:false,ready:false,questions:[],scenarios:[]};
 const questions=[];
 const ask=(section,row,field,message)=>questions.push({section,row,field,message,effect:'Annex IV liquidity'});
 const control=(field,message)=>ask('liquidityControls',null,field,message);
 const begin=dates(input.asOf)?Date.parse(input.asOf):NaN;
 const holidays=new Set(s(c?.holidays).split(',').map(s).filter(Boolean));
 if(!c||!good(c.openingCash)||c.currency!=='INR'||!s(c.cashEvidence)||!s(c.perimeterEvidence)||!s(c.approval))
  control('openingCash','Supply independent available opening INR cash and reconcile the complete scope and approved availability and timing assumptions.');
 if(!Number.isFinite(begin)||[...holidays].some(x=>!dates(x))||!s(c?.calendarEvidence))
  control('calendarEvidence','Supply a valid as-of date, approved business day calendar and any applicable holiday dates.');
 if(!scopes.length)ask('liquidityScenarios',null,'type','Select at least one liquidity scenario.');
 const scopeSet=new Set();
 for(const [i,x] of scopes.entries()){
  const type=x.type,end=dates(x.endDate)?Date.parse(x.endDate):NaN;
  const key=type+':'+x.severity;
  if(!Object.hasOwn(types,type)||!severities.includes(x.severity)||scopeSet.has(key)||!s(x.approval))
   ask('liquidityScenarios',i,'approval','Select a distinct institution, market or combined scenario and severity with approved scenario assumptions.');
  scopeSet.add(key);
  const minimum=!Number.isFinite(begin)?NaN:type==='INSTITUTION'?businessHorizon(begin,holidays):monthAfter(input.asOf);
  if(!(end>=minimum&&end<=begin+365*day))
   ask('liquidityScenarios',i,'endDate','Supply an end date of at least five business days for institution-specific stress or one calendar month for market and combined stress, within this pilot\'s one-year limit.');
 }
 const ids=new Set(),sources=new Set(),totals=new Map();
 for(const [i,x] of rows.entries()){
  const cat=x.category,where=(key,message)=>ask('liquidityPositions',i,key,(x.id||'Position')+' · '+message);
  if(!s(x.id)||ids.has(x.id)||!s(x.sourceId)||sources.has(x.sourceId))
   where('sourceId','Use unique position and source cash-flow or asset IDs. An asset cannot also be a contractual inflow.');
  ids.add(x.id);sources.add(x.sourceId);
  if(!good(x.amount)||!s(x.evidence)||(!Object.hasOwn(out,cat)&&!Object.hasOwn(haircut,cat)&&cat!=='MARGIN'))
   where('category','Reconcile the INR amount, supported Annex IV category and independent source evidence.');
  for(const type of new Set(scopes.map(x=>x.type).filter(x=>Object.hasOwn(types,x)))){
   const field=types[type];
   if(!dates(x[field])||Date.parse(x[field])<=begin)
    where(field,'Provide a dated funding flow or monetisation after the as-of date for the selected scenario family.');
   if(String(cat).startsWith('MATURING_')&&Date.parse(x[field])>begin+30*day)
    where(field,'This haircut category requires maturity within 30 days.');
  }
  if(cat==='MARGIN'&&(!marginFields.every(k=>good(x[k]))||[x.marginBaseline,x.marginMedium,x.marginSevere].some((v,j,a)=>j>0&&n(v)<n(a[j-1]))))
   where('marginBaseline','Supply the independently modelled, nondecreasing baseline, medium and severe cash margin amounts and look-back model evidence.');
  const prior=totals.get(cat)??{amount:0,records:0};
  prior.amount+=n(x.amount);prior.records++;totals.set(cat,prior);
 }
 if(!rows.length)ask('liquidityPositions',null,'id','Load the reconciled positions and cash flows.');
 const controls=new Set();
 for(const [i,x] of recon.entries()){
  const actual=totals.get(x.category);
  if(!actual||controls.has(x.category)||!near(actual.amount,n(x.amount))||actual.records!==n(x.records)||!s(x.evidence))
   ask('liquidityReconciliation',i,'amount','Reconcile one independent amount and source count per category.');
  controls.add(x.category);
 }
 if([...totals.keys()].some(k=>!controls.has(k)))control('perimeterEvidence','Supply an independent control for every loaded liquidity category.');
 if(questions.length)return {active:true,ready:false,questions,scenarios:[]};
 const scenarios=scopes.map(({type,severity,endDate})=>{
  const level=severities.indexOf(severity),end=Date.parse(endDate);
  const schedule=new Map(),working=[];
  for(const x of rows){
   const date=x[types[type]],cat=x.category,within=Date.parse(date)<=end;
   const isOut=cat==='MARGIN'||Object.hasOwn(out,cat);
   const rate=cat==='MARGIN'?null:isOut?out[cat][level]:100-haircut[cat][level];
   const amount=cat==='MARGIN'?n(x[marginFields[level]]):n(x.amount)*rate/100;
   const amountIn=within&&!isOut?amount:0,amountOut=within&&isOut?amount:0;
   const prior=schedule.get(date)??{inflow:0,outflow:0};
   prior.inflow+=amountIn;prior.outflow+=amountOut;schedule.set(date,prior);
   working.push({id:x.id,category:cat,date,opening:n(x.amount),rate,within,inflow:amountIn,outflow:amountOut});
  }
  let balance=n(c.openingCash),low=balance,firstShortfall=null;
  const ladder=[];
  for(let t=begin+day;t<=end;t+=day){
   const date=iso(t),{inflow,outflow}=schedule.get(date)??{inflow:0,outflow:0};
   balance+=inflow-outflow;low=Math.min(low,balance);
   if(balance< -1e-7&&firstShortfall===null)firstShortfall=date;
   ladder.push({date,inflow,outflow,net:inflow-outflow,balance});
  }
  return {type,severity,endDate,openingCash:n(c.openingCash),firstShortfall,closingBalance:balance,peakFundingGap:Math.max(0,-low),ladder,working};
 });
 return {active:true,ready:true,questions,scenarios,method:'Annex IV ¶65. Scoped INR ladder with approved scenario-family dates, applicable runoffs and haircuts, supplied look-back margin outflows and same-day net settlement. No emergency support or unapproved inflows. A combined scenario uses its own assumptions.'};
}
