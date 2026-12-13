import {legacyLeveragePresentation} from './leverage-2027.mjs';

const labels1=['Published accounting assets','Accounting to regulatory consolidation','Securitisation adjustment',
 'Central bank reserve exemption','Fiduciary assets','Regular-way trade adjustment','Cash pooling adjustment',
 'Derivative adjustment','SFT adjustment','Off-balance-sheet conversion','Prudent valuation and provisions',
 'Other adjustments','Leverage exposure'];
const labels2=['On-balance-sheet exposures before adjustments','Derivative collateral gross-up','Posted cash VM receivable',
 'SFT securities adjustment','On-balance-sheet provisions','Tier 1 asset deductions','Total on-balance-sheet exposure',
 'Derivative replacement cost including alpha','Derivative PFE including alpha','Exempt CCP legs',
 'Written credit derivatives','Written credit derivative offsets','Total derivative exposure','Gross SFT assets',
 'SFT cash netting','SFT counterparty exposure','SFT agent exposure','Total SFT exposure','Gross OBS notional',
 'OBS conversion adjustment','OBS provisions','Total OBS exposure','Tier 1 capital','Total leverage exposure',
 'Leverage ratio including reserve exemption','Leverage ratio excluding reserve exemption','National minimum leverage ratio',
 'Applicable leverage buffers','Mean gross SFT assets','Quarter-end gross SFT assets'];
const exceptionIds={25:'25a'};
const present=value=>typeof value==='string'&&value.trim()!=='';
const matched=(a,b)=>Math.abs(a-b)<1e-7;

export function leverageDisclosure(data,leverage){
 const legacy=data[legacyLeveragePresentation];
 const {asOf,scope,leverageControls:c={},disclosureControls:d={}}=data;
 const questions=[];
 const ask=(field,question)=>questions.push({field,question});
 const result=leverage.result;
 if(!result)ask('leverageDisclosure','Resolve the leverage workings before mapping disclosure rows.');
 if(!leverage.quarterEnd)ask('disclosureDate','Supply a quarter-end run for LR1 and LR2 disclosure.');
 if(d.asOf!==asOf||d.scope!==scope||d.regime!=='DOMESTIC_NON_DSIB_NO_OVERLAYS'||!present(d.policyEvidence)){
  ask('disclosurePolicy','Confirm the dated non-D-SIB scope, no temporary reserve exemption and no applicable leverage buffer.');
 }
 if(!present(d.statementEvidence)||!present(d.adjustmentNarrative)){
  ask('disclosureStatement','Provide the published accounting assets reference and explain material adjustments.');
 }
 const exportable=questions.length===0;
 const gross=Number(c.grossAccountingAssets);
 const assetDeduction=Number(c.assetDeduction);
 const grossObs=leverage.commitments.reduce((s,row)=>s+row.notional,0);
 const rc=leverage.derivatives.reduce((s,row)=>s+row.alpha*row.replacementCost,0);
 const pfe=leverage.derivatives.reduce((s,row)=>s+row.alpha*row.pfe,0);
 const sft=!legacy&&result&&leverage.sftPreview?.activated?leverage.sftPreview:null;
 const grossSft=sft?sft.principal.grossAssets+sft.master.grossAssets:0;
 const sftCcr=sft?sft.principal.counterpartyExposure+sft.master.counterpartyExposure:0;
 const agencySft=sft?.agency.exposure??0;
 const vmAdjustment=legacy?0:result?.activeVmAdjustment??0;
 const sftAccountingAssets=legacy?0:result?.sftAccountingAssets??0;
 const lr1Values=result?[gross,0,0,0,0,0,0,result.derivative-Number(c.derivativeAssets)-vmAdjustment,legacy?0:result.sft-sftAccountingAssets,result.obs,
  0,-assetDeduction,result.exposure]:[];
 const ratio=result?.quarterEndRatioPct??null;
 const lr2Values=result?[gross-Number(c.derivativeAssets)-sftAccountingAssets,0,vmAdjustment===0?0:-vmAdjustment,0,0,-assetDeduction,result.onBalance,
  rc,pfe,0,0,0,result.derivative,grossSft,0,sftCcr,agencySft,result.sft,grossObs,result.obs-grossObs,0,result.obs,result.tier1,
  result.exposure,ratio,ratio,3.5,0,legacy?0:null,grossSft]:[];
 const lr1=labels1.map((label,i)=>({row:String(i+1),label,value:exportable?lr1Values[i]:null}));
 const lr2=labels2.map((label,i)=>({row:exceptionIds[i]??String(i+1-(i>25?1:0)),label,
  current:exportable?lr2Values[i]:null,prior:null}));
 if(exportable&&(!matched(lr1Values.slice(0,-1).reduce((s,n)=>s+n,0),result.exposure)||
    (!legacy&&(!matched(lr2Values.slice(0,6).reduce((s,n)=>s+n,0),result.onBalance)||
    !matched(grossSft+sftCcr+agencySft,result.sft)))||
    !matched(result.onBalance+rc+pfe+result.sft+result.obs,result.exposure))){
  ask('disclosureReconciliation','Resolve the difference between the accounting and component views.');
  for(const row of lr1)row.value=null;
  for(const row of lr2)row.current=null;
 }
 return {asOf,scope,method:'SA-CCR',basis:'Quarter end',questions,currentReady:questions.length===0,
  complete:false,remaining:['LR2 prior-quarter column and comparative narrative','Consolidated disclosure',...(legacy?[]:['Mean gross SFT assets'])],
  lr1,lr2,narrative:present(d.adjustmentNarrative)?d.adjustmentNarrative:null,
  source:'https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13743&Mode=0'};
}
