export const npaFields=['npaBasis','specificProvision','partialWriteOff','npaGrossControl','npaProvisionControl','npaEvidence'];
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

export function evaluateNpa(f,group,ask){
 const gross=n(f.drawn),specific=n(f.specificProvision),writeOff=n(f.partialWriteOff);
 if(!has(f.npaEvidence)||!money(f.specificProvision)||!money(f.partialWriteOff)||!(gross>0)||specific+writeOff>gross)
  ask('npaEvidence','Supply the NPA classification, gross funded balance before provisions and partial write-offs, and separately reconciled specific provisions and partial write-offs.');
 if(!money(f.npaGrossControl)||!money(f.npaProvisionControl)||!near(group.gross,n(f.npaGrossControl))||!near(group.provisions,n(f.npaProvisionControl)))
  ask('npaGrossControl','Reconcile all funded NPAs of this borrower before collateral and the associated provisions plus partial write-offs to independent borrower controls.');
 if((f.currency&&f.currency!=='INR')||n(f.undrawn)!==0||f.commitment!=='none'||has(f.guaranteeId)||f.cashEvidence)
  ask('npaBasis','Use the funded NPA scope without undrawn commitments or guaranteed or cash-secured portions. Recognised protection requires a separate NPA treatment.');
 const mortgage=f.npaBasis==='QUALIFYING_RESIDENTIAL';
 if(!['UNSECURED_FOR_CAPITAL','QUALIFYING_RESIDENTIAL'].includes(f.npaBasis))
  ask('npaBasis','Document whether the exposure is unsecured for capital purposes or a qualifying residential mortgage. Eligible secured portions and the special collateral treatment require a separate method.');
 if(mortgage&&(norm(f.class)!=='HOUSING'||norm(f.mortgageQualified)!=='YES'))
  ask('mortgageQualified','Confirm the residential mortgage meets paragraph 55 and record the evidence in the NPA review.');
 if(!mortgage&&norm(f.class)==='HOUSING')
  ask('mortgageQualified','Resolve housing eligibility before using the unsecured NPA treatment. This pilot requires classification evidence for housing NPAs.');
 const provision=mortgage?specific+writeOff:group.provisions;
 const basis=mortgage?gross:group.gross;
 const high=2*provision>=basis,medium=5*provision>=basis;
 const rw=high?50:medium?(mortgage?75:100):mortgage?100:150;
 return {gross,specific,writeOff,ead:gross-specific-writeOff,rw,
  provisionPct:100*provision/basis,provisionBasis:basis,
  reference:mortgage?'¶68 and ¶55':'¶63–65'};
}
