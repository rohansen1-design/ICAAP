import {aprilRuleVerification,assessAprilBilateralRepo,assessAprilCashSettlements,assessAprilStatutoryEvidence,reconcileAprilInventory,reconcileAprilOverlays,reconcileAprilProvisionBasis} from './regulatory-engine/april-release-controls.mjs';
import {assessCapitalOverlays} from './regulatory-engine/capital-overlays.mjs';
import {adcFields,finishedPropertyFields,otherPropertyFields} from './regulatory-engine/real-estate-2027.mjs';
import {specialisedFields} from './regulatory-engine/specialised-lending-2027.mjs';
import {retailFields} from './regulatory-engine/retail-2027.mjs';
import {financialCrmFields} from './regulatory-engine/financial-crm-2027.mjs';
import {ratingRegisterFields} from './regulatory-engine/rating-register-2027.mjs';
import {applyGuarantees,guaranteeFields} from './regulatory-engine/guarantee-2027.mjs';
import {leverageDisclosure} from './regulatory-engine/leverage-disclosure-2027.mjs';
import {legacyLeveragePresentation,calculateLeverage,leverageFields} from './regulatory-engine/leverage-2027.mjs';
import {assessCoveredCapitalWithProvisions,assessEligibleCapital,capitalFields} from './regulatory-engine/eligible-capital.mjs';
import {calculateIrMarket,irMarketFields} from './regulatory-engine/ir-market-2027.mjs';
import {calculateEquity,equityFields} from './regulatory-engine/equity-2027.mjs';
import {calculateCva,cvaFields} from './regulatory-engine/cva-2027.mjs';
import {calculateCcr,ccrFields} from './regulatory-engine/ccr-2027.mjs';
import {calculateOperationalRisk,financeFields} from './regulatory-engine/op-risk-2027.mjs';
import {calculateCredit2027} from './regulatory-engine/credit-2027.mjs';
import {calculateFx2027} from './regulatory-engine/fx-2027.mjs';
import {creditPortfolio} from './credit-2027-samples/portfolio.mjs';

import {reconcileExcludedHoldings} from './regulatory-engine/capital-deduction-waterfall.mjs';

export const inputs = {
 capitalHoldingRiskWeights:'holdingId riskWeightPct approval evidence',
 capitalHoldingExclusions:'holdingId sourceId instrumentId book excludedAmount rwaInventoryExcluded evidence',
 ...retailFields,
 financialCollateral:financialCrmFields,
 ratingRegister:ratingRegisterFields,
 guarantees:guaranteeFields,
 ...leverageFields,
 disclosureControls:'asOf scope regime policyEvidence statementEvidence adjustmentNarrative',
 ...Object.fromEntries(Object.entries(capitalFields).map(([key,fields])=>[key,fields.join(' ')])),
 ...ccrFields,
 ...cvaFields,
 ...equityFields,
 ...irMarketFields,
 facilities:otherPropertyFields+' '+finishedPropertyFields+' '+adcFields+' '+specialisedFields+' id borrowerId groupId sectorId segmentEvidence npaSecurity npaEvidence specificProvision partialWriteOff npaGrossBasis writeOffEvidence propertyDependentRepayment source classification msmeTreatment msmeEvidence msmePolicyEvidence msmeGroupTurnover msmeTurnoverEvidence retailProduct retailEvidence beneficiaryId sovereignType directClaim sovereignEvidence bankEligibility bankEvidence bankMaturityEvidence bankRatingReview originationDate currency status domesticScope drawn undrawn ratingRoute registerEvidence substitutionEvidence facilityMaturity ratingStatus rating odrPct ratingEligibility ratingEvidence odrEvidence ratingHistory historyEvidence withdrawalReason withdrawalReview ratingSubstitution systemExposure systemEvidence originationValue currentRealisableValue purchasePrice loanOrdinal qualifyingPurchase propertyEvidence guaranteeId financialCollateralId collateralExposure crmAllocationStatus crmAllocationEvidence crmRatingReview commitmentType commitmentEvidence collateralId',
 collateral:'id type asOf currency amount eligibility evidence',
 creditControls:'asOf scope drawn undrawn evidence',
 positions:'id tradeId currency type quantity unit evidence certainCall likelyIrrecoverable entityId operation positionQuarter structuralStatus',
 benchmarks:'currency unit rate date evidence',
 fxControls:'rowCount cutoffEvidence unsupported scopeEvidence reconciliationEvidence optionMethod purchasedOnly optionCount optionInventoryEvidence',
 finance:financeFields,
 opControls:'standaloneBucket1 noScopeAdjustments evidence',
 options:'id currency quoteCurrency direction side style quantity strike maturity evidence hedgeStatus marketValueInrCrore valuationDate valuationEvidence hedgeId hedgeEvidence forwardRate forwardDate forwardEvidence forwardUnavailable'
};
export const single = new Set(['creditControls','fxControls','opControls','ccrControls','cvaControls','equityControls','irMarketControls','capitalControls','leverageControls','disclosureControls','retailControls']);

