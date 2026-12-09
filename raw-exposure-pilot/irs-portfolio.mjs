import {calculateSet,setFields} from './irs-set.mjs';

export const portfolioFields={
 nettingSets:setFields.nettingSet,
 marginSets:[...setFields.marginSet,'refundableAsset'],
 marginLedger:['setId','asOf','receivedCashAsset','postedReceivable','account','source','grossPresentation']
};
const sum=(rows,fn)=>rows.reduce((a,x)=>a+fn(x),0);
const n=x=>x==null||String(x).trim()===''?NaN:Number(x);
const near=(a,b)=>Math.abs(a-b)<1e-7;
const present=x=>typeof x==='string'&&x.trim()!=='';

export function validatePortfolio(d,block,ask){
 const trades=d.derivatives||[], legal=d.nettingSets||[], margins=d.marginSets||[], ledger=d.marginLedger||[];
 const workings=[], mapped=new Set(), identified=new Set(), agreements=new Set(), nettedBorrowers=new Set();
 let ready=true, leverageReady=true;
 const reject=(...args)=>{ready=false;block(...args);};
 const ledgerIssue=(index,message)=>{
  leverageReady=false;
  ask('marginLedger',index,'source',message,'Leverage and disclosure');
 };
 if(d.finance.derivativeScope!=='CEM_IRS_PORTFOLIO'||!legal.length||!trades.length)
  reject('nettingSets','id','Supply the complete swap inventory, set register and CEM_IRS_PORTFOLIO approval.');
 for(const [key,field] of [['derivativeNotional','notional'],['derivativeMtm','mtm']])
  if(!near(n(d.controls[key]),sum(trades,t=>n(t[field]))))
   reject('controls',key,'Reconcile the independent portfolio '+field+' control to all swaps in ₹ crore.');
 const ids=trades.map(t=>t.id);
 if(ids.some(x=>!present(x))||new Set(ids).size!==ids.length)
  reject('derivatives','id','Supply one unique trade ID per source trade.');
 for(const [i,set] of legal.entries()){
  const pair=[set.trade1,set.trade2],indices=pair.map(id=>ids.indexOf(id));
  if(!present(set.id)||identified.has(set.id)||indices.includes(-1)||pair[0]===pair[1]||pair.some(id=>mapped.has(id))||
    (set.mode!=='GROSS'&&(agreements.has(set.agreement)||nettedBorrowers.has(set.borrower)))){
   reject('nettingSets','id','Correct the unique set ID, agreement and exclusive trade membership. This pilot supports one legally recognised set per counterparty. Review '+set.id+'.',i);
   continue;
  }
  // Assign inventory ownership even when a set later fails validation.
  identified.add(set.id);
  pair.forEach(id=>mapped.add(id));
  if(set.mode!=='GROSS'){
   agreements.add(set.agreement);
   nettedBorrowers.add(set.borrower);
  }
  const matches=margins.map((row,j)=>({row,j})).filter(x=>x.row.setId===set.id);
  if(matches.length!==1){
   reject('marginSets','setId','Supply exactly one margin statement linked to '+set.id+'.');
   continue;
  }
  const [{row:margin,j:mi}]=matches;
  const rows=indices.map(j=>trades[j]);
  const ccr=calculateSet({...d,derivatives:rows,nettingSet:set,marginSet:margin,
   finance:{...d.finance,derivativeScope:'CEM_TWO_SWAP'},
   controls:{derivativeNotional:sum(rows,t=>n(t.notional)),derivativeMtm:sum(rows,t=>n(t.mtm))}},
   (section,field,message,index)=>{
    const scope={nettingSet:['nettingSets',i],marginSet:['marginSets',mi],derivatives:['derivatives',indices[index??0]],finance:['finance',null]};
    const [group,row]=scope[section]??[section,null];
    reject(group,field,set.id+' · '+message,row);
   },{allowPosted:true});
  if(!ccr)continue;
  workings.push(ccr);
  const entries=ledger.map((row,j)=>({row,j})).filter(x=>x.row.setId===set.id);
  if(entries.length!==1){
   ledgerIssue(null,'Supply exactly one GL margin record for '+set.id+' with the received cash asset and posted receivable.');
   continue;
  }
  const [{row,j}]=entries;
  if(row.asOf!==d.asOf||!near(n(row.receivedCashAsset),ccr.cashAsset)||!near(n(row.postedReceivable),ccr.postedCash)||
     !present(row.account)||!present(row.source)||row.grossPresentation!=='YES')
   ledgerIssue(j,set.id+' · Reconcile the posted receivable and received cash to the same-date GL, separate from gross derivative carrying amounts. Supply the source and account.');
 }
 for(const id of ids)if(!mapped.has(id))reject('nettingSets','trade1','Assign '+id+' to exactly one reviewed set.');
 for(const [i,row] of margins.entries())if(!identified.has(row.setId))
  reject('marginSets','setId','Correct the margin record linked to unknown set '+row.setId+'.',i);
 for(const [i,row] of ledger.entries())if(!identified.has(row.setId))
  ledgerIssue(i,'Correct the GL record linked to unknown set '+row.setId+'.');
 const sets=workings.map(x=>({...x.set,defaultRwa:x.defaultRwa,leverageExposure:x.leverageExposure,postedReceivableRwa:x.postedCash*x.riskWeight/100}));
 if(!ready)return {ready,sets,working:workings.flatMap(x=>x.working)};
 const counterparties=[...new Set(sets.map(x=>x.borrower))].map(borrower=>{
  const scoped=workings.filter(x=>x.set.borrower===borrower), legs=scoped.flatMap(x=>x.working);
  const maturity=sum(legs,x=>x.notional*x.maturity)/sum(legs,x=>x.notional);
  const weight=scoped[0].set.weight;
  const exposure=sum(scoped,x=>x.set.eadBefore);
  const discount=-Math.expm1(-.05*maturity)/(.05*maturity);
  return {borrower,maturity,weight,exposure,discount,weighted:weight*maturity*exposure*discount};
 });
 const cvaCharge=2.33*Math.sqrt(.25*sum(counterparties,x=>x.weighted)**2+.75*sum(counterparties,x=>x.weighted**2));
 const set={mode:'PORTFOLIO'};
 for(const key of ['grossRc','netRc','rc','grossPfe','pfe','collateral','incurredCvaLoss','eadBefore','eadDefault'])
  set[key]=sum(sets,x=>x[key]);
 return {ready,leverageReady,sets,set,counterparties,working:workings.flatMap(x=>x.working),cvaCharge,cvaRwa:cvaCharge/.09,
  defaultRwa:sum(sets,x=>x.defaultRwa),postedReceivableRwa:sum(sets,x=>x.postedReceivableRwa),
  leverageExposure:sum(workings,x=>x.leverageExposure),glDerivative:sum(workings,x=>x.glDerivative),
  cashAsset:sum(workings,x=>x.cashAsset),postedReceivable:sum(workings,x=>x.postedCash),
  reference:'RBI ¶85(2)–(3), ¶87(2), ¶157–165, ¶267. The separately refundable posted cash asset receives counterparty risk weight under the pilot’s approved accounting and credit treatment.'};
}
