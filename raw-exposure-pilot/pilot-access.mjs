import {newAprilReview,updateApril,viewApril} from './april-2027-review.mjs';
import {randomBytes,createHash,scrypt as derive,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {newReview,submitReview,decideReview,verifySubmission,reportPack} from './report-pack.mjs';
import {marginReplayCase} from './integrated-demo.mjs';
import {example,exportHtml} from './report-view.mjs';
const scrypt=promisify(derive);
const token=()=>randomBytes(32).toString('hex');
const hash=s=>createHash('sha256').update(s).digest('hex');
const emailOf=x=>String(x??'').trim().toLowerCase();
const day=86400000;
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const identity=x=>({email:x.email,role:x.role});

export async function createPilotAccess(directory,origin,notice=console.log){
 await mkdir(directory,{recursive:true,mode:0o700});
 const path=join(directory,'pilot.json');
 let state;
 const persist=async next=>{
  const temporary=join(directory,'write-'+token()+'.tmp');
  await writeFile(temporary,JSON.stringify(next),{mode:0o600,flag:'wx',flush:true});
  await rename(temporary,path);
  state=next;
 };
 try{state=JSON.parse(await readFile(path,'utf8'));}
 catch(e){
  if(e.code!=='ENOENT')throw e;
  state={schema:1,ownerCode:'pending',users:[],invites:[],audit:[],draft:null,drafts:[],revision:0,review:newReview()};
 }
 if(state.schema!==1)throw Error('Unsupported pilot data schema.');
 if(state.ownerCode){
  const code=token();
  await persist({...state,ownerCode:hash(code)});notice('One-time owner setup code: '+code);
 }
 const sessions=new Map(), attempts=new Map();
 let queue=Promise.resolve();
 const serial=fn=>{const operation=queue.then(fn);queue=operation.catch(()=>{});return operation;};
 const record=(s,action,actor,detail={})=>s.audit.push({action,actor,at:new Date().toISOString(),...detail});
 const bodyOf=async req=>{
  if(req.headers['content-type']?.split(';')[0]!=='application/json')fail(415,'Use JSON.');
  const parts=[];let length=0;
  for await(const chunk of req){length+=chunk.length;if(length>8_000_000)fail(413,'Input exceeds 8 MB.');parts.push(chunk);}
  try{const body=JSON.parse(Buffer.concat(parts));if(body&&typeof body==='object'&&!Array.isArray(body))return body;}catch{}
  fail(400,'Provide a JSON object.');
 };
 const cookie=req=>req.headers.cookie?.match(/(?:^|; )icaap_session=([0-9a-f]{64})(?:;|$)/)?.[1];
 const session=req=>{const key=cookie(req);return key?sessions.get(hash(key)):undefined;};
 const actor=req=>{const s=session(req);return s&&s.expires>Date.now()?state.users.find(u=>u.email===s.email):null;};
 const authorize=(req,role)=>{const u=actor(req);if(!u)fail(401,'Sign in first.');if(role&&u.role!==role)fail(403,'This action requires '+role+' access.');return u;};
 const guardAttempt=req=>{
  const key=req.socket.remoteAddress, now=Date.now();
  const a=attempts.get(key)??{count:0,until:now+60000};
  if(a.until<=now){a.count=0;a.until=now+60000;}
  if(++a.count>15)fail(429,'Wait one minute before retrying.');
  attempts.set(key,a);
 };
 const createUser=async(email,role,password)=>{
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)fail(400,'Provide a named email address.');
  if(typeof password!=='string'||password.length<14||password.length>128)fail(400,'Use a password between 14 and 128 characters.');
  const salt=token(), key=await scrypt(password,salt,64);
  return {email,role,salt,key:key.toString('hex')};
 };
 return async(req,res,url)=>{
  const send=(status,data,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(data));};
  try{
   if(req.method==='GET'&&url==='/pilot-api/session')return send(200,{user:actor(req)?identity(actor(req)):null,setup:!!state.ownerCode});
   if(req.method==='GET'&&url==='/pilot-api/work'){
    const u=authorize(req);
    return send(200,{revision:state.revision,review:state.review,draft:u.role==='Maker'?state.draft:null,audit:state.audit});
   }
   if(req.method==='GET'&&url==='/pilot-api/april/work')return send(200,viewApril(state.april??newAprilReview(),authorize(req)));
   if(req.method!=='POST')fail(404,'Unknown route.');
   if(req.headers.origin!==origin)fail(403,'Open the pilot at its configured local address.');
   const body=await bodyOf(req);
   await serial(async()=>{
    if(url==='/pilot-api/login'){
     guardAttempt(req);
     const e=emailOf(body.email),u=state.users.find(x=>x.email===e);
     const pw=typeof body.password==='string'&&body.password.length<=128?body.password:'';
     const key=await scrypt(pw,u?.salt??'generic-pilot-salt',64);
     if(!u||!timingSafeEqual(key,Buffer.from(u.key,'hex')))fail(401,'Email or password was incorrect.');
     const previous=cookie(req);if(previous)sessions.delete(hash(previous));
     for(const [key,s] of sessions)if(s.expires<=Date.now())sessions.delete(key);
     const raw=token();sessions.set(hash(raw),{email:e,expires:Date.now()+8*3600000});
     return send(200,{user:identity(u)},{'Set-Cookie':'icaap_session='+raw+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800'});
    }
    if(url==='/pilot-api/logout'){
     const raw=cookie(req);if(raw)sessions.delete(hash(raw));
     return send(200,{ok:true},{'Set-Cookie':'icaap_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'});
    }
    const s=structuredClone(state);
    if(url.startsWith('/pilot-api/april/')){
     const u=authorize(req);
     s.april??=newAprilReview();
     const result=updateApril(s.april,url.split('/').at(-1),u,body);
     await persist(s);return send(200,result);
    }
    if(url==='/pilot-api/activate'){
     guardAttempt(req);
     const e=emailOf(body.email),code=hash(String(body.code??''));
     const invite=s.invites.find(x=>x.email===e&&x.code===code&&x.expires>Date.now());
     const owner=s.ownerCode===code;
     if((!owner&&!invite)||s.users.some(x=>x.email===e))fail(400,'Setup or invitation code is invalid or expired.');
     const u=await createUser(e,owner?'Owner':invite.role,body.password);
     s.users.push(u);
     if(owner)s.ownerCode=null;else s.invites=s.invites.filter(x=>x!==invite);
     record(s,'Activate',e,{role:u.role});await persist(s);return send(201,{ok:true});
    }
    if(url==='/pilot-api/invite'){
     const u=authorize(req,'Owner'),e=emailOf(body.email),role=body.role;
     if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)||e.length>254||!['Maker','Approver'].includes(role)||s.users.some(x=>x.email===e))
      fail(400,'Provide a new named email and Maker or Approver role.');
     const code=token();
     s.invites=s.invites.filter(x=>x.email!==e&&x.expires>Date.now());
     s.invites.push({email:e,role,code:hash(code),expires:Date.now()+day});
     record(s,'Invite',u.email,{email:e,role});await persist(s);return send(201,{code,email:e,role});
    }
    if(url==='/pilot-api/verify'){
     const u=authorize(req),submission=s.review.submissions.at(-1);
     if(!submission)fail(409,'Submit a snapshot first.');
     await verifySubmission(submission);
     record(s,'Reproduce',u.email,{hash:submission.hash});await persist(s);
     return send(200,{hash:submission.hash});
    }
    if(url==='/pilot-api/export'){
     const u=authorize(req),submission=s.review.submissions.at(-1);
     if(s.review.status!=='Approved pilot snapshot')fail(409,'Approve the snapshot before export.');
     const pack=await verifySubmission(submission);
     record(s,'Export',u.email,{hash:submission.hash});await persist(s);
     return send(200,{evidence:{...s.review,audit:s.audit,drafts:s.drafts},html:exportHtml(pack,s.review.status,s.review.events,submission.hash)});
    }
    const maker=['/pilot-api/save','/pilot-api/submit'].includes(url);
    if(!maker&&url!=='/pilot-api/decision')fail(404,'Unknown route.');
    const u=authorize(req,maker?'Maker':'Approver');
    if(body.revision!==s.revision)fail(409,'The assessment changed. Refresh before retrying.');
    try{
     if(url==='/pilot-api/save'){
      if(!['Draft','Returned'].includes(s.review.status))fail(409,'The submitted revision is frozen.');
      const draft=body.useDemo?{input:marginReplayCase(),narrative:example,sourceFiles:{},changes:[]}:body.draft;
      if(!draft?.input||!draft.narrative||typeof draft.narrative!=='object')fail(400,'Provide an input snapshot and narrative.');
      reportPack(draft.input,draft.narrative);
      s.draft=draft;
      s.drafts.push({revision:s.revision+1,actor:u.email,at:new Date().toISOString(),draft});
      record(s,'Save draft',u.email,{revision:s.revision+1});
     }else{
      if(url==='/pilot-api/submit'){
       if(!s.draft)fail(409,'Save the draft first.');
       s.review=await submitReview(s.review,u.role,s.draft,body.comment);
      }else{
       const submission=s.review.submissions.at(-1);
       const submitted=s.review.events.findLast(e=>e.action==='Submit');
       if(!submission||!submitted?.actor||submitted.actor===u.email)fail(403,'A separate named Approver is required.');
       s.review=await decideReview(s.review,u.role,body.decision,body.comment);
      }
      const last=s.review.events.at(-1);last.actor=u.email;
      record(s,last.action,u.email,{hash:last.hash,revision:s.revision+1});
     }
    }catch(e){if(e.status)throw e;fail(422,e.message);}
    s.revision++;await persist(s);send(200,{revision:s.revision,review:s.review});
   });
  }catch(e){if(!e.status)console.error(e);if(!res.headersSent)send(e.status??500,{error:e.status?e.message:'The pilot service could not complete the request.'});}
 };
}
