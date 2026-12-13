import {reportingRegime} from './rule-applicability.mjs';

export const irMarketFields={
 irMarketPositions:'id instrument issuerType currency side asOf scope maturity faceValue couponPct paymentsPerYear yieldPct dirtyValue termsEvidence valuationEvidence book specificCategory rating1 rating2 agency1 agency2 ratingEvidence guarantorType guaranteeEvidence hostTreatment hostEvidence issuerEligibilityEvidence capitalInstrumentType capitalDeductionTreatment capitalTreatmentEvidence',
 irDerivativeTerms:'tradeId asOf scope book bookEvidence receiveCurrency payCurrency receiveNominal payNominal receiveFairValue payFairValue receiveYieldPct payYieldPct fixedSide fixedCouponPct paymentsPerYear nextReset receiveNextReset payNextReset valuationEvidence termsEvidence',
 irMarketControls:'asOf scope rowCount grossDirtyValue scopeEvidence reconciliationEvidence'
};
const rule={source:'https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13705',
 clauses:'42–43 and 47–49, Tables 1, 3 and 4'};
const ladder=[
 [1/12,1,.01],[.25,1,.01],[.5,1,.01],[1,1,.01],
 [1.9,2,.009],[2.8,2,.008],[3.6,2,.0075],
 [4.3,3,.0075],[5.7,3,.007],[7.3,3,.0065],[9.3,3,.006],
 [10.6,3,.006],[12,3,.006],[20,3,.006],[Infinity,3,.006]
];
const present=x=>typeof x==='string'&&x.trim()!=='';
const numeric=x=>(typeof x==='number'||present(x))&&Number.isFinite(Number(x));
const money=x=>numeric(x)&&Number(x)>=0;
const validDate=x=>/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const match=(left,right)=>{
 const qty=Math.min(left.long,right.short);
 left.long-=qty;right.short-=qty;
 return qty;
};

function cashflowDuration(row,asOf){
 const maturity=new Date(row.maturity);
 const face=Number(row.faceValue), frequency=Number(row.paymentsPerYear);
 const coupon=face*Number(row.couponPct)/100/frequency;
 const yieldPerPeriod=Number(row.yieldPct)/100/frequency;
 const cashflows=[];
 for(let i=0;i<(coupon===0?1:frequency*101);i++){
  const date=new Date(maturity);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth()-i*12/frequency);
  const lastDay=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
  date.setUTCDate(Math.min(maturity.getUTCDate(),lastDay));
  const due=date.toISOString().slice(0,10);
  if(due<=asOf)break;
  const years=(Date.parse(due)-Date.parse(asOf))/(365*86400000);
  const cash=coupon+(i===0?face:0);
  cashflows.push({due,years,cash,pv:cash/(1+yieldPerPeriod)**(frequency*years)});
 }
 const price=cashflows.reduce((sum,x)=>sum+x.pv,0);
 const duration=cashflows.reduce((sum,x)=>sum+x.years*x.pv,0)/price/(1+yieldPerPeriod);
 return {price,duration,cashflows};
}

