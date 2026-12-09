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
