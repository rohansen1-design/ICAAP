export const targetedFields={
 npaSegmentMap:['facilityId','industry','sector','evidence'],
 npaSegmentControls:['dimension','key','gross','netNpa','evidence'],
 npaTargetControls:['tests','severities','tieSelection','tieReason','approval']
};
const sectors=['AGRICULTURE','POWER','REAL_ESTATE','TELECOM','ROADS'];
const tests=['INDUSTRY','SECTOR'];
const severity={BASELINE:.03,MEDIUM:.05};
const text=x=>String(x??'').trim();
const n=x=>text(x)===''?NaN:Number(x);
const close=(a,b)=>Math.abs(a-b)<1e-7;
const list=x=>text(x).split(',').map(t=>t.trim().toUpperCase());

export function planTargetedNpa(input,positions,ask){
 const c=input.npaTargetControls, rows=input.npaSegmentMap??[],controls=input.npaSegmentControls??[];
 if(!c&&!rows.length&&!controls.length)return {active:false,plans:[],groups:[]};
 const control=(field,message)=>ask('npaTargetControls',null,field,message);
 if(!c){control('approval','Provide the Shock 2 and 3 selection and approved denominator, ranking and migration methodology.');return {active:true,plans:[],groups:[]};}
 const selected=list(c.tests), severities=list(c.severities);
 if(selected.some(x=>!tests.includes(x))||new Set(selected).size!==selected.length)control('tests','Select INDUSTRY, SECTOR or both exactly once.');
 if(severities.some(x=>!Object.hasOwn(severity,x))||new Set(severities).size!==severities.length)control('severities','Select BASELINE and/or MEDIUM once each.');
 if(!text(c.approval))control('approval','Provide the approved gross funded ranking and denominator and the migration and provisioning assumptions.');
 const byId=new Map(positions.map(p=>[p.w.id,p])), seen=new Set(), grouped=new Map();
 const add=(dimension,key,p)=>{
  const id=dimension+':'+key;
  const g=grouped.get(id)??{dimension,key,gross:0,netNpa:0,capacity:0,positions:[]};
  g.gross+=p.gross;
  g.netNpa+=p.w.npa?.ead??0;
  g.capacity+=p.cap??0;
  g.positions.push(p);
  grouped.set(id,g);
 };
 for(const [i,row] of rows.entries()){
  const p=byId.get(row.facilityId);
  if(!p||seen.has(row.facilityId)){
   ask('npaSegmentMap',i,'facilityId','Reconcile a unique facility ID to its segment mapping.');
   continue;
  }
  seen.add(row.facilityId);
  const industry=text(row.industry),sector=text(row.sector);
  if(!industry||!['OTHER',...sectors].includes(sector)||!text(row.evidence)){
   ask('npaSegmentMap',i,'evidence',row.facilityId+' · Supply an industry or OUT_OF_SCOPE decision, specified sector or OTHER, and source evidence.');
   continue;
  }
  if(industry!=='OUT_OF_SCOPE')add('INDUSTRY',industry,p);
  if(sector!=='OTHER')add('SECTOR',sector,p);
 }
 if(seen.size!==byId.size)control('approval','Map every opening funded facility to its industry and sector scope.');
 if(selected.includes('SECTOR'))for(const sector of sectors){
  const id='SECTOR:'+sector;
  if(!grouped.has(id))grouped.set(id,{dimension:'SECTOR',key:sector,gross:0,netNpa:0,capacity:0,positions:[]});
 }
 const required=[...grouped.values()].filter(g=>selected.includes(g.dimension));
 const seenControls=new Set();
 for(const [i,row] of controls.entries()){
  const id=row.dimension+':'+row.key,g=grouped.get(id);
  if(!g||seenControls.has(id)||!close(g.gross,n(row.gross))||!close(g.netNpa,n(row.netNpa))||!text(row.evidence))
   ask('npaSegmentControls',i,'evidence',id+' · Reconcile the independent gross funded balance and opening net NPA with a unique evidence reference.');
  seenControls.add(id);
 }
 for(const g of required)if(!seenControls.has(g.dimension+':'+g.key))
  control('approval','Provide independent gross funded and opening net NPA controls for '+g.dimension+':'+g.key+'.');
 let top=[];
 if(selected.includes('INDUSTRY')){
  const ranked=required.filter(g=>g.dimension==='INDUSTRY'&&g.gross>0).sort((a,b)=>b.gross-a.gross);
  if(ranked.length<5)control('approval','Provide at least five funded eligible industries to run the top-five test.');
  else{
   const cutoff=ranked[4].gross;
   const above=ranked.filter(g=>g.gross>cutoff&&!close(g.gross,cutoff));
   const tied=ranked.filter(g=>close(g.gross,cutoff));
   const needed=5-above.length;
   if(tied.length===needed)top=[...above,...tied];
   else{
    const picks=text(c.tieSelection).split(',').map(x=>x.trim()).filter(Boolean);
    if(!text(c.tieReason)||picks.length!==needed||new Set(picks).size!==needed||picks.some(x=>!tied.some(g=>g.key===x)))
     control('tieSelection','Fifth-place cutoff tie. Choose '+needed+' of '+tied.map(g=>g.key).join(', ')+' and record the approved reason.');
    else top=[...above,...picks.map(k=>tied.find(g=>g.key===k))];
   }
  }
 }
 const scope={INDUSTRY:top,SECTOR:required.filter(g=>g.dimension==='SECTOR')};
 const plans=selected.flatMap(dimension=>Object.hasOwn(scope,dimension)?severities.filter(k=>Object.hasOwn(severity,k)).map(key=>({
  key:(dimension==='INDUSTRY'?'SHOCK_2':'SHOCK_3')+' '+key, dimension, increase:severity[key],
  groups:scope[dimension]
 })):[]);
 return {active:true,plans,groups:required.map(({positions:items,...g})=>g)};
}
