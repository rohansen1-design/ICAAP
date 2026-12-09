import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {initial,roleFor,transition} from '../../../lib/workflow.mjs';
import {sha} from '../../../lib/engine.mjs';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function context(req:Request){
 let u=await getChatGPTUser();
 const demo=new URL(req.url).searchParams.get('mode')!=='bank';
 if(!u&&process.env.NODE_ENV==='development'&&demo)u={userId:'preview-owner',email:'preview@example.test',displayName:'Preview owner',fullName:null};
 if(!u)throw new Error('Sign in with ChatGPT to use this workspace.');
 if(!env.DB)throw new Error('The application database is unavailable.');
 return {user:{id:u.userId,email:u.email},demo,key:demo?'demo:'+u.userId:'bank',db:env.DB};
}
async function latest(db:D1Database,key:string){return db.prepare('SELECT * FROM revisions WHERE workspace = ? ORDER BY version DESC LIMIT 1').bind(key).first<any>();}
async function insert(db:D1Database,key:string,version:number,state:unknown,event:unknown,previousHash:string){const text=JSON.stringify(state),ev=JSON.stringify(event),at=new Date().toISOString();const hash=await sha(previousHash+'\n'+text+'\n'+ev);await db.prepare('INSERT INTO revisions (workspace,version,state,event,previous_hash,hash,created_at) VALUES (?,?,?,?,?,?,?)').bind(key,version,text,ev,previousHash,hash,at).run();return {version,state:text,event:ev,previous_hash:previousHash,hash,created_at:at};}
export async function GET(req:Request){try{
 const {user,demo,key,db}=await context(req);let row=await latest(db,key);
 if(!row){try{row=await insert(db,key,1,initial(user,demo),{action:'create',actor:user.id,actualUser:user.email,role:demo?'Maker':'Admin',reason:demo?'Created isolated synthetic demonstration':'Created bank assessment workspace',demo,at:new Date().toISOString(),changes:[]},'GENESIS');}catch{row=await latest(db,key);if(!row)throw new Error('Could not initialise the workspace.');}}
 const state=JSON.parse(row.state),persona=new URL(req.url).searchParams.get('persona');
 const history=await db.prepare('SELECT version,event,previous_hash,hash,created_at FROM revisions WHERE workspace=? ORDER BY version DESC LIMIT 100').bind(key).all<any>();
 return reply({state,version:row.version,hash:row.hash,user,role:roleFor(state,user,demo,persona),demo,history:history.results.map(r=>({...r,event:JSON.parse(r.event)}))});
 }catch(e){return reply({error:(e as Error).message},401);}}
export async function POST(req:Request){try{
 const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)return reply({error:'Cross-origin changes are not permitted.'},403);
 if(Number(req.headers.get('content-length')||0)>200000)return reply({error:'Request too large'},413);
 const {user,demo,key,db}=await context(req);const raw=await req.text();if(raw.length>200000)return reply({error:'Request too large'},413);const body=JSON.parse(raw);const row=await latest(db,key);if(!row)return reply({error:'Open the workspace first.'},400);if(body.version!==row.version)return reply({error:'A newer revision exists. Reload the workspace before saving.'},409);
 const {state,event}=await transition(JSON.parse(row.state),body,user,demo);
 try{await insert(db,key,row.version+1,state,event,row.hash);}catch{return reply({error:'Another user saved first. Reload and apply your change again.'},409);}
 if(body.action==='export'){
 const records=await db.prepare('SELECT * FROM revisions WHERE workspace=? ORDER BY version').bind(key).all<any>();let previous='GENESIS',verified=true;
 for(const r of records.results){if(r.previous_hash!==previous||await sha(r.previous_hash+'\n'+r.state+'\n'+r.event)!==r.hash)verified=false;previous=r.hash;}
 return reply({exportedAt:new Date().toISOString(),chainVerified:verified,description:'Application-level append-only hash chain. External anchoring and bank retention controls are required for tamper-resistant archival.',revisions:records.results.map(r=>({...r,state:JSON.parse(r.state),event:JSON.parse(r.event)}))});}
 return reply({ok:true});
 }catch(e){return reply({error:(e as Error).message},400);}}
