import {createHash} from 'node:crypto';
import {newAprilReview,replayApril,updateApril} from './april-2027-review.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {completeSyntheticStatutoryControls} from './statutory-controls-fixture.mjs';
import {exposureStress} from './demo-release.mjs';
import {aprilDemo,aprilHoldingDemo,aprilTradingHoldingDemo,mixedCrmDemo,financialCrmDemo,guaranteedNbfcDemo,aprilQuarterEndDemo,leverageDisclosureCsv,calculateApril,calculateAprilModules,calculateAprilV7,calculateAprilV8,csvTemplate,inputs,readUpload} from './april-2027.mjs';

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

test('reconciles FX capital to market RWA and withholds complete Pillar 1 RWA',()=>{
 const input=aprilDemo();
 let run=calculateAprilV8(input);
 assert.equal(run.bridge.rows[1].rwa,9);
 assert.ok(run.bridge.coveredSubtotal>703.49);
 assert.equal(run.bridge.totalRwa,null);
 delete input.facilities[1].ratingHistory;
 run=calculateAprilV8(input);
 assert.equal(run.bridge.rows[1].rwa,9);
 assert.equal(run.bridge.coveredSubtotal,null);
 assert.equal(run.bridge.totalRwa,null);
});

test('replays an existing review v1 snapshot using its original output format',()=>{
 const data=aprilDemo();
 const result=calculateAprilModules(data);
 const payload={engineVersion:'april-2027-review.1',data,result,maker:'maker@example.test',
  submittedAt:'2026-12-10T10:00:00.000Z'};
 const hash=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
 assert.deepEqual(replayApril({payload,hash}),result);
});

test('operational risk reconciles the three-year indicator and withholds for a missing finance year',()=>{
 const input=aprilDemo();
 const {operational}=calculateApril(input);
 assert.equal(operational.result.ildc,23.5);
 assert.equal(operational.result.sc,9);
 assert.equal(operational.result.fc,3);
 assert.equal(operational.result.businessIndicator,35.5);
 assert.equal(operational.result.rwa,53.25);
 input.finance.pop();
 const missing=calculateApril(input);
 assert.equal(missing.operational.result,null);
 assert.equal(missing.bridge.coveredSubtotal,null);
 assert.equal(missing.credit.creditRwa,641.24);
});

test('reconciles CCR add-ons for a jointly netted FX forward and IRS, with and without margin',()=>{
 const data=aprilDemo();
 const run=calculateAprilV8(data);
 const addOn=4+.5*(1-Math.exp(-.05))/.05;
 assert.ok(Math.abs(run.ccr.rwa-2.1*(1+addOn*.3))<1e-9);
 assert.ok(Math.abs(run.bridge.coveredSubtotal-703.49-run.ccr.rwa-run.cva.result.rwa)<1e-9);
 data.ccrSets[0].marginMode='UNMARGINED_NO_COLLATERAL';
 assert.ok(Math.abs(calculateAprilV8(data).ccr.rwa-2.1*(3+addOn))<1e-9);
});

test('withholds CCR for missing valuation, legal opinion or margin and preserves FX output',()=>{
 for(const [remove,field] of [
  [x=>delete x.ccrTrades[0].valuationEvidence,'valuationEvidence'],
  [x=>delete x.ccrSets[0].nettingEvidence,'nettingEvidence'],
  [x=>delete x.ccrSets[0].marginEvidence,'marginEvidence']
 ]) {
  const data=aprilDemo();
  remove(data);
  const run=calculateApril(data);
  assert.equal(run.ccr.rwa,null);
  assert.equal(run.bridge.coveredSubtotal,null);
  assert.equal(run.fx.result.capitalCharge,.72);
  assert.ok(run.ccr.questions.some(q=>q.field===field));
 }
});

test('reduced BA-CVA uses CCR exposure, the one-year floor and the supervisory CVA weight',()=>{
 const data=aprilDemo();
 const run=calculateApril(data);
 const expected=.65*.12*(run.ccr.workings[0].ead/1.4)*(1-Math.exp(-.05))/.05*12.5;
 assert.ok(Math.abs(run.cva.result.rwa-expected)<1e-10);
 assert.equal(run.cva.sets[0].ead,run.ccr.workings[0].ead);
 assert.equal(run.cva.sets[0].maturity,1);
 assert.equal(run.bridge.totalRwa,null);
 for(const [change,field] of [
  [x=>delete x.cvaCounterparties[0].issuerEvidence,'cvaCounterparty'],
  [x=>delete x.cvaMaturity[0].evidence,'cvaMaturity'],
  [x=>delete x.ccrTrades[0].valuationEvidence,'ccr']
 ]){
  const edited=aprilDemo();change(edited);
  const result=calculateApril(edited);
  assert.equal(result.cva.result,null);
  assert.equal(result.bridge.coveredSubtotal,null);
  assert.ok(result.cva.questions.some(q=>q.field===field));
 }
});

test('computes separate specific and general equity capital by national market',()=>{
 const input=aprilDemo();
 const position=input.equityPositions[0];
 input.equityPositions.push({...position,id:'US-1',instrument:'US-EQUITY-1',market:'US',side:'SHORT',value:10});
 Object.assign(input.equityControls,{rowCount:2,grossValue:20});
 const run=calculateAprilV8(input);
 assert.ok(Math.abs(run.equity.baseCharge-3.6)<1e-10);
 assert.deepEqual(run.equity.workings.map(m=>m.market),['IN','US']);
 for(const market of run.equity.workings){
  assert.ok(Math.abs(market.specificCharge-.9)<1e-10);
  assert.ok(Math.abs(market.generalCharge-.9)<1e-10);
 }
 assert.equal(run.bridge.coveredSubtotal,710.6486586030849);
 assert.equal(run.bridge.totalRwa,null);
 delete input.equityPositions[1].valuationEvidence;
 const incomplete=calculateAprilV8(input);
 assert.equal(incomplete.equity.baseCharge,null);
 assert.ok(incomplete.equity.questions.some(q=>q.row==='US-1'&&q.field==='equityValuation'));
});

test('calculates sovereign bond duration and ladder charges and withholds missing marks',()=>{
 const input=aprilDemo();
 let run=calculateAprilV7(input);
 assert.equal(run.irMarket.specificCharge,0);
 assert.equal(run.irMarket.generalCharge,.1);
 const original=input.irMarketPositions[0];
 input.irMarketPositions.push({...original,id:'GSEC-2',instrument:'Different short bond',side:'SHORT'});
 Object.assign(input.irMarketControls,{rowCount:2,grossDirtyValue:20});
 run=calculateAprilV7(input);
 assert.ok(Math.abs(run.irMarket.generalCharge-.005)<1e-10);
 assert.equal(run.irMarket.outright,0);
 delete input.irMarketPositions[1].valuationEvidence;
 run=calculateAprilV7(input);
 assert.equal(run.irMarket.generalCharge,null);
 assert.ok(run.irMarket.questions.some(q=>q.field==='irValuation'&&q.row==='GSEC-2'));
});

test('charges horizontal disallowance on adjacent-zone sovereign positions',()=>{
 const input=aprilDemo();
 input.irMarketPositions.push({...input.irMarketPositions[0],id:'GSEC-2',instrument:'Two-year short',
  side:'SHORT',maturity:'2029-03-31'});
 Object.assign(input.irMarketControls,{rowCount:2,grossDirtyValue:20});
 const {irMarket}=calculateAprilV7(input);
 assert.ok(Math.abs(irMarket.cross[0].charge-.04)<1e-10);
 assert.ok(Math.abs(irMarket.outright-.06)<1e-10);
 assert.ok(Math.abs(irMarket.generalCharge-.10)<1e-10);
});

