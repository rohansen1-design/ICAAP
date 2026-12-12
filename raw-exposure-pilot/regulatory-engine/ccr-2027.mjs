import {reportingRegime} from './rule-applicability.mjs';

export const ccrFields={
 ccrTrades:'id setId product asOf start maturity notional mtm valuationEvidence termsEvidence supervisoryDelta hedgingCurrency currencyPair receiveCurrency payCurrency fixedSide receiveIndex payIndex optionType optionSide underlyingPrice strike optionExpiry optionEvidence',
 ccrSets:'id borrowerId riskFacilityId riskEvidence counterpartyWeightEvidence nettingStatus nettingEvidence marginMode marginDate marginEvidence variationMargin netIndependentCollateral threshold minimumTransfer estimatedMpor standardFloorEvidence mporTreatment illiquidCollateral hardToReplaceTrades priorQuarterTradeCount repeatedMarginDisputes mporReviewEvidence zeroIncurredCvaEvidence',
 ccrControls:'asOf scope tradeCount netMtm methodEvidence reconciliationEvidence'
};
const rule={source:'https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13730&Mode=0',
 clauses:'Chapter II, paragraphs 6A–12 and Table 2'};
const text=x=>typeof x==='string'&&x.trim()!=='';
const number=x=>(typeof x==='number'||text(x))&&Number.isFinite(Number(x));
const date=x=>/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const nonnegative=x=>number(x)&&Number(x)>=0;
const years=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000/365;
// Standard normal CDF approximation; maximum absolute error approximately 7.5e-8.
export function normalCdf(x){
 const z=Math.abs(x),t=1/(1+.2316419*z);
 const p=1-Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
 return x<0?1-p:p;
}
export function fxOptionDelta(t,asOf){
 if(!['CALL','PUT'].includes(t.optionType)||!['BUY','SELL'].includes(t.optionSide)||!date(t.optionExpiry)||t.optionExpiry<=asOf||t.optionExpiry>t.maturity||!number(t.underlyingPrice)||Number(t.underlyingPrice)<=0||!number(t.strike)||Number(t.strike)<=0||!text(t.optionEvidence))return null;
 const time=years(asOf,t.optionExpiry),vol=.15;
 const d=(Math.log(Number(t.underlyingPrice)/Number(t.strike))+.5*vol*vol*time)/(vol*Math.sqrt(time));
 return (t.optionSide==='BUY'?1:-1)*(t.optionType==='CALL'?normalCdf(d):-normalCdf(-d));
}
const marginValues=['variationMargin','netIndependentCollateral','threshold','minimumTransfer','estimatedMpor'];