export function aprilDemo() {
 const {controls,...credit}=creditPortfolio();
 const asOf=credit.asOf,scope=credit.scope;
 const ccrControls={asOf,scope,tradeCount:2,netMtm:3,methodEvidence:'Synthetic SA-CCR election',
  reconciliationEvidence:'Synthetic open trade count and valuation control'};
 const ccrSets=[{id:'SET-1',borrowerId:'NBFC-A',riskFacilityId:'NBFC-1',riskEvidence:'Synthetic counterparty weight review',
  nettingStatus:'ENFORCEABLE',nettingEvidence:'Synthetic close-out opinion',marginMode:'DAILY_BILATERAL_CASH_INR',
  marginDate:asOf,marginEvidence:'Synthetic dated margin statement and CSA',variationMargin:2,netIndependentCollateral:0,
  threshold:0,minimumTransfer:.1,estimatedMpor:10,standardFloorEvidence:'Synthetic floor review',
  zeroIncurredCvaEvidence:'Synthetic accounting reconciliation'}];
 const ccrTrades=[
  {id:'FWD-1',setId:'SET-1',product:'FX_FORWARD',asOf,maturity:'2028-03-31',notional:100,mtm:2,
   valuationEvidence:'Synthetic forward valuation',termsEvidence:'Synthetic forward confirmation and translated foreign leg'},
  {id:'IRS-1',setId:'SET-1',product:'FIXED_FLOAT_IR_SWAP',asOf,start:asOf,maturity:'2028-03-31',
   notional:100,mtm:1,valuationEvidence:'Synthetic swap valuation',termsEvidence:'Synthetic swap confirmation'}
 ];
 const cvaControls={asOf,scope,method:'REDUCED_BA_CVA',perimeterEvidence:'Synthetic covered inventory control',
  methodEvidence:'Synthetic reduced BA-CVA decision'};
 const cvaCounterparties=[{borrowerId:'NBFC-A',sector:'FINANCIAL',issuerCreditQuality:'NR',
  issuerEvidence:'Synthetic issuer ratings search',sectorEvidence:'Synthetic sector policy and mapping'}];
 const cvaMaturity=ccrTrades.map(t=>({tradeId:t.id,method:'FINAL_MATURITY_FALLBACK',floorTreatment:'STANDARD_ONE_YEAR',
  evidence:'Synthetic final payment date, schedule fallback and floor review'}));
 const equityPositions=[{id:'EQ-1',asOf,scope,market:'IN',instrument:'Synthetic equity',
  type:'LISTED_CASH_EQUITY',side:'LONG',value:10,book:'HFT',classificationEvidence:'Synthetic trading inventory',
  valuationEvidence:'Synthetic closing exchange mark'}];
 const equityControls={asOf,scope,rowCount:1,grossValue:10,perimeterEvidence:'Synthetic equity inventory scope',
  reconciliationEvidence:'Synthetic trading book control'};
 const irMarketPositions=[{id:'GSEC-1',instrument:'Synthetic INR sovereign',issuerType:'CENTRAL_GOVT',
  currency:'INR',side:'LONG',asOf,scope,maturity:'2028-03-31',faceValue:10,couponPct:0,paymentsPerYear:1,
  yieldPct:0,dirtyValue:10,termsEvidence:'Synthetic bullet terms',valuationEvidence:'Synthetic closing mark',book:'HFT'}];
 const irMarketControls={asOf,scope,rowCount:1,grossDirtyValue:10,scopeEvidence:'Synthetic sovereign trading book',
  reconciliationEvidence:'Synthetic trading-book control'};
 const irDerivativeTerms=[
  {tradeId:'FWD-1',asOf,scope,book:'HFT',bookEvidence:'Synthetic trading inventory',receiveCurrency:'USD',
   payCurrency:'INR',receiveNominal:12500000,payNominal:980000000,receiveFairValue:100,payFairValue:98,receiveYieldPct:0,payYieldPct:0,
   valuationEvidence:'Synthetic principal PV and translation',termsEvidence:'Synthetic forward confirmation'},
  {tradeId:'IRS-1',asOf,scope,book:'HFT',bookEvidence:'Synthetic trading inventory',receiveCurrency:'INR',
   payCurrency:'INR',receiveFairValue:100,payFairValue:100,receiveYieldPct:0,payYieldPct:0,fixedSide:'PAY',
   fixedCouponPct:5,paymentsPerYear:1,nextReset:'2027-07-01',valuationEvidence:'Synthetic notional-leg PV',
   termsEvidence:'Synthetic vanilla swap confirmation'}
 ];
 const debtEligibility={paidUp:'YES',rupee:'YES',subordinated:'YES',unsecured:'YES',noFunding:'YES',
  lossAbsorption:'YES',noRedemptionIncentive:'YES',eligibleTerms:'YES'};
 const capitalInstruments=[
  {id:'EQ-CAP',kind:'COMMON_EQUITY',gross:100,eligibleTerms:'YES',evidence:'Synthetic share register and GL'},
  {id:'RES-CAP',kind:'RESERVES',gross:25,eligibleTerms:'YES',evidence:'Synthetic statutory reserves GL'},
  {...debtEligibility,id:'AT1-CAP',kind:'AT1_DEBT',gross:10,issueDate:'2024-04-01',perpetual:'YES',
   discretionaryPayments:'YES',evidence:'Synthetic AT1 issue and legal review'},
  {...debtEligibility,id:'T2-CAP',kind:'TIER2_DEBT',gross:20,issueDate:'2023-04-01',maturityDate:'2030-04-01',
   evidence:'Synthetic Tier 2 issue and legal review'}
 ];
 const capitalAdjustments=[{id:'GW-CAP',kind:'GOODWILL',gross:5,dtl:1,dtlExtinguished:'YES',
  notAlreadyReflected:'YES',evidence:'Synthetic goodwill and associated DTL schedule'}];
 const capitalControls={asOf,scope:'DOMESTIC_SOLO',scopeEvidence:'Synthetic domestic solo review',
  commonEquity:100,reserves:25,at1Debt:10,tier2Debt:20,generalProvisions:0,grossGoodwill:5,
  grossIntangible:0,lossDta:0,eligibleDtl:1,controlEvidence:'Synthetic independent GL and debt register'};
 const leverageControls={asOf,scope,grossAccountingAssets:673.8,loanAssets:470.8,otherAssets:200,
  derivativeAssets:3,assetDeduction:4,evidence:'Synthetic balance sheet bridge',noSftEvidence:'Synthetic zero SFT register',
  obsScopeEvidence:'Synthetic commitment control and zero other OBS',derivativePolicyEvidence:'Synthetic gross unadjusted fair values'};
 const leverageMargins=[{setId:'SET-1',asOf,treatment:'NO_VM_OFFSET',evidence:'Synthetic no VM relief and no posted margin adjustment'}];
 const disclosureControls={asOf,scope,regime:'DOMESTIC_NON_DSIB_NO_OVERLAYS',policyEvidence:'Synthetic scope and minimum review',
  statementEvidence:'Synthetic published accounting assets',adjustmentNarrative:'Derivative fair values are replaced by leverage exposure. Deducted goodwill and converted commitments explain the remaining movements.'};
 return {...credit,retailUniverse:[],retailControls:{asOf,scope,candidateCount:0,grossExposure:0},financialCollateral:[],ratingRegister:[],guarantees:[],disclosureControls,leverageControls,leverageMargins,capitalInstruments,capitalAdjustments,capitalHoldings:[],capitalHoldingExclusions:[],capitalHoldingRiskWeights:[],capitalControls,irDerivativeTerms,irMarketPositions,irMarketControls,equityPositions,equityControls,cvaControls,cvaCounterparties,cvaMaturity,ccrControls,ccrSets,ccrTrades,creditControls:controls,fxControls:{rowCount:4,cutoffEvidence:'Treasury cutoff',
  unsupported:'NONE',scopeEvidence:'Treasury inventory',reconciliationEvidence:'Treasury control'},
  positions:[{id:'FX-1',currency:'USD',type:'ASSET',quantity:1000000,unit:'USD',evidence:'Synthetic Treasury extract'},
   {id:'FX-2',currency:'USD',type:'LIABILITY',quantity:12500000,unit:'USD',evidence:'Synthetic USD funding position'},
   {id:'FX-3',tradeId:'FWD-1',currency:'USD',type:'RECEIVE',quantity:12500000,unit:'USD',evidence:'Synthetic forward receive principal'},
   {id:'FX-4',tradeId:'FWD-1',currency:'INR',type:'PAY',quantity:980000000,unit:'INR',evidence:'Synthetic forward pay principal'}],
  opControls:{standaloneBucket1:'YES',noScopeAdjustments:'YES',evidence:'Synthetic scope and group review'},
  finance:[2027,2026,2025].map(year=>({yearEnd:year+'-03-31',scope:'SOLO',interestIncome:50,interestExpense:20,
   interestAssets:1000,dividendIncome:1,feeIncome:5,feeExpense:3,otherIncome:2,otherExpense:4,
   tradingPnl:year===2026?-2:2,bankingPnl:-1,mappingEvidence:'Synthetic schedule mapping',reconciliationEvidence:'Synthetic finance control'})),
  benchmarks:[{currency:'USD',rate:80,unit:'USD',date:credit.asOf,evidence:'Synthetic benchmark'}],options:[]};
}

export function calculateAprilModules(data,useRegister=false) {
 const credit=calculateCredit2027({...data,controls:data.creditControls},useRegister);
 const fx=calculateFx2027({...data,controls:data.fxControls});
 return {credit,fx};
}