test('derivative legs feed the correct duration ladder without cross-currency offsets',()=>{
 const input=aprilDemo();
 const {irMarket}=calculateApril(input);
 assert.deepEqual(irMarket.questions,[]);
 const forward=irMarket.derivativeLegs.filter(leg=>leg.tradeId==='FWD-1');
 assert.deepEqual(forward.map(leg=>[leg.currency,leg.sensitivity]),[['USD',1],['INR',-.98]]);
 assert.equal(irMarket.ladders.find(row=>row.currency==='USD').generalCharge,1);
 const swap=irMarket.derivativeLegs.filter(leg=>leg.tradeId==='IRS-1');
 assert.deepEqual(swap.map(leg=>leg.maturity),['2027-07-01','2028-03-31']);
 assert.ok(irMarket.generalCharge>1);
 delete input.irDerivativeTerms[0].valuationEvidence;
 const gated=calculateApril(input);
 assert.equal(gated.irMarket.generalCharge,null);
 assert.ok(gated.irMarket.questions.some(q=>q.row==='FWD-1'&&q.field==='irDerivativeValuation'));
 assert.ok(gated.ccr.rwa>0);
});

test('market RWA applies the three RBI scalars once and reconciles linked forward principals',()=>{
 const input=aprilDemo();
 const run=calculateApril(input);
 assert.deepEqual(run.market.rows.map(row=>row.scalar),[1.3,3.5,1.2]);
 assert.ok(Math.abs(run.market.rows[2].rwa-10.8)<1e-10);
 const expected=(2.7354109589041093*1.3+1.8*3.5+.72*1.2)*12.5;
 assert.ok(Math.abs(run.market.rwa-expected)<1e-10);
 assert.ok(Math.abs(run.bridge.coveredSubtotal-(710.6486586030849-9+expected))<1e-10);
 assert.equal(run.bridge.rows.filter(row=>row.id==='fx').length,1);
 assert.equal(run.bridge.totalRwa,null);
 input.positions.find(row=>row.id==='FX-3').quantity=1;
 const missing=calculateApril(input);
 assert.equal(missing.market.rwa,null);
 assert.equal(missing.bridge.coveredSubtotal,null);
 assert.ok(missing.market.questions.some(q=>q.row==='FWD-1'));
});

test('eligible capital reconciles instruments, deductions and Tier 2 run-off independently of RWA',()=>{
 const data=aprilDemo();
 const run=calculateApril(data);
 assert.equal(run.capital.ready,true);
 assert.equal(run.capital.cet1,121);
 assert.equal(run.capital.tier1,131);
 assert.equal(run.capital.tier2,12);
 assert.equal(run.capital.total,143);
 assert.equal(run.capital.capitalRatio,null);
 assert.equal(run.capital.leverageRatio,null);
 assert.equal(run.bridge.totalRwa,null);
 delete data.capitalAdjustments[0].dtlExtinguished;
 const gated=calculateApril(data);
 assert.equal(gated.capital.ready,false);
 assert.ok(gated.capital.questions.some(q=>q.row==='GW-CAP'&&q.field==='dtl'));
 assert.equal(gated.bridge.coveredSubtotal,run.bridge.coveredSubtotal);
});

test('withholds capital numerator if general provisions require an unresolved final credit RWA cap',()=>{
 const data=aprilDemo();
 data.capitalControls.generalProvisions=1;
 data.capitalInstruments.push({id:'PROV',kind:'GENERAL_PROVISION',gross:1,eligibleTerms:'YES',evidence:'Synthetic provision GL'});
 const {capital}=calculateApril(data);
 assert.equal(capital.ready,false);
 assert.ok(capital.questions.some(q=>q.field==='generalProvisions'&&q.question.includes('cap basis')));
});

test('leverage reconciles capital, gross assets, unscaled derivative add-ons and non-transitional OBS',()=>{
 const data=aprilDemo();
 const run=calculateApril(data);
 const {leverage}=run;
 assert.deepEqual(leverage.questions,[]);
 assert.equal(leverage.result.tier1,131);
 assert.ok(Math.abs(leverage.result.onBalance-666.8)<1e-9);
 assert.equal(leverage.result.obs,8);
 assert.equal(run.credit.workings.find(row=>row.id==='CASH-1').convertedUndrawn,6);
 const expectedDerivatives=1.4*(3+.3*(4+.5*(1-Math.exp(-.05))/.05));
 assert.ok(Math.abs(leverage.result.derivative-expectedDerivatives)<1e-9);
 assert.equal(leverage.result.quarterEndRatioPct,null);
 assert.ok(Math.abs(leverage.result.indicativeRatioPct-13100/(674.8+expectedDerivatives))<1e-9);
 delete data.leverageMargins[0].evidence;
 const incomplete=calculateApril(data);
 assert.equal(incomplete.leverage.result,null);
 assert.ok(incomplete.leverage.questions.some(q=>q.row==='SET-1'));
 assert.equal(incomplete.capital.tier1,131);
});

test('quarter-end LR1 and LR2 agree to the exposure denominator with alpha applied in both derivative rows',()=>{
 const data=aprilQuarterEndDemo();
 const run=calculateApril(data);
 const {leverageDisclosure:pack,leverage}=run;
 assert.deepEqual(pack.questions,[]);
 const lr1=Object.fromEntries(pack.lr1.map(row=>[row.row,row.value]));
 const lr2=Object.fromEntries(pack.lr2.map(row=>[row.row,row.current]));
 assert.equal(lr1['13'],leverage.result.exposure);
 assert.equal(lr2['24'],lr1['13']);
 assert.ok(Math.abs(lr2['8']+lr2['9']-lr2['13'])<1e-9);
 assert.equal(lr2['20'],-12);
 assert.equal(lr2['25'],leverage.result.quarterEndRatioPct);
 assert.ok(pack.lr2.every(row=>row.prior===null));
 assert.match(leverageDisclosureCsv(pack),/Current","Prior/);
 delete data.disclosureControls.statementEvidence;
 const missing=calculateApril(data);
 assert.equal(missing.leverageDisclosure.currentReady,false);
 assert.equal(leverageDisclosureCsv(missing.leverageDisclosure),null);
 assert.ok(missing.leverage.result.exposure>0);
 assert.equal(calculateApril(aprilDemo()).leverageDisclosure.currentReady,false);
});

test('quarter rollover preserves approvals and reconciles comparative LR2 exposure movements',async()=>{
 const {newAprilReview,updateApril}=await import('./april-2027-review.mjs');
 const review=newAprilReview();
 const maker={email:'maker@example.test',role:'Maker'};
 const approver={email:'approver@example.test',role:'Approver'};
 const act=(action,actor,fields={})=>updateApril(review,action,actor,{revision:review.revision,comment:'Test evidence',...fields});
 const june=aprilQuarterEndDemo();
 act('save',maker,{data:june});
 act('submit',maker);
 act('decision',approver,{decision:'Approve'});
 assert.throws(()=>act('compare',approver),/No approved same-perimeter prior quarter/);
 assert.throws(()=>act('rollover',approver),/Maker access/);
 act('rollover',maker);
 assert.throws(()=>act('save',maker,{data:june}),/later reporting date/);
 const september=aprilQuarterEndDemo('2027-09-30');
 act('save',maker,{data:september});
 act('submit',maker);
 assert.throws(()=>act('compare',approver),/Approve the current quarter/);
 act('decision',approver,{decision:'Approve'});
 const paired=act('compare',approver);
 assert.equal(paired.priorAsOf,'2027-06-30');
 assert.equal(paired.asOf,'2027-09-30');
 const row=paired.lr2.find(item=>item.row==='24');
 assert.ok(Math.abs(row.change-(paired.movement['7']+paired.movement['13']+paired.movement['18']+paired.movement['22']))<1e-9);
 assert.deepEqual(review.submissions.map(item=>item.hash),[paired.priorHash,paired.currentHash]);
 assert.equal(review.audit.at(-1).action,'compare');
});

