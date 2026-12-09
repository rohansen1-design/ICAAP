'use client';
import {useState} from 'react';
import {catalog,emptyTest,emptyCustom,customResult,stressIssues} from '../lib/stress.mjs';

export function StressPanel({stress,change,editable,demo}:any){
 const [filter,setFilter]=useState('All');
 const [query,setQuery]=useState('');
 const value=stress||{tests:{},custom:[]};
 const issues=stressIssues(value,!demo);
 const edit=(id:string,patch:any)=>change({...value,tests:{...value.tests,[id]:{...(value.tests[id]||emptyTest()),...patch}}});
 const editCustom=(index:number,patch:any)=>change({...value,custom:value.custom.map((x:any,i:number)=>i===index?{...x,...patch}:x)});
 const n=(e:any)=>e.target.value===''?null:Number(e.target.value);
 const groups=[...new Set(catalog.map(c=>c.group))];
 const visible=catalog.filter(c=>(filter==='All'||c.group===filter)&&[c.name,c.id,c.reference,c.shock].join(' ').toLowerCase().includes(query.toLowerCase()));
 const resultFields=[['metric','Result metric'],['unit','Unit'],['source','Source model, run and evidence reference'],['value','Result value']];
 return <>
 <div className="callout">Annex IV, sections M–N and H.5. Review every entry. The RBI directs banks to apply the indicated shocks to their portfolios. Use “Not applicable” only where the exposure or rule genuinely does not apply, and explain why. The approver reviews the rationale.</div>
 <section className="panel"><h2>RBI shock register</h2><p>Record results from your bank’s validated source models at each specified severity. The register captures the prescribed inputs and evidence. It keeps these tests separate from the aggregate three-year scenario engine.</p>
 <div className="formgrid"><label className="field"><span>Risk area</span><select value={filter} onChange={e=>setFilter(e.target.value)}>{['All',...groups].map(x=><option key={x}>{x}</option>)}</select></label><label className="field"><span>Find a test or shock</span><input value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
 <p className="muted">{catalog.length} catalogue entries · {catalog.filter(c=>value.tests[c.id]?.applicability==='Applicable').length} applicable · {catalog.filter(c=>!value.tests[c.id]||value.tests[c.id].applicability==='Pending').length} awaiting applicability review</p>
 <details className="subdetail"><summary>{issues.length} open review items</summary><ul>{issues.map(x=><li key={x}>{x}</li>)}</ul></details></section>
 {visible.map(c=>{const r=value.tests[c.id]||emptyTest();return <details className="panel riskrow" key={c.id}><summary><span className="riskcode">{c.id}</span><span className="riskname">{c.name}<small>Annex IV {c.reference}</small></span><span className="badge">{r.applicability}</span></summary><div className="stress-body"><p>{c.shock}</p><div className="formgrid"><label className="field"><span>Applicability</span><select disabled={!editable} value={r.applicability} onChange={e=>edit(c.id,{applicability:e.target.value})}>{['Pending','Applicable','Not applicable'].map(x=><option key={x}>{x}</option>)}</select></label><label className="field"><span>Portfolio and rationale</span><textarea disabled={!editable} value={r.rationale} onChange={e=>edit(c.id,{rationale:e.target.value})}/></label></div>
 {r.applicability==='Applicable'&&c.tiers.map(tier=>{const result=r.results[tier]||{metric:'',unit:'',source:'',value:null};return <fieldset key={tier}><legend>{tier}</legend><div className="formgrid">{resultFields.map(([key,label])=><label className="field" key={key}><span>{label}</span><input disabled={!editable} type={key==='value'?'number':'text'} step="any" value={result[key]??''} onChange={e=>edit(c.id,{results:{...r.results,[tier]:{...result,[key]:key==='value'?n(e):e.target.value}}})}/></label>)}</div></fieldset>})}</div></details>})}
 <section className="panel"><div className="paneltitle"><h2>Bank-specific forward and reverse tests</h2><button className="button primary" disabled={!editable||value.custom.length>=30} onClick={()=>change({...value,custom:[...value.custom,emptyCustom()]})}>Add test</button></div>
 <p>Capture a bank model result, or use a simple single-factor calculation for a metric that deteriorates linearly. Use the external option for portfolio, nonlinear and multi-factor models.</p>
 {value.custom.map((x:any,i:number)=>{const output=customResult(x);const numericFields=x.method==='External'?[['result',x.kind==='Reverse'?'Required shock result':'Result value']]:[['opening','Opening metric'],['slope','Deterioration in metric per shock unit'],...(x.kind==='Forward'?[['shock','Stress in shock units']]:[])];return <details className="subdetail" key={x.id} open={!x.name}><summary>{x.name||'New test'} · {x.kind}</summary><div className="formgrid">
 {[['kind','Test type',['Forward','Reverse']],['method','Calculation method',['External','Linear']]].map(([k,label,options]:any)=><label className="field" key={k}><span>{label}</span><select disabled={!editable} value={x[k]} onChange={e=>editCustom(i,{[k]:e.target.value})}>{options.map((o:string)=><option key={o}>{o}</option>)}</select></label>)}
 {[['name','Test name'],['scenario','Scenario and approach'],['horizon','Time horizon'],['metric','Outcome metric'],['unit',x.kind==='Reverse'?'Required shock unit (include metric unit in metric name)':'Result unit'],['source','Calibration and model evidence'],...(x.kind==='Reverse'?[['mitigation','Plausibility, mitigating and contingency actions']]:[])].map(([key,label])=><label className="field" key={key}><span>{label}</span><input disabled={!editable} value={x[key]} onChange={e=>editCustom(i,{[key]:e.target.value})}/></label>)}
 {[...numericFields,...(x.kind==='Reverse'?[['target','Failure threshold in metric units']]:[])].map(([key,label])=><label className="field" key={key}><span>{label}</span><input disabled={!editable} type="number" step="any" value={x[key]??''} onChange={e=>editCustom(i,{[key]:n(e)})}/></label>)}</div>
 {output&&<div className="callout"><div><strong>{output.value.toLocaleString('en-IN',{maximumFractionDigits:6})} {x.unit}</strong><p>{output.formula} · {output.working}{output.alreadyBreached?' · Opening metric already meets the failure threshold.':''}</p></div></div>}
 {editable&&<button className="button secondary" onClick={()=>change({...value,custom:value.custom.filter((_:any,j:number)=>j!==i)})}>Remove from draft</button>}</details>})}</section></>;
}

