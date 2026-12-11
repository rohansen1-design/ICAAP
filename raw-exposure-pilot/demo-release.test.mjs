import test from 'node:test';
import assert from 'node:assert/strict';
import {demoRelease,exposureStress} from './demo-release.mjs';
import {aprilDemo,aprilHoldingDemo,aprilTradingHoldingDemo,calculateApril,financialCrmDemo} from './april-2027.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('covered baseline reconciles risk rows and capital',()=>{
 const r=demoRelease();assert.equal(r.ready,true);
 near(r.baseline.rwa,r.rows.reduce((n,x)=>n+x.rwa,0));
 near(r.baseline.crar,100*r.baseline.totalCapital/r.baseline.rwa);
 assert.ok(r.pending.length);assert.equal(r.workings.bridge.totalRwa,null);
});
test('combined credit and equity stress recomputes RWA and recognises loss once',()=>{
 const data=aprilDemo();
 const r=exposureStress(data,{id:'COMBINED',downgrades:[{id:'CORP-1',rating:'BB',odrPct:2}],equityDeclinePct:40});
 assert.equal(r.ready,true);near(r.loss,4);
 near(r.stressed.totalCapital,r.baseline.totalCapital-4);
 near(r.rows.find(x=>x.id==='credit').stressed-r.rows.find(x=>x.id==='credit').baseline,50);
 near(r.rows.find(x=>x.id==='equity').baseline-r.rows.find(x=>x.id==='equity').stressed,31.5);
 near(r.stressed.rwa,r.rows.reduce((n,x)=>n+x.stressed,0));
 assert.equal(data.facilities[0].rating,'BBB');assert.equal(data.equityPositions[0].value,10);
});
test('missing source evidence withholds demo capital',()=>{
 const data=aprilDemo();delete data.creditControls.evidence;
 assert.equal(demoRelease(data).ready,false);
});

test('zero shocks preserve opening capital and RWA',()=>{
 const r=exposureStress(aprilDemo(),{id:'ZERO'});
 assert.equal(r.ready,true);near(r.stressed.rwa,r.baseline.rwa);near(r.stressed.totalCapital,r.baseline.totalCapital);
});
test('cash bond yield shock reprices contractual cash flow',()=>{
 const r=exposureStress(aprilDemo(),{id:'IR',bondYieldShockBps:100});
 assert.equal(r.ready,true);near(r.bondChanges[0].stressedValue,10/1.01);
 near(r.loss,10-10/1.01);
});
test('FX shock reconciles spot and forward P&L without double counting',()=>{
 const r=exposureStress(aprilDemo(),{id:'FX',fxShockPct:10});
 assert.equal(r.ready,true);near(r.loss,-.8);
 near(r.fxChanges.find(x=>x.id==='FWD-1').stressedMtm,12);
});
test('direct loss and cash protection withdrawal reconcile',()=>{
 const r=exposureStress(aprilDemo(),{id:'LOSS',cashCollateralDeclinePct:20,incrementalProvisionLoss:5,operationalLoss:2});
 assert.equal(r.ready,true);near(r.loss,7);near(r.collateralChanges[0].stressed,8);
 near(r.stressed.totalCapital,r.baseline.totalCapital-7);
});
test('moderate multifactor scenario returns finite reconciled outputs',()=>{
 const r=exposureStress(aprilDemo(),{id:'MODERATE',downgrades:[{id:'CORP-1',rating:'BB',odrPct:2}],equityDeclinePct:40,bondYieldShockBps:100,fxShockPct:10,cashCollateralDeclinePct:20,incrementalProvisionLoss:5,operationalLoss:2});
 assert.equal(r.ready,true);near(r.stressed.rwa,r.rows.reduce((n,x)=>n+x.stressed,0));near(r.stressed.crar,100*r.stressed.totalCapital/r.stressed.rwa);
});

