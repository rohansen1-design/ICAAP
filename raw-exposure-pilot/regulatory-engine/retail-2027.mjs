export const retailFields={
 retailUniverse:'id beneficiaryId asOf scope orientation product performing exposureBasis sanctionedLimit outstanding evidence',
 retailControls:'asOf scope candidateCount grossExposure evidence standardWeightEvidence'
};
const present=x=>typeof x==='string'&&x.trim()!=='';
const money=x=>(typeof x==='number'||present(x))&&Number.isFinite(Number(x))&&Number(x)>=0;

export function retailPortfolio(data,ask){
 const {retailUniverse=[],retailControls:c={},asOf,scope}=data;
 const ids=new Map(),groups=new Map();
 const before=[];
 const invalid=(field,message,id=null)=>{before.push(field);ask(field,message,id);};
 if(c.asOf!==asOf||c.scope!==scope||!present(c.evidence)||!present(c.standardWeightEvidence)||
    !money(c.candidateCount)||Number(c.candidateCount)!==retailUniverse.length){
  invalid('retailControls','Reconcile the complete retail orientation population and evidence that the standard retail weight applies.');
 }
 let gross=0;
 for(const row of retailUniverse){
  if(!present(row.id)||ids.has(row.id)||!present(row.beneficiaryId)||row.asOf!==asOf||row.scope!==scope||
     !['INDIVIDUAL','SMALL_BUSINESS'].includes(row.orientation)||!['QUALIFYING','EXCLUDED'].includes(row.product)||
     !['YES','NO'].includes(row.performing)||!['NON_REDRAW_TERM','SANCTIONED_OR_OUTSTANDING'].includes(row.exposureBasis)||
     !money(row.outstanding)||(row.exposureBasis!=='NON_REDRAW_TERM'&&!money(row.sanctionedLimit))||!present(row.evidence)){
   invalid('retailUniverse','Provide unique gross source exposure with evidenced beneficiary group, product, performance status and exposure basis.',row.id);
   continue;
  }
  const value=row.exposureBasis==='NON_REDRAW_TERM'?Number(row.outstanding):Math.max(Number(row.outstanding),Number(row.sanctionedLimit));
  ids.set(row.id,{...row,value});
  gross+=value;
  groups.set(row.beneficiaryId,(groups.get(row.beneficiaryId)??0)+value);
 }
 if(!money(c.grossExposure)||!Number.isFinite(gross)||Math.abs(gross-Number(c.grossExposure))>1e-7)
  invalid('retailControls','Reconcile the gross exposure total to the independent source control.');
 const denominator=[...ids.values()].reduce((sum,row)=>sum+
  (row.performing==='YES'&&row.product==='QUALIFYING'&&groups.get(row.beneficiaryId)<=10?row.value:0),0);
 return {ids,groups,denominator,ready:before.length===0};
}

export function retailWeight(row,portfolio,ask){
 if(!present(row.retailEvidence)||row.collateralId||row.financialCollateralId||row.guaranteeId||Number(row.undrawn)!==0)
  return ask('retailEvidence','Supply the supported performing individual funded loan and product eligibility evidence.');
 if(row.retailProduct==='UNSECURED_PERSONAL')
  return {riskWeight:125,clause:'14(4), 14(7)(i)'};
 if(row.retailProduct!=='EDUCATION_TERM'||!portfolio?.ready)
  return ask('retailPortfolio','Supply the complete reconciled portfolio used for the education loan eligibility tests.');
 const matched=portfolio.ids.get(row.id);
 if(!matched||matched.beneficiaryId!==row.beneficiaryId||matched.orientation!=='INDIVIDUAL'||
    matched.product!=='QUALIFYING'||matched.performing!=='YES'||matched.exposureBasis!=='NON_REDRAW_TERM'||
    matched.value!==Number(row.drawn))
  return ask('retailCrosswalk','Reconcile this evidenced non-redraw education loan to the source population and beneficiary.');
 const aggregated=portfolio.groups.get(row.beneficiaryId);
 const limit=portfolio.denominator*.002;
 if(aggregated>10||portfolio.denominator<=0||aggregated>limit+1e-9)
  return ask('retailThreshold','This exposure fails regulatory retail eligibility. Resolve its applicable alternative treatment.');
 return {riskWeight:75,clause:'14(2)–(5)',retailWorking:{aggregated,portfolioBeforeGranularity:portfolio.denominator,limit}};
}

export function msmeRetailWeight(row,portfolio,ask,base){
 if(base.riskWeight===150)return {...base,clause:'15(1)(iv), banking-system exposure proviso'};
 if(!money(row.msmeGroupTurnover)||!present(row.msmeTurnoverEvidence))
  return ask('msmeTurnover','Supply the evidenced turnover for the business or affiliated group in INR crore.');
 if(Number(row.msmeGroupTurnover)>500)
  return {...base,riskWeight:85,clause:'15(1)(iv)(b)',retailWorking:{eligible:false,reason:'Group turnover exceeds the orientation ceiling'}};
 if(!portfolio?.ready)return ask('retailPortfolio','Supply the complete reconciled retail portfolio and gross beneficiary exposure.');
 const matched=portfolio.ids.get(row.id);
 if(!matched||matched.beneficiaryId!==row.beneficiaryId||matched.orientation!=='SMALL_BUSINESS'||
    matched.performing!=='YES'||matched.exposureBasis!=='NON_REDRAW_TERM'||matched.value!==Number(row.drawn))
  return ask('retailCrosswalk','Reconcile the non-redraw MSME term loan to the gross portfolio and group register.');
 const aggregated=portfolio.groups.get(row.beneficiaryId);
 const limit=portfolio.denominator*.002;
 const eligible=matched.product==='QUALIFYING'&&aggregated<=10&&portfolio.denominator>0&&aggregated<=limit+1e-9;
 return {...base,riskWeight:eligible?75:85,clause:eligible?'15(1)(iv)(a), 14(3)':'15(1)(iv)(b)',
  retailWorking:{eligible,aggregated,limit,portfolioBeforeGranularity:portfolio.denominator}};
}