export function Crissy({page,data,run,status,navigate}:any){
 const [open,setOpen]=useState(false);
 const [topic,setTopic]=useState('Next step');
 const pending=stressIssues(data?.stress,true).length;
 const choices:any={
  'Next step':[status==='Submitted'?'Review the frozen run, stress evidence and exclusions before deciding.':status==='Approved'?'Download the report and audit package from Review & approval.':!run?'Review the saved inputs, then run the capital assessment from Overview.':'Review the calculations and stress register before submitting.','Review & approval'],
  'Select RBI tests':[`Review the catalogue by risk area. Record each applicability decision and evidence. There are ${pending} open register items in this draft. Baseline in Annex IV is a shock severity, distinct from the three-year Base plan.`,'Stress tests'],
  'Add a reverse test':['Open Stress tests and add a bank-specific test. Choose Reverse, define failure, record the horizon and add a source run or a linear sensitivity. Document why the shock is plausible and how the bank could respond.','Stress tests'],
  'Explain results':['Open Results & workings, choose a scenario and expand the year. Capital headroom is the smallest surplus across the CET1, Tier 1 and total capital constraints.','Results & workings'],
  'Update the tool':['Makers can add or update tests and assumptions in the app. A developer can change the catalogue, formulas or interface in the source repository. See the technical guide for the release steps.','Guides & templates']
 };
 return <aside className="crissy" aria-label="Crissy assistant">{open&&<section className="panel crissy-panel"><div className="paneltitle"><h2>Crissy ☺️</h2><button className="button secondary" onClick={()=>setOpen(false)}>Close</button></div><p>Guided help for {page}. Choose a topic.</p><div className="buttonrow">{Object.keys(choices).map(t=><button key={t} className={'button '+(t===topic?'primary':'secondary')} onClick={()=>setTopic(t)}>{t}</button>)}</div><p className="crissy-answer" aria-live="polite">{choices[topic][0]}</p><button className="button secondary" onClick={()=>{navigate(choices[topic][1]);setOpen(false);}}>Open {choices[topic][1]}</button><small>Crissy uses built-in guidance and your current screen state.</small></section>}<button className="button primary crissy-launch" onClick={()=>setOpen(!open)} aria-expanded={open}>Crissy ☺️</button></aside>;
}
