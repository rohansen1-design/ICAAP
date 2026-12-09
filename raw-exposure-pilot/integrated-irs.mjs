import {ccrMarket, derivativeFields} from './ccr.mjs';

export const irsFields={
 derivatives:derivativeFields,
 irsTerms:['tradeId','direction','fixedCouponPct','resetCouponPct','fixedYieldPct','resetYieldPct','nextReset','termsEvidence'],
 netting:['tradeId','status','opinion'],
 margin:['tradeId','asOf','posted','received','statement'],
 irsScenario:['shockBps','approval']
};
const n=x=>x==null||String(x).trim()===''?NaN:Number(x);
const has=x=>typeof x==='string'&&x.trim()!=='';
const day=86400000;
function value(cashflows,yieldRate){
 const pv=cashflows.reduce((a,[t,c])=>a+c/(1+yieldRate)**t,0);
 const duration=cashflows.reduce((a,[t,c])=>a+t*c/(1+yieldRate)**t,0)/pv/(1+yieldRate);
 return {cashflows,yieldRate,pv,duration};
}
export function integrateIrs(d,ask){
 const rows=d.derivatives||[];
 if(!rows.length&&d.finance.derivativeScope==='NONE'&&!d.irsTerms&&!d.netting&&!d.margin)return {active:false,ready:true};
 let ready=true;
 const block=(section,field,message)=>{ready=false;ask(section,rows.length&&section==='derivatives'?0:null,field,message,'Derivative capital, leverage, stress and disclosure');};
 if(rows.length!==1||d.finance.derivativeScope!=='CEM_GROSS_UNHEDGED'){
  block('derivatives','id','Import exactly one open INR fixed/floating IRS and select the approved gross CEM perimeter.');
  return {active:true,ready:false};
 }
 const [trade]=rows, terms=d.irsTerms||{}, netting=d.netting||{}, margin=d.margin||{}, scenario=d.irsScenario||{};
 if(trade.product!=='IRS_FIXED_FLOAT'||trade.currency!=='INR'||trade.maturity!=='2029-10-07'||!Number.isFinite(n(trade.mtm)))block('derivatives','valuationEvidence','Supply the open three-year INR fixed/floating IRS with signed same-date MTM from the valuation extract in ₹ crore.');
 if(netting.tradeId!==trade.id||netting.status!=='GROSS_ONLY'||!has(netting.opinion))block('netting','opinion','Supply the Legal opinion for '+trade.id+' confirming gross treatment and that regulatory bilateral netting is not recognised. Link it by trade ID and select GROSS_ONLY.');
 if(margin.tradeId!==trade.id||margin.asOf!==d.asOf||n(margin.posted)!==0||n(margin.received)!==0||!has(margin.statement))block('margin','statement','Supply the '+d.asOf+' margin statement for '+trade.id+' confirming zero posted and zero received margin. Enter both zeros in ₹ crore and link by trade ID.');
 const reset=(Date.parse(terms.nextReset)-Date.parse(d.asOf))/day/365;
 const rates=['fixedCouponPct','resetCouponPct','fixedYieldPct','resetYieldPct'];
 if(terms.tradeId!==trade.id||!['RECEIVE_FLOAT','PAY_FLOAT'].includes(terms.direction)||!(reset>0&&reset<=1)||!has(terms.termsEvidence)||rates.some(k=>!(n(terms[k])>=0&&n(terms[k])<=100)))
  block('irsTerms','termsEvidence','Supply the linked deal confirmation and curve snapshot, pay/receive direction, fixed and reset coupons, yields in percent and the next reset date within one year.');
 const ccr=ccrMarket({asOf:d.asOf,rows,facilities:d.facilities,finance:d.finance,controls:d.controls});
 for(const q of ccr.issues)block(q.id==='Reconciliation'?'controls':q.id==='Scope'?'finance':'derivatives',q.field,q.question);
 if(!ready)return {active:true,ready:false};
 const shock=n(scenario.shockBps);
 const stressReady=Number.isFinite(shock)&&Math.abs(shock)<=1000&&has(scenario.approval);
 if(!stressReady)ask('irsScenario',null,'approval','Supply the approved INR parallel yield shock in basis points (−1000 to +1000) and the scenario approval covering the IRS valuation proxy and unchanged CCR/CVA RWA.','Derivative stress and disclosure');
 const notional=n(trade.notional),coupon=notional*n(terms.fixedCouponPct)/100;
 const fixedFlows=[[1,coupon],[2,coupon],[3,notional+coupon]];
 const floatingFlows=[[reset,notional*(1+n(terms.resetCouponPct)/100*reset)]];
 const direction=terms.direction==='RECEIVE_FLOAT'?1:-1;
 const calculateMarket=shift=>{
  const fixed=value(fixedFlows,n(terms.fixedYieldPct)/100+shift);
  const floating=value(floatingFlows,n(terms.resetYieldPct)/100+shift);
  const fixedChange=fixed.duration<=1?.01:fixed.duration<=1.9?.009:fixed.duration<=2.8?.008:.0075;
  const fixedWeighted=-direction*fixed.pv*fixed.duration*fixedChange;
  const floatingWeighted=direction*floating.pv*floating.duration*.01;
  const matched=Math.min(Math.abs(fixedWeighted),Math.abs(floatingWeighted));
  const disallowance=matched*.4;
  const net=Math.abs(fixedWeighted+floatingWeighted);
  return {fixed,floating,fixedChange,floatingChange:.01,fixedWeighted,floatingWeighted,matched,disallowance,net,charge:net+disallowance,rwa:(net+disallowance)/.09,proxyValue:direction*(floating.pv-fixed.pv)};
 };
 const market=calculateMarket(0), stressed=stressReady?calculateMarket(shock/10000):null;
 if(market.fixed.duration<=1||market.fixed.duration>3.6||market.floating.duration>1||
  (stressed&&(stressed.fixed.duration<=1||stressed.fixed.duration>3.6||stressed.floating.duration>1))){
  block('irsTerms','fixedYieldPct','Supply terms and yields within the supported Zone 1 floating / Zone 2 fixed duration perimeter.');
  return {active:true,ready:false};
 }
 return {active:true,ready,stressReady,terms,netting,margin,scenario,ccr,market,stressed,
  stressPnl:stressed?stressed.proxyValue-market.proxyValue:null,
  marketReference:'RBI ¶194 Tables 35–36 and ¶206–207: IRS notional legs, duration method; zero specific risk',
  leverageReference:'RBI ¶267: gross positive replacement cost plus CEM potential future exposure',
  leverageExposure:ccr.working[0].eadBefore};
}
