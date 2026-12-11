// Arithmetic only: callers must establish regulatory eligibility and deduction amounts.
export function applyCorrespondingDeductions(capital, deductions){
 const tiers=['CET1','AT1','TIER2'];
 for(const tier of tiers){
  if(!Number.isFinite(capital[tier])||!Number.isFinite(deductions[tier])||deductions[tier]<0||(tier!=='CET1'&&capital[tier]<0))throw new Error('Invalid capital or deduction: '+tier);
 }
 const remaining={...capital},working=[];
 let carry=0;
 for(const tier of ['TIER2','AT1','CET1']){
  const requested=deductions[tier]+carry;
  const applied=tier==='CET1'?requested:Math.min(remaining[tier],requested);
  remaining[tier]-=applied;
  carry=requested-applied;
  working.push({tier,opening:capital[tier],directDeduction:deductions[tier],requested,applied,shortfall:carry,closing:remaining[tier]});
 }
 return {remaining,working,tier1:remaining.CET1+remaining.AT1,total:tiers.reduce((s,t)=>s+remaining[t],0)};
}

 // Reconciliation helper only; no regulatory threshold or eligibility determination.
 export function reconcileHoldingDeductions(holdings, decisions){
 const ids=new Set(),deductions={CET1:0,AT1:0,TIER2:0},working=[];
 for(const h of holdings){
  if(!h.id||ids.has(h.id)||!Object.hasOwn(deductions,h.tier)||!Number.isFinite(h.carryingValue)||h.carryingValue<0)throw new Error('Invalid holding');
  ids.add(h.id);
  const matches=decisions.filter(d=>d.holdingId===h.id);
  if(matches.length!==1)throw new Error('Unique deduction decision required: '+h.id);
  const d=matches[0];
  if(d.tier!==h.tier||!Number.isFinite(d.amount)||d.amount<0||d.amount>h.carryingValue||typeof d.evidence!=='string'||!d.evidence.trim())throw new Error('Invalid deduction decision: '+h.id);
  deductions[h.tier]+=d.amount;
  working.push({holdingId:h.id,tier:h.tier,carryingValue:h.carryingValue,deduction:d.amount,residual:h.carryingValue-d.amount,evidence:d.evidence});
 }
 if(decisions.some(d=>!ids.has(d.holdingId)))throw new Error('Orphan deduction decision');
 return {deductions,working};
 }

 // Preview reconciliation: downstream amounts must be independently calculated under the applicable book rules.
 export function reconcileResidualCoverage(working,holdings,allocations){
 const seen=new Set(),rows=[];
 if(new Set(holdings.map(h=>h.id)).size!==holdings.length||working.length!==holdings.length)throw Error('Incomplete or duplicate holdings coverage');
 for(const w of working){
  const h=holdings.find(x=>x.id===w.holdingId);
  if(!h||!['BANKING','HFT'].includes(h.book)||seen.has(w.holdingId)||!Number.isFinite(w.residual)||w.residual<0)throw Error('Invalid residual holding');
  seen.add(w.holdingId);
  const a=allocations.filter(x=>x.holdingId===w.holdingId);
  if(w.residual===0&&a.length===0)continue;
  if(a.length!==1||a[0].book!==h.book||!Number.isFinite(a[0].exposure)||Math.abs(a[0].exposure-w.residual)>1e-8||!Number.isFinite(a[0].rwa)||a[0].rwa<0||(w.residual===0&&a[0].rwa!==0)||typeof a[0].evidence!=='string'||!a[0].evidence.trim())throw Error('Unreconciled residual exposure: '+w.holdingId);
  rows.push(a[0]);
 }
 if(holdings.some(x=>!seen.has(x.id))||allocations.some(x=>!seen.has(x.holdingId)))throw Error('Orphan residual allocation');
 return {rows,creditRwa:rows.filter(x=>x.book==='BANKING').reduce((s,x)=>s+x.rwa,0),marketRwa:rows.filter(x=>x.book==='HFT').reduce((s,x)=>s+x.rwa,0),previewOnly:true};
 }

 // Reconcile the actual Tier 1 reduction, including Tier 2 shortfalls cascading into Tier 1.
 export function reconcileHoldingLeverage(waterfall,{accountingAssetDeduction,evidence}){
 const tier1Reduction=waterfall.working.filter(w=>w.tier==='CET1'||w.tier==='AT1').reduce((s,w)=>s+w.applied,0);
 if(!Number.isFinite(accountingAssetDeduction)||accountingAssetDeduction<0||accountingAssetDeduction>tier1Reduction+1e-8||typeof evidence!=='string'||!evidence.trim())throw Error('Unreconciled holding leverage asset deduction');
 return {tier1Reduction,accountingAssetDeduction,unallocatedTier1Reduction:tier1Reduction-accountingAssetDeduction,evidence,previewOnly:true};
 }

 // Reconcile fully deducted holdings to an independently controlled excluded exposure register.
 export function reconcileExcludedHoldings(working,holdings,exclusions){
 const expected=working.filter(w=>w.carryingValue>0&&w.residual===0);
 if(!Array.isArray(exclusions)||exclusions.length!==expected.length)throw Error('Incomplete excluded holding register');
 const sourceIds=new Set();
 for(const w of expected){
  const h=holdings.find(x=>x.id===w.holdingId),matches=exclusions.filter(x=>x.holdingId===w.holdingId);
  const e=matches[0];
  if(!h||matches.length!==1||!e.sourceId||sourceIds.has(e.sourceId)||e.instrumentId!==h.instrumentId||e.book!==h.book||!Number.isFinite(e.excludedAmount)||Math.abs(e.excludedAmount-w.deduction)>1e-8||e.rwaInventoryExcluded!=='YES'||typeof e.evidence!=='string'||!e.evidence.trim())throw Error('Unreconciled excluded holding: '+w.holdingId);
  sourceIds.add(e.sourceId);
 }
 return {excludedAmount:expected.reduce((s,w)=>s+w.deduction,0),sourceIds:[...sourceIds],readyForInventoryCheck:true};
 }

 // Restricted banking-book residual bridge: externally verified risk weights, no trading-book linear approximation.
 export function calculateBankingHoldingResiduals(working,holdings,weights){
 const allocations=[];
 for(const w of working){
  if(w.residual===0)continue;
  const h=holdings.find(x=>x.id===w.holdingId),matches=weights.filter(x=>x.holdingId===w.holdingId),a=matches[0];
  if(!h||h.book!=='BANKING'||matches.length!==1||!Number.isFinite(a.riskWeightPct)||a.riskWeightPct<0||a.approval!=='INDEPENDENT_REVIEW_APPROVED'||typeof a.evidence!=='string'||!a.evidence.trim())throw Error('Unverified banking holding residual weight: '+w.holdingId);
  allocations.push({holdingId:w.holdingId,book:h.book,exposure:w.residual,rwa:w.residual*a.riskWeightPct/100,evidence:a.evidence});
 }
 if(weights.some(a=>!allocations.some(x=>x.holdingId===a.holdingId)))throw Error('Orphan residual risk weight');
 return reconcileResidualCoverage(working,holdings,allocations);
 }

 // Trading-book residuals require a portfolio-level market risk rerun, not a standalone risk weight.
 export function reconcileTradingHoldingRerun(working,holdings,rerun){
 const expected=working.filter(w=>w.residual>0&&holdings.find(h=>h.id===w.holdingId)?.book==='HFT');
 if(!rerun||rerun.approval!=='INDEPENDENT_REVIEW_APPROVED'||typeof rerun.evidence!=='string'||!rerun.evidence.trim()||!Array.isArray(rerun.positions)||rerun.positions.length!==expected.length||!Number.isFinite(rerun.baseMarketRwa)||rerun.baseMarketRwa<0||!Number.isFinite(rerun.recomputedMarketRwa)||rerun.recomputedMarketRwa<0)throw Error('Unreconciled trading holding market risk rerun');
 for(const w of expected){
  const h=holdings.find(h=>h.id===w.holdingId),a=rerun.positions.filter(p=>p.holdingId===w.holdingId);
  if(a.length!==1||a[0].instrumentId!==h.instrumentId||!Number.isFinite(a[0].residual)||Math.abs(a[0].residual-w.residual)>1e-8)throw Error('Trading holding residual mismatch');
 }
 return {baseMarketRwa:rerun.baseMarketRwa,recomputedMarketRwa:rerun.recomputedMarketRwa,incrementalMarketRwa:rerun.recomputedMarketRwa-rerun.baseMarketRwa,previewOnly:true};
 }
