import test from 'node:test';
import assert from 'node:assert/strict';
import {npaShockCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test('Annex IV NPA severity independently reconciles net NPA, provision loss and capital',()=>{
 const d=npaShockCase(),p=reportPack(d,example);
 assert.deepEqual(p.questions,[]);
 const standard=d.facilities.filter(x=>x.status==='PERFORMING').reduce((a,x)=>a+Number(x.drawn),0);
 for(const [i,x] of p.npaShock.scenarios.entries()){
  const target=[99,132,165][i],m=(target-40.6)/.665;
  const loss=25.4+.335*m+.01*(standard-m)-.004*standard,delta=-25.15-.335*m;
  near(x.netNpa,target);near(x.required,m);near(x.additionalProvision,loss);near(x.rwaDelta,delta);near(x.tier2Debt,8);
  near(x.totalRatio,100*(190-loss+12+8+Math.min(11,.0125*(p.eligibleCapital.creditRwa+delta)))/(p.metrics.rwa+delta));
 }
});
test('selection, insufficient migration pool and controls affect the shock independently of current capital',()=>{
 const d=npaShockCase();d.npaShockControls.severities='MEDIUM';
 assert.deepEqual(reportPack(d,example).npaShock.scenarios.map(x=>x.key),['MEDIUM']);
 d.npaShockPositions.at(-1).migrationCapacity='100';
 let p=reportPack(d,example);
 assert.equal(p.calculationReady,false);assert.ok(p.metrics.rwa>0);
 assert.ok(p.questions.some(x=>x.message.includes('approved pool')));
 d.npaShockControls.netNpa='65';p=reportPack(d,example);
 assert.ok(p.questions.some(x=>x.field==='controlEvidence'));
});
test('approved NPA shock reproduces from its frozen assessment inputs',async()=>{
 const s=await submitReview(newReview(),'Maker',{input:npaShockCase(),narrative:example},'Ready');
 const a=await decideReview(s,'Approver','Approve','Verified');
 near((await verifySubmission(a.submissions.at(-1))).npaShock.scenarios.at(-1).netNpa,165);
});
