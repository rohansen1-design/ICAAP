import {calculateEquity} from './regulatory-engine/equity-2027.mjs';
import {calculateIrMarket} from './regulatory-engine/ir-market-2027.mjs';
import {anniversary,assessCoveredCapitalWithProvisions,tier2Recognition} from './regulatory-engine/eligible-capital.mjs';
import {assessCapitalOverlays} from './regulatory-engine/capital-overlays.mjs';
import {calculateLiquidityStress} from './regulatory-engine/liquidity-stress.mjs';
import {calculateIrrbb} from './irrbb.mjs';
import {calculateApril,aprilDemo,aprilScenarioProvisionBasis,coveredHoldingMarket} from './april-2027.mjs';
export const demoScenarios=[
 {id:'BASE',label:'Baseline',loss:0,rwaIncreasePct:0},
 {id:'MODERATE',label:'Illustrative moderate capital sensitivity',loss:10,rwaIncreasePct:5},
 {id:'SEVERE',label:'Illustrative severe capital sensitivity',loss:25,rwaIncreasePct:15}
];
function coveredHoldingPosition(data,run,preHoldingCapital,baseRwa,holdings=run.capital.holdingWorking,checkGross=false,provision=run.capital.holdingAssessment?.provision){
 const holding=assessCoveredCapitalWithProvisions(data,holdings,preHoldingCapital,run.capital.timingDta,provision);
 const {waterfall:w,residual}=holding;
 const market=coveredHoldingMarket(data,holding,holdings,{checkGross});
 if(market)holding.marketRerun=market;
 const rwa=baseRwa+residual.creditRwa+(market?.incrementalMarketRwa??0);
 if(!Number.isFinite(rwa)||rwa<=0)throw Error('Resolve covered holding-adjusted RWA.');
 return {rwa,cet1:w.remaining.CET1,tier1:w.tier1,totalCapital:w.total,holding};
}

function datedMarketProjection(book,asOf,scope){
 const present=value=>typeof value==='string'&&value.trim();
 if(book?.asOf!==asOf||book.scope!==scope||!present(book.evidence)||
    !['irMarketPositions','equityPositions','ccrTrades','irDerivativeTerms'].every(k=>Array.isArray(book[k]))||
    !Number.isInteger(book.derivativeCount)||book.derivativeCount!==book.ccrTrades.length)
  throw Error('Reconcile the dated forecast trading-book inventory for '+asOf+'.');
 const ids=[...book.irMarketPositions,...book.equityPositions,...book.ccrTrades].map(p=>p.id);
 if(ids.some(id=>!present(id))||new Set(ids).size!==ids.length)
  throw Error('Resolve duplicate or missing forecast trading position identifiers for '+asOf+'.');
 const ir=calculateIrMarket(book,true),equity=calculateEquity(book);
 const irRwa=(ir.generalCharge+ir.specificCharge)*1.3*12.5,equityRwa=equity.baseCharge*3.5*12.5;
 if(ir.questions.length||equity.questions.length||![irRwa,equityRwa].every(Number.isFinite))
  throw Error('Resolve forecast market risk at '+asOf+': '+[...ir.questions,...equity.questions].map(q=>q.question).join(' '));
 return {asOf,irRwa,equityRwa,total:irRwa+equityRwa,ir,equity,evidence:book.evidence};
}
const carriedIrEquityRwa=run=>run.market.rows.filter(row=>['ir','equity'].includes(row.id)).reduce((sum,row)=>sum+row.rwa,0);

export function demoRelease(data=aprilDemo(),scenarios=demoScenarios){
 const result=calculateApril(data),rwa=result.bridge.coveredSubtotal,capital=result.capital;
 const ready=Number.isFinite(rwa)&&rwa>0&&capital.ready&&Number.isFinite(capital.total);
 const scope='Covered-perimeter demonstration only; not a statutory return';
 const baseline=ready?{rwa,cet1:capital.cet1,tier1:capital.tier1,totalCapital:capital.total,crar:100*capital.total/rwa}:null;
 const results=ready?scenarios.map(s=>{
  if(!Number.isFinite(s.loss)||s.loss<0||!Number.isFinite(s.rwaIncreasePct)||s.rwaIncreasePct<0)throw Error('Supply nonnegative finite scenario parameters');
  const growth=1+s.rwaIncreasePct/100;
  const provision=capital.holdingAssessment?.provision;
  const grownProvision=provision?{...provision,creditRwa:provision.creditRwa*growth,ccrRwa:provision.ccrRwa*growth}:undefined;
  const stressed=capital.preHoldingCapital?coveredHoldingPosition(data,result,{...capital.preHoldingCapital,CET1:capital.preHoldingCapital.CET1-s.loss},(rwa-result.bridge.coveredHoldingCreditRwa-(result.bridge.coveredHoldingMarketRwa??0))*growth,capital.holdingWorking,false,grownProvision):{rwa:rwa*growth,cet1:capital.cet1-s.loss,totalCapital:capital.total-s.loss};
  const {rwa:stressedRwa,totalCapital}=stressed;
  return {...s,...stressed,crar:100*totalCapital/stressedRwa,
   headroomAt9:totalCapital-.09*stressedRwa,capitalShortfallAt9:Math.max(0,.09*stressedRwa-totalCapital),
   method:'Direct capital and RWA sensitivity; not exposure-level repricing'};
 }):[];
 return {scope,ready,baseline,results,rows:result.bridge.rows,pending:result.bridge.pending,workings:result};
}