test('partially guaranteed NBFC uses underlying unrated treatment and sovereign substitution',()=>{
 const data=guaranteedNbfcDemo();
 for(const group of ['facilities','guarantees'])data[group]=readUpload(group,csvTemplate(group,data));
 const run=calculateApril(data);
 const nbfc=run.credit.workings.find(row=>row.id==='NBFC-1');
 assert.equal(nbfc.riskWeight,150);
 assert.equal(nbfc.guarantee.protectedRwa,20);
 assert.equal(nbfc.guarantee.unprotectedRwa,375);
 assert.equal(nbfc.rwa,395);
 assert.equal(run.credit.creditRwa,511.24);
 assert.equal(run.ccr.rwa,calculateApril(aprilDemo()).ccr.rwa);
 for(const [change,field] of [
  [x=>delete x.facilities[1].withdrawalReason,'withdrawalReview'],
  [x=>delete x.guarantees[0].evidence,'guaranteeEvidence'],
  [x=>x.guarantees=[],'guaranteeEvidence'],
  [x=>x.guarantees.push({...x.guarantees[0]}),'guaranteeLink']
 ]){
  const incomplete=guaranteedNbfcDemo();change(incomplete);
  const result=calculateApril(incomplete);
  assert.equal(result.credit.creditRwa,null);
  assert.equal(result.bridge.coveredSubtotal,null);
  assert.ok(result.credit.questions.some(q=>q.id==='NBFC-1'&&q.field===field));
 }
});

function registeredCorporate(){
 const data=aprilDemo();
 const [facility]=data.facilities;
 Object.assign(facility,{ratingStatus:'REGISTER',ratingRoute:'ISSUE',registerEvidence:'Synthetic reconciled ECRA inventory'});
 const common={facilityId:facility.id,asOf:data.asOf,referenceBorrower:facility.borrowerId,sourceType:'ISSUE',
  status:'ACTIVE',eligibilityEvidence:'Synthetic bank-chosen solicited long-term rating',odrEvidence:'Published ODR reference',
  statusEvidence:'ECRA dated status reference'};
 data.ratingRegister=[
  {...common,agency:'ICRA',rating:'AAA',odrPct:.06},
  {...common,agency:'CRISIL',rating:'AA',odrPct:.09},
  {...common,agency:'CARE',rating:'BBB',odrPct:.3}];
 return {data,facility};
}

test('selects the two most favourable grades and applies the higher adjusted weight',()=>{
 const {data}=registeredCorporate();
 data.ratingRegister=readUpload('ratingRegister',csvTemplate('ratingRegister',data));
 const row=calculateApril(data).credit.workings[0];
 assert.equal(row.riskWeight,30);
 assert.deepEqual(row.ratingWorking.considered.map(rating=>rating.agency),['ICRA','CRISIL']);
 assert.equal(row.ratingWorking.candidates[2].riskWeight,75);
});

test('INC applies the floor until six months, then 150%, and documented withdrawal restores other ratings',()=>{
 const {data}=registeredCorporate();
 const [inc]=data.ratingRegister;
 inc.status='INC';
 inc.incSince='2026-10-01';
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,100);
 inc.incSince='2026-09-30';
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,150);
 inc.status='WITHDRAWN';
 inc.withdrawalDate='2027-03-31';
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,75);
 delete inc.withdrawalDate;
 assert.equal(calculateApril(data).credit.creditRwa,null);
});

test('substitutes an eligible issue rating and blocks potential credit enhancement double counting',()=>{
 const {data,facility}=registeredCorporate();
 Object.assign(facility,{ratingRoute:'SUBSTITUTE',ratingHistory:'NEVER_RATED',historyEvidence:'Rating history',
  systemExposure:150,systemEvidence:'Banking system total',substitutionEvidence:'Originator and legal decision',
  facilityMaturity:'2028-04-01'});
 data.ratingRegister=[{...data.ratingRegister[0],sourceType:'OTHER_ISSUE',seniority:'PARI_PASSU',liabilityClass:'GENERAL',
  referenceMaturity:'2029-04-01',crmReflected:'NO'}];
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,30);
 facility.facilityMaturity='2030-04-01';
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,100);
 facility.facilityMaturity='2028-04-01';
 facility.guaranteeId='G1';
 data.ratingRegister[0].crmReflected='YES';
 const blocked=calculateApril(data);
 assert.equal(blocked.credit.creditRwa,null);
 assert.ok(blocked.credit.questions.some(q=>q.field==='ratingCrm'));
});

test('financial CRM scales government security haircuts and adjusts protection maturity',()=>{
 const input=financialCrmDemo();
 input.financialCollateral=readUpload('financialCollateral',csvTemplate('financialCollateral',input));
 const run=calculateApril(input);
 const row=run.credit.workings.find(row=>row.id==='CORP-1');
 const expected=20*(1-.02*Math.sqrt(2))*((731/365-.25)/(1461/365-.25));
 assert.ok(Math.abs(row.financialCrm.eligibleCollateral-expected)<1e-9);
 assert.ok(Math.abs(row.rwa-(100-expected))<1e-9);
 assert.ok(Math.abs(run.credit.creditRwa-(641.24-expected))<1e-9);
 input.financialCollateral[0].protectionEnd='2027-07-01';
 assert.equal(calculateApril(input).credit.workings[0].financialCrm.eligibleCollateral,0);
});

test('applies a currency haircut to a matched-maturity foreign currency deposit and gates evidence',()=>{
 const input=financialCrmDemo();
 const record=input.financialCollateral[0];
 Object.assign(record,{type:'OWN_BANK_TERM_DEPOSIT',currency:'USD',instrumentMaturity:'2031-04-01',
  protectionEnd:'2031-04-01',fxEvidence:'Synthetic FX translation',revaluationDays:6});
 const run=calculateApril(input);
 const {financialCrm:crm}=run.credit.workings[0];
 assert.equal(crm.maturityFactor,1);
 assert.ok(Math.abs(crm.eligibleCollateral-17.470177871865296)<1e-9);
 delete record.fxEvidence;
 assert.equal(calculateApril(input).credit.creditRwa,null);
 assert.ok(calculateApril(input).credit.questions.some(q=>q.field==='financialValuation'));
});

test('allocates collateral and guarantee to distinct portions and reconciles each residual RWA',()=>{
 const data=mixedCrmDemo();
 for(const group of ['facilities','guarantees','financialCollateral'])data[group]=readUpload(group,csvTemplate(group,data));
 const run=calculateApril(data);
 const row=run.credit.workings[0];
 assert.equal(row.guarantee.allocation.uncoveredExposure,30);
 assert.equal(row.guarantee.protectedRwa,8);
 assert.equal(row.guarantee.uncoveredRwa,30);
 assert.ok(Math.abs(row.rwa-(68-row.financialCrm.eligibleCollateral))<1e-9);
 assert.ok(Math.abs(row.rwa-(row.guarantee.protectedRwa+row.guarantee.uncoveredRwa+row.guarantee.collateralResidualRwa))<1e-9);
 for(const alter of [x=>x.guarantees[0].coveredAmount=71,x=>delete x.facilities[0].crmAllocationEvidence]){
  const invalid=mixedCrmDemo();
  alter(invalid);
  const gated=calculateApril(invalid);
  assert.equal(gated.credit.creditRwa,null);
  assert.equal(gated.bridge.coveredSubtotal,null);
  assert.ok(gated.credit.questions.some(q=>q.field==='crmAllocation'&&q.id==='CORP-1'));
 }
});

