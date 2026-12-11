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
