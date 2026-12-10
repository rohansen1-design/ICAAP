// References use Annex IV numbering, distinct from the numbered main Directions.
const entry=(id,reference,label,data)=>Object.freeze({id,reference,label,data});
export const stressCatalog=Object.freeze([
 entry('NPA','63(2)','NPA and provisioning increase','Loan classifications, net NPA base and provisions'),
 entry('INDUSTRY_NPA','63(3)','NPA increase in top five industries','Industry codes, net NPA and rankings'),
 entry('SECTOR_NPA','63(4)','NPA increase in specified sectors','Sector codes and net NPA'),
 entry('RESTRUCTURED','63(5)','Restructured asset slippage','Restructured standard asset records'),
 entry('COLLATERAL','63(6)','Collateral depletion','Collateral valuations and CRM links'),
 entry('DOWNGRADE','63(7)','Counterparty downgrade','External or approved internal rating ladders and exposure classes'),
 entry('SINGLE_NAME','63(8)','Top borrower defaults','Borrower-level exposures and loss assumptions'),
 entry('GROUP','63(9)','Group member defaults','Connected group and member exposures'),
 entry('SECTOR_DEFAULT','63(10)','Top sector defaults','Exposure by industry and sector'),
 entry('FX_DOWN','64(1)(ii)','INR depreciation','Currency-level positions and valuation inputs'),
 entry('FX_UP','64(1)(iii)','INR appreciation','Currency-level positions and valuation inputs'),
 entry('FX_REVERSE','64(1)(iv)','FX reverse stress','Tier 1, exposure, horizon, FX repricing and threshold definition'),
 entry('RATE_PARALLEL','64(2)(ii)(a)','Parallel INR rate shocks','Banking and trading book cash flows, valuations and repricing'),
 entry('RATE_STEEPEN','64(2)(ii)(b)','INR curve steepening','Dated cash flows and tenor curves'),
 entry('RATE_INVERT','64(2)(ii)(c)','INR curve inversion','Dated cash flows and tenor curves'),
 entry('EQUITY','64(3)','Equity price decline','Equity positions and valuations'),
 entry('LIQUIDITY_IDIO','65(2)','Institution-specific liquidity crisis','Cash-flow ladder and bank-specific runoff assumptions'),
 entry('LIQUIDITY_MARKET','65(3)','Market-wide liquidity crisis','Cash-flow ladder and market liquidity assumptions'),
 entry('LIQUIDITY_COMBINED','65(4)','Combined liquidity crisis','Integrated assumptions and cash-flow ladder'),
 entry('LIQUIDITY_RUNOFF','65(6)','Liquidity runoffs and flows','Balances, collateral and runoff categories'),
 entry('DERIVATIVE_MARGIN','Annex IV pp. 413–414','Derivative collateral and margin stress','Trades, margin terms and factor shock distributions')
]);

export function planStress(decisions){
 if(!Array.isArray(decisions))throw TypeError('Provide a list of stress-test decisions.');
 const known=new Map(stressCatalog.map(x=>[x.id,x])), byId=new Map();
 for(const row of decisions){
  if(!row||!known.has(row.id)||byId.has(row.id))throw Error('Use unique IDs from the Annex IV stress catalogue.');
  byId.set(row.id,row);
 }
 return stressCatalog.map(test=>{
  const choice=byId.get(test.id);
  if(choice?.status==='Selected')return {...test,status:'Calculation pending',blocker:'Implement and validate this Annex IV shock. Inputs: '+test.data};
  if(choice?.status==='Out of scope'&&typeof choice.evidence==='string'&&choice.evidence.trim())
   return {...test,status:'Applicability review pending',blocker:'Approver must substantiate the applicability decision.',evidence:choice.evidence};
  return {...test,status:'Maker decision required',blocker:'Confirm applicability and provide portfolio evidence.'};
 });
}
