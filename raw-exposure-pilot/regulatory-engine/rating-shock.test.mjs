import test from 'node:test';
import assert from 'node:assert/strict';
import {ratingShockCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test('rated name allocations and independent RWA benchmark include linked trades and facilities',()=>{
 const p=reportPack(ratingShockCase(),example);
 assert.deepEqual(p.questions,[]);
 const a=.03527512470681873,b=.011582244358937194;
 const cva=(x,y)=>2.33*Math.sqrt(.25*(x+y)**2+.75*(x*x+y*y))/.09;
 for(const [i,x] of p.ratingShock.scenarios.entries()){
  const n=[1,2,4][i];
  assert.equal(x.chosen.length,n+2);
  assert.equal(x.allocations.find(g=>g.grade==='BBB-').selected,n);
  assert.deepEqual(x.chosen.slice(0,2).map(y=>y.stressedRating),['A+','BBB+']);
  assert.ok(x.facilities.filter(y=>y.borrower==='Synthetic corporate').length>1);
  near(x.after.loan-x.before.loan,13.4+n);
  near(x.after.ccr-x.before.ccr,1.794840395135808*.2+.5377050590194647*.5);
  near(x.after.cva-x.before.cva,cva(a*.008/.007,b*.01/.008)-cva(a,b));
  near(x.after.posted-x.before.posted,.5);
  near(x.totalRwa,p.metrics.rwa+x.rwaChange);near(x.cet1,190);
 }
});
test('population, priority and unsupported stressed rating withhold only the selected shock',()=>{
 for(const [change,field] of [
  [d=>d.ratingShockControls.ratedBorrowers='21','ratedBorrowers'],
  [d=>d.ratingShockBorrowers.at(-1).priority='1','priority'],
  [d=>{d.ratingShockBorrowers[0].openingRating='CCC';for(const f of d.facilities)if(f.borrower==='Synthetic corporate')f.rating='CCC';},'approval']
 ]){
  const d=ratingShockCase();change(d);
  const p=reportPack(d,example);
  assert.equal(p.ratingShock.ready,false);assert.equal(p.calculationReady,false);
  assert.ok(p.metrics.rwa>0&&p.questions.some(q=>q.section.startsWith('ratingShock')&&q.field===field));
 }
});
test('selected downgrade severity is exported and reproducible',async()=>{
 const d=ratingShockCase();d.ratingShockControls.severities='SEVERE';
 const s=await submitReview(newReview(),'Maker',{input:d,narrative:example},'Ratings and controls ready');
 const a=await decideReview(s,'Approver','Approve','Reproduced the bridge');
 const current=a.submissions.at(-1),p=await verifySubmission(current);
 assert.deepEqual(p.ratingShock.scenarios.map(x=>x.key),['SEVERE']);
 assert.match(exportHtml(p,a.status,a.events,current.hash),/Stressed CVA weight/);
});
