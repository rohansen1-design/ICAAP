import {simplifiedFxOptions} from './fx-options-2027.mjs';
import {reportingRegime} from './rule-applicability.mjs';

export const fxRule = Object.freeze({
 id:'RBI/DOR/2026-27/472', effective:'2027-04-01', clauses:'Paragraphs 32–38 and 64–88',
 source:'https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13705'
});

const types = new Set(['ASSET','LIABILITY','RECEIVE','PAY','GUARANTEE','OTHER_PNL','OVERSEAS_CAPITAL','OVERSEAS_SURPLUS']);
const text = value => typeof value === 'string' && value.trim().length > 0;
const number = value => (typeof value === 'number' || text(value)) && Number.isFinite(Number(value));
const negative = new Set(['LIABILITY','PAY','GUARANTEE']);

const structuralTypes = new Set(['OVERSEAS_CAPITAL','OVERSEAS_SURPLUS']);
const overseasOperations = new Set(['BRANCH','SUBSIDIARY','ASSOCIATE','JOINT_VENTURE','IFSC_UNIT','SEZ_OFFSHORE_UNIT']);

function quarterEnd(asOf) {
 if (reportingRegime(asOf).id !== 'APRIL_2027') return null;
 const date = new Date(asOf);
 const year = date.getUTCFullYear();
 const nextQuarter = Math.floor(date.getUTCMonth()/3)*3+3;
 const currentEnd = new Date(Date.UTC(year,nextQuarter,0)).toISOString().slice(0,10);
 return asOf === currentEnd ? currentEnd :
  new Date(Date.UTC(year,nextQuarter-3,0)).toISOString().slice(0,10);
}

function structuralAdjustments({structural,eligible,asOf,scope,ask}) {
 const adjustments = [];
 for (const [currency, structuralInrCrore] of eligible) {
  const eligibleInrCrore = Math.max(0,structuralInrCrore);
  const review = structural?.currencies?.[currency];
  if (review?.election === 'INCLUDE_ALL' && text(review.decisionEvidence)) {
   adjustments.push({currency,eligibleInrCrore,exclusion:0,election:review.election,evidence:review.decisionEvidence});
   continue;
  }
  if (review?.election !== 'EXCLUDE_TO_CAP') {
   ask('structuralElection','Choose to include the full position or apply the supported structural exemption and provide the decision reference.',currency);
   continue;
  }
  const {quarter,capitalScope,cet1,totalRwa,capitalEvidence} = structural;
  const {fxRwa,rwaBasis,rwaEvidence,policyEvidence,decisionEvidence,minimumSixMonths,lifeConsistency} = review;
  if (!quarterEnd(asOf) || quarter !== quarterEnd(asOf) || capitalScope !== scope || !number(cet1) ||
      Number(cet1) < 0 || !number(totalRwa) || Number(totalRwa) <= 0 || !text(capitalEvidence)) {
   ask('structuralCapital','Provide quarter-end CET1 capital and total RWA, reconciled to the same reporting perimeter.',currency);
   continue;
  }
  if (!number(fxRwa) || Number(fxRwa) < 0 || Number(fxRwa) > Number(totalRwa) ||
      !['CREDIT_ONLY','ALL_EXCEPT_FX_MARKET'].includes(rwaBasis) || !text(rwaEvidence)) {
   ask('structuralRwa','Provide reconciled quarter-end RWA in this currency and confirm its regulatory basis.',currency);
   continue;
  }
  if (!text(policyEvidence) || !text(decisionEvidence) || minimumSixMonths !== 'YES' || lifeConsistency !== 'YES') {
   ask('structuralPolicy','Provide the policy and documented exclusion decision, including the six-month minimum and consistent treatment over the life of the item.',currency);
   continue;
  }
  const cet1Ratio = Number(cet1)/Number(totalRwa);
  const sensitivityCap = cet1Ratio*Number(fxRwa);
  if (!Number.isFinite(sensitivityCap)) {
   ask('structuralCapital','Resolve the numeric overflow in the structural sensitivity cap.',currency);
   continue;
  }
  adjustments.push({currency,eligibleInrCrore,election:review.election,quarter,cet1:Number(cet1),
   totalRwa:Number(totalRwa),cet1Ratio,fxRwa:Number(fxRwa),rwaBasis,sensitivityCap,
   exclusion:Math.min(eligibleInrCrore,sensitivityCap),capitalEvidence,rwaEvidence,policyEvidence,decisionEvidence});
 }
 return adjustments;
}