test('applies zero credit weight to eligible direct domestic sovereign claims while retaining leverage exposure',()=>{
 const input=aprilDemo();
 Object.assign(input.facilities[0],{classification:'DOMESTIC_SOVEREIGN',sovereignType:'STATE_GOVT',
  directClaim:'YES',sovereignEvidence:'Synthetic direct state government loan agreement'});
 const run=calculateApril(input);
 assert.equal(run.credit.workings[0].riskWeight,0);
 assert.equal(run.credit.creditRwa,541.24);
 assert.ok(Math.abs(run.leverage.result.onBalance-666.8)<1e-9);
 input.facilities[0].directClaim='NO';
 const blocked=calculateApril(input);
 assert.equal(blocked.credit.creditRwa,null);
 assert.ok(blocked.credit.questions.some(q=>q.field==='sovereignClaim'));
});

test('bank Table 4 uses original maturity and withholds unsupported short-term cases',()=>{
 const data=aprilDemo();
 Object.assign(data.facilities[0],{classification:'DOMESTIC_BANK',bankEligibility:'DOMESTIC_BANK_SENIOR_FUNDED',
  bankEvidence:'Synthetic obligor and claim evidence',bankMaturityEvidence:'Synthetic contract',
  bankRatingReview:'VERIFIED',originationDate:'2027-03-31',facilityMaturity:'2027-06-30'});
 data.facilities=readUpload('facilities',csvTemplate('facilities',data));
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,20);
 data.facilities[0].originationDate='2026-01-01';
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,50);
 data.facilities[0].originationDate='2027-01-01';
 assert.equal(calculateApril(data).credit.creditRwa,null);
 data.facilities[0].originationDate='2027-03-31';
 data.facilities[0].ratingStatus='UNRATED';
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,50);
 delete data.facilities[0].ratingEvidence;
 assert.equal(calculateApril(data).credit.creditRwa,null);
});

test('retail education RWA uses a reconciled pre-granularity inventory and the gross beneficiary group',()=>{
 const data=aprilDemo();
 const {asOf,scope}=data;
 const facility=data.facilities[0];
 Object.assign(facility,{classification:'INDIVIDUAL_RETAIL',retailProduct:'EDUCATION_TERM',beneficiaryId:'G-0',
  drawn:1,retailEvidence:'Synthetic qualifying education term loan'});
 data.creditControls.drawn-=99;
 data.leverageControls.loanAssets-=99;
 data.leverageControls.grossAccountingAssets-=99;
 data.retailUniverse=Array.from({length:500},(_,i)=>({id:i===0?facility.id:'RET-'+i,beneficiaryId:'G-'+i,
  asOf,scope,orientation:'INDIVIDUAL',product:'QUALIFYING',performing:'YES',exposureBasis:'NON_REDRAW_TERM',
  outstanding:1,evidence:'Synthetic retail register'}));
 data.retailControls={asOf,scope,candidateCount:500,grossExposure:500,evidence:'Synthetic control',
  standardWeightEvidence:'Synthetic policy review'};
 data.retailUniverse=readUpload('retailUniverse',csvTemplate('retailUniverse',data));
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,75);
 data.retailUniverse[1].beneficiaryId='G-0';
 const blocked=calculateApril(data);
 assert.equal(blocked.credit.creditRwa,null);
 assert.ok(blocked.credit.questions.some(q=>q.field==='retailThreshold'));
 facility.retailProduct='UNSECURED_PERSONAL';
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,125);
});

test('MSME rated, qualifying retail, other unrated and system-wide threshold cases use the prescribed weights',()=>{
 const input=aprilDemo();
 const facility=input.facilities[0];
 Object.assign(facility,{classification:'DOMESTIC_MSME',msmeTreatment:'GENERAL_FUNDED_TERM',
  msmeEvidence:'Synthetic MSME and exposure classification',msmePolicyEvidence:'Synthetic no supervisory adjustment'});
 assert.equal(calculateApril(input).credit.workings[0].riskWeight,100);
 Object.assign(facility,{drawn:1,ratingStatus:'UNRATED',ratingHistory:'NEVER_RATED',historyEvidence:'History',
  ratingSubstitution:'NONE_APPLICABLE',systemExposure:500,systemEvidence:'Banking-system report',
  msmeGroupTurnover:500,msmeTurnoverEvidence:'Audited group financials',beneficiaryId:'MSME-0'});
 input.creditControls.drawn-=99;
 input.leverageControls.loanAssets-=99;
 input.leverageControls.grossAccountingAssets-=99;
 const {asOf,scope}=input;
 input.retailUniverse=Array.from({length:500},(_,i)=>({id:i===0?facility.id:'MSME-'+i,beneficiaryId:'MSME-'+i,
  asOf,scope,orientation:'SMALL_BUSINESS',product:'QUALIFYING',performing:'YES',exposureBasis:'NON_REDRAW_TERM',
  outstanding:1,evidence:'Synthetic MSME register'}));
 input.retailControls={asOf,scope,candidateCount:500,grossExposure:500,evidence:'Independent gross control',
  standardWeightEvidence:'Synthetic regulatory retail policy'};
 input.facilities=readUpload('facilities',csvTemplate('facilities',input));
 assert.equal(calculateApril(input).credit.workings[0].riskWeight,75);
 input.retailUniverse[1].beneficiaryId='MSME-0';
 assert.equal(calculateApril(input).credit.workings[0].riskWeight,85);
 input.facilities[0].systemExposure=500.01;
 assert.equal(calculateApril(input).credit.workings[0].riskWeight,150);
 delete input.facilities[0].systemEvidence;
 const missing=calculateApril(input);
 assert.equal(missing.credit.creditRwa,null);
 assert.ok(missing.credit.questions.some(q=>q.field==='systemExposure'));
});

test('specialised lending applies issue rating, object finance, project phase and high-quality decisions',()=>{
 const data=aprilDemo();
 const f=data.facilities[0];
 Object.assign(f,{classification:'SPECIALISED_LENDING',specialisedType:'PROJECT_FINANCE',
  specialisedEvidence:'Synthetic non-real-estate infrastructure project',projectPhase:'PRE_OPERATIONAL',phaseEvidence:'Synthetic certificate'});
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,100);
 Object.assign(f,{ratingStatus:'UNRATED',ratingSubstitution:'NONE_APPLICABLE',ratingHistory:'NEVER_RATED',historyEvidence:'ECRA search'});
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,130);
 Object.assign(f,{projectPhase:'OPERATIONAL',commercialOperationsDate:'2026-04-01',cashFlowCoversObligations:'YES',
  interestRepaymentStarted:'YES',principalRepaymentStarted:'NO',operationalEvidence:'Finance statement and repayment history'});
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,130);
 f.principalRepaymentStarted='YES';
 assert.equal(calculateApril(data).credit.creditRwa,null);
 Object.assign(f,{infrastructure:'YES',eligibleDebtServiceResilience:'YES',noMaterialCovenantBreach:'YES',
  creditorProtectiveCovenants:'YES',contingencyFunding:'YES',eligibleRevenueModel:'YES',eligibleConcessionGrantor:'YES',
  fullTermRights:'YES',escrow:'YES',pariPassuCharge:'YES',earlyTerminationProtection:'YES',highQualityEvidence:'Approved legal and credit review'});
 data.facilities=readUpload('facilities',csvTemplate('facilities',data));
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,80);
 data.facilities[0].escrow='NO';
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,100);
 data.facilities[0].specialisedType='OBJECT_FINANCE';
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,100);
});

