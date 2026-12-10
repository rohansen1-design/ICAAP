import {applyMarginQuantiles} from './margin-lookback.mjs';

export const replayFields={
 marginReplayControls:['targetId','observationCount','windowStart','windowEnd','sumInrBps','sumUsdBps','sumFxPct','approval','controlEvidence'],
 marginReplayTerms:['setId','postingThreshold','receivingThreshold','mta','settlementDays','evidence'],
 marginReplayFactors:['date','inrBps','usdBps','usdInrPct','source']
};
const text=x=>String(x??'').trim();
const n=x=>text(x)===''?NaN:Number(x);
const date=x=>/^\d{4}-\d\d-\d\d$/.test(x??'')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const near=(a,b)=>Math.abs(a-b)<1e-7;
const sum=(xs,fn)=>xs.reduce((a,x)=>a+fn(x),0);
const pv=(leg,shift)=>sum(leg.cashflows,([t,c])=>c/(1+leg.yieldRate+shift)**t);
const day=86400000;

export function marginCall(mtm,opening,postingThreshold,receivingThreshold,mta){
 const target=mtm>=0?Math.max(0,mtm-receivingThreshold):Math.min(0,mtm+postingThreshold);
 const change=opening-target;
 return {target,netOutflow:Math.abs(change)<mta?0:change};
}
function nextBusinessDate(start,holidays){
 let t=Date.parse(start);
 for(;;){
  t+=day;
  const d=new Date(t),key=d.toISOString().slice(0,10);
  if(![0,6].includes(d.getUTCDay())&&!holidays.has(key))return key;
 }
}