test('funded unsecured NPA provision boundaries and capital transmission',()=>{
 for(const [p,rw] of [[0,150],[19.99,150],[20,100],[49.99,100],[50,50],[100,50]]){
  const r=exposureStress(aprilDemo(),{id:'NPA',npaMigrations:[{id:'CORP-1',specificProvision:p}]});
  assert.equal(r.ready,true);near(r.loss,p);
  near(r.rows.find(x=>x.id==='credit').stressed-r.rows.find(x=>x.id==='credit').baseline,(100-p)*rw/100-100);
  near(r.stressed.totalCapital,r.baseline.totalCapital-p);
 }
});
test('qualifying housing NPA migration recognises provisions once',()=>{
 const r=exposureStress(aprilDemo(),{id:'HOME',npaMigrations:[{id:'HOME-1',specificProvision:.2,propertyDependentRepayment:'NO'}]});
 assert.equal(r.ready,true);near(r.loss,.2);
 near(r.rows.find(x=>x.id==='credit').stressed-r.rows.find(x=>x.id==='credit').baseline,.36);
});
test('rating and NPA migration cannot overlap',()=>{
 assert.throws(()=>exposureStress(aprilDemo(),{downgrades:[{id:'CORP-1',rating:'BB',odrPct:2}],npaMigrations:[{id:'CORP-1',specificProvision:20}]}));
});

test('borrower and segment concentration reconcile and prevent duplicate migration',()=>{
 const d=aprilDemo();
 for(const f of d.facilities){f.groupId=f.borrowerId;f.sectorId=f.borrowerId;f.segmentEvidence='Synthetic mapping';}
 const b=exposureStress(d,{borrowerDefaults:[{borrowerId:'CORP-A',provisionPct:20}]});
 const g=exposureStress(d,{segmentDefaults:[{dimension:'groupId',id:'CORP-A',provisionPct:20}]});
 const s=exposureStress(d,{segmentDefaults:[{dimension:'sectorId',id:'CORP-A',provisionPct:20}]});
 for(const r of [b,g,s]){assert.equal(r.ready,true);near(r.loss,20);near(r.stressed.rwa,b.stressed.rwa);}
 assert.throws(()=>exposureStress(d,{borrowerDefaults:[{borrowerId:'CORP-A',provisionPct:20}],segmentDefaults:[{dimension:'groupId',id:'CORP-A',provisionPct:20}]}));
 assert.throws(()=>exposureStress(d,{borrowerDefaults:[{borrowerId:'NBFC-A',provisionPct:20}]}));
 delete d.facilities[0].segmentEvidence;
 assert.throws(()=>exposureStress(d,{segmentDefaults:[{dimension:'sectorId',id:'CORP-A',provisionPct:20}]}));
});

test('Pillar 2, capital planning, appetite and issuance comparison reconcile',()=>{
 const year={year:1,rwaGrowthPct:10,netProfit:5,dividends:2,cet1Issuance:10,at1Issuance:3,tier2Issuance:4,at1Redemption:0,tier2Redemption:0,residualPillar2:8,evidence:'Synthetic'};
 const pillar2={targetRatioPct:13,evidence:'Synthetic',charges:[{risk:'IRRBB',amount:8,basis:'RESIDUAL_AFTER_PILLAR1_AND_STRESS',evidence:'Synthetic'}]};
 const r=exposureStress(aprilDemo(),{operationalLoss:5,pillar2,capitalPlan:{years:[year],evidence:'Synthetic'},riskAppetite:{cet1Pct:10,tier1Pct:11,totalPct:13,evidence:'Synthetic'},compareManagementActions:true});
 assert.equal(r.ready,true);
 near(r.pillar2.requiredCapital,.13*r.stressed.rwa+8);
 const y=r.capitalPlan.years[0];near(y.closing.rwa,1.1*r.stressed.rwa);near(y.closing.cet1,r.stressed.cet1+13);near(y.closing.totalCapital,r.stressed.totalCapital+20);
 near(r.managementComparison.periods[0].capitalBenefit,17);
 assert.equal(r.appetite.periods.length,3);
 assert.throws(()=>exposureStress(aprilDemo(),{pillar2:{...pillar2,charges:[...pillar2.charges,...pillar2.charges]}}));
 assert.throws(()=>exposureStress(aprilDemo(),{capitalPlan:{years:[{...year,tier2Redemption:1000}],evidence:'Synthetic'}}));
 assert.throws(()=>exposureStress(aprilDemo(),{transmission:{niiRecognitionPct:100,fundingSpreadBps:0,fundingDays:0,evidence:'Synthetic'}}));
});

