import {assessEquity,equityFields} from './regulatory-engine/equity-market.mjs';
import {assessEligibleCapital,projectEligibleCapital} from './regulatory-engine/eligible-capital.mjs';
import {calculate,version} from './engine.mjs';
import {capitalConservation} from './capital-buffer.mjs';
import {integrateIrs,irsFields} from './integrated-irs.mjs';
import {integrateForwards,withForwardMarket,forwardFields} from './integrated-forward.mjs';
export const integrationVersion='2.0-pilot.32';
const n=x=>x==null||String(x).trim()===''?NaN:Number(x);
const positive=x=>Number.isFinite(n(x))&&n(x)>0;
const nonnegative=x=>Number.isFinite(n(x))&&n(x)>=0;
const yes=x=>x==='YES';
const has=x=>typeof x==='string'&&x.trim()!=='';
const near=(a,b)=>Math.abs(a-b)<1e-7;
const sum=(rows,fn)=>rows.reduce((s,x)=>s+fn(x),0);
export const integrationFields={
 ...equityFields,
 ...irsFields,
 ...forwardFields,
 protection:['id','facilityId','amount','kind','currency','lienEnforceable','maturityMatched','evidence'],
 capital:['id','category','amount','qualifies','evidence'],
 positions:['id','currency','side','openingMillions','inrRate','asOf','rateEvidence','facilityId'],
 spotTrades:['id','positionId','side','amountMillions','settlementDate','settled','evidence'],
 balance:['glAssets','otherAssets','nonDsib','noOtherLeverageExposures','leverageEvidence','protectionControl','paidUpControl','reservesControl','deductionsControl','derivativeGlAsset','derivativeGlEvidence','marginCashAsset','marginCashEvidence']
};
export function runIntegrated(input){
 const d=structuredClone(input), questions=[],working={protection:[],capital:[],positions:[]};
 const ask=(section,row,field,message,effect)=>questions.push({section,row,field,message,effect});
 const tracked=['protection','capital','positions','spotTrades'];
 for(const group of tracked){
  const seen=new Set();
  for(const [index,row] of (d[group]||[]).entries()){
   if(!has(row.id)||seen.has(row.id))ask(group,index,'id','Provide a unique source record ID.',group);
   seen.add(row.id);
  }
 }
 const b=d.balance||{};
 for(const [i,r] of (d.capital||[]).entries()){
  if(!['COMMON_EQUITY','ELIGIBLE_RESERVE','GOODWILL'].includes(r.category))ask('capital',i,'category','Classify the source line. Only eligible common equity, eligible reserves and fully deducted goodwill are supported.','Eligible capital');
  if(!nonnegative(r.amount)||!yes(r.qualifies)||!has(r.evidence))ask('capital',i,'evidence','Confirm the applicable eligibility or full-deduction treatment, source amount and evidence.','Eligible capital');
  working.capital.push({...r,sign:r.category==='GOODWILL'?-1:1,reference:r.category==='GOODWILL'?'¶28 regulatory deductions':'¶12 eligible CET1 components'});
 }
 for(const k of ['COMMON_EQUITY','ELIGIBLE_RESERVE','GOODWILL'])if(!(d.capital||[]).some(x=>x.category===k))ask('capital',null,'category','Provide an explicit source line for '+k+' (zero if none).','Eligible capital');
 const capital={paidUp:sum(working.capital.filter(x=>x.category==='COMMON_EQUITY'),x=>n(x.amount)),eligibleReserves:sum(working.capital.filter(x=>x.category==='ELIGIBLE_RESERVE'),x=>n(x.amount)),deductions:sum(working.capital.filter(x=>x.category==='GOODWILL'),x=>n(x.amount))};
 for(const [k,a] of [['paidUpControl',capital.paidUp],['reservesControl',capital.eligibleReserves],['deductionsControl',capital.deductions]])if(!nonnegative(b[k])||!near(a,n(b[k])))ask('balance',null,k,'Reconcile the capital register to the independent GL control.','Eligible capital');
 const capitalBlocked=questions.some(x=>x.section==='capital'||x.effect==='Eligible capital');
 const cashMap=new Map();
 for(const [i,p] of (d.protection||[]).entries()){
  const candidates=d.facilities.filter(f=>f.id===p.facilityId);
  const f=candidates[0];
  if(candidates.length!==1||cashMap.has(p.facilityId)||f?.guaranteeId||d.facilities.some(x=>x.npaCollateralId===p.id))ask('protection',i,'facilityId','Link one deposit to one drawn facility with no competing guarantee or other collateral.','Credit RWA');
  if(p.kind!=='OWN_BANK_CASH_DEPOSIT'||!positive(p.amount)||p.currency!=='INR'||f?.currency!=='INR'||!yes(p.lienEnforceable)||!yes(p.maturityMatched)||!has(p.evidence)||n(f?.undrawn)!==0)ask('protection',i,'evidence','Provide the qualifying INR own-bank deposit, specific enforceable lien, matched maturity, value and evidence. Other forms or undrawn claims are outside scope.','Credit RWA');
  cashMap.set(p.facilityId,{...p,recognised:Math.min(n(f?.drawn),n(p.amount)),reference:'¶156, ¶160–162 and Table 27: eligible same-currency cash, zero haircut'});
 }
 if(!(d.protection||[]).length)ask('protection',null,'id','Load the collateral register for this integrated case.','Credit RWA');
 if(!nonnegative(b.protectionControl)||!near(n(b.protectionControl),sum(d.protection||[],p=>n(p.amount))))ask('balance',null,'protectionControl','Provide the independent face-value control for the cash deposit register.','Credit RWA');
 const cashBlocked=questions.some(x=>x.section==='protection'||x.effect==='Credit RWA');
 if(!cashBlocked)for(const p of cashMap.values())working.protection.push(p);
 const matched=new Set();
 for(const [i,t] of (d.spotTrades||[]).entries()){
  if((d.positions||[]).filter(p=>p.id===t.positionId).length!==1||!['BUY','SELL'].includes(t.side)||!positive(t.amountMillions)||t.settlementDate!==d.asOf||!yes(t.settled)||!has(t.evidence))ask('spotTrades',i,'evidence','Prove same-day completed settlement, buy/sell side, amount, and a unique linked position. Unsettled trades are not supported here.','FX and total RWA');
 }
 if(!(d.spotTrades||[]).length)ask('spotTrades',null,'id','Import the settled synthetic trade records.','FX and total RWA');
 const positions=(d.positions||[]).map((p,i)=>{
  const flows=(d.spotTrades||[]).filter(t=>t.positionId===p.id), net=sum(flows,t=>(t.side==='BUY'?1:-1)*n(t.amountMillions)), closing=n(p.openingMillions)+net;
  if(!nonnegative(p.openingMillions)||!Number.isFinite(closing)||closing<0||flows.length&&p.side!=='ASSET')ask('positions',i,'openingMillions','Reconcile opening and closing position. The pilot allocates settled trade flows to asset positions only.','FX and total RWA');
  if(p.side==='ASSET'){
   const f=d.facilities.find(x=>x.id===p.facilityId);
   if(!f||matched.has(p.facilityId)||p.currency!==f.currency||!near(n(f.drawn),closing*n(p.inrRate)/10))ask('positions',i,'facilityId','Link the closing foreign-currency asset to the matching facility and reconcile bank currency, INR closing balance and allocation.','FX and total RWA');
   matched.add(p.facilityId);
  }
  working.positions.push({position:p,openingMillions:n(p.openingMillions),flows,net,closingMillions:closing});
  return {...p,amountMillions:closing};
 });
 for(const [i,f] of d.facilities.entries())if(has(f.currency)&&f.currency!=='INR'&&!matched.has(f.id))ask('positions',null,'facilityId','Foreign-currency facility '+f.id+' is missing from the reconciled FX asset feed.','FX and total RWA');
 const fxBlocked=questions.some(x=>['positions','spotTrades'].includes(x.section));
 const irs=integrateIrs(d,ask);
 working.irs=irs;
 const context={...d,derivatives:[],treasury:fxBlocked?[]:positions,finance:{...d.finance,derivativeScope:'NONE',...(capitalBlocked?{paidUp:'',eligibleReserves:'',deductions:''}:capital)},facilities:d.facilities.map(f=>({...f,cashEvidence:!cashBlocked?cashMap.get(f.id):undefined}))};
 const r=calculate(context,true);
 const fwd=integrateForwards(d,irs,r.market,ask);
 working.forwards=fwd;
 const market=fwd.active&&fwd.ready?withForwardMarket(irs.market,fwd.valued):irs.market;
 const stressedMarket=fwd.active&&fwd.stressReady?withForwardMarket(irs.stressed,fwd.shocked):irs.stressed;
 const fxDelta=fwd.fx?fwd.fx.rwa-r.market.rwa:0;
 const stressedFxDelta=fwd.stressedFx?fwd.stressedFx.rwa-(fwd.fx?.rwa??0):0;
 if(fwd.fx)r.market={...r.market,...fwd.fx,reference:'RBI ¶199, spot positions plus discounted FX forward legs'};
 if(fwd.fx)Object.assign(fwd,{market,stressedMarket});
 const cvaRwa=fwd.combined?.cvaRwa??irs.ccr?.cvaRwa??0;
 const defaultRwa=(irs.ccr?.defaultRwa??0)+(fwd.defaultRwa??0);
 if(irs.active||fwd.active){
  const incremental=irs.ready&&fwd.ready?defaultRwa+cvaRwa+market.rwa+(irs.ccr.postedReceivableRwa??0)+fxDelta:null;
  const total=r.finance.totalRwa>0&&incremental!==null?r.finance.totalRwa+incremental:null;
  Object.assign(r.finance,{totalRwa:total,minimumCapital:total===null?null:.09*total,ratio:total===null?null:100*r.finance.cet1/total});
  r.ccr=irs.ccr??null;
  r.reverse=null;
  r.conservation=capitalConservation(total,r.finance.cet1);
  r.projections=total===null||!irs.stressReady||!fwd.stressReady?[]:r.projections.map(p=>{
   const baseRwa=p.rwa+incremental;
   const rwa=baseRwa-market.rwa+stressedMarket.rwa+stressedFxDelta;
   const pnl=irs.stressPnl+(fwd.fxPnl??0);
   const stressedCapital=p.stressedCapital+pnl;
   return {...p,baseRwa,rwa,derivativePnl:p.year===1?pnl:0,fxPnl:p.year===1?(fwd.fxPnl??0):0,
    stressLoss:p.stressLoss-(p.year===1?pnl:0),stressedCapital,
    baseRatio:p.baseCapital/baseRwa*100,stressedRatio:stressedCapital/rwa*100,
    stressedHeadroomAt9:stressedCapital-rwa*.09,baseConservation:capitalConservation(baseRwa,p.baseCapital),
    stressConservation:capitalConservation(rwa,stressedCapital)};
  });
 }
 const equity=assessEquity(d);
 working.equity=equity;
 questions.push(...equity.questions);
 if(equity.active){
  if(equity.ready&&r.finance.totalRwa>0){
   const total=r.finance.totalRwa+equity.rwa;
   Object.assign(r.finance,{totalRwa:total,minimumCapital:total*.09,ratio:100*r.finance.cet1/total});
   r.conservation=capitalConservation(total,r.finance.cet1);
   r.projections=r.projections.map(p=>{
    const rwa=p.rwa+equity.rwa,baseRwa=(p.baseRwa??p.rwa)+equity.rwa;
    return {...p,rwa,baseRwa,baseRatio:100*p.baseCapital/baseRwa,stressedRatio:100*p.stressedCapital/rwa,
     baseConservation:capitalConservation(baseRwa,p.baseCapital),stressConservation:capitalConservation(rwa,p.stressedCapital),
     stressedHeadroomAt9:p.stressedCapital-.09*rwa};
   });
  }else{
   Object.assign(r.finance,{totalRwa:null,minimumCapital:null,ratio:null});r.projections=[];r.conservation=null;
  }
  r.reverse=null;
 }
 const creditRwa=r.creditRwa===null?null:r.creditRwa+defaultRwa+(irs.ccr?.postedReceivableRwa??0);
 const eligibleCapital=assessEligibleCapital(d,{totalRwa:capitalBlocked||cashBlocked||fxBlocked?null:r.finance.totalRwa,creditRwa});
 working.eligibleCapital=eligibleCapital;
 questions.push(...eligibleCapital.questions);
 if(eligibleCapital.active){
  r.reverse=null;
  const openingCet1=r.finance.cet1;
  const e=eligibleCapital;
  if(!e.ready){
   Object.assign(r.finance,{cet1:null,tier1:null,totalCapital:null,ratio:null});
   r.conservation=null;
   r.projections=[];
  }else{
   Object.assign(r.finance,{cet1:e.cet1,at1:e.at1,tier1:e.tier1,tier2:e.tier2,totalCapital:e.total,ratio:e.conservation.ratios.total});
   r.conservation=e.conservation;
   const hasApproval=has(d.capitalControls.projectionApproval);
   if(!hasApproval)ask('capitalControls',null,'projectionApproval','Supply approval for contractual Tier 2 runoff, fixed AT1 and gross eligible provisions, no new capital, fixed regulatory deductions and the scoped credit RWA path.','Capital projections');
   const projected=hasApproval?r.projections.map(p=>{
    const x=projectEligibleCapital(d,e,p,openingCet1,r.creditRwa);
    return {...p,baseRwa:p.baseRwa??p.rwa,capitalStack:x,
     baseCapital:x.base.total,stressedCapital:x.stress.total,baseRatio:x.base.conservation.ratios.total,stressedRatio:x.stress.conservation.ratios.total,
     stressedHeadroomAt9:x.stress.total-p.rwa*.09,baseConservation:x.base.conservation,stressConservation:x.stress.conservation};
   }):[];
   const needsLossAbsorption=e.at1>0&&(e.conservation.ratios.cet1<=6.125||projected.some(p=>[p.capitalStack.base,p.capitalStack.stress].some(x=>x.conservation.ratios.cet1<=6.125)));
   if(needsLossAbsorption)ask('capitalControls',null,'projectionApproval','AT1 loss absorption requires an instrument-level trigger assessment at or below the pilot guardrail of 6.125% CET1. Supply a validated loss-absorption path.','Capital projections');
   r.projections=needsLossAbsorption?[]:projected;
  }
 }
 const capitalReady=(!eligibleCapital.active||eligibleCapital.ready)&&!capitalBlocked&&!cashBlocked&&!fxBlocked&&r.finance.totalRwa>0;
 const leverageChecks=[];
 const askLev=(field,message)=>{ask('balance',null,field,message,'Leverage and disclosure');leverageChecks.push(field);};
 if(!yes(b.nonDsib)||!yes(b.noOtherLeverageExposures)||!has(b.leverageEvidence))askLev('leverageEvidence','Confirm non-D-SIB and the complete balance sheet perimeter, including no OBS, derivative or SFT exposures beyond the supplied extracts.');
 if(!nonnegative(b.otherAssets)||n(b.otherAssets)!==0)askLev('otherAssets','The synthetic GL supports no unclassified other assets. Enter zero explicitly or classify and scope the omitted balances.');
 const derivativeGl=irs.active?n(b.derivativeGlAsset):0;
 const cashAsset=irs.cashAsset??0;
 const postedReceivable=irs.ccr?.postedReceivable??0;
 if(irs.ccr?.set&&(!nonnegative(b.marginCashAsset)||!near(n(b.marginCashAsset),cashAsset)||!has(b.marginCashEvidence)))askLev('marginCashAsset','Supply the independent GL cash asset for the variation margin received, with its account reference. Enter zero with evidence for unmargined runs.');
 if(irs.active&&irs.ready&&fwd.ready&&(!nonnegative(b.derivativeGlAsset)||!has(b.derivativeGlEvidence)||!near(derivativeGl,((irs.glDerivative??Math.max(0,irs.ccr.working[0].mtm-irs.ccr.working[0].incurredCvaLoss))+(fwd.glAsset??0)))))askLev('derivativeGlAsset','Supply the derivative accounting asset and GL account evidence. Reconcile its carrying amount to positive MTM less the certified incurred CVA for this case.');
 if(eligibleCapital.active&&eligibleCapital.ready&&!has(d.capitalControls.leverageAssetEvidence))
  {ask('capitalControls',null,'leverageAssetEvidence','Provide evidence that gross goodwill, intangible and loss-DTA balances are included in GL assets, and reconcile the net Tier 1 deduction.','Leverage and disclosure');leverageChecks.push('leverageAssetEvidence');}
 const grossCapitalAssets=eligibleCapital.active&&eligibleCapital.ready?sum(eligibleCapital.working.filter(x=>['GOODWILL','INTANGIBLE','LOSS_DTA'].includes(x.kind)),x=>x.gross):capital.deductions;
 const deductedAsset=eligibleCapital.ready?eligibleCapital.deducted:capital.deductions;
 const npaAssetReduction=sum(r.workings,w=>w.npa?w.npa.specific+w.npa.writeOff:0);
 const drawn=sum(d.facilities,f=>n(f.drawn))-npaAssetReduction, totalGL=drawn+grossCapitalAssets+n(b.otherAssets)+derivativeGl+cashAsset+postedReceivable+(equity.value??0);
 if(!nonnegative(b.glAssets)||!near(totalGL,n(b.glAssets)))askLev('glAssets','Reconcile total GL assets to the drawn balances, goodwill and any derivative carrying amount. FX assets already linked to facilities must not be counted twice.');
 const obs=r.workings.map(w=>({facility:w.id,undrawn:n(w.inputs.undrawn),riskCcf:w.ccf,leverageCcf:Math.max(10,w.ccf),equivalent:n(w.inputs.undrawn)*Math.max(10,w.ccf)/100}));
 const leverageInputBlocked=!equity.ready||(eligibleCapital.active&&!eligibleCapital.ready)||!irs.ready||!fwd.ready||irs.ccr?.leverageReady===false||r.creditRwa===null||fxBlocked||capitalBlocked||!r.workings.length;
 const obsExposure=sum(obs,x=>x.equivalent);
 const derivativeExposure=(irs.leverageExposure??0)+(fwd.leverageExposure??0);
 const onBalance=drawn+cashAsset+(equity.value??0)+grossCapitalAssets-deductedAsset;
 const denominator=onBalance+obsExposure+derivativeExposure;
 const tier1=r.finance.tier1??r.finance.cet1;
 const leverage=!leverageChecks.length&&!leverageInputBlocked&&denominator>0?{tier1,glAssets:totalGL,deductedAsset,npaAssetReduction,onBalance,cashAsset,postedReceivable,postedDeduction:postedReceivable,obs,obsExposure,derivativeGl,derivativeExposure,denominator,ratio:tier1/denominator*100,minimum:3.5,reference:'¶262, ¶264–267, ¶269: 10% OBS floor; eligible cash variation margin treatment per ¶267(5)'}:null;
 for(const q of r.issues)questions.push({section:'existing inputs',row:q.id,field:q.field,message:q.question,effect:q.kind});
 const readiness={capital:capitalReady,leverage:!!leverage,stress:capitalReady&&r.projections.length>0,disclosure:false};
 readiness.disclosure=readiness.capital&&readiness.leverage&&readiness.stress&&!questions.length;
 const disclosure=readiness.disclosure?{
  status:'Synthetic draft extract; not a full Annex III return',asOf:d.asOf,rulebook:r.rulebook,
  creditRwa:r.creditRwa,...(equity.active?{equityRwa:equity.rwa,equityCharge:equity.charge}:{}),...(r.workings.some(w=>w.npa)?{npaRwa:sum(r.workings,w=>w.npa?w.after:0)}:{}),fxRwa:r.market.rwa,derivativeDefaultRwa:defaultRwa,cvaRwa,irsMarketRwa:irs.market?.rwa??0,...(fwd.active?{forwardDefaultRwa:fwd.defaultRwa,forwardLeverageExposure:fwd.leverageExposure,combinedInterestRateRwa:market.rwa,fxForwardPnl:fwd.fxPnl,stressedFxRwa:fwd.stressedFx.rwa}:{} ),derivativeLeverageExposure:derivativeExposure,derivativeMode:irs.ccr?.set?.mode??(irs.active?'GROSS':'NONE'),derivativeRC:(irs.ccr?.set?.rc??irs.ccr?.working[0]?.rc??0)+sum(fwd.details??[],x=>x.row.rc),derivativePFE:(irs.ccr?.set?.pfe??irs.ccr?.working[0]?.pfe??0)+sum(fwd.details??[],x=>x.row.pfe),eligibleVariationMargin:cashAsset,postedVariationMargin:postedReceivable,postedReceivableRwa:irs.ccr?.postedReceivableRwa??0,operationalRwa:r.finance.opRwa,totalRwa:r.finance.totalRwa,
  cet1:r.finance.cet1,tier1,totalCapital:r.finance.totalCapital??r.finance.cet1,totalRatio:r.finance.ratio,
  leverageExposure:denominator,leverageRatio:leverage.ratio,stressFinalYear:r.projections.at(-1)
 }:null;
 return {version:integrationVersion,engineVersion:version,readiness,questions,working,capital:r.finance,creditRwa:cashBlocked?null:r.creditRwa,fx:r.market,leverage,stress:readiness.stress?r.projections:[],disclosure,details:r};
}
