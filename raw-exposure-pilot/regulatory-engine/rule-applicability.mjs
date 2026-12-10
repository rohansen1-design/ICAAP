export const reviewFields={
 regulatoryReview:['fxDisposition','fxEvidence','cvaDisposition','cvaEvidence']
};
export const verifiedPilotDate='2026-10-07';
export const transitionDate='2027-04-01';
const date=x=>/^\d{4}-\d\d-\d\d$/.test(x??'')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const has=x=>typeof x==='string'&&x.trim()!=='';

export function reportingRegime(asOf){
 if(!date(asOf))return {id:'INVALID',supported:false,reason:'Supply a valid reporting date.'};
 if(asOf>=transitionDate)return {id:'APRIL_2027',supported:false,
  reason:'The revised FX, CVA and leverage framework applies from 1 April 2027. This release has no effective-date engine for these methods.'};
 if(asOf!==verifiedPilotDate)return {id:'LEGACY_UNVERIFIED_DATE',supported:false,
  reason:'The legacy method is modelled only for 7 October 2026. Other dates need a separately confirmed rule pack.'};
 return {id:'OCTOBER_2026_PILOT',supported:true,reason:'Supplied October 2026 edition. Pilot validation only.'};
}

export function assessRuleApplicability(input,r){
 const regime=reportingRegime(input.asOf),review=input.regulatoryReview??{};
 const fx=r.fx, i=r.working.irs?.ccr, f=r.working.forwards?.combined;
 const disclosed=r.readiness.capital&&regime.supported;
 const cvaCharge=f?.cvaCharge??i?.cvaCharge??0,cvaRwa=f?.cvaRwa??i?.cvaRwa??0;
 const cases=[
  {label:'FX RWA',charge:fx.charge,rwa:fx.rwa,basis:'¶199: 100% of higher of actual/limit; ¶185/¶212 Table 45 alternative',
   comparison:fx.charge*12.5,accepted:'PARA_199_PILOT',selection:review.fxDisposition,evidence:review.fxEvidence},
  {label:'Legacy CVA RWA',charge:cvaCharge,rwa:cvaRwa,basis:'¶85(3) legacy CVA charge; pilot divides by 9%. 12.5 shown on the same charge only, without BA-CVA recalculation.',
   comparison:cvaCharge*12.5,accepted:'LEGACY_9_PCT_PILOT',selection:review.cvaDisposition,evidence:review.cvaEvidence}
 ].map(x=>{
  const available=disclosed&&[x.charge,x.rwa,x.comparison].every(Number.isFinite);
  return {label:x.label,basis:x.basis,charge:available?x.charge:null,pilotRwa:available?x.rwa:null,
   comparisonRwa:available?x.comparison:null,difference:available?x.comparison-x.rwa:null,
   status:!regime.supported?'Reporting-date calculation withheld':x.selection===x.accepted&&has(x.evidence)?'Pilot basis evidence recorded':'Regulatory validation open',
   evidence:has(x.evidence)?x.evidence:null};
 });
 return {regime,cases,changes:[
  {area:'FX',date:transitionDate,title:'Tenth Amendment Directions, 2026',source:'https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13531&Mode=0'},
  {area:'CVA',date:transitionDate,title:'CVA Framework Directions, RBI/DOR/2026-27/474, ¶2 and ¶11',source:'https://rbi.org.in/scripts/FS_Notification.aspx?Id=13729&Mode=0&fn=2'},
  {area:'Leverage',date:transitionDate,title:'Eleventh Amendment Directions, 2026',source:'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=63854'}
 ]};
}