export function calculateAprilV2(data,useRegister=false) {
 const {credit,fx}=calculateAprilModules(data,useRegister);
 const fxCharge=fx.result?.capitalCharge??null;
 const fxRwa=fxCharge===null?null:fxCharge*12.5;
 const rows=[
  {id:'credit',label:'Covered credit RWA',rwa:credit.creditRwa,rule:credit.rule.source},
  {id:'fx',label:'FX market RWA',rwa:Number.isFinite(fxRwa)?fxRwa:null,
   capitalCharge:fxCharge,multiplier:12.5,clause:'39–40',rule:fx.rule.source}
 ];
 const available=rows.every(row=>row.rwa!==null);
 const subtotal=available?rows.reduce((sum,row)=>sum+row.rwa,0):null;
 return {credit,fx,bridge:{rows,coveredSubtotal:Number.isFinite(subtotal)?subtotal:null,totalRwa:null,
  pending:['Remaining credit and CRM treatments','Counterparty credit risk','CVA','Interest-rate market risk',
   'Equity market risk','Operational risk']}};
}

export function calculateAprilV3(data,useRegister=false) {
 const {credit,fx,bridge}=calculateAprilV2(data,useRegister);
 const operational=calculateOperationalRisk(data);
 bridge.pending=bridge.pending.filter(item=>item!=='Operational risk');
 bridge.rows.push({id:'operational',label:'Operational risk RWA',rwa:operational.result?.rwa??null,
  capitalCharge:operational.result?.capitalCharge??null,multiplier:12.5,rule:operational.rule.source});
 bridge.coveredSubtotal=bridge.coveredSubtotal===null||!operational.result?null:bridge.coveredSubtotal+operational.result.rwa;
 return {credit,fx,operational,bridge};
}

export function calculateAprilV4(data,useRegister=false) {
 const {credit,fx,operational,bridge}=calculateAprilV3(data,useRegister);
 const ccr=calculateCcr(data,credit);
 bridge.pending=bridge.pending.filter(item=>item!=='Counterparty credit risk');
 bridge.rows.push({id:'ccr',label:'Covered counterparty credit RWA',rwa:ccr.rwa,rule:ccr.rule.source});
 bridge.coveredSubtotal=bridge.coveredSubtotal===null||ccr.rwa===null?null:bridge.coveredSubtotal+ccr.rwa;
 return {credit,fx,operational,ccr,bridge};
}

export function calculateAprilV5(data,useRegister=false) {
 const {credit,fx,operational,ccr,bridge}=calculateAprilV4(data,useRegister);
 const cva=calculateCva(data,ccr);
 bridge.pending=bridge.pending.filter(item=>item!=='CVA');
 bridge.rows.push({id:'cva',label:'Covered CVA risk RWA',rwa:cva.result?.rwa??null,
  capitalCharge:cva.result?.capitalCharge??null,multiplier:12.5,rule:cva.rule.source});
 bridge.coveredSubtotal=bridge.coveredSubtotal===null||!cva.result?null:bridge.coveredSubtotal+cva.result.rwa;
 return {credit,fx,operational,ccr,cva,bridge};
}

export function calculateAprilV6(data,useRegister=false) {
 const previous=calculateAprilV5(data,useRegister);
 const equity=calculateEquity(data);
 return {...previous,equity};
}

export function calculateAprilV7(data,useRegister=false) {
 return {...calculateAprilV6(data,useRegister),irMarket:calculateIrMarket(data)};
}

export function calculateAprilV8(data,useRegister=false) {
 const previous=calculateAprilV6(data,useRegister);
 const irMarket=calculateIrMarket(data,true);
 if(previous.ccr.rwa===null){
  irMarket.questions.push({field:'irInventory',row:null,question:'Resolve the linked treasury trade reconciliation and evidence first.'});
  irMarket.specificCharge=irMarket.generalCharge=null;
 }
 return {...previous,irMarket};
}

const marketRule='https://www.rbi.org.in/scripts/images/FMRD160926_C1.jpg';

export function calculateAprilV9(data,useRegister=false) {
 const previous=calculateAprilV8(data,useRegister);
 const {fx,equity,irMarket}=previous;
 const questions=[];
 for(const trade of (data.ccrTrades??[]).filter(row=>row.product==='FX_FORWARD')){
  const terms=(data.irDerivativeTerms??[]).filter(row=>row.tradeId===trade.id);
  const linked=(data.positions??[]).filter(row=>row.tradeId===trade.id);
  const matched=terms.length===1&&linked.length===2&&['receive','pay'].every(side=>{
   const term=terms[0];
   const nominal=Number(term[side+'Nominal']);
   return Number.isFinite(nominal)&&nominal>0&&linked.some(position=>
    position.type===side.toUpperCase()&&position.currency===term[side+'Currency']&&
    position.unit===position.currency&&Number(position.quantity)===nominal);
  });
  if(!matched)questions.push({field:'marketForward',row:trade.id,question:'Reconcile both FX forward principal legs to the nominal FX position extract and trade confirmation.'});
 }
 const irCharge=irMarket.generalCharge===null||irMarket.specificCharge===null?null:
  irMarket.generalCharge+irMarket.specificCharge;
 const rows=[
  {id:'ir',label:'Interest-rate market RWA',baseCharge:irCharge,scalar:1.3},
  {id:'equity',label:'Equity market RWA',baseCharge:equity.baseCharge,scalar:3.5},
  {id:'fx',label:'FX market RWA',baseCharge:questions.length?null:fx.result?.capitalCharge??null,scalar:1.2}
 ].map(row=>{
  const capitalCharge=row.baseCharge===null?null:row.baseCharge*row.scalar;
  const rwa=capitalCharge===null?null:capitalCharge*12.5;
  if(rwa!==null&&!Number.isFinite(rwa))questions.push({field:'marketAmount',row:row.id,question:'Resolve the numeric range of the market-risk charge.'});
  return {...row,capitalCharge:Number.isFinite(capitalCharge)?capitalCharge:null,
   rwa:Number.isFinite(rwa)?rwa:null,multiplier:12.5,clause:'39–40',rule:marketRule};
 });
 const sum=rows.reduce((total,row)=>total+row.rwa,0);
 const marketRwa=questions.length||rows.some(row=>row.rwa===null)||!Number.isFinite(sum)?null:sum;
 const market={questions,rows,rwa:marketRwa,capitalCharge:marketRwa===null?null:marketRwa/12.5,rule:marketRule};
 const nonmarket=previous.bridge.rows.filter(row=>row.id!=='fx');
 const subtotal=nonmarket.reduce((total,row)=>total+row.rwa,marketRwa);
 const bridge={...previous.bridge,rows:[...nonmarket,...rows],
  coveredSubtotal:marketRwa===null||nonmarket.some(row=>row.rwa===null)||!Number.isFinite(subtotal)?null:subtotal,
  pending:['Broader credit and CRM treatments','Broader market-risk instrument and option coverage',
   'Broader CCR and CVA treatments','Broader operational-risk treatments']};
 return {...previous,bridge,market};
}