test('cash secured NPA migration and write-off reconciliation',()=>{
 const d=aprilDemo();
 const f=d.facilities.find(x=>x.id==='CASH-1');
 // Existing cash facility has an undrawn commitment; reconcile it before using funded-only migration.
 const r=exposureStress(d,{npaMigrations:[{id:'CORP-1',specificProvision:25}]});
 assert.equal(r.ready,true);near(r.loss,25);
 const c=d.facilities.find(x=>x.id==='CORP-1');
 Object.assign(c,{status:'NPA',npaSecurity:'FULLY_UNSECURED',npaEvidence:'Synthetic',specificProvision:15,partialWriteOff:10,npaGrossBasis:'BEFORE_WRITE_OFF',writeOffEvidence:'Synthetic ledger'});
 const result=calculateApril(d);
 assert.notEqual(result.credit.creditRwa,null);
 near(result.credit.creditRwa-calculateApril(aprilDemo()).credit.creditRwa,-25);
 delete c.writeOffEvidence;
 assert.equal(calculateApril(d).credit.creditRwa,null);
});
test('financial collateral NPA migration retains eligible protection',()=>{
 const d=financialCrmDemo();
 const r=exposureStress(d,{npaMigrations:[{id:'CORP-1',specificProvision:25}]});
 assert.equal(r.ready,true);near(r.loss,25);
 near(r.stressed.totalCapital,r.baseline.totalCapital-25);
 near(r.rows.find(x=>x.id==='credit').stressed-r.rows.find(x=>x.id==='credit').baseline,-25);
});

test('IRRBB and liquidity transmission recognises earnings and funding costs only',()=>{
 const d=aprilDemo();
 d.bankingBook=[{id:'BB-A',currency:'INR',side:'ASSET',principal:100,maturityYears:3,rateType:'FIXED',couponPct:7,evidence:'Synthetic'},{id:'BB-L',currency:'INR',side:'LIABILITY',principal:100,maturityYears:1,rateType:'FLOAT',couponPct:5,firstResetYears:0,evidence:'Synthetic'}];
 d.irrbbCurves=[{currency:'INR',baseYieldPct:6,upBps:200,downBps:-200,assetControl:100,liabilityControl:100,curveEvidence:'Synthetic',ledgerEvidence:'Synthetic'}];
 d.irrbbPolicy={scopeEvidence:'Synthetic',scenarioApproval:'Synthetic',modelApproval:'Synthetic',frequency:'Annual',nmdTreatment:'EXCLUDED_NONE',prepaymentTreatment:'EXCLUDED_NONE'};
 const date=new Date(Date.parse(d.asOf)+86400000).toISOString().slice(0,10),endDate=new Date(Date.parse(d.asOf)+40*86400000).toISOString().slice(0,10);
 d.liquidityControls={openingCash:10,currency:'INR',perimeterEvidence:'Synthetic',cashEvidence:'Synthetic',calendarEvidence:'Synthetic',approval:'Synthetic'};
 d.liquidityScenarios=[{type:'COMBINED',severity:'SEVERE',endDate,approval:'Synthetic'}];
 d.liquidityPositions=[{id:'L1',sourceId:'GL1',category:'CONTRACT_OUT',amount:50,combinedDate:date,evidence:'Synthetic'}];
 d.liquidityReconciliation=[{category:'CONTRACT_OUT',amount:50,records:1,evidence:'Synthetic'}];
 const scenario={irrbbDirection:'up',liquidityScenario:{type:'COMBINED',severity:'SEVERE'}};
 const standalone=exposureStress(d,scenario);
 assert.equal(standalone.ready,true);near(standalone.loss,0);near(standalone.irrbbStress.deltaNii,-2);near(standalone.liquidityStress.peakFundingGap,40);
 const r=exposureStress(d,{...scenario,transmission:{niiRecognitionPct:50,fundingSpreadBps:250,fundingDays:365,evidence:'Synthetic'}});
 assert.equal(r.ready,true);near(r.transmission.fundingCost,1);near(r.loss,2);near(r.stressed.cet1,r.baseline.cet1-2);near(r.stressed.rwa,r.baseline.rwa);
});

