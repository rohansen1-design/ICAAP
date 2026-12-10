import {aprilDemo,calculateApril,csvTemplate,inputs,readUpload,single} from './april-2027.mjs';

const labels={facilities:'CBS facilities',collateral:'Cash collateral',creditControls:'Credit reconciliation controls',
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
 for (const [module,output] of Object.entries(result)) {
  for (const item of output.questions) {
   const li=document.createElement('li');
   li.textContent=[module.toUpperCase(),item.id??item.row??item.field,item.question].join(' · ');
   list.append(li);
  }
 }
 get('questions').append(list.children.length?list:'All required questions for these module outputs are resolved.');
 get('results').replaceChildren();
 for (const [name,value,workings] of [
  ['Credit RWA',result.credit.creditRwa,result.credit.workings],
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
for(const [id,field] of [['date','asOf'],['scope','scope']]) {
 get(id).onchange=()=>{
  data[field]=get(id).value;
  actions.push({at:new Date().toISOString(),action:'Changed '+field,value:data[field]});
  render();
 };
}
get('demo').onclick=()=>load(aprilDemo(),'Loaded synthetic case');
get('clear').onclick=()=>load({asOf:'2027-04-01',scope:'SOLO',...Object.fromEntries(
 Object.keys(inputs).map(key=>[key,single.has(key)?{}:[]]))},'Started blank case');
get('export').onclick=()=>download('ICAAP_April_2027_draft.json',JSON.stringify({data,result,actions},null,2),'application/json');
load(aprilDemo(),'Loaded synthetic case');
