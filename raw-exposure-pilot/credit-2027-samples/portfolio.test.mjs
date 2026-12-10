import test from 'node:test';
import assert from 'node:assert/strict';
import {creditPortfolio} from './portfolio.mjs';
import {calculateCredit2027} from '../regulatory-engine/credit-2027.mjs';
import {calculateFx2027} from '../regulatory-engine/fx-2027.mjs';

test('runs April credit and FX on the same synthetic scope and date with independent module benchmarks',()=>{
 const credit=creditPortfolio();
 const {asOf,scope}=credit;
 const fx={asOf,scope,controls:{rowCount:1,cutoffEvidence:'Treasury cutoff',unsupported:'NONE',
  scopeEvidence:'Treasury inventory',reconciliationEvidence:'Treasury control'},
  positions:[{id:'FX-1',currency:'USD',type:'ASSET',quantity:1000000,unit:'USD',evidence:'Synthetic Treasury extract'}],
  benchmarks:[{currency:'USD',rate:80,unit:'USD',date:asOf,evidence:'Synthetic benchmark'}]};
 assert.ok(Math.abs(calculateCredit2027(credit).creditRwa-641.24)<1e-8);
 assert.ok(Math.abs(calculateFx2027(fx).result.capitalCharge-.72)<1e-8);
 delete credit.facilities[1].ratingHistory;
 assert.equal(calculateCredit2027(credit).creditRwa,null);
 assert.ok(calculateFx2027(fx).result);
});