test('CRE ADC uses the residential FSI and borrower contribution boundaries and withholds unresolved evidence',()=>{
 const data=aprilDemo();
 Object.assign(data.facilities[0],{classification:'CRE_ADC',adcPurpose:'CONSTRUCTION',
  adcRepayment:'PROPERTY_DEPENDENT',adcScopeEvidence:'Synthetic funding and repayment appraisal',
  residentialFsiPct:90,zoningEvidence:'Approved FSI plan',propertyEvidence:'Synthetic paragraph 16 property appraisal',qualifyingProperty:'YES',reraStatus:'REGISTERED',
  reraEvidence:'Synthetic registration',borrowerUpfrontContribution:25,homebuyerPaymentsIncluded:'NO',
  projectCostExLand:60,landPurchasePrice:30,landCircleValue:40,projectCostEvidence:'Synthetic cost and funded equity records'});
 data.facilities=readUpload('facilities',csvTemplate('facilities',data));
 let row=calculateApril(data).credit.workings[0];
 assert.equal(row.riskWeight,100);
 assert.equal(row.adcWorking.landValue,40);
 assert.equal(row.adcWorking.projectCost,100);
 const facility=data.facilities[0];
 facility.borrowerUpfrontContribution=24.99;
 row=calculateApril(data).credit.workings[0];
 assert.equal(row.riskWeight,150);
 facility.borrowerUpfrontContribution=25;
 facility.residentialFsiPct=89.99;
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,150);
 facility.residentialFsiPct=90;
 delete facility.reraEvidence;
 const blocked=calculateApril(data);
 assert.equal(blocked.credit.creditRwa,null);
 assert.ok(blocked.credit.questions.some(q=>q.field==='adcRera'));
});

test('finished property selects the repayment and LTV tables and gates missing repayments',()=>{
 const data=aprilDemo();
 Object.assign(data.facilities[0],{classification:'FINISHED_PROPERTY',propertyId:'RE-1',propertyPurpose:'PURCHASE',
  finishedPropertyType:'RESIDENTIAL',propertyCounterpartyClass:'GENERAL_DOMESTIC_CORPORATE',qualifyingProperty:'YES',propertyEvidence:'Synthetic eligibility',
  originationValue:140,currentRealisableValue:130,purchasePrice:125,periodicDebtService:10,
  propertyCashFlows:5,repaymentEvidence:'Synthetic cash flow review',economicActivityEvidence:'Synthetic business repayment'});
 data.facilities=readUpload('facilities',csvTemplate('facilities',data));
 const row=data.facilities[0];
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,30);
 row.propertyCashFlows=5.01;
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,45);
 row.finishedPropertyType='COMMERCIAL';
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,90);
 row.propertyCashFlows=5;
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,100);
 row.originationValue=row.currentRealisableValue=row.purchasePrice=170;
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,60);
 delete row.repaymentEvidence;
 const missing=calculateApril(data);
 assert.equal(missing.credit.creditRwa,null);
 assert.ok(missing.credit.questions.some(q=>q.field==='propertyRepayment'));
});

test('other property uses the counterparty treatment, the rated MSME cap or the property-dependent weight',()=>{
 const data=aprilDemo();
 Object.assign(data.facilities[0],{classification:'OTHER_PROPERTY',propertyId:'RE-U',otherPropertyType:'UNFINISHED',
  existingOwnership:'VERIFIED',propertyEvidence:'Synthetic title and progress appraisal',
  otherPropertyBorrowerType:'GENERAL_DOMESTIC_CORPORATE',periodicDebtService:10,propertyCashFlows:5,
  repaymentEvidence:'Synthetic repayment review',economicActivityEvidence:'Synthetic business cash flow'});
 data.facilities=readUpload('facilities',csvTemplate('facilities',data));
 const row=data.facilities[0];
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,100);
 Object.assign(row,{otherPropertyBorrowerType:'MSME',msmeEvidence:'Synthetic MSME register',msmePolicyEvidence:'Synthetic scope review'});
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,85);
 row.propertyCashFlows=5.01;
 assert.equal(calculateApril(data).credit.workings[0].riskWeight,150);
 delete row.repaymentEvidence;
 const missing=calculateApril(data);
 assert.equal(missing.credit.creditRwa,null);
 assert.ok(missing.credit.questions.some(q=>q.field==='propertyRepayment'));
});

test('approved reciprocal holdings reconcile capital, exclusion and leverage without releasing statutory RWA',()=>{
 const d=aprilDemo();
 d.capitalHoldings=[{id:'H1',issuerId:'I1',instrumentId:'INV1',tier:'CET1',carryingValue:5,ownershipPct:5,reciprocal:'YES',book:'BANKING',eligibility:'DIRECT_OUTSIDE_CONSOLIDATION_CONFIRMED',evidence:'Synthetic'}];
 Object.assign(d.capitalControls,{holdingsGross:5,holdingsEvidence:'Synthetic',holdingsAdjustedCet1:121,holdingsCapitalBasis:143,holdingsBasisEvidence:'Synthetic',holdingLeverageAssetDeduction:5,holdingLeverageEvidence:'Synthetic',holdingActivation:'INDEPENDENT_REVIEW_APPROVED',holdingActivationEvidence:'Synthetic'});
 d.capitalHoldingExclusions=[{holdingId:'H1',sourceId:'EX1',instrumentId:'INV1',book:'BANKING',excludedAmount:5,rwaInventoryExcluded:'YES',evidence:'Synthetic'}];
 d.leverageControls.assetDeduction=9;
 const r=calculateApril(d),b=r.bridge.holdingCapitalBridge;
 assert.equal(b.cet1,116);
 assert.equal(b.exclusionCheck.coveredInventoryChecked,true);
 assert.equal(b.leverageCheck.ready,true);
 assert.equal(b.coveredRatios.leverage,100*b.tier1/b.leverageCheck.result.exposure);
 assert.equal(b.coveredRatios.previewOnly,true);
 assert.equal(r.bridge.totalRwa,null);
 d.capitalHoldingExclusions[0].sourceId=d.facilities[0].id;
 assert.match(calculateApril(d).bridge.holdingCapitalBridge.exclusionError,/still present/);
});

