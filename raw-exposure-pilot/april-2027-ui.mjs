import {aprilStatutoryControlsTemplate} from './regulatory-engine/april-release-controls.mjs';
import {calculateIrrbb} from './irrbb.mjs';
import {irrbbCase,npaShockCase,singleNameShockCase,groupDefaultCase,segmentDefaultCase} from './integrated-demo.mjs';
import {reportPack} from './report-pack.mjs';
import {calculateLiquidityStress} from './regulatory-engine/liquidity-stress.mjs';
import {liquidityAnnexCase} from './integrated-demo.mjs';
import {demoRelease,exposureStress} from './demo-release.mjs';
import {aprilDemo,aprilHoldingDemo,aprilTradingHoldingDemo,mixedCrmDemo,financialCrmDemo,guaranteedNbfcDemo,aprilQuarterEndDemo,calculateApril,leverageDisclosureCsv,csvTemplate,inputs,readUpload,single} from './april-2027.mjs';

const labels={retailUniverse:'Retail portfolio exposure inventory',retailControls:'Retail portfolio controls',financialCollateral:'Financial collateral and haircut evidence',ratingRegister:'External ratings and ECRA evidence',guarantees:'Facility guarantees and legal evidence',disclosureControls:'Leverage disclosure controls',leverageControls:'Leverage accounting and scope controls',leverageMargins:'Leverage margin treatment',capitalInstruments:'Capital instruments and reserves',capitalAdjustments:'Capital deductions',capitalControls:'Independent capital controls',irDerivativeTerms:'Trading-book derivative legs and evidence',irMarketPositions:'Government bond positions',irMarketControls:'Interest-rate trading book controls',equityPositions:'Trading-book equities',equityControls:'Equity reconciliation controls',cvaControls:'CVA method and perimeter',cvaCounterparties:'CVA issuer and sector evidence',cvaMaturity:'CVA maturity evidence',ccrTrades:'Open OTC trades',ccrSets:'Netting, valuation and margin evidence',ccrControls:'CCR controls',finance:'Finance history',opControls:'Operational risk scope controls',facilities:'CBS facilities',collateral:'Cash collateral',creditControls:'Credit reconciliation controls',
 positions:'Treasury positions',benchmarks:'Spot benchmarks',fxControls:'FX reconciliation controls',options:'Purchased FX options'};
const get=id=>document.getElementById(id);
const status=message=>{get('status').textContent=message;};
let data, actions, result;

