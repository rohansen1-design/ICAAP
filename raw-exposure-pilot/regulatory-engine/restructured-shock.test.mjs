import test from 'node:test';
import assert from 'node:assert/strict';
import {restructuredNpaCase,targetedNpaCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test('all Shock 4 severities reconcile independently to gross pool, provisions and capital',()=>{
 const p=reportPack(restructuredNpaCase(),example),e=p.eligibleCapital;
 assert.deepEqual(p.questions,[]);
 for(const [i,x] of p.npaShock.scenarios.entries()){
  const g=[20,30,40][i],loss=.331*g;
  assert.equal(x.target,null);
  near(x.required,g);near(x.netNpa,66+.665*g);
  near(x.additionalProvision,loss);near(x.rwaDelta,-.335*g);
  near(x.totalRatio,100*(190-loss+12+8+Math.min(11,.0125*(e.creditRwa-g*.335)))/(e.totalRwa-g*.335));
  near(x.migrated.find(y=>y.id==='POOL-IND-A').grossMigration,.6*g);
  near(x.migrated.find(y=>y.id==='POOL-IND-B').grossMigration,.4*g);
  assert.equal(x.migrated.filter(y=>y.grossMigration>0).length,2);
 }
});
test('restructured reconciliation, existing NPA mapping and migration capacity gate Shock 4',()=>{
 for(const [change,field] of [
  [d=>d.restructuredControls.openingRestructuredGross='99','openingRestructuredGross'],
  [d=>d.restructuredPositions[0].facilityId='NPA-LAND','facilityId'],
  [d=>d.restructuredPositions[0].classificationEvidence='','restructuredGross'],
  [d=>d.npaShockPositions.find(x=>x.facilityId==='POOL-IND-A').migrationCapacity='10','approval']
 ]){
  const d=restructuredNpaCase();change(d);
  const p=reportPack(d,example);
  assert.equal(p.npaShock.ready,false);assert.equal(p.calculationReady,false);
  assert.ok(p.metrics.rwa>0&&p.questions.some(q=>q.field===field));
 }
});
test('Shock 4 can coexist with targeted shocks and approved results replay',async()=>{
 const d=restructuredNpaCase(),target=targetedNpaCase();
 for(const k of ['npaTargetControls','npaSegmentMap','npaSegmentControls'])d[k]=target[k];
 d.restructuredControls.severities='SEVERE';
 const s=await submitReview(newReview(),'Maker',{input:d,narrative:example},'Shock 4 evidence ready');
 const a=await decideReview(s,'Approver','Approve','Benchmarked gross migrations');
 const current=a.submissions.at(-1),p=await verifySubmission(current);
 assert.equal(p.npaShock.scenarios.length,5);
 near(p.npaShock.scenarios.at(-1).required,40);
 assert.match(exportHtml(p,a.status,a.events,current.hash),/Restructured standard balance/);
});
