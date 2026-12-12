import {calculateApril} from './april-2027.mjs';
import {aprilStatutoryControlsTemplate} from './regulatory-engine/april-release-controls.mjs';

// Test fixture. Real independent controls must come from separately sourced bank extracts.
export function completeSyntheticStatutoryControls(data,template=aprilStatutoryControlsTemplate(data)){
 const controls=structuredClone(template),opening=calculateApril(data);
 const {inventory,overlays,provisionBasis,releaseEvidence}=controls;
 const bankId='SYNTHETIC-TEST-BANK';
 inventory.bankId=bankId;
 inventory.perimeterEvidence='Synthetic bank perimeter and GL control';
 for(const group of inventory.groups){
  group.evidence='Synthetic source reconciliation for '+group.group;
  for(const record of group.rows){
   const source=data[group.group].find(row=>(row.id??row.holdingId??row.yearEnd)===record.id);
   if(!source)throw Error('Synthetic template does not match '+group.group+' '+record.id);
   record.sourceId='SYNTHETIC/'+group.group+'/'+record.id;
   for(const key of Object.keys(group.totals))record[key]=source[key];
  }
  for(const key of Object.keys(group.totals))group.totals[key]=group.rows.reduce((sum,r)=>sum+Number(r[key]),0);
 }
 for(const row of inventory.unsupported)Object.assign(row,{recordCount:0,grossAmount:0,evidence:'Synthetic zero inventory'});
 Object.assign(overlays,{bankId,institutionType:'DOMESTIC_COMMERCIAL_BANK',dsibBucket:0,cccb:0,
  designationEvidence:'Synthetic non-designation',cccbEvidence:'Synthetic zero countercyclical buffer',
  supervisoryCet1:0,supervisoryTier1:0,supervisoryTotal:0,supervisoryEvidence:'Synthetic no additional requirement'});
 Object.assign(provisionBasis,{creditRwa:opening.bridge.rows.find(r=>r.id==='credit').rwa,ccrRwa:opening.ccr.rwa,
  ccrTreatment:'INCLUDED',ccrTreatmentEvidence:'Synthetic bilateral provision basis',evidence:'Synthetic RWA control'});
 Object.assign(releaseEvidence,{bankId,inventoryReference:'Synthetic inventory extract',preparedBy:'Synthetic preparer',
  reviewedBy:'Synthetic reviewer',reviewDate:data.asOf});
 for(const row of releaseEvidence.ccrClasses){
  row.positionIds=row.kind==='BILATERAL_OTC'?data.ccrTrades.map(t=>t.id):[];
  row.rwa=row.kind==='BILATERAL_OTC'?opening.ccr.rwa:0;
  row.evidence='Synthetic class-level accounting control';
 }
 for(const row of releaseEvidence.supervisoryRegister)
  Object.assign(row,{bankId,rate:0,effectiveFrom:data.asOf,effectiveThrough:data.asOf,reference:'Synthetic decision',
   officialUrl:'https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13159',decision:'NO_ADDITIONAL_REQUIREMENT'});
 return controls;
}
