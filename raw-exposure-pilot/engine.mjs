import {npaFields,specialNpaFields,npaGroups,evaluateNpa} from './regulatory-engine/npa.mjs';
import {derivativeFields,ccrMarket} from './ccr.mjs';
import {fxFields,fxMarket} from './fx.mjs';
import {capitalConservation} from './capital-buffer.mjs';
export const version='2.0-pilot.17';
export const rulebook='RBI/DOR/2025-26/151, supplied edition updated 2026-10-07';
export const fields={
 facilities:['id','borrower','class','status','drawn','undrawn','commitment','commitmentEvidence','ratingStatus','rating','ratingEvidence','wasRated','systemExposure','bankExposure','aggregateBasisConfirmed','sanctionDate','sanctionAmount','propertyValue','mortgageQualified','classEvidence','reitOverseasBranch','reitCapitalMarket','guaranteeId',...npaFields,...specialNpaFields],
 guarantees:['id','facilityId','provider','amount','eligible','sameCurrency','matchedMaturity','proportional','evidence'],
 treasury:fxFields,
 derivatives:derivativeFields,
 finance:['paidUp','eligibleReserves','deductions','income1','income2','income3','expense1','expense2','expense3','provision1','provision2','provision3','excluded1','excluded2','excluded3','treasuryScope','derivativeScope','derivativeScopeEvidence','fxPerimeterConfirmed','fxNoopLimit','fxLimitEvidence','otherCapitalScope','scopeEvidence'],
 plan:['approval','defaultRate','baseLgd','guaranteeRecovery','weakRecovery','rwaGrowth','profit','distribution','years','existingNpaApproval']
};
const present=x=>x!==null&&x!==undefined&&String(x).trim()!=='';
const number=x=>present(x)&&Number.isFinite(Number(x))?Number(x):NaN;
const money=x=>Number.isFinite(number(x))&&number(x)>=0;
const pct=x=>money(x)&&number(x)<=100;
const norm=x=>String(x??'').trim().toUpperCase();
const yesNo=x=>['YES','NO'].includes(norm(x));
const yes=x=>norm(x)==='YES';
const validDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(x??'')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const ratings={AAA:20,AA:30,'AA+':30,'AA-':30,A:50,'A+':50,'A-':50,BBB:100,'BBB+':100,'BBB-':100,BB:150,'BB+':150,'BB-':150,B:150,'B+':150,'B-':150,CCC:150,CC:150,C:150,D:150};
const ccf={none:0,certain:100,direct:100,performance:50,trade:20,short:20,long:50};
export function calculate(snapshot, integratedCash=false){
 const issues=[], workings=[], summaries=[];
 const rules=(id,field,question,kind='Rule evidence',blocking=true)=>issues.push({id,field,question,kind,blocking});
 const {facilities=[],guarantees=[],finance={},plan={},controls={},asOf}=snapshot;
 if(!validDate(asOf)||asOf!=='2026-10-07')rules('Assessment','asOf','Select 2026-10-07. This pilot is pinned to the supplied edition on that date; other dates require a verified rule set.');
 if(!facilities.length)rules('Reconciliation','facilities','Upload facility records.');
 for(const key of ['drawn','undrawn','guaranteeAmount']){
  const actual=key==='guaranteeAmount'?guarantees.reduce((s,r)=>s+number(r.amount),0):facilities.reduce((s,r)=>s+number(r[key]),0);
  summaries.push({key,actual,expected:number(controls[key])});
  if(!money(controls[key])||!Number.isFinite(actual)||Math.abs(actual-number(controls[key]))>0.000001)rules('Reconciliation',key,'Provide the independent source total in ₹ crore and resolve the difference.');
 }
 for(const [kind,list] of [['Facility',facilities],['Guarantee',guarantees]]){
  const seen=new Set();for(const x of list){if(!present(x.id)||seen.has(x.id))rules(kind,'id','Provide unique, non-blank source record IDs.');seen.add(x.id);}
 }
 for(const g of guarantees)if(!facilities.some(f=>f.id===g.facilityId&&f.guaranteeId===g.id))rules(g.id,'facilityId','Link the guarantee to exactly one matching facility; shared or unallocated cover is outside scope.');
 const npaTotals=npaGroups(facilities);
 for(const f of facilities){
  const id=f.id||'Facility';const ask=(key,q)=>rules(id,key,q);
  const before=issues.length;
  if(!present(f.borrower))ask('borrower','Identify the borrower.');
  if(!['PERFORMING','NPA'].includes(norm(f.status)))ask('status','Confirm performing or NPA status. Resolve other classifications before calculation.');
  for(const key of ['drawn','undrawn'])if(!money(f[key]))ask(key,'Supply the source balance in ₹ crore; enter zero explicitly if absent.');
  if(!Object.hasOwn(ccf,f.commitment)||(number(f.undrawn)>0&&f.commitment==='none'))ask('commitment','Identify the contractual commitment type, including remaining drawable amount and original maturity where applicable.');
  if(number(f.undrawn)>0&&!present(f.commitmentEvidence))ask('commitmentEvidence','Document contractual category, original maturity and actual drawable amount. For cash credit/overdraft, confirm any large working-capital rule before selecting a category.');
  if(norm(f.status)==='NPA'){
   if(present(f.npaCollateralId)&&facilities.filter(x=>x.npaCollateralId===f.npaCollateralId).length!==1)
    ask('npaCollateralId','Allocate the physical collateral ID exclusively to one NPA facility.');
   const npa=evaluateNpa(integratedCash?f:{...f,cashEvidence:undefined},npaTotals.get(f.borrower),ask,asOf);
   const blocked=issues.length>before,rwa=blocked?null:npa.riskExposure*npa.rw/100;
   workings.push({id,borrower:f.borrower,ead:blocked?null:npa.ead,rw:blocked?null:npa.rw,ccf:0,cashCover:blocked?0:npa.cashCover,covered:0,guarantorRW:0,reference:npa.reference,
    steps:['Gross exposure, provisions and partial write-offs: '+npa.gross+', '+npa.specific+', '+npa.writeOff,
     'Provision ratio '+npa.provisionPct+'% on denominator '+npa.provisionBasis+' crore',
     'Eligible cash relief '+npa.cashCover+' crore; special collateral value '+npa.specialValue+' crore; special 100% treatment applied: '+npa.specialApplied],
    inputs:f,before:blocked?null:npa.ead*npa.rw/100,after:rwa,blocked,npa:blocked?null:npa});
   continue;
  }
  let rw,ltv,ref,steps=[];
  const cls=norm(f.class),a=number(f.systemExposure),b=number(f.bankExposure);
  if(cls==='NBFC'||cls==='CORPORATE'){
   ref='¶47 and Table 9.1';
   const status=norm(f.ratingStatus);
   if(status==='RATED'){rw=ratings[norm(f.rating)];if(!present(f.ratingEvidence))ask('ratingEvidence','Provide rating agency, rating reference/date and confirmation of long-term claim applicability.');if(rw===undefined)ask('rating','Supply an applicable recognised long-term rating. Confirm its recognised agency and applicability to this claim.');}
   else if(status==='UNRATED'){
    const historical=norm(f.wasRated);
    if(!['YES','NO','UNKNOWN'].includes(historical))ask('wasRated','Was the borrower rated earlier and subsequently became unrated? Record Yes, No or Unknown.');
    if(!money(f.systemExposure)||!money(f.bankExposure)||!yes(f.aggregateBasisConfirmed))ask('systemExposure','Supply the banking-system aggregate and own-bank exposure on a comparable date and basis. Confirm comparability.');
    else if(a<b||b<number(f.drawn))ask('systemExposure','Reconcile amounts: banking-system aggregate ≥ bank aggregate ≥ facility drawn balance on the stated basis.');
    if(a>200)rw=150;
    else if(a>100&&historical==='YES')rw=150;
    else if(a>100&&historical!=='NO')ask('wasRated','Confirm rating history: between ₹100 crore and ₹200 crore it changes the risk weight.');
    else rw=100;
    steps.push('Banking-system aggregate '+a+'; own-bank aggregate '+b+'; previously rated then unrated: '+historical);
   }else ask('ratingStatus','Is the claim rated, genuinely unrated, or is the rating missing from the extract? Resolve a missing rating before calculating.');
  }else if(cls==='CIC'){rw=100;ref='¶47, CIC treatment';}
  else if(cls==='CENTRAL_GOVT'){rw=0;ref='¶31';}
  else if(['CRE','CRE_RH','REIT'].includes(cls)){
   ref=cls==='REIT'?'¶61A–61B; Concentration Risk Management cross-reference ¶95A':'¶60–61';
   if(!present(f.classEvidence))ask('classEvidence','Supply approved classification evidence under the applicable RBI definition. A property lien alone does not establish CRE class.');
   if(cls==='REIT'){
    if(!yesNo(f.reitOverseasBranch))ask('reitOverseasBranch','Confirm whether the lending was undertaken by an overseas branch of an Indian bank.');
    else if(yes(f.reitOverseasBranch))rw=150;
    else if(!yesNo(f.reitCapitalMarket))ask('reitCapitalMarket','Confirm capital market classification against the applicable Concentration Risk Management directions.');
    else rw=yes(f.reitCapitalMarket)?125:100;
   }else rw=cls==='CRE_RH'?75:100;
  }
  else if(cls==='HOUSING'){
   if(!validDate(f.sanctionDate)||f.sanctionDate>asOf)ask('sanctionDate','Provide original sanction date on or before the assessment date.');
   if(!yes(f.mortgageQualified))ask('mortgageQualified','Confirm performing, qualifying individual residential mortgage, including occupancy/rental and exclusion of third dwelling onward.');
   if(!money(f.propertyValue)||!number(f.propertyValue))ask('propertyValue','Supply approved realisable mortgage property value.');
   else ltv=100*number(f.drawn)/number(f.propertyValue);
   if(number(f.undrawn)!==0)ask('undrawn','Undrawn housing commitments are outside this pilot.');
   if(f.sanctionDate>='2020-10-16'&&f.sanctionDate<='2023-03-31'){
    ref='¶56 / Table 13';rw=ltv<=80?35:ltv<=90?50:undefined;
   }else{
    const old=f.sanctionDate<'2017-06-07',m=number(f.sanctionAmount);ref=old?'¶55 / Table 11':'¶55 / Table 12';
    if(!money(f.sanctionAmount)||!m)ask('sanctionAmount','Provide the sanctioned loan amount for the amount band.');
    else if(m<=0.30)rw=ltv<=80?35:ltv<=90?50:undefined;
    else if(m<=0.75)rw=ltv<=(old?75:80)?35:old&&ltv<=80?50:undefined;
    else rw=ltv<=75?(old?75:50):undefined;
   }
   steps.push('LTV = full outstanding ÷ realisable value × 100 = '+ltv+'%');
   if(rw===undefined)ask('propertyValue','Preferential mortgage band unavailable. Review LTV and applicable alternative treatment under ¶57; this pilot does not assign it automatically.');
  }else ask('class','Choose a supported domestic asset class. Unsupported classes must remain visible.');
  let cover=0,guarantorRW=0;
  const cash=integratedCash&&f.cashEvidence&&!f.guaranteeId?f.cashEvidence:null;
  if(present(f.guaranteeId)){
   const g=guarantees.find(x=>x.id===f.guaranteeId&&x.facilityId===f.id);
   if(!g||!money(g.amount)||!yesNo(g.eligible)||!present(g.evidence))ask('guaranteeId','Link the protection record and supply the documented eligibility decision and evidence.');
   else if(yes(g.eligible)){
    if(!['CENTRAL_GOVT','STATE_GOVT'].includes(norm(g.provider))||![g.sameCurrency,g.matchedMaturity,g.proportional].every(yes)||number(f.undrawn)!==0)ask('guaranteeId','This CRM pilot supports direct, matched-currency and matched-maturity, proportional government guarantees only on drawn claims. Review other treatments separately.');
    else{cover=Math.min(number(g.amount),number(f.drawn));guarantorRW=norm(g.provider)==='CENTRAL_GOVT'?0:20;steps.push('¶31–32; ¶156, ¶167–169: sovereign substitution, evidence '+g.evidence);}
   }else steps.push('No protection recognised; decision evidence: '+g.evidence);
  }
  const ead=number(f.drawn)+number(f.undrawn)*ccf[f.commitment]/100;
  const cashCover=cash?cash.recognised:0;
  if(cash)steps.push('¶160–162: same-currency cash collateral reduces risk-based exposure by '+cashCover+' crore. Evidence: '+cash.evidence);
  const covered=guarantorRW<rw?cover:0;
  const result={id,borrower:f.borrower,ead,ltv,rw,ccf:ccf[f.commitment],cashCover,covered,guarantorRW,reference:ref,steps,inputs:f,before:ead*rw/100,after:(ead-covered-cashCover)*rw/100+covered*guarantorRW/100,blocked:issues.length>before};
  workings.push(result);
 }
 const creditInputsReady=issues.length===0;
 for(const key of ['paidUp','eligibleReserves','deductions','expense1','expense2','expense3','provision1','provision2','provision3'])if(!money(finance[key]))rules('Finance',key,'Provide the finance source line in ₹ crore.');
 for(const key of ['income1','income2','income3','excluded1','excluded2','excluded3'])if(!Number.isFinite(number(finance[key])))rules('Finance',key,'Provide the annual net profit or signed total of specified exclusions, as labelled.', 'Finance classification');
 if(norm(finance.otherCapitalScope)!=='NONE'||!present(finance.scopeEvidence))rules('Scope','scopeEvidence','Document the eligible CET1-only capital perimeter. AT1/Tier 2 and complex deductions are outside this pilot.');
 const market=fxMarket({rows:snapshot.treasury||[],finance,controls,asOf});
 issues.push(...market.issues);
 const ccr=ccrMarket({asOf,rows:snapshot.derivatives||[],facilities,finance,controls});
 issues.push(...ccr.issues);
 if((snapshot.derivatives||[]).length)rules('Scope','scopeEvidence','OTC default-risk and CVA workings can be calculated in scope. Trading-book interest-rate/derivative FX charges and other applicable treasury treatments are not covered by this pilot; aggregate RWA and approval are blocked.');

 const gi=[1,2,3].map(i=>number(finance['income'+i])+number(finance['expense'+i])+number(finance['provision'+i])-number(finance['excluded'+i]));
 const positive=gi.filter(x=>x>0);
 if(!positive.length)rules('Finance','income1','No positive gross-income years. Obtain approved treatment; no BIA result is produced.');
 const opCharge=positive.length?.15*positive.reduce((s,x)=>s+x,0)/positive.length:NaN;
 const cet1=number(finance.paidUp)+number(finance.eligibleReserves)-number(finance.deductions);
 const creditReady=creditInputsReady;
 const creditRwa=creditReady?workings.reduce((s,x)=>s+x.after,0):null;
 // RBI 151MD ¶219 converts the BIA capital charge to notional RWA.
 const opRwa=opCharge*12.5;
 const totalRwa=creditReady&&!issues.length?creditRwa+opRwa+market.rwa:null;
 if(totalRwa===0)rules('Finance','income1','Total RWA must be positive for capital ratios.');
 if(!present(plan.approval))rules('Plan','approval','Provide approval reference for the scenario and business plan.','Assumption');
 for(const key of ['defaultRate','baseLgd','guaranteeRecovery','weakRecovery','distribution'])if(!pct(plan[key]))rules('Plan',key,'Enter a percentage from 0 to 100.','Assumption');
 if(number(plan.weakRecovery)>number(plan.guaranteeRecovery))rules('Plan','weakRecovery','Weak recovery cannot exceed baseline recovery.','Assumption');
 if(!Number.isFinite(number(plan.rwaGrowth))||number(plan.rwaGrowth)<=-100||number(plan.rwaGrowth)>100)rules('Plan','rwaGrowth','Enter annual growth above −100% and at most 100%.','Assumption');
 if(!Number.isFinite(number(plan.profit)))rules('Plan','profit','Enter annual after-tax profit in ₹ crore before these stress losses.','Assumption');
 if(![1,2,3].includes(number(plan.years)))rules('Plan','years','Select a 1, 2 or 3 year horizon.','Assumption');
 const npaRwa=workings.reduce((a,w)=>a+(w.npa?w.after:0),0);
 if(npaTotals.size&&!present(plan.existingNpaApproval))rules('Plan','existingNpaApproval','Supply approval for holding existing NPA balances, provisions and NPA RWA fixed. Incremental defaults apply only to performing exposures.','Assumption');
 const risk=[];
 if(creditReady&&!issues.some(x=>x.id==='Plan'))for(const w of workings){
  if(w.npa)continue;
  const defaulted=w.ead*number(plan.defaultRate)/100;
  const loss=defaulted*number(plan.baseLgd)/100;
  const coveredDefault=w.ead?defaulted*w.covered/w.ead:0;
  const cashRecovery=w.ead?defaulted*w.cashCover/w.ead:0;
  const baseLoss=Math.max(0,loss-cashRecovery-coveredDefault*number(plan.guaranteeRecovery)/100);
  const weakLoss=Math.max(0,loss-cashRecovery-coveredDefault*number(plan.weakRecovery)/100);
  risk.push({id:w.id,defaulted,coveredDefault,cashRecovery,unmitigatedLoss:loss,baseLoss,weakLoss,residual:weakLoss-baseLoss});
 }
 const loss=risk.reduce((s,x)=>s+x.weakLoss,0), addOn=risk.reduce((s,x)=>s+x.residual,0);
 const reverse=totalRwa>0&&risk.length?{threshold:9, openingHeadroom:cet1-.09*totalRwa, stressLossAtScenario:loss, lossCapacity:Math.max(0,cet1-.09*totalRwa), scenarioMultiple:loss>0?Math.max(0,cet1-.09*totalRwa)/loss:null}:null;
 const projections=[];let a=cet1,b=cet1;
 if(!issues.length&&totalRwa>0)for(let year=1;year<=number(plan.years);year++){
  const growth=(1+number(plan.rwaGrowth)/100)**year;
  const profit=number(plan.profit),dividends=Math.max(0,profit)*number(plan.distribution)/100;
  const projectedCreditRwa=(creditRwa-npaRwa)*growth+npaRwa;
  const rwa=projectedCreditRwa+opRwa+market.rwa;
  a+=profit-dividends;
  b+=profit-dividends-loss*growth;
  projections.push({year,growth,projectedCreditRwa,profit,dividends,stressLoss:loss*growth,rwa,baseCapital:a,stressedCapital:b,baseRatio:a/rwa*100,stressedRatio:b/rwa*100,standaloneResidual:addOn*growth,netResidualInStress:0,stressedHeadroomAt9:b-rwa*.09,baseConservation:capitalConservation(rwa,a),stressConservation:capitalConservation(rwa,b)});
 }
 return {version,rulebook,issues,summaries,workings,creditRwa,market,ccr,finance:{cet1,gi,positive,opCharge,opRwa,totalRwa,minimumCapital:totalRwa===null?null:totalRwa*.09,ratio:totalRwa>0?100*cet1/totalRwa:null},risk,addOn,reverse,projections,conservation:capitalConservation(totalRwa,cet1),complete:issues.length===0};
}
