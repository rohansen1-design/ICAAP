import {calculateCredit2027} from './regulatory-engine/credit-2027.mjs';
import {calculateFx2027} from './regulatory-engine/fx-2027.mjs';
import {creditPortfolio} from './credit-2027-samples/portfolio.mjs';

export const inputs = {
 facilities:'id borrowerId source classification currency status domesticScope drawn undrawn ratingStatus rating odrPct ratingEligibility ratingEvidence odrEvidence ratingHistory historyEvidence withdrawalReason withdrawalReview ratingSubstitution systemExposure systemEvidence originationValue currentRealisableValue purchasePrice loanOrdinal qualifyingPurchase propertyEvidence commitmentType commitmentEvidence collateralId',
 collateral:'id type asOf currency amount eligibility evidence',
 creditControls:'asOf scope drawn undrawn evidence',
 positions:'id currency type quantity unit evidence certainCall likelyIrrecoverable entityId operation positionQuarter structuralStatus',
 benchmarks:'currency unit rate date evidence',
 fxControls:'rowCount cutoffEvidence unsupported scopeEvidence reconciliationEvidence optionMethod purchasedOnly optionCount optionInventoryEvidence',
 options:'id currency quoteCurrency direction side style quantity strike maturity evidence hedgeStatus marketValueInrCrore valuationDate valuationEvidence hedgeId hedgeEvidence forwardRate forwardDate forwardEvidence forwardUnavailable'
};
export const single = new Set(['creditControls','fxControls']);

export function aprilDemo() {
 const {controls,...credit}=creditPortfolio();
 return {...credit,creditControls:controls,fxControls:{rowCount:1,cutoffEvidence:'Treasury cutoff',
  unsupported:'NONE',scopeEvidence:'Treasury inventory',reconciliationEvidence:'Treasury control'},
  positions:[{id:'FX-1',currency:'USD',type:'ASSET',quantity:1000000,unit:'USD',evidence:'Synthetic Treasury extract'}],
  benchmarks:[{currency:'USD',rate:80,unit:'USD',date:credit.asOf,evidence:'Synthetic benchmark'}],options:[]};
}

export function calculateApril(data) {
 const credit=calculateCredit2027({...data,controls:data.creditControls});
 const fx=calculateFx2027({...data,controls:data.fxControls});
 return {credit,fx};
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
