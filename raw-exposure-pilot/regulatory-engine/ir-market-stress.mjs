import {projectIrrbb} from '../irrbb.mjs';

export const annexIrFields={
 annexIrControls:['shapes','parallelSeverities','curveConvention','approval']
};
const levels={BASELINE:250,MEDIUM:300,SEVERE:400};
const list=x=>String(x??'').split(',').map(y=>y.trim().toUpperCase());
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
export function annexCurveShift(shape,tenor,bps=0){
 if(shape==='PARALLEL_UP')return bps/10000;
 if(shape==='PARALLEL_DOWN')return -bps/10000;
 if(shape==='STEEPEN')return .01*Math.max(0,Math.min(1,(tenor-15/365)/(25-15/365)));
 return .025-.035*Math.max(0,Math.min(1,(tenor-1)/9));
}
const pv=(leg,shift)=>sum(leg.cashflows,([t,c])=>c/(1+leg.yieldRate+shift(t))**t);

export function calculateAnnexIr(input,r,irrbb){
 const c=input.annexIrControls;
 if(!c)return {active:false,ready:false,questions:[],scenarios:[]};
 const questions=[];
 const ask=(field,message)=>questions.push({section:'annexIrControls',row:null,field,message,effect:'Annex IV interest-rate stress'});
 const shapes=list(c.shapes),levelsSelected=list(c.parallelSeverities);
 const parallel=shapes.some(x=>x.startsWith('PARALLEL_'));
 if(shapes.some(x=>!['PARALLEL_UP','PARALLEL_DOWN','STEEPEN','INVERT'].includes(x))||new Set(shapes).size!==shapes.length||
  (parallel&&(levelsSelected.some(x=>!Object.hasOwn(levels,x))||new Set(levelsSelected).size!==levelsSelected.length)))
  ask('shapes','Select unique rate shapes and, for parallel shifts, Baseline, Medium or Severe.');
 const banking=irrbb.results.find(x=>x.currency==='INR');
 const irs=r.working.irs,forwards=r.working.forwards,e=r.working.eligibleCapital;
 const legs=irs.market?.legs??(irs.market?[irs.market]:[]);
 const trades=irs.ccr?.working??[];
 if(!irrbb.ready||!banking||!e?.ready||!r.readiness.capital||!legs.length||legs.length!==trades.length||!forwards.ready)
  ask('approval','Reconcile the INR banking cash flows, capital, IRS valuation legs and available forward data before running this stress.');
 if(c.curveConvention!=='LINEAR_FLAT_ENDS'||!String(c.approval??'').trim())
  ask('curveConvention','Approve the linear tenor convention, fixed foreign yields, trading proxy valuation, banking book cash flows and fixed-RWA sensitivity.');
 if(questions.length)return {active:true,ready:false,questions,scenarios:[]};
 const rows=input.bankingBook.filter(x=>x.currency==='INR'),curve=input.irrbbCurves.find(x=>x.currency==='INR');
 const scenarios=shapes.flatMap(shape=>shape.startsWith('PARALLEL_')?levelsSelected.map(k=>[shape,k,levels[k]]):[[shape,'',0]]).map(([shape,severity,bps])=>{
  const shift=t=>annexCurveShift(shape,t,bps);
  const bankingRows=rows.map(row=>{
   const before=banking.base.working.find(x=>x.id===row.id),after=projectIrrbb(row,Number(curve.baseYieldPct)/100,shift);
   return {id:row.id,deltaEve:after.eve-before.eve,deltaNii:after.nii-before.nii,cashflows:after.cashflows};
  });
  const swaps=legs.map((x,i)=>{
   const direction=Math.sign(x.floatingWeighted);
   const fixed=pv(x.fixed,shift),floating=pv(x.floating,shift);
   return {id:trades[i].id,openingProxy:x.proxyValue,stressedProxy:direction*(floating-fixed),pnl:direction*(floating-fixed)-x.proxyValue};
  });
  const fx=(forwards.valued??[]).map(x=>{
   const base=Number(input.forwardCurve.inrYieldPct)/100;
   const stressedInr=x.inrMillions/(1+base+shift(x.maturity))**x.maturity;
   return {id:x.id,openingProxy:x.mtm,stressedProxy:x.mtm+(stressedInr-x.inrPv)/10,pnl:(stressedInr-x.inrPv)/10};
  });
  const trading=[...swaps,...fx],pnl=sum(trading,x=>x.pnl);
  return {key:[shape,severity].filter(Boolean).join(' '),knots:[15/365,1,3,10,25].map(t=>({tenor:t,bps:10000*shift(t)})),
   deltaEve:sum(bankingRows,x=>x.deltaEve),deltaNii:sum(bankingRows,x=>x.deltaNii),bankingRows,trading,pnl,
   staticRwa:e.totalRwa,tradingOnlyCapitalRatio:100*(e.total+pnl)/e.totalRwa};
 });
 return {active:true,ready:true,questions,scenarios,method:'Annex IV ¶64(2). INR curve shifts only. Steepening anchors 0 bp at 15 days and +100 bp at 25 years. Inversion anchors +250 bp at one year and −100 bp at ten years. Both interpolate linearly with flat end shocks. Banking-book EVE and first-year NII are separate from trading P&L. Trading uses contractual-leg proxy repricing, with RWA fixed.'};
}
