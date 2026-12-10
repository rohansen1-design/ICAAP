import {ccrMarket, derivativeFields} from './ccr.mjs';

import {calculateSet,setFields} from './irs-set.mjs';

import {portfolioFields,validatePortfolio} from './irs-portfolio.mjs';

export const irsFields={
 ...portfolioFields,
 portfolioTerms:['tradeId','direction','fixedCouponPct','resetCouponPct','fixedYieldPct','resetYieldPct','nextReset','termsEvidence'],
 ...setFields,
 secondIrsTerms:['tradeId','direction','fixedCouponPct','resetCouponPct','fixedYieldPct','resetYieldPct','nextReset','termsEvidence'],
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
 if(d.finance.derivativeScope==='CEM_IRS_PORTFOLIO'||d.nettingSets||d.marginSets||d.portfolioTerms)return integratePortfolio(d,ask);
 if(d.finance.derivativeScope==='CEM_TWO_SWAP'||d.nettingSet||d.marginSet)return integrateSet(d,ask);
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
 const calculateMarket=tradeMarket(trade,terms,reset);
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

function tradeMarket(trade,terms,reset){
 const notional=n(trade.notional),coupon=notional*n(terms.fixedCouponPct)/100;
 const fixedFlows=[[1,coupon],[2,coupon],[3,notional+coupon]];
 const floatingFlows=[[reset,notional*(1+n(terms.resetCouponPct)/100*reset)]];
 const direction=terms.direction==='RECEIVE_FLOAT'?1:-1;
 return shift=>{
  const fixed=value(fixedFlows,n(terms.fixedYieldPct)/100+shift);
  const floating=value(floatingFlows,n(terms.resetYieldPct)/100+shift);
  const fixedChange=fixed.duration<=1?.01:fixed.duration<=1.9?.009:fixed.duration<=2.8?.008:.0075;
  const fixedWeighted=-direction*fixed.pv*fixed.duration*fixedChange;
  const floatingWeighted=direction*floating.pv*floating.duration*.01;
  const matched=Math.min(Math.abs(fixedWeighted),Math.abs(floatingWeighted));
  const disallowance=matched*.4;
  const net=Math.abs(fixedWeighted+floatingWeighted);
  return {fixed,floating,fixedChange,floatingChange:.01,fixedWeighted,floatingWeighted,matched,disallowance,net,charge:net+disallowance,rwa:(net+disallowance)*12.5,proxyValue:direction*(floating.pv-fixed.pv)};
 };
}

function integrateSet(d,ask){
 const blocked={active:true,ready:false};
 const block=(section,field,message,row=null)=>ask(section,row,field,message,'Derivative capital, leverage, stress and disclosure');
 const ccr=calculateSet(d,block);
 if(!ccr)return blocked;
 const markets=['irsTerms','secondIrsTerms'].map((key,i)=>{
  const terms=d[key]||{},trade=d.derivatives[i];
  const reset=(Date.parse(terms.nextReset)-Date.parse(d.asOf))/day/365;
  const rates=['fixedCouponPct','resetCouponPct','fixedYieldPct','resetYieldPct'];
  if(terms.tradeId!==trade.id||!['RECEIVE_FLOAT','PAY_FLOAT'].includes(terms.direction)||!(reset>0&&reset<=1)||
    !has(terms.termsEvidence)||rates.some(k=>!(n(terms[k])>=0&&n(terms[k])<=100))){
   block(key,'termsEvidence','Supply the linked terms, coupons, yields, direction and next reset date for '+trade.id+'.');
   return null;
  }
  return {calculate:tradeMarket(trade,terms,reset),nextReset:terms.nextReset};
 });
 if(markets.some(x=>!x))return blocked;
 const market=combineMarkets(markets,0);
 if(!market){
  block('secondIrsTerms','termsEvidence','Reconcile both swaps to the same floating reset date and fixed duration band in Zone 2. This pilot supports one common band in each zone.');
  return blocked;
 }
 const scenario=d.irsScenario||{},shock=n(scenario.shockBps);
 const validShock=Number.isFinite(shock)&&Math.abs(shock)<=1000&&has(scenario.approval);
 const stressed=validShock?combineMarkets(markets,shock/10000):null;
 if(!stressed)ask('irsScenario',null,'approval','Supply the approved parallel INR rate shock in basis points within the two supported duration bands and the approval for proxy P&L with fixed CCR/CVA RWA.','Derivative stress and disclosure');
 return {active:true,ready:true,stressReady:!!stressed,ccr,market,stressed,scenario,
  stressPnl:stressed?stressed.proxyValue-market.proxyValue:null,
  marketReference:'RBI ¶194 Tables 35–36 and ¶206–207: 5% vertical disallowance and 40% across zones 1 and 2',
  leverageReference:'RBI ¶267(3), (5): eligible cash variation margin reduces replacement cost only; NGR and PFE are unchanged.',
  leverageExposure:ccr.leverageExposure,glDerivative:ccr.glDerivative,cashAsset:ccr.cashAsset};
}

function integratePortfolio(d,ask){
 const block=(section,field,message,row=null)=>ask(section,row,field,message,'Derivative capital, leverage, stress and disclosure');
 const ccr=validatePortfolio(d,block,ask);
 const blocked={active:true,ready:false,partialSets:ccr.sets};
 if(!ccr.ready)return blocked;
 const terms=d.portfolioTerms||[];
 const markets=ccr.working.map(({inputs:trade})=>{
  const matches=terms.map((row,i)=>({row,i})).filter(x=>x.row.tradeId===trade.id);
  const {row:t={},i=null}=matches[0]??{};
  const reset=(Date.parse(t.nextReset)-Date.parse(d.asOf))/day/365;
  if(matches.length!==1||!['RECEIVE_FLOAT','PAY_FLOAT'].includes(t.direction)||!(reset>0&&reset<=1)||!has(t.termsEvidence)||
   ['fixedCouponPct','resetCouponPct','fixedYieldPct','resetYieldPct'].some(k=>!(n(t[k])>=0&&n(t[k])<=100))){
   block('portfolioTerms','termsEvidence','Supply a unique matched deal confirmation and curve for '+trade.id+', including direction, coupons, yields and next reset.',i);
   return null;
  }
  return {calculate:tradeMarket(trade,t,reset),nextReset:t.nextReset};
 });
 if(terms.length!==ccr.working.length)block('portfolioTerms','tradeId','Reconcile the terms file to exactly one row per swap with no extra rows.');
 if(markets.some(x=>!x)||terms.length!==ccr.working.length)return blocked;
 const market=combineMarkets(markets,0);
 if(!market){
  block('portfolioTerms','termsEvidence','Verify a common floating reset and fixed duration band in Zone 2 across all trades.');
  return blocked;
 }
 const scenario=d.irsScenario||{},shock=n(scenario.shockBps);
 const stressed=Number.isFinite(shock)&&Math.abs(shock)<=1000&&has(scenario.approval)?combineMarkets(markets,shock/10000):null;
 if(!stressed)ask('irsScenario',null,'approval','Supply an approved INR rate shock within supported duration bands and record approval of one-time proxy P&L and fixed treasury credit RWA.','Derivative stress and disclosure');
 return {active:true,ready:true,stressReady:!!stressed,ccr,market,stressed,scenario,
  stressPnl:stressed?stressed.proxyValue-market.proxyValue:null,
  marketReference:'RBI ¶194 Tables 35–36 and ¶206–207: portfolio duration ladder, 5% vertical and 40% adjacent-zone disallowance',
  leverageReference:'RBI ¶267(5): received cash reduces RC; qualifying posted receivable is deducted from leverage exposure. Neither changes PFE.',
  leverageExposure:ccr.leverageExposure,glDerivative:ccr.glDerivative,cashAsset:ccr.cashAsset};
}

function combineMarkets(markets,shift){
 const legs=markets.map(x=>x.calculate(shift));
 if(markets.some(x=>x.nextReset!==markets[0].nextReset)||
    legs.some(x=>x.fixedChange!==legs[0].fixedChange||x.fixed.duration<=1||x.fixed.duration>3.6||x.floating.duration>1))return null;
 const netWeight=key=>legs.reduce((sum,x)=>sum+x[key],0);
 const matched=key=>(legs.reduce((sum,x)=>sum+Math.abs(x[key]),0)-Math.abs(netWeight(key)))/2;
 const fixedWeighted=netWeight('fixedWeighted'), floatingWeighted=netWeight('floatingWeighted');
 const vertical=.05*(matched('fixedWeighted')+matched('floatingWeighted'));
 const horizontal=fixedWeighted*floatingWeighted<0?.4*Math.min(Math.abs(fixedWeighted),Math.abs(floatingWeighted)):0;
 const net=Math.abs(fixedWeighted+floatingWeighted),charge=net+vertical+horizontal;
 return {legs,fixedWeighted,floatingWeighted,vertical,horizontal,disallowance:vertical+horizontal,net,charge,rwa:charge*12.5,proxyValue:netWeight('proxyValue')};
}
