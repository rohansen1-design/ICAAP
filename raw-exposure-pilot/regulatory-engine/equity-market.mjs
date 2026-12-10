export const equityFields={
 equityPositions:['id','quantity','inrPrice','issuerOwnershipPct','scope','specificFloorConfirmed','evidence'],
 equityControls:['fairValue','controlEvidence','approval','severities']
};
const rates={BASELINE:.4,MEDIUM:.5,SEVERE:.6};
const text=x=>String(x??'').trim();
const n=x=>text(x)===''?NaN:Number(x);
const has=x=>typeof x==='string'&&x.trim()!=='';

export function assessEquity(d){
 const rows=d.equityPositions??[],c=d.equityControls;
 if(!c&&!rows.length)return {active:false,ready:true,questions:[],working:[],value:0,charge:0,rwa:0};
 const questions=[],working=[],ids=new Set();
 const ask=(section,row,field,message)=>questions.push({section,row,field,message,effect:'Trading equity capital'});
 for(const [i,x] of rows.entries()){
  const q=n(x.quantity),p=n(x.inrPrice),share=n(x.issuerOwnershipPct);
  if(!has(x.id)||ids.has(x.id)||!Number.isFinite(q)||q<=0||!Number.isFinite(p)||p<=0||
   !(share>0&&share<=10)||x.scope!=='LISTED_INR_NONFINANCIAL_NONAFFILIATE_HFT_LONG'||x.specificFloorConfirmed!=='YES'||!has(x.evidence)){
   ask('equityPositions',i,'evidence','Supply a unique eligible long listed INR trading position in an unaffiliated nonfinancial issuer, quantity, price, ownership at most 10%, and evidence that the 11.25% specific charge applies.');
   continue;
  }
  ids.add(x.id);
  const value=q*p/1e7;
  working.push({id:x.id,quantity:q,price:p,value,specific:.1125*value,general:.09*value,evidence:x.evidence});
 }
 const value=working.reduce((a,x)=>a+x.value,0);
 if(!rows.length||!Number.isFinite(value)||!(Math.abs(n(c?.fairValue)-value)<1e-7)||!has(c?.controlEvidence)||!has(c?.approval))
  ask('equityControls',null,'controlEvidence','Reconcile opening fair value to the independent GL inventory, certify full equity scope and approve applicable treatment.');
 if(questions.length)return {active:true,ready:false,questions,working,value:null,charge:null,rwa:null};
 const charge=value*(.1125+.09);
 return {active:true,ready:true,questions,working,value,charge,rwa:charge*12.5};
}
export function equityShock(input,result){
 const equity=result.working.equity,c=input.equityControls;
 const selection=text(c?.severities).toUpperCase();
 if(!equity.active||selection==='NONE')return {active:false,ready:false,questions:[],scenarios:[]};
 const questions=[];
 const ask=(field,message)=>questions.push({section:'equityControls',row:null,field,message,effect:'Annex IV equity stress'});
 const keys=selection.split(',').map(x=>x.trim());
 if(keys.some(x=>!Object.hasOwn(rates,x))||new Set(keys).size!==keys.length)
  ask('severities','Select BASELINE, MEDIUM and/or SEVERE once each, or NONE.');
 const e=result.working.eligibleCapital;
 if(!equity.ready||!e?.ready)ask('approval','Complete the equity valuation, scope and eligible capital controls first.');
 const scenarios=questions.length?[]:keys.map(k=>{
  const decline=rates[k],loss=equity.value*decline,rwa=e.totalRwa-equity.rwa*decline;
  const cet1=e.cet1-loss,totalCapital=e.total-loss;
  if(e.at1>0&&cet1/rwa<=.06125)ask('approval',k+' requires an instrument-level AT1 loss-absorption assessment.');
  return {key:k,decline:100*decline,loss,stressedEquityRwa:equity.rwa*(1-decline),rwa,cet1,totalCapital,ratio:100*totalCapital/rwa,
   working:equity.working.map(x=>({id:x.id,openingValue:x.value,stressedPrice:x.price*(1-decline),stressedValue:x.value*(1-decline),loss:x.value*decline}))};
 });
 return {active:true,ready:!questions.length,questions,scenarios:questions.length?[]:scenarios,
  method:'Annex IV ¶64(3). Pre-tax equity repricing on a fixed inventory; only equity market RWA changes. No tax relief, loss absorption or management offsets.'};
}
