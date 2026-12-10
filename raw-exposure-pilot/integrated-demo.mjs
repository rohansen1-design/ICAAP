import {treasuryDemo} from './demo.mjs';
export const integratedCase=structuredClone(treasuryDemo);
const d=integratedCase;
d.facilities.forEach(x=>x.currency='INR');
const c=d.facilities.find(x=>x.id==='CORP-01');
c.drawn='33.2';
d.facilities.push({...c,id:'CORP-01-USD',drawn:'16.8',undrawn:'0',commitment:'none',currency:'USD'});
d.protection=[{id:'DEPOSIT-01',facilityId:'CORP-01',amount:'10',kind:'OWN_BANK_CASH_DEPOSIT',currency:'INR',lienEnforceable:'YES',maturityMatched:'YES',evidence:'Synthetic legal opinion and facility-specific INR deposit lien'}];
d.facilities[2].undrawn='0';d.facilities[2].commitment='none';
d.facilities.push({...c,id:'CORP-01-OBS',drawn:'0',undrawn:'10',commitment:'short'});
d.capital=[
 {id:'EQ-01',category:'COMMON_EQUITY',amount:'100',qualifies:'YES',evidence:'Synthetic issued and paid-up ordinary shares; eligible terms and GL'},
 {id:'RES-01',category:'ELIGIBLE_RESERVE',amount:'100',qualifies:'YES',evidence:'Synthetic eligible retained reserves and GL'},
 {id:'GW-01',category:'GOODWILL',amount:'5',qualifies:'YES',evidence:'Synthetic goodwill fully deducted, no associated deferred tax liability'}
];
d.positions=d.treasury.map(p=>({...p,openingMillions:p.id==='FX-USD-1'?'1.5':p.amountMillions,facilityId:p.id==='FX-USD-1'?'CORP-01-USD':''}));
d.spotTrades=[{id:'SPOT-001',positionId:'FX-USD-1',side:'BUY',amountMillions:'0.5',settlementDate:'2026-10-07',settled:'YES',evidence:'Synthetic settled deal; overnight USD allocation posted to linked loan funding record'}];
d.balance={glAssets:'555.8',otherAssets:'0',nonDsib:'YES',noOtherLeverageExposures:'YES',leverageEvidence:'Synthetic complete GL and off-balance-sheet reconciliation; no derivative or SFT exposures',protectionControl:'10',paidUpControl:'100',reservesControl:'100',deductionsControl:'5'};
delete d.treasury;

export const integratedDerivativeCase=structuredClone(d);
const otc=integratedDerivativeCase;
Object.assign(otc.finance,{derivativeScope:'CEM_GROSS_UNHEDGED',derivativeScopeEvidence:'Synthetic gross INR IRS perimeter with no CVA hedges; FX inventory remains spot only.'});
otc.derivatives=[{id:'OTC-IR-01',borrower:'Synthetic corporate',product:'IRS_FIXED_FLOAT',currency:'INR',maturity:'2029-10-07',notional:'100',mtm:'2',valuationDate:otc.asOf,valuationEvidence:'VAL-01 synthetic daily treasury valuation',cvaLoss:'0.1',adjustmentEvidence:'CVA-01 synthetic incurred CVA, zero DVA',simpleGrossConfirmed:'YES'}];
Object.assign(otc.controls,{derivativeNotional:'100',derivativeMtm:'2'});
Object.assign(otc.balance,{glAssets:'557.7',derivativeGlAsset:'1.9',derivativeGlEvidence:'GL-OTC-01 positive derivative fair value net of incurred CVA',leverageEvidence:'Synthetic complete GL and off-balance-sheet reconciliation; one IRS, no SFTs'});
otc.irsTerms={tradeId:'OTC-IR-01',direction:'RECEIVE_FLOAT',fixedCouponPct:'5',resetCouponPct:'6',fixedYieldPct:'6',resetYieldPct:'6',nextReset:'2027-01-07',termsEvidence:'DEAL-01 synthetic annual fixed payments and next floating reset; CURVE-01 flat INR yields'};
otc.netting={tradeId:'OTC-IR-01',status:'GROSS_ONLY',opinion:'LEGAL-01 synthetic opinion, no recognition of bilateral close-out netting'};
otc.margin={tradeId:'OTC-IR-01',asOf:otc.asOf,posted:'0',received:'0',statement:'MARGIN-01 synthetic margin register showing no posted or received margin'};
otc.irsScenario={shockBps:'-200',approval:'STRESS-IRS-01 synthetic approval for a parallel rate shock, cash-flow revaluation proxy and unchanged CCR/CVA exposure'};