test('partially deducted banking holding adds only residual RWA to reconciled covered inventory',()=>{
 const d=aprilDemo();
 const base=calculateApril(d).bridge.coveredSubtotal;
 d.capitalHoldings=[{id:'H2',issuerId:'I2',instrumentId:'INV2',tier:'CET1',carryingValue:12,ownershipPct:5,reciprocal:'NO',book:'BANKING',eligibility:'DIRECT_OUTSIDE_CONSOLIDATION_CONFIRMED',evidence:'Synthetic'}];
 Object.assign(d.capitalControls,{holdingsGross:12,holdingsEvidence:'Synthetic',holdingsAdjustedCet1:100,holdingsCapitalBasis:143,holdingsBasisEvidence:'Synthetic'});
 d.capitalHoldingRiskWeights=[{holdingId:'H2',riskWeightPct:250,approval:'INDEPENDENT_REVIEW_APPROVED',evidence:'Synthetic'}];
 d.capitalHoldingExclusions=[{holdingId:'H2',sourceId:'EX2',instrumentId:'INV2',book:'BANKING',excludedAmount:12,rwaInventoryExcluded:'YES',evidence:'Synthetic'}];
 const r=calculateApril(d),b=r.bridge.holdingResidualBridge;
 assert.equal(b.creditRwa,25);
 assert.equal(b.indicativeRwa,base+25);
 assert.equal(b.coveredInventoryChecked,true);
 assert.ok(Math.abs(b.coveredRatios.cet1-100*119/(base+25))<1e-8);
 assert.equal(r.bridge.totalRwa,null);
 d.capitalHoldingExclusions[0].excludedAmount=2;
 assert.equal(calculateApril(d).bridge.holdingResidualBridge.coveredRatios,null);
 d.capitalHoldingExclusions[0].excludedAmount=12;
 d.capitalHoldingExclusions[0].sourceId=d.facilities[0].id;
 assert.equal(calculateApril(d).bridge.holdingResidualBridge.coveredRatios,null);
});

import {previewCombinedHoldingMarketRerun} from './april-2027.mjs';
test('listed equity holding residual reruns market portfolio and rejects duplicate allocations',()=>{
 const d=aprilDemo(),holdings=[{id:'H',book:'HFT',instrumentId:'INV'}],working=[{holdingId:'H',residual:5}];
 const p={...d.equityPositions[0],id:'EQ-H',holdingId:'H',instrument:'INV',value:5};
 const r=previewCombinedHoldingMarketRerun(d,working,holdings,{equityPositions:[p]});
 assert.ok(Math.abs(r.incrementalMarketRwa-5*.18*3.5*12.5)<1e-8);
 assert.equal(r.debt.incrementalMarketRwa,0);
 assert.throws(()=>previewCombinedHoldingMarketRerun(d,working,holdings,{equityPositions:[p,p]}));
 assert.throws(()=>previewCombinedHoldingMarketRerun(d,working,holdings,{equityPositions:[{...p,value:6}]}));
});

test('combined residual market rerun reconciles debt and equity portfolios',()=>{
 const d=aprilDemo();
 const holdings=[{id:'E',book:'HFT',instrumentId:'INV-E'},{id:'D',book:'HFT',instrumentId:'INV-D'}];
 const working=[{holdingId:'E',residual:5},{holdingId:'D',residual:5}];
 const e={...d.equityPositions[0],id:'EQ-H',holdingId:'E',instrument:'INV-E',value:5};
 const p={...d.irMarketPositions[0],id:'IR-H',holdingId:'D',instrument:'INV-D',faceValue:5,dirtyValue:5,residualEligibility:'INDEPENDENT_REVIEW_APPROVED',residualEvidence:'Synthetic'};
 const r=previewCombinedHoldingMarketRerun(d,working,holdings,{equityPositions:[e],debtPositions:[p]});
 assert.ok(Number.isFinite(r.debt.incrementalMarketRwa));
 assert.ok(Math.abs(r.incrementalMarketRwa-(r.recomputedMarketRwa-r.baseMarketRwa))<1e-8);
 assert.throws(()=>previewCombinedHoldingMarketRerun(d,working,holdings,{equityPositions:[e],debtPositions:[{...p,residualEligibility:'NO'}]}));
 assert.throws(()=>previewCombinedHoldingMarketRerun(d,working,holdings,{equityPositions:[e]}));
});

import {assessAprilRelease} from './april-2027.mjs';
test('statutory release assessment reconciles seven components and withholds incomplete perimeter',()=>{
 const r=calculateApril(aprilDemo());
 assert.equal(r.bridge.releaseAssessment.componentReconciliation,true);
 assert.equal(r.bridge.releaseAssessment.statutoryReady,false);
 assert.equal(r.bridge.releaseAssessment.statutoryCrar,null);
 const duplicate=structuredClone(r);duplicate.bridge.rows.push({...duplicate.bridge.rows[0]});
 assert.equal(assessAprilRelease(duplicate).componentReconciliation,false);
 const missing=structuredClone(r);missing.bridge.rows.pop();
 assert.equal(assessAprilRelease(missing).componentReconciliation,false);
 const bad=structuredClone(r);bad.bridge.rows[0].rwa=null;
 assert.equal(assessAprilRelease(bad).componentReconciliation,false);
 const mismatch=structuredClone(r);mismatch.bridge.coveredSubtotal+=1;
 assert.equal(assessAprilRelease(mismatch).componentReconciliation,false);
 const rebalanced=structuredClone(r);rebalanced.bridge.rows[0].rwa+=1;rebalanced.bridge.rows[1].rwa-=1;
 assert.equal(assessAprilRelease(rebalanced).componentReconciliation,false);
 const incomplete=structuredClone(r);incomplete.bridge.pending=[];
 assert.ok(assessAprilRelease(incomplete).issues.some(x=>x.includes('Bank-wide')));
 assert.equal(assessAprilRelease(incomplete).statutoryRwa,null);
});

test('trading holding preview reruns market RWA without a manually allocated residual charge',()=>{
 const d=aprilDemo();
 const base=calculateApril(d).bridge.coveredSubtotal;
 d.capitalHoldings=[{id:'HFT-1',issuerId:'ISSUER-1',instrumentId:'LISTED-1',tier:'CET1',carryingValue:5,ownershipPct:5,reciprocal:'NO',book:'HFT',eligibility:'DIRECT_OUTSIDE_CONSOLIDATION_CONFIRMED',evidence:'Synthetic'}];
 Object.assign(d.capitalControls,{holdingsGross:5,holdingsEvidence:'Synthetic',holdingsAdjustedCet1:121,holdingsCapitalBasis:143,holdingsBasisEvidence:'Synthetic'});
 d.capitalHoldingExclusions=[{holdingId:'HFT-1',sourceId:'CUSTODY-HFT',instrumentId:'LISTED-1',book:'HFT',excludedAmount:5,rwaInventoryExcluded:'YES',evidence:'Synthetic'}];
 d.capitalHoldingMarketPositions={equityPositions:[{...d.equityPositions[0],id:'EQUITY-HFT',holdingId:'HFT-1',instrument:'LISTED-1',value:5}]};
 const run=calculateApril(d);
 const b=run.bridge.holdingResidualBridge;
 assert.ok(b.marketRerun);
 assert.ok(Math.abs(b.indicativeRwa-(base+5*.18*3.5*12.5))<1e-8);
 assert.equal(run.bridge.totalRwa,null);
 d.capitalHoldingMarketPositions.equityPositions[0].value=4;
 const rejected=calculateApril(d).bridge.holdingResidualBridge;
 assert.equal(rejected.indicativeRwa,null);
 assert.equal(rejected.coveredRatios,null);
});

