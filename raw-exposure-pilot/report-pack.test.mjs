import test from 'node:test';
import assert from 'node:assert/strict';
import {forwardCase} from './integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from './report-pack.mjs';
import {example,exportHtml} from './report-view.mjs';
const evidence=()=>({input:forwardCase(),narrative:structuredClone(example),sourceFiles:{},changes:[]});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);

test('Section D, derivative disclosure and leverage tie to validated calculations',()=>{
 const {input,narrative}=evidence(),p=reportPack(input,narrative);
 assert.equal(p.sections.length,8);
 assert.equal(p.calculationReady,true);
 assert.match(p.regulatoryStatus,/Draft/);
 const get=id=>p.lines.find(x=>x.id===id);
 const value=id=>get(id).value;
 near(p.metrics.rwa,815.6554033390544);
 near(p.projections.at(-1).stressRatio,19.052487541617225);
 near(value('DF-18 3')+value('DF-18 11')+value('DF-18 19'),value('DF-18 21'));
 near(value('DF-18 21'),566.0325454541552);
 near(value('DF-18 7'),-1);
 near(value('DF-10 b(1)')-value('DF-10 b(2)'),value('DF-10 b(3)'));
 near(value('DF-10 b(3)')-value('DF-10 b(4)'),value('DF-10 b(5)'));
 assert.equal(get('DF-9').value,null);
 assert.equal(get('DF-17 1–7').status,'Bank evidence required');
});

test('only Maker submits and only Approver decides, frozen revisions persist through return',async()=>{
 const e=evidence(), draft=newReview();
 await assert.rejects(submitReview(draft,'Approver',e,'Try submit'));
 let state=await submitReview(draft,'Maker',e,'First review');
 const first=state.submissions[0];
 await assert.rejects(decideReview(state,'Maker','Approve','Try approve'));
 await assert.rejects(decideReview(state,'Approver','Return',''));
 state=await decideReview(state,'Approver','Return','Explain the capital target.');
 e.narrative.conclusion='Revised conclusion with target evidence.';
 assert.notEqual(first.payload.snapshot.narrative.conclusion,e.narrative.conclusion);
 state=await submitReview(state,'Maker',e,'Addressed comment.');
 state=await decideReview(state,'Approver','Approve','Pilot finance and working papers reconcile.');
 assert.equal(state.status,'Approved pilot snapshot');
 assert.equal(state.submissions.length,2);
 assert.notEqual(first.hash,state.submissions[1].hash);
 assert.deepEqual(state.events.map(x=>x.action),['Submit','Return','Submit','Approve']);
 const reproduced=await verifySubmission(JSON.parse(JSON.stringify(state.submissions.at(-1))));
 const html=exportHtml(reproduced,state.status,state.events,state.submissions.at(-1).hash);
 assert.match(html,/Approved pilot snapshot/);
 assert.match(html,/regulatory coverage and Board approval pending/);
 assert.match(html,/Revised conclusion/);
});

test('missing bank narrative or calculation evidence blocks pilot submission',async()=>{
 const e=evidence();
 delete e.narrative.entity;
 await assert.rejects(submitReview(newReview(),'Maker',e,'Attempt'),/narrative/);
 e.narrative.entity=example.entity;
 delete e.input.forwards[1].legalEvidence;
 const p=reportPack(e.input,e.narrative);
 assert.equal(p.calculationReady,false);
 assert.equal(p.lines.find(x=>x.id==='DF-18 21').status,'Withheld');
 await assert.rejects(submitReview(newReview(),'Maker',e,'Attempt'),/calculation/);
});

test('replay rejects a modified snapshot and report HTML escapes Maker text',async()=>{
 const e=evidence();
 e.narrative.conclusion='<script>alert(1)</script>';
 const s=await submitReview(newReview(),'Maker',e,'Review');
 const current=s.submissions[0];
 const p=await verifySubmission(current);
 assert.match(exportHtml(p,s.status,s.events,current.hash),/&lt;script&gt;/);
 current.payload.snapshot.input.controls.drawn='5';
 await assert.rejects(verifySubmission(current),/integrity/);
});

test('FX and CVA show original and comparison RWA and preserve Maker evidence on replay',async()=>{
 const e=evidence();
 const before=reportPack(e.input,e.narrative);
 const [fx,cva]=before.regulatoryApplicability.cases;
 near(fx.charge/0.09,fx.pilotRwa);
 near(cva.charge/0.09,cva.pilotRwa);
 for(const row of [fx,cva]){
  near(row.charge*12.5,row.comparisonRwa);
  near(row.comparisonRwa-row.pilotRwa,row.difference);
  assert.equal(row.status,'Regulatory validation open');
 }
 e.input.regulatoryReview={fxDisposition:'PARA_199_PILOT',fxEvidence:'Treasury memo FX-01',cvaDisposition:'LEGACY_9_PCT_PILOT',cvaEvidence:'  '};
 const submitted=await submitReview(newReview(),'Maker',e,'Validate arithmetic on pilot only');
 const approved=await decideReview(submitted,'Approver','Approve','Pilot demonstration');
 const replay=await verifySubmission(approved.submissions[0]);
 assert.equal(replay.regulatoryApplicability.cases[0].status,'Pilot basis evidence recorded');
 assert.equal(replay.regulatoryApplicability.cases[0].evidence,'Treasury memo FX-01');
 assert.equal(replay.regulatoryApplicability.cases[1].status,'Regulatory validation open');
 near(replay.metrics.rwa,before.metrics.rwa);
 assert.match(exportHtml(replay,approved.status,approved.events),/Treasury memo FX-01/);
});

test('reporting dates outside the validated pilot withhold capital, stress and disclosure outputs',()=>{
 const {input,narrative}=evidence();
 for(const [asOf,id] of [['2027-03-31','LEGACY_UNVERIFIED_DATE'],['2027-04-01','APRIL_2027'],['2027-04-02','APRIL_2027'],['2027-02-30','INVALID']]){
  const pack=reportPack({...input,asOf},narrative);
  assert.equal(pack.regulatoryApplicability.regime.id,id);
  assert.equal(pack.calculationReady,false);
  assert.equal(pack.metrics.rwa,null);
  assert.equal(pack.metrics.leverageRatio,null);
  assert.equal(pack.projections.length,0);
  assert.ok(pack.regulatoryApplicability.cases.every(row=>row.pilotRwa===null));
 }
});
