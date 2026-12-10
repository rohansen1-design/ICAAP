import test from 'node:test';
import assert from 'node:assert/strict';
import {segmentDefaultCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));

test('Shock 9 selects 1, 3 or 5 sectors and defaults all their borrowers',()=>{
 const d=segmentDefaultCase();d.defaultSegmentMembers.reverse();
 const p=reportPack(d,example),e=p.eligibleCapital;
 assert.deepEqual(p.questions,[]);
 for(const [i,x] of p.singleNameShock.scenarios.entries()){
  const loss=[44,119.5,196][i];
  assert.deepEqual(x.segments.map(y=>y.id),['SECTOR-A','SECTOR-B','SECTOR-C','SECTOR-D','SECTOR-E'].slice(0,[1,3,5][i]));
  assert.equal(x.borrowers.length,[2,4,6][i]);
  assert.equal(x.facilityWork.length,x.borrowers.length+1);
  assert.equal(x.facilityWork.filter(y=>y.segmentId==='SECTOR-A').length,3);
  near(x.loss,loss);near(x.delta,-loss);
  near(x.capitalRatio,100*(290-loss+12+12+Math.min(11,.0125*(e.creditRwa-loss)))/(e.totalRwa-loss));
 }
});

test('missing mappings, unreconciled sector balances and cutoff ties withhold Shock 9',()=>{
 for(const [change,section] of [
  [d=>d.defaultSegmentMembers.pop(),'segmentDefaultControls'],
  [d=>d.defaultSegmentExposures[0].openingExposure='139','defaultSegmentExposures'],
  [d=>delete d.defaultSegmentExposures[2].tiePriority,'segmentDefaultControls']
 ]){
  const d=segmentDefaultCase();change(d);const p=reportPack(d,example);
  assert.equal(p.singleNameShock.ready,false);assert.equal(p.calculationReady,false);assert.ok(p.metrics.rwa>0);
  assert.ok(p.questions.some(q=>q.section===section));
 }
});

test('approved industry selection and alternate tie ranking reproduce from the frozen report',async()=>{
 const d=segmentDefaultCase();d.segmentDefaultControls.dimension='INDUSTRY';d.segmentDefaultControls.severities='MEDIUM';
 d.defaultSegmentExposures.find(x=>x.segmentId==='SECTOR-C').tiePriority='10';
 const s=await submitReview(newReview(),'Maker',{input:d,narrative:example},'Segment scope ready');
 const a=await decideReview(s,'Approver','Approve','Reproduced ranks and losses');
 const snapshot=a.submissions.at(-1),p=await verifySubmission(snapshot),[x]=p.singleNameShock.scenarios;
 assert.equal(x.dimension,'INDUSTRY');
 assert.deepEqual(x.segments.map(y=>y.id),['SECTOR-A','SECTOR-B','SECTOR-D']);
 assert.match(exportHtml(p,a.status,a.events,snapshot.hash),/SHOCK_9 MEDIUM/);
});
