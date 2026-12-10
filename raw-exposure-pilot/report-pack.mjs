import {assessRuleApplicability} from './regulatory-engine/rule-applicability.mjs';
import {calculateMarginReplay} from './regulatory-engine/margin-replay.mjs';
import {calculateMarginLookback} from './regulatory-engine/margin-lookback.mjs';
import {calculateCapitalLiquidity} from './regulatory-engine/capital-liquidity.mjs';
import {calculateLiquidityStress} from './regulatory-engine/liquidity-stress.mjs';
import {equityShock} from './regulatory-engine/equity-market.mjs';
import {calculateAnnexFx} from './regulatory-engine/fx-market-stress.mjs';
import {calculateAnnexIr} from './regulatory-engine/ir-market-stress.mjs';
import {calculateSingleNameShock} from './regulatory-engine/single-name-shock.mjs';
import {calculateRatingShock} from './regulatory-engine/rating-shock.mjs';
import {calculateCollateralShock} from './regulatory-engine/collateral-shock.mjs';
import {calculateNpaShock} from './regulatory-engine/npa-shock.mjs';
import {calculateIrrbb} from './irrbb.mjs';
import {buildCoverage} from './coverage-register.mjs';
import {runIntegrated} from './integrated.mjs';

export const reportVersion='2.0-pilot.32';
export const prompts={
 entity:'Legal entity, assessment scope and business profile',
 conclusion:'Management conclusion, capital target rationale and material uncertainties',
 risk:'Material risk inventory, Pillar 2 methodology and evidence',
 actions:'Management actions, triggers, owners and contingency plans',
 aggregation:'Aggregation policy, overlap and diversification rationale',
 validation:'Independent validation, testing, adoption and exceptions',
 use:'Board oversight, decision use and reporting cadence'
};
const has=x=>typeof x==='string'&&x.trim()!=='';
const total=(rows,fn)=>rows.reduce((s,x)=>s+fn(x),0);
const mapped=(id,label,value,source)=>({id,label,value:Number.isFinite(value)?value:null,status:Number.isFinite(value)?'Calculated':'Withheld',source});
const gap=(id,label,status,source)=>({id,label,status,source,value:null});

