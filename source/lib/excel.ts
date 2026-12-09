import {fields} from './engine.mjs';
export async function parseWorkbook(file:File){
 if(!file.name.toLowerCase().endsWith('.xlsx'))throw new Error('Use the supplied .xlsx workbook.');
 if(file.size>5*1024*1024)throw new Error('Maximum workbook size is 5 MB.');
 const XLSX=await import('xlsx');const bytes=await file.arrayBuffer();const wb=XLSX.read(bytes,{type:'array',cellFormula:true});const result:any={};
 for(const [group,defs] of Object.entries(fields) as any){const sheetName=group[0].toUpperCase()+group.slice(1);const ws=wb.Sheets[sheetName];if(!ws)throw new Error(`Missing sheet: ${sheetName}`);
 const range=XLSX.utils.decode_range(ws['!ref']||'A1');if(range.e.r>500||range.e.c>30)throw new Error(`${sheetName}: excessive dimensions`);
 for(const [key,cell] of Object.entries(ws) as any)if(!key.startsWith('!')&&cell.f)throw new Error(`${sheetName}!${key}: paste values; formulas are not accepted.`);
 const rows:any[][]=XLSX.utils.sheet_to_json(ws,{header:1,defval:null,range:{s:{r:5,c:0},e:range.e},blankrows:false});
 const number=(value:any,label:string)=>{if(value===null||value==='')return null;if(typeof value!=='number'||!Number.isFinite(value))throw new Error(`${label}: enter a number, not text.`);return value;};
 if(['profile','capital','config'].includes(group)){
 if(rows[0]?.[1]!=='key'||rows[0]?.[2]!=='value')throw new Error(`${sheetName}: retain key/value headings in B6:C6.`);
 const data:any={};for(const row of rows.slice(1)){if(row[1]===null)continue;const def=defs.find((d:any)=>d[0]===row[1]);if(!def)throw new Error(`${sheetName}: unknown key ${row[1]}`);if(Object.hasOwn(data,row[1]))throw new Error(`${sheetName}: duplicate key ${row[1]}`);data[row[1]]=def[2]==='number'?number(row[2],`${sheetName} ${row[1]}`):String(row[2]??'');}for(const def of defs)if(!Object.hasOwn(data,def[0]))throw new Error(`${sheetName}: missing key ${def[0]}`);result[group]=data;
 }else{
 if(defs.some((d:any,i:number)=>rows[0]?.[i+1]!==d[0]))throw new Error(`${sheetName}: retain column headings on row 6.`);
 result[group]=rows.slice(1).filter(r=>r[1]!==null&&r[1]!=='').map(r=>Object.fromEntries(defs.map((def:any,i:number)=>[def[0],def[2]==='number'?number(r[i+1],`${sheetName} ${def[0]}`):String(r[i+1]??'')])));
 }}
 const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');return {data:result,hash};
}
