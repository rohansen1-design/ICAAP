import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateEquity} from './equity-2027.mjs';
const asOf='2027-04-01',scope='SOLO';
const row=(id,instrument,side,value,market='US')=>({id,instrument,side,value,market,asOf,scope,book:'HFT',type:'LISTED_CASH_EQUITY',classificationEvidence:'Synthetic',valuationEvidence:'Synthetic'});
function run(positions){return calculateEquity({asOf,scope,equityPositions:positions,equityControls:{asOf,scope,rowCount:positions.length,grossValue:positions.reduce((s,p)=>s+p.value,0),perimeterEvidence:'Synthetic',reconciliationEvidence:'Synthetic'}});}
test('same instrument offsets before gross charge; different instruments only offset general risk',()=>{
 const r=run([row('1','A','LONG',100),row('2','A','SHORT',40),row('3','B','LONG',50),row('4','C','SHORT',30)]);
 assert.deepEqual(r.questions,[]);assert.equal(r.workings[0].gross,140);assert.equal(r.workings[0].absoluteNet,80);assert.ok(Math.abs(r.baseCharge-19.8)<1e-8);
});
test('national markets do not offset',()=>{
 const r=run([row('1','A','LONG',100),row('2','B','SHORT',100,'GB')]);
 assert.equal(r.baseCharge,36);
});
test('conflicting instrument market and duplicate IDs withhold result',()=>{
 assert.equal(run([row('1','A','LONG',100),row('2','A','SHORT',100,'GB')]).baseCharge,null);
 assert.equal(run([row('1','A','LONG',100),row('1','B','SHORT',100)]).baseCharge,null);
});
