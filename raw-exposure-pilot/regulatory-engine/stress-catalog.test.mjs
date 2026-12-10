import test from 'node:test';
import assert from 'node:assert/strict';
import {planStress,stressCatalog} from './stress-catalog.mjs';
test('stress selection retains every catalogue item and never treats omissions as exclusions',()=>{
 const rows=planStress([{id:'FX_UP',status:'Selected'},{id:'FX_DOWN',status:'Out of scope',evidence:'Treasury inventory ref'},{id:'EQUITY',status:'Out of scope'}]);
 assert.equal(rows.length,stressCatalog.length);
 assert.equal(rows.find(x=>x.id==='FX_UP').status,'Calculation pending');
 assert.equal(rows.find(x=>x.id==='FX_DOWN').status,'Applicability review pending');
 assert.equal(rows.find(x=>x.id==='EQUITY').status,'Maker decision required');
 assert.throws(()=>planStress([{id:'FX_UP'},{id:'FX_UP'}]),/unique/);
});
