import test from 'node:test';
import assert from 'node:assert/strict';
import {marginReplayCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
import {marginCall} from './margin-replay.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));

test('trade proxy, forward repricing, margin and funding reconcile analytically',()=>{
 const p=reportPack(marginReplayCase(),example);assert.deepEqual(p.questions,[]);
 const m=p.marginLookback,t=92/365;
 const proxy=y=>(1+.06*t)/(1+y)**t-.05/(1+y)-.05/(1+y)**2-1.05/(1+y)**3;
 for(const [i,x] of m.tailWorkings.entries()){
  const y=.06-[.006,.012,.024][i];
  const call=40*(proxy(.06)-proxy(y));
  near(x.calls[0].netOutflow,call);near(x.calls[1].netOutflow,-call/2);
  near(m.quantiles[i].outflow,call);
  near(x.forwards[0].stressed,(1.5*84*.99/1.041**t-124/(1+y)**t)/10);
 }
 assert.deepEqual(m.settlement.at(-1),{field:'combinedDate',call:'2026-10-09',settled:'2026-10-12'});
 near(p.capitalLiquidity.without.peakFundingGap,50+m.quantiles.at(-1).outflow);
 assert.equal(p.capitalLiquidity.with.peakFundingGap,0);
});
test('threshold and MTA apply to transfers relative to existing collateral',()=>{
 assert.deepEqual(marginCall(-3,1,1,.5,1),{target:-2,netOutflow:3});
 assert.deepEqual(marginCall(2,1,1,.5,1),{target:1.5,netOutflow:0});
 assert.deepEqual(marginCall(2.5,1,1,.5,1),{target:2,netOutflow:-1});
});
test('missing factors and inconsistent CSA controls withhold liquidity while keeping current capital',()=>{
 for(const edit of [d=>d.marginReplayFactors.pop(),d=>delete d.marginReplayFactors[0].usdBps,
  d=>d.marginReplayTerms[0].mta='1',d=>d.marginReplayTerms[0].settlementDays='2']){
  const d=marginReplayCase();edit(d);const p=reportPack(d,example);
  assert.equal(p.marginLookback.ready,false);assert.equal(p.liquidity.ready,false);assert.ok(p.metrics.rwa>0);
 }
});
test('approved report reproduces tail trades and margin calls from historical factors',async()=>{
 const s=await submitReview(newReview(),'Maker',{input:marginReplayCase(),narrative:example},'Market and agreements ready');
 const a=await decideReview(s,'Approver','Approve','Verified the collateral bridge');
 const x=a.submissions.at(-1),p=await verifySubmission(x);
 assert.match(exportHtml(p,a.status,a.events,x.hash),/Severe trade revaluation and cash calls/);
 near(p.marginLookback.quantiles.at(-1).outflow,2.4034867820464);
});
