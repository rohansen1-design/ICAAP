const tables=[
 ['DF-1','Scope of application','Finance','Legal entity inventory, consolidation and regulatory scope reconciliation'],
 ['DF-2','Capital adequacy','Capital Management','Consolidation, subsidiary applicability and remaining credit and market risk charges'],
 ['DF-3','Credit risk','Credit Risk','Exposure distribution, impaired exposures, provisioning and movement schedules'],
 ['DF-4','Standardised approach','Credit Risk','Rating agency policy and complete exposure breakdown by risk-weight bucket'],
 ['DF-5','Credit risk mitigation','Credit Risk','Collateral and guarantee exposure breakdown by supported collateral and exposure class'],
 ['DF-6','Securitisation','Treasury','Securitisation inventory or supported applicability determination, plus remaining engine coverage'],
 ['DF-7','Trading book market risk','Market Risk','Policies, full trading perimeter and equity risk coverage'],
 ['DF-8','Operational risk','Operational Risk','Bank qualitative disclosure; BIA amount is mapped separately in DF-2'],
 ['DF-9','Interest rate risk in the banking book','ALM','Production assumptions, currency turnover and the DF-9 material currency threshold, methodology validation and reporting-scale reconciliation'],
 ['DF-10','Counterparty credit risk','Counterparty Risk','Wrong-way risk, limits, remaining product types, collateral and CVA hedge disclosures'],
 ['DF-11','Composition of capital','Finance','Complete capital register, all adjustments and reserve classification'],
 ['DF-12','Capital reconciliation','Finance','Published accounting to regulatory balance sheet bridge'],
 ['DF-13','Capital instrument features','Finance','Instrument-level terms and eligibility characteristics'],
 ['DF-14','Capital instrument terms','Finance','Instrument terms and conditions disclosures'],
 ['DF-15','Remuneration','HR and Governance','Policy and quantitative disclosures with approvals'],
 ['DF-16','Banking book equity','Market Risk','Equity inventory, valuations and applicable capital treatment'],
 ['DF-17','Leverage summary comparison','Finance','Published consolidated assets and each regulatory adjustment'],
 ['DF-18','Leverage ratio template','Finance','Remaining derivative and SFT rows and applicable perimeter']
];
const owners=['Capital Management','Finance and Governance','Finance and ALM','Risk and Capital Management','ALM and Risk','Risk','Independent Validation','Board Secretariat'];
export function buildCoverage(sections,lines,ready,rulebook){
 const sectionRows=sections.map((s,i)=>({item:'Section D '+(i+1)+' '+s.title,status:s.key&&!s.text?'Maker evidence required':'Pilot populated',owner:owners[i],
  source:s.key?'Report narrative and available integrated workings':'Capital and stress projections',
  blocker:i===2&&!ready?'Resolve calculation evidence before submission.':'Confirm scope, bank evidence and Board review.',rulebook}));
 const tableRows=tables.map(([item,title,owner,blocker])=>{
  const scoped=lines.filter(x=>x.id.startsWith(item+' '));
  return {item:item+' '+title,status:scoped.some(x=>x.status==='Calculated')?'Partially mapped':'Open',
   owner,source:scoped.length?scoped.map(x=>x.id).join(', '):'Bank evidence or implementation required',blocker,rulebook};
 });
 return [...sectionRows,...tableRows];
}