export function calculateFx2027({asOf,scope,controls={},positions=[],benchmarks=[],structural,options=[]}) {
 const questions = [];
 const ask = (field, question, row = null) => questions.push({field,question,row});
 if (reportingRegime(asOf).id !== 'APRIL_2027') ask('asOf','Use a valid reporting date on or after 1 April 2027.');
 if (!['SOLO','CONSOLIDATED'].includes(scope)) ask('scope','Select the regulatory reporting perimeter.');
 if (!text(controls.cutoffEvidence)) ask('cutoffEvidence','Supply the approved end-of-day policy and dated source extract references for this perimeter.');
 if (controls.unsupported !== 'NONE' || !text(controls.scopeEvidence)) {
  ask('scopeEvidence','Confirm from the reconciled inventory whether unsupported options, capital deductions, consolidation proxies or optional future cash flows are present. These require additional treatment.');
 }
 const quotes = new Map();
 for (const quote of benchmarks) {
  const {currency,rate,unit,date,evidence} = quote;
  if (quotes.has(currency) || !/^[A-Z]{3}$/.test(currency) || currency === 'INR' ||
      !number(rate) || Number(rate) <= 0 || !text(unit) || date !== asOf || !text(evidence)) {
   ask('benchmarks','Supply one dated, authorised spot benchmark and quote unit per currency or gold.',currency);
  }
  quotes.set(currency,quote);
 }
 const optionBook = simplifiedFxOptions({asOf,options,controls,positions,quotes,ask});
 const seen = new Set();
 const totals = new Map();
 const eligible = new Map();
 const workings = [];
 for (const row of positions) {
  const {id,currency,type,quantity,unit,evidence,certainCall,likelyIrrecoverable} = row;
  if (!text(id) || seen.has(id) || !types.has(type) || !number(quantity) ||
      (!['OTHER_PNL','OVERSEAS_SURPLUS'].includes(type) && Number(quantity) < 0) || !text(evidence) ||
      !/^[A-Z]{3}$/.test(currency)) {
   ask('positions','Provide unique source row ID, currency, position type, nominal amount and source evidence.',id);
   continue;
  }
  seen.add(id);
  if (type === 'GUARANTEE' && (![certainCall,likelyIrrecoverable].every(value=>['YES','NO'].includes(value)) || currency === 'XAU')) {
   ask('guarantee','Confirm whether the foreign-currency guarantee is certain to be called and likely irrecoverable.',id);
   continue;
  }
  const isStructural = structuralTypes.has(type);
  if (isStructural && (['INR','XAU'].includes(currency) || !overseasOperations.has(row.operation) ||
      !text(row.entityId) || !quarterEnd(asOf) || row.positionQuarter !== quarterEnd(asOf) ||
      !['NON_DEALING','NOT_ELIGIBLE'].includes(row.structuralStatus))) {
   ask('structuralPosition','Supply the overseas entity, operation type, latest quarter-end balance and documented structural eligibility status.',id);
   continue;
  }
  const quote = currency === 'INR' ? {rate:1,unit:'INR',evidence:'Reporting currency'} : quotes.get(currency);
  if (!quote || unit !== quote.unit) {
   ask('benchmarks','Supply a matching authorised spot quote and align the nominal unit with the quote unit.',id);
   continue;
  }
  const nominal = Number(quantity) * (negative.has(type) ? -1 : 1);
  const carvedOut = optionBook.carved.has(id);
  const included = !carvedOut && currency !== 'INR' && (type !== 'GUARANTEE' || (certainCall === 'YES' && likelyIrrecoverable === 'YES'));
  const inrCrore = included ? nominal * Number(quote.rate) / 1e7 : 0;
  if (!Number.isFinite(inrCrore)) {
   ask('quantity','Supply a nominal amount and spot rate within the supported numeric range.',id);
   continue;
  }
  totals.set(currency,(totals.get(currency) ?? 0)+inrCrore);
  if (isStructural && row.structuralStatus === 'NON_DEALING') {
   eligible.set(currency,(eligible.get(currency) ?? 0)+inrCrore);
  }
  workings.push({id,currency,type,unit,nominal,spotRate:Number(quote.rate),inrCrore,included,carvedOut,evidence,benchmark:quote.evidence,...(isStructural && {entityId:row.entityId,
   operation:row.operation,positionQuarter:row.positionQuarter,structuralStatus:row.structuralStatus})});
 }
 if (!number(controls.rowCount) || Number(controls.rowCount) !== positions.length || !text(controls.reconciliationEvidence)) {
  ask('reconciliationEvidence','Supply the independent extract row count and reconciliation reference for the complete reporting perimeter.');
 }
 if(controls.grossTranslatedValue!==undefined){
  const gross=workings.reduce((sum,row)=>sum+Math.abs(row.nominal*row.spotRate/1e7),0);
  if(!number(controls.grossTranslatedValue)||Number(controls.grossTranslatedValue)<0||!Number.isFinite(gross)||Math.abs(gross-Number(controls.grossTranslatedValue))>1e-7||!text(controls.grossTranslationEvidence))ask('grossTranslatedValue','Reconcile gross translated source positions before option carve-outs, guarantee filters and structural exclusions.');
 }
 const adjustments = structuralAdjustments({structural,eligible,asOf,scope,ask});
 for (const {currency,exclusion} of adjustments) totals.set(currency,totals.get(currency)-exclusion);
 if([...totals.values()].some(x=>!Number.isFinite(x)))ask('positions','Resolve nonfinite currency aggregation before NOOP calculation.');
 const currencies = [...totals].filter(([currency])=>!['INR','XAU'].includes(currency));
 const longs = currencies.reduce((sum,[,value])=>sum+Math.max(value,0),0);
 const shorts = currencies.reduce((sum,[,value])=>sum+Math.max(-value,0),0);
 const gold = Math.abs(totals.get('XAU') ?? 0);
 const nop = Math.max(longs,shorts)+gold;
 const optionsCharge = optionBook.workings.reduce((sum,row)=>sum+row.capitalCharge,0);
 const capitalCharge = nop*0.09+optionsCharge;
 if (!Number.isFinite(capitalCharge)) ask('positions','Resolve an overflow in the aggregate translated positions.');
 const result = questions.length ? null : {longs,shorts,gold,nop,nopCharge:nop*0.09,optionsCharge,capitalCharge,
  perCurrency:Object.fromEntries([...totals].filter(([currency])=>currency!=='INR'))};
 return {rule:fxRule,asOf,scope,questions,workings,structuralAdjustments:adjustments,optionWorkings:optionBook.workings,result};
}
