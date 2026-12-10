import test from 'node:test';
import assert from 'node:assert/strict';
import {groupDefaultCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test('largest connected group and member default waterfall independently reconcile',()=>{
 const d=groupDefaultCase();
 d.groupMembers.reverse();
 const p=reportPack(d,example),e=p.eligibleCapital;
 assert.deepEqual(p.questions,[]);
 assert.deepEqual(p.singleNameShock.groupRanking.map(x=>x.id),['GROUP-X','GROUP-Y']);
 for(const [i,x] of p.singleNameShock.scenarios.entries()){
  const loss=[107.5,163.5,175.5][i];
  assert.equal(x.groupId,'GROUP-X');near(x.groupExposure,470);
  assert.deepEqual(x.borrowers.map(y=>y.borrower),['LARGEST-A','LARGEST-B','LARGEST-C','LARGEST-E','LARGEST-F','LARGEST-G'].slice(0,[3,5,6][i]));
  assert.equal(x.facilityWork.length,x.borrowers.length+1);
  near(x.loss,loss);near(x.delta,-loss);near(x.cet1,290-loss);
  near(x.capitalRatio,100*(290-loss+12+12+Math.min(11,.0125*(e.creditRwa-loss)))/(e.totalRwa-loss));
 }
});
test('group membership, exposure controls and member cutoff priorities gate review',()=>{
 for(const [change,section] of [
  [d=>d.groupMembers.push({...d.groupMembers[0]}),'groupMembers'],
  [d=>d.groupExposureControls[0].openingExposure='469','groupExposureControls'],
  [d=>delete d.singleNameBorrowers.find(x=>x.borrower==='LARGEST-C').tiePriority,'groupDefaultControls']
 ]){
  const d=groupDefaultCase();change(d);const p=reportPack(d,example);
  assert.equal(p.singleNameShock.ready,false);assert.equal(p.calculationReady,false);assert.ok(p.metrics.rwa>0);
  assert.ok(p.questions.some(q=>q.section===section));
 }
});
test('approved Shock 8 remains distinct from Shock 7 and replays',async()=>{
 const d=groupDefaultCase();d.singleNameControls.severities='BASELINE';d.groupDefaultControls.severities='SEVERE';
 const s=await submitReview(newReview(),'Maker',{input:d,narrative:example},'Concentration controls complete');
 const a=await decideReview(s,'Approver','Approve','Both runs reproduced');
 const current=a.submissions.at(-1),p=await verifySubmission(current);
 assert.deepEqual(p.singleNameShock.scenarios.map(x=>[x.key,x.borrowers.length]),[['BASELINE',1],['SHOCK_8 SEVERE',6]]);
 assert.match(exportHtml(p,a.status,a.events,current.hash),/GROUP-X/);
});