test('covered investment deductions and residual RWA recalculate after loss and in each forecast year',()=>{
 const data=aprilHoldingDemo();
 const raw=demoRelease(aprilDemo(),[]).baseline.rwa;
 const baseline=demoRelease(data,[]);
 assert.equal(baseline.ready,true);
 near(baseline.baseline.cet1,120.1);
 near(baseline.baseline.rwa,raw+30.25);
 assert.ok(baseline.workings.leverage.result);
 assert.equal(baseline.workings.bridge.totalRwa,null);
 const assumptions={rwaGrowthPct:0,netProfit:8,dividends:0,cet1Issuance:4,at1Issuance:0,tier2Issuance:0,
  at1Redemption:0,tier2Redemption:0,residualPillar2:0,evidence:'Synthetic projection'};
 const r=exposureStress(data,{id:'HOLDINGS',operationalLoss:10,compareManagementActions:true,
  capitalPlan:{evidence:'Synthetic projection',years:[{year:1,...assumptions},{year:2,...assumptions,cet1Issuance:0,holdingCarryingValues:{'HOLD-01':11}}]}});
 assert.equal(r.ready,true);
 near(r.stressed.cet1,109.1);
 near(r.stressed.rwa,raw+27.75);
 near(r.stressed.rwa,r.rows.reduce((sum,row)=>sum+row.stressed,0));
 const [first,second]=r.capitalPlan.years;
 near(first.closing.cet1,122.3);
 near(first.closing.rwa,raw+30.75);
 near(first.closing.totalCapital-first.closing.tier1,8);
 near(r.capitalPlan.baselineYears[0].closing.rwa,raw+32.5);
 near(second.closing.rwa,raw+27.5);
 near(second.closing.totalCapital-second.closing.tier1,4);
 near(r.managementComparison.periods[0].withoutIssuance.rwa,raw+29.75);
 data.capitalHoldingExclusions[0].sourceId=data.facilities[0].id;
 assert.equal(demoRelease(data,[]).ready,false);
});

test('covered holding risk weights reject an unsupported zero value',()=>{
 const data=aprilHoldingDemo();
 data.capitalHoldingRiskWeights[0].riskWeightPct=0;
 assert.equal(demoRelease(data,[]).ready,false);
});

test('above-threshold holdings with equal verified weights preserve the residual and are order independent',()=>{
 const data=aprilHoldingDemo();
 const holding=data.capitalHoldings[0],weight=data.capitalHoldingRiskWeights[0],exclusion=data.capitalHoldingExclusions[0];
 holding.carryingValue=8;
 exclusion.excludedAmount=8;
 data.capitalHoldings.push({...holding,id:'HOLD-02',instrumentId:'INS-EQUITY-02',carryingValue:5});
 data.capitalHoldingRiskWeights.push({...weight,holdingId:'HOLD-02'});
 data.capitalHoldingExclusions.push({...exclusion,holdingId:'HOLD-02',instrumentId:'INS-EQUITY-02',sourceId:'CUSTODY-02',excludedAmount:5});
 const run=demoRelease(data,[]);
 assert.equal(run.ready,true);
 const {reconciliation,residual}=run.workings.capital.holdingAssessment;
 near(reconciliation.working[0].deduction,.9*8/13);
 near(reconciliation.working[1].deduction,.9*5/13);
 near(residual.creditRwa,30.25);
 data.capitalHoldings.reverse();
 const reordered=demoRelease(data,[]);
 near(reordered.baseline.rwa,run.baseline.rwa);
 near(reordered.baseline.cet1,run.baseline.cet1);
 data.capitalHoldings[0].tier='AT1';
 data.capitalHoldingRiskWeights[1].riskWeightPct=150;
 const mixed=demoRelease(data,[]);
 assert.equal(mixed.ready,true);
 near(mixed.baseline.cet1,121-.9*8/13);
 near(mixed.baseline.tier1,131-.9);
 near(mixed.workings.capital.holdingAssessment.residual.creditRwa,(8*2.5+5*1.5)*12.1/13);
});

