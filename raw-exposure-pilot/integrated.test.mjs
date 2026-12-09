import test from 'node:test';
import assert from 'node:assert/strict';
import {runIntegrated} from './integrated.mjs';
import {integratedCase} from './integrated-demo.mjs';
const input=()=>structuredClone(integratedCase);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
test('one original input snapshot computes all supported outcomes',()=>{
 const d=input(),r=runIntegrated(d);
 assert.deepEqual(r.questions,[]);
 assert.deepEqual(r.readiness,{capital:true,leverage:true,stress:true,disclosure:true});
 assert.deepEqual(d,integratedCase);
 near(r.working.positions[0].closingMillions,2);
 near(r.creditRwa,702.88);near(r.fx.rwa,10);near(r.capital.cet1,195);
 near(r.capital.totalRwa,702.88+10+6.35/.09);
 near(r.leverage.denominator,555.8-5+2);
 near(r.leverage.ratio,195/552.8*100);
 near(r.stress[2].stressedRatio,20.03315153187152);
 near(r.disclosure.totalRatio,195/(702.88+10+6.35/.09)*100);
});
test('missing lien or deposit control blocks capital and dependent outputs, not leverage',()=>{
 for(const change of [d=>d.protection[0].evidence='',d=>d.balance.protectionControl='']){
  const d=input();change(d);const r=runIntegrated(d);
  assert.equal(r.creditRwa,null);assert.equal(r.leverage.denominator,552.8);
  assert.deepEqual(r.readiness,{capital:false,leverage:true,stress:false,disclosure:false});
  assert.ok(r.questions.some(q=>q.effect==='Credit RWA'));
 }
});
test('missing control or scope blocks leverage while reconciled capital and stress remain visible',()=>{
 for(const change of [d=>d.balance.glAssets='',d=>d.balance.leverageEvidence='']){
  const d=input();change(d);const r=runIntegrated(d);
  assert.deepEqual(r.readiness,{capital:true,leverage:false,stress:true,disclosure:false});
  assert.ok(r.questions.some(q=>q.effect==='Leverage and disclosure'));
 }
});
test('missing capital record evidence prevents capital, leverage, stress and disclosure',()=>{
 const d=input();d.capital[0].evidence='';const r=runIntegrated(d);
 assert.deepEqual(r.readiness,{capital:false,leverage:false,stress:false,disclosure:false});
 assert.ok(r.questions.some(q=>q.section==='capital'&&q.field==='evidence'));
});
test('missing settlement or a mismatched position link blocks aggregate outputs',()=>{
 for(const change of [d=>d.spotTrades[0].settled='',d=>d.positions[0].facilityId='missing',d=>d.positions.shift()]){
  const d=input();change(d);const r=runIntegrated(d);
  assert.equal(r.disclosure,null);assert.equal(r.readiness.capital,false);
  assert.ok(r.questions.some(q=>q.section==='spotTrades'||q.section==='positions'));
 }
});
test('missing scenario approval blocks stress and disclosure while capital and leverage are ready',()=>{
 const d=input();d.plan.approval='';const r=runIntegrated(d);
 assert.deepEqual(r.readiness,{capital:true,leverage:true,stress:false,disclosure:false});
 assert.ok(r.questions.some(q=>q.row==='Plan'&&q.field==='approval'));
});
test('double-counted collateral and unsupported scope do not silently pass',()=>{
 const d=input();d.protection.push({...d.protection[0],id:'SECOND'});const r=runIntegrated(d);
 assert.equal(r.readiness.capital,false);assert.ok(r.questions.some(q=>q.section==='protection'&&q.field==='facilityId'));
});
