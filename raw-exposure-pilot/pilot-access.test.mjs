import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {createPilotAccess} from './pilot-access.mjs';
import {aprilDemo} from './april-2027.mjs';
import {replayApril} from './april-2027-review.mjs';
import {verifySubmission} from './report-pack.mjs';

test('named sessions, review authorisation, revision conflicts and restart persistence',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'icaap-pilot-'));
 const origin='http://127.0.0.1:8822';
 let ownerCode;
 let handler=await createPilotAccess(dir,origin,m=>ownerCode=m.split(' ').at(-1));
 const server=createServer((req,res)=>handler(req,res,req.url));
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const address='http://127.0.0.1:'+server.address().port;
 const password='synthetic test password 123';
 const request=async(route,body,cookie='',from=origin)=>{
  const res=await fetch(address+'/pilot-api/'+route,{headers:{origin:from,cookie,'Content-Type':'application/json'},
   ...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})});
  return {status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 };
 try{
  assert.equal((await request('work')).status,401);
  const activate=(email,code)=>request('activate',{email,password,code});
  const login=async email=>(await request('login',{email,password})).cookie;
  const owner='owner@example.test',maker='maker@example.test',approver='reviewer@example.test';
  assert.equal((await activate(owner,ownerCode)).status,201);
  const o=await login(owner);
  for(const [email,role] of [[maker,'Maker'],[approver,'Approver']]){
   const issued=await request('invite',{email,role},o);
   assert.equal((await activate(email,issued.data.code)).status,201);
   assert.equal((await activate(email,issued.data.code)).status,400);
  }
  let m=await login(maker),a=await login(approver);
  assert.ok(a&&m&&m!==a);
  assert.equal((await request('save',{revision:0,useDemo:true},a)).status,403);
  assert.equal((await request('save',{revision:0,useDemo:true},m,'https://example.test')).status,403);
  assert.equal((await request('save',{revision:0,useDemo:true},m)).status,200);
  assert.equal((await request('save',{revision:0,useDemo:true},m)).status,409);
  assert.equal((await request('submit',{revision:1,comment:'Ready for review'},m)).status,200);
  assert.equal((await request('decision',{revision:2,comment:'Self approve',decision:'Approve'},m)).status,403);
  assert.equal((await request('verify',{},a)).status,200);
  assert.equal((await request('decision',{revision:2,comment:'Please revisit scope',decision:'Return'},a)).status,200);
  assert.equal((await request('save',{revision:3,useDemo:true},m)).status,200);
  assert.equal((await request('submit',{revision:4,comment:'Scope updated'},m)).status,200);
  assert.equal((await request('decision',{revision:5,comment:'Reproduced',decision:'Approve'},a)).status,200);
  const april=aprilDemo();
  delete april.facilities[1].ratingHistory;
  assert.equal((await request('april/work')).status,401);
  assert.equal((await request('april/save',{revision:0,data:april},a)).status,403);
  assert.equal((await request('april/save',{revision:0,data:april},m)).status,200);
  assert.equal((await request('april/work',undefined,a)).data.draft,null);
  assert.equal((await request('april/submit',{revision:1,comment:'Ready'},m)).status,422);
  assert.equal((await request('april/save',{revision:0,data:aprilDemo()},m)).status,409);
  assert.equal((await request('april/save',{revision:1,data:aprilDemo()},m)).status,200);
  assert.equal((await request('april/submit',{revision:2,comment:'NBFC evidence resolved'},m)).status,200);
  assert.equal((await request('april/save',{revision:3,data:april},m)).status,409);
  const decision={revision:3,comment:'Reviewed',decision:'Approve'};
  assert.equal((await request('april/decision',decision,m)).status,403);
  assert.equal((await request('april/export',{revision:3},a)).status,409);
  assert.equal((await request('april/decision',{...decision,decision:'Return'},a)).status,200);
  assert.equal((await request('april/submit',{revision:4,comment:'Reconciled source totals'},m)).status,200);
  assert.equal((await request('april/decision',{...decision,revision:5},a)).status,200);
  handler=await createPilotAccess(dir,origin);
  assert.equal((await request('work',undefined,a)).status,401);
  a=await login(approver);
  const approved=await request('april/export',{revision:6},a);
  assert.equal(approved.status,200);
  assert.equal(approved.data.status,'Approved');
  assert.equal(approved.data.submissions.length,2);
  assert.equal(approved.data.drafts.length,2);
  const last=approved.data.submissions.at(-1);
  assert.equal(replayApril(last).credit.creditRwa,641.24);
  assert.equal(replayApril(last).fx.result.capitalCharge,.72);
  assert.ok(Math.abs(replayApril(last).ccr.rwa-4.927254625645502)<1e-8);
  assert.equal(approved.data.audit.at(-1).actor,approver);
  last.payload.data.facilities[0].drawn++;
  assert.throws(()=>replayApril(last),/integrity/);
  const exported=await request('export',{},a);
  assert.equal(exported.status,200);
  const {evidence}=exported.data;
  assert.deepEqual(evidence.events.map(x=>x.actor),[maker,approver,maker,approver]);
  assert.equal(evidence.drafts.length,2);
  assert.equal(evidence.submissions.length,2);
  assert.equal((await verifySubmission(evidence.submissions.at(-1))).irrbb.ready,true);
 }finally{
  await new Promise(ok=>server.close(ok));
  await rm(dir,{recursive:true,force:true});
 }
});