test('independent April inventory controls reconcile the provision basis and institution overlays',()=>{
 const d=aprilDemo();
 const initial=calculateApril(d);
 d.capitalControls.generalProvisions=20;
 d.capitalInstruments.push({id:'GP-1',kind:'GENERAL_PROVISION',gross:20,eligibleTerms:'YES',evidence:'Synthetic eligible general reserve'});
 const fields={
  facilities:['drawn','undrawn'],ccrTrades:['notional','mtm'],irMarketPositions:['dirtyValue'],equityPositions:['value'],
  positions:['quantity'],options:['quantity','marketValueInrCrore'],capitalHoldings:['carryingValue'],capitalInstruments:['gross'],
  capitalAdjustments:['gross'],capitalHoldingExclusions:['excludedAmount'],
  finance:['interestIncome','interestExpense','interestAssets','dividendIncome','feeIncome','feeExpense','otherIncome','otherExpense','tradingPnl','bankingPnl']
 };
 const {asOf,scope}=d,bankId='SYNTHETIC';
 const groups=Object.entries(fields).map(([group,keys])=>{
  const rows=d[group].map(row=>{
   const id=row.id??row.yearEnd;
   return {id,sourceId:group+'/'+id,...Object.fromEntries(keys.map(key=>[key,row[key]]))};
  });
  return {group,rows,evidence:'Synthetic independent extract',totals:Object.fromEntries(keys.map(key=>[key,rows.reduce((sum,row)=>sum+Number(row[key]),0)]))};
 });
 d.statutoryControls={
  inventory:{asOf,scope,bankId,groups,perimeterEvidence:'Synthetic GL reconciliation',
   unsupported:['SECURITISATION','CCP_DEFAULT_FUNDS','OTHER_UNMODELLED_EXPOSURES'].map(kind=>({kind,recordCount:0,grossAmount:0,evidence:'Synthetic control'}))},
  overlays:{asOf,scope,bankId,institutionType:'DOMESTIC_COMMERCIAL_BANK',dsibBucket:2,cccb:.5,
   designationEvidence:'Synthetic designation',cccbEvidence:'Synthetic determination',supervisoryEvidence:'Synthetic supervisory direction',
   supervisoryCet1:.3,supervisoryTier1:0,supervisoryTotal:.7},
  provisionBasis:{creditRwa:initial.credit.creditRwa,ccrRwa:initial.ccr.rwa,ccrTreatment:'EXCLUDED',
   evidence:'Synthetic credit RWA control',ccrTreatmentEvidence:'Synthetic perimeter interpretation'}
 };
 const r=calculateApril(d);
 assert.equal(r.bridge.statutoryControls.inventory.ready,true);
 assert.equal(r.bridge.statutoryControls.overlays.dsib,.4);
 assert.equal(r.bridge.statutoryControls.overlays.minimumLeverage,4);
 assert.ok(Math.abs(r.bridge.statutoryControls.coveredHeadroom.rows[0].target-9.2)<1e-9);
 assert.equal(r.capital.ready,true);
 assert.equal(r.capital.provisions,.0125*initial.credit.creditRwa);
 assert.equal(r.capital.tier2,initial.capital.tier2+r.capital.provisions);
 assert.equal(r.bridge.releaseAssessment.statutoryReady,false);
 d.statutoryControls.provisionBasis.ccrTreatment='INCLUDED';
 const included=calculateApril(d);
 assert.equal(included.capital.provisions,.0125*(initial.credit.creditRwa+initial.ccr.rwa));
 const ccrClasses=['BILATERAL_OTC','EXCHANGE_TRADED_BILATERAL','LONG_SETTLEMENT','SFT','QCCP_TRADE','NON_QCCP_TRADE',
  'QCCP_DEFAULT_FUND','NON_QCCP_DEFAULT_FUND','CASH_SETTLEMENT'].map(kind=>({kind,
   positionIds:kind==='BILATERAL_OTC'?d.ccrTrades.map(t=>t.id):[],rwa:kind==='BILATERAL_OTC'?included.ccr.rwa:0,evidence:'Synthetic independent control'}));
 const supervisoryRegister=[['DSIB',.4],['CCCB',.5],['SUPERVISORY_CET1',.3],['SUPERVISORY_TIER1',0],['SUPERVISORY_TOTAL',.7]].map(([kind,rate])=>({
  kind,rate,bankId,scope,effectiveFrom:'2027-04-01',effectiveThrough:'2027-06-30',reference:'Synthetic decision',
  officialUrl:'https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13159',decision:rate?'ACTIVE_REQUIREMENT':'NO_ADDITIONAL_REQUIREMENT'
 }));
 d.statutoryControls.releaseEvidence={asOf,scope,bankId,inventoryReference:'Synthetic inventory',preparedBy:'Maker',reviewedBy:'Reviewer',
  reviewDate:asOf,ccrClasses,supervisoryRegister};
 const assessed=calculateApril(d);
 assert.equal(assessed.bridge.statutoryControls.releaseEvidence.ready,true);
 assert.equal(assessed.bridge.releaseAssessment.statutoryReady,false);
 ccrClasses.find(row=>row.kind==='QCCP_TRADE').positionIds=['Cleared trade with zero RWA'];
 assert.ok(calculateApril(d).bridge.releaseAssessment.issues.some(issue=>issue.includes('QCCP_TRADE')));
 ccrClasses.find(row=>row.kind==='QCCP_TRADE').positionIds=[];
 supervisoryRegister[1].effectiveThrough='2027-03-31';
 assert.ok(calculateApril(d).bridge.releaseAssessment.issues.some(issue=>issue.includes('supervisory evidence for CCCB')));
 delete d.statutoryControls.releaseEvidence;
 const [a,b]=groups[0].rows;
 a.drawn=Number(a.drawn)+1;
 b.drawn=Number(b.drawn)-1;
 const mismatch=calculateApril(d);
 assert.equal(mismatch.bridge.statutoryControls.inventory.ready,false);
 assert.equal(mismatch.capital.ready,false);
 a.drawn=Number(a.drawn)-1;
 b.drawn=Number(b.drawn)+1;
 const h=aprilHoldingDemo();
 Object.assign(d,{capitalHoldings:h.capitalHoldings,capitalHoldingExclusions:h.capitalHoldingExclusions,capitalHoldingRiskWeights:h.capitalHoldingRiskWeights,leverageControls:h.leverageControls});
 Object.assign(d.capitalControls,h.capitalControls,{generalProvisions:20});
 for(const [group,id,value,field] of [
  ['capitalHoldings','HOLD-01',13,'carryingValue'],['capitalHoldingExclusions','HOLD-01',13,'excludedAmount']
 ]){
  const control=groups.find(g=>g.group===group);
  control.rows.push({id,sourceId:group+'/'+id,[field]:value});
  control.totals[field]=value;
 }
 d.statutoryControls.provisionBasis.creditRwa=initial.credit.creditRwa+30.25;
 const coupled=calculateApril(d);
 assert.equal(coupled.capital.ready,true);
 assert.equal(coupled.bridge.statutoryControls.provisionBasis.ready,true);
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
 near(coupled.capital.provisions,.0125*(initial.credit.creditRwa+30.25+initial.ccr.rwa));
 near(coupled.capital.tier2,initial.capital.tier2+coupled.capital.provisions);
 const path=exposureStress(d,{id:'PROVISIONS',operationalLoss:10,capitalPlan:{evidence:'Synthetic',
  years:[{year:1,rwaGrowthPct:10,netProfit:8,dividends:0,cet1Issuance:0,at1Issuance:0,tier2Issuance:0,
   at1Redemption:0,tier2Redemption:0,residualPillar2:0,evidence:'Synthetic'}]}});
 assert.equal(path.ready,true);
 near(path.stressed.holding.provision.recognised,.0125*(initial.credit.creditRwa+27.75+initial.ccr.rwa));
 const closing=path.capitalPlan.years[0].closing;
 near(closing.holding.provision.recognised,.0125*((initial.credit.creditRwa+initial.ccr.rwa)*1.1+29.75));
 near(closing.totalCapital-closing.tier1,8+closing.holding.provision.recognised);
 assert.equal(coupled.bridge.releaseAssessment.statutoryReady,false);
});

