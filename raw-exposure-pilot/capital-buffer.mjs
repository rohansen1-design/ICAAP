// RBI/DOR/2025-26/151 ¶11, ¶251(1), (4), (5), Table 46.
// Domestic baseline before bank-specific buffers and supervisory requirements.
export function capitalConservation(rwa, cet1, at1 = 0, tier2 = 0) {
 if (![rwa,cet1,at1,tier2].every(Number.isFinite) || rwa <= 0 || at1 < 0 || tier2 < 0) return null;
 const tier1=cet1+at1, total=tier1+tier2;
 const minima={cet1:.055*rwa,tier1:.07*rwa,total:.09*rwa};
 const headroom={cet1:cet1-minima.cet1,tier1:tier1-minima.tier1,total:total-minima.total};
 const freeCet1=Math.min(...Object.values(headroom));
 const bufferRequirement=.025*rwa;
 // The tolerance only prevents rounding noise at exact table boundaries.
 const eps=rwa*1e-12;
 const belowMinimum=freeCet1 < -eps;
 const cutoffs=[.00625,.0125,.01875,.025];
 const index=cutoffs.findIndex(x=>freeCet1<=x*rwa+eps);
 const conservationRate=belowMinimum?null:index<0?0:[100,80,60,40][index];
 return {
  reference:'RBI 151MD ¶11; ¶251(1), (4)–(5), Table 46',
  ratios:{cet1:cet1/rwa*100,tier1:tier1/rwa*100,total:total/rwa*100},
  minima,headroom,freeCet1,bufferRequirement,bufferShortfall:Math.max(0,bufferRequirement-freeCet1),
  bufferTableCet1Ratio:5.5+freeCet1/rwa*100,
  belowMinimum,conservationRate,indicativeMaximumPayout:conservationRate===null?null:100-conservationRate
 };
}
