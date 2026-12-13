import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleCapitalCase} from '../integrated-demo.mjs';
import {assessCoveredBankingHoldings,assessEligibleCapital,tier2Recognition} from './eligible-capital.mjs';
import {newReview,reportPack,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9);
const basis={totalRwa:800,creditRwa:700};
test('capital reconciles gross balances, the eligible DTL, provision cap and Tier 2 discount',()=>{
 const r=assessEligibleCapital(eligibleCapitalCase(),basis);
 assert.deepEqual(r.questions,[]);
 near(r.deducted,5+(4-1)+2);
 near(r.cet1,190);near(r.at1,12);near(r.tier1,202);
 near(r.tier2Debt,20*.6);near(r.provisions,700*.0125);
 near(r.total,222.75);near(r.conservation.ratios.total,222.75/8);
 near(r.conservation.bufferRequirement,20);
});
test('Table 2 recognises every boundary and the preceding day correctly',()=>{
 for(const [maturity,expected] of [
  ['2027-10-06',0],['2027-10-07',.2],['2028-10-06',.2],['2028-10-07',.4],
  ['2029-10-06',.4],['2029-10-07',.6],['2030-10-06',.6],['2030-10-07',.8],
  ['2031-10-06',.8],['2031-10-07',1],['2032-10-07',1]
 ])assert.equal(tier2Recognition('2026-10-07',maturity),expected);
 assert.equal(tier2Recognition('2026-10-07','2031-02-29'),null);
});
test('bad instrument terms, tax evidence, controls and buffer scope withhold capital',()=>{
 for(const [field,change] of [
  ['perpetual',d=>d.capitalInstruments[2].perpetual='NO'],
  ['maturityDate',d=>d.capitalInstruments[3].issueDate='2025-10-07'],
  ['dtl',d=>d.capitalAdjustments[1].dtlExtinguished='NO'],
  ['lossDta',d=>d.capitalControls.lossDta=''],
  ['bufferScope',d=>d.capitalControls.bufferScope='DSIB']
 ]){
  const d=eligibleCapitalCase();change(d);
  const r=assessEligibleCapital(d,basis);
  assert.equal(r.ready,false);assert.equal(r.total,undefined);
  assert.ok(r.questions.some(q=>q.field===field));
 }
});
test('minimum Tier 1 and total consume CET1 before its buffer is measured',()=>{
 const d=eligibleCapitalCase();
 d.capitalInstruments[0].gross=d.capitalControls.commonEquity='48';
 d.capitalInstruments[1].gross=d.capitalControls.reserves='0';
 const r=assessEligibleCapital(d,{totalRwa:500,creditRwa:400});
 assert.equal(r.ready,true);
 near(r.cet1,38);near(r.conservation.freeCet1,10.5);
 assert.equal(r.conservation.conservationRate,40);
});
test('report reads integrated RWA, withholds bad evidence and reproduces the reviewed capital inputs',async()=>{
 const input=eligibleCapitalCase();
 const p=reportPack(input,example);
 near(p.eligibleCapital.totalRwa,p.metrics.rwa);
 near(p.eligibleCapital.total,222.86484130810064);
 const s=await submitReview(newReview(),'Maker',{input,narrative:example},'Capital working ready');
 const a=await decideReview(s,'Approver','Approve','Reconciled capital working');
 const last=a.submissions.at(-1),r=await verifySubmission(last);
 assert.match(exportHtml(r,a.status,a.events,last.hash),/Expanded current capital assessment/);
 delete input.capitalControls.controlEvidence;
 const blocked=reportPack(input,example);
 assert.equal(blocked.calculationReady,false);
 assert.equal(blocked.eligibleCapital.ready,false);
 near(blocked.workings.capital.totalRwa,p.metrics.rwa);
 assert.equal(blocked.metrics.cet1,null);
});

