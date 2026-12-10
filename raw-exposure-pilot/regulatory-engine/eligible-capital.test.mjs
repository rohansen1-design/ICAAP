import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleCapitalCase} from '../integrated-demo.mjs';
import {assessEligibleCapital,tier2Recognition} from './eligible-capital.mjs';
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
 near(blocked.metrics.rwa,p.metrics.rwa);
});