export function exposureStress(data=aprilDemo(),scenario={id:'COMBINED',downgrades:[{id:'CORP-1',rating:'BB',odrPct:0}],equityDeclinePct:40}){
 const base=demoRelease(data,[]),snapshot=structuredClone(data);
 const pct=scenario.equityDeclinePct??0;
 if(!Number.isFinite(pct)||pct<0||pct>=100)throw Error('Equity decline must be in [0,100).');
 const changes=[],seen=new Set();
 for(const shock of scenario.downgrades??[]){
  const row=snapshot.facilities.find(f=>f.id===shock.id);
  if(!row||seen.has(shock.id)||row.ratingStatus!=='SINGLE_LONG_TERM'||!['CORPORATE','NBFC'].includes(row.classification))throw Error('Select unique supported rated facilities.');
  const ladder=['AAA','AA','A','BBB','BB','B','C','D'];
  const before=ladder.indexOf(String(row.rating).replace(/[+-]$/,''));
  if(before<0||ladder.indexOf(shock.rating)<=before||!Number.isFinite(shock.odrPct)||shock.odrPct<0||shock.odrPct>100)throw Error('Supply a lower grade and explicit scenario ODR.');
  seen.add(shock.id);changes.push({id:row.id,openingRating:row.rating,stressedRating:shock.rating});
  Object.assign(row,{rating:shock.rating,odrPct:shock.odrPct,ratingEvidence:'Synthetic stress assumption',odrEvidence:'Synthetic stress ODR assumption'});
 }
 let loss=0;
 const npaChanges=[],concentrationChanges=[],migrations=[...(scenario.npaMigrations??[])];
 const borrowers=new Set(),borrowerShocks=[...(scenario.borrowerDefaults??[])],segmentChanges=[];
 for(const shock of scenario.segmentDefaults??[]){
  if(!['groupId','sectorId'].includes(shock.dimension)||typeof shock.id!=='string'||!shock.id.trim())throw Error('Supply a group or sector identifier.');
  const corporate=snapshot.facilities.filter(f=>['CORPORATE','NBFC'].includes(f.classification));
  if(corporate.some(f=>typeof f[shock.dimension]!=='string'||!f[shock.dimension].trim()||!f.segmentEvidence))throw Error('Reconcile complete corporate group or sector mapping before concentration stress.');
  const members=[...new Set(corporate.filter(f=>f[shock.dimension]===shock.id).map(f=>f.borrowerId))];
  if(!members.length)throw Error('No matching segment members.');
  segmentChanges.push({dimension:shock.dimension,id:shock.id,members,provisionPct:shock.provisionPct});
  borrowerShocks.push(...members.map(borrowerId=>({borrowerId,provisionPct:shock.provisionPct})));
 }
 for(const shock of borrowerShocks){
  if(typeof shock.borrowerId!=='string'||!shock.borrowerId.trim()||borrowers.has(shock.borrowerId)||!Number.isFinite(shock.provisionPct)||shock.provisionPct<0||shock.provisionPct>100)throw Error('Supply unique borrower IDs and provision percentages between 0 and 100.');
  borrowers.add(shock.borrowerId);
  const facilities=snapshot.facilities.filter(f=>f.borrowerId===shock.borrowerId);
  if(!facilities.length)throw Error('Borrower not found.');
  if(snapshot.ccrSets?.some(x=>x.borrowerId===shock.borrowerId))throw Error('Borrower default with linked derivative counterparty requires separate close-out and CVA treatment.');
  if(facilities.some(f=>!['CORPORATE','NBFC'].includes(f.classification)||f.status!=='PERFORMING'||Number(f.undrawn)!==0||f.collateralId||f.financialCollateralId||f.guaranteeId))throw Error('All borrower facilities must be supported funded unsecured performing claims; partial borrower migration is not permitted.');
  const gross=facilities.reduce((n,f)=>n+Number(f.drawn),0);
  concentrationChanges.push({borrowerId:shock.borrowerId,gross,provisionPct:shock.provisionPct,facilityIds:facilities.map(f=>f.id)});
  migrations.push(...facilities.map(f=>({id:f.id,specificProvision:Number(f.drawn)*shock.provisionPct/100})));
 }
 for(const shock of migrations){
  const row=snapshot.facilities.find(f=>f.id===shock.id);
  if(!row||seen.has(shock.id)||row.status!=='PERFORMING'||!['CORPORATE','NBFC','HOUSING'].includes(row.classification)||row.guaranteeId||Number(row.undrawn)!==0||(row.collateralId&&row.financialCollateralId)||(row.classification==='HOUSING'&&(row.collateralId||row.financialCollateralId)))throw Error('Select unique supported funded NPA migration with at most one eligible collateral type and no rating shock.');
  const provision=shock.specificProvision;
  if(!Number.isFinite(provision)||provision<0||provision>Number(row.drawn))throw Error('Invalid incremental specific provision.');
  if(row.classification==='HOUSING'&&shock.propertyDependentRepayment!=='NO')throw Error('Confirm non-property-dependent repayment.');
  seen.add(shock.id);loss+=provision;
  Object.assign(row,{status:'NPA',specificProvision:provision,npaSecurity:row.classification==='HOUSING'?'QUALIFYING_RESIDENTIAL':row.collateralId?'ELIGIBLE_CASH':row.financialCollateralId?'ELIGIBLE_FINANCIAL':'FULLY_UNSECURED',propertyDependentRepayment:shock.propertyDependentRepayment,npaEvidence:'Synthetic scenario migration assumption'});
  npaChanges.push({id:row.id,openingStatus:'PERFORMING',stressedStatus:'NPA',incrementalProvision:provision,npaSecurity:row.npaSecurity});
 }
 for(const row of snapshot.equityPositions??[]){
  if(pct&&row.side!=='LONG')throw Error('Only long equity positions supported in this scenario.');
  const delta=Number(row.value)*pct/100;loss+=delta;row.value=Number(row.value)-delta;
 }
 if(pct)snapshot.equityControls.grossValue=snapshot.equityPositions.reduce((n,x)=>n+Number(x.value),0);
 const bondShock=scenario.bondYieldShockBps??0;
 if(!Number.isFinite(bondShock)||Math.abs(bondShock)>10000)throw Error('Supply a finite bond yield shock in basis points.');
 const bondChanges=[];
 const tradingHoldingChanges=[];
 if(base.workings.capital.holdingAssessment?.marketRerun){
  const market=snapshot.capitalHoldingMarketPositions;
  const bonds=market.debtPositions??[];
  const fullDebt=bondShock&&bonds.length?calculateIrMarket({...snapshot,irMarketPositions:bonds.map(p=>({...p,capitalDeductionTreatment:'NOT_DEDUCTED'})),
   irMarketControls:{...snapshot.irMarketControls,rowCount:bonds.length,grossDirtyValue:bonds.reduce((sum,p)=>sum+Number(p.dirtyValue),0)}},true,new Set(bonds.map(p=>p.id))):null;
  if(fullDebt?.questions.length)throw Error('Reconcile gross trading-holding bond terms before stress.');
  for(const {position,key} of [...(market.equityPositions??[]).map(position=>({position,key:'value'})),
   ...bonds.map(position=>({position,key:'dirtyValue'}))]){
   const old=Number(position[key]);
   let value=old;
   if(key==='value')value*=1-pct/100;
   else if(fullDebt){
    const opening=fullDebt.positions.find(p=>p.id===position.id);
    const yieldPct=Number(position.yieldPct)+bondShock/100,frequency=Number(position.paymentsPerYear);
    if(!opening||!(opening.price>0)||1+yieldPct/100/frequency<=0)throw Error('Resolve trading holding bond stress cash flows.');
    const pv=opening.cashflows.reduce((sum,flow)=>sum+flow.cash/(1+yieldPct/100/frequency)**(frequency*flow.years),0);
    value*=pv/opening.price;
    position.yieldPct=yieldPct;
   }
   const holding=snapshot.capitalHoldings.find(h=>h.id===position.holdingId);
   const exclusion=snapshot.capitalHoldingExclusions.find(e=>e.holdingId===position.holdingId);
   position[key]=value;
   holding.carryingValue=value;
   exclusion.excludedAmount=value;
   loss+=old-value;
   if(old!==value)tradingHoldingChanges.push({id:holding.id,openingValue:old,stressedValue:value,pnl:value-old});
  }
  snapshot.capitalControls.holdingsGross=snapshot.capitalHoldings.reduce((sum,h)=>sum+Number(h.carryingValue),0);
 }
 if(bondShock&&base.ready){
  for(const row of snapshot.irMarketPositions??[]){
   const opening=base.workings.irMarket.positions.find(x=>x.id===row.id);
   if(!opening||!Number.isFinite(opening.price)||opening.price<=0)throw Error('Missing opening bond cash flows.');
   const yieldPct=Number(row.yieldPct)+bondShock/100,frequency=Number(row.paymentsPerYear);
   if(1+yieldPct/100/frequency<=0)throw Error('Invalid stressed discount rate.');
   const pv=opening.cashflows.reduce((n,x)=>n+x.cash/(1+yieldPct/100/frequency)**(frequency*x.years),0);
   const old=Number(row.dirtyValue),value=old*pv/opening.price;
   const pnl=(value-old)*(row.side==='LONG'?1:-1);
   loss-=pnl;bondChanges.push({id:row.id,openingValue:old,stressedValue:value,pnl});
   Object.assign(row,{yieldPct,dirtyValue:value,valuationEvidence:'Synthetic cash-flow repricing'});
  }
  snapshot.irMarketControls.grossDirtyValue=snapshot.irMarketPositions.reduce((n,x)=>n+Number(x.dirtyValue),0);
 }
 const fxChanges=[];
 const fxShock=scenario.fxShockPct??0;
 if(!Number.isFinite(fxShock)||fxShock<=-100||fxShock>100)throw Error('FX shock must be greater than -100% and at most 100%.');
 if(fxShock&&base.ready){
  if(snapshot.options?.length||snapshot.structural||snapshot.positions.some(x=>!['ASSET','LIABILITY','RECEIVE','PAY'].includes(x.type)))throw Error('FX stress supports plain spot and forward positions only.');
  const factor=1+fxShock/100;
  for(const q of snapshot.benchmarks){if(q.currency==='XAU')throw Error('Gold is outside this scenario.');q.rate=Number(q.rate)*factor;}
  for(const p of base.workings.fx.workings.filter(x=>x.included&&['ASSET','LIABILITY'].includes(x.type))){
   const pnl=p.inrCrore*(factor-1);loss-=pnl;fxChanges.push({id:p.id,pnl});
  }
  for(const trade of snapshot.ccrTrades.filter(x=>x.product==='FX_FORWARD')){
   const terms=snapshot.irDerivativeTerms.find(x=>x.tradeId===trade.id);
   if(!terms)throw Error('Missing FX forward terms.');
   let pnl=0;
   for(const side of ['receive','pay']){
    if(terms[side+'Currency']==='INR')continue;
    const old=Number(terms[side+'FairValue']),value=old*factor;
    pnl+=(value-old)*(side==='receive'?1:-1);terms[side+'FairValue']=value;
   }
   trade.mtm=Number(trade.mtm)+pnl;
   trade.notional=Number(trade.notional)*factor;
   loss-=pnl;fxChanges.push({id:trade.id,pnl,stressedMtm:trade.mtm});
  }
  snapshot.ccrControls.netMtm=snapshot.ccrTrades.reduce((n,x)=>n+Number(x.mtm),0);
 }
 const propertyChanges=[];
 const propertyDecline=scenario.propertyValueDeclinePct??0;
 if(!Number.isFinite(propertyDecline)||propertyDecline<0||propertyDecline>=100)throw Error('Property decline must be in [0,100).');
 if(propertyDecline){
  const homes=snapshot.facilities.filter(x=>x.classification==='HOUSING');
  if(!homes.length)throw Error('No supported housing collateral in portfolio.');
  for(const row of homes){
   if(!Number.isFinite(Number(row.currentRealisableValue))||Number(row.currentRealisableValue)<=0)throw Error('Missing property valuation.');
   const opening=Number(row.currentRealisableValue),stressed=opening*(1-propertyDecline/100);
   row.currentRealisableValue=stressed;propertyChanges.push({id:row.id,opening,stressed});
  }
 }
 const collateralChanges=[];
 const haircut=scenario.cashCollateralDeclinePct??0;
 const operationalLoss=scenario.operationalLoss??0;
 const provisionLoss=scenario.incrementalProvisionLoss??0;
 if(!Number.isFinite(haircut)||haircut<0||haircut>100||![operationalLoss,provisionLoss].every(x=>Number.isFinite(x)&&x>=0))throw Error('Supply valid collateral and loss assumptions.');
 if(haircut){
  if(snapshot.financialCollateral?.length)throw Error('This collateral scenario supports own-bank cash deposits only.');
  for(const row of snapshot.collateral??[]){
   if(row.type!=='OWN_CASH_DEPOSIT')throw Error('Unsupported collateral type.');
   const opening=Number(row.amount),stressed=opening*(1-haircut/100);
   row.amount=stressed;collateralChanges.push({id:row.id,opening,stressed});
  }
 }
 let irrbbStress=null;
 if(scenario.irrbbDirection!==undefined){
  if(!['up','down'].includes(scenario.irrbbDirection))throw Error('Select up or down IRRBB scenario.');
  const ir=calculateIrrbb(snapshot);
  if(!ir.ready)throw Error('Reconcile banking-book positions and approved IRRBB curves before stress.');
  if(ir.results.some(x=>x.currency!=='INR'))throw Error('Common portfolio IRRBB currently requires INR-only banking book.');
  const results=ir.results.map(x=>({currency:x.currency,shockBps:x[scenario.irrbbDirection].shockBps,deltaNii:x[scenario.irrbbDirection].deltaNii,deltaEve:x[scenario.irrbbDirection].deltaEve}));
  irrbbStress={direction:scenario.irrbbDirection,results,deltaNii:results.reduce((n,x)=>n+x.deltaNii,0),deltaEve:results.reduce((n,x)=>n+x.deltaEve,0),capitalImpact:0,method:'Separate banking-book EVE and first-year NII sensitivity; no automatic CET1 deduction or Pillar 1 RWA change.'};
 }
 let liquidityStress=null;
 if(scenario.liquidityScenario!==undefined){
  const selection=scenario.liquidityScenario;
  if(!selection||!['INSTITUTION','MARKET','COMBINED'].includes(selection.type)||!['BASELINE','MEDIUM','SEVERE'].includes(selection.severity))throw Error('Select approved liquidity scenario family and severity.');
  const lr=calculateLiquidityStress(snapshot);
  if(!lr.ready)throw Error('Reconcile liquidity positions, cash controls and approved scenario dates before stress.');
  const selected=lr.scenarios.find(x=>x.type===selection.type&&x.severity===selection.severity);
  if(!selected)throw Error('Selected liquidity scenario is not approved in the input.');
  liquidityStress={...selected,capitalImpact:0,method:lr.method+' Funding gap is not a capital loss; no automatic CET1 deduction. Liquidity inputs are independently reconciled; market and credit shocks do not automatically revalue this ladder.'};
 }
 let transmission=null;
 if(scenario.transmission!==undefined){
  const t=scenario.transmission;
  if(!t||typeof t.evidence!=='string'||!t.evidence.trim()||!Number.isFinite(t.niiRecognitionPct)||t.niiRecognitionPct<0||t.niiRecognitionPct>100||!Number.isFinite(t.fundingSpreadBps)||t.fundingSpreadBps<0||t.fundingSpreadBps>10000||!Number.isInteger(t.fundingDays)||t.fundingDays<0||t.fundingDays>365)throw Error('Supply approved earnings recognition and incremental funding cost assumptions.');
  if(t.niiRecognitionPct&&!irrbbStress)throw Error('NII transmission requires IRRBB results.');
  if(t.fundingSpreadBps&&t.fundingDays&&!liquidityStress)throw Error('Funding cost transmission requires liquidity results.');
  const niiImpact=(irrbbStress?.deltaNii??0)*t.niiRecognitionPct/100;
  const fundingCost=(liquidityStress?.peakFundingGap??0)*t.fundingSpreadBps/10000*t.fundingDays/365;
  transmission={niiImpact,fundingCost,netCapitalLoss:fundingCost-niiImpact,assumptions:t,method:'Illustrative pre-tax earnings sensitivity; peak gap assumed funded for specified days at incremental spread, not evidence of funding availability. No EVE deduction. Funding spread must exclude costs already captured in NII.'};
  loss+=transmission.netCapitalLoss;
 }
 loss+=operationalLoss+provisionLoss;
 const openingProvision=base.workings.capital.holdingAssessment?.provision;
 if(openingProvision)snapshot[aprilScenarioProvisionBasis]=openingProvision;
 const stressed=demoRelease(snapshot,[]);
 if(!base.ready||!stressed.ready)return {ready:false,scope:base.scope,baseline:base.baseline,questions:stressed.workings,pending:stressed.pending};
 const run=stressed.workings;
 const preHolding=run.capital.preHoldingCapital;
 const baseRwaExcludingHoldings=stressed.baseline.rwa-(run.bridge.coveredHoldingCreditRwa??0)-(run.bridge.coveredHoldingMarketRwa??0);
 const stressedPosition=preHolding?coveredHoldingPosition(snapshot,run,{...preHolding,CET1:preHolding.CET1-loss},baseRwaExcludingHoldings):
  {rwa:stressed.baseline.rwa,cet1:stressed.baseline.cet1-loss,tier1:stressed.baseline.tier1-loss,totalCapital:stressed.baseline.totalCapital-loss};
 const {rwa,cet1,tier1,totalCapital}=stressedPosition;
 const capitalThresholds=[['CET1',cet1,5.5,8],['Tier 1',tier1,7,9.5],['Total',totalCapital,9,11.5]].map(([measure,amount,minimum,withCcb])=>({measure,amount,ratio:100*amount/rwa,minimum,withCcb,headroom:amount-rwa*withCcb/100,shortfall:Math.max(0,rwa*minimum/100-amount)}));
 let pillar2=null;
 if(scenario.pillar2!==undefined){
  const p=scenario.pillar2;
  if(!p||!Array.isArray(p.charges)||typeof p.evidence!=='string'||!p.evidence.trim()||!Number.isFinite(p.targetRatioPct)||p.targetRatioPct<11.5||p.targetRatioPct>100)throw Error('Supply approved Pillar 2 assessment and total capital target of at least 11.5%.');
  const risks=new Set();
  for(const c of p.charges){
   if(typeof c.risk!=='string'||!c.risk.trim()||risks.has(c.risk.trim().toUpperCase())||!Number.isFinite(c.amount)||c.amount<0||typeof c.evidence!=='string'||!c.evidence.trim()||c.basis!=='RESIDUAL_AFTER_PILLAR1_AND_STRESS')throw Error('Supply unique evidenced residual capital charges, net of Pillar 1 and recognised scenario losses.');
   risks.add(c.risk.trim().toUpperCase());
  }
  const additionalCapital=p.charges.reduce((n,c)=>n+c.amount,0),targetCapital=rwa*p.targetRatioPct/100,requiredCapital=targetCapital+additionalCapital;
  pillar2={charges:p.charges,additionalCapital,targetRatioPct:p.targetRatioPct,targetCapital,requiredCapital,availableCapital:totalCapital,headroom:totalCapital-requiredCapital,shortfall:Math.max(0,requiredCapital-totalCapital),equivalentRequiredRatioPct:100*requiredCapital/rwa,evidence:p.evidence,method:'Additive management assessment of externally quantified residual Pillar 2 capital charges; no diversification benefit, no change to statutory RWA or CRAR. Completeness and overlap require independent review.'};
 }
 let capitalPlan=null;
 // Project gross tiers and base RWA before applying each year's investment deductions.
 const projectHoldings=(years,includeIssuance,openingGross,openingBaseRwa,marketData=snapshot,openingRun=run,path='stress')=>{
  const dated=years.some(y=>y.tradingBook!==undefined);
  let gross=openingGross,baseRwa=openingBaseRwa-(dated?carriedIrEquityRwa(openingRun):0);
  let recognisedDebt=preHolding.TIER2;
  let holdings=openingRun.capital.holdingWorking;
  let provision=openingRun.capital.holdingAssessment?.provision;
  return years.map(y=>{
   const asOf=anniversary(data.asOf,y.year);
   const debt=snapshot.capitalInstruments.filter(i=>i.kind==='TIER2_DEBT').reduce((sum,i)=>sum+Number(i.gross)*tier2Recognition(asOf,i.maturityDate),0);
   gross={
    CET1:gross.CET1+y.netProfit-y.dividends+(includeIssuance?y.cet1Issuance:0),
    AT1:gross.AT1-y.at1Redemption+(includeIssuance?y.at1Issuance:0),
    TIER2:gross.TIER2+debt-recognisedDebt-y.tier2Redemption+(includeIssuance?y.tier2Issuance:0)
   };
   recognisedDebt=debt;
   // Annual assumptions may update the carrying values of covered existing instruments.
   if(y.holdingCarryingValues!==undefined){
    const values=y.holdingCarryingValues;
    if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).length!==holdings.length||
       holdings.some(h=>!Object.hasOwn(values,h.id)||!Number.isFinite(values[h.id])||values[h.id]<0))
     throw Error('Supply a complete annual holding carrying-value register.');
    holdings=holdings.map(h=>({...h,carryingValue:values[h.id]}));
   }
   const growth=1+y.rwaGrowthPct/100;
   baseRwa*=growth;
   if(y.generalProvisions!==undefined&&(!provision||!Number.isFinite(y.generalProvisions)||y.generalProvisions<0))
    throw Error('Supply a nonnegative annual general-provision balance against an opening reconciled basis.');
   if(provision)provision={...provision,creditRwa:provision.creditRwa*growth,ccrRwa:provision.ccrRwa*growth,
    grossProvisions:y.generalProvisions??provision.grossProvisions};
   if(!dated)return coveredHoldingPosition(marketData,openingRun,gross,baseRwa,holdings,false,provision);
   const book=y.tradingBook?.[path];
   const market=datedMarketProjection(book,asOf,data.scope);
   const trading=holdings.filter(h=>h.book==='HFT');
   const basePositions=[...book.irMarketPositions,...book.equityPositions,...book.ccrTrades];
   if(trading.some(h=>basePositions.some(p=>p.id===h.id||p.instrument===h.instrumentId||p.instrumentId===h.instrumentId)))
    throw Error('A projected holding is duplicated in the base trading book.');
   return {...coveredHoldingPosition({...marketData,...book,capitalControls:marketData.capitalControls,capitalHoldingRiskWeights:marketData.capitalHoldingRiskWeights},openingRun,gross,baseRwa+market.total,holdings,true,provision),market};
  });
 };
 if(scenario.capitalPlan!==undefined){
  const p=scenario.capitalPlan;
  if(!p||!Array.isArray(p.years)||p.years.length<1||p.years.length>5||typeof p.evidence!=='string'||!p.evidence.trim())throw Error('Supply an evidenced one-to-five-year capital plan.');
  for(const [i,y] of p.years.entries()){
   if(y.year!==i+1||!Number.isFinite(y.rwaGrowthPct)||y.rwaGrowthPct<=-100||y.rwaGrowthPct>200||!Number.isFinite(y.netProfit)||!['dividends','cet1Issuance','at1Issuance','tier2Issuance','at1Redemption','tier2Redemption','residualPillar2'].every(k=>Number.isFinite(y[k])&&y[k]>=0)||typeof y.evidence!=='string'||!y.evidence.trim())throw Error('Supply sequential annual assumptions and evidenced eligible capital movements.');
  }
  const dated=p.years.some(y=>y.tradingBook!==undefined);
  if(dated&&p.years.some(y=>!y.tradingBook?.baseline||!y.tradingBook?.stress))
   throw Error('Supply both dated baseline and stress trading books for every forecast year.');
  const adjustWithoutHoldings=(path,openingRun,openingRwa)=>{
   let other=openingRwa-carriedIrEquityRwa(openingRun);
   return p.years.map(y=>{
    other*=1+y.rwaGrowthPct/100;
    const market=datedMarketProjection(y.tradingBook[path],anniversary(data.asOf,y.year),data.scope);
    return {rwa:other+market.total,market};
   });
  };
  const datedWithoutHoldings=dated&&!preHolding?adjustWithoutHoldings('stress',run,rwa):null;
  const adjusted=preHolding?projectHoldings(p.years,true,stressedPosition.holding.preHoldingCapital,baseRwaExcludingHoldings):null;
  let opening={rwa,cet1,tier1,totalCapital};
  const years=p.years.map((y,i)=>{
   const retained=y.netProfit-y.dividends+y.cet1Issuance;
   const at1=opening.tier1-opening.cet1+y.at1Issuance-y.at1Redemption,tier2=opening.totalCapital-opening.tier1+y.tier2Issuance-y.tier2Redemption;
   if(!adjusted&&(at1<0||tier2<0))throw Error('Redemptions exceed available capital instruments.');
   const closing=adjusted?.[i]??{...(datedWithoutHoldings?.[i]??{rwa:opening.rwa*(1+y.rwaGrowthPct/100)}),cet1:opening.cet1+retained,tier1:opening.cet1+retained+at1,totalCapital:opening.cet1+retained+at1+tier2};
   const target=pillar2?.targetRatioPct??11.5,required=closing.rwa*target/100+y.residualPillar2;
   const result={year:y.year,opening,closing,assumptions:y,crar:100*closing.totalCapital/closing.rwa,cet1Ratio:100*closing.cet1/closing.rwa,tier1Ratio:100*closing.tier1/closing.rwa,requiredCapital:required,headroom:closing.totalCapital-required,shortfall:Math.max(0,required-closing.totalCapital)};
   opening=closing;return result;
  });
  let baselineYears=preHolding?projectHoldings(p.years,true,base.workings.capital.preHoldingCapital,base.baseline.rwa-base.workings.bridge.coveredHoldingCreditRwa-(base.workings.bridge.coveredHoldingMarketRwa??0),data,base.workings,'baseline').map((closing,i)=>{
   const y=p.years[i];
   const requiredCapital=closing.rwa*(pillar2?.targetRatioPct??11.5)/100+y.residualPillar2;
   return {year:y.year,closing,crar:100*closing.totalCapital/closing.rwa,cet1Ratio:100*closing.cet1/closing.rwa,
    tier1Ratio:100*closing.tier1/closing.rwa,requiredCapital,headroom:closing.totalCapital-requiredCapital,shortfall:Math.max(0,requiredCapital-closing.totalCapital)};
  }):null;
  if(datedWithoutHoldings){
   let opening=base.baseline;
   baselineYears=adjustWithoutHoldings('baseline',base.workings,base.baseline.rwa).map((market,i)=>{
    const y=p.years[i],retained=y.netProfit-y.dividends+y.cet1Issuance;
    const at1=opening.tier1-opening.cet1+y.at1Issuance-y.at1Redemption;
    const tier2=opening.totalCapital-opening.tier1+y.tier2Issuance-y.tier2Redemption;
    if(at1<0||tier2<0)throw Error('Baseline redemptions exceed available capital instruments.');
    const cet1=opening.cet1+retained,tier1=cet1+at1,totalCapital=tier1+tier2;
    const closing={...market,cet1,tier1,totalCapital};
    const requiredCapital=closing.rwa*(pillar2?.targetRatioPct??11.5)/100+y.residualPillar2;
    opening=closing;
    return {year:y.year,closing,crar:100*totalCapital/closing.rwa,cet1Ratio:100*cet1/closing.rwa,
     tier1Ratio:100*tier1/closing.rwa,requiredCapital,headroom:totalCapital-requiredCapital,shortfall:Math.max(0,requiredCapital-totalCapital)};
   });
  }
  capitalPlan={years,...(baselineYears?{baselineYears}:{}),evidence:p.evidence,method:(preHolding?'Each year recalculates covered investment deductions, residual RWA and eligible provisions, and applies scheduled amortisation to opening Tier 2 instruments. ':'')+'Annual deterministic roll-forward from stressed opening capital. Profit is incremental after opening scenario losses; issuance and redemption are assumed eligible and approved, not validated instrument by instrument. No automatic management action or tax model.'};
 }
 let appetite=null;
 if(scenario.riskAppetite!==undefined){
  const a=scenario.riskAppetite;
  if(!a||typeof a.evidence!=='string'||!a.evidence.trim()||!['cet1Pct','tier1Pct','totalPct'].every(k=>Number.isFinite(a[k])&&a[k]<=100)||a.cet1Pct<8||a.tier1Pct<9.5||a.totalPct<11.5||a.cet1Pct>a.tier1Pct||a.tier1Pct>a.totalPct)throw Error('Supply evidenced ordered capital appetite thresholds at least equal to minimum plus CCB.');
  const assess=(period,c)=>({period,metrics:[['CET1',100*c.cet1/c.rwa,a.cet1Pct],['Tier 1',100*c.tier1/c.rwa,a.tier1Pct],['Total',100*c.totalCapital/c.rwa,a.totalPct]].map(([metric,actual,limit])=>({metric,actual,limit,headroomPct:actual-limit,breach:actual<limit}))});
  const periods=[assess('Opening',base.baseline),assess('Post-stress',{rwa,cet1,tier1,totalCapital}),...(capitalPlan?.years??[]).map(y=>assess('Year '+y.year,y.closing))];
  appetite={periods,evidence:a.evidence,firstBreach:periods.find(p=>p.metrics.some(m=>m.breach))?.period??null};
 }
 let managementComparison=null;
 if(scenario.compareManagementActions===true){
  if(!capitalPlan)throw Error('Management comparison requires a capital plan.');
  let opening={rwa,cet1,tier1,totalCapital};
  const adjusted=preHolding?projectHoldings(capitalPlan.years.map(y=>y.assumptions),false,stressedPosition.holding.preHoldingCapital,baseRwaExcludingHoldings):null;
  const periods=capitalPlan.years.map((y,i)=>{
   const a=y.assumptions;
   const closing=adjusted?.[i]??{rwa:capitalPlan.years[i].closing.rwa,cet1:opening.cet1+a.netProfit-a.dividends,tier1:opening.tier1+a.netProfit-a.dividends-a.at1Redemption,totalCapital:opening.totalCapital+a.netProfit-a.dividends-a.at1Redemption-a.tier2Redemption};
   if(closing.tier1<closing.cet1||closing.totalCapital<closing.tier1)throw Error('Unmitigated redemption exceeds opening instruments; reconcile contractual maturities.');
   const withoutIssuance={...closing,crar:100*closing.totalCapital/closing.rwa,headroom:closing.totalCapital-(closing.rwa*(pillar2?.targetRatioPct??11.5)/100+a.residualPillar2)};
   opening=closing;
   return {year:y.year,withoutIssuance,withIssuance:{...y.closing,crar:y.crar,headroom:y.headroom},capitalBenefit:y.closing.totalCapital-closing.totalCapital,ratioBenefitBps:100*(y.crar-withoutIssuance.crar)};
  });
  managementComparison={periods,method:'Counterfactual excludes planned new capital issuance only; retains dividends, contractual redemptions, earnings, RWA and residual Pillar 2 assumptions. No assertion of issuance feasibility.'};
 }
 const warnings=[];
 if(stressed.workings.capital.at1>0&&cet1/rwa<=.06125)warnings.push('AT1 loss absorption requires instrument-level assessment; stressed capital stack is pre-trigger illustrative only.');
 const overlays=scenario.capitalOverlays?{baseline:assessCapitalOverlays({...base.baseline,total:base.baseline.totalCapital},scenario.capitalOverlays),stressed:assessCapitalOverlays({rwa,cet1,tier1,total:totalCapital},scenario.capitalOverlays),projection:(capitalPlan?.years??[]).map(y=>({year:y.year,...assessCapitalOverlays({...y.closing,total:y.closing.totalCapital},scenario.capitalOverlays)}))}:null;
 const holdingRwaChange=stressedPosition.holding?stressedPosition.holding.residual.creditRwa-run.bridge.coveredHoldingCreditRwa:0;
 const marketChange=component=>(stressedPosition.holding?.marketRerun?.[component].incrementalMarketRwa??0)-
  (run.capital.holdingAssessment?.marketRerun?.[component].incrementalMarketRwa??0);
 const increments={credit:holdingRwaChange,ir:marketChange('debt'),equity:marketChange('equity')};
 const rows=stressed.rows.map(x=>({id:x.id,label:x.label,baseline:base.rows.find(b=>b.id===x.id).rwa,stressed:x.rwa+(increments[x.id]??0)}));
 return {ready:true,scope:base.scope,id:scenario.id,baseline:base.baseline,stressed:{...stressedPosition,capitalThresholds,warnings,crar:100*totalCapital/rwa,headroomAt9:totalCapital-.09*rwa},loss,changes,npaChanges,concentrationChanges,segmentChanges,bondChanges,...(tradingHoldingChanges.length?{tradingHoldingChanges}:{}),fxChanges,propertyChanges,collateralChanges,irrbbStress,liquidityStress,transmission,pillar2,capitalPlan,appetite,overlays,managementComparison,operationalLoss,provisionLoss,rows,pending:stressed.pending,method:'Rating, equity, cash-bond and plain FX exposure recomputation; pre-tax market P&L recognised once in CET1. FX forward foreign-leg PV scaled with spot at fixed curves; IRS valuations and margin unchanged. Housing current valuation and cash deposit protection withdrawal recompute credit RWA; operational and incremental provision losses are direct CET1 sensitivities, not NPA migration. Selected funded NPA migrations recognise incremental provisions once; no tax relief or management actions.'};
}
