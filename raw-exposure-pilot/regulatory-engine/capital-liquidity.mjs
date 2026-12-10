export const actionFields={
 liquidityActionControls:['severity','approval','fundingTreatment'],
 liquidityActions:['assetId','action','settlement','proceeds','haircutPct','annualRatePct','repaymentDate','evidence']
};
const day=864e5;
const s=x=>String(x??'').trim();
const n=x=>s(x)===''?NaN:Number(x);
const date=x=>/^\d{4}-\d\d-\d\d$/.test(x??'')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;

export function calculateCapitalLiquidity(input,r,liquidity){
 const c=input.liquidityActionControls,rows=input.liquidityActions??[];
 if(!c&&!rows.length)return {active:false,ready:false,questions:[]};
 const questions=[];
 const ask=(section,row,field,message)=>questions.push({section,row,field,message,effect:'Capital–liquidity management actions'});
 const control=(field,message)=>ask('liquidityActionControls',null,field,message);
 const scenario=liquidity.scenarios?.find(x=>x.type==='COMBINED'&&x.severity===c?.severity);
 const e=r.working.eligibleCapital, eq=r.working.equity;
 if(!scenario||!liquidity.ready||!r.readiness.capital||!e?.ready||!eq?.ready)
  control('severity','Reconcile opening eligible capital, equity assets and the selected combined liquidity scenario.');
 if(!s(c?.approval)||c.fundingTreatment!=='SECURED_LOAN_NO_INCREMENTAL_RWA')
  control('fundingTreatment','Approve conditional execution, expected proceeds and cost, and substantiate the secured borrowing treatment. Arrangements with additional counterparty RWA require a separate model.');
 if(!rows.length)ask('liquidityActions',null,'assetId','Supply a supported sale or secured borrowing action individually.');
 if(questions.length)return {active:true,ready:false,questions};
 const assets=new Map(eq.working.map(x=>[x.id,x])),used=new Set(input.liquidityPositions.map(x=>s(x.sourceId)));
 const end=Date.parse(scenario.endDate),begin=Date.parse(input.asOf);
 const working=[],cash=new Map();
 const flow=(date,amount)=>cash.set(date,(cash.get(date)??0)+amount);
 for(const [i,x] of rows.entries()){
  const asset=assets.get(x.assetId),proceeds=n(x.proceeds),settle=Date.parse(x.settlement);
  const prompt=(field,message)=>ask('liquidityActions',i,field,x.assetId+' · '+message);
  if(!asset||used.has(x.assetId)){
   prompt('assetId','Use an independently reconciled available equity asset exactly once. Reuse across base liquidity, sale and pledge is blocked.');
   continue;
  }
  used.add(x.assetId);
  if(!['SALE','PLEDGE'].includes(x.action)||!date(x.settlement)||!(settle>begin&&settle<=end)||
    !(proceeds>0&&proceeds<=asset.value)||!s(x.evidence)){
   prompt('evidence','Supply a supported action, settlement within the selected scenario, positive proceeds at or below fair value and approved execution and availability evidence.');
   continue;
  }
  let loss=0,cost=0,removedRwa=0,repayment=0;
  if(x.action==='SALE'){
   loss=asset.value-proceeds;
   removedRwa=(asset.specific+asset.general)*12.5;
  }else{
   const margin=n(x.haircutPct),rate=n(x.annualRatePct),maturity=Date.parse(x.repaymentDate);
   if(!(margin>=0&&margin<100&&proceeds<=asset.value*(1-margin/100)+1e-8)||
    !(rate>=0&&rate<=100)||!date(x.repaymentDate)||maturity<=settle){
    prompt('repaymentDate','Reconcile approved haircut, annual borrowing rate and repayment after settlement. Proceeds must fit the collateral lending value.');
    continue;
   }
   cost=proceeds*rate/100*((Math.min(end,maturity)-settle)/day)/365;
   if(maturity<=end){repayment=proceeds+cost;flow(x.repaymentDate,-repayment);}
  }
  flow(x.settlement,proceeds);
  working.push({assetId:x.assetId,action:x.action,settlement:x.settlement,proceeds,repaymentDate:x.repaymentDate,repayment,loss,cost,removedRwa});
 }
 if(questions.length)return {active:true,ready:false,questions};
 let offset=0,balance=scenario.openingCash,firstShortfall=null,peakFundingGap=0;
 const ladder=scenario.ladder.map(x=>{
  const actionFlow=cash.get(x.date)??0;
  offset+=actionFlow;balance=x.balance+offset;
  if(balance< -1e-7&&firstShortfall===null)firstShortfall=x.date;
  peakFundingGap=Math.max(peakFundingGap,-balance);
  return {...x,actionFlow,withActions:balance};
 });
 const sum=key=>working.reduce((a,x)=>a+x[key],0);
 const loss=sum('loss')+sum('cost'),cet1=e.cet1-loss,rwa=e.totalRwa-sum('removedRwa');
 if(e.at1>0&&cet1/rwa<=.06125){
  control('approval','The action scenario reaches the pilot AT1 trigger guardrail and requires instrument-level modelling.');
  return {active:true,ready:false,questions};
 }
 return {active:true,ready:true,questions,working,ladder,severity:scenario.severity,assetSaleLoss:sum('loss'),fundingCost:sum('cost'),
  removedRwa:sum('removedRwa'),without:{firstShortfall:scenario.firstShortfall,peakFundingGap:scenario.peakFundingGap,closingBalance:scenario.closingBalance,
   cet1:e.cet1,rwa:e.totalRwa,capitalRatio:100*e.total/e.totalRwa},
  with:{firstShortfall,peakFundingGap,closingBalance:balance,cet1,rwa,capitalRatio:100*(e.total-loss)/rwa},
  method:'Stand-alone combined liquidity scenario with pre-tax sale losses and ACT/365 simple funding cost. Pledged assets retain RWA; sold equities leave the trading book. Funding accrued through the horizon reduces CET1 even when cash repayment is later. Opening liquidity stress does not independently revalue capital.'};
}
