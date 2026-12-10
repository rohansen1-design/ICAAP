import test from 'node:test';
import assert from 'node:assert/strict';
import {aprilDemo,calculateApril,csvTemplate,inputs,readUpload} from './april-2027.mjs';

test('Excel-compatible CSV round trip preserves both benchmark results',()=>{
 const original=aprilDemo();
 original.facilities[0].source='CBS, source "A"\nsecond line';
 const input={...original};
 for(const group of Object.keys(inputs)) input[group]=readUpload(group,'\uFEFF'+csvTemplate(group,original));
 assert.equal(input.facilities[0].source,original.facilities[0].source);
 const {credit,fx}=calculateApril(input);
 assert.equal(credit.creditRwa,641.24);
 assert.equal(fx.result.capitalCharge,.72);
});

test('missing evidence in an imported facility withholds only the credit total',()=>{
 const input=aprilDemo();
 delete input.facilities[1].ratingHistory;
 input.facilities=readUpload('facilities',csvTemplate('facilities',input));
 const {credit,fx}=calculateApril(input);
 assert.equal(credit.creditRwa,null);
 assert.ok(credit.questions.some(q=>q.id==='NBFC-1'&&q.field==='ratingHistory'));
 assert.equal(fx.result.capitalCharge,.72);
});

test('rejects malformed rows and malformed or duplicate headers',()=>{
 assert.throws(()=>readUpload('benchmarks','currency,currency,rate,date,evidence\nUSD,USD,80,2027-04-01,x'));
 assert.throws(()=>readUpload('benchmarks','currency,unit,rate,date,evidence\nUSD,USD,80'));
 assert.throws(()=>readUpload('benchmarks','currency,unit,rate,date,evidence\nUSD,USD,80,2027-04-01,"unterminated'));
});
