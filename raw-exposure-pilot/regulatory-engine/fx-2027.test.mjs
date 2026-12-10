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

function structuralDemo() {
 const input=demo();
 input.positions[1]={...input.positions[1],type:'OVERSEAS_CAPITAL',quantity:3000000,
  entityId:'FR-1',operation:'SUBSIDIARY',positionQuarter:'2027-03-31',structuralStatus:'NON_DEALING'};
 input.positions[2].quantity=2000000;
 input.structural={quarter:'2027-03-31',capitalScope:'SOLO',cet1:160,totalRwa:1000,
  capitalEvidence:'Finance quarter return',currencies:{EUR:{election:'EXCLUDE_TO_CAP',fxRwa:300,
   rwaBasis:'ALL_EXCEPT_FX_MARKET',rwaEvidence:'EUR source RWA',policyEvidence:'Approved policy',
   decisionEvidence:'EUR decision',minimumSixMonths:'YES',lifeConsistency:'YES'}}};
 return input;
}

test('structural FX exclusion reproduces the regulatory example and feeds the shorthand calculation',()=>{
 const input=structuralDemo();
 const calc=calculateFx2027(input);
 assert.deepEqual(calc.questions,[]);
 assert.equal(calc.structuralAdjustments[0].sensitivityCap,48);
 assert.equal(calc.structuralAdjustments[0].exclusion,48);
 assert.equal(calc.result.perCurrency.EUR,52);
 assert.equal(calc.result.nop,287);
 input.structural.currencies.EUR.election='INCLUDE_ALL';
 assert.equal(calculateFx2027(input).result.nop,335);
});

test('structural FX applies the eligible position cap by currency and keeps ineligible balances',()=>{
 const input=structuralDemo();
 input.positions[1].quantity=400000;
 input.positions.push({...input.positions[1],id:'added',quantity:100000,structuralStatus:'NOT_ELIGIBLE'});
 input.controls.rowCount++;
 const calc=calculateFx2027(input);
 assert.equal(calc.structuralAdjustments[0].exclusion,40);
 assert.equal(calc.result.perCurrency.EUR,-190);
});

test('withholds FX when structural evidence, election or quarter-end data is missing',()=>{
 for (const [change,field] of [
  [x=>delete x.structural.currencies.EUR,'structuralElection'],
  [x=>delete x.structural.currencies.EUR.policyEvidence,'structuralPolicy'],
  [x=>x.structural.capitalScope='CONSOLIDATED','structuralCapital'],
  [x=>x.structural.quarter='2026-12-31','structuralCapital'],
  [x=>delete x.structural.currencies.EUR.rwaEvidence,'structuralRwa'],
  [x=>delete x.positions[1].positionQuarter,'structuralPosition']
 ]) {
  const input=structuralDemo();
  change(input);
  const calc=calculateFx2027(input);
  assert.equal(calc.result,null);
  assert.ok(calc.questions.some(question=>question.field===field));
 }
});

function optionDemo() {
 const input=demo();
 Object.assign(input.controls,{optionMethod:'SIMPLIFIED_PURCHASED',purchasedOnly:'YES',
  optionCount:1,optionInventoryEvidence:'Treasury option register and method election'});
 input.options=[{id:'O1',currency:'USD',quoteCurrency:'INR',direction:'CALL',side:'PURCHASED',
  style:'VANILLA',quantity:1800000,strike:950,maturity:'2027-10-01',evidence:'Confirmation',
  hedgeStatus:'UNHEDGED',marketValueInrCrore:5,valuationDate:input.asOf,valuationEvidence:'Valuation report'}];
 return input;
}

test('purchased unhedged calls and puts use the lesser of option value and the 9% underlying charge',()=>{
 const input=optionDemo();
 let r=calculateFx2027(input);
 assert.equal(r.result.optionsCharge,5);
 assert.equal(r.result.nop,335);
 Object.assign(input.options[0],{direction:'PUT',strike:800,marketValueInrCrore:20});
 r=calculateFx2027(input);
 assert.equal(r.optionWorkings[0].receivedCurrency,'INR');
 assert.equal(r.optionWorkings[0].underlying,144);
 assert.ok(Math.abs(r.result.optionsCharge-12.96)<1e-9);
});

test('matched purchased call removes only its cash liability and applies spot or forward intrinsic',()=>{
 const input=optionDemo();
 input.positions[5].type='LIABILITY';
 Object.assign(input.options[0],{hedgeId:input.positions[5].id,hedgeEvidence:'Ticket pair'});
 let r=calculateFx2027(input);
 assert.equal(r.result.perCurrency.USD,0);
 assert.equal(r.workings[5].carvedOut,true);
 assert.equal(r.optionWorkings[0].intrinsic,9);
 assert.ok(Math.abs(r.result.optionsCharge-7.2)<1e-9);
 input.options[0].maturity='2027-10-02';
 assert.equal(calculateFx2027(input).result,null);
 Object.assign(input.options[0],{forwardRate:1050,forwardDate:input.asOf,forwardEvidence:'Forward quote'});
 r=calculateFx2027(input);
 assert.equal(r.optionWorkings[0].intrinsic,18);
 assert.equal(r.result.optionsCharge,0);
 delete input.options[0].forwardRate;
 input.options[0].forwardUnavailable='YES';
 r=calculateFx2027(input);
 assert.equal(r.optionWorkings[0].basis,'ZERO_INTRINSIC');
 assert.ok(Math.abs(r.result.optionsCharge-16.2)<1e-9);
});

test('withholds FX charge for written options, missing valuation or unreconciled inventory',()=>{
 for(const [change,field] of [
  [x=>x.options[0].side='WRITTEN','optionTerms'],
  [x=>delete x.options[0].valuationEvidence,'optionValuation'],
  [x=>x.options=[],'optionInventory']
 ]) {
  const input=optionDemo();
  change(input);
  const r=calculateFx2027(input);
  assert.equal(r.result,null);
  assert.ok(r.questions.some(q=>q.field===field));
 }
});