export function twoSwapCase(mode){
 const d=structuredClone(integratedDerivativeCase);
 const [first]=d.derivatives;
 const second={...first,id:'OTC-IR-02',notional:'60',mtm:'-1.2',cvaLoss:'0',valuationEvidence:'VAL-02 independent signed treasury valuation',adjustmentEvidence:'CVA-02 certified zero incurred CVA and DVA',simpleGrossConfirmed:''};
 first.simpleGrossConfirmed='';
 d.derivatives.push(second);
 d.finance.derivativeScope='CEM_TWO_SWAP';
 d.finance.derivativeScopeEvidence='Synthetic same-counterparty two-deal scope, INR only, no CVA hedges, no other trades.';
 Object.assign(d.controls,{derivativeNotional:'160',derivativeMtm:'0.8'});
 d.secondIrsTerms={...d.irsTerms,tradeId:second.id,direction:'PAY_FLOAT',termsEvidence:'DEAL-02 and CURVE-01 matched reset and opposite direction'};
 d.nettingSet={id:'SET-01',borrower:first.borrower,mode,trade1:first.id,trade2:second.id,agreement:mode==='GROSS'?'':'MNA-01',opinion:mode==='GROSS'?'LEGAL-01G gross treatment confirmation':'LEGAL-01N reasoned close-out opinion',closeoutSingle:'YES',allJurisdictions:'YES',ongoingReview:'YES',noWalkaway:'YES'};
 const vm=mode==='MARGINED';
 d.marginSet={setId:'SET-01',asOf:d.asOf,posted:'0',received:vm?'0.8':'0',currency:'INR',statement:'MARGIN-SET-01 matched statement',settlementEvidence:vm?'BANK-01 settled INR cash and CSA-01 daily exchange':'',enforceableLien:'YES',dailyExchange:'YES',unsegregated:'YES',sameAgreement:'YES',threshold:'0',minimumTransfer:'0'};
 Object.assign(d.balance,{glAssets:vm?'558.5':'557.7',marginCashAsset:vm?'0.8':'0',marginCashEvidence:'GL-VM-01 separate cash asset reconciliation, derivative fair value gross of margin'});
 delete d.netting;delete d.margin;
 return d;
}

export function multiSetCase(){
 const d=twoSwapCase('MARGINED');
 const a=d.nettingSet.borrower,b='Synthetic second corporate';
 const ratingSource=d.facilities.find(x=>x.id==='CORP-01');
 d.facilities.push({...ratingSource,id:'CORP-02',borrower:b,currency:'INR',drawn:'10',rating:'A',ratingEvidence:'Synthetic eligible rating for second corporate'});
 d.controls.drawn='560.8';
 const [first,second]=d.derivatives;
 d.derivatives.push(
  {...first,id:'OTC-IR-03',notional:'40',mtm:'0.7',cvaLoss:'0'},
  {...second,id:'OTC-IR-04',notional:'20',mtm:'-0.2'},
  {...first,id:'OTC-IR-05',borrower:b,notional:'80',mtm:'0.5',cvaLoss:'0'},
  {...second,id:'OTC-IR-06',borrower:b,notional:'100',mtm:'-1.5'}
 );
 d.finance.derivativeScope='CEM_IRS_PORTFOLIO';
 d.finance.derivativeScopeEvidence='Synthetic complete OTC perimeter. Independent Treasury approval for unhedged swaps; approved separate refundable posted receivable exposure at counterparty risk weight.';
 Object.assign(d.controls,{derivativeNotional:'400',derivativeMtm:'0.3'});
 d.nettingSets=[d.nettingSet,
  {...d.nettingSet,id:'SET-02',borrower:a,mode:'GROSS',agreement:'',opinion:'LEGAL-02 these trades sit outside the recognised MNA',trade1:'OTC-IR-03',trade2:'OTC-IR-04'},
  {...d.nettingSet,id:'SET-03',borrower:b,mode:'POSTED',agreement:'MNA-03',opinion:'LEGAL-03 confirms close-out and a separate refundable cash receivable',trade1:'OTC-IR-05',trade2:'OTC-IR-06'}
 ];
 d.marginSets=[d.marginSet,
  {...d.marginSet,setId:'SET-02',received:'0',settlementEvidence:'',statement:'MARGIN-02 no movement'},
  {...d.marginSet,setId:'SET-03',received:'0',posted:'1',statement:'MARGIN-03 same-date posted amount',settlementEvidence:'BANK-03 and CSA-03 daily INR transfer',refundableAsset:'YES'}
 ];
 d.marginLedger=d.marginSets.map(m=>({setId:m.setId,asOf:d.asOf,receivedCashAsset:m.received,postedReceivable:m.posted,account:'GL-'+m.setId,source:'GL snapshot and cash reconciliation for '+m.setId,grossPresentation:'YES'}));
 d.portfolioTerms=d.derivatives.map((t,i)=>({...d.irsTerms,tradeId:t.id,direction:i%2?'PAY_FLOAT':'RECEIVE_FLOAT',termsEvidence:'Deal '+t.id+' and CURVE-01'}));
 for(const key of ['nettingSet','marginSet','irsTerms','secondIrsTerms'])delete d[key];
 Object.assign(d.balance,{glAssets:'570.7',derivativeGlAsset:'3.1'});
 d.balance.leverageEvidence='Synthetic gross fair values, received cash and separate refundable posted margin included in GL.';
 return d;
}