test('one approved stack supplies leverage, capital disclosures and all scenario years',()=>{
 const d=eligibleCapitalCase();
 const p=reportPack(d,example),r=p.workings;
 assert.ok(Object.values(r.readiness).every(Boolean));
 const line=id=>p.lines.find(x=>x.id===id).value;
 near(r.leverage.tier1,202);
 near(r.leverage.denominator,566.0325454541552+11-10);
 near(r.leverage.ratio,202/r.leverage.denominator*100);
 near(line('DF-18 3')+line('DF-18 11')+line('DF-18 19'),line('DF-18 21'));
 near(line('DF-18 20'),202);
 near(line('DF-11 29'),190);
 near(line('DF-11 59'),222.86484130810064);
 assert.deepEqual(r.stress.map(x=>x.capitalStack.debt[0].recognised),[8,4,0]);
 for(const [i,x] of r.stress.entries()){
  const baseCET1=190+13.5*(i+1),stack=x.capitalStack;
  const provision=Math.min(11,.0125*(707.88*1.04**(i+1)+1.3073046480505));
  near(stack.base.cet1,baseCET1);near(stack.base.tier1,baseCET1+12);
  near(stack.base.total,baseCET1+12+[8,4,0][i]+provision);
  near(x.stressedRatio,100*(stack.stress.cet1+12+[8,4,0][i]+provision)/x.rwa);
 }
});

test('missing projection approval or leverage bridge withholds the dependent outputs',()=>{
 const d=eligibleCapitalCase();delete d.capitalControls.projectionApproval;
 assert.deepEqual(reportPack(d,example).workings.readiness,{capital:true,leverage:true,stress:false,disclosure:false});
 const missing=eligibleCapitalCase();delete missing.capitalControls.leverageAssetEvidence;
 assert.deepEqual(reportPack(missing,example).workings.readiness,{capital:true,leverage:false,stress:true,disclosure:false});
});

test('stress with a potential AT1 trigger withholds projected metrics',()=>{
 const d=eligibleCapitalCase();d.plan.profit='-70';
 const r=reportPack(d,example).workings;
 assert.equal(r.readiness.capital,true);assert.equal(r.readiness.stress,false);
 assert.ok(r.questions.some(q=>q.message.includes('loss absorption')));
});

import {previewAnnualHoldingCapital} from './eligible-capital.mjs';
test('annual holding deductions recompute against changing capital and residual RWA',()=>{
 const holding={id:'H',issuerId:'I',tier:'CET1',ownershipPct:5,reciprocal:'NO',eligibility:'DIRECT_OUTSIDE_CONSOLIDATION_CONFIRMED',book:'BANKING',carryingValue:100,evidence:'Synthetic'};
 const period=(year,cet1,residual)=>({year,evidence:'Synthetic',holdings:[holding],basis:{adjustedCet1:cet1,totalCapitalBeforeHoldings:cet1+400,significantAdjustedCet1:cet1,basisEvidence:'Synthetic'},preHoldingCapital:{CET1:cet1,AT1:200,TIER2:200},baseRwaExcludingHoldings:5000,residualAllocations:[{holdingId:'H',book:'BANKING',exposure:residual,rwa:residual,evidence:'Synthetic'}]});
 const p=[period(1,800,80),period(2,1000,100)];
 const r=previewAnnualHoldingCapital(p);
 assert.equal(r[0].waterfall.remaining.CET1,780);
 assert.equal(r[1].waterfall.remaining.CET1,1000);
 assert.equal(r[0].rwa,5080);assert.equal(r[1].rwa,5100);
 assert.ok(Math.abs(r[0].crar-100*1180/5080)<1e-8);
 assert.throws(()=>previewAnnualHoldingCapital([p[1]]));
 assert.throws(()=>previewAnnualHoldingCapital([{...p[0],residualAllocations:[]}]));
});

