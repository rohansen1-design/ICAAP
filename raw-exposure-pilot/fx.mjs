export const fxFields=['id','currency','side','amountMillions','inrRate','asOf','rateEvidence'];
const parse=value=>value!==''&&value!=null&&String(value).trim()!==''?Number(value):NaN;
const text=value=>String(value??'').trim();
export function fxMarket({rows,finance,controls,asOf}){
 const issues=[],working=[],currencies=new Map(),seen=new Set(),gross={ASSET:0,LIABILITY:0};
 const ask=(id,field,question)=>issues.push({id,field,question,kind:'Treasury data or regulatory evidence',blocking:true});
 const scope=text(finance.treasuryScope).toUpperCase();
 if(scope==='NONE'){
  if(rows.length)ask('Scope','treasuryScope','Treasury rows were supplied. Review scope rather than treating market risk as zero.');
  return {issues,working,positions:[],rwa:issues.length?null:0,charge:issues.length?null:0};
 }
 if(scope!=='FX_SPOT_ONLY'){
  ask('Scope','treasuryScope','Choose FX_SPOT_ONLY for the supported spot perimeter or NONE when no treasury charge applies. Other active treasury products require separate engines.');
  return {issues,working,positions:[],rwa:null,charge:null};
 }
 if(!rows.length)ask('Treasury','treasury','Import spot asset and liability records from Treasury.');
 if(text(finance.fxPerimeterConfirmed).toUpperCase()!=='YES')ask('Scope','fxPerimeterConfirmed','Confirm no forwards, unsettled trades, swaps, options, gold, structural exclusions or other omitted market/CCR/CVA risks. Confirm related credit exposures are accounted for separately.');
 const limit=parse(finance.fxNoopLimit);
 if(!Number.isFinite(limit)||limit<0||!text(finance.fxLimitEvidence))ask('Scope','fxNoopLimit','Provide approved NOOP limit in ₹ crore and approval reference. Zero requires evidence too.');
 for(const row of rows){
  const id=text(row.id),ccy=text(row.currency).toUpperCase(),side=text(row.side).toUpperCase(),value=parse(row.amountMillions),rate=parse(row.inrRate);
  const initial=issues.length;
  if(!id||seen.has(id))ask(id||'Treasury','id','Use unique, nonblank treasury position IDs.');
  seen.add(id);
  if(!/^[A-Z]{3}$/.test(ccy)||['INR','XAU','XXX'].includes(ccy))ask(id,'currency','Provide a foreign ISO currency; INR and gold are outside this spot file.');
  if(!['ASSET','LIABILITY'].includes(side))ask(id,'side','Classify the position as ASSET or LIABILITY.');
  if(!Number.isFinite(value)||value<0)ask(id,'amountMillions','Provide the positive currency amount including accrued interest, in foreign currency millions.');
  if(!Number.isFinite(rate)||rate<=0||!text(row.rateEvidence)||row.asOf!==asOf)ask(id,'inrRate','Provide a positive INR per currency unit spot rate at the assessment date and a benchmark source reference.');
  const prior=currencies.get(ccy);
  if(prior&&prior.rate!==rate)ask(id,'inrRate','A currency must use one closing benchmark rate.');
  if(issues.length!==initial)continue;
  const converted=value*rate/10, signed=side==='ASSET'?converted:-converted;
  gross[side]+=converted;
  currencies.set(ccy,{currency:ccy,rate,net:(prior?.net||0)+signed});
  working.push({id,currency:ccy,side,foreignMillions:value,rate,inrCrore:converted,signed,evidence:row.rateEvidence});
 }
 for(const [key,side] of [['fxAssetTotal','ASSET'],['fxLiabilityTotal','LIABILITY']]){
  const expected=parse(controls[key]);
  if(!Number.isFinite(expected)||expected<0||Math.abs(expected-gross[side])>1e-6)ask('Reconciliation',key,'Enter the independently reconciled treasury '+side.toLowerCase()+' total in ₹ crore and resolve differences.');
 }
 const positions=[...currencies.values()],long=positions.reduce((s,x)=>s+Math.max(x.net,0),0),short=positions.reduce((s,x)=>s+Math.max(-x.net,0),0);
 const actual=Math.max(long,short),rwa=issues.length?null:Math.max(limit,actual);
 return {issues,working,positions,gross,long,short,actual,limit,rwa,charge:rwa===null?null:rwa*.09,reference:'RBI 151MD ¶199 and FMRD Risk Management and Inter-Bank Dealings Annex I; October 2026 spot-only regime'};
}
