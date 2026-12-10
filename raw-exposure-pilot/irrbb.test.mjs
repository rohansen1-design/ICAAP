import test from 'node:test';
import assert from 'node:assert/strict';
import {irrbbCase} from './integrated-demo.mjs';
import {calculateIrrbb} from './irrbb.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from './report-pack.mjs';
import {example,exportHtml} from './report-view.mjs';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,JSON.stringify({a,b}));
const pv=(flows,y)=>flows.reduce((total,cf,i)=>total+cf/(1+y)**(i+1),0);

test('IRRBB INR and USD parallel shock results match independent cash-flow benchmarks',()=>{
 const x=calculateIrrbb(irrbbCase());
 assert.deepEqual(x.questions,[]);
 assert.equal(x.ready,true);
 const [inr,usd]=x.results;
 const inrBase=pv([23.52,-376.48,587.52],.06);
 const usdBase=pv([-.091,.212],.04);
 near(inr.base.eve,inrBase);near(usd.base.eve,usdBase);
 near(inr.up.deltaEve,pv([19.52,-384.48,587.52],.08)-inrBase);
 near(inr.down.deltaEve,pv([27.52,-368.48,587.52],.04)-inrBase);
 near(usd.up.deltaEve,pv([-.0895,.214],.05)-usdBase);
 near(usd.down.deltaEve,pv([-.0925,.210],.03)-usdBase);
 near(inr.up.deltaNii,-4);near(inr.down.deltaNii,4);
 near(usd.up.deltaNii,.0015);near(usd.down.deltaNii,-.0015);
});

test('coverage has all DF table families and approved report replays IRRBB from raw input',async()=>{
 const input=irrbbCase(),narrative={...example};
 const p=reportPack(input,narrative);
 assert.equal(p.coverage.length,26);
 assert.equal(p.coverage.filter(x=>x.item.startsWith('DF-')).length,18);
 assert.match(p.coverage.find(x=>x.item.startsWith('DF-9 ')).status,/Partially/);
 assert.equal(p.lines.filter(x=>x.id.startsWith('DF-9 b ')).length,8);
 near(p.lines.find(x=>x.id==='DF-9 b INR up ΔNII').value,-4);
 const s=await submitReview(newReview(),'Maker',{input,narrative},'Reviewed ALM controls');
 const a=await decideReview(s,'Approver','Approve','Reconciled DF-9 sensitivities');
 const last=a.submissions.at(-1), replay=await verifySubmission(last);
 assert.deepEqual(replay.irrbb,p.irrbb);
 const html=exportHtml(replay,a.status,a.events,last.hash);
 assert.match(html,/Banking-book rate risk/);assert.match(html,/Regulatory coverage register/);
});

test('missing curve, unreconciled controls and unsupported behaviour withhold IRRBB without changing Pillar 1',async()=>{
 for(const change of [x=>x.irrbbCurves.pop(),x=>x.irrbbCurves[0].assetControl='500',x=>x.irrbbPolicy.nmdTreatment='MODEL_REQUIRED']){
  const input=irrbbCase();change(input);
  const p=reportPack(input,example);
  assert.equal(p.irrbb.ready,false);assert.equal(p.calculationReady,false);
  assert.equal(p.lines.find(x=>x.id==='DF-9 b').status,'Withheld');
  near(p.metrics.rwa,805.4278795208007);
  await assert.rejects(submitReview(newReview(),'Maker',{input,narrative:example},'Attempt'),/Resolve calculation/);
 }
});