test('significant Tier 2 investment is fully deducted and cascades after annual amortisation',()=>{
 const data=aprilHoldingDemo();
 Object.assign(data.capitalHoldings[0],{tier:'TIER2',ownershipPct:12,
  eligibility:'DIRECT_SIGNIFICANT_NON_EQUITY_NO_MANDATORY_CET1_DEDUCTION',significantEligibility:'INDEPENDENTLY_CONFIRMED'});
 data.capitalHoldingRiskWeights=[];
 data.capitalControls.holdingLeverageAssetDeduction=1;
 data.leverageControls.assetDeduction=5;
 const base=demoRelease(data,[]);
 assert.equal(base.ready,true);
 assert.ok(base.workings.leverage.result);
 assert.equal(base.workings.capital.tier2,0);
 assert.equal(base.workings.capital.at1,9);
 near(base.baseline.rwa,demoRelease(aprilDemo(),[]).baseline.rwa);
 const r=exposureStress(data,{id:'SIGNIFICANT_DEBT',operationalLoss:5,capitalPlan:{evidence:'Synthetic',
  years:[{year:1,rwaGrowthPct:0,netProfit:8,dividends:0,cet1Issuance:0,at1Issuance:0,tier2Issuance:0,
   at1Redemption:0,tier2Redemption:0,residualPillar2:0,evidence:'Synthetic'}]}});
 assert.equal(r.ready,true);
 const {closing}=r.capitalPlan.years[0];
 assert.equal(closing.holding.waterfall.remaining.TIER2,0);
 assert.equal(closing.holding.waterfall.remaining.AT1,5);
 assert.equal(closing.holding.residual.creditRwa,0);
 data.capitalHoldings[0].tier='CET1';
 assert.equal(demoRelease(data,[]).ready,false);
});

test('significant common shares reapply the recognition limit in stress and projection',()=>{
 const data=aprilHoldingDemo();
 Object.assign(data.capitalHoldings[0],{ownershipPct:12,eligibility:'DIRECT_SIGNIFICANT_COMMON_SHARES_NO_MANDATORY_CET1_DEDUCTION',
  significantEligibility:'INDEPENDENTLY_CONFIRMED_NO_TIMING_DTA'});
 const r=exposureStress(data,{id:'SIGNIFICANT_COMMON',operationalLoss:10,capitalPlan:{evidence:'Synthetic',
  years:[{year:1,rwaGrowthPct:0,netProfit:8,dividends:0,cet1Issuance:0,at1Issuance:0,tier2Issuance:0,
   at1Redemption:0,tier2Redemption:0,residualPillar2:0,evidence:'Synthetic'}]}});
 assert.equal(r.ready,true);
 near(r.baseline.cet1,120.1);
 near(r.stressed.holding.residual.creditRwa,27.75);
 near(r.capitalPlan.years[0].closing.holding.residual.creditRwa,29.75);
});

test('joint recognition reconciles timing DTA and significant shares and transmits through forecasts',()=>{
 const data=aprilHoldingDemo();
 Object.assign(data.capitalHoldings[0],{ownershipPct:12,eligibility:'DIRECT_SIGNIFICANT_COMMON_SHARES_NO_MANDATORY_CET1_DEDUCTION',
  significantEligibility:'INDEPENDENTLY_CONFIRMED_JOINT_TIMING_DTA'});
 data.capitalAdjustments.push({id:'DTA-01',kind:'TIMING_DTA',gross:10,dtl:0,notAlreadyReflected:'YES',evidence:'Synthetic timing-difference tax asset'});
 data.capitalControls.timingDtaGross=10;
 data.capitalHoldingExclusions.push({holdingId:'DTA-01',instrumentId:'DTA-01',sourceId:'TAX-GL-01',book:'BANKING',
  excludedAmount:10,rwaInventoryExcluded:'YES',evidence:'Synthetic tax GL control'});
 const recognised=98*15/85;
 data.capitalControls.holdingLeverageAssetDeduction=23-recognised;
 data.leverageControls.assetDeduction=4+23-recognised;
 const base=demoRelease(data,[]);
 assert.equal(base.ready,true);
 assert.ok(base.workings.leverage.result);
 const {thresholds}=base.workings.capital.holdingAssessment;
 near(thresholds.significantCommonShares.recognised,recognised*12.1/22.1);
 near(thresholds.timingDifferenceDta.recognised,recognised*10/22.1);
 near(base.baseline.cet1,98+recognised);
 const raw=demoRelease(aprilDemo(),[]).baseline.rwa;
 near(base.baseline.rwa,raw+2.5*recognised);
 const r=exposureStress(data,{id:'JOINT',operationalLoss:10,capitalPlan:{evidence:'Synthetic',
  years:[{year:1,rwaGrowthPct:0,netProfit:8,dividends:0,cet1Issuance:0,at1Issuance:0,tier2Issuance:0,
   at1Redemption:0,tier2Redemption:0,residualPillar2:0,evidence:'Synthetic'}]}});
 assert.equal(r.ready,true);
 near(r.stressed.rwa,raw+2.5*(88*15/85));
 near(r.capitalPlan.years[0].closing.rwa,raw+2.5*(96*15/85));
 data.capitalHoldingExclusions.pop();
 assert.equal(demoRelease(data,[]).ready,false);
});

