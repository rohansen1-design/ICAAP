import {ccrMarket} from './ccr.mjs';

export const forwardFields={
 forwards:['id','borrower','receiveCurrency','receiveMillions','payCurrency','payMillions','settlement','legalEvidence','valuationDate','mtm','valuationEvidence','cvaLoss','adjustmentEvidence'],
 forwardControls:['count','usdReceiveMillions','usdPayMillions','inrReceiveMillions','inrPayMillions','signedMtm','scopeEvidence'],
 forwardCurve:['usdYieldPct','inrYieldPct','evidence'],
 fxScenario:['usdShockPct','approval']
};
const num=x=>x==null||String(x).trim()===''?NaN:Number(x);
const present=x=>typeof x==='string'&&x.trim()!=='';
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const near=(a,b)=>Math.abs(a-b)<1e-7;

function value(t,spot,usdYield,inrYield){
 const usdPv=t.usdMillions/(1+usdYield)**t.maturity;
 const inrPv=t.inrMillions/(1+inrYield)**t.maturity;
 return {...t,usdPv,inrPv,usdCrore:usdPv*spot/10,mtm:(usdPv*spot+inrPv)/10,
  usdWeight:usdPv*spot/10*t.maturity/(1+usdYield)*.01,
  inrWeight:inrPv/10*t.maturity/(1+inrYield)*.01};
}

function creditPortfolio(irs,forwards){
 const groups=new Map();
 const add=(borrower,maturity,notional,weight,exposure)=>{
  const g=groups.get(borrower)??{borrower,notional:0,weightedMaturity:0,weight,exposure:0};
  g.notional+=notional;g.weightedMaturity+=maturity*notional;g.exposure+=exposure;groups.set(borrower,g);
 };
 for(const x of irs.counterparties){
  const notional=sum(irs.working.filter(y=>y.borrower===x.borrower),y=>y.notional);
  add(x.borrower,x.maturity,notional,x.weight,x.exposure);
 }
 for(const {row,weight} of forwards)add(row.borrower,row.maturity,row.notional,weight,row.eadBefore);
 const counterparties=[...groups.values()].map(g=>{
  const maturity=g.weightedMaturity/g.notional,discount=-Math.expm1(-.05*maturity)/(.05*maturity);
  return {...g,maturity,discount,weighted:g.weight*maturity*g.exposure*discount};
 });
 const cvaCharge=2.33*Math.sqrt(.25*sum(counterparties,x=>x.weighted)**2+.75*sum(counterparties,x=>x.weighted**2));
 return {counterparties,cvaCharge,cvaRwa:cvaCharge/.09};
}

function fxPositions(spotPositions,rows,rate,limit){
 const forward=sum(rows,t=>t.usdCrore);
 const positions=spotPositions.map(p=>{
  const spot=p.currency==='USD'?p.net/p.rate*rate:p.net;
  return {...p,spot,forward:p.currency==='USD'?forward:0,net:spot+(p.currency==='USD'?forward:0)};
 });
 const long=sum(positions,x=>Math.max(0,x.net)),short=sum(positions,x=>Math.max(0,-x.net));
 const actual=Math.max(long,short),rwa=Math.max(actual,limit);
 return {positions,long,short,actual,rwa,charge:.09*rwa};
}