export function forwardCase(count=2){
 const d=multiSetCase(),maturity=92/365;
 d.finance.forwardScope='USD_INR_GROSS';
 d.forwardCurve={usdYieldPct:'4',inrYieldPct:'6',evidence:'CURVE-USD-01 and CURVE-01 closing continuously monitored source curves, annual effective yields'};
 const first={id:'FWD-01',borrower:'Synthetic corporate',receiveCurrency:'USD',receiveMillions:'1.5',payCurrency:'INR',payMillions:'124'};
 const second={id:'FWD-02',borrower:'Synthetic second corporate',receiveCurrency:'INR',receiveMillions:'77',payCurrency:'USD',payMillions:'0.9'};
 const mtm=(usd,inr)=>(usd*84/(1.04**maturity)+inr/(1.06**maturity))/10;
 d.forwards=[{...first,mtm:String(mtm(1.5,-124))},...(count===2?[{...second,mtm:String(mtm(-.9,77))}]:[])].map(t=>({
  ...t,settlement:'2027-01-07',legalEvidence:'LEGAL-FX approved gross, uncollateralised, unmargined and outside qualifying netting for '+t.id,
  valuationDate:d.asOf,valuationEvidence:'Independent valuation marked to spot and closing USD and INR curves for '+t.id,cvaLoss:'0',adjustmentEvidence:'Finance certified no incurred CVA or DVA for '+t.id
 }));
 d.forwardControls={count:String(count),usdReceiveMillions:'1.5',usdPayMillions:count===2?'0.9':'0',inrReceiveMillions:count===2?'77':'0',inrPayMillions:'124',
  signedMtm:String(d.forwards.reduce((a,x)=>a+Number(x.mtm),0)),scopeEvidence:'Independent Treasury booking controls confirm two currency legs, single exchange of principal, gross perimeter, no omitted positions or CVA hedge. CEM notional convention is spot INR-equivalent USD principal.'};
 d.fxScenario={usdShockPct:'10',approval:'SCENARIO-FX-01 USD/INR +10%; one-time spot translation and forward P&L, INR shock as approved in IRS, USD yields and credit RWA fixed'};
 const gl=d.forwards.reduce((a,t)=>a+Math.max(0,Number(t.mtm)),0);
 d.balance.derivativeGlAsset=String(3.1+gl);
 d.balance.glAssets=String(570.7+gl);
 return d;
}

export function irrbbCase(){
 const d=forwardCase();
 d.irrbbScope='PARALLEL_PILOT';
 d.bankingBook=[
  {id:'BB-LOANS',currency:'INR',side:'ASSET',principal:'544',maturityYears:'3',rateType:'FIXED',couponPct:'8',evidence:'Synthetic ALM ladder: INR loan principal reconciled to CBS'},
  {id:'BB-FUNDING',currency:'INR',side:'LIABILITY',principal:'400',maturityYears:'2',rateType:'FLOAT',couponPct:'5',firstResetYears:'.5',evidence:'Synthetic contractual term funding, six-month reset'},
  {id:'BB-USD-LOAN',currency:'USD',side:'ASSET',principal:'.2',maturityYears:'2',rateType:'FLOAT',couponPct:'6',firstResetYears:'.25',evidence:'Synthetic USD facility represented in local currency crore'},
  {id:'BB-USD-FUNDING',currency:'USD',side:'LIABILITY',principal:'.1',maturityYears:'1',rateType:'FIXED',couponPct:'3',evidence:'Synthetic USD term funding'}
 ];
 d.irrbbCurves=[
  {currency:'INR',baseYieldPct:'6',upBps:'200',downBps:'-200',assetControl:'544',liabilityControl:'400',curveEvidence:'INR benchmark curve snapshot',ledgerEvidence:'ALM-to-GL INR principal control'},
  {currency:'USD',baseYieldPct:'4',upBps:'100',downBps:'-100',assetControl:'.2',liabilityControl:'.1',curveEvidence:'USD benchmark curve snapshot',ledgerEvidence:'ALM-to-GL USD principal control'}
 ];
 d.irrbbPolicy={scopeEvidence:'Synthetic banking-book loan and term funding inventory; trading instruments excluded',scenarioApproval:'ALCO synthetic parallel shocks by currency',
  modelApproval:'ALCO synthetic flat-curve contractual runoff and constant opening book NII',frequency:'Monthly',nmdTreatment:'EXCLUDED_NONE',prepaymentTreatment:'EXCLUDED_NONE'};
 return d;
}

export function eligibleCapitalCase(){
 const d=irrbbCase();
 d.capitalEngineScope='SOLO_CAPITAL';
 d.balance.glAssets=String(Number(d.balance.glAssets)+6);
 const terms={paidUp:'YES',rupee:'YES',subordinated:'YES',unsecured:'YES',noFunding:'YES',lossAbsorption:'YES',noRedemptionIncentive:'YES',eligibleTerms:'YES',evidence:'Synthetic reviewed terms, eligibility and finance classification'};
 d.capitalInstruments=[
  {...terms,id:'RC-EQ',kind:'COMMON_EQUITY',gross:'100'},
  {...terms,id:'RC-RES',kind:'RESERVES',gross:'100'},
  {...terms,id:'RC-AT1',kind:'AT1_DEBT',gross:'12',issueDate:'2024-10-07',perpetual:'YES',discretionaryPayments:'YES'},
  {...terms,id:'RC-T2',kind:'TIER2_DEBT',gross:'20',issueDate:'2022-10-07',maturityDate:'2029-10-07'},
  {...terms,id:'RC-PROV',kind:'GENERAL_PROVISION',gross:'11'}
 ];
 d.capitalAdjustments=[
  {id:'RC-GW',kind:'GOODWILL',gross:'5',dtl:'0',notAlreadyReflected:'YES',evidence:'Synthetic goodwill register'},
  {id:'RC-INT',kind:'INTANGIBLE',gross:'4',dtl:'1',dtlExtinguished:'YES',notAlreadyReflected:'YES',evidence:'Synthetic intangible allocation and associated DTL memo'},
  {id:'RC-DTA',kind:'LOSS_DTA',gross:'2',dtl:'0',notAlreadyReflected:'YES',evidence:'Synthetic accumulated-loss DTA classification'}
 ];
 d.capitalControls={asOf:d.asOf,scope:'DOMESTIC_SOLO',scopeEvidence:'Synthetic solo perimeter and completeness certification for this alternative capital register',bufferScope:'DOMESTIC_CCB_ONLY',
  commonEquity:'100',reserves:'100',at1Debt:'12',tier2Debt:'20',generalProvisions:'11',grossGoodwill:'5',grossIntangible:'4',lossDta:'2',eligibleDtl:'1',
  projectionApproval:'Synthetic plan: no new capital, hold AT1 and gross provisions and deductions fixed, mature Tier 2 debt contractually and reapply the credit cap',
  leverageAssetEvidence:'Synthetic gross accounting assets include goodwill 5, intangibles 4 and loss DTA 2; net capital deduction 10',
  controlEvidence:'Independent synthetic GL control extract',creditRwaEvidence:'Synthetic SA credit RWA bridge includes loans, CCR default and the separately risk-weighted posted margin receivable'};
 return d;
}

