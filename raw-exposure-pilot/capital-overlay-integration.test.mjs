import test from 'node:test';
import assert from 'node:assert/strict';
import {exposureStress} from './demo-release.mjs';
test('capital overlays reconcile baseline and stressed covered perimeter',()=>{
 const controls={ccb:2.5,ccyb:.5,dsib:1,evidence:'Synthetic demonstration'};
 const r=exposureStress(undefined,{id:'OVERLAY_TEST',capitalOverlays:controls});
 assert.equal(r.ready,true);
 for(const [assessment,capital] of [[r.overlays.baseline,r.baseline],[r.overlays.stressed,r.stressed]]){
  assert.deepEqual(assessment.rows.map(x=>x.target),[9.5,11,13]);
  assert.ok(Math.abs(assessment.rows[2].headroom-(capital.totalCapital-.13*capital.rwa))<1e-8);
  assert.equal(assessment.previewOnly,true);
 }
});
