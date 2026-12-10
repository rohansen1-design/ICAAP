import test from 'node:test';
import assert from 'node:assert/strict';
import {targetedNpaCase} from '../integrated-demo.mjs';
import {reportPack,newReview,submitReview,decideReview,verifySubmission} from '../report-pack.mjs';
import {example,exportHtml} from '../report-view.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test('industry and sector scenarios match independent targets and capital bridge',()=>{
 const p=reportPack(targetedNpaCase(),example),e=p.eligibleCapital;
 assert.deepEqual(p.questions,[]);
 assert.equal(p.calculationReady,true);
 for(const [i,x] of p.npaShock.scenarios.entries()){
  const basis=i<2?660:760, delta=basis*(i%2?.05:.03),g=delta/.665;
  near(x.netNpa,66+delta);near(x.required,g);near(x.additionalProvision,g*.331);
  near(x.rwaDelta,-.335*g);
  near(x.totalRatio,100*(190-g*.331+12+8+Math.min(11,.0125*(e.creditRwa-g*.335)))/(e.totalRwa-g*.335));
  x.groups.forEach(y=>near(y.result,y.netNpa+y.gross*(i%2?.05:.03)));
 }
 const [industry,,sector]=p.npaShock.scenarios;
 assert.deepEqual(industry.groups.map(x=>x.key),['IND-A','IND-B','IND-C','IND-D','IND-E']);
 assert.equal(industry.migrated.find(x=>x.id==='POOL-IND-F').grossMigration,0);
 assert.ok(sector.migrated.find(x=>x.id==='POOL-IND-F').grossMigration>0);
 for(const x of [industry,sector])near(x.migrated.find(y=>y.id==='POOL-IND-A').netNpa,5.1);
});
test('tie evidence, incomplete mappings and infeasible migration withhold selected shocks',()=>{
 for(const [change,field] of [
  [d=>delete d.npaTargetControls.tieReason,'tieSelection'],
  [d=>d.npaSegmentMap.pop(),'approval'],
  [d=>d.npaSegmentControls[0].gross='171','evidence'],
  [d=>d.npaShockPositions.at(-2).migrationCapacity='0','approval'],
  [d=>d.npaTargetControls.severities='SEVERE','severities']
 ]){
  const d=targetedNpaCase();change(d);const p=reportPack(d,example);
  assert.equal(p.npaShock.ready,false);assert.equal(p.calculationReady,false);assert.ok(p.metrics.rwa>0);
  assert.ok(p.questions.some(x=>x.field===field));
 }
});
test('sector-only selection bypasses the industry tie and replays approved evidence',async()=>{
 const d=targetedNpaCase();d.npaTargetControls.tests='SECTOR';d.npaTargetControls.severities='MEDIUM';delete d.npaTargetControls.tieSelection;
 const a=await submitReview(newReview(),'Maker',{input:d,narrative:example},'Sector case ready');
 const b=await decideReview(a,'Approver','Approve','Reproduced');
 const s=b.submissions.at(-1),p=await verifySubmission(s);
 assert.deepEqual(p.npaShock.scenarios.map(x=>x.key),['SHOCK_3 MEDIUM']);
 assert.match(exportHtml(p,b.status,b.events,s.hash),/Gross denominator/);
});