export function npaCase(){
 const d=eligibleCapitalCase();
 const common={status:'NPA',currency:'INR',undrawn:'0',commitment:'none',npaEvidence:'Synthetic signed NPA register and borrower gross provision reconciliation'};
 d.facilities.push(
  {...common,id:'NPA-01',borrower:'Synthetic defaulted borrower',class:'CORPORATE',drawn:'18',npaBasis:'UNSECURED_FOR_CAPITAL',specificProvision:'1',partialWriteOff:'0',npaGrossControl:'30',npaProvisionControl:'6'},
  {...common,id:'NPA-02',borrower:'Synthetic defaulted borrower',class:'CORPORATE',drawn:'12',npaBasis:'UNSECURED_FOR_CAPITAL',specificProvision:'4',partialWriteOff:'1',npaGrossControl:'30',npaProvisionControl:'6'},
  {...common,id:'NPA-HOME',borrower:'Synthetic defaulted mortgage borrower',class:'HOUSING',drawn:'10',npaBasis:'QUALIFYING_RESIDENTIAL',mortgageQualified:'YES',specificProvision:'2',partialWriteOff:'0',npaGrossControl:'10',npaProvisionControl:'2'}
 );
 d.controls.drawn=String(Number(d.controls.drawn)+40);
 d.balance.glAssets=String(Number(d.balance.glAssets)+32);
 d.plan.existingNpaApproval='Synthetic scenario freezes existing NPA provisions and applies incremental defaults to performing loans only.';
 return d;
}

export function npaCollateralCase(){
 const d=npaCase(),cash=d.facilities.find(x=>x.id==='NPA-01');
 cash.npaBasis='ELIGIBLE_CASH';
 d.protection.push({id:'NPA-DEPOSIT',facilityId:cash.id,amount:'6',kind:'OWN_BANK_CASH_DEPOSIT',currency:'INR',lienEnforceable:'YES',maturityMatched:'YES',evidence:'Synthetic exclusive own-bank cash lien'});
 d.balance.protectionControl=String(Number(d.balance.protectionControl)+6);
 const common={class:'CORPORATE',status:'NPA',currency:'INR',drawn:'20',undrawn:'0',commitment:'none',specificProvision:'3',partialWriteOff:'0',
  npaGrossControl:'20',npaProvisionControl:'3',npaBasis:'SPECIAL_FULL_COLLATERAL',npaEvidence:'Synthetic classification supported by gross control and borrower evidence',
  npaTitleEvidence:'Synthetic enforceable title and appropriation rights'};
 d.facilities.push(
  {...common,id:'NPA-LAND',borrower:'Synthetic land borrower',npaCollateralId:'LAND-01',npaCollateralKind:'LAND_BUILDING',npaCollateralValue:'22',
   npaValuationDate:'2023-10-07',npaExpertValuer:'YES',npaValuationEvidence:'Synthetic dated expert market valuation'},
  {...common,id:'NPA-PLANT',borrower:'Synthetic plant borrower',npaCollateralId:'PLANT-01',npaCollateralKind:'PLANT_MACHINERY',npaCollateralValue:'24',
   npaAuditedBookValue:'21',npaAuditDate:'2025-04-07',npaWorkingCondition:'YES',npaValuationEvidence:'Synthetic audited depreciated value and inspection'}
 );
 d.controls.drawn=String(Number(d.controls.drawn)+40);
 d.balance.glAssets=String(Number(d.balance.glAssets)+34);
 return d;
}

export function npaShockCase(){
 const d=npaCollateralCase();
 d.facilities.push({id:'SHOCK-POOL',borrower:'Synthetic migration borrower',class:'CORPORATE',status:'PERFORMING',currency:'INR',drawn:'300',undrawn:'0',commitment:'none',ratingStatus:'RATED',rating:'BBB',ratingEvidence:'Synthetic ranked and reconciled pool'});
 d.controls.drawn=String(Number(d.controls.drawn)+300);
 d.balance.glAssets=String(Number(d.balance.glAssets)+300);
 d.npaShockPositions=d.facilities.map(f=>({facilityId:f.id,classification:f.status==='NPA'?(f.id==='NPA-PLANT'?'DOUBTFUL':'SUBSTANDARD'):'STANDARD',
  standardProvision:f.status==='NPA'?'0':String(Number(f.drawn)*.004),migrationCapacity:f.id==='SHOCK-POOL'?'300':'0',evidence:'Synthetic asset-quality control'}));
 d.npaShockControls={severities:'BASELINE,MEDIUM,SEVERE',netNpa:'66',standardProvisions:String(d.npaShockPositions.reduce((a,x)=>a+Number(x.standardProvision),0)),doubtfulPct:'5',
  approval:'Synthetic approved one-year loss and migration assumptions',controlEvidence:'Synthetic independent finance reconciliation'};
 return d;
}

