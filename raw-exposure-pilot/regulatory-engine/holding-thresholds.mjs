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

 // Restricted significant holding preview; basis is externally reconciled after applicable prior adjustments.
 export function previewSignificantHoldings(holdings,{adjustedCet1,evidence}){
 if(!Number.isFinite(adjustedCet1)||adjustedCet1<0||typeof evidence!=='string'||!evidence.trim())throw Error('Invalid significant holding basis');
 const ids=new Set();
 for(const h of holdings){
  if(!h.id||ids.has(h.id)||!['CET1','AT1','TIER2'].includes(h.tier)||!Number.isFinite(h.carryingValue)||h.carryingValue<0||h.significantEligibility!=='INDEPENDENTLY_CONFIRMED'||h.reciprocal!=='NO'||!h.evidence)throw Error('Unresolved significant holding');
  ids.add(h.id);
 }
 const equity=holdings.filter(h=>h.tier==='CET1').reduce((s,h)=>s+h.carryingValue,0),threshold=.1*adjustedCet1,excess=Math.max(0,equity-threshold);
 const decisions=holdings.map(h=>({holdingId:h.id,tier:h.tier,amount:h.tier==='CET1'?(equity?excess*h.carryingValue/equity:0):h.carryingValue,evidence:h.evidence}));
 return {equity,threshold,excess,decisions,indicativeResidualEquityRwa:2.5*(equity-excess),previewOnly:true};
 }

 // Combined preview requires separately reconciled threshold bases; no automatic sequencing assumption.
 export function previewCombinedHoldings(holdings,{adjustedCet1,totalCapitalBeforeHoldings,significantAdjustedCet1,basisEvidence}){
 if(typeof basisEvidence!=='string'||!basisEvidence.trim()||!Number.isFinite(totalCapitalBeforeHoldings)||totalCapitalBeforeHoldings<0)throw Error('Unresolved combined threshold basis');
 if(new Set(holdings.map(h=>h.id)).size!==holdings.length)throw Error('Duplicate holding');
 const ownership=new Map();
 for(const h of holdings){
  if(!h.issuerId||!Number.isFinite(h.ownershipPct)||h.ownershipPct<0||h.ownershipPct>100||!Number.isFinite(h.carryingValue)||h.carryingValue<0||h.eligibility!=='DIRECT_OUTSIDE_CONSOLIDATION_CONFIRMED'||!['YES','NO'].includes(h.reciprocal))throw Error('Unresolved holding classification');
  if(ownership.has(h.issuerId)&&ownership.get(h.issuerId)!==h.ownershipPct)throw Error('Inconsistent issuer ownership');
  ownership.set(h.issuerId,h.ownershipPct);
 }
 const gross=holdings.reduce((s,h)=>s+h.carryingValue,0);
 if(gross>.1*totalCapitalBeforeHoldings+1e-8)throw Error('Overall investment limit breached');
 const significant=holdings.filter(h=>h.reciprocal==='NO'&&h.ownershipPct>10);
 const ordinary=holdings.filter(h=>!significant.includes(h));
 const a=calculateHoldingThresholds(ordinary,{adjustedCet1,totalCapitalBeforeHoldings});
 const b=previewSignificantHoldings(significant,{adjustedCet1:significantAdjustedCet1,evidence:basisEvidence});
 return {gross,ordinary:a,significant:b,decisions:[...a.decisions,...b.decisions],previewOnly:true};
 }