export function calculateIrMarket({asOf,scope,irMarketPositions=[],irMarketControls={},ccrTrades=[],irDerivativeTerms=[]},includeDerivatives=false,holdingDebtIds=new Set()){
 const questions=[],positions=[],ids=new Set(),instruments=new Map();
 const ask=(field,question,row=null)=>questions.push({field,question,row});
 const gross=irMarketPositions.reduce((sum,row)=>sum+Number(row.dirtyValue),0);
 if(reportingRegime(asOf).id!=='APRIL_2027'||!['SOLO','CONSOLIDATED'].includes(scope)||
    irMarketControls.asOf!==asOf||irMarketControls.scope!==scope||
    !present(irMarketControls.scopeEvidence)||!present(irMarketControls.reconciliationEvidence)||
    !money(irMarketControls.rowCount)||Number(irMarketControls.rowCount)!==irMarketPositions.length||
    !money(irMarketControls.grossDirtyValue)||!Number.isFinite(gross)||
    Math.abs(gross-Number(irMarketControls.grossDirtyValue))>1e-7){
  ask('irMarketControls','Provide the dated trading-book scope and reconcile the eligible cash-bond count and gross dirty market value.');
 }
 for(const row of irMarketPositions){
  const frequency=Number(row.paymentsPerYear);
  if(!validDate(asOf)||!present(row.id)||ids.has(row.id)||!present(row.instrument)||
     !['CENTRAL_GOVT','STATE_GOVT','CORPORATE','FOREIGN_SOVEREIGN','PSE','MDB'].includes(row.issuerType)||!(row.issuerType==='FOREIGN_SOVEREIGN'?/^[A-Z]{3}$/.test(row.currency):row.currency==='INR')||row.book!=='HFT'||
     row.asOf!==asOf||row.scope!==scope||!['LONG','SHORT'].includes(row.side)||
     !validDate(row.maturity)||row.maturity<=asOf||(Date.parse(row.maturity)-Date.parse(asOf))/86400000>36500||
     !money(row.faceValue)||Number(row.faceValue)===0||!money(row.couponPct)||
     ![1,2].includes(frequency)||!present(row.termsEvidence)){
   ask('irTerms','Supply an eligible INR HFT government bond with evidenced regular annual or semiannual bullet terms.',row.id);
   continue;
  }
  ids.add(row.id);
  if(!numeric(row.yieldPct)||Number(row.yieldPct)<=-100*frequency||
     !money(row.dirtyValue)||!present(row.valuationEvidence)){
   ask('irValuation','Supply the dated yield and dirty INR crore market value with its valuation reference.',row.id);
   continue;
  }
  let specificRate=0;
  const holdingDebt=holdingDebtIds.has(row.id)&&row.capitalInstrumentType==='NON_EQUITY_FINANCIAL_CAPITAL'&&row.issuerType==='CORPORATE'&&row.side==='LONG'&&present(row.capitalTreatmentEvidence);
  if(!holdingDebt&&present(row.capitalInstrumentType)&&row.capitalInstrumentType!=='SENIOR_DEBT'){
   ask('capitalInstrumentTreatment','Subordinated or regulatory capital instruments require reconciliation to eligible capital deductions and applicable market risk treatment; ordinary debt rates are not permitted.',row.id);continue;
  }
  if(present(row.capitalDeductionTreatment)&&row.capitalDeductionTreatment!=='NOT_DEDUCTED'){
   ask('capitalInstrumentTreatment','Reconcile deducted or partially deducted holdings to the capital numerator before market risk calculation.',row.id);continue;
  }
  if(holdingDebt)specificRate=.12;
  else if(row.issuerType==='FOREIGN_SOVEREIGN'){
   if(row.side!=='LONG'||row.hostTreatment!=='STANDARD_TABLE_CONFIRMED'||!present(row.hostEvidence)||!present(row.ratingEvidence)){ask('specificRisk','Confirm foreign sovereign rating, INR-equivalent valuation and no applicable host override.',row.id);continue;}
   const grade=String(row.rating1??'').replace(/[+-]$/,'');
   const boundary=months=>{const d=new Date(asOf),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));return d.toISOString().slice(0,10);};
   if(['AAA','AA'].includes(grade))specificRate=0;
   else if(['A','BBB'].includes(grade))specificRate=row.maturity<=boundary(6)?.0025:row.maturity<=boundary(24)?.01:.016;
   else if(['BB','B','UNRATED'].includes(grade))specificRate=.08;
   else if(['CCC','CC','C','D'].includes(grade))specificRate=.12;
   else{ask('specificRisk','Supply supported normalized sovereign rating.',row.id);continue;}
  }else if(row.issuerType==='CORPORATE'&&row.specificCategory==='GOVERNMENT_GUARANTEED'){
   if(row.side!=='LONG'||!['CENTRAL_GOVT','STATE_GOVT'].includes(row.guarantorType)||!present(row.guaranteeEvidence)){ask('specificRisk','Supply evidenced eligible government guarantee for the entire long debt position.',row.id);continue;}
   const boundary=months=>{const d=new Date(asOf),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));return d.toISOString().slice(0,10);};
   specificRate=row.guarantorType==='CENTRAL_GOVT'?0:row.maturity<=boundary(6)?.0025:row.maturity<=boundary(24)?.01:.016;
  }else if(['CORPORATE','PSE','MDB'].includes(row.issuerType)){
   if(row.issuerType!=='CORPORATE'&&!present(row.issuerEligibilityEvidence)){ask('specificRisk','Supply independent evidence that the issuer and security qualify for the selected non-sovereign Table 1 category.');continue;}
   if(row.side!=='LONG'||!present(row.ratingEvidence)){ask('specificRisk','Supply eligible long corporate debt and rating evidence.',row.id);continue;}
   const ig=x=>/^(AAA|AA|A|BBB)[+-]?$/.test(x??'');
   if(row.specificCategory==='QUALIFYING'&&ig(row.rating1)&&ig(row.rating2)&&present(row.agency1)&&present(row.agency2)&&row.agency1.trim().toUpperCase()!==row.agency2.trim().toUpperCase()){
    const boundary=months=>{const d=new Date(asOf),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));return d.toISOString().slice(0,10);};
    specificRate=row.maturity<=boundary(6)?.0025:row.maturity<=boundary(24)?.01:.016;
   }else if(row.specificCategory==='OTHER'&&/^(BB[+-]?|UNRATED)$/.test(row.rating1??''))specificRate=.08;
   else if(row.specificCategory==='OTHER'&&/^(B|CCC|CC|C|D)[+-]?$/.test(row.rating1??''))specificRate=.12;
   else{ask('specificRisk','Resolve Table 1 category and eligible ECRA rating evidence; unsupported classifications withheld.',row.id);continue;}
  }
  const working=cashflowDuration(row,asOf);
  const band=ladder.findIndex(([end])=>working.duration<=end);
  const sensitivity=band>=0?Number(row.dirtyValue)*working.duration*ladder[band][2]:NaN;
  if(!Number.isFinite(sensitivity)){
   ask('irValuation','Resolve an invalid calculated duration or sensitivity.',row.id);
   continue;
  }
  const signature=JSON.stringify([row.currency,row.issuerType,row.maturity,Number(row.couponPct),frequency,Number(row.yieldPct)]);
  const previous=instruments.get(row.instrument);
  if(previous&&previous.signature!==signature)ask('irTerms','Reconcile inconsistent terms or marks for this instrument before netting.',row.id);
  if(!previous)instruments.set(row.instrument,{signature,band,currency:row.currency,sensitivity:0});
  instruments.get(row.instrument).sensitivity+=sensitivity*(row.side==='LONG'?1:-1);
  positions.push({id:row.id,instrument:row.instrument,specificRate,specificCharge:Number(row.dirtyValue)*specificRate,...working,band,shock:ladder[band][2],sensitivity,evidence:row});
 }
 const currencyEntries=new Map([['INR',[]]]);
 for(const entry of instruments.values()){if(!currencyEntries.has(entry.currency))currencyEntries.set(entry.currency,[]);currencyEntries.get(entry.currency).push(entry);}
 const derivativeLegs=includeDerivatives?buildDerivativeLegs({asOf,scope,ccrTrades,irDerivativeTerms,ask}):[];
 for(const leg of derivativeLegs){
  if(!currencyEntries.has(leg.currency))currencyEntries.set(leg.currency,[]);
  currencyEntries.get(leg.currency).push(leg);
 }
 const ladders=[...currencyEntries].map(([currency,entries])=>({currency,...durationLadder(entries)}));
 const {bands,zones,cross,outright}=ladders[0];
 const generalCharge=ladders.reduce((sum,result)=>sum+result.generalCharge,0);
 if(!Number.isFinite(generalCharge))ask('irMarketControls','Resolve numeric overflow in the duration ladder.');
 return {rule,questions,positions,bands,zones,cross,outright,specificCharge:questions.length?null:positions.reduce((n,p)=>n+p.specificCharge,0),
  generalCharge:questions.length?null:generalCharge,...(includeDerivatives?{derivativeLegs,ladders}: {})};
}