export function targetedNpaCase(){
 const d=npaShockCase();
 const groups=[
  ['IND-A','AGRICULTURE',150],['IND-B','POWER',140],['IND-C','REAL_ESTATE',130],
  ['IND-D','TELECOM',120],['IND-E','ROADS',100],['IND-F','ROADS',100]
 ];
 const old=d.facilities.slice();
 for(const [industry,sector,gross] of groups){
  const id='POOL-'+industry;
  d.facilities.push({id,borrower:'Synthetic '+industry,class:'CORPORATE',status:'PERFORMING',currency:'INR',
   drawn:String(gross),undrawn:'0',commitment:'none',ratingStatus:'RATED',rating:'BBB',ratingEvidence:'Synthetic loan and external rating evidence'});
  d.npaShockPositions.push({facilityId:id,classification:'STANDARD',standardProvision:String(.004*gross),migrationCapacity:String(gross),evidence:'Synthetic eligible migration pool evidence'});
 }
 const grossAdded=groups.reduce((a,x)=>a+x[2],0);
 d.controls.drawn=String(Number(d.controls.drawn)+grossAdded);
 d.balance.glAssets=String(Number(d.balance.glAssets)+grossAdded);
 d.npaShockControls.standardProvisions=String(Number(d.npaShockControls.standardProvisions)+grossAdded*.004);
 d.npaShockControls.severities='NONE';
 d.plan.defaultRate='4';
 d.npaSegmentMap=[
  ...old.map(f=>({facilityId:f.id,industry:f.id==='NPA-LAND'?'IND-A':'OUT_OF_SCOPE',
   sector:f.id==='NPA-LAND'?'AGRICULTURE':'OTHER',evidence:'Synthetic industry scope and sector classification evidence'})),
  ...groups.map(([industry,sector])=>({facilityId:'POOL-'+industry,industry,sector,evidence:'Synthetic gross funded industry and sector mapping'}))
 ];
 const evidence='Synthetic independent opening segment ledger';
 d.npaSegmentControls=[
  ...groups.map(([key,,gross])=>({dimension:'INDUSTRY',key,gross:String(gross+(key==='IND-A'?20:0)),netNpa:key==='IND-A'?'17':'0',evidence})),
  ...[['AGRICULTURE',170,17],['POWER',140,0],['REAL_ESTATE',130,0],['TELECOM',120,0],['ROADS',200,0]].map(([key,gross,netNpa])=>({dimension:'SECTOR',key,gross:String(gross),netNpa:String(netNpa),evidence}))
 ];
 d.npaTargetControls={tests:'INDUSTRY,SECTOR',severities:'BASELINE,MEDIUM',tieSelection:'IND-E',tieReason:'Synthetic committee priority: IND-E included after identical funded balances.',
  approval:'Synthetic scope: rank on gross funded balances. Increase opening net NPA ratio by 3 or 5 percentage points on the fixed gross funded denominator. Preserve opening provisions, use approved 30% substandard and 100% doubtful assumptions on migrations. Run the shocks separately.'};
 return d;
}

export function restructuredNpaCase(){
 const d=targetedNpaCase();
 delete d.npaTargetControls;
 delete d.npaSegmentMap;
 delete d.npaSegmentControls;
 d.restructuredPositions=[
  {facilityId:'POOL-IND-A',restructuredGross:'60',classificationEvidence:'Synthetic signed restructured standard register for funded tranche'},
  {facilityId:'POOL-IND-B',restructuredGross:'40',classificationEvidence:'Synthetic signed restructured standard register for funded tranche'}
 ];
 d.restructuredControls={severities:'BASELINE,MEDIUM,SEVERE',openingRestructuredGross:'100',controlEvidence:'Synthetic standalone opening gross restructured standard ledger',
  approval:'Synthetic approved proportional allocation, 5% doubtful mix, 30% and 100% provisions on migrations, opening provisions maintained on residual balances and existing NPAs'};
 return d;
}

export function collateralShockCase(){
 const d=npaCollateralCase();
 d.facilities.find(x=>x.id==='HOME-01').propertyValue='1.12';
 d.collateralShockControls={severities:'BASELINE,MEDIUM,SEVERE',
  scopeEvidence:'Synthetic reconciled residential mortgage and special physical collateral register',
  approval:'Synthetic approval for point-in-time credit RWA sensitivity and verified residential NPA eligibility after revaluation',
  cashTreatment:'NOMINAL_INR',npaMortgageTreatment:'HOLD_ELIGIBILITY'};
 return d;
}