export function reportPack(input,narrative){
 const irrbb=calculateIrrbb(input);
 const r=runIntegrated(input),l=r.leverage, c=r.readiness.capital?r.capital:null;
 const f=r.working.forwards, i=r.working.irs;
 const eligibleCapital=r.working.eligibleCapital;
 const npaShock=calculateNpaShock(input,r);
 const collateralShock=calculateCollateralShock(input,r);
 const ratingShock=calculateRatingShock(input,r);
 const singleNameShock=calculateSingleNameShock(input,r);
 const annexFx=calculateAnnexFx(input,r);
 const annexIr=calculateAnnexIr(input,r,irrbb);
 const equity=equityShock(input,r);
 const {liquidityInput,...marginLookback}=(input.marginReplayControls||input.marginReplayTerms?.length||input.marginReplayFactors?.length?calculateMarginReplay(input,r):calculateMarginLookback(input,r));
 const liquidity=marginLookback.active&&!marginLookback.ready?{active:true,ready:false,questions:[],scenarios:[]}:calculateLiquidityStress(liquidityInput??input);
 const capitalLiquidity=calculateCapitalLiquidity(input,r,liquidity);
 const line=(id,label,value,source)=>mapped(id,label,value,source);
 const cash=i.cashAsset??0;
 const df18=(id,label,value,source)=>line('DF-18 '+id,label,l?value:null,source);
 const pfe=(i.ccr?.set?.pfe??i.ccr?.working[0]?.pfe??0)+total(f.details??[],x=>x.row.pfe);
 const rc=l?l.derivativeExposure-pfe:null;
 const gross=l?total(l.obs,x=>x.undrawn):null;
 const lines=[
  line('DF-2 b(i)','Loan and commitment standardised capital charge',r.creditRwa===null?null:r.creditRwa*.09,'Credit facility workings; scoped loan component'),
  line('DF-2 c(i)','Trading interest rate capital charge',c?((f.market?.rwa??i.market?.rwa??0)/12.5):null,'Treasury duration ladder'),
  line('DF-2 c(ii)','Foreign exchange capital charge',c?r.fx.charge:null,'Currency positions and approved NOOP limit'),
  ...(r.details.workings.some(x=>x.npa)?[line('DF-3 NPA bridge','Scoped funded NPA RWA',r.creditRwa===null?null:total(r.details.workings.filter(x=>x.npa),x=>x.after),'Funded NPA exposure, borrower provision ratio and facility workings')]:[]),
  line('DF-2 d','Operational capital charge',c?.opCharge,'Finance gross-income and BIA workings'),
  line('DF-2 e','Pilot total capital ratio (%)',c?.ratio,'Capital workings; pilot scope'),
  gap('DF-2 e scope','Consolidated group and significant subsidiary ratio applicability','Bank evidence required','Provide consolidation perimeter and subsidiary applicability.'),
  gap('DF-2 b(ii)','Securitisation','Scope or engine coverage required','Confirm applicability and calculate any applicable exposure.'),
  line('DF-2 c(iii)','Scoped trading equity capital charge',r.working.equity.active?r.working.equity.charge:null,'Trading equity inventory and Table 39'),
  line('DF-7 b(i)','Trading interest rate capital charge',c?.totalRwa>0?(f.market?.rwa??i.market?.rwa??0)/12.5:null,'Treasury duration ladder'),
  line('DF-7 b(iii)','Trading foreign exchange capital charge',c?r.fx.charge:null,'FX NOOP working'),
  gap('DF-7 a','Trading book policy','Bank evidence required','Supply market risk policies and confirm the complete equity position scope.'),
  line('DF-7 b(ii)','Scoped equity position risk charge',r.working.equity.active?r.working.equity.charge:null,'Trading equity inventory and Table 39'),
  gap('DF-8 a','Operational risk qualitative disclosure','Bank evidence required','Supply governance, policies, measurements and mitigation.'),
  ...(irrbb.active?[
   gap('DF-9 a','Banking-book rate risk qualitative disclosures','Bank evidence required','Provide policies, risk measurement cadence, behavioural treatment and production validation. Pilot assumptions appear in Section D.'),
   ...((irrbb.ready?irrbb.results:[]).flatMap(x=>[
    line('DF-9 b '+x.currency+' up ΔEVE','Up shock: change in EVE (local currency crore)',x.up.deltaEve,'Banking book, matching currency curve and discounted cash-flow workings'),
    line('DF-9 b '+x.currency+' down ΔEVE','Down shock: change in EVE (local currency crore)',x.down.deltaEve,'Banking book and matched curve'),
    line('DF-9 b '+x.currency+' up ΔNII','Up shock: change in 12-month NII (local currency crore)',x.up.deltaNii,'First-year repricing and accrual workings'),
    line('DF-9 b '+x.currency+' down ΔNII','Down shock: change in 12-month NII (local currency crore)',x.down.deltaNii,'First-year repricing and accrual workings')
   ])),
   ...(!irrbb.ready?[gap('DF-9 b','Banking-book earnings and economic value sensitivity','Withheld','Resolve IRRBB evidence questions.')]:[])
  ]:[gap('DF-9','Banking-book interest-rate risk','Bank evidence required','Load the IRRBB scope and provide EVE and earnings sensitivities with supporting assumptions.')]),
  line('DF-10 b(1)','Gross positive derivative fair value',c?(i.ccr?.set?.grossRc??i.ccr?.working[0]?.rc??0)+total(f.details??[],x=>x.row.rc):null,'IRS set and FX forward trade workings'),
  line('DF-10 b(2)','Recognised netting benefit',c?(i.ccr?.set?i.ccr.set.grossRc-i.ccr.set.rc:0):null,'IRS set gross-to-recognised RC bridge'),
  line('DF-10 b(3)','Netted current exposure before collateral',c?(i.ccr?.set?.rc??i.ccr?.working[0]?.rc??0)+total(f.details??[],x=>x.row.rc):null,'IRS set and FX forward RC'),
  line('DF-10 b(4)','Cash collateral held',c?cash:null,'Margin statements and set workings'),
  line('DF-10 b(5)','Current credit exposure after collateral',c?(i.ccr?.set?.rc??i.ccr?.working[0]?.rc??0)+total(f.details??[],x=>x.row.rc)-cash:null,'Net replacement cost less eligible cash'),
  line('DF-10 b(6)','CEM exposure after collateral and incurred CVA',c?(i.ccr?.set?.eadDefault??i.ccr?.working[0]?.eadDefault??0)+total(f.details??[],x=>x.row.eadDefault):null,'CCR default EAD workings'),
  gap('DF-10 a–c balance','CCR qualitative, product breakdown and hedge disclosures','Bank evidence or engine coverage required','Supply policies, wrong-way risk and applicable remaining disclosures.'),
  line('DF-11 1','Qualifying common share capital',c?(eligibleCapital.ready?total(eligibleCapital.working.filter(x=>x.kind==='COMMON_EQUITY'),x=>x.recognised):total(r.working.capital.filter(x=>x.category==='COMMON_EQUITY'),x=>Number(x.amount))):null,'Capital source register'),
  line('DF-11 8','Goodwill net of related tax liability',c?(eligibleCapital.ready?total(eligibleCapital.working.filter(x=>x.kind==='GOODWILL'),x=>x.recognised):total(r.working.capital.filter(x=>x.category==='GOODWILL'),x=>Number(x.amount))):null,'Capital source register'),
  ...(eligibleCapital.active?[
   line('DF-11 29','CET1',c?.cet1,'Eligible capital register'),
   line('DF-11 44','AT1',c?.at1,'Eligible capital register'),
   line('DF-11 45','Tier 1',c?.tier1,'CET1 plus AT1'),
   line('DF-11 58','Tier 2',c?.tier2,'Tier 2 debt and capped provisions'),
   line('DF-11 59','Total capital',c?.totalCapital,'Tier 1 plus Tier 2'),
   line('DF-11 61','CET1 ratio (%)',c?r.details.conservation.ratios.cet1:null,'CET1 / total RWA'),
   line('DF-11 62','Tier 1 ratio (%)',c?r.details.conservation.ratios.tier1:null,'Tier 1 / total RWA'),
   line('DF-11 63','Total capital ratio (%)',c?.ratio,'Total capital / total RWA')
  ]:[]),
  gap('DF-11 remaining','Remaining capital composition and reserve disaggregation','Bank evidence or engine coverage required','Map capital ledger and reserves to the remaining template rows.'),
  gap('DF-17 1–7','Published assets and regulatory reconciliation','Bank evidence required','Supply published consolidated assets and reconciling adjustments; pilot GL is a control only.'),
  line('DF-17 8','Pilot leverage exposure',l?.denominator,'DF-18 row 21; confirm regulatory scope'),
  df18(1,'On-balance-sheet items excluding derivatives and SFTs',l&&l.onBalance+l.deductedAsset+l.postedReceivable,'Finance GL and leverage bridge'),
  df18(2,'Tier 1 asset deductions',l&&-l.deductedAsset,'Tier 1 deductions removed from on-balance-sheet exposure'),
  df18(3,'On-balance-sheet exposure',l&&l.onBalance+l.postedReceivable,'Rows 1 and 2'),
  df18(4,'Derivative replacement cost after eligible VM',rc,'Derivative leverage less PFE'),
  df18(5,'Derivative PFE',pfe,'Trade and set add-on workings'),
  df18(7,'Eligible posted cash VM receivable deduction',l&&-l.postedDeduction,'Margin ledger and leverage bridge'),
  df18(11,'Scoped derivative exposure net of posted VM',l&&l.derivativeExposure-l.postedDeduction,'Pilot rows 4, 5 and 7'),
  df18(17,'Gross off-balance-sheet notional',gross,'Undrawn commitments'),
  df18(18,'Credit conversion adjustment',l&&l.obsExposure-gross,'Leverage CCF working'),
  df18(19,'Converted off-balance-sheet exposure',l?.obsExposure,'Rows 17 and 18'),
  df18(20,'Tier 1 capital',l?.tier1,'Eligible capital register'),
  df18(21,'Total pilot leverage exposure',l?.denominator,'Scoped rows 3, 11 and 19'),
  df18(22,'Pilot leverage ratio (%)',l?.ratio,'Tier 1 divided by leverage exposure'),
  gap('DF-18 remaining','Other derivative rows and SFTs','Bank scope evidence required','Confirm applicable items and provide validated calculations where needed.'),
  gap('DF-1, DF-3–6, DF-12–16','Other Annex III tables and reconciliation','Bank evidence or engine coverage required','Assess each applicable table, including CRM disclosure breakdowns and regulatory capital reconciliation.')
 ];
 const sections=[
  ['Executive summary','conclusion'],['Background','entity'],
  ['Summary of current and projected financial and capital positions',null],
  ['Capital adequacy','risk'],['Key sensitivities and future scenarios','actions'],
  ['Aggregation and diversification','aggregation'],['Testing and adoption of the ICAAP','validation'],
  ['Use of the ICAAP within a bank','use']
 ].map(([title,key])=>({title,key,text:key?narrative[key]??'':''}));
 const calculationReady=r.readiness.disclosure&&(!irrbb.active||irrbb.ready)&&(!eligibleCapital.active||eligibleCapital.ready)&&(!npaShock.active||npaShock.ready)&&(!collateralShock.active||collateralShock.ready)&&(!ratingShock.active||ratingShock.ready)&&(!singleNameShock.active||singleNameShock.ready)&&(!annexFx.active||annexFx.ready)&&(!annexIr.active||annexIr.ready)&&(!equity.active||equity.ready)&&(!liquidity.active||liquidity.ready)&&(!capitalLiquidity.active||capitalLiquidity.ready);
 return {version:reportVersion,asOf:input.asOf,rulebook:r.details.rulebook,sections,lines,irrbb,eligibleCapital,npaShock,collateralShock,ratingShock,singleNameShock,annexFx,annexIr,equity,liquidity,capitalLiquidity,marginLookback,
  coverage:buildCoverage(sections,lines,calculationReady,r.details.rulebook),
  missing:Object.keys(prompts).filter(k=>!has(narrative[k])),questions:[...r.questions,...irrbb.questions,...npaShock.questions,...collateralShock.questions,...ratingShock.questions,...singleNameShock.questions,...annexFx.questions,...annexIr.questions,...equity.questions,...liquidity.questions,...capitalLiquidity.questions,...marginLookback.questions],
  regulatoryApplicability:assessRuleApplicability(input,r),
  marketConversion:{
   ir:{rwa:f.market?.rwa??i.market?.rwa??null,multiplier:12.5,reference:'¶185 and ¶212 Table 45'},
   fx:{pilotRwa:r.fx.rwa,charge:r.fx.charge,table45Rwa:Number.isFinite(r.fx.charge)?12.5*r.fx.charge:null,
    reference:'Pilot retains ¶199 specific 100% FX risk weight. Confirm interpretation with ¶185 and ¶212 Table 45 before regulatory reliance.'}
  },
  calculationReady,regulatoryStatus:'Draft − regulatory coverage and Board approval pending',
  metrics:{tier1:c?.tier1??c?.cet1??null,totalCapital:c?.totalCapital??c?.cet1??null,cet1:c?.cet1??null,rwa:c?.totalRwa??null,capitalRatio:c?.ratio??null,leverageRatio:l?.ratio??null},
  projections:r.stress.map(p=>({year:p.year,capitalStack:p.capitalStack,baseRwa:p.baseRwa??p.rwa,stressRwa:p.rwa,baseCapital:p.baseCapital,stressCapital:p.stressedCapital,baseRatio:p.baseRatio,stressRatio:p.stressedRatio})),
  assumptions:{plan:input.plan,irs:input.irsScenario,fx:input.fxScenario},workings:r};
}

