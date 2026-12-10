import {calculateIrMarket,irMarketFields} from './regulatory-engine/ir-market-2027.mjs';
import {calculateEquity,equityFields} from './regulatory-engine/equity-2027.mjs';
import {calculateCva,cvaFields} from './regulatory-engine/cva-2027.mjs';
import {calculateCcr,ccrFields} from './regulatory-engine/ccr-2027.mjs';
import {calculateOperationalRisk,financeFields} from './regulatory-engine/op-risk-2027.mjs';
import {calculateCredit2027} from './regulatory-engine/credit-2027.mjs';
import {calculateFx2027} from './regulatory-engine/fx-2027.mjs';
import {creditPortfolio} from './credit-2027-samples/portfolio.mjs';

export const inputs = {
 ...ccrFields,
 ...cvaFields,
 ...equityFields,
 ...irMarketFields,
 facilities:'id borrowerId source classification currency status domesticScope drawn undrawn ratingStatus rating odrPct ratingEligibility ratingEvidence odrEvidence ratingHistory historyEvidence withdrawalReason withdrawalReview ratingSubstitution systemExposure systemEvidence originationValue currentRealisableValue purchasePrice loanOrdinal qualifyingPurchase propertyEvidence commitmentType commitmentEvidence collateralId',
 collateral:'id type asOf currency amount eligibility evidence',
 creditControls:'asOf scope drawn undrawn evidence',
 positions:'id currency type quantity unit evidence certainCall likelyIrrecoverable entityId operation positionQuarter structuralStatus',
 benchmarks:'currency unit rate date evidence',
 fxControls:'rowCount cutoffEvidence unsupported scopeEvidence reconciliationEvidence optionMethod purchasedOnly optionCount optionInventoryEvidence',
 finance:financeFields,
 opControls:'standaloneBucket1 noScopeAdjustments evidence',
 options:'id currency quoteCurrency direction side style quantity strike maturity evidence hedgeStatus marketValueInrCrore valuationDate valuationEvidence hedgeId hedgeEvidence forwardRate forwardDate forwardEvidence forwardUnavailable'
};
export const single = new Set(['creditControls','fxControls','opControls','ccrControls','cvaControls','equityControls','irMarketControls']);

