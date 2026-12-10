export const groupDefaultFields={
 groupMembers:['borrower','groupId','evidence'],
 groupExposureControls:['groupId','memberCount','openingExposure','tiePriority','evidence'],
 groupDefaultControls:['severities','groupCount','approval']
};
const sizes={BASELINE:3,MEDIUM:5,SEVERE:Infinity};
const text=x=>String(x??'').trim();
const n=x=>text(x)===''?NaN:Number(x);
const near=(a,b)=>Math.abs(a-b)<1e-7;
const distinctPriorities=xs=>xs.every(x=>Number.isSafeInteger(x.priority)&&x.priority>0)&&new Set(xs.map(x=>x.priority)).size===xs.length;

export function planGroupDefault(input,ranked,issue){
 const c=input.groupDefaultControls,rows=input.groupMembers??[],controls=input.groupExposureControls??[];
 if(!c&&!rows.length&&!controls.length)return {active:false,plans:[],ranking:[]};
 const ask=(field,message)=>issue('groupDefaultControls',null,field,message);
 if(!c){ask('approval','Supply the group shock controls and scope approval.');return {active:true,plans:[],ranking:[]};}
 const severities=text(c.severities).split(',').map(x=>x.trim().toUpperCase());
 if(severities.some(s=>!Object.hasOwn(sizes,s))||new Set(severities).size!==severities.length)
  ask('severities','Select BASELINE, MEDIUM and/or SEVERE once each.');
 if(!text(c.approval))ask('approval','Approve the performing group perimeter, connected-member assignments, exposure ranking and cutoff priorities.');
 const members=new Map(ranked.map(x=>[x.borrower,x])),seen=new Set(),groups=new Map();
 for(const [i,row] of rows.entries()){
  const name=text(row.borrower),id=text(row.groupId),member=members.get(name);
  if(!member||seen.has(name)||!id||!text(row.evidence)){
   issue('groupMembers',i,'evidence','Supply one evidenced group assignment or UNGROUPED decision for '+name+'.');
   continue;
  }
  seen.add(name);
  if(id==='UNGROUPED')continue;
  const group=groups.get(id)??{id,exposure:0,members:[]};
  group.members.push(member);group.exposure+=member.exposure;groups.set(id,group);
 }
 if(seen.size!==members.size)ask('approval','Reconcile an explicit group membership decision for every borrower in the opening ranking.');
 const reconciled=new Set();
 for(const [i,row] of controls.entries()){
  const id=text(row.groupId),g=groups.get(id);
  if(!g||reconciled.has(id)||n(row.memberCount)!==g.members.length||!near(n(row.openingExposure),g.exposure)||!text(row.evidence))
   issue('groupExposureControls',i,'openingExposure',id+' · Reconcile the independent group exposure, company-member count and evidence.');
  if(g){g.priority=n(row.tiePriority);reconciled.add(id);}
 }
 if(!groups.size||n(c.groupCount)!==groups.size||reconciled.size!==groups.size)
  ask('groupCount','Supply and reconcile an independent control for every connected group.');
 const ranking=[...groups.values()].sort((a,b)=>near(a.exposure,b.exposure)?a.priority-b.priority:b.exposure-a.exposure);
 if(!ranking.length)return {active:true,plans:[],ranking:[]};
 const largest=ranking[0];
 largest.members.sort((a,b)=>near(a.exposure,b.exposure)?a.priority-b.priority:b.exposure-a.exposure);
 const largestTies=ranking.filter(x=>near(x.exposure,largest.exposure));
 if(largestTies.length>1&&!distinctPriorities(largestTies))
  ask('approval','Supply unique approved priorities for the largest-group tie: '+largestTies.map(x=>x.id).join(', ')+'.');
 const plans=severities.filter(s=>Object.hasOwn(sizes,s)).map(severity=>{
  const count=Math.min(sizes[severity],largest.members.length);
  const selected=largest.members.slice(0,count),cutoff=selected.at(-1).exposure;
  const tied=largest.members.filter(x=>near(x.exposure,cutoff));
  if(tied.length>selected.filter(x=>near(x.exposure,cutoff)).length&&!distinctPriorities(tied))
   ask('approval',severity+' · Supply unique borrower priorities for the member cutoff tie in '+largest.id+'.');
  return {key:'SHOCK_8 '+severity,groupId:largest.id,groupExposure:largest.exposure,selected};
 });
 return {active:true,plans,ranking:ranking.map(g=>({id:g.id,exposure:g.exposure,priority:g.priority,memberCount:g.members.length}))};
}
