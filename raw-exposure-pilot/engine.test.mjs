import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate} from './engine.mjs';
import {demo} from './demo.mjs';
const copy=()=>structuredClone(demo);
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} ≠ ${expected}`);
test('demo reconciles and computes independently known capital and stress values',()=>{
 const r=calculate(copy());assert.deepEqual(r.issues,[]);
 near(r.workings[0].before,750);near(r.workings[0].after,690);
 near(r.workings[1].ltv,80);near(r.workings[1].after,.28);
 near(r.workings[2].ead,52);near(r.workings[2].after,15.6);
 near(r.creditRwa,705.88);near(r.finance.cet1,195);near(r.finance.opCharge,6.35);
 near(r.finance.opRwa,6.35*12.5);near(r.finance.totalRwa,(705.88+6.35*12.5));
 near(r.risk[0].baseLoss,16.72);near(r.risk[0].weakLoss,17.68);near(r.addOn,.96);
 near(r.projections[0].netResidualInStress,0);near(r.projections[0].stressedCapital,195+13.5-19.5808*1.04);
 near(r.reverse.lossCapacity,195-.09*(705.88+6.35*12.5));
});
test('asks rating history even when the high aggregate determines weight',()=>{
 const d=copy();d.facilities[0].wasRated='';const r=calculate(d);
 assert.ok(r.issues.some(q=>q.field==='wasRated'));assert.equal(r.creditRwa,null);
});
test('inconsistent exposure totals cannot produce approved RWA',()=>{
 const d=copy();d.facilities[0].systemExposure='350';const r=calculate(d);
 assert.ok(r.issues.some(q=>q.id==='NBFC-01'&&q.field==='systemExposure'));assert.equal(r.creditRwa,null);
});
test('rating-history thresholds are strict and unknown history blocks ambiguous weight',()=>{
 for(const [a,h,rw] of [[100,'YES',100],[100,'UNKNOWN',100],[150,'YES',150],[150,'NO',100],[200,'YES',150],[200,'UNKNOWN',undefined],[200.01,'UNKNOWN',150]]){
  const d=copy();Object.assign(d.facilities[0],{drawn:'90',bankExposure:'90',systemExposure:String(a),wasRated:h});d.controls.drawn='140.8';
  const r=calculate(d);assert.equal(r.workings[0].rw,rw);assert.equal(r.workings[0].blocked,rw===undefined);
 }
});
test('80% housing LTV is retained while unavailable preferential treatment is blocked',()=>{
 const d=copy();d.facilities[1].sanctionDate='2024-03-01';const r=calculate(d);
 near(r.workings[1].ltv,80);assert.equal(r.workings[1].blocked,true);assert.equal(r.creditRwa,null);
});
test('ineligible or mismatched CRM is not recognised',()=>{
 const d=copy();d.guarantees[0].eligible='NO';near(calculate(d).workings[0].after,750);
 d.guarantees[0].eligible='YES';d.guarantees[0].sameCurrency='NO';const r=calculate(d);
 assert.equal(r.workings[0].blocked,true);assert.equal(r.creditRwa,null);
});
test('missing plan does not suppress reconciled Pillar 1; unsupported treasury suppresses aggregate',()=>{
 let d=copy();d.plan={};let r=calculate(d);near(r.finance.totalRwa,(705.88+6.35*12.5));assert.equal(r.complete,false);assert.equal(r.projections.length,0);
 d=copy();d.finance.treasuryScope='ACTIVE';r=calculate(d);near(r.creditRwa,705.88);assert.equal(r.finance.totalRwa,null);
});
test('missing amounts, blank ratings and reconciliation breaks are unresolved',()=>{
 for(const mutate of [d=>d.facilities[0].undrawn='',d=>d.facilities[0].ratingStatus='',d=>d.controls.drawn='1']){
  const d=copy();mutate(d);const r=calculate(d);assert.ok(r.issues.length);assert.equal(r.creditRwa,null);
 }
});
test('BIA excludes zero and negative years',()=>{
 const d=copy();d.finance.income2='-8';d.finance.income3='-100';const r=calculate(d);
 assert.deepEqual(r.finance.gi,[40,0,-90]);near(r.finance.opCharge,6);
});
import {capitalConservation} from './capital-buffer.mjs';
test('CCB first allocates CET1 to Tier 1 and total minima',()=>{
 const r=capitalConservation(100,9);
 near(r.freeCet1,0);near(r.bufferShortfall,2.5);assert.equal(r.conservationRate,100);
 const q=capitalConservation(100,9,1.5,2);
 near(q.freeCet1,3.5);assert.equal(q.conservationRate,0);
});
test('CCB exact boundaries and below-minimum result',()=>{
 for(const [cet1,conserve] of [[9.625,100],[10.25,80],[10.875,60],[11.5,40],[11.50001,0],[8.99,null]])assert.equal(capitalConservation(100,cet1).conservationRate,conserve);
});
test('CRE, CRE-RH and REIT classifications with evidence and boundary inputs',()=>{
 for(const [cls,market,overseas,rw] of [['CRE','','',100],['CRE_RH','','',75],['REIT','NO','NO',100],['REIT','YES','NO',125],['REIT','','YES',150]]){
  const d=copy();Object.assign(d.facilities[2],{class:cls,classEvidence:'Synthetic approval',reitCapitalMarket:market,reitOverseasBranch:overseas});
  const r=calculate(d);assert.deepEqual(r.issues,[]);assert.equal(r.workings[2].rw,rw);
 }
 const d=copy();Object.assign(d.facilities[2],{class:'REIT',classEvidence:'Synthetic approval',reitOverseasBranch:'NO'});
 assert.equal(calculate(d).creditRwa,null);
});
import {treasuryDemo} from './demo.mjs';
test('synthetic spot positions reconcile, net by currency, and use higher NOOP limit',()=>{
 const r=calculate(structuredClone(treasuryDemo));
 assert.deepEqual(r.issues,[]);
 near(r.market.gross.ASSET,16.8);near(r.market.gross.LIABILITY,17.4);
 near(r.market.long,8.4);near(r.market.short,9);near(r.market.actual,9);
 near(r.market.rwa,10);near(r.market.charge,.9);
 near(r.finance.totalRwa,calculate(copy()).finance.totalRwa+10);
 near(r.projections[0].rwa,calculate(copy()).projections[0].rwa+10);
});
test('actual short side governs when it exceeds the approved limit',()=>{
 const d=structuredClone(treasuryDemo);d.finance.fxNoopLimit='8';
 near(calculate(d).market.rwa,9);
});
test('treasury reconciliation and unconfirmed perimeter block full RWA',()=>{
 for(const modify of [d=>d.controls.fxLiabilityTotal='1',d=>d.finance.fxPerimeterConfirmed='',d=>d.finance.treasuryScope='NONE',d=>d.treasury[0].asOf='2026-10-06',d=>d.finance.fxLimitEvidence='']){
  const d=structuredClone(treasuryDemo);modify(d);const r=calculate(d);
  assert.equal(r.complete,false);assert.equal(r.finance.totalRwa,null);near(r.creditRwa,705.88);
 }
});
import {derivativeDemo} from './demo.mjs';
const otc=()=>structuredClone(derivativeDemo);
test('CEM and CVA distinguish incurred loss reduction from portfolio CVA exposure',()=>{
 const r=calculate(otc()),w=r.ccr.working[0],c=r.ccr.counterparties[0];
 near(w.rc,2);near(w.pfe,.5);near(w.eadBefore,2.5);near(w.eadDefault,2.4);near(r.ccr.defaultRwa,.72);
 near(c.eadBefore,2.5);near(r.ccr.cvaCharge,2.33*.007*2.5*(1-Math.exp(-.05*(1096/365)))/.05);
 near(r.ccr.cvaRwa,r.ccr.cvaCharge/.09);assert.equal(r.finance.totalRwa,null);assert.equal(r.complete,false);
});
test('negative MTM removes RC but leaves gross PFE',()=>{
 const d=otc();d.derivatives[0].mtm='-2';d.controls.derivativeMtm='-2';
 const w=calculate(d).ccr.working[0];near(w.rc,0);near(w.pfe,.5);
});
test('2026 CEM residual maturity boundaries use inclusive one- and five-year bands',()=>{
 for(const [date,factor] of [['2027-10-07',.0025],['2027-10-08',.005],['2031-10-07',.005],['2031-10-08',.015]]){
  const d=otc();d.derivatives[0].maturity=date;near(calculate(d).ccr.working[0].factor,factor);
 }
});
test('inconsistent controls, missing CVA evidence and ambiguous netting block CCR and CVA',()=>{
 for(const edit of [d=>d.controls.derivativeNotional='99',d=>d.derivatives[0].adjustmentEvidence='',d=>d.derivatives[0].simpleGrossConfirmed='',d=>d.facilities[2].ratingStatus='UNRATED']){
  const d=otc();edit(d);const r=calculate(d);
  assert.ok(r.ccr.issues.length);assert.equal(r.ccr.defaultRwa,null);assert.equal(r.ccr.cvaCharge,null);
 }
});
test('two names use portfolio CVA aggregation; repeated name is withheld',()=>{
 const d=otc();d.facilities.push({...d.facilities[2],id:'CORP-02',borrower:'Second synthetic corporate',rating:'BBB',drawn:'0',undrawn:'0',commitment:'none'});
 d.derivatives.push({...d.derivatives[0],id:'OTC-FX-02',borrower:'Second synthetic corporate',product:'FX_FORWARD',currency:'USD',mtm:'-1'});d.controls.derivativeNotional='200';d.controls.derivativeMtm='1';
 const r=calculate(d);near(r.ccr.working[1].pfe,5);
 const [a,b]=r.ccr.counterparties.map(x=>x.weighted);
 near(r.ccr.cvaCharge,2.33*Math.hypot(.5*(a+b),Math.sqrt(.75)*a,Math.sqrt(.75)*b));
 d.derivatives[1].borrower=d.derivatives[0].borrower;assert.equal(calculate(d).ccr.cvaCharge,null);
});
