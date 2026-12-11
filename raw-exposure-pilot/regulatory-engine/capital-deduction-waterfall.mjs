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