function durationLadder(entries){
 const bands=ladder.map(([upper,zone,shock])=>({upper:Number.isFinite(upper)?upper:null,zone,shock,long:0,short:0}));
 for(const {band,sensitivity} of entries){
  bands[band].long+=Math.max(0,sensitivity);bands[band].short+=Math.max(0,-sensitivity);
 }
 const zones=[1,2,3].map(zone=>({zone,long:0,short:0,vertical:0}));
 for(const band of bands){
  band.matched=match(band,band);
  band.vertical=.05*band.matched;
  const zone=zones[band.zone-1];
  zone.long+=band.long;zone.short+=band.short;zone.vertical+=band.vertical;
 }
 for(const zone of zones)zone.horizontal=match(zone,zone)*(zone.zone===1?.4:.3);
 const cross=[];
 for(const [a,b,rate] of [[0,1,.4],[1,2,.4],[0,2,1]]){
  const matched=match(zones[a],zones[b])+match(zones[b],zones[a]);
  cross.push({from:a+1,to:b+1,matched,rate,charge:matched*rate});
 }
 const outright=zones.reduce((sum,zone)=>sum+zone.long+zone.short,0);
 const generalCharge=zones.reduce((sum,zone)=>sum+zone.vertical+zone.horizontal,outright)+cross.reduce((sum,x)=>sum+x.charge,0);
 return {bands,zones,cross,outright,generalCharge};
}