export function ratingShockCase(){
 const d=eligibleCapitalCase();
 const ratings={'Synthetic corporate':'AA-','Synthetic second corporate':'A-'};
 for(const f of d.facilities)if(ratings[f.borrower])f.rating=ratings[f.borrower];
 // A twenty-name band demonstrates exact 5/10/20% selection.
 for(let i=1;i<=20;i++){
  const id=String(i).padStart(2,'0');
  d.facilities.push({id:'RATING-'+id,borrower:'Synthetic rated '+id,class:'CORPORATE',status:'PERFORMING',currency:'INR',
   drawn:'2',undrawn:'0',commitment:'none',ratingStatus:'RATED',rating:'BBB-',ratingEvidence:'Synthetic agency long-term equivalent'});
 }
 d.controls.drawn=String(Number(d.controls.drawn)+40);
 d.balance.glAssets=String(Number(d.balance.glAssets)+40);
 d.ratingShockBorrowers=Object.entries(ratings).map(([borrower,openingRating])=>({borrower,openingRating,priority:'1',evidence:'Synthetic agency rating and approved rank'}));
 for(let i=1;i<=20;i++)d.ratingShockBorrowers.push({borrower:'Synthetic rated '+String(i).padStart(2,'0'),openingRating:'BBB-',priority:String(i),evidence:'Synthetic agency rating and approved rank'});
 d.ratingShockControls={severities:'BASELINE,MEDIUM,SEVERE',ratedBorrowers:'22',excludedBorrowers:'2',
  controlEvidence:'Independent synthetic borrower control: 22 rated performing names and two out of scope',
  approval:'Synthetic approved external scale, ascending source priority per grade, rounding up and static capital assumptions'};
 return d;
}

export function singleNameShockCase(){
 const d=eligibleCapitalCase();
 const nbfc=d.facilities.find(x=>x.id==='NBFC-01');
 nbfc.drawn='40';
 d.guarantees[0].amount='40';
 const names=[['LARGEST-A','A1',65,25],['LARGEST-A','A2',45,35],['LARGEST-B','B1',100,35],['LARGEST-C','C1',90,45],['LARGEST-D','D1',90,45]];
 for(const [borrower,id,gross] of names)d.facilities.push({id,borrower,class:'CORPORATE',status:'PERFORMING',currency:'INR',
  drawn:String(gross),undrawn:'0',commitment:'none',ratingStatus:'RATED',rating:'BBB',ratingEvidence:'Synthetic performing issuer rating'});
 const netChange=names.reduce((x,a)=>x+a[2],0)-460;
 d.controls.drawn=String(Number(d.controls.drawn)+netChange);
 d.balance.glAssets=String(Number(d.balance.glAssets)+netChange);
 d.singleNameLosses=names.map(([,facilityId,,lossPct])=>({facilityId,lossPct:String(lossPct),evidence:'Synthetic independently approved facility recovery assumption'}));
 const evidence='Synthetic independent gross borrower exposure control';
 d.singleNameBorrowers=[
  ...[['LARGEST-A',110],['LARGEST-B',100],['LARGEST-C',90],['LARGEST-D',90],['Synthetic NBFC',40],['Synthetic household',.8],
   ['Synthetic corporate',64.18284039513581],['Synthetic second corporate',11.577705059019465]]
   .map(([borrower,openingExposureControl],i)=>({borrower,openingExposureControl:String(openingExposureControl),tiePriority:String(i+1),evidence}))
 ];
 d.singleNameControls={severities:'BASELINE,MEDIUM,SEVERE',borrowerCount:'8',exposureControl:String(d.singleNameBorrowers.reduce((a,x)=>a+Number(x.openingExposureControl),0)),
  scopeEvidence:'Synthetic gross funded, commitments and gross derivative exposure bridge and approved cutoff tie priority',
  approval:'Synthetic single-name defaults with approved pre-tax facility losses, no management actions and fixed debt maturities'};
 return d;
}

export function groupDefaultCase(){
 const d=singleNameShockCase();
 const added=[['LARGEST-E',90],['LARGEST-F',50],['LARGEST-G',30]];
 for(const [borrower,gross] of added){
  const id=borrower.slice(-1)+'1';
  d.facilities.push({id,borrower,class:'CORPORATE',status:'PERFORMING',currency:'INR',drawn:String(gross),undrawn:'0',commitment:'none',
   ratingStatus:'RATED',rating:'BBB',ratingEvidence:'Synthetic eligible rated corporate'});
  d.singleNameBorrowers.push({borrower,openingExposureControl:String(gross),tiePriority:String(d.singleNameBorrowers.length+1),evidence:'Synthetic independent ranking control'});
  d.singleNameLosses.push({facilityId:id,lossPct:'40',evidence:'Synthetic approved pre-tax facility loss'});
 }
 d.controls.drawn=String(Number(d.controls.drawn)+170);
 d.balance.glAssets=String(Number(d.balance.glAssets)+170);
 d.capitalInstruments.find(x=>x.kind==='COMMON_EQUITY').gross='200';
 d.capitalControls.commonEquity='200';
 d.singleNameControls={...d.singleNameControls,severities:'NONE',borrowerCount:'11',exposureControl:String(Number(d.singleNameControls.exposureControl)+170)};
 const selected=['LARGEST-A','LARGEST-B','LARGEST-C','LARGEST-E','LARGEST-F','LARGEST-G'];
 d.groupMembers=d.singleNameBorrowers.map(({borrower})=>({borrower,groupId:selected.includes(borrower)?'GROUP-X':
  ['LARGEST-D','Synthetic corporate'].includes(borrower)?'GROUP-Y':'UNGROUPED',evidence:'Synthetic connected-member register and documented scope'}));
 d.groupExposureControls=[
  {groupId:'GROUP-X',memberCount:'6',openingExposure:'470',tiePriority:'1',evidence:'Synthetic independent group control'},
  {groupId:'GROUP-Y',memberCount:'2',openingExposure:'154.18284039513581',tiePriority:'2',evidence:'Synthetic independent group control'}
 ];
 d.groupDefaultControls={severities:'BASELINE,MEDIUM,SEVERE',groupCount:'2',approval:'Synthetic authorised group ranking, company-member tie priorities and pre-tax defaults'};
 return d;
}