export function calculateAprilV10(data,useRegister=false) {
 const previous=calculateAprilV9(data,useRegister);
 const assessment=assessEligibleCapital({...data,capitalControls:data.capitalControls??{}},
  {totalRwa:null,creditRwa:null,numeratorOnly:true});
 const capital={...assessment,rule:'https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13159',
  questions:assessment.questions.map(item=>({...item,row:data[item.section]?.[item.row]?.id??item.row,question:item.message})),
  capitalRatio:null,leverageRatio:null};
 return {...previous,capital};
}

export function calculateAprilV11(data,useRegister=false) {
 const previous=calculateAprilV10(data,useRegister);
 return {...previous,leverage:calculateLeverage(data,previous)};
}

export function aprilQuarterEndDemo(to='2027-06-30') {
 const data=aprilDemo();
 const from=data.asOf;

 for(const value of Object.values(data)){
  for(const row of Array.isArray(value)?value:[value]){
   if(!row||typeof row!=='object')continue;
   for(const key of ['asOf','date','marginDate','valuationDate','forwardDate']){
    if(row[key]===from)row[key]=to;
   }
  }
 }
 if(to==='2027-09-30')data.irDerivativeTerms.find(row=>row.tradeId==='IRS-1').nextReset='2027-10-01';
 data.asOf=to;
 return data;
}

export function calculateAprilV12(data,useRegister=false) {
 const previous=calculateAprilV11(data,useRegister);
 return {...previous,leverageDisclosure:leverageDisclosure(data,previous.leverage)};
}

export function aprilHoldingDemo() {
 const data=aprilDemo();
 data.capitalHoldings=[{id:'HOLD-01',issuerId:'INS-01',instrumentId:'INS-EQUITY-01',tier:'CET1',carryingValue:13,
  ownershipPct:5,reciprocal:'NO',book:'BANKING',eligibility:'DIRECT_NONAFFILIATE_NO_MANDATORY_CET1_DEDUCTION',
  evidence:'Synthetic ordinary equity in an unconsolidated non-affiliate insurer, reviewed for special deductions'}];
 Object.assign(data.capitalControls,{holdingsGross:13,holdingsEvidence:'Synthetic custody and GL control',
  holdingActivation:'COVERED_BANKING_HOLDINGS',holdingActivationEvidence:'Synthetic scope and no speculative unlisted equity',
  holdingLeverageAssetDeduction:.9,holdingLeverageEvidence:'Synthetic investment carrying amount within other GL assets'});
 data.capitalHoldingRiskWeights=[{holdingId:'HOLD-01',riskWeightPct:250,approval:'INDEPENDENT_REVIEW_APPROVED',evidence:'Synthetic ordinary equity classification under April credit risk Table 8'}];
 data.capitalHoldingExclusions=[{holdingId:'HOLD-01',sourceId:'CUSTODY-01',instrumentId:'INS-EQUITY-01',book:'BANKING',
  excludedAmount:13,rwaInventoryExcluded:'YES',evidence:'Synthetic excluded custody inventory'}];
 data.leverageControls.assetDeduction+=.9;
 return data;
}

export function aprilTradingHoldingDemo(){
 const data=aprilHoldingDemo(),holding=data.capitalHoldings[0];
 holding.book='HFT';
 data.capitalHoldingExclusions[0].book='HFT';
 data.capitalHoldingRiskWeights=[];
 data.capitalHoldingMarketPositions={equityPositions:[{...data.equityPositions[0],id:'HFT-EQUITY-01',holdingId:holding.id,
  instrument:holding.instrumentId,value:holding.carryingValue,residualEligibility:'INDEPENDENT_REVIEW_APPROVED',residualEvidence:'Synthetic holding market terms'}]};
 return data;
}

export function guaranteedNbfcDemo() {
 const data=aprilDemo();
 const facility=data.facilities.find(row=>row.id==='NBFC-1');
 Object.assign(facility,{guaranteeId:'GOV-1',ratingHistory:'WITHDRAWN',historyEvidence:'Synthetic ECRA withdrawal notice',
  withdrawalReason:'Mandate ended',withdrawalReview:'CONFIRMED_UNRATED'});
 data.guarantees=[{id:'GOV-1',facilityId:facility.id,asOf:data.asOf,scope:data.scope,
  guarantorType:'STATE_GOVT',currency:'INR',coveredAmount:100,coverage:'PRO_RATA_ALL_PAYMENTS',
  direct:'YES',irrevocable:'YES',unconditional:'YES',timelyPayment:'YES',enforceability:'YES',
  noMismatch:'YES',noMaterialityThreshold:'YES',evidence:'Synthetic direct state guarantee and documented legal review'}];
 return data;
}

export function calculateAprilV13(data,useRegister=false) {
 const previous=calculateAprilV12(data,useRegister);
 const credit=applyGuarantees(data,previous.credit,['SPLIT_CRM','SOVEREIGN','BANK','RETAIL','MSME','SPECIALISED','ADC','FINISHED_PROPERTY','OTHER_PROPERTY'].includes(useRegister));
 const rows=previous.bridge.rows.map(row=>row.id==='credit'?{...row,rwa:credit.creditRwa}:row);
 const coveredSubtotal=previous.bridge.coveredSubtotal===null||credit.creditRwa===null?null:
  previous.bridge.coveredSubtotal+(credit.creditRwa-previous.credit.creditRwa);
 return {...previous,credit,bridge:{...previous.bridge,rows,coveredSubtotal:Number.isFinite(coveredSubtotal)?coveredSubtotal:null}};
}

export function calculateAprilV14(data) {
 return calculateAprilV13(data,true);
}

export function financialCrmDemo() {
 const data=aprilDemo();
 const facility=data.facilities.find(row=>row.id==='CORP-1');
 Object.assign(facility,{financialCollateralId:'SEC-1',crmRatingReview:'NOT_REFLECTED',facilityMaturity:'2031-04-01'});
 data.financialCollateral=[{id:'SEC-1',facilityId:facility.id,asOf:data.asOf,type:'INR_GOVT_SECURITY',
  currency:'INR',marketValueInr:20,instrumentMaturity:'2029-04-01',protectionStart:'2026-04-01',
  protectionEnd:'2029-04-01',revaluationDays:1,valuationEvidence:'Synthetic price verification',
  maturityEvidence:'Synthetic contractual maturity and option review',legalEvidence:'Synthetic enforceable pledge',
  custodyEvidence:'Synthetic custody and liquidation control',eligible:'YES'}];
 return data;
}

export function calculateAprilV15(data) {
 return calculateAprilV13(data,'CRM');
}

export function mixedCrmDemo() {
 const data=financialCrmDemo();
 const source=guaranteedNbfcDemo().guarantees[0];
 Object.assign(data.facilities[0],{guaranteeId:source.id,collateralExposure:30,
  crmAllocationStatus:'NON_OVERLAPPING',crmAllocationEvidence:'Synthetic legal allocation schedule'});
 data.guarantees=[{...source,facilityId:data.facilities[0].id,coveredAmount:40}];
 return data;
}

export function calculateAprilV16(data) {
 return calculateAprilV13(data,'SPLIT_CRM');
}

export function calculateAprilV17(data) {
 return calculateAprilV13(data,'SOVEREIGN');
}

export function calculateAprilV18(data) {
 return calculateAprilV13(data,'BANK');
}

export function calculateAprilV19(data) {
 return calculateAprilV13(data,'RETAIL');
}

export function calculateAprilV20(data) {
 return calculateAprilV13(data,'MSME');
}

