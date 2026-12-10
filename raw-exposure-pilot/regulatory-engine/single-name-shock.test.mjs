import test from 'node:test';
import assert from 'node:assert/strict';
import {singleNameShockCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test('largest borrowers aggregate across facilities and defaults reconcile to capital',()=>{
 const p=reportPack(singleNameShockCase(),example),e=p.eligibleCapital;
 assert.deepEqual(p.questions,[]);
 const ranked=p.singleNameShock.ranking;
 near(ranked[0].exposure,110);
 near(ranked.find(x=>x.borrower==='Synthetic corporate').exposure,64.18284039513581);
 for(const [i,x] of p.singleNameShock.scenarios.entries()){
  const loss=[32,67,107.5][i];
  assert.deepEqual(x.borrowers.map(y=>y.borrower),['LARGEST-A','LARGEST-B','LARGEST-C'].slice(0,i+1));
  assert.deepEqual(x.facilityWork.filter(y=>y.borrower==='LARGEST-A').map(y=>y.id),['A1','A2']);
  near(x.facilityWork[0].provisionPct,100*32/110);
  near(x.loss,loss);near(x.delta,-loss);near(x.cet1,190-loss);
  near(x.capitalRatio,100*(190-loss+12+12+Math.min(11,.0125*(e.creditRwa-loss)))/(e.totalRwa-loss));
 }
});
test('tie ambiguity, missing loss evidence and ranking breaks gate the selected shock',()=>{
 for(const [change,field] of [
  [d=>delete d.singleNameBorrowers[2].tiePriority,'scopeEvidence'],
  [d=>delete d.singleNameLosses[0].evidence,'lossPct'],
  [d=>d.singleNameBorrowers[0].openingExposureControl='109','openingExposureControl']
 ]){
  const d=singleNameShockCase();change(d);const p=reportPack(d,example);
  assert.equal(p.singleNameShock.ready,false);assert.equal(p.calculationReady,false);
  assert.ok(p.metrics.rwa>0&&p.questions.some(q=>q.field===field));
 }
});
test('selected severity, priority at cutoff and approved evidence replay',async()=>{
 const d=singleNameShockCase();d.singleNameControls.severities='SEVERE';d.singleNameBorrowers[2].tiePriority='9';
 const s=await submitReview(newReview(),'Maker',{input:d,narrative:example},'Ready');
 const a=await decideReview(s,'Approver','Approve','Verified');
 const record=a.submissions.at(-1),p=await verifySubmission(record);
 assert.deepEqual(p.singleNameShock.scenarios.map(x=>x.key),['SEVERE']);
 assert.equal(p.singleNameShock.scenarios[0].borrowers.at(-1).borrower,'LARGEST-D');
 assert.match(exportHtml(p,a.status,a.events,record.hash),/Opening ranking and tie controls/);
});