export function calculateCcr({asOf,scope,ccrTrades=[],ccrSets=[],ccrControls={},statutoryControls},credit) {
 const questions=[],workings=[];
 const incurred=statutoryControls?.incurredCva;
 const writeDowns=Array.isArray(incurred?.rows)?incurred.rows:[];
 const ask=(field,question,row=null)=>questions.push({field,question,row});
 if(reportingRegime(asOf).id!=='APRIL_2027'||!['SOLO','CONSOLIDATED'].includes(scope)||
    ccrControls.asOf!==asOf||ccrControls.scope!==scope||!text(ccrControls.methodEvidence)) {
  ask('ccrControls','Provide the dated perimeter and evidence of mandatory or elected SA-CCR applicability.');
 }
 if(incurred!==undefined&&(incurred?.asOf!==asOf||incurred?.scope!==scope||!text(incurred?.evidence)||
    !Array.isArray(incurred?.rows)||!nonnegative(incurred?.total)||writeDowns.some(r=>!r||!text(r.borrowerId)||
     !nonnegative(r.amount)||!text(r.evidence)||r.dvaExcluded!=='YES'||r.notAlreadyInTradeValuations!=='YES'||
     !ccrSets.some(s=>s.borrowerId===r.borrowerId))||
    new Set(writeDowns.map(r=>r?.borrowerId)).size!==writeDowns.length||
    Math.abs(Number(incurred?.total)-writeDowns.reduce((sum,r)=>sum+Number(r?.amount),0))>1e-7))
  ask('incurredCva','Reconcile dated incurred CVA write-downs, DVA exclusions and pre-write-down trade valuations.');
 const mtm=ccrTrades.reduce((sum,trade)=>sum+Number(trade.mtm),0);
 if(!number(ccrControls.tradeCount)||Number(ccrControls.tradeCount)!==ccrTrades.length||
    !number(ccrControls.netMtm)||!Number.isFinite(mtm)||Math.abs(mtm-Number(ccrControls.netMtm))>1e-7||
    !text(ccrControls.reconciliationEvidence)) {
  ask('ccrControls','Reconcile the open trade count and signed INR crore net mark-to-market to independent treasury controls.');
 }
 const tradeIds=new Set();
 for(const t of ccrTrades) {
  if(!text(t.id)||tradeIds.has(t.id)||ccrSets.filter(s=>s.id===t.setId).length!==1) {
   ask('tradeLink','Provide a unique trade ID and link the trade to one netting set.',t.id);
  }
  tradeIds.add(t.id);
 }
 for(const s of ccrSets) {
  const before=questions.length;
  const trades=ccrTrades.filter(t=>t.setId===s.id);
  if(!text(s.id)||!trades.length||!text(s.nettingEvidence))
   ask('nettingEvidence','Provide the enforceability opinion for the set or documented transaction-by-transaction treatment for one trade.',s.id);
  if(!['ENFORCEABLE','TRANSACTION_BY_TRANSACTION'].includes(s.nettingStatus))
   ask('nettingStatus','Explicitly classify the legal netting status.',s.id);
  if(trades.length>1&&s.nettingStatus!=='ENFORCEABLE')
   ask('nettingStatus','Confirm legally enforceable close-out netting before combining trades.',s.id);
  const isFx=p=>['FX_FORWARD','FX_OPTION'].includes(p);
  const multi=product=>trades.filter(t=>isFx(product)?isFx(t.product):t.product===product).length>1;
  if(!text(s.zeroIncurredCvaEvidence)&&!writeDowns.some(r=>r?.borrowerId===s.borrowerId))
   ask('incurredCva','Supply evidence confirming zero incurred CVA for this supported case.',s.id);
  const proxy=credit.workings.find(t=>t.id===s.riskFacilityId&&t.borrowerId===s.borrowerId);
  const p=proxy?.evidence;
  const corporate=p&&['CORPORATE','NBFC'].includes(p.classification)&&
   (p.ratingStatus==='UNRATED'||p.ratingStatus==='SINGLE_LONG_TERM'&&text(s.counterpartyWeightEvidence)&&p.ratingScope==='ISSUER');
  const publicCounterparty=p&&['DOMESTIC_SOVEREIGN','DOMESTIC_BANK'].includes(p.classification)&&
   text(s.counterpartyWeightEvidence)&&!p.guaranteeId&&!p.collateralId&&!p.financialCollateralId&&
   (p.classification==='DOMESTIC_BANK'||p.directClaim==='YES');
  if(!proxy||!(corporate||publicCounterparty)||proxy.evidence.status!=='PERFORMING'||!Number.isFinite(proxy.riskWeight)||proxy.riskWeight<0||!text(s.riskEvidence)||credit.creditRwa===null) {
   ask('counterparty','Link the same eligible performing borrower to a resolved credit record; rated proxies require issuer-level rating; domestic bank and sovereign proxies require independent derivative risk-weight evidence.',s.id);
  }
  const margined=s.marginMode==='DAILY_BILATERAL_CASH_INR';
  if(!['DAILY_BILATERAL_CASH_INR','UNMARGINED_NO_COLLATERAL'].includes(s.marginMode)||!text(s.marginEvidence)||s.marginDate!==asOf||
     (margined&&(!marginValues.every(k=>number(s[k]))||!nonnegative(s.threshold)||!nonnegative(s.minimumTransfer)||
       !nonnegative(s.estimatedMpor)||!text(s.standardFloorEvidence)))) {
   ask('marginEvidence','Provide the dated margin statement, agreement terms and MPOR evidence, including confirmation of no elevated floor or disputes, or attest to no margin and no collateral.',s.id);
  }
  let mporFloor=10;
  if(margined&&s.mporTreatment==='ELEVATED_REVIEW'){
   if(!['YES','NO'].includes(s.illiquidCollateral)||!['YES','NO'].includes(s.hardToReplaceTrades)||!['YES','NO'].includes(s.repeatedMarginDisputes)||!nonnegative(s.priorQuarterTradeCount)||!Number.isInteger(Number(s.priorQuarterTradeCount))||!text(s.mporReviewEvidence)){
    ask('mporReview','Supply evidenced prior-quarter trade count, illiquidity, replacement difficulty and qualifying margin dispute review.',s.id);
   }else{
    if(Number(s.priorQuarterTradeCount)>5000||s.illiquidCollateral==='YES'||s.hardToReplaceTrades==='YES')mporFloor=20;
    if(s.repeatedMarginDisputes==='YES')mporFloor*=2;
   }
  }else if(margined&&text(s.mporTreatment)&&s.mporTreatment!=='STANDARD'){
   ask('mporReview','Select standard or evidenced elevated MPOR review.',s.id);
  }
  const lines=[];
  for(const t of trades) {
   if(t.asOf!==asOf||!number(t.mtm)||!text(t.valuationEvidence)) {
    ask('valuationEvidence','Supply a dated signed mark-to-market and independent valuation reference.',t.id);
    continue;
   }
   if(!['FX_FORWARD','FX_OPTION','FIXED_FLOAT_IR_SWAP','IR_BASIS_SWAP'].includes(t.product)||!date(t.maturity)||t.maturity<=asOf||
      !nonnegative(t.notional)||Number(t.notional)===0||!text(t.termsEvidence)||
      (!isFx(t.product)&&(!date(t.start)||t.start>=t.maturity))) {
    ask('tradeTerms','Provide supported vanilla terms, final maturity, INR-equivalent notional and the swap start date where applicable.',t.id);
    continue;
   }
   const basis=t.product==='IR_BASIS_SWAP',ir=!isFx(t.product),option=t.product==='FX_OPTION';
   const start=ir?Math.max(0,years(asOf,t.start)):0;
   const end=years(asOf,t.maturity);
   const duration=ir?(Math.exp(-.05*start)-Math.exp(-.05*end))/.05:1;
   const factor=basis?.0025:ir?.005:.04;
   const adjustedNotional=Number(t.notional)*duration;
   const unmarginedMf=Math.sqrt(Math.min(1,Math.max(end,10/250)));
   const mpor=margined?Math.max(mporFloor,Number(s.estimatedMpor)):null;
   const mf=margined?1.5*Math.sqrt(mpor/250):unmarginedMf;
   if(basis){
    if(!/^[A-Z]{3}$/.test(t.hedgingCurrency??'')||t.receiveCurrency!==t.hedgingCurrency||t.payCurrency!==t.hedgingCurrency||!text(t.receiveIndex)||!text(t.payIndex)||t.receiveIndex.trim().toUpperCase()===t.payIndex.trim().toUpperCase()){ask('basisTerms','Supply same-currency distinct full reference-rate identifiers including tenor.',t.id);continue;}
    const receive=t.receiveIndex.trim().toUpperCase(),pay=t.payIndex.trim().toUpperCase();
    if(Number(t.supervisoryDelta)!==(receive<pay?1:-1)){ask('basisDelta','Reconcile basis direction to canonical index pair.',t.id);continue;}
   }
   let optionDelta=null;
   if(option){
    optionDelta=fxOptionDelta(t,asOf);
    if(optionDelta===null||!(/^[A-Z]{3}\/[A-Z]{3}$/.test(t.currencyPair??'')&&t.currencyPair.split('/')[0]<t.currencyPair.split('/')[1])||t.receiveCurrency!==t.currencyPair.split('/')[0]||t.payCurrency!==t.currencyPair.split('/')[1]){
     ask('optionTerms','Supply supported option terms and canonical underlying/base and quote currencies.',t.id);continue;
    }
   }
   if(!option&&!basis&&multi(t.product)){
    const receive=t.receiveCurrency,pay=t.payCurrency;
    const valid=ir?receive===pay&&receive===t.hedgingCurrency&&['PAY','RECEIVE'].includes(t.fixedSide):receive!==pay&&[receive,pay].every(x=>/^[A-Z]{3}$/.test(x??''))&&[receive,pay].sort().join('/')===t.currencyPair;
    const derived=ir?(t.fixedSide==='PAY'?1:-1):(receive===t.currencyPair?.split('/')[0]?1:-1);
    if(!valid||Number(t.supervisoryDelta)!==derived){ask('supervisoryDelta','Reconcile signed delta to contractual receive/pay currencies or fixed-leg direction.',t.id);continue;}
   }
   if(!option&&!basis&&multi(t.product)&&(!number(t.supervisoryDelta)||![1,-1].includes(Number(t.supervisoryDelta))||
      (ir?!/^[A-Z]{3}$/.test(t.hedgingCurrency??''):!(/^[A-Z]{3}\/[A-Z]{3}$/.test(t.currencyPair??'')&&t.currencyPair.split('/')[0]<t.currencyPair.split('/')[1])))){
    ask('hedgingSets','For multiple trades supply signed supervisory delta and canonical currency or currency pair, supported by trade terms.',t.id);continue;
   }
   lines.push({...t,...(option?{supervisoryDelta:optionDelta}:{}),startYears:start,endYears:end,duration,adjustedNotional,factor,mporFloor,mpor,mf,unmarginedMf,
    addon:adjustedNotional*factor*mf,unmarginedAddon:adjustedNotional*factor*unmarginedMf});
  }
  if(questions.length!==before)continue;
  const value=lines.reduce((sum,t)=>sum+Number(t.mtm),0);
  const nica=margined?Number(s.netIndependentCollateral):0;
  const collateral=margined?Number(s.variationMargin)+nica:0;
  const rc=Math.max(0,value-collateral,margined?Number(s.threshold)+Number(s.minimumTransfer)-nica:0);
  const exposure=(replacement,addOn,net)=> {
   const multiplier=addOn===0?1:.05+.95*Math.exp(Math.min(0,net/(1.9*addOn)));
   return {replacement,addOn,multiplier,pfe:multiplier*addOn,ead:1.4*(replacement+multiplier*addOn)};
  };
  const aggregate=key=>{
   let total=0;const irSets=new Map(),fxSets=new Map();
   for(const t of lines){
    if(!['IR_BASIS_SWAP','FX_OPTION'].includes(t.product)&&!multi(t.product)){total+=t[key];continue;}
    const signed=Number(t.supervisoryDelta)*t[key];
    if(isFx(t.product))fxSets.set(t.currencyPair,(fxSets.get(t.currencyPair)??0)+signed);
    else{
     const hedge=t.product==='IR_BASIS_SWAP'?JSON.stringify([t.hedgingCurrency,...[t.receiveIndex.trim().toUpperCase(),t.payIndex.trim().toUpperCase()].sort()]):t.hedgingCurrency;
     const buckets=irSets.get(hedge)??[0,0,0];
     buckets[t.endYears<=1?0:t.endYears<=5?1:2]+=signed;irSets.set(hedge,buckets);
    }
   }
   for(const x of fxSets.values())total+=Math.abs(x);
   for(const [a,b,c] of irSets.values())total+=Math.sqrt(Math.max(0,a*a+b*b+c*c+1.4*a*b+1.4*b*c+.6*a*c));
   return total;
  };
  const current=exposure(rc,aggregate('addon'),value-collateral);
  const cap=exposure(Math.max(0,value-nica),aggregate('unmarginedAddon'),value-nica);
  const ead=margined?Math.min(current.ead,cap.ead):current.ead;
  const rwa=ead*proxy.riskWeight/100;
  if(![current.ead,cap.ead,ead,rwa].every(x=>Number.isFinite(x)&&x>=0)){ask('ccrCalculation','Resolve the numeric range of the set inputs.',s.id);continue;}
  workings.push({setId:s.id,borrowerId:s.borrowerId,trades:lines,value,collateral,nica,current,cap,ead,
   riskWeight:proxy.riskWeight,counterpartyClassification:proxy.evidence.classification,rwa,evidence:s});
 }
 const defaultAdjustments=[];
 if(!questions.length)for(const record of writeDowns){
  const sets=workings.filter(s=>s.borrowerId===record.borrowerId);
  if(!sets.length||new Set(sets.map(s=>s.riskWeight)).size!==1){
   ask('incurredCva','Reconcile a single counterparty risk weight before applying a counterparty-level CVA write-down.',record.borrowerId);
   continue;
  }
  const preWriteDownEad=sets.reduce((sum,s)=>sum+s.ead,0);
  const writeDown=Number(record.amount),defaultEad=Math.max(0,preWriteDownEad-writeDown);
  for(const set of sets){
   set.defaultEad=preWriteDownEad?defaultEad*set.ead/preWriteDownEad:0;
   set.rwa=set.defaultEad*set.riskWeight/100;
  }
  defaultAdjustments.push({borrowerId:record.borrowerId,preWriteDownEad,writeDown,defaultEad,evidence:record.evidence});
 }
 return {rule,questions,workings,rwa:questions.length?null:workings.reduce((sum,set)=>sum+set.rwa,0),...(defaultAdjustments.length?{defaultAdjustments}:{})};
}