export function calculateAprilV21(data) {
 return calculateAprilV13(data,'SPECIALISED');
}

export function calculateAprilV22(data) {
 return calculateAprilV13(data,'ADC');
}

export function calculateAprilV23(data) {
 return calculateAprilV13(data,'FINISHED_PROPERTY');
}

export const legacyAprilReleaseAssessment=Symbol('legacy April release assessment');

export const legacyAprilEvidence=Symbol('legacy April release evidence');
export const legacyAprilProvisionCalculation=Symbol('legacy April provision calculation');
export const aprilScenarioProvisionBasis=Symbol('April scenario provision basis');

export function calculateApril(data) {
 const result=calculateAprilV13(data,'OTHER_PROPERTY');
 const inventoryControls=data.statutoryControls?reconcileAprilInventory(data,data.statutoryControls.inventory):null;
 const sourceBasis=data.statutoryControls?.provisionBasis;
 const scenarioBasis=data[aprilScenarioProvisionBasis];
 const selectedBasis=scenarioBasis??sourceBasis;
 const provisionEnabled=!data[legacyAprilProvisionCalculation]&&Number(data.capitalControls?.generalProvisions)>0&&(inventoryControls?.ready||scenarioBasis)&&
  ['INCLUDED','EXCLUDED'].includes(selectedBasis?.ccrTreatment)&&String(selectedBasis?.ccrTreatmentEvidence??'').trim()&&
  (!(data.capitalHoldings??[]).some(h=>Number(h.carryingValue)>0)||data.capitalControls?.holdingActivation==='COVERED_BANKING_HOLDINGS');
 if(provisionEnabled&&Number.isFinite(result.credit.creditRwa)&&Number.isFinite(result.ccr.rwa)){
  const capital=assessEligibleCapital(data,{totalRwa:null,creditRwa:null,numeratorOnly:true,aprilProvisionBasis:{ready:true,cap:0}});
  result.capital={...capital,rule:result.capital.rule,
   questions:capital.questions.map(item=>({...item,row:data[item.section]?.[item.row]?.id??item.row,question:item.message})),
   capitalRatio:null,leverageRatio:null};
 }
 const assessment=result.capital.holdingAssessment;
 if(assessment?.residualCoverage&&assessment.reconciliation.working.some(w=>w.residual>0)){
  const residual=assessment.residualCoverage;
  const base=result.bridge.coveredSubtotal;
  result.bridge.holdingResidualBridge={creditRwa:residual.creditRwa,marketRwa:residual.marketRwa,baseCoveredRwa:base,indicativeRwa:base===null||residual.tradingRwaPending?null:base+residual.creditRwa+residual.marketRwa,previewOnly:true,assumption:'Covered RWA excludes the entire holding inventory; independent source reconciliation required'};
 }
 if(result.bridge.holdingResidualBridge){
  const b=result.bridge.holdingResidualBridge;
  const inventory=[...(data.facilities??[]),...(data.positions??[]),...(data.equityPositions??[]),...(data.irMarketPositions??[]),...(data.ccrTrades??[])];
  const holdings=result.capital.holdingWorking;
  const exclusions=data.capitalHoldingExclusions??[];
  const valid=exclusions.length===holdings.filter(h=>h.carryingValue>0).length&&new Set(exclusions.map(e=>e.sourceId)).size===exclusions.length&&holdings.filter(h=>h.carryingValue>0).every(h=>exclusions.filter(e=>e.holdingId===h.id&&e.instrumentId===h.instrumentId&&e.book===h.book&&Math.abs(Number(e.excludedAmount)-h.carryingValue)<1e-8&&e.rwaInventoryExcluded==='YES'&&String(e.evidence??'').trim()&&String(e.sourceId??'').trim()).length===1)&&!inventory.some(row=>exclusions.some(e=>row.id===e.sourceId||row.instrumentId===e.instrumentId||row.instrument===e.instrumentId));
  b.coveredInventoryChecked=valid;
  const w=assessment.waterfall;
  const trading=assessment.reconciliation.working.some(x=>x.residual>0&&holdings.find(h=>h.id===x.holdingId)?.book==='HFT');
  if(trading&&data.capitalHoldingMarketPositions){
   try{
    const rerun=previewCombinedHoldingMarketRerun(data,assessment.reconciliation.working,holdings,data.capitalHoldingMarketPositions);
    const baseMarket=result.market.rows.filter(x=>x.id==='ir'||x.id==='equity').reduce((sum,x)=>sum+x.rwa,0);
    if(result.market.rwa===null||Math.abs(baseMarket-rerun.baseMarketRwa)>1e-7)throw Error('Market RWA base mismatch');
    b.marketRerun=rerun;
    b.marketRwa=rerun.incrementalMarketRwa;
    b.indicativeRwa=b.baseCoveredRwa===null?null:b.baseCoveredRwa+b.creditRwa+b.marketRwa;
   }catch(e){b.marketRerunError=e.message;}
  }
  b.coveredRatios=valid&&(!trading||!!b.marketRerun)&&b.indicativeRwa>0&&result.capital.questions.every(q=>q.field==='holdingsEvidence')?{cet1:100*w.remaining.CET1/b.indicativeRwa,tier1:100*w.tier1/b.indicativeRwa,total:100*w.total/b.indicativeRwa,previewOnly:true}:null;
 }
 const approved=result.capital.approvedHoldingCapital;
 if(approved){
  result.bridge.holdingCapitalBridge={...approved,coveredRwa:result.bridge.coveredSubtotal,ready:false,reason:'Independent source exposure exclusion and leverage denominator reconciliation required'};
  result.bridge.pending=[...result.bridge.pending,'Financial institution holding exposure exclusion and leverage reconciliation'];
  try{
   const exclusions=(data.capitalHoldingExclusions??[]).map(e=>({...e,excludedAmount:e.excludedAmount===''?NaN:Number(e.excludedAmount)}));
   const checked=reconcileExcludedHoldings(result.capital.holdingAssessment.reconciliation.working,result.capital.holdingWorking,exclusions);
   const inventory=[...(data.facilities??[]),...(data.equityPositions??[]),...(data.irMarketPositions??[]),...(data.ccrTrades??[])];
   if(inventory.some(row=>exclusions.some(e=>row.id===e.sourceId||row.instrumentId===e.instrumentId||row.instrument===e.instrumentId)))throw Error('Deducted holding still present in covered RWA inventory');
   result.bridge.holdingCapitalBridge.exclusionCheck={...checked,coveredInventoryChecked:true};
   const candidate={...result.capital,...approved,ready:true,deducted:result.capital.working.filter(w=>['GOODWILL','INTANGIBLE','LOSS_DTA'].includes(w.kind)).reduce((sum,w)=>sum+w.recognised,0)+approved.leverageAssetDeduction};
   const leverage=calculateLeverage(data,{...result,capital:candidate});
   result.bridge.holdingCapitalBridge.leverageCheck={ready:!!leverage.result,questions:leverage.questions,result:leverage.result??null};
   result.bridge.holdingCapitalBridge.coveredRatios=leverage.result&&result.bridge.coveredSubtotal>0?{cet1:100*approved.cet1/result.bridge.coveredSubtotal,tier1:100*approved.tier1/result.bridge.coveredSubtotal,total:100*approved.total/result.bridge.coveredSubtotal,leverage:data[legacyLeveragePresentation]?undefined:leverage.result.indicativeRatioPct,previewOnly:true}:null;
  }catch(e){result.bridge.holdingCapitalBridge.exclusionError=e.message;}
 }
 if(result.capital.preHoldingCapital){
  try{
   const holdings=result.capital.holdingWorking;
   // The whole holding is excluded from source RWA before residual exposures are added back.
   const exclusionInventory=[...holdings,...(result.capital.timingDta??[]).map(w=>({id:w.id,instrumentId:w.id,book:'BANKING',carryingValue:w.gross}))];
   if(new Set(exclusionInventory.map(h=>h.id)).size!==exclusionInventory.length)throw Error('Duplicate identifier in investment and DTA inventory.');
   const excluded=exclusionInventory.map(h=>({holdingId:h.id,carryingValue:h.carryingValue,residual:0,deduction:h.carryingValue}));
   const exclusions=(data.capitalHoldingExclusions??[]).map(e=>({...e,excludedAmount:String(e.excludedAmount??'').trim()?Number(e.excludedAmount):NaN}));
   const checked=reconcileExcludedHoldings(excluded,exclusionInventory,exclusions);
   const inventory=[...(data.facilities??[]),...(data.positions??[]),...(data.equityPositions??[]),...(data.irMarketPositions??[]),...(data.ccrTrades??[])];
   if(inventory.some(row=>exclusions.some(e=>row.id===e.sourceId||row.instrumentId===e.instrumentId||row.instrument===e.instrumentId)))throw Error('Holding already present in covered RWA inventory.');
   if(!Number.isFinite(result.bridge.coveredSubtotal)||result.bridge.coveredSubtotal<=0)throw Error('Resolve base RWA before applying holding adjustments.');
   const provisionInput=provisionEnabled?{creditRwa:result.credit.creditRwa,ccrRwa:result.ccr.rwa,
    ccrTreatment:selectedBasis.ccrTreatment,ccrTreatmentEvidence:selectedBasis.ccrTreatmentEvidence,
    grossProvisions:result.capital.grossGeneralProvisions}:null;
   const holding=assessCoveredCapitalWithProvisions(data,holdings,result.capital.preHoldingCapital,result.capital.timingDta,provisionInput);
   if(holding.provision&&!scenarioBasis&&(!String(sourceBasis.creditRwa??'').trim()||!String(sourceBasis.ccrRwa??'').trim()||
      !Number.isFinite(Number(sourceBasis.creditRwa))||!Number.isFinite(Number(sourceBasis.ccrRwa))||
      Math.abs(Number(sourceBasis.creditRwa)-result.credit.creditRwa-holding.residual.creditRwa)>=1e-7||
      Math.abs(Number(sourceBasis.ccrRwa)-result.ccr.rwa)>=1e-7||!String(sourceBasis.evidence??'').trim()))
    throw Error('Reconcile independent credit RWA after holding residuals and the counterparty default RWA control.');
   const {waterfall:w,residual}=holding;
   const marketRerun=coveredHoldingMarket(data,holding,holdings);
   if(marketRerun)holding.marketRerun=marketRerun;
   result.capital={...result.capital,ready:true,cet1:w.remaining.CET1,at1:w.remaining.AT1,tier1:w.tier1,tier2:w.remaining.TIER2,total:w.total,holdingAssessment:holding,...(holding.provision?{provisions:holding.provision.recognised,provisionCap:holding.provision.cap}:{})};
   result.bridge.coveredSubtotal+=residual.creditRwa+(marketRerun?.incrementalMarketRwa??0);
   const increments={credit:residual.creditRwa,ir:marketRerun?.debt.incrementalMarketRwa??0,equity:marketRerun?.equity.incrementalMarketRwa??0};
   result.bridge.rows=result.bridge.rows.map(row=>increments[row.id]?{...row,rwa:row.rwa+increments[row.id]}:row);
   if(marketRerun)result.bridge.coveredHoldingMarketRwa=marketRerun.incrementalMarketRwa;
   result.bridge.coveredHoldingCreditRwa=residual.creditRwa;
   result.bridge.holdingInventoryCheck=checked;
   const holdingTier1Deduction=holding.preHoldingCapital.CET1+holding.preHoldingCapital.AT1-w.tier1;
   const c=data.capitalControls;
   const assetDeduction=Number(c.holdingLeverageAssetDeduction);
   if(holding.provision&&holdingTier1Deduction===0&&!exclusionInventory.length){
    result.leverage=calculateLeverage(data,result);
    result.leverageDisclosure=leverageDisclosure(data,result.leverage);
   }else if(typeof c.holdingLeverageEvidence==='string'&&c.holdingLeverageEvidence.trim()&&c.holdingLeverageAssetDeduction!==''&&Math.abs(assetDeduction-holdingTier1Deduction)<1e-7){
    result.leverage=calculateLeverage(data,{...result,capital:{...result.capital,deducted:result.capital.deducted+assetDeduction}});
    result.leverageDisclosure=leverageDisclosure(data,result.leverage);
   }
  }catch(error){
   result.capital.questions.push({field:'holdingsEvidence',question:error.message});
  }
 }
 if(data.statutoryControls){
  const inventory=inventoryControls;
  const overlays=reconcileAprilOverlays(data,inventory);
  const provisionBasis=reconcileAprilProvisionBasis(data,result,inventory);
  result.bridge.statutoryControls={inventory,overlays,provisionBasis,ruleVerification:aprilRuleVerification};
  const bilateralRepo=assessAprilBilateralRepo(data,result.credit);
  if(bilateralRepo)result.bridge.statutoryControls.bilateralRepo=bilateralRepo;
  const cashSettlements=assessAprilCashSettlements(data);
  if(cashSettlements)result.bridge.statutoryControls.cashSettlements=cashSettlements;
  if(!data[legacyAprilEvidence]&&data.statutoryControls.releaseEvidence)
   result.bridge.statutoryControls.releaseEvidence=assessAprilStatutoryEvidence(data,result,result.bridge.statutoryControls);
  if(data[legacyAprilProvisionCalculation]&&Number(data.capitalControls?.generalProvisions)>0&&provisionBasis.ready&&
     !(data.capitalHoldings??[]).some(h=>Number(h.carryingValue)>0)&&
     !(data.capitalAdjustments??[]).some(w=>w.kind==='TIMING_DTA'&&Number(w.gross)>0)){
   const capital=assessEligibleCapital(data,{totalRwa:null,creditRwa:provisionBasis.rwa,numeratorOnly:true,aprilProvisionBasis:provisionBasis});
   result.capital={...capital,rule:result.capital.rule,
    questions:capital.questions.map(item=>({...item,row:data[item.section]?.[item.row]?.id??item.row,question:item.message})),
    capitalRatio:null,leverageRatio:null};
   result.leverage=calculateLeverage(data,result);
   result.leverageDisclosure=leverageDisclosure(data,result.leverage);
  }
  if(overlays.ready&&inventory.ready&&result.capital.ready&&result.bridge.coveredSubtotal>0)
   result.bridge.statutoryControls.coveredHeadroom=assessCapitalOverlays({...result.capital,rwa:result.bridge.coveredSubtotal},overlays);
 }
 result.bridge.releaseAssessment=assessAprilRelease(result,{legacy:data[legacyAprilReleaseAssessment],legacyEvidence:data[legacyAprilEvidence]});
 return result;
}

