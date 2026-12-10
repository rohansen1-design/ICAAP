export const restructuredFields={
 restructuredPositions:['facilityId','restructuredGross','classificationEvidence'],
 restructuredControls:['severities','openingRestructuredGross','controlEvidence','approval']
};
const rates={BASELINE:.2,MEDIUM:.3,SEVERE:.4};
const n=x=>x==null||String(x).trim()===''?NaN:Number(x);
const has=x=>typeof x==='string'&&x.trim()!=='';

export function planRestructuredShock(input,performing,ask){
 const c=input.restructuredControls,rows=input.restructuredPositions??[];
 if(!c&&!rows.length)return {active:false,plans:[]};
 const control=(field,message)=>ask('restructuredControls',null,field,message);
 if(!c){control('approval','Supply the Shock 4 severity selection, independent pool control and scenario approval.');return {active:true,plans:[]};}
 const keys=String(c.severities??'').split(',').map(x=>x.trim().toUpperCase());
 if(keys.some(k=>!Object.hasOwn(rates,k))||new Set(keys).size!==keys.length)
  control('severities','Select BASELINE, MEDIUM and/or SEVERE once each.');
 if(!has(c.approval))control('approval','Supply approval for the restructured standard pool, proportional gross slippage and migration provision assumptions.');
 const byId=new Map(performing.map(p=>[p.w.id,p])),seen=new Set(),pool=[];
 for(const [i,row] of rows.entries()){
  const p=byId.get(row.facilityId),gross=n(row.restructuredGross);
  const issue=(field,message)=>ask('restructuredPositions',i,field,row.facilityId+' · '+message);
  if(!p||seen.has(row.facilityId)){
   issue('facilityId','Link exactly once to an opening standard facility. Existing NPAs are excluded.');
   continue;
  }
  seen.add(row.facilityId);
  if(!Number.isFinite(gross)||gross<=0||gross>p.gross||!has(row.classificationEvidence)){
   issue('restructuredGross','Provide the positive restructured standard funded balance within the facility and its classification evidence.');
   continue;
  }
  pool.push({id:p.w.id,gross,capacity:p.cap});
 }
 const gross=pool.reduce((a,x)=>a+x.gross,0);
 if(!(gross>0)||!(Math.abs(gross-n(c.openingRestructuredGross))<1e-7)||!has(c.controlEvidence))
  control('openingRestructuredGross','Reconcile the entire restructured standard pool to an independent gross funded control and evidence.');
 const plans=keys.filter(k=>Object.hasOwn(rates,k)).map(k=>{
  const rate=rates[k],slippages=pool.map(x=>({...x,amount:x.gross*rate}));
  for(const x of slippages)if(x.amount>x.capacity+1e-9)
   control('approval',k+' · '+x.id+' has prescribed gross slippage above its approved migration capacity. Resolve the exposure treatment.');
  return {key:'SHOCK_4 '+k,dimension:'RESTRUCTURED',rate,poolGross:gross,slippages};
 });
 return {active:true,plans};
}
