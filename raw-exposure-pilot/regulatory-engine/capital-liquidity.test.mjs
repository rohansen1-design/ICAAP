import test from 'node:test';
import assert from 'node:assert/strict';
import {capitalLiquidityCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test('independent benchmark ties sale, pledge, cash and capital on the same opening scope',()=>{
 const p=reportPack(capitalLiquidityCase(),example),x=p.capitalLiquidity,e=p.eligibleCapital;
 assert.deepEqual(p.questions,[]);
 near(x.without.peakFundingGap,62);near(x.with.peakFundingGap,0);
 assert.equal(x.with.firstShortfall,null);near(x.with.closingBalance,-43+40+32);
 const fee=32*.12*29/365;
 near(x.assetSaleLoss,10);near(x.fundingCost,fee);near(x.with.cet1,190-10-fee);
 near(x.with.rwa,e.totalRwa-50*.2025*12.5);
 near(x.with.capitalRatio,100*(e.total-10-fee)/x.with.rwa);
 near(p.marketConversion.fx.table45Rwa,12.5*p.marketConversion.fx.charge);
});
test('asset reuse, unavailable cash and in-horizon repayment are treated explicitly',()=>{
 const duplicate=capitalLiquidityCase();duplicate.liquidityActions[1].assetId=duplicate.liquidityActions[0].assetId;
 let p=reportPack(duplicate,example);assert.equal(p.capitalLiquidity.ready,false);assert.ok(p.liquidity.ready);
 const reused=capitalLiquidityCase();reused.liquidityPositions[3].sourceId='EQ-SALE';
 assert.equal(reportPack(reused,example).capitalLiquidity.ready,false);
 const repaid=capitalLiquidityCase();repaid.liquidityActions[1].repaymentDate='2026-10-10';
 p=reportPack(repaid,example);
 near(p.capitalLiquidity.with.closingBalance,-3-32*.12/365);
 near(p.capitalLiquidity.working[1].repayment,32+32*.12/365);
});
test('approved action comparison and conversion basis replay',async()=>{
 const s=await submitReview(newReview(),'Maker',{input:capitalLiquidityCase(),narrative:example},'Combined plan ready');
 const a=await decideReview(s,'Approver','Approve','Reconciled action bridge');
 const x=a.submissions.at(-1),p=await verifySubmission(x);
 near(p.capitalLiquidity.with.peakFundingGap,0);
 assert.match(exportHtml(p,a.status,a.events,x.hash),/Daily cash comparison/);
});
