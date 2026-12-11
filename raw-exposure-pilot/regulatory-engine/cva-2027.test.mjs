import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCva} from './cva-2027.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
function fixture(){
 const trade={id:'T',notional:100,endYears:5};
 return {d:{asOf:'2027-04-01',scope:'SOLO',ccrTrades:[trade],cvaControls:{asOf:'2027-04-01',scope:'SOLO',method:'REDUCED_BA_CVA',perimeterEvidence:'Synthetic',methodEvidence:'Synthetic'},cvaCounterparties:[{borrowerId:'B',sector:'FINANCIAL',issuerCreditQuality:'IG',issuerEvidence:'Synthetic',sectorEvidence:'Synthetic'}],cvaMaturity:[{tradeId:'T',method:'CONTRACTUAL_CASHFLOW_WEIGHTED',floorTreatment:'STANDARD_ONE_YEAR',evidence:'Synthetic',cashflowsJson:JSON.stringify([{years:1,amount:20},{years:2,amount:20},{years:3,amount:20},{years:4,amount:20},{years:5,amount:120}])}]},ccr:{rwa:10,workings:[{setId:'S',borrowerId:'B',ead:10,trades:[trade]}]}};
}
test('CVA cashflow maturity, standard floor and exception withholding',()=>{
 const {d,ccr}=fixture(),r=calculateCva(d,ccr);
 assert.deepEqual(r.questions,[]);near(r.sets[0].maturity,4);
 near(r.result.capitalCharge,.65*.05*10*4*(-Math.expm1(-.2)/.2)/1.4);
 d.cvaMaturity[0].cashflowsJson='[{"years":0.5,"amount":100}]';
 near(calculateCva(d,ccr).sets[0].maturity,1);
 d.cvaMaturity[0].floorTreatment='EXCEPTION_CLAIMED';
 assert.equal(calculateCva(d,ccr).result,null);
});
test('CVA unsupported exemption and invalid cashflows withhold result',()=>{
 const {d,ccr}=fixture();
 d.cvaMaturity[0].cashflowsJson='[{"years":6,"amount":100}]';
 assert.equal(calculateCva(d,ccr).result,null);
 d.cvaCounterparties[0].applicability='EXEMPT';
 assert.equal(calculateCva(d,ccr).result,null);
});
