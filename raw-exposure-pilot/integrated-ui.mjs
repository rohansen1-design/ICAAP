import {reviewFields} from './regulatory-engine/rule-applicability.mjs';
import {replayFields} from './regulatory-engine/margin-replay.mjs';
import {marginLookbackFields} from './regulatory-engine/margin-lookback.mjs';
import {actionFields} from './regulatory-engine/capital-liquidity.mjs';
import {liquidityFields} from './regulatory-engine/liquidity-stress.mjs';
import {annexFxFields} from './regulatory-engine/fx-market-stress.mjs';
import {annexIrFields} from './regulatory-engine/ir-market-stress.mjs';
import {segmentDefaultFields} from './regulatory-engine/segment-default-shock.mjs';
import {groupDefaultFields} from './regulatory-engine/group-default-shock.mjs';
import {singleNameFields} from './regulatory-engine/single-name-shock.mjs';
import {ratingShockFields} from './regulatory-engine/rating-shock.mjs';
import {collateralShockFields} from './regulatory-engine/collateral-shock.mjs';
import {restructuredFields} from './regulatory-engine/restructured-shock.mjs';
import {targetedFields} from './regulatory-engine/npa-targets.mjs';
import {shockFields} from './regulatory-engine/npa-shock.mjs';
import {npaFields,specialNpaFields} from './regulatory-engine/npa.mjs';
import {capitalFields} from './regulatory-engine/eligible-capital.mjs';
import {irrbbFields} from './irrbb.mjs';
import {prompts,reportPack,newReview,submitReview,decideReview,verifySubmission} from './report-pack.mjs';
import {example,reportBody,exportHtml} from './report-view.mjs';
import {fields} from './engine.mjs';
import {runIntegrated,integrationFields} from './integrated.mjs';
import {integratedDerivativeCase,twoSwapCase,multiSetCase,forwardCase,irrbbCase,eligibleCapitalCase,npaCase,npaCollateralCase,npaShockCase,targetedNpaCase,restructuredNpaCase,collateralShockCase,ratingShockCase,singleNameShockCase,groupDefaultCase,segmentDefaultCase,marketAnnexCase,equityAnnexCase,liquidityAnnexCase,capitalLiquidityCase,marginLookbackCase,marginReplayCase} from './integrated-demo.mjs';
const $=id=>document.getElementById(id);
const enc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>typeof x==='number'?Number.isFinite(x)?x.toLocaleString('en-IN',{maximumFractionDigits:4}):'—':x??'—';
const table=(h,rs)=>'<div class="table"><table><thead><tr>'+h.map(v=>'<th>'+enc(v)+'</th>').join('')+'</tr></thead><tbody>'+rs.map(row=>'<tr>'+row.map(v=>'<td>'+enc(fmt(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const card=(title,html)=>'<article class="card"><h2>'+enc(title)+'</h2>'+html+'</article>';
const groups={
 facilities:[...fields.facilities,'currency'],guarantees:fields.guarantees,finance:fields.finance.filter(k=>!['paidUp','eligibleReserves','deductions'].includes(k)).concat('forwardScope'),
 plan:fields.plan,controls:Object.keys(integratedDerivativeCase.controls),...integrationFields,...irrbbFields,...capitalFields,...shockFields,...targetedFields,...restructuredFields,...collateralShockFields,...ratingShockFields,...singleNameFields,...groupDefaultFields,...segmentDefaultFields,...annexFxFields,...annexIrFields,...liquidityFields,...actionFields,...marginLookbackFields,...replayFields,...reviewFields
};
const sections={facilities:'CBS facilities and commitments',guarantees:'Guarantee evidence',finance:'Finance and perimeter',plan:'Approved stress assumptions',controls:'Independent source controls',protection:'Collateral register',capital:'Capital source records',positions:'Treasury opening positions',spotTrades:'Settled spot trades',balance:'Balance-sheet and capital controls',derivatives:'Open OTC trade and valuation',irsTerms:'Swap terms and curve',netting:'Legal netting opinion',margin:'Margin statement',irsScenario:'Interest-rate stress approval',secondIrsTerms:'Second swap terms and curve',nettingSet:'Two-trade legal netting review',marginSet:'Netting set margin and settlement',marginSets:'Set margin statements',nettingSets:'Legal set register',marginLedger:'Finance margin accounting',portfolioTerms:'Swap confirmations and curves',forwards:'Open USD/INR forward trades',forwardControls:'Independent forward controls',forwardCurve:'FX forward discount curves',fxScenario:'Approved currency shock',bankingBook:'IRRBB banking-book positions',irrbbCurves:'IRRBB curves and GL controls',irrbbPolicy:'IRRBB policy evidence',capitalInstruments:'Capital instrument and provision register',capitalAdjustments:'Regulatory deduction register',capitalControls:'Independent regulatory capital controls',npaShockPositions:'Shock 1 asset-quality inputs',npaShockControls:'Shared NPA shock inputs and Shock 1 selection',npaSegmentMap:'Facility industry and sector mapping',npaSegmentControls:'Industry and sector opening controls',npaTargetControls:'Shock 2 and 3 selection and ranking',restructuredPositions:'Restructured standard assets',restructuredControls:'Shock 4 selection and controls',collateralShockControls:'Shock 5 collateral depletion controls',ratingShockBorrowers:'Shock 6 borrower ratings and priority',ratingShockControls:'Shock 6 selection and scope',singleNameBorrowers:'Shock 7 opening borrower ranking controls',singleNameLosses:'Shock 7 facility loss assumptions',singleNameControls:'Shared concentration controls and Shock 7 selection',groupMembers:'Shock 8 group member mapping',groupExposureControls:'Shock 8 group exposure controls',groupDefaultControls:'Shock 8 selection and scope',defaultSegmentMembers:'Shock 9 borrower segment mapping',defaultSegmentExposures:'Shock 9 independent segment exposure controls',segmentDefaultControls:'Shock 9 selection and ranking',annexFxControls:'Annex IV FX and reverse stress',annexIrControls:'Annex IV rate shifts and conventions',equityControls:'Trading equity reconciliation and stress selection',equityPositions:'Trading equity inventory',liquidityControls:'Liquidity opening cash and calendar controls',liquidityScenarios:'Liquidity scenario choices and horizons',liquidityPositions:'Liquidity dated positions and cash flows',liquidityReconciliation:'Independent liquidity exposure controls',liquidityActions:'Liquidity sales and secured borrowing',liquidityActionControls:'Combined liquidity management action controls',marginLookbackControls:'Margin look-back scope and controls',marginLookbackSets:'Independent margin set controls',marginLookbackHistory:'Historical scenario margin cash flows',marginReplayControls:'Trade replay scope and market controls',marginReplayTerms:'Reconciled collateral terms',marginReplayFactors:'Historical market factor observations',regulatoryReview:'FX and CVA validation evidence'};
let d=marginReplayCase(),sourceFiles={},changes=[],result,tab='inputs';
const reviewKey='icaap-report-pilot-32';
let review=newReview(),narrative={},role='Maker',busy=false;
try{
 const saved=JSON.parse(localStorage.getItem(reviewKey));
 if(saved){review=saved.review;narrative=saved.narrative;d=saved.input;sourceFiles=saved.sourceFiles;changes=saved.changes;}
}catch{}
const persist=()=>localStorage.setItem(reviewKey,JSON.stringify({review,narrative,input:d,sourceFiles,changes}));
const editable=()=>role==='Maker'&&['Draft','Returned'].includes(review.status)&&!busy;
function renderReview(draftPack){
 const current=review.submissions.at(-1);
 const useSnapshot=!!current&&['Submitted','Approved pilot snapshot'].includes(review.status);
 const pack=useSnapshot?current.payload.pack:draftPack;
 const inputs=Object.entries(prompts).map(([key,label])=>'<label>'+enc(label)+'<textarea data-narrative="'+key+'" '+(editable()?'':'disabled')+'>'+enc(narrative[key])+'</textarea></label>').join('');
 const controls='<label>Review role <select id="report-role"><option '+(role==='Maker'?'selected':'')+'>Maker</option><option '+(role==='Approver'?'selected':'')+'>Approver</option></select></label>'+
 '<p>Local demo roles. Pilot approval records the review decision. The regulatory pack stays in draft.</p>'+
 '<label>Review comment <input id="report-comment"></label>';
 const actions=(editable()?'<button id="load-narrative">Load sample narrative</button> <button id="submit-report">Submit pilot snapshot</button> ':'')+
 (role==='Approver'&&review.status==='Submitted'?'<button id="return-report">Return</button> <button id="approve-report">Approve pilot snapshot</button> ':'')+
 (useSnapshot?'<button id="verify-report">Reproduce snapshot</button> ':'')+
 (review.status==='Approved pilot snapshot'?'<button id="html-report">Download approved pilot report</button> <button id="json-report">Download replay evidence</button> ':'<button id="draft-report">Download draft report</button> ');
 $('report').innerHTML=card('Review · '+review.status,controls+'<div class="actions">'+actions+'</div>'+(!useSnapshot?'<div class="fields">'+inputs+'</div>':'<p>Frozen revision '+review.submissions.length+' · SHA-256 '+enc(current.hash)+'</p>'))+
 card('Review history',table(['Action','Role','Comment','UTC time','Snapshot'],review.events.map(x=>[x.action,x.role,x.comment,x.at,x.hash])))+
 card('Report preview',reportBody(pack));
}
const save=(name,text)=>{const url=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
function csv(group){const cols=groups[group],rows=Array.isArray(d[group])?d[group]:[d[group]];return [cols.join(','),...rows.map(r=>cols.map(k=>quote(r[k])).join(','))].join('\r\n')+'\r\n';}
function parse(text){
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
  else if(!quoted&&c===','){row.push(cell);cell='';}
  else if(!quoted&&c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}
  else cell+=c;
 }
 if(quoted)throw Error('Unclosed quoted field.');
 if(row.length||cell)rows.push([...row,cell.replace(/\r$/,'')]);
 return rows.filter(r=>r.some(x=>x.trim()));
}
function controls(g,i,record,keys){return '<div class="fields">'+keys.map(k=>'<label>'+enc(k)+'<input data-group="'+g+'" data-i="'+i+'" data-key="'+k+'" value="'+enc(record[k])+'"></label>').join('')+'</div>';}
const disclosureRows=result=>result.disclosure?Object.entries(result.disclosure).filter(([k])=>k!=='stressFinalYear').concat(
  [['Final stress year',result.disclosure.stressFinalYear.year],
  ['Final stressed RWA',result.disclosure.stressFinalYear.rwa],['Final stressed capital',result.disclosure.stressFinalYear.stressedCapital],
  ['Final stressed capital ratio %',result.disclosure.stressFinalYear.stressedRatio]]):[];
function render(){
 result=runIntegrated(d);
 $('inputs').innerHTML=card('Source files','<p>Amounts in ₹ crore unless a field specifies foreign currency millions. Download a CSV to see the exact headers. Import replaces that extract in this synthetic case. The reporting date is pinned to 7 October 2026.</p>')+Object.entries(groups).map(([g,keys])=>{
  if(d[g]===undefined)return '';
  const rows=Array.isArray(d[g])?d[g]:[d[g]];
  const visible=['marginLookbackHistory','marginReplayFactors'].includes(g)?rows.slice(0,12):rows;
  return card(sections[g],(visible.length<rows.length?'<p>Showing the first 12 of '+rows.length+' rows. Download CSV to review the complete history.</p>':'')+'<div class="actions"><button data-csv="'+g+'">Download CSV</button><label>Import CSV<input type="file" accept=".csv,text/csv" data-file="'+g+'"></label></div>'+visible.map((r,i)=>'<details><summary>'+enc(r.id||r.setId||r.tradeId||'Fields')+'</summary>'+controls(g,i,r,keys)+'</details>').join(''));
 }).join('');
 const draftPack=reportPack(d,narrative);
 const questions=draftPack.questions;
 $('questions').innerHTML=questions.length?questions.map(q=>{
  const rows=d[q.section],idx=typeof q.row==='number'?q.row:0,record=Array.isArray(rows)?rows[idx]:rows;
  const field=record&&groups[q.section]?.includes(q.field)?controls(q.section,idx,record,[q.field]):'<p>Review the relevant extract under Source extracts.</p>';
  return card(q.effect+' · '+(q.row===null?q.section:q.row),'<p>'+enc(q.message)+'</p>'+field);
 }).join(''):card('Ready for review','All prerequisites for this synthetic perimeter are satisfied.');
 const irs=result.working.irs;
 const market=irs.market;
 const set=irs.ccr?.set;
 const sets=irs.ccr?.sets??irs.partialSets??[];
 const setDetails=sets.length?card('Netting-set reconciliation',table(['Set','Counterparty','Treatment','Gross RC','Recognised RC','PFE','Cash received','Cash posted','CCR RWA','Derivative leverage'],sets.map(x=>[x.id,x.borrower,x.mode,x.grossRc,x.rc,x.pfe,x.collateral,x.posted,x.defaultRwa,x.leverageExposure]))+
 (irs.ccr?.counterparties?table(['Counterparty','CVA EAD','Maturity','Weight','Discounted weighted exposure'],irs.ccr.counterparties.map(x=>[x.borrower,x.exposure,x.maturity,x.weight,x.weighted])):'<p>Completed sets are shown while aggregate results are withheld.</p>')):'';
 const derivative=irs.ready&&irs.active?card('Open INR swaps',table(['Measure','Value'],[
  ['Treatment',set?.mode??'GROSS'],['Gross replacement cost',set?.grossRc??irs.ccr.working[0].rc],['Net replacement cost',set?.netRc],['Net-to-gross ratio',set?.ngr],['Gross CEM add-on',set?.grossPfe??irs.ccr.working[0].pfe],['Recognised PFE',set?.pfe??irs.ccr.working[0].pfe],['Eligible cash margin',set?.collateral],
  ['CCR exposure before incurred CVA',set?.eadBefore??irs.leverageExposure],['Derivative leverage exposure',irs.leverageExposure],['Incurred CVA',set?.incurredCvaLoss??irs.ccr.working[0].incurredCvaLoss],
  ['Default CCR RWA',irs.ccr.defaultRwa],['CVA charge',irs.ccr.cvaCharge],['CVA RWA',irs.ccr.cvaRwa],
  ['Posted cash receivable RWA',irs.ccr.postedReceivableRwa],['Vertical disallowance',market.vertical],['Net general market position',market.net],['Horizontal disallowance',market.disallowance],['Market RWA',market.rwa],
  ['Interest-rate shock (bp)',irs.stressReady?irs.scenario.shockBps:null],['Incremental year-one P&L',irs.stressPnl],
  ['Stressed market RWA',irs.stressed?.rwa]
 ])+table(['Trade','Signed MTM','Gross replacement cost','Gross PFE'],irs.ccr.working.map(x=>[x.id,x.mtm,x.rc,x.pfe]))+
 table(['Trade','Leg','Notional position PV','Modified duration','Weighted position'],
 (market.legs??[market]).flatMap((x,i)=>[
  [irs.ccr.working[i].id,'Fixed',x.fixed.pv,x.fixed.duration,x.fixedWeighted],
  [irs.ccr.working[i].id,'Floating',x.floating.pv,x.floating.duration,x.floatingWeighted]
 ]))+'<p>'+enc(irs.ccr.reference)+' · '+enc(irs.marketReference)+' · '+enc(irs.leverageReference)+'</p>'):
 irs.active?card('Open INR swaps','Withheld. See Questions.'):'';
 const fwd=result.working.forwards;
 const forwardCard=fwd.ready&&fwd.active?card('Open USD/INR forwards',table(['Trade','USD PV millions','INR PV millions','MTM crore','Gross RC','PFE'],fwd.valued.map((x,i)=>[x.id,x.usdPv,x.inrPv,x.mtm,fwd.details[i].row.rc,fwd.details[i].row.pfe]))+
 table(['Currency','Spot INR crore','Forward INR crore','Combined INR crore'],fwd.fx.positions.map(x=>[x.currency,x.spot,x.forward,x.net]))+
 table(['Measure','Value'],[['Forward CCR RWA',fwd.defaultRwa],['Combined CVA RWA',fwd.combined.cvaRwa],['Combined interest rate RWA',fwd.market.rwa],
 ['Forward leverage exposure',fwd.leverageExposure],['FX P&L including spot',fwd.fxPnl],['Stressed FX RWA',fwd.stressedFx?.rwa]])+
 table(['Counterparty','Combined CVA EAD','Effective maturity','Weighted discounted exposure'],fwd.combined.counterparties.map(x=>[x.borrower,x.exposure,x.maturity,x.weighted]))+'<p>'+enc(fwd.reference)+'</p>'):
 fwd.active?card('Open USD/INR forwards','Forward and aggregate outputs withheld. See Questions.'):'';
 const npaRows=result.details.workings.filter(w=>w.npa);
 const npaCard=npaRows.length?card('Non-performing exposures',table(['Facility','Gross','Specific provision','Partial write-off','Borrower or mortgage provision ratio %','Facility provision ratio %','Net before CRM','Eligible cash','Special collateral value','Net after CRM','Risk weight %','RWA','Rule'],
  npaRows.map(w=>[w.id,w.npa.gross,w.npa.specific,w.npa.writeOff,w.npa.provisionPct,w.npa.facilityProvisionPct,w.ead,w.npa.cashCover,w.npa.specialValue,w.npa.riskExposure,w.rw,w.after,w.reference]))):'';
 const state=Object.entries(result.readiness).map(([k,v])=>[k,v?'Ready':'Withheld']);
 $('results').innerHTML=card('Output status',table(['Module','Status'],state))+
 card('Capital workings',table(['Source line','Class','Amount','Sign','Rule'],result.working.capital.map(x=>[x.id,x.category,Number(x.amount),x.sign,x.reference]))+
 table(['Facility','EAD','Risk weight %','Cash CRM','Guarantee CRM','RWA before','RWA after'],result.details.workings.map(x=>[x.id,x.ead,x.rw,x.cashCover,x.covered,x.before,result.creditRwa===null?'Withheld':x.after]))+
 '<p>Credit RWA '+enc(fmt(result.creditRwa))+' crore · Total RWA '+enc(fmt(result.readiness.capital?result.capital.totalRwa:null))+' crore</p>')+
 card('Spot trades and FX',table(['Position','Opening millions','Linked trades','Net movement','Closing millions'],result.working.positions.map(x=>[x.position.id,x.openingMillions,x.flows.map(y=>y.id).join(', '),x.net,x.closingMillions]))+
 '<p>'+(fwd.active&&!fwd.ready?'Spot-only NOOP ':'Actual NOOP ')+enc(fmt(result.fx.actual))+' crore · FX RWA '+enc(fmt(result.readiness.capital?result.fx.rwa:null))+' crore</p>')+
 npaCard+forwardCard+derivative+setDetails+card('Leverage',result.leverage?table(['Tier 1','GL assets','Less Tier 1 asset deductions','Derivative GL asset removed','Margin cash asset retained','Posted receivable deducted','OBS equivalents','Derivative exposure added','Denominator','Ratio %'],[[result.leverage.tier1,result.leverage.glAssets,result.leverage.deductedAsset,result.leverage.derivativeGl,result.leverage.cashAsset,result.leverage.postedDeduction,result.leverage.obsExposure,result.leverage.derivativeExposure,result.leverage.denominator,result.leverage.ratio]])+'<p>'+enc(result.leverage.reference)+'</p>':'Withheld. See Questions.')+
 card('Stress',result.stress.length?table(['Year','Base RWA','Stressed RWA','Swap P&L','Stress loss','Stressed capital','Stressed capital ratio %'],result.stress.map(x=>[x.year,x.baseRwa??x.rwa,x.rwa,x.derivativePnl??0,x.stressLoss,x.stressedCapital,x.stressedRatio])):'Withheld. See Questions.');
 $('outputs').innerHTML=card('Synthetic disclosure extract',result.disclosure?table(['Measure','Value'],disclosureRows(result))+'<button id="disclosure">Download disclosure CSV</button>':'Withheld until capital, leverage and stress inputs are resolved.')+
 card('Run evidence','<p>Exports source snapshots, imported CSV text, edited fields, approval references, issues, rule version and complete workings. It is a local evidence export and does not represent regulatory approval.</p><button id="audit">Download evidence JSON</button>');
 renderReview(draftPack);
 for(const el of document.querySelectorAll('#inputs input,#questions input,#reset,#case-mode'))el.disabled=!editable();
 for(const el of document.querySelectorAll('main>section'))el.hidden=el.id!==tab;
}
document.addEventListener('change',async e=>{
 const x=e.target;
 try{
 if(x.id==='report-role'){role=x.value;render();return;}
 if(x.dataset.narrative){
  if(!editable())return;
  const key=x.dataset.narrative;
  changes.push({group:'report narrative',field:key,before:narrative[key]??'',after:x.value,role,at:new Date().toISOString()});
  narrative[key]=x.value;persist();
  $('report').querySelector('.card:last-child').innerHTML='<h2>Report preview</h2>'+reportBody(reportPack(d,narrative));
  return;
 }
 if(!editable())return;
 if(x.dataset.group){const {group,i,key}=x.dataset,record=Array.isArray(d[group])?d[group][Number(i)]:d[group];changes.push({group,row:Number(i)+1,field:key,before:record[key]??'',after:x.value,at:new Date().toISOString()});record[key]=x.value;persist();render();}
 if(x.dataset.file&&x.files[0]){
  const g=x.dataset.file,f=x.files[0];if(f.size>2e6)throw Error('The synthetic workbench supports files up to 2 MB.');
  const raw=await f.text();if(!editable())return;const all=parse(raw.replace(/^\uFEFF/,'')),head=all.shift();const expected=groups[g];
  const legacyNpa=g==='facilities'&&head?.join(',')===expected.filter(k=>!npaFields.includes(k)&&!specialNpaFields.includes(k)).join(',');
  const legacyCollateral=g==='facilities'&&head?.join(',')===expected.filter(k=>!specialNpaFields.includes(k)).join(',');
  const legacyPlan=g==='plan'&&head?.join(',')===expected.slice(0,-1).join(',');
  const legacyFinance=g==='finance'&&!d.finance.forwardScope&&head?.join(',')===expected.slice(0,-1).join(',');
  const legacyBalance=g==='balance'&&!d.nettingSet&&head?.join(',')===expected.slice(0,-2).join(',');
  const limit=['marginLookbackHistory','marginReplayFactors'].includes(g)?10000:500;
  if(!head||(!legacyNpa&&!legacyCollateral&&!legacyPlan&&!legacyFinance&&!legacyBalance&&head.join(',')!==expected.join(','))||!all.length||all.length>limit||all.some(r=>r.length!==head.length))throw Error('Use the exact template headers and 1–'+limit+' valid rows.');
  if(!Array.isArray(d[g])&&all.length!==1)throw Error('This extract requires one row.');
  const rows=all.map(r=>Object.fromEntries(head.map((k,i)=>[k,r[i].trim()])));
  sourceFiles[g]={name:f.name,raw};d[g]=Array.isArray(d[g])?rows:rows[0];persist();render();$('message').textContent='Imported '+f.name+'.';
 }
 }catch(err){$('message').textContent=err.message;}
});
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.tab){tab=b.dataset.tab;for(const x of document.querySelectorAll('nav button'))x.classList.toggle('active',x===b);render();}
 if(b.id==='reset'&&editable()){const mode=$('case-mode').value;d=mode==='MARGIN_REPLAY'?marginReplayCase():mode==='MARGIN_LOOKBACK'?marginLookbackCase():mode==='CAPITAL_LIQUIDITY'?capitalLiquidityCase():mode==='LIQUIDITY_ANNEX'?liquidityAnnexCase():mode==='EQUITY_ANNEX'?equityAnnexCase():mode==='MARKET_ANNEX'?marketAnnexCase():mode==='SEGMENT_DEFAULT'?segmentDefaultCase():mode==='GROUP_DEFAULT'?groupDefaultCase():mode==='SINGLE_NAME_SHOCK'?singleNameShockCase():mode==='RATING_SHOCK'?ratingShockCase():mode==='COLLATERAL_SHOCK'?collateralShockCase():mode==='NPA_RESTRUCTURED'?restructuredNpaCase():mode==='NPA_TARGET'?targetedNpaCase():mode==='NPA_SHOCK'?npaShockCase():mode==='NPA_COLLATERAL'?npaCollateralCase():mode==='NPA'?npaCase():mode==='CAPITAL'?eligibleCapitalCase():mode==='IRRBB'?irrbbCase():mode==='FX_TWO'?forwardCase(2):mode==='FX_ONE'?forwardCase(1):mode==='PORTFOLIO'?multiSetCase():mode==='SINGLE'?structuredClone(integratedDerivativeCase):twoSwapCase(mode);sourceFiles={};changes=[];persist();render();$('message').textContent='Synthetic case restored.';}
 if(b.dataset.csv)save(b.dataset.csv+'.csv',csv(b.dataset.csv));
 if(b.id==='disclosure'&&result.disclosure)save('ICAAP_Synthetic_Disclosure.csv','Measure,Value\r\n'+disclosureRows(result).map(r=>r.map(quote).join(',')).join('\r\n'));
 if(b.id==='load-narrative'&&editable()){
  changes.push({group:'report narrative',field:'sample',before:structuredClone(narrative),after:structuredClone(example),role,at:new Date().toISOString()});
  narrative=structuredClone(example);persist();render();return;
 }
 if(['submit-report','approve-report','return-report','verify-report','html-report','json-report','draft-report'].includes(b.id)){
  if(busy)return;
  busy=true;
  try{
   const comment=$('report-comment').value;
   const current=review.submissions.at(-1);
   if(b.id==='submit-report')review=await submitReview(review,role,{input:d,narrative,sourceFiles,changes},comment);
   if(b.id==='approve-report'||b.id==='return-report')review=await decideReview(review,role,b.id==='approve-report'?'Approve':'Return',comment);
   if(b.id==='verify-report')await verifySubmission(current);
   if(b.id==='html-report'&&review.status==='Approved pilot snapshot')
    save('ICAAP_Approved_Pilot_Report.html',exportHtml(await verifySubmission(current),review.status,review.events,current.hash));
   if(b.id==='json-report'&&review.status==='Approved pilot snapshot'){
    await verifySubmission(current);
    save('ICAAP_Report_Evidence.json',JSON.stringify(review,null,2));
   }
   if(b.id==='draft-report'){
    const frozen=review.status==='Submitted';
    const pack=frozen?await verifySubmission(current):reportPack(d,narrative);
    save('ICAAP_Draft_Report.html',exportHtml(pack,frozen?'Submitted pilot snapshot':'Draft',review.events,frozen?current.hash:''));
   }
   persist();$('message').textContent=b.id==='verify-report'?'Snapshot integrity and all calculations reproduced.':review.status;
  }catch(err){$('message').textContent=err.message;}
  finally{busy=false;render();}
  return;
 }
 if(b.id==='audit'){
  const body=JSON.stringify({at:new Date().toISOString(),input:d,sourceFiles,changes,result},null,2);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body)))).map(x=>x.toString(16).padStart(2,'0')).join('');
  save('ICAAP_Integrated_Evidence.json',JSON.stringify({sha256:digest,payload:body},null,2));
 }
});
render();
