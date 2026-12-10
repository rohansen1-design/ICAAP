import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleCapitalCase,equityAnnexCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test('equity fair value reconciles to equity charge, leverage assets and three stress results',()=>{
 const p=reportPack(equityAnnexCase(),example),base=reportPack(eligibleCapitalCase(),example);
 assert.deepEqual(p.questions,[]);
 const eq=p.workings.working.equity;
 near(eq.value,20);near(eq.charge,20*.2025);near(eq.rwa,20*.2025*12.5);
 near(p.metrics.rwa,base.metrics.rwa+eq.rwa);
 near(p.workings.leverage.denominator,base.workings.leverage.denominator+20);
 near(p.lines.find(x=>x.id==='DF-7 b(ii)').value,4.05);
 for(const [i,x] of p.equity.scenarios.entries()){
  const t=[.4,.5,.6][i],loss=20*t;
  near(x.loss,loss);near(x.cet1,190-loss);
  near(x.rwa,base.metrics.rwa+20*(1-t)*.2025*12.5);
  near(x.ratio,100*(base.metrics.totalCapital-loss)/x.rwa);
 }
});
test('unapproved issuer treatment, duplicate inventory and controls block opening equity',()=>{
 for(const update of [d=>d.equityPositions[0].issuerOwnershipPct='11',
   d=>d.equityPositions[1].id=d.equityPositions[0].id,d=>d.equityControls.fairValue='19']){
  const d=equityAnnexCase();update(d);const p=reportPack(d,example);
  assert.equal(p.workings.readiness.capital,false);assert.equal(p.equity.ready,false);assert.equal(p.calculationReady,false);
  near(p.workings.creditRwa,707.88);
 }
});
test('equity approval freezes and reproduces the scenario',async()=>{
 const d=equityAnnexCase();d.equityControls.severities='SEVERE';
 const s=await submitReview(newReview(),'Maker',{input:d,narrative:example},'Equity controls tied');
 const a=await decideReview(s,'Approver','Approve','Verified the equity sensitivity');
 const record=a.submissions.at(-1),p=await verifySubmission(record);
 assert.deepEqual(p.equity.scenarios.map(x=>x.key),['SEVERE']);
 assert.match(exportHtml(p,a.status,a.events,record.hash),/SEVERE equity workings/);
});
