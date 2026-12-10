import test from 'node:test';
import assert from 'node:assert/strict';
import {marginLookbackCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';

test('historical tail ranks feed the corresponding scenario while separate receipts do not offset',()=>{
 const d=marginLookbackCase(),p=reportPack(d,example);
 assert.deepEqual(p.questions,[]);
 assert.deepEqual(p.marginLookback.quantiles.map(x=>[x.rank,x.outflow]),[[950,3],[990,7],[999,12]]);
 assert.deepEqual(p.liquidity.scenarios.map(x=>x.working.find(y=>y.category==='MARGIN').outflow),[3,7,12]);
 assert.equal(p.capitalLiquidity.without.peakFundingGap,62);
 assert.equal(p.capitalLiquidity.with.peakFundingGap,0);
 d.marginLookbackHistory.at(-4).netOutflow='16';d.marginLookbackSets[0].signedTotal='3262';
 const next=reportPack(d,example);
 assert.equal(next.marginLookback.quantiles.at(-1).outflow,16);
 assert.equal(next.capitalLiquidity.without.peakFundingGap,66);
});
test('missing or duplicate set-date points and unmatched signed totals block dependent modules',()=>{
 for(const update of [d=>d.marginLookbackHistory.pop(),d=>d.marginLookbackHistory.push({...d.marginLookbackHistory[0]}),
                      d=>d.marginLookbackSets[0].signedTotal='3257']){
  const d=marginLookbackCase();update(d);const p=reportPack(d,example);
  assert.equal(p.marginLookback.ready,false);assert.equal(p.liquidity.ready,false);assert.equal(p.capitalLiquidity.ready,false);
  assert.equal(p.calculationReady,false);assert.ok(p.metrics.rwa>0);
 }
});
test('approved source data reproduce the margin quantiles and liquidity result',async()=>{
 const s=await submitReview(newReview(),'Maker',{input:marginLookbackCase(),narrative:example},'History reconciled');
 const a=await decideReview(s,'Approver','Approve','Replayed historical and funding sensitivity');
 const x=a.submissions.at(-1),p=await verifySubmission(x);
 assert.equal(p.marginLookback.quantiles.at(-1).outflow,12);
 assert.match(exportHtml(p,a.status,a.events,x.hash),/Derivative margin look-back/);
});
