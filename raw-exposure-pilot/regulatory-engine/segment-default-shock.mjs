export const segmentDefaultFields={
 defaultSegmentMembers:['borrower','segmentId','evidence'],
 defaultSegmentExposures:['segmentId','openingExposure','borrowerCount','tiePriority','evidence'],
 segmentDefaultControls:['dimension','severities','segmentCount','approval']
};
const counts={BASELINE:1,MEDIUM:3,SEVERE:5};
const text=x=>String(x??'').trim();
const n=x=>text(x)===''?NaN:Number(x);
const near=(a,b)=>Math.abs(a-b)<1e-7;

export function planSegmentDefault(input,ranked,issue){
 const c=input.segmentDefaultControls,rows=input.defaultSegmentMembers??[],controls=input.defaultSegmentExposures??[];
 if(!c&&!rows.length&&!controls.length)return {active:false,ranking:[],plans:[]};
 const ask=(field,message)=>issue('segmentDefaultControls',null,field,message);
 if(!c){ask('approval','Supply the segment default controls and approved ranking scope.');return {active:true,ranking:[],plans:[]};}
 const selected=text(c.severities).split(',').map(x=>x.trim().toUpperCase());
 if(selected.some(x=>!Object.hasOwn(counts,x))||new Set(selected).size!==selected.length)
  ask('severities','Select BASELINE, MEDIUM and/or SEVERE once each.');
 if(!['INDUSTRY','SECTOR'].includes(c.dimension)||!text(c.approval))
  ask('approval','Choose industry or sector, and approve the complete borrower classification scope, gross exposure basis and cutoff ranking decisions.');
 const names=new Map(ranked.map(x=>[x.borrower,x])),seen=new Set(),segments=new Map();
 for(const [i,row] of rows.entries()){
  const borrower=text(row.borrower),p=names.get(borrower),id=text(row.segmentId);
  if(!p||seen.has(borrower)||!id||!text(row.evidence)){
   issue('defaultSegmentMembers',i,'evidence','Provide exactly one evidenced whole-borrower segment or OUT_OF_SCOPE decision for '+borrower+'.');
   continue;
  }
  seen.add(borrower);
  if(id==='OUT_OF_SCOPE')continue;
  const g=segments.get(id)??{id,exposure:0,members:[]};
  g.exposure+=p.exposure;g.members.push(p);segments.set(id,g);
 }
 if(seen.size!==names.size)ask('approval','Map every opening ranked borrower to a segment or an evidenced out-of-scope decision.');
 const controlled=new Set();
 for(const [i,row] of controls.entries()){
  const id=text(row.segmentId),g=segments.get(id);
  if(!g||controlled.has(id)||!near(g.exposure,n(row.openingExposure))||g.members.length!==n(row.borrowerCount)||!text(row.evidence))
   issue('defaultSegmentExposures',i,'openingExposure',id+' · Reconcile independent opening exposure and borrower count.');
  if(g){g.priority=n(row.tiePriority);controlled.add(id);}
 }
 if(!segments.size||n(c.segmentCount)!==segments.size||controlled.size!==segments.size)
  ask('segmentCount','Provide the independent segment count and one control for every in-scope segment.');
 const ordered=[...segments.values()].sort((a,b)=>near(a.exposure,b.exposure)?a.priority-b.priority:b.exposure-a.exposure);
 const plans=selected.filter(x=>Object.hasOwn(counts,x)).flatMap(severity=>{
  const count=counts[severity];
  if(ordered.length<count){ask('segmentCount',severity+' requires '+count+' in-scope segments.');return [];}
  const top=ordered.slice(0,count),cutoff=top.at(-1).exposure;
  const tied=ordered.filter(g=>near(g.exposure,cutoff));
  if(tied.length>top.filter(g=>near(g.exposure,cutoff)).length&&
   (tied.some(g=>!Number.isSafeInteger(g.priority)||g.priority<1)||new Set(tied.map(g=>g.priority)).size!==tied.length)){
   ask('approval',severity+' cutoff tie requires distinct approved priorities for '+tied.map(g=>g.id).join(', ')+'.');
   return [];
  }
  return [{key:'SHOCK_9 '+severity,dimension:c.dimension,segments:top.map(g=>({id:g.id,exposure:g.exposure,borrowerCount:g.members.length})),
   selected:top.flatMap(g=>g.members.map(p=>({...p,segmentId:g.id}))).sort((a,b)=>b.exposure-a.exposure||a.borrower.localeCompare(b.borrower,'en'))}];
 });
 return {active:true,plans,ranking:ordered.map(g=>({id:g.id,exposure:g.exposure,priority:g.priority,borrowerCount:g.members.length}))};
}
