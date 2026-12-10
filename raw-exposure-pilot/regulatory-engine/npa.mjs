export const npaFields=['npaBasis','specificProvision','partialWriteOff','npaGrossControl','npaProvisionControl','npaEvidence'];
export const specialNpaFields=['npaCollateralId','npaCollateralKind','npaCollateralValue','npaValuationDate','npaExpertValuer','npaAuditedBookValue','npaAuditDate','npaWorkingCondition','npaTitleEvidence','npaValuationEvidence'];
const n=x=>x==null||String(x).trim()===''?NaN:Number(x);
const money=x=>Number.isFinite(n(x))&&n(x)>=0;
const has=x=>typeof x==='string'&&x.trim()!=='';
const norm=x=>String(x??'').trim().toUpperCase();
const near=(a,b)=>Math.abs(a-b)<1e-7;

export function npaGroups(facilities){
 const grouped=new Map();
 for(const f of facilities){
  if(norm(f.status)!=='NPA')continue;
  const g=grouped.get(f.borrower)??{gross:0,provisions:0};
  g.gross+=n(f.drawn);
  g.provisions+=n(f.specificProvision)+n(f.partialWriteOff);
  grouped.set(f.borrower,g);
 }
 return grouped;
}

const date=x=>/^\d{4}-\d{2}-\d{2}$/.test(x??'')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
function withinMonths(value,asOf,months){
 if(!date(value)||!date(asOf)||value>asOf)return false;
 const [y,m,d]=asOf.split('-').map(Number);
 const first=new Date(Date.UTC(y,m-1-months,1)),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0));
 first.setUTCDate(Math.min(d,last.getUTCDate()));
 return value>=first.toISOString().slice(0,10);
}

function specialCollateral(f,asOf,gross,ask){
 const value=n(f.npaCollateralValue);
 if(!has(f.npaCollateralId)||!has(f.npaTitleEvidence)||!has(f.npaValuationEvidence)||!money(f.npaCollateralValue))
  ask('npaTitleEvidence','Supply the unique collateral ID, documented clear title and appropriation rights, supported valuation and valuation reference.');
 if(f.npaCollateralKind==='LAND_BUILDING'){
  if(norm(f.npaExpertValuer)!=='YES'||!withinMonths(f.npaValuationDate,asOf,36))
   ask('npaValuationDate','Supply a qualified expert valuation dated within three years of the reporting date.');
 }else if(f.npaCollateralKind==='PLANT_MACHINERY'){
  if(norm(f.npaWorkingCondition)!=='YES'||!withinMonths(f.npaAuditDate,asOf,18)||!money(f.npaAuditedBookValue))
   ask('npaAuditDate','Supply evidence of good working condition and the depreciated value from an audited borrower balance sheet no more than 18 months old.');
 }else ask('npaCollateralKind','Select land/buildings or plant/machinery and supply the required evidence.');
 const recognised=f.npaCollateralKind==='PLANT_MACHINERY'?Math.min(value,n(f.npaAuditedBookValue)):value;
 if(!(recognised>=gross))ask('npaCollateralValue','Demonstrate full coverage of the gross NPA from the eligible special collateral value. Use an evidenced alternative classification if full coverage fails.');
 return recognised;
}

export function evaluateNpa(f,group,ask,asOf){
 const gross=n(f.drawn),specific=n(f.specificProvision),writeOff=n(f.partialWriteOff);
 if(!has(f.npaEvidence)||!money(f.specificProvision)||!money(f.partialWriteOff)||!(gross>0)||specific+writeOff>gross)
  ask('npaEvidence','Supply the NPA classification, gross funded balance before provisions and partial write-offs, and separately reconciled specific provisions and partial write-offs.');
 if(!money(f.npaGrossControl)||!money(f.npaProvisionControl)||!near(group.gross,n(f.npaGrossControl))||!near(group.provisions,n(f.npaProvisionControl)))
  ask('npaGrossControl','Reconcile all funded NPAs of this borrower before collateral and the associated provisions plus partial write-offs to independent borrower controls.');
 if((f.currency&&f.currency!=='INR')||n(f.undrawn)!==0||f.commitment!=='none'||has(f.guaranteeId))
  ask('npaBasis','Use the domestic funded NPA scope with no undrawn commitments or guarantees.');
 const mortgage=f.npaBasis==='QUALIFYING_RESIDENTIAL';
 const cash=f.npaBasis==='ELIGIBLE_CASH';
 const special=f.npaBasis==='SPECIAL_FULL_COLLATERAL';
 if(!['UNSECURED_FOR_CAPITAL','QUALIFYING_RESIDENTIAL','ELIGIBLE_CASH','SPECIAL_FULL_COLLATERAL'].includes(f.npaBasis))
  ask('npaBasis','Choose unsecured, qualifying residential, eligible cash, or special full collateral, with supporting evidence.');
 if(cash&&!f.cashEvidence)ask('npaBasis','Link an eligible own-bank INR cash deposit with a documented lien and matched maturity in the protection register.');
 if(!cash&&f.cashEvidence)ask('npaBasis','Reconcile the linked cash protection. This case cannot combine cash with another NPA treatment.');
 if(!special&&has(f.npaCollateralId))ask('npaCollateralId','Reconcile the physical collateral assignment to the selected NPA treatment.');
 if(mortgage&&(norm(f.class)!=='HOUSING'||norm(f.mortgageQualified)!=='YES'))
  ask('mortgageQualified','Confirm the residential mortgage meets paragraph 55 and record the evidence in the NPA review.');
 if(!mortgage&&norm(f.class)==='HOUSING')
  ask('mortgageQualified','Resolve housing eligibility before using the unsecured NPA treatment. This pilot requires classification evidence for housing NPAs.');
 const provision=mortgage?specific+writeOff:group.provisions;
 const basis=mortgage?gross:group.gross;
 const high=2*provision>=basis,medium=5*provision>=basis;
 const ordinaryRw=high?50:medium?(mortgage?75:100):mortgage?100:150;
 const specialValue=special?specialCollateral(f,asOf,gross,ask):0;
 const facilityProvision=specific+writeOff;
 const specialApplied=special&&100*facilityProvision>=15*gross&&ordinaryRw>100;
 const rw=specialApplied?100:ordinaryRw;
 const ead=gross-facilityProvision;
 const cashCover=cash&&f.cashEvidence?Math.min(ead,n(f.cashEvidence.recognised)):0;
 return {gross,specific,writeOff,ead,rw,cashCover,riskExposure:ead-cashCover,specialValue,specialApplied,
  facilityProvisionPct:100*facilityProvision/gross,provisionPct:100*provision/basis,provisionBasis:basis,
  reference:mortgage?'¶68 and ¶55':cash?'¶63–65 and ¶160–162':special?'¶63–67':'¶63–65'};
}