export function segmentDefaultCase(){
 const d=groupDefaultCase();
 delete d.groupMembers;delete d.groupExposureControls;delete d.groupDefaultControls;
 const segments={'LARGEST-A':'SECTOR-A','LARGEST-G':'SECTOR-A','LARGEST-B':'SECTOR-B',
  'LARGEST-C':'SECTOR-C','LARGEST-D':'SECTOR-D','LARGEST-E':'SECTOR-E','LARGEST-F':'SECTOR-F'};
 const evidence='Synthetic approved borrower segment assignment or scope exclusion';
 d.defaultSegmentMembers=d.singleNameBorrowers.map(({borrower})=>({borrower,segmentId:segments[borrower]??'OUT_OF_SCOPE',evidence}));
 d.defaultSegmentExposures=[['SECTOR-A',140,2],['SECTOR-B',100,1],['SECTOR-C',90,1],['SECTOR-D',90,1],['SECTOR-E',90,1],['SECTOR-F',50,1]]
  .map(([segmentId,openingExposure,borrowerCount],i)=>({segmentId,openingExposure:String(openingExposure),borrowerCount:String(borrowerCount),tiePriority:String(i+1),evidence:'Synthetic independent segment exposure control'}));
 d.segmentDefaultControls={dimension:'SECTOR',severities:'BASELINE,MEDIUM,SEVERE',segmentCount:'6',
  approval:'Synthetic approved whole-borrower sector classification, gross concentration exposure basis and cutoff tie priority'};
 return d;
}

export function marketAnnexCase(){
 const d=eligibleCapitalCase();
 // A reconciled EUR liability makes depreciation adverse in the synthetic reverse case.
 d.positions.find(x=>x.currency==='EUR').openingMillions='5';
 d.controls.fxLiabilityTotal='53.4';
 d.annexFxControls={directions:'DEPRECIATION,APPRECIATION',severities:'BASELINE,MEDIUM,SEVERE',reverse:'YES',maxDepreciationPct:'1000',
  approval:'Synthetic approved uniform FX shocks at constant yields and 3% Tier 1 / RWA reverse test on a frozen 60-day book'};
 d.annexIrControls={shapes:'PARALLEL_UP,PARALLEL_DOWN,STEEPEN,INVERT',parallelSeverities:'BASELINE,MEDIUM,SEVERE',curveConvention:'LINEAR_FLAT_ENDS',
  approval:'Synthetic approved INR curve anchors, fixed other curves and RWA, position-level contractual proxy and banking book EVE and NII'};
 return d;
}

export function equityAnnexCase(){
 const d=eligibleCapitalCase();
 const scope='LISTED_INR_NONFINANCIAL_NONAFFILIATE_HFT_LONG';
 d.equityPositions=[
  {id:'EQ-A',quantity:'1000000',inrPrice:'150',issuerOwnershipPct:'2',scope,specificFloorConfirmed:'YES',evidence:'Synthetic custody, exchange close and scope review'},
  {id:'EQ-B',quantity:'500000',inrPrice:'100',issuerOwnershipPct:'1',scope,specificFloorConfirmed:'YES',evidence:'Synthetic custody, exchange close and scope review'}
 ];
 d.equityControls={fairValue:'20',controlEvidence:'Independent synthetic GL fair value and issuer scope control',approval:'Synthetic approved point-in-time valuation and capital sensitivity',severities:'BASELINE,MEDIUM,SEVERE'};
 d.balance.glAssets=String(Number(d.balance.glAssets)+20);
 return d;
}

export function liquidityAnnexCase(){
 const d=equityAnnexCase();
 d.liquidityControls={openingCash:'20',currency:'INR',perimeterEvidence:'Synthetic INR liquidity inventory and complete cash-flow perimeter for this sensitivity',
  cashEvidence:'Synthetic independent available operational cash control, excludes securities',calendarEvidence:'Synthetic Monday-Friday settlement calendar with no additional holidays in scope',holidays:'',
  approval:'Synthetic standalone cash-flow stress; same-day flows net, no RBI emergency funding and no assumed management actions'};
 d.liquidityScenarios=[
  {type:'INSTITUTION',severity:'BASELINE',endDate:'2026-10-14',approval:'Synthetic approved five-business-day institution run timing'},
  {type:'MARKET',severity:'MEDIUM',endDate:'2026-11-07',approval:'Synthetic market event and liquidation timing'},
  {type:'COMBINED',severity:'SEVERE',endDate:'2026-11-07',approval:'Synthetic independently designed combined stress timing'}
 ];
 const values=[
  ['LIQ-RETAIL','RETAIL_STABLE',100,'08','08','08'],
  ['LIQ-WHOLESALE','WHOLESALE_UNSTABLE',40,'14','12','09'],
  ['LIQ-PAY','CONTRACT_OUT',14,'08','08','08'],
  ['LIQ-BOND','HFT_BOND_AA',30,'09','10','13'],
  ['LIQ-CREDIT','COMMIT_CORPORATE_PSE_MDB',50,'17','17','12'],
  ['LIQ-IN','CONTRACT_IN',7,'20','20','28'],
  ['LIQ-MARGIN','MARGIN',0,'12','11','09',3,7,12],
  ['LIQ-LIEN','ENCUMBERED',25,'09','09','09']
 ];
 d.liquidityPositions=values.map(([id,category,amount,i,m,c,b='',u='',v=''])=>({id,sourceId:id+'-SOURCE',category,amount:String(amount),
  institutionDate:'2026-10-'+i,marketDate:'2026-10-'+m,combinedDate:'2026-10-'+c,marginBaseline:String(b),marginMedium:String(u),marginSevere:String(v),
  evidence:category==='MARGIN'?'Synthetic independently supplied historical margin look-back results':'Synthetic reconciled cash-flow source and availability classification'}));
 d.liquidityReconciliation=values.map(([,category,amount])=>({category,amount:String(amount),records:'1',evidence:'Synthetic independent source control'}));
 return d;
}

