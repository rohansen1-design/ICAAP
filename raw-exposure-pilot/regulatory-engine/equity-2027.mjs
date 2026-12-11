import {reportingRegime} from './rule-applicability.mjs';

export const equityFields={
 equityPositions:'id asOf scope market instrument type side value book classificationEvidence valuationEvidence',
 equityControls:'asOf scope rowCount grossValue perimeterEvidence reconciliationEvidence'
};
const rule={source:'https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13705',clauses:'Chapter IV, 62–63'};
const present=value=>typeof value==='string'&&value.trim()!=='';
const amount=value=>(typeof value==='number'||present(value))&&Number.isFinite(Number(value))&&Number(value)>=0;

export function calculateEquity({asOf,scope,equityPositions=[],equityControls={}}) {
 const questions=[],markets=new Map(),ids=new Set();
 const ask=(field,question,row=null)=>questions.push({field,question,row});
 if(reportingRegime(asOf).id!=='APRIL_2027'||!['SOLO','CONSOLIDATED'].includes(scope)||
    equityControls.scope!==scope||equityControls.asOf!==asOf||
    !present(equityControls.perimeterEvidence)||!present(equityControls.reconciliationEvidence)) {
  ask('equityControls','Supply the dated trading-book perimeter and independent equity inventory reconciliation.');
 }
 const gross=equityPositions.reduce((sum,row)=>sum+Number(row.value),0);
 if(!amount(equityControls.rowCount)||Number(equityControls.rowCount)!==equityPositions.length||
    !amount(equityControls.grossValue)||!Number.isFinite(gross)||Math.abs(gross-Number(equityControls.grossValue))>1e-7) {
  ask('equityControls','Reconcile the row count and gross INR crore market value to independent treasury controls.');
 }
 for(const row of equityPositions){
  if(!present(row.id)||ids.has(row.id)||!present(row.instrument)||!/^[A-Z]{2}$/.test(row.market)||
     row.asOf!==asOf||row.scope!==scope||row.book!=='HFT'||row.type!=='LISTED_CASH_EQUITY'||
     !['LONG','SHORT'].includes(row.side)||row.market==='IN'&&row.side==='SHORT'||
     !present(row.classificationEvidence)){
   ask('equityClassification','Supply the unique position, national market and evidenced HFT classification for an eligible listed cash equity.',row.id);
   continue;
  }
  ids.add(row.id);
  if(!amount(row.value)||!present(row.valuationEvidence)){
   ask('equityValuation','Supply the dated market value in INR crore and its valuation evidence.',row.id);
   continue;
  }
  if(!markets.has(row.market))markets.set(row.market,[]);
  markets.get(row.market).push({...row,value:Number(row.value)});
 }
 const instrumentMarkets=new Map();
 for(const [market,positions] of markets)for(const p of positions){
  if(instrumentMarkets.has(p.instrument)&&instrumentMarkets.get(p.instrument)!==market)ask('equityClassification','Reconcile instrument identifier and national market before offsetting.',p.id);
  instrumentMarkets.set(p.instrument,market);
 }
 const workings=[...markets].map(([market,positions])=>{
  const netByInstrument=new Map();
  for(const p of positions)netByInstrument.set(p.instrument,(netByInstrument.get(p.instrument)??0)+(p.side==='LONG'?p.value:-p.value));
  const instrumentNet=[...netByInstrument].map(([instrument,net])=>({instrument,net}));
  const longs=instrumentNet.reduce((sum,row)=>sum+Math.max(0,row.net),0);
  const shorts=instrumentNet.reduce((sum,row)=>sum+Math.max(0,-row.net),0);
  return {market,positions,instrumentNet,longs,shorts,gross:longs+shorts,absoluteNet:Math.abs(longs-shorts),
   specificCharge:.09*(longs+shorts),generalCharge:.09*Math.abs(longs-shorts)};
 });
 const baseCharge=workings.reduce((sum,row)=>sum+row.specificCharge+row.generalCharge,0);
 if(!Number.isFinite(baseCharge))ask('equityControls','Resolve numeric overflow in the equity capital calculation.');
 return {rule,questions,workings,baseCharge:questions.length?null:baseCharge};
}
