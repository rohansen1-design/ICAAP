import test from 'node:test';
import assert from 'node:assert/strict';
import {assessCapitalOverlays as assess} from './capital-overlays.mjs';
test('combined buffer headroom and stressed breach',()=>{
 const controls={ccb:2.5,ccyb:.5,dsib:1,evidence:'Synthetic'};
 const r=assess({cet1:100,tier1:120,total:140,rwa:1000},controls);
 assert.deepEqual(r.rows.map(x=>x.target),[9.5,11,13]);
 assert.deepEqual(r.rows.map(x=>x.headroom),[5,10,10]);
 const stress=assess({cet1:90,tier1:110,total:130,rwa:1100},controls);
 assert.ok(stress.rows.every(x=>x.targetBreach&&!x.minimumBreach));
});