function buildDerivativeLegs({asOf,scope,ccrTrades,irDerivativeTerms,ask}){
 const legs=[];
 for(const row of irDerivativeTerms){
  if(ccrTrades.filter(trade=>trade.id===row.tradeId).length!==1){
   ask('irDerivativeTerms','Link this evidence to one unique trade in the reconciled treasury inventory.',row.tradeId);
  }
 }
 for(const trade of ccrTrades){
  const rows=irDerivativeTerms.filter(row=>row.tradeId===trade.id);
  const [row]=rows;
  if(rows.length!==1||row.asOf!==asOf||row.scope!==scope||!['HFT','BANKING'].includes(row.book)||!present(row.bookEvidence)){
   ask('irDerivativeBook','Supply a unique dated trading- or banking-book determination for this trade.',trade.id);
   continue;
  }
  if(row.book==='BANKING')continue;
  const fx=trade.product==='FX_FORWARD';
  const swap=trade.product==='FIXED_FLOAT_IR_SWAP';
  const basis=trade.product==='IR_BASIS_SWAP';
  const frequency=Number(row.paymentsPerYear);
  const currencies=[row.receiveCurrency,row.payCurrency];
  if(!(fx||swap||basis)||!validDate(asOf)||!validDate(trade.maturity)||trade.maturity<=asOf||
     (Date.parse(trade.maturity)-Date.parse(asOf))/86400000>36500||trade.asOf!==asOf||
     !currencies.every(x=>/^[A-Z]{3}$/.test(x))||!present(row.termsEvidence)||
     (fx?currencies[0]===currencies[1]:currencies[0]!==currencies[1])||
     (basis&&(!validDate(trade.start)||trade.start>asOf||![row.receiveNextReset,row.payNextReset].every(x=>validDate(x)&&x>=asOf&&x<=trade.maturity)||trade.receiveCurrency!==row.receiveCurrency||trade.payCurrency!==row.payCurrency))||
     (swap&&(!validDate(trade.start)||trade.start>asOf||!validDate(row.nextReset)||row.nextReset<asOf||
      row.nextReset>trade.maturity||!['RECEIVE','PAY'].includes(row.fixedSide)||
      !money(row.fixedCouponPct)||![1,2].includes(frequency)))){
   ask('irDerivativeTerms','Provide the confirmed currency legs, maturity and, for a live regular swap, fixed coupon, fixed side and next reset.',trade.id);
   continue;
  }
  if(!present(row.valuationEvidence)||![row.receiveFairValue,row.payFairValue].every(x=>money(x)&&Number(x)>0)||
     ![row.receiveYieldPct,row.payYieldPct].every(x=>numeric(x)&&Number(x)>-100)){
   ask('irDerivativeValuation','Provide dated INR-equivalent fair values of both notional underlyings and their yields, with valuation evidence.',trade.id);
   continue;
  }
  for(const [key,direction] of [['receive',1],['pay',-1]]){
   const fixed=swap&&row.fixedSide===key.toUpperCase();
   const maturity=fx||fixed?trade.maturity:basis?row[key+'NextReset']:row.nextReset;
   const working=maturity===asOf?{duration:0,cashflows:[]}:
    cashflowDuration({maturity,faceValue:1,couponPct:fixed?row.fixedCouponPct:0,
     paymentsPerYear:fixed?frequency:1,yieldPct:row[key+'YieldPct']},asOf);
   const band=ladder.findIndex(([end])=>working.duration<=end);
   const fairValue=Number(row[key+'FairValue']);
   const sensitivity=band<0?NaN:direction*fairValue*working.duration*ladder[band][2];
   if(!Number.isFinite(sensitivity)){ask('irDerivativeValuation','Resolve the invalid derivative-leg sensitivity.',trade.id);continue;}
   legs.push({tradeId:trade.id,side:key,currency:row[key+'Currency'],maturity,fairValue,
    ...working,band,shock:ladder[band][2],sensitivity,evidence:row});
  }
 }
 return legs;
}