export function aprilDemo() {
 const {controls,...credit}=creditPortfolio();
 const asOf=credit.asOf,scope=credit.scope;
 const ccrControls={asOf,scope,tradeCount:2,netMtm:3,methodEvidence:'Synthetic SA-CCR election',
  reconciliationEvidence:'Synthetic open trade count and valuation control'};
 const ccrSets=[{id:'SET-1',borrowerId:'NBFC-A',riskFacilityId:'NBFC-1',riskEvidence:'Synthetic counterparty weight review',
  nettingStatus:'ENFORCEABLE',nettingEvidence:'Synthetic close-out opinion',marginMode:'DAILY_BILATERAL_CASH_INR',
  marginDate:asOf,marginEvidence:'Synthetic dated margin statement and CSA',variationMargin:2,netIndependentCollateral:0,
  threshold:0,minimumTransfer:.1,estimatedMpor:10,standardFloorEvidence:'Synthetic floor review',
  zeroIncurredCvaEvidence:'Synthetic accounting reconciliation'}];
 const ccrTrades=[
  {id:'FWD-1',setId:'SET-1',product:'FX_FORWARD',asOf,maturity:'2028-03-31',notional:100,mtm:2,
   valuationEvidence:'Synthetic forward valuation',termsEvidence:'Synthetic forward confirmation and translated foreign leg'},
  {id:'IRS-1',setId:'SET-1',product:'FIXED_FLOAT_IR_SWAP',asOf,start:asOf,maturity:'2028-03-31',
   notional:100,mtm:1,valuationEvidence:'Synthetic swap valuation',termsEvidence:'Synthetic swap confirmation'}
 ];
 const cvaControls={asOf,scope,method:'REDUCED_BA_CVA',perimeterEvidence:'Synthetic covered inventory control',
  methodEvidence:'Synthetic reduced BA-CVA decision'};
 const cvaCounterparties=[{borrowerId:'NBFC-A',sector:'FINANCIAL',issuerCreditQuality:'NR',
  issuerEvidence:'Synthetic issuer ratings search',sectorEvidence:'Synthetic sector policy and mapping'}];
 const cvaMaturity=ccrTrades.map(t=>({tradeId:t.id,method:'FINAL_MATURITY_FALLBACK',floorTreatment:'STANDARD_ONE_YEAR',
  evidence:'Synthetic final payment date, schedule fallback and floor review'}));
 const equityPositions=[{id:'EQ-1',asOf,scope,market:'IN',instrument:'Synthetic equity',
  type:'LISTED_CASH_EQUITY',side:'LONG',value:10,book:'HFT',classificationEvidence:'Synthetic trading inventory',
  valuationEvidence:'Synthetic closing exchange mark'}];
 const equityControls={asOf,scope,rowCount:1,grossValue:10,perimeterEvidence:'Synthetic equity inventory scope',
  reconciliationEvidence:'Synthetic trading book control'};
 const irMarketPositions=[{id:'GSEC-1',instrument:'Synthetic INR sovereign',issuerType:'CENTRAL_GOVT',
  currency:'INR',side:'LONG',asOf,scope,maturity:'2028-03-31',faceValue:10,couponPct:0,paymentsPerYear:1,
  yieldPct:0,dirtyValue:10,termsEvidence:'Synthetic bullet terms',valuationEvidence:'Synthetic closing mark',book:'HFT'}];
 const irMarketControls={asOf,scope,rowCount:1,grossDirtyValue:10,scopeEvidence:'Synthetic sovereign trading book',
  reconciliationEvidence:'Synthetic trading-book control'};
 const irDerivativeTerms=[
  {tradeId:'FWD-1',asOf,scope,book:'HFT',bookEvidence:'Synthetic trading inventory',receiveCurrency:'USD',
   payCurrency:'INR',receiveFairValue:100,payFairValue:98,receiveYieldPct:0,payYieldPct:0,
   valuationEvidence:'Synthetic principal PV and translation',termsEvidence:'Synthetic forward confirmation'},
  {tradeId:'IRS-1',asOf,scope,book:'HFT',bookEvidence:'Synthetic trading inventory',receiveCurrency:'INR',
   payCurrency:'INR',receiveFairValue:100,payFairValue:100,receiveYieldPct:0,payYieldPct:0,fixedSide:'PAY',
   fixedCouponPct:5,paymentsPerYear:1,nextReset:'2027-07-01',valuationEvidence:'Synthetic notional-leg PV',
   termsEvidence:'Synthetic vanilla swap confirmation'}
 ];
 return {...credit,irDerivativeTerms,irMarketPositions,irMarketControls,equityPositions,equityControls,cvaControls,cvaCounterparties,cvaMaturity,ccrControls,ccrSets,ccrTrades,creditControls:controls,fxControls:{rowCount:1,cutoffEvidence:'Treasury cutoff',
  unsupported:'NONE',scopeEvidence:'Treasury inventory',reconciliationEvidence:'Treasury control'},
  positions:[{id:'FX-1',currency:'USD',type:'ASSET',quantity:1000000,unit:'USD',evidence:'Synthetic Treasury extract'}],
  opControls:{standaloneBucket1:'YES',noScopeAdjustments:'YES',evidence:'Synthetic scope and group review'},
  finance:[2027,2026,2025].map(year=>({yearEnd:year+'-03-31',scope:'SOLO',interestIncome:50,interestExpense:20,
   interestAssets:1000,dividendIncome:1,feeIncome:5,feeExpense:3,otherIncome:2,otherExpense:4,
   tradingPnl:year===2026?-2:2,bankingPnl:-1,mappingEvidence:'Synthetic schedule mapping',reconciliationEvidence:'Synthetic finance control'})),
  benchmarks:[{currency:'USD',rate:80,unit:'USD',date:credit.asOf,evidence:'Synthetic benchmark'}],options:[]};
}

export function calculateAprilModules(data) {
 const credit=calculateCredit2027({...data,controls:data.creditControls});
 const fx=calculateFx2027({...data,controls:data.fxControls});
 return {credit,fx};
}

export function calculateAprilV2(data) {
 const {credit,fx}=calculateAprilModules(data);
 const fxCharge=fx.result?.capitalCharge??null;
 const fxRwa=fxCharge===null?null:fxCharge*12.5;
 const rows=[
  {id:'credit',label:'Covered credit RWA',rwa:credit.creditRwa,rule:credit.rule.source},
  {id:'fx',label:'FX market RWA',rwa:Number.isFinite(fxRwa)?fxRwa:null,
   capitalCharge:fxCharge,multiplier:12.5,clause:'39–40',rule:fx.rule.source}
 ];
 const available=rows.every(row=>row.rwa!==null);
 const subtotal=available?rows.reduce((sum,row)=>sum+row.rwa,0):null;
 return {credit,fx,bridge:{rows,coveredSubtotal:Number.isFinite(subtotal)?subtotal:null,totalRwa:null,
  pending:['Remaining credit and CRM treatments','Counterparty credit risk','CVA','Interest-rate market risk',
   'Equity market risk','Operational risk']}};
}

