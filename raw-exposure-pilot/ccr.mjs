export const derivativeFields=['id','borrower','product','currency','maturity','notional','mtm','valuationDate','valuationEvidence','cvaLoss','adjustmentEvidence','simpleGrossConfirmed'];
const bands=[[.0025,.005,.015],[.01,.05,.075]];
const grades={AAA:[20,.007],AA:[30,.007],A:[50,.008],BBB:[100,.01],BB:[150,.02],B:[150,.03],CCC:[150,.10]};
const n=x=>x==null||String(x).trim()===''?NaN:Number(x);
const up=x=>String(x??'').trim().toUpperCase();
const time=x=>/^\d{4}-\d\d-\d\d$/.test(x??'')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x?Date.parse(x):NaN;
const period=864e5;
function anniversary(start,years){
 const d=new Date(start),m=d.getUTCMonth(),day=d.getUTCDate();
 d.setUTCDate(1);d.setUTCFullYear(d.getUTCFullYear()+years);
 const last=new Date(Date.UTC(d.getUTCFullYear(),m+1,0)).getUTCDate();
 d.setUTCDate(Math.min(day,last));return +d;
}
export function ccrMarket({asOf,rows,facilities,finance,controls}){
 const issues=[],working=[],counterparties=[];
 const ask=(id,field,question)=>issues.push({id,field,question,kind:'CCR/CVA evidence',blocking:true});
 const out={issues,working,counterparties,defaultRwa:null,cvaCharge:null,cvaRwa:null,reference:'RBI 151MD ¶85(2) Table 16 and ¶85(3) Table 17.1, October 2026 CEM and unhedged portfolio CVA'};
 const mode=up(finance.derivativeScope);
 if(!rows.length&&mode==='NONE')return {...out,defaultRwa:0,cvaCharge:0,cvaRwa:0};
 if(mode!=='CEM_GROSS_UNHEDGED'){ask('Scope','derivativeScope','Select NONE or CEM_GROSS_UNHEDGED with documented eligibility. Other derivative treatments need the applicable engine.');return out;}
 if(!rows.length)ask('Derivatives','derivatives','Import the complete in-scope OTC trades.');
 if(!String(finance.derivativeScopeEvidence??'').trim())ask('Scope','derivativeScopeEvidence','Provide the approved gross OTC scope and CVA hedge inventory confirming no hedges.');
 if(asOf!=='2026-10-07')ask('Assessment','asOf','This CEM run requires the verified October 2026 reporting date.');
 for(const [field,source] of [['derivativeNotional','notional'],['derivativeMtm','mtm']]){
  const expected=n(controls[field]),actual=rows.reduce((s,t)=>s+n(t[source]),0);
  if(!Number.isFinite(expected)||!Number.isFinite(actual)||Math.abs(expected-actual)>1e-6)ask('Reconciliation',field,'Supply and reconcile the independently sourced '+source+' total in ₹ crore.');
 }
 const ids=new Set(),borrowers=new Map(),start=time(asOf);
 for(const t of rows){
  const before=issues.length,id=t.id||'Derivatives',p=up(t.product),mtm=n(t.mtm),notional=n(t.notional),loss=n(t.cvaLoss),expiry=time(t.maturity);
  if(!t.id||ids.has(t.id))ask(id,'id','Provide a unique trade ID.');ids.add(t.id);
  if(!['IRS_FIXED_FLOAT','FX_FORWARD'].includes(p))ask(id,'product','Use a supported plain-vanilla fixed/floating IRS or FX forward. Other products require a separate treatment.');
  if(!/^[A-Z]{3}$/.test(up(t.currency)))ask(id,'currency','Provide the documented contract currency code (receive leg for an FX forward).');
  if(up(t.simpleGrossConfirmed)!=='YES')ask(id,'simpleGrossConfirmed','Confirm no recognised bilateral netting, margin or collateral; no principal multiple exchanges, leveraged terms, special resets or CVA hedges.');
  if(!Number.isFinite(notional)||notional<=0||!Number.isFinite(mtm)||t.valuationDate!==asOf||!String(t.valuationEvidence??'').trim())ask(id,'valuationEvidence','Provide positive effective notional, signed MTM in INR crore and a same-date valuation source.');
  if(!Number.isFinite(expiry)||expiry<=start)ask(id,'maturity','Supply contractual maturity strictly after the reporting date.');
  if(!Number.isFinite(loss)||loss<0||!String(t.adjustmentEvidence??'').trim())ask(id,'adjustmentEvidence','Provide incurred CVA adjustment certified for ¶85(2)(ii), including DVA treatment. Enter zero with supporting evidence if none.');
  const matches=facilities.filter(f=>f.borrower===t.borrower);
  const gradeKeys=[...new Set(matches.map(f=>up(f.rating).replace(/[+-]$/,'')))];
  const grade=gradeKeys.length===1?grades[gradeKeys[0]]:null;
  if(!t.borrower||!matches.length||!grade||matches.some(f=>!['CORPORATE','NBFC'].includes(up(f.class))||up(f.ratingStatus)!=='RATED'||!String(f.ratingEvidence??'').trim()||up(f.status)!=='PERFORMING'))ask(id,'borrower','Link to a performing domestic rated corporate/NBFC with a consistent eligible long-term rating and evidence.');
  if(before!==issues.length)continue;
  const band=expiry<=anniversary(start,1)?0:expiry<=anniversary(start,5)?1:2;
  const factor=bands[p==='IRS_FIXED_FLOAT'?0:1][band],rc=Math.max(0,mtm),pfe=notional*factor,eadBefore=rc+pfe;
  const eadDefault=Math.max(0,eadBefore-loss),maturity=(expiry-start)/(365*period);
  const row={id,borrower:t.borrower,product:p,notional,mtm,maturity,factor,rc,pfe,eadBefore,incurredCvaLoss:loss,eadDefault,riskWeight:grade[0],defaultRwa:eadDefault*grade[0]/100,inputs:t};
  // This pilot allows a single OTC trade per counterparty. Portfolio aggregation can contain multiple names.
  if(borrowers.has(t.borrower)){ask(id,'borrower','Multiple trades for one counterparty require set/adjustment aggregation beyond this pilot.');continue;}
  borrowers.set(t.borrower,row);
  const discount=-Math.expm1(-.05*maturity)/(.05*maturity),weighted=grade[1]*maturity*eadBefore*discount;
  working.push(row);counterparties.push({borrower:t.borrower,grade:gradeKeys[0],maturity,discount,eadBefore,discountedEad:eadBefore*discount,weight:grade[1],weighted});
 }
 if(issues.length)return out;
 const sum=counterparties.reduce((s,x)=>s+x.weighted,0);
 const squares=counterparties.reduce((s,x)=>s+x.weighted**2,0);
 const charge=2.33*Math.sqrt(.25*sum**2+.75*squares);
 return {...out,defaultRwa:working.reduce((s,x)=>s+x.defaultRwa,0),cvaCharge:charge,cvaRwa:charge/.09,formula:'2.33 × sqrt(0.25 × Σ(weighted input)² + 0.75 × Σ(weighted input²))'};
}
