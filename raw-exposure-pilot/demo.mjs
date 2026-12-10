export const demo={
 asOf:'2026-10-07',
 facilities:[
 {id:'NBFC-01',borrower:'Synthetic NBFC',class:'NBFC',status:'PERFORMING',drawn:'500',undrawn:'0',commitment:'none',ratingStatus:'UNRATED',wasRated:'YES',systemExposure:'650',bankExposure:'500',aggregateBasisConfirmed:'YES',guaranteeId:'G-01'},
 {id:'HOME-01',borrower:'Synthetic household',class:'HOUSING',status:'PERFORMING',drawn:'0.8',undrawn:'0',commitment:'none',sanctionDate:'2022-03-01',sanctionAmount:'0.9',propertyValue:'1',mortgageQualified:'YES'},
 {id:'CORP-01',borrower:'Synthetic corporate',class:'CORPORATE',status:'PERFORMING',drawn:'50',undrawn:'10',commitment:'short',commitmentEvidence:'Synthetic ordinary commitment with original maturity within one year; not cash credit/overdraft.',ratingStatus:'RATED',rating:'AA',ratingEvidence:'Synthetic accredited agency rating, applicable long-term claim'}
 ],
 guarantees:[{id:'G-01',facilityId:'NBFC-01',provider:'CENTRAL_GOVT',amount:'40',eligible:'YES',sameCurrency:'YES',matchedMaturity:'YES',proportional:'YES',evidence:'Synthetic legal review confirms ¶156 and ¶167–169 criteria.'}],
 finance:{paidUp:'100',eligibleReserves:'100',deductions:'5',income1:'32',income2:'34',income3:'35',expense1:'8',expense2:'9',expense3:'10',provision1:'2',provision2:'2',provision3:'2',excluded1:'2',excluded2:'3',excluded3:'2',treasuryScope:'NONE',derivativeScope:'NONE',otherCapitalScope:'NONE',scopeEvidence:'Synthetic lending-only perimeter; CET1 only.'},
 plan:{approval:'Synthetic committee reference DEMO-01',defaultRate:'8',baseLgd:'45',guaranteeRecovery:'40',weakRecovery:'10',rwaGrowth:'4',profit:'15',distribution:'10',years:'3'},
 controls:{drawn:'550.8',undrawn:'10',guaranteeAmount:'40'},sources:[]
};

export const treasuryDemo=structuredClone(demo);
treasuryDemo.finance={...treasuryDemo.finance,treasuryScope:'FX_SPOT_ONLY',fxPerimeterConfirmed:'YES',fxNoopLimit:'10',fxLimitEvidence:'Synthetic ALCO-approved NOOP limit',scopeEvidence:'Synthetic CET1-only bank; spot FX risk only; related credit exposures separately included or verified outside this sample.'};
treasuryDemo.treasury=[
 {id:'FX-USD-1',currency:'USD',side:'ASSET',amountMillions:'2',inrRate:'84',asOf:'2026-10-07',rateEvidence:'Synthetic benchmark close'},
 {id:'FX-USD-2',currency:'USD',side:'LIABILITY',amountMillions:'1',inrRate:'84',asOf:'2026-10-07',rateEvidence:'Synthetic benchmark close'},
 {id:'FX-EUR-1',currency:'EUR',side:'LIABILITY',amountMillions:'1',inrRate:'90',asOf:'2026-10-07',rateEvidence:'Synthetic benchmark close'}
];
Object.assign(treasuryDemo.controls,{fxAssetTotal:'16.8',fxLiabilityTotal:'17.4'});

export const derivativeDemo=structuredClone(demo);
Object.assign(derivativeDemo.finance,{derivativeScope:'CEM_GROSS_UNHEDGED',derivativeScopeEvidence:'Synthetic gross unsecured OTC perimeter, no CVA hedges.'});
derivativeDemo.derivatives=[{id:'OTC-IR-01',borrower:'Synthetic corporate',product:'IRS_FIXED_FLOAT',currency:'INR',maturity:'2029-10-07',notional:'100',mtm:'2',valuationDate:'2026-10-07',valuationEvidence:'Synthetic daily valuation control',cvaLoss:'0.1',adjustmentEvidence:'Synthetic incurred CVA loss, no DVA',simpleGrossConfirmed:'YES'}];
Object.assign(derivativeDemo.controls,{derivativeNotional:'100',derivativeMtm:'2'});