export function calculateAprilV3(data) {
 const {credit,fx,bridge}=calculateAprilV2(data);
 const operational=calculateOperationalRisk(data);
 bridge.pending=bridge.pending.filter(item=>item!=='Operational risk');
 bridge.rows.push({id:'operational',label:'Operational risk RWA',rwa:operational.result?.rwa??null,
  capitalCharge:operational.result?.capitalCharge??null,multiplier:12.5,rule:operational.rule.source});
 bridge.coveredSubtotal=bridge.coveredSubtotal===null||!operational.result?null:bridge.coveredSubtotal+operational.result.rwa;
 return {credit,fx,operational,bridge};
}

export function calculateAprilV4(data) {
 const {credit,fx,operational,bridge}=calculateAprilV3(data);
 const ccr=calculateCcr(data,credit);
 bridge.pending=bridge.pending.filter(item=>item!=='Counterparty credit risk');
 bridge.rows.push({id:'ccr',label:'Covered counterparty credit RWA',rwa:ccr.rwa,rule:ccr.rule.source});
 bridge.coveredSubtotal=bridge.coveredSubtotal===null||ccr.rwa===null?null:bridge.coveredSubtotal+ccr.rwa;
 return {credit,fx,operational,ccr,bridge};
}

export function calculateAprilV5(data) {
 const {credit,fx,operational,ccr,bridge}=calculateAprilV4(data);
 const cva=calculateCva(data,ccr);
 bridge.pending=bridge.pending.filter(item=>item!=='CVA');
 bridge.rows.push({id:'cva',label:'Covered CVA risk RWA',rwa:cva.result?.rwa??null,
  capitalCharge:cva.result?.capitalCharge??null,multiplier:12.5,rule:cva.rule.source});
 bridge.coveredSubtotal=bridge.coveredSubtotal===null||!cva.result?null:bridge.coveredSubtotal+cva.result.rwa;
 return {credit,fx,operational,ccr,cva,bridge};
}

export function calculateAprilV6(data) {
 const previous=calculateAprilV5(data);
 const equity=calculateEquity(data);
 return {...previous,equity};
}

export function calculateAprilV7(data) {
 return {...calculateAprilV6(data),irMarket:calculateIrMarket(data)};
}

export function calculateApril(data) {
 const previous=calculateAprilV6(data);
 const irMarket=calculateIrMarket(data,true);
 if(previous.ccr.rwa===null){
  irMarket.questions.push({field:'irInventory',row:null,question:'Resolve the linked treasury trade reconciliation and evidence first.'});
  irMarket.specificCharge=irMarket.generalCharge=null;
 }
 return {...previous,irMarket};
}

export function csvTemplate(group,data) {
 const keys=inputs[group].split(' ');
 const rows=single.has(group)?[data[group]]:data[group];
 const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
 return [keys.join(','),...(rows??[]).map(row=>keys.map(key=>quote(row?.[key])).join(','))].join('\r\n')+'\r\n';
}

export function readUpload(group,source) {
 const rows=[];
 const pattern=/"(?:[^"]|"")*"|[^",\r\n]+|,|\r\n|\r|\n|"/gy;
 let row=[], cell='', pending=false, offset=0;
 source=source.replace(/^\uFEFF/,'');
 for (const match of source.matchAll(pattern)) {
  const token=match[0];
  offset+=token.length;
  if (token===',') {row.push(cell);cell='';pending=false;}
  else if (/^[\r\n]/.test(token)) {rows.push([...row,cell]);row=[];cell='';pending=false;}
  else {
   if (pending || token==='"') throw Error('Malformed CSV field.');
   cell=token.startsWith('"')?token.slice(1,-1).replaceAll('""','"'):token;
   pending=true;
  }
 }
 if (offset!==source.length) throw Error('Malformed CSV record.');
 if (row.length||pending) rows.push([...row,cell]);
 const [columns,...records]=rows.filter(cells=>cells.some(value=>value.trim()!==''));
 const keys=inputs[group].split(' ');
 if (!columns||columns.length!==keys.length||new Set(columns).size!==columns.length||
     columns.some(key=>!keys.includes(key))) throw Error('Use the column headers in the downloaded template.');
 if (records.some(cells=>cells.length!==columns.length)) throw Error('A record has the wrong number of columns.');
 const parsed=records.map(cells=>Object.fromEntries(columns.map((key,i)=>[
  key,key==='loanOrdinal'&&cells[i]!==''?Number(cells[i]):cells[i]
 ])));
 if (!single.has(group)) return parsed;
 if (parsed.length!==1) throw Error('Upload exactly one control row.');
 return parsed[0];
}