export function calculateMarginReplay(input,opening){
 const c=input.marginReplayControls,terms=input.marginReplayTerms??[],factors=input.marginReplayFactors??[];
 if(!c&&!terms.length&&!factors.length)return {active:false,ready:false,questions:[],quantiles:[]};
 const questions=[];
 const issue=(section,row,field,message)=>questions.push({section,row,field,message,effect:'Trade valuation and margin replay'});
 const ask=(field,message)=>issue('marginReplayControls',null,field,message);
 const withheld=()=>({active:true,ready:false,questions,quantiles:[]});
 if(!c){ask('approval','Supply the replay approval and historical factor controls.');return withheld();}
 if(input.marginLookbackControls||input.marginLookbackHistory?.length||input.marginLookbackSets?.length)
  ask('approval','Resolve the competing supplied cash-flow and trade replay inputs. Submit one controlled source.');
 const irs=opening.working.irs, forwards=opening.working.forwards;
 const portfolio=irs.ccr?.working??[],legs=irs.market?.legs??[];
 const recognised=(irs.ccr?.sets??[]).filter(g=>['MARGINED','POSTED'].includes(g.mode));
 const rows=(input.liquidityPositions??[]).filter(x=>x.category==='MARGIN');
 if(!irs.ready||!forwards.ready||!recognised.length||portfolio.length!==legs.length||!text(c.approval)||!text(c.controlEvidence))
  ask('approval','Reconcile current swap and forward values, margin scope, proxy method and independent historical factor controls.');
 if(rows.length!==1||rows[0].id!==c.targetId)ask('targetId','Link replay to a unique opening liquidity MARGIN row.');
 const dates=['institutionDate','marketDate','combinedDate'];
 if(rows.length===1&&dates.some(k=>!date(rows[0][k])))ask('targetId','Supply call dates for each scenario family; replay applies next-business-day settlement.');
 const holidays=new Set(String(input.liquidityControls?.holidays??'').split(',').map(text).filter(Boolean));
 if(!text(input.liquidityControls?.calendarEvidence)||[...holidays].some(x=>!date(x)))ask('targetId','Supply approved business day calendar and valid holiday dates.');
 const markets=new Map(portfolio.map((w,i)=>[w.id,{w,leg:legs[i]}]));
 const configs=new Map();
 for(const [i,x] of terms.entries()){
  const id=x.setId,net=input.nettingSets?.find(g=>g.id===id),margin=input.marginSets?.find(g=>g.setId===id);
  const prompt=(field,m)=>issue('marginReplayTerms',i,field,id+' · '+m);
  const posting=n(x.postingThreshold),receiving=n(x.receivingThreshold),mta=n(x.mta);
  if(configs.has(id)||!recognised.some(g=>g.id===id)||!net||!margin||!markets.has(net.trade1)||!markets.has(net.trade2)){
   prompt('setId','Reconcile one terms record to each eligible current set and its trades.');continue;
  }
  if(!text(x.evidence)||!text(margin.statement)||n(x.settlementDays)!==1||!near(posting,n(margin.threshold))||
     !near(receiving,n(margin.threshold))||!near(mta,n(margin.minimumTransfer))){
   prompt('evidence','Reconcile approved thresholds, MTA and next-business-day settlement to the current INR cash agreement and statement.');
   continue;
  }
  configs.set(id,{ids:[net.trade1,net.trade2],posting,receiving,mta,opening:n(margin.received)-n(margin.posted)});
 }
 if(configs.size!==recognised.length)ask('approval','Resolve documented margin terms for every recognised set.');
 const seen=new Set();
 if(!date(c.windowStart)||!date(c.windowEnd)||c.windowEnd>=input.asOf||c.windowStart>c.windowEnd)
  ask('windowEnd','Supply a valid closed historical window before the valuation date.');
 for(const [i,x] of factors.entries()){
  if(!date(x.date)||seen.has(x.date)||x.date<c.windowStart||x.date>c.windowEnd||!text(x.source)||
     !(Math.abs(n(x.inrBps))<=1000&&Math.abs(n(x.usdBps))<=1000&&Math.abs(n(x.usdInrPct))<=50))
   issue('marginReplayFactors',i,'source','Provide a unique dated INR, USD and USD/INR observation with source and supported changes.');
  seen.add(x.date);
 }
 if(!Number.isSafeInteger(n(c.observationCount))||seen.size!==n(c.observationCount)||seen.size<1000||!seen.has(c.windowStart)||!seen.has(c.windowEnd)||
  ![['inrBps','sumInrBps'],['usdBps','sumUsdBps'],['usdInrPct','sumFxPct']].every(([x,y])=>near(sum(factors,f=>n(f[x])),n(c[y]))))
  ask('observationCount','Reconcile at least 1,000 dates and all three independently controlled signed factor totals.');
 if(questions.length)return withheld();
 const byDate=new Map(),work=new Map(),baseUsd=n(input.forwardCurve?.usdYieldPct)/100,baseInr=n(input.forwardCurve?.inrYieldPct)/100;
 const fxRate=opening.fx.positions.find(x=>x.currency==='USD')?.rate;
 for(const x of factors){
  const inr=n(x.inrBps)/10000,usd=n(x.usdBps)/10000,fx=n(x.usdInrPct)/100;
  const swaps=portfolio.map((w,i)=>{
   const leg=legs[i],direction=Math.sign(leg.floatingWeighted);
   const pnl=direction*(pv(leg.floating,inr)-pv(leg.fixed,inr))-leg.proxyValue;
   return {id:w.id,opening:w.mtm,stressed:w.mtm+pnl,pnl};
  });
  const fxTrades=(forwards.valued??[]).map(t=>{
   const stressed=(t.usdMillions*fxRate*(1+fx)/(1+baseUsd+usd)**t.maturity+t.inrMillions/(1+baseInr+inr)**t.maturity)/10;
   return {id:t.id,opening:t.mtm,stressed,pnl:stressed-t.mtm};
  });
  const swapMap=new Map(swaps.map(t=>[t.id,t])),calls=[];
  for(const [id,g] of configs){
   const mtm=sum(g.ids,t=>swapMap.get(t).stressed);
   calls.push({id,tradeIds:g.ids,mtm,openingCollateral:g.opening,...marginCall(mtm,g.opening,g.posting,g.receiving,g.mta)});
  }
  byDate.set(x.date,new Map(calls.map(t=>[t.id,t.netOutflow])));
  work.set(x.date,{swaps,forwards:fxTrades,calls});
 }
 const {quantiles,liquidityInput}=applyMarginQuantiles(input,c.targetId,byDate);
 const target=liquidityInput.liquidityPositions.find(x=>x.id===c.targetId);
 const settlement=dates.map(k=>({field:k,call:target[k],settled:nextBusinessDate(target[k],holidays)}));
 for(const x of settlement)target[x.field]=x.settled;
 return {active:true,ready:true,questions,quantiles,liquidityInput,settlement,observationCount:byDate.size,setIds:[...configs.keys()],
  tailWorkings:quantiles.map(q=>({name:q.name,date:q.date,...work.get(q.date)})),
  method:'Current-book INR swap contractual-leg proxy and USD/INR forward discounted-leg revaluation. Gross forwards stay outside the eligible margin sets. Net cash calls apply evidenced opening balances, thresholds and MTA, aggregate positive outflows without cross-set offsets, and settle next business day.'};
}
