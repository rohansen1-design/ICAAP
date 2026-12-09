import test from 'node:test';
import assert from 'node:assert/strict';
import {runIntegrated} from './integrated.mjs';
import {integratedCase,integratedDerivativeCase} from './integrated-demo.mjs';
const input=()=>structuredClone(integratedCase);
const otcInput=()=>structuredClone(integratedDerivativeCase);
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

test('open INR swap reconciles capital, leverage, stress and disclosure',()=>{
 const r=runIntegrated(otcInput()),x=r.working.irs;
 assert.deepEqual(r.questions,[]);
 assert.ok(Object.values(r.readiness).every(Boolean));
 near(x.ccr.working[0].rc,2);near(x.ccr.working[0].pfe,.5);
 near(x.ccr.working[0].eadDefault,2.4);near(x.ccr.defaultRwa,.72);
 const maturity=1096/365;
 near(x.ccr.cvaRwa,2.33*.007*2.5*(1-Math.exp(-.05*maturity))/.05/.09);
 const fixedSensitivity=(5/1.06+2*5/1.06**2+3*105/1.06**3)/1.06*.008;
 const t=92/365, floatPv=100*(1+.06*t)/1.06**t;
 const floatSensitivity=floatPv*t/1.06*.01;
 near(x.market.rwa,(fixedSensitivity-.6*floatSensitivity)/.09);
 near(r.disclosure.totalRwa,r.disclosure.creditRwa+r.disclosure.operationalRwa+r.disclosure.fxRwa+x.ccr.defaultRwa+x.ccr.cvaRwa+x.market.rwa);
 near(r.leverage.denominator,557.7-5-1.9+2+2.5);
 near(r.disclosure.leverageRatio,195/555.3*100);
 const spot=runIntegrated(input());
 for(const [i,p] of r.stress.entries()){
  near(p.rwa-p.baseRwa,x.stressed.rwa-x.market.rwa);
  near(p.stressedCapital-spot.stress[i].stressedCapital,x.stressPnl);
  near(p.derivativePnl,i===0?x.stressPnl:0);
 }
 near(r.disclosure.stressFinalYear.stressedRatio,100*r.stress.at(-1).stressedCapital/r.stress.at(-1).rwa);
});

for(const [section,remove,field] of [
 ['derivatives',d=>delete d.derivatives[0].valuationEvidence,'valuationEvidence'],
 ['netting',d=>delete d.netting,'opinion'],
 ['margin',d=>delete d.margin,'statement']
]){
 test('withhold dependent outputs and identify missing '+section,()=>{
  const d=otcInput();remove(d);
  const r=runIntegrated(d);
  assert.deepEqual(r.readiness,{capital:false,leverage:false,stress:false,disclosure:false});
  assert.equal(r.capital.totalRwa,null);assert.equal(r.leverage,null);
  assert.deepEqual(r.stress,[]);assert.equal(r.disclosure,null);near(r.creditRwa,702.88);
  assert.ok(r.questions.some(q=>q.section===section&&q.field===field&&/(Supply|Provide)/.test(q.message)));
 });
}
test('missing IRS scenario approval withholds stress and disclosure only',()=>{
 const d=otcInput();delete d.irsScenario.approval;
 const r=runIntegrated(d);
 assert.deepEqual(r.readiness,{capital:true,leverage:true,stress:false,disclosure:false});
 assert.ok(r.questions.some(q=>q.section==='irsScenario'&&q.field==='approval'));
});
test('missing trade, nonzero margin or recognised netting prevents gross treatment',()=>{
 for(const change of [d=>d.derivatives=[],d=>d.margin.posted='1',d=>d.netting.status='RECOGNISED']){
  const d=otcInput();change(d);const r=runIntegrated(d);
  assert.equal(r.capital.totalRwa,null);assert.equal(r.leverage,null);
 }
});
