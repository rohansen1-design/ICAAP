import test from 'node:test';
import assert from 'node:assert/strict';
import {liquidityAnnexCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));

test('all three liquidity ladders reconcile dates, factors and funding gaps',()=>{
 const p=reportPack(liquidityAnnexCase(),example);assert.deepEqual(p.questions,[]);
 const [i,m,c]=p.liquidity.scenarios;
 assert.equal(i.firstShortfall,null);near(i.closingBalance,20-5-14+25.5-3-4);near(i.peakFundingGap,0);
 assert.equal(m.firstShortfall,'2026-10-08');near(m.closingBalance,20-10-14+21-7-8-10+7);near(m.peakFundingGap,8);
 assert.equal(c.firstShortfall,'2026-10-08');near(c.closingBalance,20-20-14-16-12-20+12+7);near(c.peakFundingGap,62);
 assert.equal(m.ladder.length,31);
 near(c.working.find(x=>x.category==='ENCUMBERED').inflow,0);
 near(m.working.find(x=>x.category==='MARGIN').outflow,7);
 assert.equal(i.working.find(x=>x.category==='CONTRACT_IN').within,false);
});
test('minimum periods, holidays, duplicate asset sources and reconciliation gate liquidity',()=>{
 for(const [change,field] of [
  [d=>d.liquidityScenarios[0].endDate='2026-10-13','endDate'],
  [d=>d.liquidityControls.holidays='2026-10-12','endDate'],
  [d=>d.liquidityScenarios[1].endDate='2026-11-06','endDate'],
  [d=>d.liquidityPositions[5].sourceId=d.liquidityPositions[3].sourceId,'sourceId'],
  [d=>d.liquidityReconciliation[0].amount='99','amount'],
  [d=>d.liquidityPositions[6].marginSevere='','marginBaseline']
 ]){
  const d=liquidityAnnexCase();change(d);const p=reportPack(d,example);
  assert.equal(p.liquidity.ready,false);assert.equal(p.calculationReady,false);
  assert.ok(p.metrics.rwa>0&&p.questions.some(x=>x.field===field));
 }
});
test('selected combined scenario is exported and reproduced from the approved snapshot',async()=>{
 const input=liquidityAnnexCase();input.liquidityScenarios=input.liquidityScenarios.slice(-1);
 const s=await submitReview(newReview(),'Maker',{input,narrative:example},'Approved inputs supplied');
 const a=await decideReview(s,'Approver','Approve','Recomputed the gap');
 const frozen=a.submissions.at(-1),p=await verifySubmission(frozen);
 assert.deepEqual(p.liquidity.scenarios.map(x=>x.type),['COMBINED']);
 near(p.liquidity.scenarios[0].peakFundingGap,62);
 assert.match(exportHtml(p,a.status,a.events,frozen.hash),/COMBINED SEVERE liquidity workings/);
});
