export const cvaFields={
 cvaControls:'asOf scope method perimeterEvidence methodEvidence',
 cvaCounterparties:'borrowerId sector issuerCreditQuality issuerEvidence sectorEvidence applicability applicabilityEvidence',
 cvaMaturity:'tradeId method floorTreatment evidence cashflowsJson floorExceptionEvidence'
};
const rule={source:'https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13729',
 clauses:'6–7 and 10–17, Table 1'};
const weights={
 SOVEREIGN:[.005,.02],PUBLIC:[.01,.04],FINANCIAL:[.05,.12],INDUSTRIAL:[.03,.07],
 CONSUMER:[.03,.085],TECHNOLOGY:[.02,.055],HEALTH_UTILITIES_PROFESSIONAL:[.015,.05],OTHER:[.05,.12]
};
const present=value=>typeof value==='string'&&value.trim()!=='';

export function calculateCva({asOf,scope,ccrTrades=[],cvaControls={},cvaCounterparties=[],cvaMaturity=[]},ccr) {
 const questions=[],sets=[],counterparties=[];
 const ask=(field,question,row=null)=>questions.push({field,question,row});
 if(scope!=='SOLO'||cvaControls.asOf!==asOf||cvaControls.scope!==scope||
    cvaControls.method!=='REDUCED_BA_CVA'||!present(cvaControls.perimeterEvidence)||!present(cvaControls.methodEvidence)) {
  ask('cvaControls','Confirm the reduced BA-CVA election and reconcile the complete standalone covered portfolio, including eligible overseas branches and both books.');
 }
 if(ccr.rwa===null)ask('ccr','Resolve the source SA-CCR netting-set exposures before calculating CVA.');
 for(const trade of ccrTrades){
  if(cvaMaturity.filter(row=>row.tradeId===trade.id).length!==1)
   ask('cvaMaturity','Supply one effective maturity decision and evidence record for this trade.',trade.id);
 }
 for(const row of cvaMaturity){
  if(!ccrTrades.some(trade=>trade.id===row.tradeId))
   ask('cvaMaturity','Link this maturity evidence to a covered trade.',row.tradeId);
 }
 const borrowers=new Set(ccr.workings.map(set=>set.borrowerId));
 for(const mapping of cvaCounterparties){
  if(ccr.rwa!==null&&!borrowers.has(mapping.borrowerId))
   ask('cvaCounterparty','Link this sector and issuer classification to a covered counterparty.',mapping.borrowerId);
 }
 for(const borrowerId of borrowers){
  const mapped=cvaCounterparties.filter(row=>row.borrowerId===borrowerId);
  const [mapping]=mapped;
  if(mapped.length!==1||!Object.hasOwn(weights,mapping.sector)||!['IG','HY','NR'].includes(mapping.issuerCreditQuality)||
     !present(mapping.issuerEvidence)||!present(mapping.sectorEvidence)){
   ask('cvaCounterparty','Supply a unique counterparty sector and approved issuer credit-quality classification with evidence.',borrowerId);
   continue;
  }
  if(present(mapping.applicability)&&mapping.applicability!=='IN_SCOPE'){
   ask('cvaApplicability','Exemption claimed: independent regulatory review and supported exclusion treatment required before calculation.',borrowerId);continue;
  }
  if(mapping.applicability==='IN_SCOPE'&&!present(mapping.applicabilityEvidence)){ask('cvaApplicability','Supply evidence of CVA applicability.',borrowerId);continue;}
  const classifications=new Set(ccr.workings.filter(x=>x.borrowerId===borrowerId).map(x=>x.counterpartyClassification).filter(Boolean));
  if(classifications.size>1||[...classifications].some(c=>['DOMESTIC_BANK','NBFC'].includes(c)&&mapping.sector!=='FINANCIAL'||c==='DOMESTIC_SOVEREIGN'&&!['SOVEREIGN','PUBLIC'].includes(mapping.sector))){
   ask('cvaCounterparty','Reconcile CVA sector to resolved SA-CCR counterparty classification.',borrowerId);continue;
  }
  const riskWeight=weights[mapping.sector][mapping.issuerCreditQuality==='IG'?0:1];
  let standalone=0;
  for(const set of ccr.workings.filter(row=>row.borrowerId===borrowerId)){
   if(!Number.isFinite(set.ead)||set.ead<0||!set.trades.length){ask('cvaExposure','Supply a resolved nonnegative SA-CCR exposure and reconciled trades.',set.setId);continue;}
   const maturityRows=[];
   for(const trade of set.trades){
    const decision=cvaMaturity.find(row=>row.tradeId===trade.id);
    if(decision?.floorTreatment==='EXCEPTION_CLAIMED'){
     ask('cvaFloorException','A maturity-floor exception requires independent clause-level eligibility review; this release does not grant the exception.',trade.id);continue;
    }
    if(!['FINAL_MATURITY_FALLBACK','CONTRACTUAL_CASHFLOW_WEIGHTED'].includes(decision?.method)||decision.floorTreatment!=='STANDARD_ONE_YEAR'||
       !present(decision.evidence)){
     ask('cvaMaturity','Supply evidenced contractual cash-flow maturity or justify the final-maturity fallback, and confirm the standard one-year floor applies.',trade.id);
     continue;
    }
    let years=trade.endYears;
    if(decision.method==='CONTRACTUAL_CASHFLOW_WEIGHTED'){
     let flows;try{flows=JSON.parse(decision.cashflowsJson);}catch{}
     if(!Array.isArray(flows)||!flows.length||flows.some(f=>!Number.isFinite(f.years)||f.years<=0||f.years>trade.endYears+1e-8||!Number.isFinite(f.amount)||f.amount<=0)){
      ask('cvaMaturity','Supply evidenced positive contractual cash-flow weights and payment times within final maturity.',trade.id);continue;
     }
     const total=flows.reduce((n,f)=>n+f.amount,0);
     years=flows.reduce((n,f)=>n+f.amount*f.years,0)/total;
     if(!Number.isFinite(total)||!Number.isFinite(years)){ask('cvaMaturity','Resolve cash-flow maturity numeric range.',trade.id);continue;}
    }
    maturityRows.push({id:trade.id,notional:Number(trade.notional),years,decision});
   }
   if(maturityRows.length!==set.trades.length)continue;
   const nominal=maturityRows.reduce((sum,row)=>sum+row.notional,0);
   const weighted=maturityRows.reduce((sum,row)=>sum+row.notional/nominal*row.years,0);
   const maturity=Math.max(1,weighted);
   const discountFactor=-Math.expm1(-.05*maturity)/(.05*maturity);
   const contribution=riskWeight*set.ead*maturity*discountFactor/1.4;
   if(!Number.isFinite(nominal)||nominal<=0||!Number.isFinite(weighted)||weighted<=0||!Number.isFinite(contribution)){
    ask('cvaCalculation','Resolve numeric overflow in netting-set maturity or exposure.',set.setId);
    continue;
   }
   standalone+=contribution;
   sets.push({setId:set.setId,borrowerId,ead:set.ead,maturityRows,weighted,maturity,discountFactor,contribution});
  }
  counterparties.push({borrowerId,riskWeight,standalone,mapping});
 }
 const correlation=.5,discountScalar=.65;
 const sum=counterparties.reduce((total,row)=>total+row.standalone,0);
 const systematic=(correlation*sum)**2;
 const idiosyncratic=(1-correlation**2)*counterparties.reduce((total,row)=>total+row.standalone**2,0);
 const capitalCharge=discountScalar*Math.sqrt(systematic+idiosyncratic);
 const rwa=capitalCharge*12.5;
 if(!Number.isFinite(rwa))ask('cvaCalculation','Resolve numeric overflow in portfolio CVA.');
 return {rule,questions,sets,counterparties,result:questions.length?null:
  {correlation,discountScalar,systematic,idiosyncratic,capitalCharge,multiplier:12.5,rwa}};
}
