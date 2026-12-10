import {reportingRegime} from './rule-applicability.mjs';

export const irMarketFields={
 irMarketPositions:'id instrument issuerType currency side asOf scope maturity faceValue couponPct paymentsPerYear yieldPct dirtyValue termsEvidence valuationEvidence book',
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

export function calculateIrMarket({asOf,scope,irMarketPositions=[],irMarketControls={}}){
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
     !['CENTRAL_GOVT','STATE_GOVT'].includes(row.issuerType)||row.currency!=='INR'||row.book!=='HFT'||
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
  const working=cashflowDuration(row,asOf);
  const band=ladder.findIndex(([end])=>working.duration<=end);
  const sensitivity=band>=0?Number(row.dirtyValue)*working.duration*ladder[band][2]:NaN;
  if(!Number.isFinite(sensitivity)){
   ask('irValuation','Resolve an invalid calculated duration or sensitivity.',row.id);
   continue;
  }
  const signature=JSON.stringify([row.issuerType,row.maturity,Number(row.couponPct),frequency,Number(row.yieldPct)]);
  const previous=instruments.get(row.instrument);
  if(previous&&previous.signature!==signature)ask('irTerms','Reconcile inconsistent terms or marks for this instrument before netting.',row.id);
  if(!previous)instruments.set(row.instrument,{signature,band,sensitivity:0});
  instruments.get(row.instrument).sensitivity+=sensitivity*(row.side==='LONG'?1:-1);
  positions.push({id:row.id,instrument:row.instrument,...working,band,shock:ladder[band][2],sensitivity,evidence:row});
 }
 const bands=ladder.map(([upper,zone,shock])=>({upper:Number.isFinite(upper)?upper:null,zone,shock,long:0,short:0}));
 for(const {band,sensitivity} of instruments.values()){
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
 if(!Number.isFinite(generalCharge))ask('irMarketControls','Resolve numeric overflow in the duration ladder.');
 return {rule,questions,positions,bands,zones,cross,outright,specificCharge:questions.length?null:0,
  generalCharge:questions.length?null:generalCharge};
}
