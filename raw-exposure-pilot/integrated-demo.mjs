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

export function twoSwapCase(mode){
 const d=structuredClone(integratedDerivativeCase);
 const [first]=d.derivatives;
 const second={...first,id:'OTC-IR-02',notional:'60',mtm:'-1.2',cvaLoss:'0',valuationEvidence:'VAL-02 independent signed treasury valuation',adjustmentEvidence:'CVA-02 certified zero incurred CVA and DVA',simpleGrossConfirmed:''};
 first.simpleGrossConfirmed='';
 d.derivatives.push(second);
 d.finance.derivativeScope='CEM_TWO_SWAP';
 d.finance.derivativeScopeEvidence='Synthetic same-counterparty two-deal scope, INR only, no CVA hedges, no other trades.';
 Object.assign(d.controls,{derivativeNotional:'160',derivativeMtm:'0.8'});
 d.secondIrsTerms={...d.irsTerms,tradeId:second.id,direction:'PAY_FLOAT',termsEvidence:'DEAL-02 and CURVE-01 matched reset and opposite direction'};
 d.nettingSet={id:'SET-01',borrower:first.borrower,mode,trade1:first.id,trade2:second.id,agreement:mode==='GROSS'?'':'MNA-01',opinion:mode==='GROSS'?'LEGAL-01G gross treatment confirmation':'LEGAL-01N reasoned close-out opinion',closeoutSingle:'YES',allJurisdictions:'YES',ongoingReview:'YES',noWalkaway:'YES'};
 const vm=mode==='MARGINED';
 d.marginSet={setId:'SET-01',asOf:d.asOf,posted:'0',received:vm?'0.8':'0',currency:'INR',statement:'MARGIN-SET-01 matched statement',settlementEvidence:vm?'BANK-01 settled INR cash and CSA-01 daily exchange':'',enforceableLien:'YES',dailyExchange:'YES',unsegregated:'YES',sameAgreement:'YES',threshold:'0',minimumTransfer:'0'};
 Object.assign(d.balance,{glAssets:vm?'558.5':'557.7',marginCashAsset:vm?'0.8':'0',marginCashEvidence:'GL-VM-01 separate cash asset reconciliation, derivative fair value gross of margin'});
 delete d.netting;delete d.margin;
 return d;
}
