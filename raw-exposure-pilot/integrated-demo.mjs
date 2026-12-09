import {treasuryDemo} from './demo.mjs';
export const integratedCase=structuredClone(treasuryDemo);
const d=integratedCase;
d.facilities.forEach(x=>x.currency='INR');
const c=d.facilities.find(x=>x.id==='CORP-01');
c.drawn='33.2';
d.facilities.push({...c,id:'CORP-01-USD',drawn:'16.8',undrawn:'0',commitment:'none',currency:'USD'});
d.protection=[{id:'DEPOSIT-01',facilityId:'CORP-01',amount:'10',kind:'OWN_BANK_CASH_DEPOSIT',currency:'INR',lienEnforceable:'YES',maturityMatched:'YES',evidence:'Synthetic legal opinion and facility-specific INR deposit lien'}];
d.facilities[2].undrawn='0';d.facilities[2].commitment='none';
d.facilities.push({...c,id:'CORP-01-OBS',drawn:'0',undrawn:'10',commitment:'short'});
d.capital=[
 {id:'EQ-01',category:'COMMON_EQUITY',amount:'100',qualifies:'YES',evidence:'Synthetic issued and paid-up ordinary shares; eligible terms and GL'},
 {id:'RES-01',category:'ELIGIBLE_RESERVE',amount:'100',qualifies:'YES',evidence:'Synthetic eligible retained reserves and GL'},
 {id:'GW-01',category:'GOODWILL',amount:'5',qualifies:'YES',evidence:'Synthetic goodwill fully deducted, no associated deferred tax liability'}
];
d.positions=d.treasury.map(p=>({...p,openingMillions:p.id==='FX-USD-1'?'1.5':p.amountMillions,facilityId:p.id==='FX-USD-1'?'CORP-01-USD':''}));
d.spotTrades=[{id:'SPOT-001',positionId:'FX-USD-1',side:'BUY',amountMillions:'0.5',settlementDate:'2026-10-07',settled:'YES',evidence:'Synthetic settled deal; overnight USD allocation posted to linked loan funding record'}];
d.balance={glAssets:'555.8',otherAssets:'0',nonDsib:'YES',noOtherLeverageExposures:'YES',leverageEvidence:'Synthetic complete GL and off-balance-sheet reconciliation; no derivative or SFT exposures',protectionControl:'10',paidUpControl:'100',reservesControl:'100',deductionsControl:'5'};
delete d.treasury;

export const integratedDerivativeCase=structuredClone(d);
const otc=integratedDerivativeCase;
Object.assign(otc.finance,{derivativeScope:'CEM_GROSS_UNHEDGED',derivativeScopeEvidence:'Synthetic gross INR IRS perimeter with no CVA hedges; FX inventory remains spot only.'});
otc.derivatives=[{id:'OTC-IR-01',borrower:'Synthetic corporate',product:'IRS_FIXED_FLOAT',currency:'INR',maturity:'2029-10-07',notional:'100',mtm:'2',valuationDate:otc.asOf,valuationEvidence:'VAL-01 synthetic daily treasury valuation',cvaLoss:'0.1',adjustmentEvidence:'CVA-01 synthetic incurred CVA, zero DVA',simpleGrossConfirmed:'YES'}];
Object.assign(otc.controls,{derivativeNotional:'100',derivativeMtm:'2'});
Object.assign(otc.balance,{glAssets:'557.7',derivativeGlAsset:'1.9',derivativeGlEvidence:'GL-OTC-01 positive derivative fair value net of incurred CVA',leverageEvidence:'Synthetic complete GL and off-balance-sheet reconciliation; one IRS, no SFTs'});
otc.irsTerms={tradeId:'OTC-IR-01',direction:'RECEIVE_FLOAT',fixedCouponPct:'5',resetCouponPct:'6',fixedYieldPct:'6',resetYieldPct:'6',nextReset:'2027-01-07',termsEvidence:'DEAL-01 synthetic annual fixed payments and next floating reset; CURVE-01 flat INR yields'};
otc.netting={tradeId:'OTC-IR-01',status:'GROSS_ONLY',opinion:'LEGAL-01 synthetic opinion, no recognition of bilateral close-out netting'};
otc.margin={tradeId:'OTC-IR-01',asOf:otc.asOf,posted:'0',received:'0',statement:'MARGIN-01 synthetic margin register showing no posted or received margin'};
otc.irsScenario={shockBps:'-200',approval:'STRESS-IRS-01 synthetic approval for a parallel rate shock, cash-flow revaluation proxy and unchanged CCR/CVA exposure'};