export function assessAprilRelease(result,{legacy=false,legacyEvidence=false}={}){
 const expected=['credit','operational','ccr','cva','ir','equity','fx'];
 const rows=result.bridge.rows;
 const issues=[];
 for(const id of expected){
  const matches=rows.filter(r=>r.id===id);
  if(matches.length!==1||!Number.isFinite(matches[0].rwa)||matches[0].rwa<0)issues.push('Unreconciled RWA component: '+id);
 }
 if(rows.some(r=>!expected.includes(r.id)))issues.push('Unexpected RWA component');
 const sum=rows.reduce((s,r)=>s+r.rwa,0);
 if(!Number.isFinite(result.bridge.coveredSubtotal)||Math.abs(sum-result.bridge.coveredSubtotal)>1e-7)issues.push('Covered subtotal reconciliation failed');
 const amountMatches=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-7;
 if(!legacy){
  const market=Object.fromEntries(result.market.rows.map(row=>[row.id,row.rwa]));
  const holdingMarket=result.capital.holdingAssessment?.marketRerun;
  const sources={
   credit:result.credit.creditRwa===null?null:result.credit.creditRwa+(result.bridge.coveredHoldingCreditRwa??0),
   operational:result.operational.result?.rwa,ccr:result.ccr.rwa,cva:result.cva.result?.rwa,fx:market.fx,
   ir:market.ir===null?null:market.ir+(holdingMarket?.debt.incrementalMarketRwa??0),
   equity:market.equity===null?null:market.equity+(holdingMarket?.equity.incrementalMarketRwa??0)
  };
  for(const row of rows)if(expected.includes(row.id)&&!amountMatches(row.rwa,sources[row.id]))
   issues.push('Source workings mismatch for RWA component: '+row.id);
 }
 const componentReconciliation=issues.length===0;
 const {capital}=result;
 if(!capital.ready||(!legacy&&(!amountMatches(capital.cet1+capital.at1,capital.tier1)||
    !amountMatches(capital.tier1+capital.tier2,capital.total))))issues.push('Eligible capital numerator unresolved');
 if(result.bridge.pending.length)issues.push(...result.bridge.pending);
 if(!legacy){
  if(!Number.isFinite(sum)||sum<=0)issues.push('A positive reconciled statutory denominator is required.');
  const controls=result.bridge.statutoryControls;
  if(controls){
   issues.push(...controls.inventory.issues,...controls.overlays.issues,...controls.provisionBasis.issues,...controls.ruleVerification.issues);
   if(controls.releaseEvidence)issues.push(...controls.releaseEvidence.issues);
   else if(!legacyEvidence)issues.push('Independent class-level CCR reconciliation and dated bank supervisory evidence are missing.');
   if(controls.bilateralRepo){
    issues.push(...controls.bilateralRepo.issues);
    if(controls.bilateralRepo.workings.length)issues.push('Bilateral repo workings await statutory RWA and general-provision basis mapping.');
   }
   if(controls.cashSettlements){
    issues.push(...controls.cashSettlements.issues);
    if(controls.cashSettlements.workings.length)
     issues.push('Cash settlement workings await statutory RWA and general-provision basis mapping.');
   }
   if(!result.leverage.result)issues.push('Leverage exposure or qualifying Tier 1 reconciliation is unresolved.');
  }else{
   issues.push('Bank-wide exposure inventory and independent completeness controls are outside the supported portfolio scope.');
   issues.push('Statutory rule versions and applicable institution overlays are not fully verified for release.');
  }
 }
 const statutoryReady=!legacy&&issues.length===0;
 const statutoryRwa=statutoryReady?sum:null;
 return {componentReconciliation,issues,statutoryReady,statutoryRwa,statutoryCrar:statutoryReady?100*capital.total/sum:null};
}

