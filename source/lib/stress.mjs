export const PACK = 'Annex IV · 2026-10-07';
const entry = (id, group, name, reference, shock, tiers = ['Baseline','Medium','Severe']) => ({id,group,name,reference,shock,tiers});
const one = ['Specified'];
const two = ['Baseline','Medium'];
export const catalog = [
 entry('C1','Credit','Net NPA and simultaneous provisioning','63(2)','Net NPA +50 / +100 / +150% relative; simultaneously provision standard 1%, substandard 30%, doubtful 100%, over one year.'),
 entry('C2','Credit','NPA in top five industries','63(3)','Net NPA +3 / +5 percentage points in the top five industries.',two),
 entry('C3','Credit','NPA in specified sectors','63(4)','Net NPA +3 / +5 percentage points in agriculture, power, real estate, telecom and roads.',two),
 entry('C4','Credit','Restructured standard asset slippage','63(5)','Additional slippage of 20 / 30 / 40% of restructured standard assets.'),
 entry('C5','Credit','Collateral value depletion','63(6)','Value falls by 10 / 15 / 20%.'),
 entry('C6','Credit','Borrower rating migration','63(7)','Downgrade 5 / 10 / 20% of borrowers by one notch across all grades.'),
 entry('C7','Credit','Largest single borrowers default','63(8)','Default of top 1 / 2 / 3 borrowers.'),
 entry('C8','Credit','Largest connected group defaults','63(9)','Default of top 3 / 5 / all company members of the largest group borrower.'),
 entry('C9','Credit','Largest industries default','63(10)','Default of all exposures in the largest 1 / 3 / 5 industries or sectors.'),
 entry('M1','Market','INR depreciation','64(1)(ii)','15 / 20 / 25% depreciation in 30 days.'),
 entry('M2','Market','INR appreciation','64(1)(iii)','15 / 20 / 25% appreciation in 30 days.'),
 entry('R1','Reverse','INR depreciation to 3% Tier 1','64(1)(iv)','Find depreciation that reduces Tier 1 ratio to 3% over 60 days. This is the reverse-test endpoint.',one),
 ...['Trading book','Banking book'].flatMap((book,i)=>[
 entry('I'+i+'U','Interest rates',book+' parallel upward shift','64(2)(ii)(a)','IND curve +250 / +300 / +400 bps.'),
 entry('I'+i+'D','Interest rates',book+' parallel downward shift','64(2)(ii)(a)','IND curve −250 / −300 / −400 bps.'),
 entry('I'+i+'S','Interest rates',book+' steepening','64(2)(ii)(b)','100 bps linearly spread between 15 days and over 25 years.',one),
 entry('I'+i+'V','Interest rates',book+' inversion','64(2)(ii)(c)','1-year +250 bps and 10-year −100 bps.',one)]),
 entry('M3','Market','Equity price decline','64(3)','Broad equity price decline of 40 / 50 / 60%.'),
 entry('L1','Liquidity','Institution-specific funding crisis','65(2), 65(5)','At least five business days. Consider deposit run-off, restricted refinancing and discounted forced sales.',one),
 entry('L2','Liquidity','General market funding crisis','65(3), 65(5)','At least one calendar month. Consider market funding squeeze, counterparty defaults, discounted sales and market/settlement disruption.',one),
 entry('L3','Liquidity','Combined funding crisis','65(4), 65(5)','At least one calendar month. Calibrate interaction between stresses. Avoid simple addition.',one),
 entry('L4','Liquidity','Foreign banking group funding crisis','65(2)(iii)','Where applicable, assess group-wide disruption assuming no head office or intragroup support.',one),
 entry('L5','Liquidity','Persistent bank-specific funding pressure','65(2)(iv)','Consider applicable longer-term pressures and state the chosen horizon.',one),
 ...[
 ['Retail stable deposits','5 / 10 / 20'],['Retail unstable deposits','10 / 20 / 40'],
 ['Wholesale stable deposits','5 / 10 / 20'],['Wholesale unstable deposits','10 / 20 / 40'],
 ['Secured financing: non-financial corporate bonds','15 / 30 / 60'],
 ['Secured financing: non-Level 1 or non-Level 2A with domestic sovereigns, MDBs or domestic PSEs','25 / 50 / 100'],
 ['Secured financing: securitised instruments including RMBS','25 / 50 / 100'],
 ['Secured financing: other Level 2B','50 / 75 / 100'],['Secured financing: all other assets','100 / 100 / 100'],
 ['Undrawn facilities: retail and small business','5 / 10 / 20'],
 ['Undrawn credit: non-financial corporates, PSEs and MDBs','10 / 20 / 40'],
 ['Undrawn credit: prudentially supervised banks','40 / 70 / 100'],
 ['Undrawn credit: other financial institutions','40 / 80 / 100'],
 ['Undrawn liquidity: other financial institutions','100 / 100 / 100'],
 ['Undrawn liquidity: non-financial corporates, PSEs and MDBs','30 / 60 / 100'],
 ['Undrawn facilities: other legal entities','100 / 100 / 100']
 ].map(([name,p],i)=>entry('O'+(i+1),'Liquidity cash flows',name,'65(6)(i)',p+'% run-off or draw, as applicable.')),
 entry('OD','Liquidity cash flows','Derivative margin and collateral outflows','65(6)(i), note 8','Look-back approach at 95 / 99 / 99.9% confidence; compute collateral and margin from stressed market factors.'),
 ...[['HFT corporate bonds rated AA− or higher','15 / 30 / 60'],['HFT corporate bonds rated A+ to BBB−','50 / 75 / 100'],['HFT securitised instruments including RMBS','25 / 50 / 100'],['HFT equities','50 / 100 / 100']].map(([name,p],i)=>entry('H'+(i+1),'Liquidity cash flows',name,'65(6)(ii)',p+'% haircut.')),
 entry('H5','Liquidity cash flows','AFS / HTM securities or loans maturing within 30 days','65(6)(ii)','Apply the relevant haircut treatment above, as specified in the annex.'),
 entry('R2','Reverse','Business unviability reverse stress','H.5, 51–53','Specify the failure outcome, plausible reverse scenario, likelihood, and mitigating or contingency actions.',one),
 entry('X1','Combined','Multiple simultaneous shocks','62','Specify correlated shocks, check interactions and overlap. Use a bank-specific combined scenario.',one)
];
export const emptyTest = () => ({applicability:'Pending', rationale:'', results:{}});
export const emptyCustom = () => ({id:'B-'+crypto.randomUUID(),name:'',kind:'Forward',method:'External',scenario:'',horizon:'',metric:'',unit:'',source:'',result:null,opening:null,target:null,slope:null,shock:null,mitigation:''});
const numeric = v => typeof v==='number' && Number.isFinite(v) && Math.abs(v)<=1e12;
const described = v => typeof v==='string' && v.trim().length>=5;
const textField = v => typeof v==='string' && v.length<=2000;
const optionalNumber = v => v===null || numeric(v);
export function assertStressShape(s) {
 if(s===undefined)return;
 if(!s || !s.tests || typeof s.tests!=='object' || Array.isArray(s.tests) || !Array.isArray(s.custom) || s.custom.length>30)throw Error('Invalid stress register.');
 for(const [id,r] of Object.entries(s.tests)){
  const item=catalog.find(c=>c.id===id);
  if(!item || !r || !['Pending','Applicable','Not applicable'].includes(r.applicability) || !textField(r.rationale) || !r.results || typeof r.results!=='object' || Array.isArray(r.results))throw Error('Invalid catalogue entry.');
  for(const [tier,x] of Object.entries(r.results))if(!item.tiers.includes(tier) || !x || !['metric','unit','source'].every(k=>textField(x[k])) || !optionalNumber(x.value))throw Error('Invalid prescribed test result.');
 }
 const ids=new Set();
 for(const x of s.custom){
  if(!x || typeof x.id!=='string' || !/^B-[a-f0-9-]{36}$/.test(x.id) || ids.has(x.id) || !['Forward','Reverse'].includes(x.kind) || !['External','Linear'].includes(x.method) || !['name','scenario','horizon','metric','unit','source','mitigation'].every(k=>textField(x[k])) || !['result','opening','target','slope','shock'].every(k=>optionalNumber(x[k])))throw Error('Invalid bank-specific stress test.');
  ids.add(x.id);
 }
}
export function customResult(x){
 if(x.method==='External')return numeric(x.result)?{value:x.result,formula:'Result from bank model',working:x.source}:null;
 if(!numeric(x.opening)||!numeric(x.slope)||x.slope<=0)return null;
 if(x.kind==='Forward'&&numeric(x.shock)&&x.shock>=0)return {value:x.opening-x.slope*x.shock,formula:'Opening metric − deterioration per shock unit × shock',working:[x.opening,x.slope,x.shock].join(' | ')};
 if(x.kind==='Reverse'&&numeric(x.target))return {value:Math.max(0,(x.opening-x.target)/x.slope),formula:'MAX(0, (opening metric − failure threshold) / deterioration per shock unit)',working:[x.opening,x.target,x.slope].join(' | '),alreadyBreached:x.opening<=x.target};
 return null;
}
export function stressIssues(s, requireCatalogue=false){
 const issues=[];
 for(const item of catalog){
  const r=s?.tests[item.id];
  if(!r || r.applicability==='Pending'){if(requireCatalogue)issues.push(item.name+': decide applicability');continue;}
  if(!described(r.rationale))issues.push(item.name+': explain the selection or exclusion');
  if(r.applicability==='Applicable')for(const tier of item.tiers){
   const x=r.results[tier];
   if(!x || !numeric(x.value) || !described(x.source) || !x.metric.trim() || !x.unit.trim())issues.push(item.name+' / '+tier+': enter result, metric, unit and model reference');
  }
 }
 for(const x of s?.custom||[]){
  if(![x.name,x.scenario,x.horizon,x.metric,x.unit,x.source].every(v=>v.trim()) || !customResult(x) || (x.kind==='Reverse'&&(!numeric(x.target)||!described(x.mitigation))))issues.push((x.name||'Bank-specific test')+': complete scenario, horizon, metric, units, evidence and result; for reverse tests provide a failure threshold and action.');
 }
 return issues;
}
export function stressSnapshot(s){
 return {pack:PACK, catalogue:catalog.map(c=>({...c,...(s?.tests[c.id]||emptyTest())})), custom:(s?.custom||[]).map(x=>({...x,output:customResult(x)})), openItems:stressIssues(s,true)};
}