test('RBI C-3 ordinary pool reconciles deductions and residuals separately by capital tier',()=>{
 const capital={CET1:400,AT1:15,TIER2:135};
 const positions=[['A-CET1','A','CET1',12],['A-T2','A','TIER2',15],['B-CET1','B','CET1',14],['B-AT1','B','AT1',10]];
 const holdings=positions.map(([id,issuerId,tier,carryingValue])=>({id,issuerId,tier,carryingValue,instrumentId:id,
  ownershipPct:5,book:'BANKING',reciprocal:'NO',eligibility:'DIRECT_NONAFFILIATE_NO_MANDATORY_CET1_DEDUCTION',evidence:'Benchmark'}));
 const input={capitalControls:{holdingActivationEvidence:'RBI C-3 amounts, all in banking book for this test'},
  capitalHoldingRiskWeights:holdings.map(h=>({holdingId:h.id,riskWeightPct:h.tier==='CET1'?250:150,approval:'INDEPENDENT_REVIEW_APPROVED',evidence:'Table 8'}))};
 const result=assessCoveredBankingHoldings(input,holdings,capital);
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
 assert.equal(result.thresholds.limit,55);
 assert.equal(result.thresholds.threshold,40);
 assert.equal(result.thresholds.excess,11);
 near(result.reconciliation.deductions.CET1,26*11/51);
 near(result.reconciliation.deductions.AT1,10*11/51);
 near(result.reconciliation.deductions.TIER2,15*11/51);
 near(result.waterfall.total,539);
 near(result.residual.rows.reduce((sum,row)=>sum+row.exposure,0),40);
 near(result.residual.creditRwa,(26*2.5+25*1.5)*40/51);
});

test('significant common shares apply both recognition caps and risk-weight only the residual',()=>{
 const holding={id:'H',issuerId:'I',instrumentId:'E',tier:'CET1',carryingValue:60,ownershipPct:12,book:'BANKING',reciprocal:'NO',
  eligibility:'DIRECT_SIGNIFICANT_COMMON_SHARES_NO_MANDATORY_CET1_DEDUCTION',significantEligibility:'INDEPENDENTLY_CONFIRMED_NO_TIMING_DTA',evidence:'Benchmark'};
 const input={capitalControls:{holdingActivationEvidence:'No timing-difference DTA'},
  capitalHoldingRiskWeights:[{holdingId:'H',riskWeightPct:250,approval:'INDEPENDENT_REVIEW_APPROVED',evidence:'RBI paragraph 28'}]};
 const capital={CET1:100,AT1:100,TIER2:500};
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
 const result=assessCoveredBankingHoldings(input,[holding],capital);
 const {significantCommonShares:s}=result.thresholds;
 assert.equal(s.individualLimit,10);
 assert.equal(s.cet1AfterFullDeduction,40);
 near(s.recognised,40*15/85);
 near(s.recognised/result.waterfall.remaining.CET1,.15);
 near(result.residual.creditRwa,s.recognised*2.5);
 const individual=assessCoveredBankingHoldings(input,[{...holding,carryingValue:15}],capital);
 assert.equal(individual.thresholds.significantCommonShares.recognised,10);
 assert.equal(individual.waterfall.remaining.CET1,95);
 assert.throws(()=>assessCoveredBankingHoldings(input,[{...holding,significantEligibility:'INDEPENDENTLY_CONFIRMED'}],capital));
});

test('mixed holdings use the shared opening CET1 basis illustrated in RBI C-2 and D-1',()=>{
 const equity={tier:'CET1',book:'BANKING',reciprocal:'NO',evidence:'Benchmark'};
 const holdings=[
  {...equity,id:'ORD',issuerId:'A',instrumentId:'EA',ownershipPct:5,carryingValue:51,eligibility:'DIRECT_NONAFFILIATE_NO_MANDATORY_CET1_DEDUCTION'},
  {...equity,id:'SIG',issuerId:'B',instrumentId:'EB',ownershipPct:15,carryingValue:45,
   eligibility:'DIRECT_SIGNIFICANT_COMMON_SHARES_NO_MANDATORY_CET1_DEDUCTION',significantEligibility:'INDEPENDENTLY_CONFIRMED_NO_TIMING_DTA'}
 ];
 const weights=holdings.map(h=>({holdingId:h.id,approval:'INDEPENDENT_REVIEW_APPROVED',riskWeightPct:250,evidence:'Benchmark'}));
 const r=assessCoveredBankingHoldings({capitalControls:{holdingActivationEvidence:'Synthetic'},capitalHoldingRiskWeights:weights},
  holdings,{CET1:400,AT1:200,TIER2:600});
 assert.equal(r.thresholds.threshold,40);
 assert.equal(r.thresholds.significantCommonShares.individualLimit,40);
 assert.equal(r.thresholds.significantCommonShares.cet1BeforeCommonShares,389);
 assert.equal(r.reconciliation.deductions.CET1,16);
 assert.equal(r.residual.creditRwa,200);
});