export async function digest(value){
 const bytes=new TextEncoder().encode(JSON.stringify(value));
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
}
export function newReview(){return {version:reportVersion,status:'Draft',submissions:[],events:[]};}
const event=(state,action,role,comment,hash)=>({...state,events:[...state.events,{action,role,comment,hash,at:new Date().toISOString()}]});
export async function submitReview(state,role,{input,narrative,sourceFiles,changes},comment){
 if(role!=='Maker'||!['Draft','Returned'].includes(state.status)||!has(comment))throw Error('The Maker must supply a submission comment on a draft or returned revision.');
 const snapshot=structuredClone({input,narrative,sourceFiles,changes});
 const pack=reportPack(snapshot.input,snapshot.narrative);
 if(!pack.calculationReady||pack.missing.length)throw Error('Resolve calculation questions and complete the Section D narrative before submitting the pilot pack.');
 const payload={snapshot,pack},hash=await digest(payload);
 return event({...state,status:'Submitted',submissions:[...state.submissions,{payload,hash}]},'Submit',role,comment,hash);
}
export async function verifySubmission(submission){
 if(!submission||await digest(submission.payload)!==submission.hash)throw Error('The saved snapshot failed its integrity check.');
 const {snapshot,pack}=submission.payload;
 const reproduced=reportPack(snapshot.input,snapshot.narrative);
 if(JSON.stringify(reproduced)!==JSON.stringify(pack))throw Error('The saved report differs from the reproduced workings.');
 return reproduced;
}
export async function decideReview(state,role,decision,comment){
 if(role!=='Approver'||state.status!=='Submitted'||!['Return','Approve'].includes(decision)||!has(comment))
  throw Error('The Approver must supply a review comment and select Return or Approve on the submitted revision.');
 const current=state.submissions.at(-1);
 await verifySubmission(current);
 return event({...state,status:decision==='Approve'?'Approved pilot snapshot':'Returned'},decision,role,comment,current.hash);
}
