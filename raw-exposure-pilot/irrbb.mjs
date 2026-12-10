export const irrbbFields={
 bankingBook:['id','currency','side','principal','maturityYears','rateType','couponPct','firstResetYears','evidence'],
 irrbbCurves:['currency','baseYieldPct','upBps','downBps','assetControl','liabilityControl','curveEvidence','ledgerEvidence'],
 irrbbPolicy:['scopeEvidence','scenarioApproval','modelApproval','frequency','nmdTreatment','prepaymentTreatment']
};
const n=x=>x==null||String(x).trim()===''?NaN:Number(x);
const has=x=>typeof x==='string'&&x.trim()!=='';
const sum=(a,fn)=>a.reduce((s,x)=>s+fn(x),0);
const near=(a,b)=>Math.abs(a-b)<1e-7;

export function projectIrrbb(row,base,shock){
 const shift=typeof shock==='function'?shock:()=>shock;
 const principal=n(row.principal),maturity=n(row.maturityYears);
 const sign=row.side==='ASSET'?1:-1, coupon=n(row.couponPct)/100;
 const reset=row.rateType==='FIXED'?Infinity:n(row.firstResetYears);
 const cashflows=Array.from({length:maturity},(_,i)=>{
  const year=i+1, fraction=Math.min(1,Math.max(0,year-reset));
  const interest=sign*principal*(coupon+(fraction?shift(reset):0)*fraction);
  const redemption=year===maturity?principal*sign:0;
  return {year,interest,redemption,pv:(interest+redemption)/(1+base+shift(year))**year};
 });
 return {id:row.id,nii:cashflows[0].interest,eve:sum(cashflows,x=>x.pv),cashflows};
}

export function calculateIrrbb(input){
 const {bankingBook:rows=[],irrbbCurves:curves=[],irrbbPolicy:policy={}}=input;
 const active=input.irrbbScope==='PARALLEL_PILOT'||input.irrbbPolicy!==undefined||rows.length>0||curves.length>0;
 if(!active)return {active:false,ready:false,questions:[],results:[]};
 const questions=[],seen=new Set(),currencies=new Set();
 const ask=(section,row,field,message)=>questions.push({section,row,field,message,effect:'IRRBB and DF-9'});
 if(!rows.length)ask('bankingBook',null,'id','Import the reconciled banking-book position extract.');
 if(!curves.length)ask('irrbbCurves',null,'currency','Import a curve and independent asset and liability control for each currency.');
 for(const field of irrbbFields.irrbbPolicy.filter(k=>!['nmdTreatment','prepaymentTreatment'].includes(k)))
  if(!has(policy[field]))ask('irrbbPolicy',null,field,'Supply the IRRBB '+field+' from the ALM or governance evidence.');
 if(policy.nmdTreatment!=='EXCLUDED_NONE'||policy.prepaymentTreatment!=='EXCLUDED_NONE')
  ask('irrbbPolicy',null,'nmdTreatment','Confirm no non-maturity deposits and no prepayment features in the reconciled pilot perimeter. Behavioural modelling requires a separate method.');
 for(const [i,row] of rows.entries()){
  if(!has(row.id)||seen.has(row.id))ask('bankingBook',i,'id','Provide a unique position ID.');
  seen.add(row.id);
  if(!/^[A-Z]{3}$/.test(row.currency)||!['ASSET','LIABILITY'].includes(row.side))
   ask('bankingBook',i,'currency','Confirm ISO currency and asset or liability classification for '+row.id+'.');
  if(!(n(row.principal)>0&&Number.isFinite(n(row.principal)))||!Number.isInteger(n(row.maturityYears))||n(row.maturityYears)<1||n(row.maturityYears)>30)
   ask('bankingBook',i,'principal','Supply positive principal in local currency crore and whole-year bullet maturity (1–30 years) for '+row.id+'.');
  if(!(n(row.couponPct)>=0&&n(row.couponPct)<=50)||!['FIXED','FLOAT'].includes(row.rateType)||
    (row.rateType==='FLOAT'&&!(n(row.firstResetYears)>=0&&n(row.firstResetYears)<=1)))
   ask('bankingBook',i,'couponPct','Supply the coupon, rate type and, for a floater, time to first reset between 0 and 1 years for '+row.id+'.');
  if(!has(row.evidence))ask('bankingBook',i,'evidence','Provide a source record or contractual evidence for '+row.id+'.');
 }
 const results=[];
 for(const [i,curve] of curves.entries()){
  const start=questions.length,ccy=curve.currency,positions=rows.filter(x=>x.currency===ccy);
  const base=n(curve.baseYieldPct)/100,up=n(curve.upBps)/10000,down=n(curve.downBps)/10000;
  if(!/^[A-Z]{3}$/.test(ccy)||currencies.has(ccy)||!positions.length)
   ask('irrbbCurves',i,'currency','Supply one curve per currency with matched banking-book positions.');
  currencies.add(ccy);
  if(!(base>=0&&base<=.50&&up>0&&up<=.1&&down<0&&down>=-.1&&base+down>-.99)||!has(curve.curveEvidence))
   ask('irrbbCurves',i,'curveEvidence','Supply the dated base yield and approved upward and downward parallel shocks for '+ccy+'.');
  const assets=sum(positions.filter(x=>x.side==='ASSET'),x=>n(x.principal)),liabilities=sum(positions.filter(x=>x.side==='LIABILITY'),x=>n(x.principal));
  if(!has(curve.ledgerEvidence)||!near(assets,n(curve.assetControl))||!near(liabilities,n(curve.liabilityControl)))
   ask('irrbbCurves',i,'ledgerEvidence','Reconcile '+ccy+' asset and liability principals separately to independent ALM or GL controls.');
  if(questions.length!==start||questions.length)continue;
  const scenario=shock=>{
   const working=positions.map(row=>projectIrrbb(row,base,shock));
   return {shockBps:shock*10000,nii:sum(working,x=>x.nii),eve:sum(working,x=>x.eve),working};
  };
  const baseCase=scenario(0);
  const compare=shock=>{
   const s=scenario(shock);
   return {...s,deltaNii:s.nii-baseCase.nii,deltaEve:s.eve-baseCase.eve};
  };
  results.push({currency:ccy,assets,liabilities,base:baseCase,up:compare(up),down:compare(down)});
 }
 for(const currency of new Set(rows.map(x=>x.currency)))
  if(!currencies.has(currency))ask('irrbbCurves',null,'currency','Supply the missing curve and principal controls for '+currency+'.');
 return {active:true,ready:questions.length===0,questions,results:questions.length?[]:results,
  reference:'Supplied RBI capital adequacy edition, ¶238 and DF-9. Illustrative parallel-shock method under recorded pilot approval, by currency.',
  method:'Annual bullet cash flows with flat annual effective yields. Fixed coupons are unchanged; floating coupons shift one-for-one after first reset. EVE runs off contractual cash flows. NII is first-year accrual with no replacement or growth. Cash flows are in local currency crore.'};
}