export function leverageDisclosureCsv(disclosure) {
 if(!disclosure.currentReady)return null;
 const quote=x=>'"'+String(x??'').replaceAll('"','""')+'"';
 const rows=[
  ['Draft current-period leverage disclosure',disclosure.asOf,disclosure.scope,disclosure.method,disclosure.basis],
  ['Amounts in INR crore except ratio rows, which are percentages'],
  ['LR1 row','Measure','Current'],
  ...disclosure.lr1.map(x=>[x.row,x.label,x.value]),
  ['LR2 row','Measure','Current','Prior'],
  ...disclosure.lr2.map(x=>[x.row,x.label,x.current,x.prior])
 ];
 return rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}

export function csvTemplate(group,data) {
 const keys=inputs[group].split(' ');
 const rows=single.has(group)?[data[group]]:data[group];
 const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
 return [keys.join(','),...(rows??[]).map(row=>keys.map(key=>quote(row?.[key])).join(','))].join('\r\n')+'\r\n';
}

export function readUpload(group,source) {
 const rows=[];
 const pattern=/"(?:[^"]|"")*"|[^",\r\n]+|,|\r\n|\r|\n|"/gy;
 let row=[], cell='', pending=false, offset=0;
 source=source.replace(/^\uFEFF/,'');
 for (const match of source.matchAll(pattern)) {
  const token=match[0];
  offset+=token.length;
  if (token===',') {row.push(cell);cell='';pending=false;}
  else if (/^[\r\n]/.test(token)) {rows.push([...row,cell]);row=[];cell='';pending=false;}
  else {
   if (pending || token==='"') throw Error('Malformed CSV field.');
   cell=token.startsWith('"')?token.slice(1,-1).replaceAll('""','"'):token;
   pending=true;
  }
 }
 if (offset!==source.length) throw Error('Malformed CSV record.');
 if (row.length||pending) rows.push([...row,cell]);
 const [columns,...records]=rows.filter(cells=>cells.some(value=>value.trim()!==''));
 const keys=inputs[group].split(' ');
 const expectedKeys=group==='capitalControls'?keys.filter(key=>!['timingDtaGross','dtaDtlPools'].includes(key)||columns?.includes(key)):keys;
 if (!columns||columns.length!==expectedKeys.length||new Set(columns).size!==columns.length||
     columns.some(key=>!expectedKeys.includes(key))) throw Error('Use the column headers in the downloaded template.');
 if (records.some(cells=>cells.length!==columns.length)) throw Error('A record has the wrong number of columns.');
 const parsed=records.map(cells=>Object.fromEntries(columns.map((key,i)=>[
  key,key==='loanOrdinal'&&cells[i]!==''?Number(cells[i]):cells[i]
 ])));
 if (!single.has(group)) return parsed;
 if (parsed.length!==1) throw Error('Upload exactly one control row.');
 return parsed[0];
}

 // Restricted listed equity residual rerun. Keep portfolio netting intact.
 export function previewHoldingEquityRerun(data,working,holdings,positions){
 const expected=working.filter(w=>w.residual>0&&holdings.find(h=>h.id===w.holdingId)?.book==='HFT');
 if(!Array.isArray(positions)||positions.length!==expected.length)throw Error('Incomplete trading residual positions');
 const ids=new Set((data.equityPositions??[]).map(p=>p.id));
 for(const w of expected){
  const h=holdings.find(h=>h.id===w.holdingId),matches=positions.filter(p=>p.holdingId===w.holdingId),p=matches[0];
  if(matches.length!==1||!p.id||ids.has(p.id)||p.instrument!==h.instrumentId||p.type!=='LISTED_CASH_EQUITY'||p.side!=='LONG'||p.book!=='HFT'||Math.abs(Number(p.value)-w.residual)>1e-8||!Number.isFinite(Number(p.value)))throw Error('Invalid listed equity holding residual');
  ids.add(p.id);
 }
 const base=calculateEquity(data);
 const all=[...(data.equityPositions??[]),...positions];
 const rerun=calculateEquity({...data,equityPositions:all,equityControls:{...data.equityControls,rowCount:all.length,grossValue:all.reduce((s,p)=>s+Number(p.value),0)}});
 if(base.baseCharge===null||rerun.baseCharge===null||!Number.isFinite(base.baseCharge)||!Number.isFinite(rerun.baseCharge))throw Error('Equity market risk rerun unresolved');
 return {baseMarketRwa:base.baseCharge*3.5*12.5,recomputedMarketRwa:rerun.baseCharge*3.5*12.5,incrementalMarketRwa:(rerun.baseCharge-base.baseCharge)*3.5*12.5,previewOnly:true};
 }

 // Restricted debt residual rerun: preserve the existing currency ladders and specific-risk controls.
 export function previewHoldingDebtRerun(data,working,holdings,positions,holdingDebtIds=new Set()){
 const expected=working.filter(w=>w.residual>0&&holdings.find(h=>h.id===w.holdingId)?.book==='HFT');
 if(!Array.isArray(positions)||positions.length!==expected.length)throw Error('Incomplete debt residual inventory');
 const ids=new Set((data.irMarketPositions??[]).map(p=>p.id));
 for(const w of expected){
  const h=holdings.find(h=>h.id===w.holdingId),a=positions.filter(p=>p.holdingId===w.holdingId),p=a[0];
  if(a.length!==1||!p.id||ids.has(p.id)||p.instrument!==h.instrumentId||p.book!=='HFT'||p.side!=='LONG'||!Number.isFinite(Number(p.dirtyValue))||Math.abs(Number(p.dirtyValue)-w.residual)>1e-8||p.residualEligibility!=='INDEPENDENT_REVIEW_APPROVED'||!String(p.residualEvidence??'').trim())throw Error('Unverified debt residual position');
  ids.add(p.id);
 }
 const base=calculateIrMarket(data,true);
 const all=[...(data.irMarketPositions??[]),...positions];
 const rerun=calculateIrMarket({...data,irMarketPositions:all,irMarketControls:{...data.irMarketControls,rowCount:all.length,grossDirtyValue:all.reduce((s,p)=>s+Math.abs(Number(p.dirtyValue)),0)}},true,holdingDebtIds);
 const charge=x=>[x.generalCharge,x.specificCharge].every(Number.isFinite)?x.generalCharge+x.specificCharge:null;
 const a=charge(base),b=charge(rerun);
 if(a===null||b===null||base.questions.length||rerun.questions.length)throw Error('Debt residual market risk rerun unresolved');
 return {baseMarketRwa:a*1.3*12.5,recomputedMarketRwa:b*1.3*12.5,incrementalMarketRwa:(b-a)*1.3*12.5,...(holdingDebtIds.size?{holdingSpecificRisk:rerun.positions.filter(p=>holdingDebtIds.has(p.id)).map(p=>({id:p.id,rate:p.specificRate,charge:p.specificCharge}))}:{}),previewOnly:true};
 }

