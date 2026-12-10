import {prompts} from './report-pack.mjs';
import {reportBody} from './report-view.mjs';

const $=id=>document.getElementById(id);
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let user=null,setup=false,working=null,busy=false;
const msg=s=>{$('status').textContent=s;};
async function api(path,data){
 const res=await fetch('./pilot-api/'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error);
 return result;
}
function download(name,content,type){
 const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const field=(id,label,type='text')=>'<label>'+label+'<input id="'+id+'" type="'+type+'"></label>';
const button=(id,label)=>'<button data-action="'+id+'">'+label+'</button>';
const card=(title,body)=>'<article class="card"><h2>'+title+'</h2>'+body+'</article>';
async function refresh(){
 ({user,setup}=await api('session'));
 working=user?await api('work'):null;
 render();
}
function render(){
 if(!user){
  $('workspace').innerHTML=card('Sign in',field('email','Email','email')+field('password','Password','password')+button('login','Sign in')+
   '<details><summary>'+ (setup?'Set up owner or redeem invitation':'Redeem invitation')+'</summary>'+field('code','Setup or one-time invitation code')+button('activate','Activate account')+'</details>');
  return;
 }
 const {review,draft,audit}=working,current=review.submissions.at(-1);
 const open=['Draft','Returned'].includes(review.status);
 const owner=user.role==='Owner',maker=user.role==='Maker';
 $('workspace').innerHTML=card('Signed in', '<p>'+escape(user.email)+' · '+escape(user.role)+'</p>'+button('refresh','Refresh')+' '+button('logout','Sign out'))+
 (owner?card('Invite a reviewer or preparer',field('invite-email','Named email','email')+
 '<label>Role <select id="invite-role"><option>Maker</option><option>Approver</option></select></label>'+button('invite','Generate invitation')+
 '<p>Share the one-time code privately with the named recipient. It expires after 24 hours.</p><output id="invite-code"></output>'):'')+
 card('Assessment · '+escape(review.status),'<p>Server revision '+working.revision+'</p>'+
 (maker&&open?button('demo','Save synthetic draft')+' <label>Or choose an integrated evidence JSON<input id="source-file" type="file" accept=".json"></label>'+button('import','Save imported draft')+
 (draft?'<details><summary>Edit the Section D narrative</summary>'+Object.entries(prompts).map(([key,label])=>'<label>'+escape(label)+'<textarea id="narrative-'+key+'">'+escape(draft.narrative[key])+'</textarea></label>').join('')+button('narrative','Save narrative')+'</details>':''):'')+
 (maker&&open||user.role==='Approver'&&review.status==='Submitted'?field('comment','Review comment'):'')+
 (maker&&open?button('submit','Submit frozen snapshot'):'')+
 (user.role==='Approver'&&review.status==='Submitted'?button('verify','Reproduce snapshot')+' '+button('return','Return')+' '+button('approve','Approve pilot snapshot'):'')+
 (review.status==='Approved pilot snapshot'?button('verify','Reproduce snapshot')+' '+button('export','Download report and evidence'):'')+
 (current?'<p>Frozen snapshot '+escape(current.hash)+'</p>':''))+
 card('Audit trail','<ol>'+audit.map(x=>'<li>'+escape(x.at)+' · '+escape(x.actor)+' · '+escape(x.action)+'</li>').join('')+'</ol>')+
 (current?card('Frozen report',reportBody(current.payload.pack)):'');
}
document.addEventListener('click',async e=>{
 const action=e.target.closest('button')?.dataset.action;
 if(!action||busy)return;
 busy=true;msg('');
 try{
  const revision=working?.revision,comment=$('comment')?.value;
  if(action==='activate'){await api('activate',{email:$('email').value,password:$('password').value,code:$('code').value});msg('Account activated. Sign in with the same email and password.');}
  if(action==='login')await api('login',{email:$('email').value,password:$('password').value});
  if(action==='logout')await api('logout',{});
  if(action==='invite'){
   const x=await api('invite',{email:$('invite-email').value,role:$('invite-role').value});
   $('invite-code').textContent=x.email+' · '+x.code;
   return;
  }
  if(action==='demo')await api('save',{revision,useDemo:true});
  if(action==='import'){
   const file=$('source-file').files[0];
   if(!file||file.size>8_000_000)throw Error('Choose an integrated evidence JSON under 8 MB.');
   const e=JSON.parse(await file.text()),saved=typeof e.payload==='string'?JSON.parse(e.payload):e;
   const {input,sourceFiles,changes}=saved;
   await api('save',{revision,draft:{input,sourceFiles,changes,narrative:saved.narrative??{}}});
  }
  if(action==='narrative'){
   const narrative=Object.fromEntries(Object.keys(prompts).map(k=>[k,$('narrative-'+k).value]));
   await api('save',{revision,draft:{...working.draft,narrative}});
  }
  if(action==='submit')await api('submit',{revision,comment});
  if(action==='return'||action==='approve')await api('decision',{revision,comment,decision:action==='return'?'Return':'Approve'});
  if(action==='verify'){const x=await api('verify',{});msg('Reproduced '+x.hash);}
  if(action==='export'){
   const x=await api('export',{});
   download('ICAAP_Approved_Pilot_Report.html',x.html,'text/html');
   download('ICAAP_Report_Evidence.json',JSON.stringify(x.evidence,null,2),'application/json');
  }
  await refresh();
 }catch(e){msg(e.message);}
 finally{busy=false;}
});
refresh().catch(e=>msg(e.message));
