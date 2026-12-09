import {ccrMarket} from './ccr.mjs';

const n=x=>x==null||String(x).trim()===''?NaN:Number(x);
const present=x=>typeof x==='string'&&x.trim()!=='';
const sum=(rows,fn)=>rows.reduce((a,x)=>a+fn(x),0);
const yes=(row,keys)=>keys.every(k=>row[k]==='YES');

export const setFields={
 nettingSet:['id','borrower','mode','trade1','trade2','agreement','opinion','closeoutSingle','allJurisdictions','ongoingReview','noWalkaway'],
 marginSet:['setId','asOf','posted','received','currency','settlementEvidence','statement','enforceableLien','dailyExchange','unsegregated','sameAgreement','threshold','minimumTransfer']
};

export function calculateSet(d,block,{allowPosted=false}={}){
 const rows=d.derivatives||[], legal=d.nettingSet||{}, margin=d.marginSet||{};
 let failed=false;
 const reject=(...args)=>{failed=true;block(...args);};
 const [a,b]=rows;
 const netted=['NETTED','MARGINED','POSTED'].includes(legal.mode), margined=legal.mode==='MARGINED', posted=allowPosted&&legal.mode==='POSTED';
 if(rows.length!==2||!a?.id||!b?.id||a.id===b.id||!a.borrower||a.borrower!==b.borrower||d.finance.derivativeScope!=='CEM_TWO_SWAP'){
  reject('derivatives','id','Supply exactly two uniquely identified INR swaps with the same rated counterparty and select CEM_TWO_SWAP.');
  return null;
 }
 if(!present(legal.id)||!(['GROSS','NETTED','MARGINED'].includes(legal.mode)||posted)||legal.borrower!==a.borrower||
    ![legal.trade1,legal.trade2].includes(a.id)||![legal.trade1,legal.trade2].includes(b.id)||!present(legal.opinion)||
    (netted&&(!present(legal.agreement)||!yes(legal,['closeoutSingle','allJurisdictions','ongoingReview','noWalkaway']))))
  reject('nettingSet','opinion','Supply the Legal opinion linked to both trade IDs and the counterparty. For net treatment, supply the agreement and confirm single close-out obligation, enforceability in all relevant jurisdictions, ongoing legal review and no walkaway clause.');
 const amount=n(margin.received), signedMtm=sum(rows,t=>n(t.mtm));
 const postedAmount=n(margin.posted);
 const eligibleCash=margin.currency==='INR'&&n(margin.threshold)===0&&n(margin.minimumTransfer)===0&&present(margin.settlementEvidence)&&
  yes(margin,['enforceableLien','dailyExchange','unsegregated','sameAgreement']);
 const settled=posted?amount===0&&postedAmount>0&&Math.abs(postedAmount+signedMtm)<1e-7&&eligibleCash&&margin.refundableAsset==='YES':
  postedAmount===0&&(margined?amount>0&&Math.abs(amount-signedMtm)<1e-7&&eligibleCash:amount===0);
 if(!present(margin.setId)||margin.setId!==legal.id||margin.asOf!==d.asOf||!present(margin.statement)||!settled)
  reject('marginSet','statement','Supply the same-date margin statement linked to the set. For cash margin, reconcile the direction and full amount to net MTM. Supply INR daily settlement evidence, zero threshold and minimum transfer, unrestricted use and coverage by the same agreement. For posted margin, confirm a separate refundable receivable. Enter explicit zeros for amounts with no exchange.');
 for(const [key,field] of [['derivativeNotional','notional'],['derivativeMtm','mtm']])
  if(!Number.isFinite(n(d.controls[key]))||!Number.isFinite(sum(rows,t=>n(t[field])))||Math.abs(n(d.controls[key])-sum(rows,t=>n(t[field])))>1e-7)
   reject('controls',key,'Reconcile the independent treasury control to both trades for '+field+' in ₹ crore.');
 const checks=rows.map((t,i)=>{
  if(t.product!=='IRS_FIXED_FLOAT'||t.currency!=='INR'||t.maturity!=='2029-10-07')
   reject('derivatives','product','Supply a three-year INR fixed/floating swap for '+t.id+'.',i);
  // Reuse single-trade classification and CEM working. The set calculation below determines recognition.
  const ccr=ccrMarket({asOf:d.asOf,rows:[{...t,simpleGrossConfirmed:'YES'}],facilities:d.facilities,
   finance:{...d.finance,derivativeScope:'CEM_GROSS_UNHEDGED'},controls:{derivativeNotional:t.notional,derivativeMtm:t.mtm}});
  for(const q of ccr.issues)reject(q.id==='Scope'?'finance':'derivatives',q.field,t.id+' · '+q.question,i);
  return ccr;
 });
 if(failed)return null;
 const working=checks.map((x,i)=>({...x.working[0],inputs:rows[i]}));
 const grossRc=sum(working,x=>x.rc), netRc=Math.max(0,signedMtm), grossPfe=sum(working,x=>x.pfe);
 if(netted&&grossRc<=0){
  reject('derivatives','mtm','Supply the verified valuations. This pilot requires a positive gross replacement cost for NGR.');
  return null;
 }
 const ngr=netted?netRc/grossRc:null, rc=netted?netRc:grossRc;
 const pfe=netted?grossPfe*(.4+.6*ngr):grossPfe;
 const collateral=margined?amount:0;
 const incurredCvaLoss=sum(working,x=>x.incurredCvaLoss);
 const eadBefore=Math.max(0,rc+pfe-collateral);
 const eadDefault=Math.max(0,eadBefore-incurredCvaLoss);
 const maturity=sum(working,x=>x.notional*x.maturity)/sum(working,x=>x.notional);
 const weight=checks[0].counterparties[0].weight;
 const discount=-Math.expm1(-.05*maturity)/(.05*maturity);
 const cvaCharge=2.33*weight*maturity*eadBefore*discount;
 return {working,reference:'RBI ¶85(2)–(3), ¶87(2), ¶157–165 and ¶267: bilateral CEM, same-currency cash and unhedged CVA',
  defaultRwa:eadDefault*working[0].riskWeight/100,cvaCharge,cvaRwa:cvaCharge/.09,
  set:{id:legal.id,borrower:legal.borrower,mode:legal.mode,posted:posted?postedAmount:0,grossRc,netRc,grossPfe,ngr,rc,pfe,collateral,incurredCvaLoss,eadBefore,eadDefault,maturity,weight,discount},
  leverageExposure:Math.max(0,rc-collateral)+pfe,
  glDerivative:sum(working,x=>Math.max(0,x.mtm-x.incurredCvaLoss)),cashAsset:collateral,postedCash:posted?postedAmount:0,riskWeight:working[0].riskWeight};
}