function download(name,content,type) {
 const url=URL.createObjectURL(new Blob([content],{type}));
 const link=document.createElement('a');
 link.href=url;
 link.download=name;
 link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function render() {
 result=calculateApril(data);
 get('questions').replaceChildren();
 const list=document.createElement('ul');
 for (const module of ['credit','fx','operational','ccr','cva','equity','irMarket','market','capital','leverage','leverageDisclosure']) {
  for (const item of result[module].questions) {
   const li=document.createElement('li');
   li.textContent=[module.toUpperCase(),item.id??item.row??item.field,item.question].join(' · ');
   list.append(li);
  }
 }
 get('questions').append(list.children.length?list:'All required questions for these module outputs are resolved.');
 get('results').replaceChildren();
 for (const [name,value,workings] of [
  ['Credit RWA',result.credit.creditRwa,result.credit.workings],
  ['Leverage exposure',result.leverage.result?.exposure,result.leverage],
  ['Eligible capital numerator',result.capital.total,result.capital],
  ['Covered market-risk RWA',result.market.rwa,result.market],
  ['Interest-rate base capital charge',result.irMarket.generalCharge,result.irMarket],
  ['Equity base capital charge',result.equity.baseCharge,result.equity.workings],
  ['CVA RWA',result.cva.result?.rwa,{sets:result.cva.sets,counterparties:result.cva.counterparties,portfolio:result.cva.result}],
  ['Counterparty credit RWA',result.ccr.rwa,result.ccr.workings],
  ['Operational risk RWA',result.operational.result?.rwa,result.operational.result??[]],
  ['FX capital charge',result.fx.result?.capitalCharge,[...result.fx.workings,...result.fx.structuralAdjustments,...result.fx.optionWorkings]]
 ]) {
  const heading=document.createElement('h3');
  heading.textContent=name+' · '+(value==null?'Withheld':'₹'+value.toLocaleString('en-IN',{maximumFractionDigits:6})+' crore');
  const details=document.createElement('details');
  const caption=document.createElement('summary');
  caption.textContent='View workings';
  const pre=document.createElement('pre');
  pre.textContent=JSON.stringify(workings,null,2);
  details.append(caption,pre);
  get('results').append(heading,details);
 }
 const leverage=result.leverage.result;
 if(leverage){
  const ratio=document.createElement('p');
  ratio.textContent=(result.leverage.quarterEnd?'Quarter-end leverage ratio':'Indicative leverage ratio · non-quarter-end')
   +' · '+leverage.indicativeRatioPct.toFixed(2)+'%';
  get('results').append(ratio);
 }
 const disclosure=result.leverageDisclosure;
 const disclosureButton=document.createElement('button');
 disclosureButton.textContent='Download current-period LR1 and LR2 draft';
 disclosureButton.disabled=!disclosure.currentReady;
 disclosureButton.onclick=()=>download('LR1_LR2_draft.csv',leverageDisclosureCsv(disclosure),'text/csv;charset=utf-8');
 get('results').append(disclosureButton);
 const title=document.createElement('h3');
 title.textContent='RWA reconciliation';
 const bridge=document.createElement('ul');
 for(const row of [...result.bridge.rows,{label:'Covered subtotal',rwa:result.bridge.coveredSubtotal}]){
  const line=document.createElement('li');
  const value=row.rwa===null?'Withheld':'₹'+row.rwa.toLocaleString('en-IN',{maximumFractionDigits:6})+' crore';
  line.textContent=row.label+' · '+value+(row.scalar?' · Base charge × '+row.scalar+' × '+row.multiplier:row.multiplier?' · Capital charge × '+row.multiplier:'');
  bridge.append(line);
 }
 const pending=document.createElement('p');
 pending.textContent='Statutory RWA and CRAR withheld. '+result.bridge.releaseAssessment.issues.join(' · ');
 get('results').append(title,bridge,pending);
 const requests=document.createElement('details');
 const requestSummary=document.createElement('summary');
 requestSummary.textContent='Bank evidence requests';
 const requestList=document.createElement('ul');
 const issues=result.bridge.releaseAssessment.issues??[];
 for(const [index,issue] of issues.entries()){
  const item=document.createElement('li');
  item.textContent=`REQ-${String(index+1).padStart(3,'0')} · BLOCKING · ${issue}`;
  requestList.append(item);
 }
 if(!issues.length){
  const item=document.createElement('li');
  item.textContent='No active statutory evidence requests.';
  requestList.append(item);
 }
 requests.append(requestSummary,requestList);
 get('results').append(requests);
 for(const [key,label] of [['cashSettlements','Failed cash settlement workings'],['bilateralRepo','Bilateral repo credit risk workings']]){
  const assessment=result.bridge.statutoryControls?.[key];
  if(!assessment)continue;
  const details=document.createElement('details'),summary=document.createElement('summary'),workings=document.createElement('pre');
  summary.textContent=label;
  workings.textContent=JSON.stringify(assessment,null,2);
  details.append(summary,workings);
  get('results').append(details);
 }
 renderStressDemo();
 renderLiquidityDemo();
 renderAdditionalStress();
}

function load(next,message) {
 data=next;
 actions=[{at:new Date().toISOString(),action:message}];
 get('date').value=data.asOf;
 get('scope').value=data.scope;
 for(const input of get('files').querySelectorAll('input')) input.value='';
 render();
 status(message);
}

for(const [group,label] of Object.entries(labels)) {
 const panel=document.createElement('div');
 const upload=document.createElement('label');
 upload.textContent=label+' ';
 const file=document.createElement('input');
 file.type='file';
 file.accept='.csv,text/csv';
 upload.append(file);
 const template=document.createElement('button');
 template.textContent='Download '+label.toLowerCase()+' CSV';
 template.onclick=()=>download(group+'.csv',csvTemplate(group,data),'text/csv;charset=utf-8');
 file.onchange=async()=>{
  const picked=file.files[0], active=data;
  if(!picked)return;
  try {
   const rows=readUpload(group,await picked.text());
   if(active!==data)return;
   data[group]=rows;
   actions.push({at:new Date().toISOString(),action:'Uploaded',group,file:picked.name});
   render();
   status(label+' loaded.');
  } catch(error) {status(label+' retained. '+error.message);}
 };
 panel.append(upload,template);
 get('files').append(panel);
}
const statutoryUpload=document.createElement('label');
statutoryUpload.textContent='Independent statutory controls (JSON) ';
const statutoryFile=document.createElement('input');
statutoryFile.type='file';
statutoryFile.accept='.json,application/json';
statutoryUpload.append(statutoryFile);
const statutoryTemplate=document.createElement('button');
statutoryTemplate.textContent='Download statutory evidence template';
statutoryTemplate.onclick=()=>download('ICAAP_April_statutory_controls.json',JSON.stringify(aprilStatutoryControlsTemplate(data),null,2),'application/json');
const syntheticEvidenceButton=document.createElement('button');
syntheticEvidenceButton.textContent='Load synthetic bank evidence submission';
syntheticEvidenceButton.onclick=async()=>{
 try{
  const response=await fetch('./bank-evidence-request-complete-synthetic.json');
  if(!response.ok)throw Error('Synthetic evidence fixture unavailable.');
  const controls=await response.json();
  if(!controls.synthetic)throw Error('Synthetic evidence marker missing.');
  data.statutoryControls=controls;
  actions.push({at:new Date().toISOString(),action:'Loaded synthetic bank evidence submission'});
  render();
  status('Synthetic bank evidence loaded. Outputs remain marked synthetic.');
 }catch(error){status('Synthetic evidence load failed. '+error.message);}
};
const sectionDButton=document.createElement('button');
sectionDButton.textContent='Download RBI Section D ICAAP checklist';
sectionDButton.onclick=async()=>{
 try{
  const response=await fetch('./ICAAP-SECTION-D-CHECKLIST.md');
  if(!response.ok)throw Error('Section D checklist unavailable.');
  download('ICAAP-SECTION-D-CHECKLIST.md',await response.text(),'text/markdown;charset=utf-8');
 }catch(error){status('Checklist download failed. '+error.message);}
};
get('files').append(statutoryUpload,statutoryTemplate,syntheticEvidenceButton,sectionDButton);
statutoryFile.onchange=async()=>{
 const file=statutoryFile.files[0],active=data;
 if(!file)return;
 try{
  const controls=JSON.parse(await file.text());
  if(!controls||Array.isArray(controls)||typeof controls!=='object')throw Error('Supply a statutory controls object.');
  if(controls.schemaVersion!==undefined && controls.schemaVersion!=='1.0')throw Error('Unsupported statutory controls schema version.');
  if(controls.bankEvidenceRequests!==undefined && (!Array.isArray(controls.bankEvidenceRequests) || controls.bankEvidenceRequests.some(request=>!request.id||!request.status)))throw Error('Bank evidence requests must include id and status.');
  if(active!==data)return;
  data.statutoryControls=controls;
  actions.push({at:new Date().toISOString(),action:'Uploaded statutory controls',file:file.name});
  render();
  status('Statutory controls loaded.');
 }catch(error){status('Statutory controls upload failed. '+error.message);}
};

for(const [id,field] of [['date','asOf'],['scope','scope']]) {
 get(id).onchange=()=>{
  data[field]=get(id).value;
  actions.push({at:new Date().toISOString(),action:'Changed '+field,value:data[field]});
  render();
 };
}
get('next-quarter-demo').onclick=()=>load(aprilQuarterEndDemo('2027-09-30'),'Loaded September quarter-end case');
get('quarter-demo').onclick=()=>load(aprilQuarterEndDemo(),'Loaded quarter-end disclosure case');
get('guarantee-demo').onclick=()=>load(guaranteedNbfcDemo(),'Loaded partially guaranteed NBFC case');
get('crm-demo').onclick=()=>load(financialCrmDemo(),'Loaded financial collateral case');
get('mixed-crm-demo').onclick=()=>load(mixedCrmDemo(),'Loaded split-protection case');
get('trading-holding-demo').onclick=()=>load(aprilTradingHoldingDemo(),'Loaded trading-book investment case');
get('holding-demo').onclick=()=>load(aprilHoldingDemo(),'Loaded banking-book investment case');
get('demo').onclick=()=>load(aprilDemo(),'Loaded synthetic case');
get('clear').onclick=()=>load({asOf:'2027-04-01',scope:'SOLO',...Object.fromEntries(
 Object.keys(inputs).map(key=>[key,single.has(key)?{}:[]]))},'Started blank case');
get('export').onclick=()=>download('ICAAP_April_2027_draft.json',JSON.stringify({data,result,actions},null,2),'application/json');
load(aprilDemo(),'Loaded synthetic case');

let signedIn, saved, reviewBusy=false;
async function api(route,body) {
 const response=await fetch('./pilot-api/'+route,body===undefined?{}:{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
 });
 const result=await response.json();
 if(!response.ok)throw Error(result.error);
 return result;
}

function renderReview() {
 const panel=get('review');
 panel.replaceChildren();
 if(!signedIn) {
  const link=document.createElement('a');
  link.href='./pilot.html';
  link.textContent='Sign in or redeem an invitation';
  panel.append(link,' then return here to save or review a run.');
  return;
 }
 const paragraph=document.createElement('p');
 paragraph.textContent=signedIn.email+' · '+signedIn.role+' · '+saved.status+' · Revision '+saved.revision;
 const note=document.createElement('textarea');
 note.maxLength=4000;
 const label=document.createElement('label');
 label.textContent='Review note ';
 label.append(note);
 panel.append(paragraph,label);
 function button(text,handler) {
  const element=document.createElement('button');
  element.textContent=text;
  element.onclick=async()=>{
   if(reviewBusy)return;
   reviewBusy=true;
   try {await handler();}
   catch(error){status(error.message);}
   finally {reviewBusy=false;}
  };
  panel.append(element);
 }
 async function update(action,extra={}) {
  const response=await api('april/'+action,{revision:saved.revision,comment:note.value,...extra});
  if(action==='compare'){
   const quote=x=>'"'+String(x??'').replaceAll('"','""')+'"';
   const rows=[['LR2 comparative draft',response.asOf,response.priorAsOf,response.scope,response.method],
    ['Current snapshot',response.currentHash],['Prior snapshot',response.priorHash],
    ['Row','Measure','Current','Prior','Change'],...response.lr2.map(row=>[row.row,row.label,row.current,row.prior,row.change])];
   download('LR2_comparative_draft.csv',rows.map(row=>row.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');
   await refreshReview();
  } else if(action==='export') {
   download('ICAAP_April_2027_approved_modules.json',JSON.stringify(response,null,2),'application/json');
   await refreshReview();
  } else {
   saved=response;
   renderReview();
  }
  status(action==='decision'?'Decision recorded.':'Review action recorded.');
 }
 button('Refresh review',refreshReview);
 if(signedIn.role==='Maker'&&['Draft','Returned'].includes(saved.status)) {
  button('Save current inputs',()=>update('save',{data}));
  if(saved.draft) {
   button('Restore saved inputs',()=>load(structuredClone(saved.draft),'Restored saved revision'));
   button('Submit saved revision',()=>update('submit'));
  }
 }
 const submission=saved.submissions.at(-1);
 if(submission) {
  button('Load submitted workings',()=>load(structuredClone(submission.payload.data),'Loaded frozen submission for inspection'));
  button('Verify submitted workings',()=>update('verify'));
 }
 if(signedIn.role==='Approver'&&saved.status==='Submitted') {
  button('Approve',()=>update('decision',{decision:'Approve'}));
  button('Return',()=>update('decision',{decision:'Return'}));
 }
 if(saved.status==='Approved'){
  button('Download approved evidence',()=>update('export'));
  if(submission?.payload.result.leverageDisclosure?.currentReady)
   button('Download comparative LR2 draft',()=>update('compare'));
  if(signedIn.role==='Maker')button('Start next reporting period',()=>update('rollover'));
 }
 const history=document.createElement('details');
 const title=document.createElement('summary');
 title.textContent='Review history';
 const events=document.createElement('pre');
 events.textContent=JSON.stringify(saved.audit,null,2);
 history.append(title,events);
 panel.append(history);
}
async function refreshReview() {
 signedIn=(await api('session')).user;
 saved=signedIn?await api('april/work'):null;
 renderReview();
}
refreshReview().catch(error=>status(error.message));

function renderStressDemo(){
 const panel=document.createElement('section');
 const heading=document.createElement('h3');heading.textContent='ICAAP scenario demonstration';panel.append(heading);
 const note=document.createElement('p');note.textContent='Covered perimeter only. Illustrative assumptions, not a statutory return. Liquidity, default migration and IRRBB are not included in this panel.';panel.append(note);
 const base=demoRelease(data,[]);
 if(!base.ready){panel.append('Resolve baseline inputs before running stress.');get('results').append(panel);return;}
 const fields=[['equityDeclinePct','Equity decline (%)',40],['bondYieldShockBps','Bond yield shock (bps)',100],['fxShockPct','FX shock (%)',10],['cashCollateralDeclinePct','Cash protection withdrawal (%)',20],['incrementalProvisionLoss','Incremental provision (INR crore)',5],['operationalLoss','Operational loss (INR crore)',2]];
 const controls={};
 for(const [key,label,value] of fields){
  const wrapper=document.createElement('label');wrapper.textContent=label+' ';
  const input=document.createElement('input');input.type='number';input.step='any';input.value=value;controls[key]=input;wrapper.append(input);panel.append(wrapper,document.createElement('br'));
 }
 const ratingLabel=document.createElement('label');ratingLabel.textContent='Corporate rating migration ';
 const rating=document.createElement('select');
 for(const [value,label] of [['NONE','No migration'],['BB','BBB to BB'],['B','BBB to B']]){
  const option=document.createElement('option');option.value=value;option.textContent=label;rating.append(option);
 }
 const candidate=data.facilities.find(x=>x.id==='CORP-1'&&x.rating==='BBB'&&x.ratingStatus==='SINGLE_LONG_TERM');
 rating.disabled=!candidate;ratingLabel.append(rating);panel.append(ratingLabel,document.createElement('br'));
 for(const [label,values,grade] of [['Moderate',[40,100,10,20,5,2],'BB'],['Severe',[60,250,20,50,15,5],'B'],['Reset shocks',[0,0,0,0,0,0],'NONE']]){
  const button=document.createElement('button');button.textContent=label;button.onclick=()=>{
   fields.forEach(([key],i)=>controls[key].value=values[i]);rating.value=candidate?grade:'NONE';npa.value='';concentration.value='';severity.value='50';assumptions.value='';syntheticRiskInputs=null;
   output.textContent='Parameters changed. Run scenario again.';dashboard.replaceChildren();exportButton.disabled=true;reportButton.disabled=true;
  };panel.append(button);
 }
 const dashboard=document.createElement('div');dashboard.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:16px 0';
 const concentrationLabel=document.createElement('label');concentrationLabel.textContent='Borrower concentration (funded unsecured claims) ';
 const concentration=document.createElement('select');
 const none=document.createElement('option');none.value='';none.textContent='No borrower default';concentration.append(none);
 for(const id of new Set(data.facilities.map(f=>f.borrowerId))){
  const fs=data.facilities.filter(f=>f.borrowerId===id);
  if(!id||data.ccrSets?.some(x=>x.borrowerId===id)||fs.some(f=>!['CORPORATE','NBFC'].includes(f.classification)||f.status!=='PERFORMING'||Number(f.undrawn)!==0||f.collateralId||f.financialCollateralId||f.guaranteeId))continue;
  const o=document.createElement('option');o.value=id;o.textContent=id;concentration.append(o);
 }
 const severity=document.createElement('input');severity.type='number';severity.min='0';severity.max='100';severity.value='50';
 concentrationLabel.append(concentration,' Provision severity (%) ',severity);panel.append(concentrationLabel,document.createElement('br'));
 const npaLabel=document.createElement('label');npaLabel.textContent='Corporate NPA migration — specific provision (INR crore; blank = no migration) ';
 const npa=document.createElement('input');npa.type='number';npa.min='0';npa.step='any';npa.placeholder='No migration';npa.disabled=!candidate||Number(candidate.undrawn)!==0||!!candidate.collateralId||!!candidate.financialCollateralId||!!candidate.guaranteeId;npaLabel.append(npa);panel.append(npaLabel,document.createElement('br'));
 const assessment=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Advanced ICAAP assumptions (optional JSON)';assessment.append(summary);
 const help=document.createElement('p');help.textContent='Supply approved pillar2, capitalPlan, riskAppetite, compareManagementActions, irrbbDirection, liquidityScenario or transmission assumptions. Leave blank for exposure stress only.';assessment.append(help);
 const assumptions=document.createElement('textarea');assumptions.rows=8;assumptions.style.width='100%';assumptions.placeholder='{"pillar2":{"targetRatioPct":13,"charges":[],"evidence":"Approved assessment"}}';assessment.append(assumptions);
 const example=document.createElement('button');example.textContent='Load illustrative capital plan';example.type='button';example.onclick=()=>{
  assumptions.value=JSON.stringify({pillar2:{targetRatioPct:13,charges:[{risk:'Concentration',amount:5,basis:'RESIDUAL_AFTER_PILLAR1_AND_STRESS',evidence:'Synthetic residual charge'}],evidence:'Synthetic management target'},capitalPlan:{evidence:'Synthetic plan',years:[1,2,3].map(year=>({year,rwaGrowthPct:5,netProfit:8,dividends:2,cet1Issuance:year===2?10:0,at1Issuance:0,tier2Issuance:0,at1Redemption:0,tier2Redemption:0,residualPillar2:5,evidence:'Synthetic annual assumptions'}))},riskAppetite:{cet1Pct:10,tier1Pct:11,totalPct:13,evidence:'Synthetic appetite'},compareManagementActions:true},null,2);
  assumptions.dispatchEvent(new Event('input'));
 };assessment.append(example);
 const integrated=document.createElement('button');integrated.type='button';integrated.textContent='Load synthetic IRRBB and liquidity scenario';integrated.onclick=()=>{
  const d=structuredClone(data);
  d.bankingBook=[{id:'BB-A',currency:'INR',side:'ASSET',principal:100,maturityYears:3,rateType:'FIXED',couponPct:7,evidence:'Synthetic'},{id:'BB-L',currency:'INR',side:'LIABILITY',principal:100,maturityYears:1,rateType:'FLOAT',couponPct:5,firstResetYears:0,evidence:'Synthetic'}];
  d.irrbbCurves=[{currency:'INR',baseYieldPct:6,upBps:200,downBps:-200,assetControl:100,liabilityControl:100,curveEvidence:'Synthetic',ledgerEvidence:'Synthetic'}];
  d.irrbbPolicy={scopeEvidence:'Synthetic',scenarioApproval:'Synthetic',modelApproval:'Synthetic',frequency:'Annual',nmdTreatment:'EXCLUDED_NONE',prepaymentTreatment:'EXCLUDED_NONE'};
  const date=new Date(Date.parse(d.asOf)+86400000).toISOString().slice(0,10),endDate=new Date(Date.parse(d.asOf)+40*86400000).toISOString().slice(0,10);
  d.liquidityControls={openingCash:10,currency:'INR',perimeterEvidence:'Synthetic',cashEvidence:'Synthetic',calendarEvidence:'Synthetic',approval:'Synthetic'};
  d.liquidityScenarios=[{type:'COMBINED',severity:'SEVERE',endDate,approval:'Synthetic'}];
  d.liquidityPositions=[{id:'L1',sourceId:'GL1',category:'CONTRACT_OUT',amount:50,combinedDate:date,evidence:'Synthetic'}];
  d.liquidityReconciliation=[{category:'CONTRACT_OUT',amount:50,records:1,evidence:'Synthetic'}];
  syntheticRiskInputs=d;
  assumptions.value=JSON.stringify({irrbbDirection:'up',liquidityScenario:{type:'COMBINED',severity:'SEVERE'},transmission:{niiRecognitionPct:50,fundingSpreadBps:250,fundingDays:365,evidence:'Synthetic'}},null,2);
  assumptions.dispatchEvent(new Event('input'));
 };let syntheticRiskInputs=null;assessment.append(integrated);panel.append(assessment);
 const output=document.createElement('pre');output.style.whiteSpace='pre-wrap';
 const run=document.createElement('button');run.textContent='Run multifactor stress';
 const exportButton=document.createElement('button');exportButton.textContent='Download scenario workings';exportButton.disabled=true;
 const reportButton=document.createElement('button');reportButton.textContent='Download management report (CSV)';reportButton.disabled=true;
 run.onclick=()=>{
  exportButton.disabled=true;reportButton.disabled=true;dashboard.replaceChildren();
  try{
   const scenario={id:'CUSTOM',...Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v.value.trim()===''?NaN:Number(v.value)]))};
   if(!npa.disabled&&npa.value.trim()!==''){if(rating.value!=='NONE')throw Error('Select either corporate rating migration or NPA migration, not both.');scenario.npaMigrations=[{id:candidate.id,specificProvision:Number(npa.value)}];}
   if(candidate&&rating.value!=='NONE')scenario.downgrades=[{id:candidate.id,rating:rating.value,odrPct:rating.value==='BB'?2:5}];
   if(concentration.value)scenario.borrowerDefaults=[{borrowerId:concentration.value,provisionPct:severity.value.trim()===''?NaN:Number(severity.value)}];
   if(assumptions.value.trim()){
    const extra=JSON.parse(assumptions.value);
    const allowed=['pillar2','capitalPlan','riskAppetite','compareManagementActions','irrbbDirection','liquidityScenario','transmission'];
    if(!extra||Array.isArray(extra)||typeof extra!=='object'||Object.keys(extra).some(k=>!allowed.includes(k)))throw Error('Use only supported advanced ICAAP assumption keys.');
    Object.assign(scenario,extra);
   }
   const r=exposureStress((scenario.irrbbDirection||scenario.liquidityScenario)&&syntheticRiskInputs?syntheticRiskInputs:data,scenario);
   if(!r.ready){output.textContent='Scenario withheld: review source controls and coverage.';return;}
   const fmt=x=>Number(x).toLocaleString('en-IN',{maximumFractionDigits:2});
   for(const [label,value,detail] of [['Baseline CRAR',fmt(r.baseline.crar)+'%','Covered perimeter'],['Stressed CRAR',fmt(r.stressed.crar)+'%',fmt(r.stressed.crar-r.baseline.crar)+' percentage points'],['Capital depletion','₹'+fmt(r.loss)+' cr','Pre-tax net loss'],['Capital headroom','₹'+fmt(r.stressed.headroomAt9)+' cr','Against 9% minimum only']]){
    const card=document.createElement('div');card.style.cssText='border:1px solid #94a3b8;border-radius:8px;padding:14px';
    const title=document.createElement('div');title.textContent=label;const metric=document.createElement('strong');metric.style.cssText='display:block;font-size:1.6rem;margin:8px 0';metric.textContent=value;const caption=document.createElement('small');caption.textContent=detail;card.append(title,metric,caption);dashboard.append(card);
   }
   const chart=document.createElement('div');chart.style.cssText='grid-column:1/-1;border:1px solid #94a3b8;border-radius:8px;padding:14px';
   const chartTitle=document.createElement('h4');chartTitle.textContent='Risk-wise RWA comparison (INR crore)';chart.append(chartTitle);
   const max=Math.max(1,...r.rows.flatMap(x=>[x.baseline,x.stressed]));
   for(const row of r.rows){
    const label=document.createElement('div');label.textContent=row.label;chart.append(label);
    for(const [name,value,color] of [['Baseline',row.baseline,'#64748b'],['Stressed',row.stressed,'#2563eb']]){
     const line=document.createElement('div');line.style.cssText='display:grid;grid-template-columns:75px 1fr 85px;gap:8px;align-items:center;margin:4px 0';
     const caption=document.createElement('small');caption.textContent=name;
     const track=document.createElement('div');track.style.cssText='height:12px;background:#e2e8f0;border-radius:4px';
     const bar=document.createElement('div');bar.style.cssText='height:100%;border-radius:4px;background:'+color+';width:'+Math.max(0,value/max*100)+'%';track.append(bar);
     const amount=document.createElement('span');amount.textContent=fmt(value);line.append(caption,track,amount);chart.append(line);
    }
   }
   dashboard.append(chart);
   const table=document.createElement('table');table.style.cssText='grid-column:1/-1;width:100%;border-collapse:collapse';
   const capitalRows=[['Capital measure','Baseline (%)','Stressed (%)','Minimum (%)','With CCB (%)','Stressed headroom (INR cr)'],
    ...r.stressed.capitalThresholds.map((x,i)=>[x.measure,fmt(100*[r.baseline.cet1,r.baseline.tier1,r.baseline.totalCapital][i]/r.baseline.rwa),fmt(x.ratio),x.minimum,x.withCcb,fmt(x.headroom)])];
   capitalRows.forEach((cells,i)=>{const tr=document.createElement('tr');cells.forEach(value=>{const td=document.createElement(i?'td':'th');td.style.cssText='padding:8px;border-bottom:1px solid #94a3b8;text-align:left';td.textContent=value;tr.append(td);});table.append(tr);});dashboard.append(table);
   const buffer=document.createElement('p');buffer.style.gridColumn='1/-1';buffer.textContent='Illustrative domestic non-D-SIB thresholds: total capital minimum 9%; including 2.5% CCB, 11.5%. Stressed total capital headroom at 11.5%: ₹'+fmt(r.stressed.totalCapital-.115*r.stressed.rwa)+' crore. Separate CET1 and Tier 1 tests and other overlays are required.';dashboard.append(buffer);
   for(const warning of r.stressed.warnings){const p=document.createElement('p');p.style.gridColumn='1/-1';p.setAttribute('role','alert');p.textContent=warning;dashboard.append(p);}
   output.textContent=['Measure | Baseline | Stressed',...['rwa','cet1','totalCapital','crar'].map(k=>k+' | '+fmt(r.baseline[k])+' | '+fmt(r.stressed[k])),...r.rows.map(x=>x.label+' | '+fmt(x.baseline)+' | '+fmt(x.stressed)),'Capital loss: '+fmt(r.loss),'Headroom at 9%: '+fmt(r.stressed.headroomAt9),r.method].join('\n');
   for(const [key,label] of [['pillar2','Pillar 2 assessment'],['capitalPlan','Capital projections'],['appetite','Risk appetite'],['managementComparison','Management action comparison'],['irrbbStress','IRRBB'],['liquidityStress','Liquidity'],['transmission','Financial transmission']]){
    if(!r[key])continue;
    const detail=document.createElement('details');detail.style.gridColumn='1/-1';const title=document.createElement('summary');title.textContent=label;const pre=document.createElement('pre');pre.style.whiteSpace='pre-wrap';pre.textContent=JSON.stringify(r[key],null,2);detail.append(title,pre);dashboard.append(detail);
   }
   const projectionRows=r.capitalPlan?[
    ['Projection','Year','RWA','CET1 %','Tier 1 %','CRAR %','Internal capital headroom'],
    ...[['Baseline',r.capitalPlan.baselineYears??[]],['Stressed',r.capitalPlan.years]].flatMap(([path,years])=>
     years.map(y=>[path,y.year,fmt(y.closing.rwa),fmt(y.cet1Ratio),fmt(y.tier1Ratio),fmt(y.crar),fmt(y.headroom)]))
   ]:[];
   if(projectionRows.length){
    const t=document.createElement('table');t.style.cssText='grid-column:1/-1;width:100%;border-collapse:collapse';
    projectionRows.forEach((cells,i)=>{const tr=document.createElement('tr');cells.forEach(v=>{const td=document.createElement(i?'td':'th');td.textContent=v;td.style.padding='8px';tr.append(td);});t.append(tr);});dashboard.append(t);
   }
   reportButton.disabled=false;reportButton.onclick=()=>{
    const quote=x=>'"'+String(x??'').replaceAll('"','""')+'"';
    const rows=[['ICAAP management scenario report'],['Reporting date',data.asOf],['Scope',r.scope],['Units','INR crore except ratios and shock parameters'],['Scenario',scenario.id],...Object.entries(scenario).filter(([k])=>k!=='id').map(([k,v])=>[k,typeof v==='object'?JSON.stringify(v):v]),[],...capitalRows,[],['Risk','Baseline RWA','Stressed RWA','Change'],...r.rows.map(x=>[x.label,x.baseline,x.stressed,x.stressed-x.baseline]),['Total',r.baseline.rwa,r.stressed.rwa,r.stressed.rwa-r.baseline.rwa],['Net capital loss',r.loss],[],...projectionRows,['Method',r.method],...r.stressed.warnings.map(x=>['Capital warning',x]),...r.pending.map(x=>['Coverage exception',x])];
    download('ICAAP_management_scenario.csv',rows.map(row=>row.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');
   };
   exportButton.disabled=false;exportButton.onclick=()=>download('ICAAP_scenario_workings.json',JSON.stringify({scenario,result:r},null,2),'application/json');
  }catch(e){output.textContent=e.message;}
 };
 for(const control of [...Object.values(controls),rating,npa,concentration,severity,assumptions])control.addEventListener('input',()=>{exportButton.disabled=true;reportButton.disabled=true;dashboard.replaceChildren();output.textContent='Parameters changed. Run scenario again.';});
 panel.append(run,exportButton,reportButton,dashboard,output);get('results').append(panel);
}

function renderLiquidityDemo(){
 const panel=document.createElement('section'),heading=document.createElement('h3');
 heading.textContent='Liquidity stress — separate synthetic portfolio';panel.append(heading);
 const note=document.createElement('p');note.textContent='Illustrative current-framework liquidity case, separate from the April capital portfolio. Funding gaps are not capital losses.';panel.append(note);
 const run=document.createElement('button');run.textContent='Run liquidity scenarios';
 const output=document.createElement('pre');output.style.whiteSpace='pre-wrap';
 const save=document.createElement('button');save.textContent='Download liquidity ladder';save.disabled=true;
 run.onclick=()=>{
  save.disabled=true;
  try{
   const input=liquidityAnnexCase(),r=calculateLiquidityStress(input);
   if(!r.ready){output.textContent=JSON.stringify(r.questions,null,2);return;}
   output.textContent=['Scenario | Closing cash (INR cr) | Peak funding gap (INR cr) | First shortfall',...r.scenarios.map(x=>[x.type+' '+x.severity,x.closingBalance.toFixed(2),x.peakFundingGap.toFixed(2),x.firstShortfall??'None'].join(' | '))].join('\n');
   save.disabled=false;save.onclick=()=>download('ICAAP_liquidity_ladders.json',JSON.stringify({asOf:input.asOf,result:r},null,2),'application/json');
  }catch(e){output.textContent=e.message;}
 };
 panel.append(run,save,output);get('results').append(panel);
}

function renderAdditionalStress(){
 const panel=document.createElement('section'),heading=document.createElement('h3');
 heading.textContent='Banking-book and detailed credit stress — separate synthetic cases';panel.append(heading);
 const note=document.createElement('p');note.textContent='Current-framework pilot cases, not combined with the April capital portfolio. EVE and NII sensitivities are not automatically deducted from capital.';panel.append(note);
 const output=document.createElement('pre');output.style.whiteSpace='pre-wrap';
 const save=document.createElement('button');save.textContent='Download detailed stress workings';save.disabled=true;
 const cases=[
 ['IRRBB',()=>calculateIrrbb(irrbbCase())],
 ['NPA migration',()=>reportPack(npaShockCase(),{}).npaShock],
 ['Single borrower default',()=>reportPack(singleNameShockCase(),{}).singleNameShock],
 ['Group default',()=>reportPack(groupDefaultCase(),{}).singleNameShock],
 ['Sector default',()=>reportPack(segmentDefaultCase(),{}).singleNameShock]
 ];
 for(const [label,compute] of cases){
  const run=document.createElement('button');run.textContent=label;
  run.onclick=()=>{
   save.disabled=true;
   try{
    const r=compute();
    if(!r?.ready){output.textContent=JSON.stringify(r?.questions??['Scenario unavailable'],null,2);return;}
    const summary=label==='IRRBB'?r.results.map(x=>({currency:x.currency,openingEve:x.base.eve,openingNii:x.base.nii,upBps:x.up.shockBps,upDeltaEve:x.up.deltaEve,upDeltaNii:x.up.deltaNii,downBps:x.down.shockBps,downDeltaEve:x.down.deltaEve,downDeltaNii:x.down.deltaNii})):r.scenarios;
    output.textContent=JSON.stringify(summary,null,2);
    save.disabled=false;save.onclick=()=>download('ICAAP_detailed_stress.json',JSON.stringify({label,result:r},null,2),'application/json');
   }catch(e){output.textContent=e.message;}
  };panel.append(run);
 }
 panel.append(save,output);get('results').append(panel);
}