test('DTL pool offsets loss and timing DTAs pro rata before joint recognition',()=>{
 const data=aprilHoldingDemo();
 Object.assign(data.capitalHoldings[0],{ownershipPct:12,eligibility:'DIRECT_SIGNIFICANT_COMMON_SHARES_NO_MANDATORY_CET1_DEDUCTION',
  significantEligibility:'INDEPENDENTLY_CONFIRMED_JOINT_TIMING_DTA'});
 data.capitalAdjustments.push(
  {id:'LOSS',kind:'LOSS_DTA',gross:5,dtl:1,notAlreadyReflected:'YES',evidence:'Synthetic tax GL'},
  {id:'TIMING',kind:'TIMING_DTA',gross:10,dtl:2,notAlreadyReflected:'YES',evidence:'Synthetic tax GL'});
 Object.assign(data.capitalControls,{lossDta:5,timingDtaGross:10,eligibleDtl:4});
 const pool={id:'DTL',taxAuthority:'India',sameTaxAuthority:'YES',offsetPermitted:'YES',excludedFromOtherDeductions:'YES',
  evidence:'Synthetic tax authority and independent GL reconciliation',amount:3,dtaIds:['LOSS','TIMING']};
 data.capitalControls.dtaDtlPools=JSON.stringify([pool]);
 data.capitalHoldingExclusions.push({holdingId:'TIMING',instrumentId:'TIMING',sourceId:'TAX-GL',book:'BANKING',
  excludedAmount:10,rwaInventoryExcluded:'YES',evidence:'Synthetic tax GL'});
 const baseline=demoRelease(data,[]);
 assert.equal(baseline.ready,true);
 const h=baseline.workings.capital.holdingAssessment;
 assert.equal(h.preHoldingCapital.CET1,117);
 assert.equal(h.thresholds.timingDifferenceDta.amount,8);
 near(h.residual.creditRwa,2.5*96*15/85);
 data.capitalControls.dtaDtlPools=JSON.stringify([{...pool,excludedFromOtherDeductions:'NO'}]);
 assert.equal(demoRelease(data,[]).ready,false);
 data.capitalControls.dtaDtlPools=JSON.stringify([pool]);
 data.capitalAdjustments.at(-1).dtl=1;
 assert.equal(demoRelease(data,[]).ready,false);
});

test('trading equity residual reruns the market book and revalues the gross investment once in stress',()=>{
 const data=aprilTradingHoldingDemo();
 const base=demoRelease(data,[]);
 assert.equal(base.ready,true);
 assert.equal(base.workings.bridge.coveredHoldingCreditRwa,0);
 const scale=.18*3.5*12.5;
 near(base.workings.bridge.coveredHoldingMarketRwa,12.1*scale);
 const assumptions={year:1,rwaGrowthPct:0,netProfit:8,dividends:0,cet1Issuance:0,at1Issuance:0,tier2Issuance:0,
  at1Redemption:0,tier2Redemption:0,residualPillar2:0,evidence:'Synthetic'};
 const r=exposureStress(data,{id:'HFT',equityDeclinePct:20,capitalPlan:{evidence:'Synthetic',years:[assumptions]}});
 assert.equal(r.ready,true);
 near(r.loss,4.6);
 near(r.tradingHoldingChanges[0].stressedValue,10.4);
 near(r.stressed.holding.marketRerun.incrementalMarketRwa,10.4*scale);
 near(r.stressed.rwa,r.rows.reduce((sum,row)=>sum+row.stressed,0));
 near(r.capitalPlan.years[0].closing.holding.marketRerun.incrementalMarketRwa,10.4*scale);
 near(r.capitalPlan.baselineYears[0].closing.holding.marketRerun.incrementalMarketRwa,12.9*scale);
});