export function integrateForwards(d,irs,fx,ask){
 const active=d.finance.forwardScope==='USD_INR_GROSS'||(d.forwards?.length>0)||d.forwardControls||d.forwardCurve;
 if(!active)return {active:false,ready:true,stressReady:true};
 const rows=d.forwards||[],ctrl=d.forwardControls||{},curve=d.forwardCurve||{},scenario=d.fxScenario||{};
 let ready=true;
 const block=(section,row,field,message)=>{ready=false;ask(section,row,field,message,'Forward capital, leverage, stress and disclosure');};
 if(d.finance.forwardScope!=='USD_INR_GROSS'||!irs.ccr?.sets||!present(ctrl.scopeEvidence)||![1,2].includes(rows.length)||num(ctrl.count)!==rows.length)
  block('forwardControls',null,'scopeEvidence','Supply the certified complete one- or two-trade gross USD/INR inventory and independently controlled count. The trades must sit outside recognised netting, collateral and margin arrangements.');
 const rate=fx.positions.find(p=>p.currency==='USD')?.rate;
 const usdYield=num(curve.usdYieldPct)/100,inrYield=num(curve.inrYieldPct)/100;
 if(!Number.isFinite(rate)||fx.issues.length||!present(curve.evidence)||![usdYield,inrYield].every(x=>x>=0&&x<=.3))
  block('forwardCurve',null,'evidence','Supply the reconciled USD spot position, closing INR/USD rate and dated USD and INR discount curves.');
 const date=d.portfolioTerms?.[0]?.nextReset;
 const maturity=(Date.parse(date)-Date.parse(d.asOf))/86400000/365;
 if(!(maturity>0&&maturity<=1))block('forwards',null,'settlement','Supply a valid settlement date matching the IRS floating reset, within one year in this pilot.');
 const ids=new Set((d.derivatives||[]).map(t=>t.id));
 const legs=rows.map((t,i)=>{
  const usdReceive=t.receiveCurrency==='USD'&&t.payCurrency==='INR';
  const inrReceive=t.receiveCurrency==='INR'&&t.payCurrency==='USD';
  const rec=num(t.receiveMillions),pay=num(t.payMillions);
  if(!present(t.id)||ids.has(t.id))block('forwards',i,'id','Supply a unique deal ID for '+(t.id||'this forward')+'.');
  if(!usdReceive&&!inrReceive)block('forwards',i,'receiveCurrency','Confirm the receive and pay currencies for '+t.id+'. Supply exactly one USD and one INR leg.');
  if(!Number.isFinite(rec)||rec<=0)block('forwards',i,'receiveMillions','Supply the positive receive amount in currency millions for '+t.id+'.');
  if(!Number.isFinite(pay)||pay<=0)block('forwards',i,'payMillions','Supply the positive pay amount in currency millions for '+t.id+'.');
  ids.add(t.id);
  if(!present(t.legalEvidence))block('forwards',i,'legalEvidence','Supply Legal evidence that '+t.id+' is outside recognised close-out netting, margin and collateral agreements.');
  if(t.valuationDate!==d.asOf||!present(t.valuationEvidence)||!Number.isFinite(num(t.mtm)))
   block('forwards',i,'valuationEvidence','Supply the independent signed same-date MTM in ₹ crore and valuation evidence for '+t.id+'.');
  if(t.settlement!==date)block('forwards',i,'settlement','Supply the confirmed settlement date for '+t.id+'. This pilot requires the common IRS reset date '+date+'.');
  return {id:t.id,maturity,usdMillions:usdReceive?rec:-pay,inrMillions:usdReceive?-pay:rec};
 });
 for(const [field,amount] of [
  ['usdReceiveMillions',sum(legs,x=>Math.max(x.usdMillions,0))],['usdPayMillions',sum(legs,x=>Math.max(-x.usdMillions,0))],
  ['inrReceiveMillions',sum(legs,x=>Math.max(x.inrMillions,0))],['inrPayMillions',sum(legs,x=>Math.max(-x.inrMillions,0))],
  ['signedMtm',sum(rows,x=>num(x.mtm))]
 ])if(!near(num(ctrl[field]),amount))block('forwardControls',null,field,'Reconcile the independently controlled total for '+field+'.');
 if(!ready)return {active:true,ready:false};
 const valued=legs.map(t=>value(t,rate,usdYield,inrYield));
 const details=rows.map((t,i)=>{
  const v=valued[i],notional=Math.abs(v.usdMillions)*rate/10;
  if(!present(t.valuationEvidence)||t.valuationDate!==d.asOf||!near(num(t.mtm),v.mtm))
   block('forwards',i,'valuationEvidence','Supply the same-date independent MTM for '+t.id+' and reconcile it to the discounted USD and INR legs in ₹ crore.');
  const trade={...t,product:'FX_FORWARD',currency:t.receiveCurrency,maturity:t.settlement,notional,simpleGrossConfirmed:'YES'};
  const ccr=ccrMarket({asOf:d.asOf,rows:[trade],facilities:d.facilities,finance:{derivativeScope:'CEM_GROSS_UNHEDGED',derivativeScopeEvidence:ctrl.scopeEvidence},
   controls:{derivativeNotional:notional,derivativeMtm:t.mtm}});
  for(const q of ccr.issues)block('forwards',i,q.field,t.id+' · '+q.question);
  return {row:ccr.working[0],weight:ccr.counterparties[0]?.weight};
 });
 if(!ready)return {active:true,ready:false};
 const combined=creditPortfolio(irs.ccr,details);
 const shock=num(scenario.usdShockPct)/100;
 const stressReady=Number.isFinite(shock)&&Math.abs(shock)<=.3&&present(scenario.approval)&&irs.stressReady;
 if(!Number.isFinite(shock)||Math.abs(shock)>.3||!present(scenario.approval))
  ask('fxScenario',null,'approval','Supply the approved USD/INR shock between −30% and +30%, including one-time FX P&L, unchanged credit RWA and USD discount yields held fixed.','FX stress and disclosure');
 const stressedRate=rate*(1+shock);
 const shocked=stressReady?legs.map(t=>value(t,stressedRate,usdYield,inrYield+num(irs.scenario.shockBps)/10000)):null;
 return {active:true,ready:true,stressReady,valued,shocked,details,combined,
  fx:fxPositions(fx.positions,valued,rate,fx.limit),
  stressedFx:shocked?fxPositions(fx.positions,shocked,stressedRate,fx.limit):null,
  fxPnl:shocked?sum(shocked,t=>t.mtm)-sum(valued,t=>t.mtm)+fx.positions.find(p=>p.currency==='USD').net*shock:null,
  defaultRwa:sum(details,t=>t.row.defaultRwa),glAsset:sum(details,t=>Math.max(0,t.row.mtm-t.row.incurredCvaLoss)),
  leverageExposure:sum(details,t=>t.row.eadBefore),
  reference:'RBI ¶85, ¶194, ¶199, ¶206–207 and ¶267. Gross CEM on spot INR-equivalent USD principal; both legs discounted and assigned to separate currency ladders.'};
}

// Forward INR legs share the supported IRS floating band. USD is a separate ladder.
export function withForwardMarket(irsMarket,forwards){
 const legs=irsMarket.legs.map(x=>x.floatingWeighted).concat(forwards.map(x=>x.inrWeight));
 const fixed=irsMarket.fixedWeighted, floating=sum(legs,x=>x);
 const matched=(rows,net)=>(sum(rows,Math.abs)-Math.abs(net))/2;
 const inrVertical=.05*(matched(legs,floating)+matched(irsMarket.legs.map(x=>x.fixedWeighted),fixed));
 const crossZone=fixed*floating<0?.4*Math.min(Math.abs(fixed),Math.abs(floating)):0;
 const usd=forwards.map(t=>t.usdWeight),usdNet=sum(usd,x=>x),usdVertical=.05*matched(usd,usdNet);
 const inrCharge=Math.abs(fixed+floating)+inrVertical+crossZone,usdCharge=Math.abs(usdNet)+usdVertical;
 return {inrCharge,usdCharge,inrVertical,usdVertical,crossZone,inrFloating:floating,inrFixed:fixed,usdNet,rwa:(inrCharge+usdCharge)*12.5};
}
