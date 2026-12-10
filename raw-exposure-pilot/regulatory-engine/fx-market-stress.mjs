export const annexFxFields={
 annexFxControls:['directions','severities','reverse','maxDepreciationPct','approval']
};
const levels={BASELINE:.15,MEDIUM:.20,SEVERE:.25};
const list=x=>String(x??'').split(',').map(y=>y.trim().toUpperCase());
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const valid=(xs,choices)=>xs.every(x=>choices.includes(x))&&new Set(xs).size===xs.length;

export function calculateAnnexFx(input,r){
 const c=input.annexFxControls;
 if(!c)return {active:false,ready:false,questions:[],scenarios:[]};
 const questions=[];
 const ask=(field,message)=>questions.push({section:'annexFxControls',row:null,field,message,effect:'Annex IV FX stress'});
 const directions=list(c.directions),severities=list(c.severities),max=Number(c.maxDepreciationPct)/100;
 if(!valid(directions,['DEPRECIATION','APPRECIATION'])||!valid(severities,Object.keys(levels)))ask('directions','Select depreciation and/or appreciation and unique Baseline, Medium or Severe levels.');
 if(!['YES','NO'].includes(c.reverse)||(c.reverse==='YES'&&!(max>0&&max<=10)))ask('maxDepreciationPct','Confirm reverse stress and provide its approved positive search limit up to 1000%.');
 const e=r.working.eligibleCapital,fx=r.fx,forwards=r.working.forwards;
 if(!r.readiness.capital||!e?.ready||!forwards.ready||!fx.positions?.length||!Number.isFinite(fx.rwa)||!String(c.approval??'').trim())
  ask('approval','Complete reconciled eligible capital, currency positions and trade valuations. Approve frozen positions, uniform INR quote shocks, unchanged curves and non-FX RWA.');
 if(questions.length)return {active:true,ready:false,questions,scenarios:[]};
 const foreign=fx.positions;
 const tradeValues=forwards.valued??[];
 const nonFx=e.totalRwa-fx.rwa;
 const evaluate=shift=>{
  const currencies=foreign.map(p=>{
   const spot=p.spot??p.net,forward=p.forward??0;
   return {currency:p.currency,openingSpot:spot,openingForward:forward,stressedRate:p.rate*(1+shift),
    stressedNet:p.net*(1+shift),spotPnl:spot*shift,forwardPnl:forward*shift};
  });
  const trades=tradeValues.map(t=>({id:t.id,openingMtm:t.mtm,stressedMtm:t.mtm+t.usdCrore*shift,pnl:t.usdCrore*shift}));
  const pnl=sum(currencies,x=>x.spotPnl+x.forwardPnl);
  const actual=fx.actual*(1+shift),fxRwa=Math.max(fx.limit,actual),rwa=nonFx+fxRwa;
  return {shift,shockPct:100*shift,currencies,trades,pnl,actual,fxRwa,rwa,tier1:e.tier1+pnl,
   tier1Ratio:100*(e.tier1+pnl)/rwa,totalRatio:100*(e.total+pnl)/rwa};
 };
 const scenarios=directions.flatMap(d=>severities.map(k=>({key:d+' '+k,days:30,...evaluate(levels[k]*(d==='DEPRECIATION'?1:-1))})));
 let reverse=null;
 if(c.reverse==='YES'){
  const threshold=.03, gap=x=>x.tier1-threshold*x.rwa, initial=evaluate(0);
  const kink=fx.actual>0?fx.limit/fx.actual-1:-1;
  const bounds=[0,...(kink>0&&kink<max?[kink]:[]),max];
  let crossing=gap(initial)<=0?initial:null;
  for(let i=1;i<bounds.length&&!crossing;i++){
   const a=evaluate(bounds[i-1]),b=evaluate(bounds[i]);
   if(gap(b)<=0)crossing=evaluate(a.shift+(b.shift-a.shift)*gap(a)/(gap(a)-gap(b)));
  }
  reverse={days:60,thresholdPct:3,maxDepreciationPct:100*max,result:crossing,endRatio:evaluate(max).tier1Ratio,
   status:crossing?(crossing.shift===0?'Already at or below threshold':'Threshold reached'):'Threshold not reached within approved range'};
 }
 return {active:true,ready:true,questions,scenarios,reverse,method:'Annex IV ¶64(1). Uniform changes in INR per foreign-currency unit. Spot and open forward translation at fixed yields. Non-FX RWA, books and capital instruments held fixed. The 60-day reverse scenario solves Tier 1 capital / stressed RWA at 3% over the approved depreciation range.'};
}
