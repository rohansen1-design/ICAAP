import {assertStressShape,stressSnapshot,stressIssues} from './stress.mjs';
import {seed,calculate,validate,diff,sha,VERSION,fields} from './engine.mjs';
export function initial(user,demo){return {owner:user.id,members:[{email:user.email,role:'Admin'}],data:seed(demo),status:'Draft',editors:[],run:null,submission:null,approval:null};}
export function roleFor(state,user,demo,persona){return demo?(persona==='Approver'?'Approver':'Maker'):(state.members.find(m=>m.email.toLowerCase()===user.email.toLowerCase())?.role||'Viewer');}
export async function transition(original,body,user,demo){const state=structuredClone(original);const role=roleFor(state,user,demo,body.persona);const actor=demo?user.id+':demo:'+role:user.id;
 const reason=typeof body.reason==='string'?body.reason.trim():'';if(reason.length<5||reason.length>3000)throw new Error('Enter a meaningful reason (5–3,000 characters).');
 const action=body.action;let changes=[];const maker=role==='Maker'||role==='Admin';
 if(action==='save'){
 if(!maker)throw new Error('Only a maker or administrator can edit inputs.');if(state.status!=='Draft'&&state.status!=='Returned')throw new Error('Create a new draft or obtain a return before editing.');
 const incoming=body.data;
 if(!incoming||Object.keys(incoming).filter(k=>k!=='stress').sort().join(',')!=='capital,config,plan,profile,risks,scenarios'||!Array.isArray(incoming.risks)||incoming.risks.length>50||!Array.isArray(incoming.plan)||incoming.plan.length!==3||!Array.isArray(incoming.scenarios)||incoming.scenarios.length!==3)throw new Error('Workbook structure is invalid. Use the supplied template.');
 if(JSON.stringify(incoming).length>100000)throw new Error('Input document is too large.');
 for(const [group,defs] of Object.entries(fields)){
 const rows=Array.isArray(incoming[group])?incoming[group]:[incoming[group]];
 if(['profile','capital','config'].includes(group)&&Array.isArray(incoming[group]))throw new Error('Invalid scalar input section.');
 for(const row of rows){if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!==defs.map(d=>d[0]).sort().join(','))throw new Error('Input columns do not match the template.');for(const [key,,type]of defs){const v=row[key];if(type==='number'&&v!==null&&(typeof v!=='number'||!Number.isFinite(v)))throw new Error('Invalid numeric input.');if(type==='text'&&(typeof v!=='string'||v.length>3000))throw new Error('Invalid text input.');}}
 }
 assertStressShape(incoming.stress);
 changes=diff(state.data,incoming);if(!changes.length)throw new Error('No input changes to save.');state.data=incoming;state.status='Draft';state.run=null;state.submission=null;state.approval=null;state.editors=[...new Set([...state.editors,actor])];
 }else if(action==='calculate'){
 if(!maker||!['Draft','Returned'].includes(state.status))throw new Error('A maker can calculate only an editable draft.');
 const result={...calculate(state.data),stress:stressSnapshot(state.data.stress)};state.run={id:crypto.randomUUID(),at:new Date().toISOString(),by:actor,inputHash:await sha(state.data),engineVersion:VERSION,result};state.status='Draft';state.editors=[...new Set([...state.editors,actor])];
 }else if(action==='submit'){
 if(!maker||state.status!=='Draft')throw new Error('Only a maker can submit a draft.');if(!state.run||state.run.inputHash!==await sha(state.data)||state.run.engineVersion!==VERSION)throw new Error('Calculate the current inputs before submitting.');if(validate(state.data).length)throw new Error('Resolve validation errors.');if(state.data.profile.reviewed!=='Yes')throw new Error('Confirm regulatory applicability review in Bank setup before submitting.');const pending=stressIssues(state.data.stress,!demo);if(pending.length)throw new Error('Resolve Stress tests review items before submitting. '+pending[0]);state.status='Submitted';state.submission={by:actor,at:new Date().toISOString(),runId:state.run.id};state.editors=[...new Set([...state.editors,actor])];
 }else if(action==='approve'||action==='return'){
 if(role!=='Approver'||state.status!=='Submitted')throw new Error('Only an approver can review a submitted assessment.');if(state.editors.includes(actor)||state.submission?.by===actor)throw new Error('Separation of duties: a preparer cannot approve or return their own assessment.');
 state.status=action==='approve'?'Approved':'Returned';state.approval={by:actor,email:user.email,at:new Date().toISOString(),decision:action,reason,runId:state.run?.id};
 }else if(action==='new-draft'){
 if(!maker||!['Approved','Returned'].includes(state.status))throw new Error('A maker can open a new draft after approval or return.');state.status='Draft';state.run=null;state.approval=null;state.submission=null;state.editors=[actor];
 }else if(action==='member'){
 if(demo||state.owner!==user.id)throw new Error('Only the workspace owner can maintain roles in the bank workspace.');const email=String(body.email||'').trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!['Maker','Approver','Viewer'].includes(body.role))throw new Error('Enter a valid email and role.');if(email===user.email.toLowerCase())throw new Error('The owner retains the administrator role.');
 const old=state.members.find(x=>x.email===email);changes=[{field:'members.'+email,before:old?.role||null,after:body.role}];state.members=state.members.filter(x=>x.email!==email).concat([{email,role:body.role}]);
 }else if(action==='export'){}else throw new Error('Unknown action.');
 return {state,event:{action,actor,actualUser:user.email,role,reason,at:new Date().toISOString(),demo,changes,runId:state.run?.id||null,engineVersion:VERSION,statusBefore:original.status,statusAfter:state.status}};
}