export function capitalLiquidityCase(){
 const d=liquidityAnnexCase();
 for(const [id,q] of [['EQ-SALE',5000000],['EQ-PLEDGE',4000000]])
  d.equityPositions.push({...d.equityPositions[0],id,quantity:String(q),inrPrice:'100',evidence:'Synthetic separately controlled freely available security lot'});
 d.equityControls.fairValue='110';
 d.balance.glAssets=String(Number(d.balance.glAssets)+90);
 d.liquidityActionControls={severity:'SEVERE',fundingTreatment:'SECURED_LOAN_NO_INCREMENTAL_RWA',
  approval:'Synthetic approvals for separate sale and secured borrowing, modelled without incremental counterparty RWA on the borrowing liability'};
 d.liquidityActions=[
  {assetId:'EQ-SALE',action:'SALE',settlement:'2026-10-08',proceeds:'40',evidence:'Synthetic approved full-lot sale with 20% implied discount'},
  {assetId:'EQ-PLEDGE',action:'PLEDGE',settlement:'2026-10-09',proceeds:'32',haircutPct:'20',annualRatePct:'12',repaymentDate:'2026-11-20',evidence:'Synthetic committed secured facility, 20% collateral haircut, net new cash and ACT/365 cost'}
 ];
 return d;
}

export function marginLookbackCase(){
 const d=capitalLiquidityCase();
 const dates=[];
 for(let t=Date.parse(d.asOf)-86400000;dates.length<1000;t-=86400000){
  const x=new Date(t);
  if(![0,6].includes(x.getUTCDay()))dates.unshift(x.toISOString().slice(0,10));
 }
 d.marginLookbackHistory=dates.flatMap((date,i)=>{
  const x=i<950?3:i<990?7:i<999?12:20;
  return [{date,setId:'SET-01',netOutflow:String(x),source:'Synthetic current-book historical factor replay margin extract'},
   {date,setId:'SET-03',netOutflow:'-2',source:'Synthetic coincident receipt on separate legally controlled set'}];
 });
 d.marginLookbackSets=[
  {setId:'SET-01',signedTotal:'3258',evidence:'Independent synthetic signed total'},
  {setId:'SET-03',signedTotal:'-2000',evidence:'Independent synthetic signed total'}
 ];
 d.marginLookbackControls={targetId:'LIQ-MARGIN',observationCount:'1000',windowStart:dates[0],windowEnd:dates.at(-1),currency:'INR',horizonDays:'1',
  approval:'Synthetic approved independent portfolio historical simulation and legal netting scope; cross-set inflows excluded',
  calendarEvidence:'Synthetic complete weekday observation calendar independently counted'};
 const margin=d.liquidityPositions.find(x=>x.category==='MARGIN');
 for(const k of ['marginBaseline','marginMedium','marginSevere'])delete margin[k];
 return d;
}

export function marginReplayCase(){
 const d=marginLookbackCase(),previous=d.marginLookbackControls;
 d.regulatoryReview={fxDisposition:'OPEN',fxEvidence:'',cvaDisposition:'OPEN',cvaEvidence:''};
 const dates=d.marginLookbackHistory.filter(x=>x.setId==='SET-01').map(x=>x.date);
 delete d.marginLookbackControls;delete d.marginLookbackSets;delete d.marginLookbackHistory;
 d.marginReplayFactors=dates.map((date,i)=>({date,inrBps:String(i<950?-60:i<990?-120:i<999?-240:-300),usdBps:'10',usdInrPct:'-1',
  source:'Synthetic aligned Treasury market history'}));
 d.marginReplayControls={targetId:'LIQ-MARGIN',observationCount:'1000',windowStart:previous.windowStart,windowEnd:previous.windowEnd,
  sumInrBps:'-64260',sumUsdBps:'10000',sumFxPct:'-1000',approval:'Synthetic approved fixed-current-book delta valuation and next-day INR cash settlement',
  controlEvidence:'Independent synthetic market panel count, dates and signed factor totals'};
 d.marginReplayTerms=['SET-01','SET-03'].map(setId=>({setId,postingThreshold:'0',receivingThreshold:'0',mta:'0',settlementDays:'1',
  evidence:'Synthetic approved agreement extract and same-date margin statement'}));
 return d;
}
