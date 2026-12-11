// RBI 2025 Directions, May 18 2026 version, paragraph 28(8)(ii)(a)-(b).
// Restricted direct holdings calculation; adjusted CET1 basis must be independently established.
export function calculateHoldingThresholds(holdings,{adjustedCet1,totalCapitalBeforeHoldings}){
 if(!Number.isFinite(adjustedCet1)||adjustedCet1<0||!Number.isFinite(totalCapitalBeforeHoldings)||totalCapitalBeforeHoldings<0)throw Error('Invalid threshold basis');
 const ids=new Set(),ownership=new Map();
 for(const h of holdings){
  if(!h.id||ids.has(h.id)||!h.issuerId||!['CET1','AT1','TIER2'].includes(h.tier)||!Number.isFinite(h.carryingValue)||h.carryingValue<0||!Number.isFinite(h.ownershipPct)||h.ownershipPct<0||h.ownershipPct>100||!['YES','NO'].includes(h.reciprocal)||h.eligibility!=='DIRECT_OUTSIDE_CONSOLIDATION_CONFIRMED'||!h.evidence)throw Error('Unresolved holding eligibility');
  if(ownership.has(h.issuerId)&&ownership.get(h.issuerId)!==h.ownershipPct)throw Error('Inconsistent issuer ownership');
  ownership.set(h.issuerId,h.ownershipPct);ids.add(h.id);
  if(h.reciprocal==='NO'&&h.ownershipPct>10)throw Error('Significant investment treatment not supported');
 }
 const gross=holdings.reduce((s,h)=>s+h.carryingValue,0);
 const limit=.1*totalCapitalBeforeHoldings;
 if(gross>limit+1e-8)throw Error('Overall investment limit breached; separate treatment required');
 const pool=holdings.filter(h=>h.reciprocal==='NO').reduce((s,h)=>s+h.carryingValue,0);
 const threshold=.1*adjustedCet1,excess=Math.max(0,pool-threshold);
 return {gross,limit,pool,threshold,excess,decisions:holdings.map(h=>({holdingId:h.id,tier:h.tier,amount:h.reciprocal==='YES'?h.carryingValue:pool?excess*h.carryingValue/pool:0,evidence:h.evidence}))};
}