test('trading capital debt residual uses the 12% specific charge and reprices under the bond shock',()=>{
 const data=aprilTradingHoldingDemo();
 const h=data.capitalHoldings[0];
 h.tier='TIER2';
 data.capitalControls.holdingLeverageAssetDeduction=0;
 data.leverageControls.assetDeduction=4;
 data.capitalHoldingMarketPositions={debtPositions:[{...data.irMarketPositions[0],id:'HFT-DEBT',holdingId:h.id,
  instrument:h.instrumentId,issuerType:'CORPORATE',dirtyValue:h.carryingValue,faceValue:h.carryingValue,
  capitalInstrumentType:'NON_EQUITY_FINANCIAL_CAPITAL',capitalTreatmentEvidence:'Synthetic financial entity capital instrument',
  residualEligibility:'INDEPENDENT_REVIEW_APPROVED',residualEvidence:'Synthetic'}]};
 const opening=demoRelease(data,[]);
 assert.equal(opening.ready,true);
 const [specific]=opening.workings.capital.holdingAssessment.marketRerun.debt.holdingSpecificRisk;
 near(specific.rate,.12);
 near(specific.charge,12.1*.12);
 const stress=exposureStress(data,{id:'HFT_DEBT',bondYieldShockBps:100});
 assert.equal(stress.ready,true);
 assert.ok(stress.tradingHoldingChanges[0].pnl<0);
 near(stress.stressed.rwa,stress.rows.reduce((sum,row)=>sum+row.stressed,0));
 data.capitalHoldingMarketPositions.debtPositions[0].capitalInstrumentType='SENIOR_DEBT';
 assert.equal(demoRelease(data,[]).ready,false);
});

test('dated trading books replace carried market RWA and rerun maturity ladders and residuals',()=>{
 const data=aprilTradingHoldingDemo();
 const asOf='2028-04-01',scope=data.scope;
 const book=data.irMarketPositions[0];
 const makePath=(maturity,holdingValue)=>({
  asOf,scope,evidence:'Synthetic annual treasury control',derivativeCount:0,ccrTrades:[],irDerivativeTerms:[],
  irMarketPositions:[{...book,asOf,maturity}],
  irMarketControls:{...data.irMarketControls,asOf,rowCount:1,grossDirtyValue:book.dirtyValue},
  equityPositions:[],
  equityControls:{...data.equityControls,asOf,rowCount:0,grossValue:0},
  capitalHoldingMarketPositions:{equityPositions:data.capitalHoldingMarketPositions.equityPositions.map(p=>({...p,asOf,value:holdingValue}))}
 });
 const year={year:1,rwaGrowthPct:0,netProfit:3,dividends:0,cet1Issuance:0,at1Issuance:0,tier2Issuance:0,
  at1Redemption:0,tier2Redemption:0,residualPillar2:0,evidence:'Synthetic annual forecast',
  tradingBook:{baseline:makePath('2032-04-01',13),stress:makePath('2028-09-30',13)}};
 const scenario={id:'DATED_HFT',capitalPlan:{evidence:'Synthetic',years:[year]}};
 const r=exposureStress(data,scenario);
 assert.equal(r.ready,true);
 const baseline=r.capitalPlan.baselineYears[0].closing,stress=r.capitalPlan.years[0].closing;
 assert.equal(stress.market.asOf,asOf);
 assert.ok(baseline.market.ir.positions[0].band>stress.market.ir.positions[0].band);
 near(baseline.rwa-stress.rwa,baseline.market.total-stress.market.total);
 const opening=demoRelease(data,[]);
 const other=opening.baseline.rwa-opening.workings.market.rows.filter(x=>['ir','equity'].includes(x.id)).reduce((sum,x)=>sum+x.rwa,0)-opening.workings.bridge.coveredHoldingMarketRwa;
 near(stress.rwa,other+stress.market.total+stress.holding.marketRerun.incrementalMarketRwa);
 year.tradingBook.stress.irMarketPositions[0].maturity=asOf;
 assert.throws(()=>exposureStress(data,scenario),/Resolve forecast market risk/);
 year.tradingBook.stress.irMarketPositions[0].maturity='2028-09-30';
 year.tradingBook.stress.capitalHoldingMarketPositions.equityPositions[0].value=12;
 assert.throws(()=>exposureStress(data,scenario),/Reconcile the gross trading position/);
});
