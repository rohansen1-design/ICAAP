import {calculate,fields,version,rulebook} from './engine.mjs';
import {demo,treasuryDemo,derivativeDemo} from './demo.mjs';
const $=id=>document.getElementById(id);
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=structuredClone;
const amount=x=>typeof x==='number'&&Number.isFinite(x)?new Intl.NumberFormat('en-IN',{maximumFractionDigits:4}).format(x):'—';
const key='icaap.v2.pilot4.audited';
const fresh=()=>({asOf:'2026-10-07',facilities:[],guarantees:[],treasury:[],derivatives:[],finance:{},plan:{},controls:{},sources:[]});
let data=fresh(),history=[],actor='Demo Maker',role='Maker',active='data',dirty=false,selected=null,comparison=false,newDraft=false;
try{const stored=JSON.parse(localStorage.getItem(key)||'null');if(stored){history=stored;data=clone(history.at(-1).data);}}catch{/* Start a new local draft if saved data cannot be opened. */}
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(typeof x==='string'?x:JSON.stringify(x))))).map(b=>b.toString(16).padStart(2,'0')).join('');
const notice=message=>{$('notice').textContent=message;$('notice').className='notice';};
const card=(h,body)=>'<div class="card"><h2>'+escape(h)+'</h2>'+body+'</div>';
const table=(heads,rows)=>'<div class="table"><table><thead><tr>'+heads.map(h=>'<th>'+escape(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+escape(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const controls={drawn:'Control: drawn balances',undrawn:'Control: undrawn balances',guaranteeAmount:'Control: guarantee amounts',fxAssetTotal:'Treasury control: gross assets (₹ crore)',fxLiabilityTotal:'Treasury control: gross liabilities (₹ crore)',derivativeNotional:'OTC total effective notional (₹ crore)',derivativeMtm:'OTC total signed MTM (₹ crore)'};
const names={income1:'Year 1 net profit',income2:'Year 2 net profit',income3:'Year 3 net profit',expense1:'Year 1 operating expenses',expense2:'Year 2 operating expenses',expense3:'Year 3 operating expenses',provision1:'Year 1 provisions and contingencies',provision2:'Year 2 provisions and contingencies',provision3:'Year 3 provisions and contingencies',excluded1:'Year 1 net ¶216 exclusions',excluded2:'Year 2 net ¶216 exclusions',excluded3:'Year 3 net ¶216 exclusions',paidUp:'Paid-up eligible common equity',eligibleReserves:'Eligible reserves',scopeEvidence:'Evidence for treasury and capital scope',distribution:'Profit payout (%)',rwaGrowth:'Annual exposure / RWA growth (%)',guaranteeRecovery:'Baseline guarantee recovery (%)',weakRecovery:'Weakened guarantee recovery (%)',baseLgd:'LGD before guarantee (%)',defaultRate:'Incremental default scenario (%)',drawn:'Drawn (₹ crore)',undrawn:'Drawable undrawn (₹ crore)',propertyValue:'Realisable property value (₹ crore)',sanctionAmount:'Sanction amount (₹ crore)',wasRated:'Previously rated, then unrated?',systemExposure:'Banking-system aggregate (₹ crore)',bankExposure:'Own-bank aggregate (₹ crore)',aggregateBasisConfirmed:'Aggregates use comparable basis/date?',treasuryScope:'Treasury/CCR/CVA scope',otherCapitalScope:'AT1/Tier 2 and complex deductions scope'};
const lock=()=>role!=='Maker'||(['Submitted','Approved'].includes(history.at(-1)?.status)&&!newDraft);
const disabled=()=>lock()?' disabled':'';
const input=(group,k,value,i='')=>'<label>'+escape(names[k]||controls[k]||k)+'<input data-group="'+group+'" data-index="'+i+'" data-key="'+k+'" value="'+escape(value)+'"'+disabled()+'></label>';
const fieldsHtml=(group,obj,keys,i='')=>'<div class="fields">'+keys.map(k=>input(group,k,obj[k],i)).join('')+'</div>';
function csvRows(text){
 const rows=[];let row=[],cell='',inQuotes=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(inQuotes&&text[i+1]==='"'){cell+='"';i++;}else inQuotes=!inQuotes;}
 else if(!inQuotes&&c===','){row.push(cell);cell='';}
 else if(!inQuotes&&c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}
 else cell+=c;}
 if(inQuotes)throw Error('A quoted CSV field is not closed.');
 if(cell||row.length){row.push(cell.replace(/\r$/,''));rows.push(row);}
 return rows.filter(r=>r.some(x=>x.trim()));
}
const pending={};
function dataUI(){
 $('data').innerHTML=card('Assessment scope','<p>Use a domestic commercial bank, reporting date 7 October 2026. Amounts are INR crore. Blank values stay unresolved.</p><label>Reporting date<input data-group="root" data-key="asOf" type="date" value="'+escape(data.asOf)+'"'+disabled()+'></label>')
 +Object.keys(fields).map(g=>{
 const draft=pending[g]; if(['treasury','derivatives'].includes(g)&&!data[g])data[g]=[];
 const map=draft?'<div class="card nested"><h3>Map '+escape(draft.name)+'</h3><div class="fields">'+fields[g].map(k=>'<label>'+escape(names[k]||k)+'<select data-map="'+g+'" data-key="'+k+'"><option value="">Select a column</option>'+draft.head.map((h,i)=>'<option value="'+i+'"'+(String(i)===draft.mapping[k]?' selected':'')+'>'+escape(h)+'</option>').join('')+'</select></label>').join('')+'</div><div class="actions"><button data-apply="'+g+'">Import mapped rows</button></div></div>':'';
 const records=Array.isArray(data[g])?data[g].map((x,i)=>'<details><summary>'+escape(x.id||'New record')+' · '+escape(x.borrower||x.provider||'')+'</summary>'+fieldsHtml(g,x,fields[g],i)+'</details>').join(''):fieldsHtml(g,data[g],fields[g]);
 return card({facilities:'CBS facilities',guarantees:'Guarantees and legal evidence',treasury:'Treasury FX spot positions',derivatives:'OTC derivatives',finance:'Finance and treasury scope',plan:'Business plan and stress assumptions'}[g],'<div class="actions"><button data-template="'+g+'">Download CSV template</button>'+(Array.isArray(data[g])?'<button data-add="'+g+'"'+disabled()+'>Add record</button>':'')+'</div><label>Upload CSV<input data-upload="'+g+'" type="file" accept=".csv,text/csv"'+disabled()+'></label>'+map+records);
 }).join('')+card('Independent reconciliation controls',fieldsHtml('controls',data.controls,Object.keys(controls)));
}
function questionsUI(result){
 $('questions').innerHTML=result.issues.length?result.issues.map(x=>{
 const derivative=x.kind==='CCR/CVA evidence'?(data.derivatives||[]).findIndex(y=>y.id===x.id):-1;
 const treasury=(data.treasury||[]).findIndex(y=>y.id===x.id);
 const fi=data.facilities.findIndex(y=>y.id===x.id),gi=data.guarantees.findIndex(y=>y.id===x.id);
 const g=derivative>=0?'derivatives':treasury>=0?'treasury':fi>=0?'facilities':gi>=0?'guarantees':({Finance:'finance',Plan:'plan',Scope:'finance',Reconciliation:'controls',Assessment:'root'}[x.id]);
 const entry=derivative>=0?data.derivatives[derivative]:treasury>=0?data.treasury[treasury]:fi>=0?data.facilities[fi]:gi>=0?data.guarantees[gi]:g==='root'?data:data[g];
 const i=derivative>=0?derivative:treasury>=0?treasury:fi>=0?fi:gi>=0?gi:'';
 const editable=entry&&x.field!=='facilities'?input(g,x.field,entry[x.field],i):'<p>Update the source file and reimport it.</p>';
 return '<article class="card question"><p class="label">'+escape(x.kind)+' · '+escape(x.id)+'</p><h3>'+escape(x.question)+'</h3>'+editable+'</article>';
 }).join(''):card('Ready for review','All required inputs and controls for the supported scope pass.');
}
function metric(label,x){return '<div class="card"><span>'+escape(label)+'</span><strong class="money">'+amount(x)+'</strong></div>';}
function resultsUI(r){
 const rows=r.workings.map(w=>[w.id,amount(w.ead),amount(w.ltv),w.blocked?'Open question':amount(w.rw),w.blocked?'—':amount(w.before),w.blocked?'—':amount(w.covered),w.blocked?'—':amount(w.after),w.reference||'—']);
 $('results').innerHTML='<p class="small">'+escape(rulebook)+' · '+escape(version)+' · amounts in ₹ crore.</p>'
 +(r.issues.length?'<p class="warning">Results with open prerequisites are withheld. Resolve the questions before submission.</p>':'')
 +'<div class="grid">'+metric('Credit RWA',r.creditRwa)+metric('Total RWA',r.finance.totalRwa)+metric('Pillar 1 minimum capital at 9%',r.finance.minimumCapital)+metric('Opening total capital ratio (%)',r.finance.ratio)+'</div>'
 +card('Reconciliation',table(['Control','Source total','Imported total'],r.summaries.map(x=>[x.key,amount(x.expected),amount(x.actual)])))
 +card('Facility-level Pillar 1 workings',table(['Facility','EAD','LTV %','RW %','RWA before','CRM recognised','RWA after','Basis'],rows)+r.workings.map(w=>'<details><summary>'+escape(w.id)+' · calculation inputs and rule</summary><p>¶84 / Table 15: EAD = drawn + undrawn × CCF. CCF: '+amount(w.ccf)+'%. Substitution: unprotected EAD × borrower RW + recognised cover × guarantor RW.</p><p>'+escape(w.steps.join(' | '))+'</p><pre>'+escape(JSON.stringify(w.inputs,null,2))+'</pre></details>').join(''))
 +card('OTC counterparty default risk and CVA','<p>'+escape(r.ccr.reference)+'. CCR default RWA '+amount(r.ccr.defaultRwa)+' crore; CVA charge '+amount(r.ccr.cvaCharge)+' crore; CVA RWA '+amount(r.ccr.cvaRwa)+' crore.</p>'+table(['Trade','RC','Add-on %','PFE','Gross EAD','Incurred CVA loss','Default EAD','Risk weight %','Default RWA'],r.ccr.working.map(x=>[x.id,...[x.rc,x.factor*100,x.pfe,x.eadBefore,x.incurredCvaLoss,x.eadDefault,x.riskWeight,x.defaultRwa].map(amount)]))+table(['Counterparty','Maturity','Discount factor','Gross EAD','Discounted EAD','Weight %','Weighted contribution'],r.ccr.counterparties.map(x=>[x.borrower,...[x.maturity,x.discount,x.eadBefore,x.discountedEad,x.weight*100,x.weighted].map(amount)]))+'<p>'+escape(r.ccr.formula||'')+'</p>')
 +card('FX market risk',r.market.reference?'<p>'+escape(r.market.reference)+'. Net by currency; take the larger of long and absolute short totals, then the higher of actual or approved limit. Capital charge is 9%.</p>'+table(['Source row','Currency','Side','Millions','INR spot','INR crore','Benchmark'],r.market.working.map(x=>[x.id,x.currency,x.side,amount(x.foreignMillions),amount(x.rate),amount(x.inrCrore),x.evidence]))+table(['Currency','Net INR crore'],r.market.positions.map(x=>[x.currency,amount(x.net)]))+table(['Long','Absolute short','Actual NOOP','Approved limit','FX RWA','FX charge'],[[r.market.long,r.market.short,r.market.actual,r.market.limit,r.market.rwa,r.market.charge].map(amount)]):'<p>No supported FX spot calculation for the selected treasury scope.</p>')
 +card('Eligible capital and operational risk','<p>Simple CET1-only perimeter. Eligible equity + reserves − deductions. Operational risk BIA at ¶214–217: 15% × average positive gross income; RWA equivalent at 9%.</p>'+table(['CET1','Gross income history','Positive years','BIA charge','Op risk RWA'],[[amount(r.finance.cet1),r.finance.gi.map(amount).join(', '),r.finance.positive.length,amount(r.finance.opCharge),amount(r.finance.opRwa)]]))
 +card('Pillar 1 minima and capital conservation buffer',r.conservation?'<p>¶251: use CET1 to meet the CET1, Tier 1 and total capital minima before assigning the remaining CET1 to the conservation buffer. This table is before institution-specific buffers and is not a dividend approval.</p>'+table(['Period','CET1 headroom','Tier 1 headroom','Total headroom','Buffer shortfall','Conserve %'],[['Opening',r.conservation],...r.projections.map(y=>['Stress year '+y.year,y.stressConservation])].map(([label,c])=>[label,...[c.headroom.cet1,c.headroom.tier1,c.headroom.total,c.bufferShortfall].map(amount),c.belowMinimum?'Below minimum':amount(c.conservationRate)])):'<p>Complete the applicable Pillar 1 calculations first.</p>')
 +card('Pillar 2 · residual CRM sensitivity','<p>Bank methodology pilot. Hold the stressed defaulted EAD and gross LGD constant. Residual need = weak-protection loss − baseline-protection loss. Approval of the method is required.</p>'+table(['Facility','Defaulted EAD','Covered defaulted EAD','Gross loss','Baseline loss','Weaker CRM loss','Residual'],r.risk.map(x=>[x.id,...[x.defaulted,x.coveredDefault,x.unmitigatedLoss,x.baseLoss,x.weakLoss,x.residual].map(amount)]))+'<p>Standalone residual estimate: <strong>'+(r.risk.length?amount(r.addOn):'—')+'</strong>. In the weak-protection projection it is already in stress loss, so the separate overlapping add-on is zero.</p>')
 +card('Static reverse stress',r.reverse?'<p>Opening CET1 minus 9% of opening RWA gives headroom of ₹ '+amount(r.reverse.openingHeadroom)+' crore. Loss capacity is ₹ '+amount(r.reverse.lossCapacity)+' crore, or '+amount(r.reverse.scenarioMultiple)+' times the selected stress loss at unchanged RWA.</p>':'<p>Complete the capital and stress inputs.</p>')
 +card('Forward capital and stress projections','<p>Opening CET1 plus retained profit less stress loss, rolled forward annually. Credit RWA scales with the approved portfolio growth assumption; operational and FX market RWA are unchanged. This aggregate projection holds portfolio mix and risk weights constant.</p>'+table(['Year','RWA','Profit','Distribution','Stress loss','Base CET1','Stressed CET1','Base ratio %','Stressed ratio %','Standalone residual','Separate residual in stress','Stressed headroom at 9%'],r.projections.map(y=>[y.year,...[y.rwa,y.profit,y.dividends,y.stressLoss,y.baseCapital,y.stressedCapital,y.baseRatio,y.stressedRatio,y.standaloneResidual,y.netResidualInStress,y.stressedHeadroomAt9].map(amount)])));
}
function reviewUI(r){
 const last=history.at(-1);
 $('review').innerHTML=card('Maker and Approver (simulation)','<p>Saved revisions are hash-linked in this browser. Review actions require a different simulated role and name. This local demo does not authenticate users or provide bank-grade storage.</p><div class="fields"><label>Role<select id="role"><option>Maker</option><option'+(role==='Approver'?' selected':'')+'>Approver</option></select></label><label>Actor name<input id="actor" value="'+escape(actor)+'"></label><label>Reason required<textarea id="reason"></textarea></label></div><div class="actions"><button data-event="Draft"'+disabled()+'>Save revision</button><button data-event="Submitted"'+(lock()||!r.complete?' disabled':'')+'>Submit complete run</button><button data-event="Approved"'+(role!=='Approver'||last?.status!=='Submitted'?' disabled':'')+'>Approve saved run</button><button data-event="Returned"'+(role!=='Approver'||last?.status!=='Submitted'?' disabled':'')+'>Return to Maker</button><button id="new-draft"'+(role!=='Maker'||last?.status!=='Approved'||newDraft?' disabled':'')+'>Start next draft</button><button id="export">Export audit package</button></div>')
 +card('Revision history',history.length?table(['#','Time (UTC)','Actor','Status','Reason','Hash'],history.map((x,i)=>[i+1,x.time,x.actor,x.status,x.reason,x.hash.slice(0,12)])):'No saved revisions.')
 +card('Compare and reproduce','<div class="actions"><select id="revision" aria-label="Revision">'+history.map((x,i)=>'<option value="'+i+'"'+(selected===i?' selected':'')+'>Revision '+(i+1)+' · '+escape(x.status)+'</option>').join('')+'</select><button id="compare"'+(!history.length?' disabled':'')+'>Compare with previous</button><button id="verify"'+(!history.length?' disabled':'')+'>Verify history and reproduce</button></div>'+(comparison&&history.length?comparisonHtml(selected??0):''));
}
function comparisonHtml(i){
 const cur=history[i],prev=history[i-1];
 if(!prev)return '<p>This is the first saved revision.</p>';
 const changes=[];
 function walk(a,b,path){if(JSON.stringify(a)===JSON.stringify(b))return;if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const k of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[k],b[k],path+'.'+k);}else changes.push([path,JSON.stringify(a)??'—',JSON.stringify(b)??'—']);}
 walk(prev.data,cur.data,'Inputs');return table(['Field','Previous','Selected'],changes);
}
function render(){const r=calculate(data);$('status').textContent=(dirty?'Unsaved draft':history.at(-1)?.status||'Draft')+' · '+r.issues.length+' open items';dataUI();questionsUI(r);resultsUI(r);reviewUI(r);for(const el of document.querySelectorAll('main>section'))el.hidden=el.id!==active;}
function change(x){const {group,key,index}=x.dataset;if(lock())return;const o=group==='root'?data:index!==undefined&&index!==''?data[group][Number(index)]:data[group];if(o){o[key]=x.value;dirty=true;const count=calculate(data).issues.length;$('status').textContent='Unsaved draft · '+count+' open items';}}
document.addEventListener('change',async e=>{
 const x=e.target;
 try{
 if(x.matches('[data-group]')){change(x);if(active!=='data')render();}
 if(x.id==='role'){role=x.value;actor='Demo '+role;render();}
 if(x.id==='actor')actor=x.value.trim();
 if(x.id==='revision')selected=Number(x.value);
 if(x.dataset.map)pending[x.dataset.map].mapping[x.dataset.key]=x.value;
 if(x.dataset.upload&&x.files[0]&&!lock()){
  const file=x.files[0];if(file.size>5*1024*1024)throw Error('Pilot CSV limit is 5 MB.');
  const raw=await file.text(),rows=csvRows(raw.replace(/^\uFEFF/,''));
  const head=rows.shift()?.map(s=>s.trim());if(!head?.length||!rows.length||new Set(head).size!==head.length)throw Error('CSV requires unique headers and at least one data row.');
  if(rows.length>500||rows.some(row=>row.length!==head.length))throw Error('Use up to 500 rows, each with the same number of columns as the header.');
  pending[x.dataset.upload]={name:file.name,raw,head,rows,sha:await digest(raw),mapping:Object.fromEntries(fields[x.dataset.upload].map(k=>[k,head.includes(k)?String(head.indexOf(k)):'']))};render();
 }
 }catch(err){notice(err.message);}
});
const download=(filename,txt,type)=>{const url=URL.createObjectURL(new Blob([txt],{type})),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
let saving=false;
document.addEventListener('click',async e=>{
 const x=e.target.closest('button');if(!x)return;
 try{
 if(x.dataset.tab){active=x.dataset.tab;for(const b of document.querySelectorAll('nav button'))b.classList.toggle('active',b===x);render();}
 if(['demo','treasury-demo','derivative-demo'].includes(x.id)&&!lock()){data=clone(x.id==='demo'?demo:x.id==='treasury-demo'?treasuryDemo:derivativeDemo);dirty=true;render();notice('Synthetic data is staged. Save a revision to keep this draft.');}
 if(x.dataset.template){const g=x.dataset.template;download(g+'.csv',fields[g].join(',')+'\r\n','text/csv');}
 if(x.dataset.add&&!lock()){data[x.dataset.add].push({});dirty=true;render();}
 if(x.dataset.apply&&!lock()){
  const g=x.dataset.apply,p=pending[g];const values=Object.values(p.mapping).filter(v=>v!=='');
  if(!values.length||new Set(values).size!==values.length)throw Error('Map at least one field and use each source column at most once.');
  if(!Array.isArray(data[g])&&p.rows.length!==1)throw Error('Finance and plan must each be provided as exactly one row.');
  const records=p.rows.map(row=>Object.fromEntries(fields[g].map(k=>[k,p.mapping[k]===''?'':(row[Number(p.mapping[k])]??'').trim()])));
  data[g]=Array.isArray(data[g])?records:records[0];data.sources=[...data.sources.filter(y=>y.group!==g),{group:g,name:p.name,sha256:p.sha,mapping:p.mapping,raw:p.raw}];delete pending[g];dirty=true;render();notice('Imported. Check reconciliation and open questions.');
 }
 if(x.dataset.event&&!saving){
  const status=x.dataset.event,prev=history.at(-1),reason=$('reason').value.trim();
  if(!reason||!actor)throw Error('Enter an actor name and a reason.');
  if((status==='Draft'||status==='Submitted')&&lock())throw Error('This revision is locked.');
  if(['Approved','Returned'].includes(status)&&(role!=='Approver'||prev?.status!=='Submitted'||prev.actor.toLowerCase()===actor.toLowerCase()))throw Error('Use a different simulated Approver to review a submitted revision.');
  const snapshot=clone(['Approved','Returned'].includes(status)?prev.data:data),result=calculate(snapshot);
  if(status==='Submitted'&&!result.complete)throw Error('Resolve the open questions before submission.');
  saving=true;try{
   const event={status,actor,role,reason,time:new Date().toISOString(),previous:prev?.hash||'',version,rulebook,data:snapshot,result};
   event.hash=await digest(event);
   const updated=[...history,event];localStorage.setItem(key,JSON.stringify(updated));history=updated;data=clone(snapshot);dirty=false;newDraft=false;render();notice('Saved '+status.toLowerCase()+' revision '+history.length+'.');
  }finally{saving=false;}
 }
 if(x.id==='new-draft'&&role==='Maker'&&history.at(-1)?.status==='Approved'){newDraft=true;dirty=true;render();notice('New draft opened from approved inputs. Prior approved revisions remain in history.');}
 if(x.id==='compare'){comparison=true;render();}
 if(x.id==='verify'){
  let previous='';for(const event of history){const {hash,...body}=event;if(body.previous!==previous||await digest(body)!==hash)throw Error('Revision chain verification failed.');previous=hash;}
  const event=history[selected??0];if(JSON.stringify(calculate(event.data))!==JSON.stringify(event.result))throw Error('Result differs from the saved calculation.');
  notice('Revision chain verified. Selected revision reproduced using the current pilot engine.');
 }
 if(x.id==='export')download('ICAAP_v2_Audit.json',JSON.stringify({version,rulebook,history,workingDraft:data,result:calculate(data)},null,2),'application/json');
 }catch(err){notice(err.message);}
});
render();