export function previewCombinedHoldingMarketRerun(data,working,holdings,{equityPositions=[],debtPositions=[]}={},holdingDebtIds=new Set()){
 const expected=working.filter(w=>w.residual>0&&holdings.find(h=>h.id===w.holdingId)?.book==='HFT');
 const positions=[...equityPositions,...debtPositions];
 if(positions.length!==expected.length||new Set(positions.map(p=>p.holdingId)).size!==positions.length||new Set(positions.map(p=>p.id)).size!==positions.length||positions.some(p=>!expected.some(w=>w.holdingId===p.holdingId)))throw Error('Trading holding allocation must be complete and disjoint');
 const equity=previewHoldingEquityRerun(data,expected.filter(w=>equityPositions.some(p=>p.holdingId===w.holdingId)),holdings,equityPositions);
 const debt=previewHoldingDebtRerun(data,expected.filter(w=>debtPositions.some(p=>p.holdingId===w.holdingId)),holdings,debtPositions,holdingDebtIds);
 return {equity,debt,baseMarketRwa:equity.baseMarketRwa+debt.baseMarketRwa,recomputedMarketRwa:equity.recomputedMarketRwa+debt.recomputedMarketRwa,incrementalMarketRwa:equity.incrementalMarketRwa+debt.incrementalMarketRwa,previewOnly:true};
}

// Gross valued positions are reconciled in the opening run. Apply computed residual sizes
// to those same terms before rerunning the portfolio capital charges in each scenario.
export function coveredHoldingMarket(data,holding,holdings,{checkGross=true}={}){
 const trading=holdings.filter(h=>h.book==='HFT');
 const source=data.capitalHoldingMarketPositions??{};
 const equity=source.equityPositions??[],debt=source.debtPositions??[];
 if(!trading.length&&!equity.length&&!debt.length)return null;
 const rows=[...equity,...debt];
 if(rows.length!==trading.length||new Set(rows.map(p=>p.id)).size!==rows.length||
    new Set(rows.map(p=>p.holdingId)).size!==rows.length||
    rows.some(p=>[...(data.equityPositions??[]),...(data.irMarketPositions??[])].some(b=>b.id===p.id)))
  throw Error('Reconcile unique trading holdings and gross market positions.');
 const positions={equityPositions:[],debtPositions:[]};
 for(const h of trading){
  const p=rows.find(row=>row.holdingId===h.id);
  const isEquity=h.tier==='CET1';
  const key=isEquity?'value':'dirtyValue';
  if(!p||!p.id||p.instrument!==h.instrumentId||p.book!=='HFT'||p.side!=='LONG'||
     !(isEquity?equity:debt).includes(p)||(!isEquity&&(p.capitalInstrumentType!=='NON_EQUITY_FINANCIAL_CAPITAL'||
      p.issuerType!=='CORPORATE'||!String(p.capitalTreatmentEvidence??'').trim()||!(Number(p.faceValue)>0)||!(Number(p.dirtyValue)>0)))||p.residualEligibility!=='INDEPENDENT_REVIEW_APPROVED'||
     !String(p.residualEvidence??'').trim()||!Number.isFinite(Number(p[key]))||Number(p[key])<0||
     (checkGross&&Math.abs(Number(p[key])-h.carryingValue)>1e-8))
   throw Error('Reconcile the gross trading position and instrument terms for '+h.id);
  const working=holding.reconciliation.working.find(w=>w.holdingId===h.id);
  if(working.residual>0){
   const face=isEquity?{}:{faceValue:Number(p.faceValue)*working.residual/Number(p.dirtyValue),capitalDeductionTreatment:'NOT_DEDUCTED'};
   positions[isEquity?'equityPositions':'debtPositions'].push({...p,...face,[key]:working.residual});
  }
 }
 return previewCombinedHoldingMarketRerun(data,holding.reconciliation.working,holdings,positions,new Set(positions.debtPositions.map(p=>p.id)));
}
