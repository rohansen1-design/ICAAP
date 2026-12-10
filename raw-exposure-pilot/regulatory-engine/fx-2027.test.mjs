import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateFx2027} from './fx-2027.mjs';

const demo = () => ({
 asOf:'2027-04-01',scope:'SOLO',
 controls:{rowCount:7,cutoffEvidence:'Cutoff-1',unsupported:'NONE',scopeEvidence:'Inventory-1',reconciliationEvidence:'Recon-1'},
 positions:[
  ['JPY','ASSET',50],['EUR','ASSET',120],['EUR','PAY',20],['GBP','ASSET',150],
  ['CAD','LIABILITY',20],['USD','PAY',180],['XAU','PAY',35]
 ].map(([currency,type,amount],i)=>({id:String(i),currency,type,quantity:amount*10000,unit:currency==='XAU'?'kg':currency,evidence:'Synthetic ledger'})),
 benchmarks:['JPY','EUR','GBP','CAD','USD','XAU'].map(currency=>({
  currency,unit:currency==='XAU'?'kg':currency,rate:1000,date:'2027-04-01',evidence:'Synthetic spot quote'
 }))
});

test('reproduces RBI paragraph 83, with a currency offset and gold added at absolute net',()=>{
 const {result,questions}=calculateFx2027(demo());
 assert.deepEqual(questions,[]);
 assert.deepEqual(result.perCurrency,{JPY:50,EUR:100,GBP:150,CAD:-20,USD:-180,XAU:-35});
 assert.equal(result.nop,335);
 assert.ok(Math.abs(result.capitalCharge-30.15)<1e-10);
});

test('withholds charge for missing rates, unresolved perimeter items, control mismatch and legacy date',()=>{
 for (const [change,field] of [
  [x=>x.benchmarks.pop(),'benchmarks'],
  [x=>x.controls.unsupported='OPTIONS','scopeEvidence'],
  [x=>x.positions.pop(),'reconciliationEvidence'],
  [x=>x.asOf='2027-03-31','asOf']
 ]) {
  const input=demo();
  change(input);
  const {result,questions}=calculateFx2027(input);
  assert.equal(result,null);
  assert.ok(questions.some(question=>question.field===field));
 }
});

test('uses net shorts when larger and requires both guarantee inclusion decisions',()=>{
 const input=demo();
 input.positions[5].quantity=4000000;
 input.positions.push({id:'G1',currency:'USD',type:'GUARANTEE',quantity:100000,unit:'USD',evidence:'Guarantee review',certainCall:'YES'});
 input.controls.rowCount=8;
 assert.equal(calculateFx2027(input).result,null);
 input.positions.at(-1).likelyIrrecoverable='YES';
 assert.equal(calculateFx2027(input).result.nop,465);
 input.positions.at(-1).likelyIrrecoverable='NO';
 assert.equal(calculateFx2027(input).result.nop,455);
});
