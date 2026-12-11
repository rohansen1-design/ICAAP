// Management preview: overlay rates are externally determined, not inferred from bank identity.
export function assessCapitalOverlays({cet1,tier1,total,rwa},{ccb,ccyb,dsib,supervisoryCet1=0,supervisoryTier1=0,supervisoryTotal=0,evidence}){
 const values=[cet1,tier1,total,rwa,ccb,ccyb,dsib,supervisoryCet1,supervisoryTier1,supervisoryTotal];
 if(values.some(x=>!Number.isFinite(x))||rwa<=0||tier1<cet1||total<tier1||values.slice(4).some(x=>x<0)||typeof evidence!=='string'||!evidence.trim())throw Error('Invalid capital or overlay inputs');
 const buffer=ccb+ccyb+dsib;
 const rows=[['CET1',cet1,5.5,supervisoryCet1],['TIER1',tier1,7,supervisoryTier1],['TOTAL',total,9,supervisoryTotal]].map(([tier,capital,minimum,supervisory])=>{
 const target=minimum+buffer+supervisory,ratio=100*capital/rwa,required=rwa*target/100;
 return {tier,capital,ratio,minimum,buffer,supervisory,target,required,headroom:capital-required,minimumBreach:ratio<minimum,targetBreach:ratio<target};
 });
 return {rows,buffer,evidence,previewOnly:true};
}
