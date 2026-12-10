import test from 'node:test';
import assert from 'node:assert/strict';
import {marketAnnexCase,eligibleCapitalCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
import {annexCurveShift} from './ir-market-stress.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));

test('FX translation and reverse threshold reconcile with independent closed-form values',()=>{
 const p=reportPack(marketAnnexCase(),example),e=p.eligibleCapital;
 assert.deepEqual(p.questions,[]);
 const fwd=.6*84/10/1.04**(92/365),slope=8.4-45+fwd;
 for(const [i,x] of p.annexFx.scenarios.entries()){
  const shock=[.15,.2,.25,-.15,-.2,-.25][i];
  near(x.pnl,slope*shock);near(x.actual,45*(1+shock));near(x.fxRwa,x.actual);
  near(x.totalRatio,100*(e.total+slope*shock)/(e.totalRwa+45*shock));
  near(x.trades.reduce((a,t)=>a+t.pnl,0),fwd*shock);
 }
 const reverse=p.annexFx.reverse.result;
 near(reverse.shift,(e.tier1-.03*e.totalRwa)/(.03*45-slope));near(reverse.tier1Ratio,3);
 const long=eligibleCapitalCase();long.annexFxControls=marketAnnexCase().annexFxControls;
 assert.equal(reportPack(long,example).annexFx.reverse.result,null);
});

test('INR parallel, steepening and inversion reprice banking and trading separately',()=>{
 const p=reportPack(marketAnnexCase(),example),results=p.annexIr.scenarios;
 assert.equal(results.length,8);
 near(annexCurveShift('STEEPEN',15/365),0);near(annexCurveShift('STEEPEN',25),.01);
 near(annexCurveShift('INVERT',1),.025);near(annexCurveShift('INVERT',10),-.01);
 const up=results.find(x=>x.key==='PARALLEL_UP BASELINE');
 const flowPv=(flows,y)=>flows.reduce((a,c,i)=>a+c/(1+y)**(i+1),0);
 near(up.deltaNii,-5);
 near(up.deltaEve,flowPv([18.52,-386.48,587.52],.085)-flowPv([23.52,-376.48,587.52],.06));
 const t=92/365;
 const relative=y=>(1+.06*t)/(1+y)**t-flowPv([.05,.05,1.05],y);
 const trading=40*(relative(.085)-relative(.06))-4.7*((1.085)**-t-(1.06)**-t);
 near(up.pnl,trading);
 near(up.tradingOnlyCapitalRatio,100*(p.metrics.totalCapital+trading)/p.metrics.rwa);
});

test('missing rate scope withholds rates while FX remains available, and both replay after approval',async()=>{
 const d=marketAnnexCase();delete d.annexIrControls.approval;
 const missing=reportPack(d,example);
 assert.equal(missing.annexIr.ready,false);assert.equal(missing.annexFx.ready,true);
 assert.equal(missing.calculationReady,false);
 const s=await submitReview(newReview(),'Maker',{input:marketAnnexCase(),narrative:example},'Market scenarios ready');
 const a=await decideReview(s,'Approver','Approve','Reconciled FX and curve cases');
 const x=a.submissions.at(-1),p=await verifySubmission(x);
 const html=exportHtml(p,a.status,a.events,x.hash);
 assert.match(html,/60-day reverse stress/);assert.match(html,/INVERT rate workings/);
});
