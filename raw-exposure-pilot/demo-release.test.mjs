import test from 'node:test';
import assert from 'node:assert/strict';
import {demoRelease,exposureStress} from './demo-release.mjs';
import {aprilDemo} from './april-2027.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('covered baseline reconciles risk rows and capital',()=>{
 const r=demoRelease();assert.equal(r.ready,true);
 near(r.baseline.rwa,r.rows.reduce((n,x)=>n+x.rwa,0));
 near(r.baseline.crar,100*r.baseline.totalCapital/r.baseline.rwa);
 assert.ok(r.pending.length);assert.equal(r.workings.bridge.totalRwa,null);
});
test('combined credit and equity stress recomputes RWA and recognises loss once',()=>{
 const data=aprilDemo();
 const r=exposureStress(data,{id:'COMBINED',downgrades:[{id:'CORP-1',rating:'BB',odrPct:2}],equityDeclinePct:40});
 assert.equal(r.ready,true);near(r.loss,4);
 near(r.stressed.totalCapital,r.baseline.totalCapital-4);
 near(r.rows.find(x=>x.id==='credit').stressed-r.rows.find(x=>x.id==='credit').baseline,50);
 near(r.rows.find(x=>x.id==='equity').baseline-r.rows.find(x=>x.id==='equity').stressed,31.5);
 near(r.stressed.rwa,r.rows.reduce((n,x)=>n+x.stressed,0));
 assert.equal(data.facilities[0].rating,'BBB');assert.equal(data.equityPositions[0].value,10);
});
test('missing source evidence withholds demo capital',()=>{
 const data=aprilDemo();delete data.creditControls.evidence;
 assert.equal(demoRelease(data).ready,false);
});