test('incurred CVA lowers counterparty default RWA without reducing the BA-CVA exposure',()=>{
 const data=aprilDemo(),base=calculateApril(data);
 const set=base.ccr.workings[0];
 data.statutoryControls={incurredCva:{asOf:data.asOf,scope:data.scope,total:.5,evidence:'Synthetic independent write-down total',
  rows:[{borrowerId:set.borrowerId,amount:.5,dvaExcluded:'YES',notAlreadyInTradeValuations:'YES',evidence:'Synthetic recognised CVA'}]}};
 const result=calculateApril(data);
 assert.ok(Math.abs(result.ccr.rwa-(base.ccr.rwa-.5*set.riskWeight/100))<1e-9);
 assert.equal(result.ccr.workings[0].ead,set.ead);
 assert.equal(result.cva.result.rwa,base.cva.result.rwa);
 data.statutoryControls.incurredCva.rows[0].dvaExcluded='NO';
 assert.equal(calculateApril(data).ccr.rwa,null);
});

test('statutory evidence template exports identifiers but leaves independent values and decisions blank',async()=>{
 const {aprilStatutoryControlsTemplate}=await import('./regulatory-engine/april-release-controls.mjs');
 const data=aprilHoldingDemo();
 const template=aprilStatutoryControlsTemplate(data);
 const facilities=template.inventory.groups.find(group=>group.group==='facilities');
 assert.deepEqual(facilities.rows.map(row=>row.id),data.facilities.map(row=>row.id));
 assert.ok(facilities.rows.every(row=>row.sourceId===''&&row.drawn===null&&row.undrawn===null));
 const exclusions=template.inventory.groups.find(group=>group.group==='capitalHoldingExclusions');
 assert.equal(exclusions.rows[0].id,'HOLD-01');
 assert.ok(template.releaseEvidence.ccrClasses.every(row=>row.rwa===null));
 assert.ok(template.releaseEvidence.supervisoryRegister.every(row=>row.rate===null));
 assert.equal(calculateApril({...data,statutoryControls:template}).bridge.releaseAssessment.statutoryReady,false);
});

test('a complete synthetic evidence template passes the data gates and withholds statutory ratios',()=>{
 const data=aprilTradingHoldingDemo();
 const statutoryControls=JSON.parse(JSON.stringify(completeSyntheticStatutoryControls(data)));
 const result=calculateApril({...data,statutoryControls});
 const {inventory,overlays,provisionBasis,releaseEvidence}=result.bridge.statutoryControls;
 assert.ok([inventory,overlays,provisionBasis,releaseEvidence].every(control=>control.ready));
 assert.equal(result.bridge.releaseAssessment.componentReconciliation,true);
 assert.equal(result.capital.ready,true);
 assert.ok(result.leverage.result);
 assert.equal(result.bridge.releaseAssessment.statutoryReady,false);
 assert.equal(result.bridge.releaseAssessment.statutoryRwa,null);
 assert.equal(result.bridge.releaseAssessment.statutoryCrar,null);
 assert.ok(result.bridge.releaseAssessment.issues.some(issue=>issue.includes('operative source clauses')));
 const review=newAprilReview();
 const maker={email:'synthetic-maker@example.test',role:'Maker'};
 const approver={email:'synthetic-reviewer@example.test',role:'Approver'};
 const act=(action,actor,fields={})=>updateApril(review,action,actor,{revision:review.revision,comment:'Synthetic covered evidence',...fields});
 act('save',maker,{data:{...data,statutoryControls}});
 act('submit',maker);
 act('decision',approver,{decision:'Approve'});
 assert.equal(review.status,'Approved');
 const approved=act('export',approver).submissions.at(-1);
 assert.deepEqual(replayApril(approved),result);
 assert.equal(approved.payload.result.bridge.releaseAssessment.statutoryCrar,null);
});

test('failed cash settlement workings keep DvP charges apart from free-delivery RWA',()=>{
 const data=aprilDemo(),base=calculateApril(data);
 const rows=[4,5,15,16,30,31,45,46].map(days=>({id:'DVP-'+days,product:'SECURITIES',method:'DVP',
  status:'FAILED_OPEN',dueDate:'2026-12-01',daysOverdue:days,transferred:0,replacementCost:100,evidence:'Synthetic'}));
 rows.push(...[4,5].map(days=>({id:'FREE-'+days,product:'FX',method:'FREE_DELIVERY',status:'FAILED_OPEN',
  dueDate:'2027-03-22',daysOverdue:days,transferred:10,replacementCost:2,firstLegDelivered:'YES',
  sameValueDate:'NO',counterpartyRiskWeightPct:50,riskWeightEvidence:'Synthetic risk weight',evidence:'Synthetic'})));
 data.statutoryControls={cashSettlements:{asOf:data.asOf,scope:data.scope,evidence:'Synthetic inventory',calendarEvidence:'Synthetic calendar',
  rowCount:rows.length,grossTransferred:20,rows}};
 const result=calculateApril(data);
 const cash=result.bridge.statutoryControls.cashSettlements;
 assert.equal(cash.ready,true);
 assert.deepEqual(cash.workings.map(row=>row.capitalCharge),[0,9,9,50,50,75,75,100,null,null]);
 assert.deepEqual(cash.workings.slice(-2).map(row=>row.rwa),[5,150]);
 assert.equal(cash.freeDeliveryRwa,155);
 assert.equal(cash.provisionCapMapped,false);
 assert.equal(result.bridge.coveredSubtotal,base.bridge.coveredSubtotal);
 assert.equal(result.bridge.releaseAssessment.statutoryRwa,null);
 rows[1].id=data.ccrTrades[0].id;
 assert.equal(calculateApril(data).bridge.statutoryControls.cashSettlements.ready,false);
});

test('bilateral repo credit calculations use the applicable haircut leg and hold statutory mapping',()=>{
 const data=aprilDemo(),base=calculateApril(data);
 const {riskFacilityId,borrowerId}=data.ccrSets[0],rw=base.credit.workings.find(w=>w.id===riskFacilityId).riskWeight;
 const row={riskFacilityId,borrowerId,currency:'INR',securityType:'CENTRAL_GOVERNMENT_INR',settlement:'BILATERAL_OPEN',
  netting:'NONE',dailyRemargining:'YES',dailyValuation:'YES',collateralEligible:'YES',book:'BANKING',
  cash:100,securityValue:100,evidence:'Synthetic contract and mark',riskWeightEvidence:'Synthetic risk review'};
 const rows=[
  {...row,id:'REPO-1',product:'REPO',securityMaturity:'2028-04-01'},
  {...row,id:'REVERSE-2',product:'REVERSE_REPO',securityMaturity:'2032-04-01'},
  {...row,id:'REPO-3',product:'REPO',securityMaturity:'2032-04-02'}
 ];
 data.statutoryControls={bilateralRepo:{asOf:data.asOf,scope:data.scope,evidence:'Synthetic independent controls',
  rowCount:3,grossCash:300,grossSecurities:300,rows}};
 const result=calculateApril(data),sft=result.bridge.statutoryControls.bilateralRepo;
 assert.equal(sft.ready,true);
 assert.deepEqual(sft.workings.map(w=>w.haircut10),[.005,.02,.04]);
 assert.ok(Math.abs(sft.rwa-100*(.005+.02+.04)*Math.sqrt(.5)*rw/100)<1e-9);
 assert.equal(result.bridge.coveredSubtotal,base.bridge.coveredSubtotal);
 assert.equal(result.bridge.releaseAssessment.statutoryRwa,null);
 rows[1].netting='MASTER';
 assert.equal(calculateApril(data).bridge.statutoryControls.bilateralRepo.ready,false);
});
