export function creditPortfolio() {
 const asOf='2027-04-01';
 const common={currency:'INR',status:'PERFORMING',domesticScope:'VERIFIED',undrawn:0};
 const rated={ratingStatus:'SINGLE_LONG_TERM',rating:'BBB',odrPct:.41,ratingEligibility:'VERIFIED',
  ratingEvidence:'Synthetic single solicited issue rating',odrEvidence:'Synthetic ECRA ODR publication'};
 return {asOf,scope:'SOLO',controls:{asOf,scope:'SOLO',drawn:470.8,undrawn:20,evidence:'Synthetic GL and commitment control'},
  facilities:[
   {...common,...rated,id:'CORP-1',borrowerId:'CORP-A',source:'CBS corporate loan',classification:'CORPORATE',drawn:100},
   {...common,id:'NBFC-1',borrowerId:'NBFC-A',source:'CBS NBFC loan',classification:'NBFC',drawn:350,
    ratingStatus:'UNRATED',ratingHistory:'NEVER_RATED',historyEvidence:'Synthetic rating history search',
    ratingSubstitution:'NONE_APPLICABLE',ratingEvidence:'Synthetic issuer and issue rating search',
    systemExposure:550,systemEvidence:'Synthetic banking-system borrower exposure'},
   {...common,id:'HOME-1',borrowerId:'PERSON-A',source:'CBS mortgage',classification:'HOUSING',drawn:.8,
    originationValue:1,currentRealisableValue:1,purchasePrice:1,loanOrdinal:1,qualifyingPurchase:'YES',
    propertyEvidence:'Synthetic purchase, property and borrower eligibility files'},
   {...common,...rated,id:'CASH-1',borrowerId:'CORP-B',source:'CBS committed loan',classification:'CORPORATE',drawn:20,
    undrawn:20,commitmentType:'ORDINARY_UP_TO_ONE_YEAR',commitmentEvidence:'Synthetic short-term facility contract',
    collateralId:'FD-1'}
  ],
  collateral:[{id:'FD-1',type:'OWN_CASH_DEPOSIT',asOf,currency:'INR',amount:10,
   eligibility:'VERIFIED_NO_MATURITY_MISMATCH',evidence:'Synthetic enforceable deposit lien'}]};
}
