import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCcr,fxOptionDelta} from './ccr-2027.mjs';
import {aprilDemo,calculateApril} from '../april-2027.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function setup(){
 const d=aprilDemo(),credit=calculateApril(d).credit;
 d.ccrSets[0].marginMode='UNMARGINED_NO_COLLATERAL';
 d.ccrTrades=[];return {d,credit};
}
function run(d,credit,trades){
 d.ccrTrades=trades;d.ccrControls.tradeCount=trades.length;d.ccrControls.netMtm=trades.reduce((s,t)=>s+t.mtm,0);
 const r=calculateCcr(d,credit);assert.deepEqual(r.questions,[]);return r.workings[0];
}
test('FX signed aggregation offsets only identical canonical currency pairs',()=>{
 const {d,credit}=setup();
 const base={setId:d.ccrSets[0].id,product:'FX_FORWARD',asOf:d.asOf,maturity:'2029-04-01',mtm:0,valuationEvidence:'Synthetic',termsEvidence:'Synthetic',currencyPair:'INR/USD'};
 const a={...base,id:'A',notional:100,supervisoryDelta:1,receiveCurrency:'INR',payCurrency:'USD'},b={...base,id:'B',notional:80,supervisoryDelta:-1,receiveCurrency:'USD',payCurrency:'INR'};
 near(run(d,credit,[a,b]).current.addOn,.8);
 near(run(d,credit,[a,{...b,currencyPair:'EUR/INR',receiveCurrency:'INR',payCurrency:'EUR'}]).current.addOn,7.2);
 near(run(d,credit,[a,{...b,notional:100}]).ead,0);
});
test('IR cross-bucket correlation and currency segregation',()=>{
 const {d,credit}=setup();
 const base={setId:d.ccrSets[0].id,product:'FIXED_FLOAT_IR_SWAP',asOf:d.asOf,start:d.asOf,mtm:0,notional:100,valuationEvidence:'Synthetic',termsEvidence:'Synthetic',hedgingCurrency:'INR',receiveCurrency:'INR',payCurrency:'INR'};
 const a={...base,id:'A',maturity:'2028-03-31',supervisoryDelta:1,fixedSide:'PAY'},b={...base,id:'B',maturity:'2030-04-01',supervisoryDelta:-1,fixedSide:'RECEIVE'};
 const r=run(d,credit,[a,b]);const [x,y]=r.trades.map(t=>t.addon);
 near(r.current.addOn,Math.sqrt(x*x+y*y-1.4*x*y));
 near(run(d,credit,[a,{...b,hedgingCurrency:'USD',receiveCurrency:'USD',payCurrency:'USD'}]).current.addOn,x+y);
});

test('basis swaps offset only within the same canonical index pair',()=>{
 const {d,credit}=setup();
 const a={id:'B1',setId:d.ccrSets[0].id,product:'IR_BASIS_SWAP',asOf:d.asOf,start:d.asOf,maturity:'2032-04-01',mtm:0,notional:100,valuationEvidence:'Synthetic',termsEvidence:'Synthetic',hedgingCurrency:'USD',receiveCurrency:'USD',payCurrency:'USD',receiveIndex:'SOFR 3M',payIndex:'SOFR 6M',supervisoryDelta:1};
 const b={...a,id:'B2',receiveIndex:'SOFR 6M',payIndex:'SOFR 3M',supervisoryDelta:-1};
 const single=run(d,credit,[a]);const duration=(1-Math.exp(-.05*single.trades[0].endYears))/.05;
 near(single.current.addOn,100*duration*.0025);
 near(run(d,credit,[a,b]).current.addOn,0);
 near(run(d,credit,[a,{...b,payIndex:'SOFR 1M'}]).current.addOn,2*single.current.addOn);
 const ordinary={...b,product:'FIXED_FLOAT_IR_SWAP',fixedSide:'RECEIVE'};
 near(run(d,credit,[a,ordinary]).current.addOn,3*single.current.addOn);
 d.ccrTrades=[{...a,supervisoryDelta:-1}];d.ccrControls.tradeCount=1;d.ccrControls.netMtm=0;
 assert.equal(calculateCcr(d,credit).rwa,null);
});

