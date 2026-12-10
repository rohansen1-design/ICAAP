import {calculateApril,aprilDemo} from './april-2027.mjs';
export const demoScenarios=[
 {id:'BASE',label:'Baseline',loss:0,rwaIncreasePct:0},
 {id:'MODERATE',label:'Illustrative moderate capital sensitivity',loss:10,rwaIncreasePct:5},
 {id:'SEVERE',label:'Illustrative severe capital sensitivity',loss:25,rwaIncreasePct:15}
];
export function demoRelease(data=aprilDemo(),scenarios=demoScenarios){
 const result=calculateApril(data),rwa=result.bridge.coveredSubtotal,capital=result.capital;
 const ready=Number.isFinite(rwa)&&rwa>0&&capital.ready&&Number.isFinite(capital.total);
 const scope='Covered-perimeter demonstration only; not a statutory return';
 const baseline=ready?{rwa,cet1:capital.cet1,tier1:capital.tier1,totalCapital:capital.total,crar:100*capital.total/rwa}:null;
 const results=ready?scenarios.map(s=>{
  if(!Number.isFinite(s.loss)||s.loss<0||!Number.isFinite(s.rwaIncreasePct)||s.rwaIncreasePct<0)throw Error('Supply nonnegative finite scenario parameters');
  const stressedRwa=rwa*(1+s.rwaIncreasePct/100),totalCapital=capital.total-s.loss;
  return {...s,rwa:stressedRwa,cet1:capital.cet1-s.loss,totalCapital,crar:100*totalCapital/stressedRwa,
   headroomAt9:totalCapital-.09*stressedRwa,capitalShortfallAt9:Math.max(0,.09*stressedRwa-totalCapital),
   method:'Direct capital and RWA sensitivity; not exposure-level repricing'};
 }):[];
 return {scope,ready,baseline,results,rows:result.bridge.rows,pending:result.bridge.pending,workings:result};
}
