import {reportingRegime} from './rule-applicability.mjs';

export const fxRule = Object.freeze({
 id:'RBI/DOR/2026-27/472', effective:'2027-04-01', clauses:'Chapter IV D, paragraphs 64–84',
 source:'https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13705'
});

const types = new Set(['ASSET','LIABILITY','RECEIVE','PAY','GUARANTEE','OTHER_PNL']);
const text = value => typeof value === 'string' && value.trim().length > 0;
const number = value => (typeof value === 'number' || text(value)) && Number.isFinite(Number(value));
const negative = new Set(['LIABILITY','PAY','GUARANTEE']);

export function calculateFx2027({asOf,scope,controls={},positions=[],benchmarks=[]}) {
 const questions = [];
 const ask = (field, question, row = null) => questions.push({field,question,row});
 if (reportingRegime(asOf).id !== 'APRIL_2027') ask('asOf','Use a valid reporting date on or after 1 April 2027.');
 if (!['SOLO','CONSOLIDATED'].includes(scope)) ask('scope','Select the regulatory reporting perimeter.');
 if (!text(controls.cutoffEvidence)) ask('cutoffEvidence','Supply the approved end-of-day policy and dated source extract references for this perimeter.');
 if (controls.unsupported !== 'NONE' || !text(controls.scopeEvidence)) {
  ask('scopeEvidence','Confirm from the reconciled inventory whether options, capital deductions, structural positions, consolidation proxies or optional future cash flows are present. These require additional treatment.');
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
 const seen = new Set();
 const totals = new Map();
 const workings = [];
 for (const row of positions) {
  const {id,currency,type,quantity,unit,evidence,certainCall,likelyIrrecoverable} = row;
  if (!text(id) || seen.has(id) || !types.has(type) || !number(quantity) ||
      (type !== 'OTHER_PNL' && Number(quantity) < 0) || !text(evidence) ||
      !/^[A-Z]{3}$/.test(currency)) {
   ask('positions','Provide unique source row ID, currency, position type, nominal amount and source evidence.',id);
   continue;
  }
  seen.add(id);
  if (type === 'GUARANTEE' && (![certainCall,likelyIrrecoverable].every(value=>['YES','NO'].includes(value)) || currency === 'XAU')) {
   ask('guarantee','Confirm whether the foreign-currency guarantee is certain to be called and likely irrecoverable.',id);
   continue;
  }
  const quote = currency === 'INR' ? {rate:1,unit:'INR',evidence:'Reporting currency'} : quotes.get(currency);
  if (!quote || unit !== quote.unit) {
   ask('benchmarks','Supply a matching authorised spot quote and align the nominal unit with the quote unit.',id);
   continue;
  }
  const nominal = Number(quantity) * (negative.has(type) ? -1 : 1);
  const included = currency !== 'INR' && (type !== 'GUARANTEE' || (certainCall === 'YES' && likelyIrrecoverable === 'YES'));
  const inrCrore = included ? nominal * Number(quote.rate) / 1e7 : 0;
  if (!Number.isFinite(inrCrore)) {
   ask('quantity','Supply a nominal amount and spot rate within the supported numeric range.',id);
   continue;
  }
  totals.set(currency,(totals.get(currency) ?? 0)+inrCrore);
  workings.push({id,currency,type,unit,nominal,spotRate:Number(quote.rate),inrCrore,included,evidence,benchmark:quote.evidence});
 }
 if (!number(controls.rowCount) || Number(controls.rowCount) !== positions.length || !text(controls.reconciliationEvidence)) {
  ask('reconciliationEvidence','Supply the independent extract row count and reconciliation reference for the complete reporting perimeter.');
 }
 const currencies = [...totals].filter(([currency])=>!['INR','XAU'].includes(currency));
 const longs = currencies.reduce((sum,[,value])=>sum+Math.max(value,0),0);
 const shorts = currencies.reduce((sum,[,value])=>sum+Math.max(-value,0),0);
 const gold = Math.abs(totals.get('XAU') ?? 0);
 const nop = Math.max(longs,shorts)+gold;
 if (!Number.isFinite(nop)) ask('positions','Resolve an overflow in the aggregate translated positions.');
 const result = questions.length ? null : {longs,shorts,gold,nop,capitalCharge:nop*0.09,
  perCurrency:Object.fromEntries([...totals].filter(([currency])=>currency!=='INR'))};
 return {rule:fxRule,asOf,scope,questions,workings,result};
}