test('FX option delta signs and forward aggregation',()=>{
 const {d,credit}=setup();
 const a={id:'O1',setId:d.ccrSets[0].id,product:'FX_OPTION',asOf:d.asOf,maturity:'2029-04-01',optionExpiry:'2028-04-01',mtm:0,notional:100,valuationEvidence:'Synthetic',termsEvidence:'Synthetic',optionEvidence:'Synthetic',currencyPair:'INR/USD',receiveCurrency:'INR',payCurrency:'USD',optionType:'CALL',optionSide:'BUY',underlyingPrice:100,strike:100};
 const delta=fxOptionDelta(a,d.asOf);
 assert.ok(delta>.529&&delta<.531);
 near(fxOptionDelta({...a,optionSide:'SELL'},d.asOf),-delta);
 near(fxOptionDelta({...a,optionType:'PUT'},d.asOf),delta-1);
 near(run(d,credit,[a]).current.addOn,4*delta);
 const f={...a,id:'F1',product:'FX_FORWARD',receiveCurrency:'USD',payCurrency:'INR',supervisoryDelta:-1};
 near(run(d,credit,[a,f]).current.addOn,4*(1-delta));
 d.ccrTrades=[{...a,strike:0}];d.ccrControls.tradeCount=1;d.ccrControls.netMtm=0;
 assert.equal(calculateCcr(d,credit).rwa,null);
});

test('elevated MPOR floors, dispute doubling and unmargined cap',()=>{
 const d=aprilDemo(),credit=calculateApril(d).credit,s=d.ccrSets[0];
 Object.assign(s,{marginMode:'DAILY_BILATERAL_CASH_INR',estimatedMpor:5,variationMargin:0,netIndependentCollateral:0,threshold:0,minimumTransfer:0,standardFloorEvidence:'Synthetic floor review',mporTreatment:'ELEVATED_REVIEW',illiquidCollateral:'NO',hardToReplaceTrades:'NO',priorQuarterTradeCount:5000,repeatedMarginDisputes:'NO',mporReviewEvidence:'Synthetic'});
 for(const [changes,floor] of [[{},10],[{priorQuarterTradeCount:5001},20],[{repeatedMarginDisputes:'YES'},40],[{priorQuarterTradeCount:5000},20],[{repeatedMarginDisputes:'NO',illiquidCollateral:'YES'},20],[{illiquidCollateral:'NO',hardToReplaceTrades:'YES'},20]]){
  Object.assign(s,changes);
  const r=calculateCcr(d,credit);assert.deepEqual(r.questions,[]);
  const w=r.workings[0];for(const t of w.trades){near(t.mporFloor,floor);near(t.mf,1.5*Math.sqrt(floor/250));}
  assert.ok(w.ead<=w.cap.ead+1e-8);
 }
 s.estimatedMpor=60;
 const r=calculateCcr(d,credit);assert.deepEqual(r.questions,[]);near(r.workings[0].trades[0].mpor,60);
 delete s.mporReviewEvidence;assert.equal(calculateCcr(d,credit).rwa,null);
});

test('counterparty proxy eligibility and risk weight transmission',()=>{
 const d=aprilDemo(),credit=calculateApril(d).credit,s=d.ccrSets[0];
 const proxy=credit.workings.find(x=>x.id===s.riskFacilityId);
 s.counterpartyWeightEvidence='Synthetic independent derivative classification';
 for(const [classification,ratingStatus,riskWeight] of [['CORPORATE','SINGLE_LONG_TERM',50],['NBFC','SINGLE_LONG_TERM',75],['DOMESTIC_SOVEREIGN','UNRATED',0],['DOMESTIC_BANK','UNRATED',20]]){
  Object.assign(proxy.evidence,{classification,ratingStatus,ratingScope:'ISSUER',directClaim:'YES',status:'PERFORMING',guaranteeId:'',collateralId:'',financialCollateralId:''});
  proxy.riskWeight=riskWeight;
  const r=calculateCcr(d,credit);assert.deepEqual(r.questions,[]);
  near(r.rwa,r.workings[0].ead*riskWeight/100);
 }
 delete s.counterpartyWeightEvidence;assert.equal(calculateCcr(d,credit).rwa,null);
 s.counterpartyWeightEvidence='Synthetic';
 Object.assign(proxy.evidence,{classification:'CORPORATE',ratingStatus:'SINGLE_LONG_TERM',ratingScope:'ISSUE'});
 assert.equal(calculateCcr(d,credit).rwa,null);
 proxy.evidence.ratingScope='ISSUER';proxy.evidence.status='NPA';
 assert.equal(calculateCcr(d,credit).rwa,null);
});
