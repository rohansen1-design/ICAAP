import {prompts} from './report-pack.mjs';
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>typeof x==='number'?x.toLocaleString('en-IN',{maximumFractionDigits:4}):x??'—';
const table=(headers,rows)=>'<div class="table"><table><thead><tr>'+headers.map(x=>'<th>'+escape(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+escape(fmt(x))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';

export const example={
 entity:'Synthetic domestic commercial bank on a solo basis. The pilot covers loans, commitments, cash and guarantees, CET1, spot FX, IRS and USD/INR forwards.',
 conclusion:'Use the calculated capital and leverage metrics to review the scenario. A bank capital target, complete material risk assessment and Board approval are pending.',
 risk:'The pilot includes loan, counterparty, market and operational risk. Residual CRM sensitivity is modelled. Additional material Pillar 2 quantification and evidence are pending.',
 actions:'The synthetic scenario assumes no new issuance or contingent management actions. In a bank run, document action triggers, owners, timing and feasibility.',
 aggregation:'Pillar 1 RWA components are added. The residual CRM effect is included in the weaker recovery scenario. No diversification benefit is taken.',
 validation:'The pilot results can be reproduced from the saved snapshot. Independent bank model validation, exceptions and calibration evidence are pending.',
 use:'Synthetic committee review illustrates how capital and scenario figures could inform limits and capital plans. Bank oversight, reporting cadence and Board approval are pending.'
};
export function reportBody(pack){
 const metrics=table(['Measure','Value'],[['CET1 (₹ crore)',pack.metrics.cet1],['Tier 1 (₹ crore)',pack.metrics.tier1],['Total capital (₹ crore)',pack.metrics.totalCapital],['Total RWA (₹ crore)',pack.metrics.rwa],['Total capital ratio (%)',pack.metrics.capitalRatio],['Leverage ratio (%)',pack.metrics.leverageRatio]]);
 const projection=table(['Year','Base RWA','Stress RWA','Base capital','Stress capital','Base ratio (%)','Stress ratio (%)'],pack.projections.map(p=>[p.year,p.baseRwa,p.stressRwa,p.baseCapital,p.stressCapital,p.baseRatio,p.stressRatio]));
 const runoff=pack.projections.some(p=>p.capitalStack)?table(['Projection date','Scenario','CET1','Tier 1','Tier 2 debt','Capped provisions','Tier 2','Total capital'],pack.projections.flatMap(p=>{
  const x=p.capitalStack, debt=x.debt.reduce((a,t)=>a+t.recognised,0);
  return [['Base',x.base],['Stress',x.stress]].map(([name,y])=>[x.asOf,name,y.cet1,y.tier1,debt,x.provisions,y.tier2,y.total]);
 }))+table(['Projection date','Instrument','Maturity','Recognition (%)','Recognised debt'],pack.projections.flatMap(p=>p.capitalStack.debt.map(x=>[p.capitalStack.asOf,x.id,x.maturityDate,100*x.factor,x.recognised]))):'';
 const assumptions=table(['Scenario input','Value'],[
  ['Business plan approval',pack.assumptions.plan?.approval],['Annual RWA growth (%)',pack.assumptions.plan?.rwaGrowth],
  ['Annual profit (₹ crore)',pack.assumptions.plan?.profit],['Stress default rate (%)',pack.assumptions.plan?.defaultRate],
  ['INR rate shock (bp)',pack.assumptions.irs?.shockBps],['USD/INR change (%)',pack.assumptions.fx?.usdShockPct]
 ]);
 const irrbb=pack.irrbb.active?
  '<h4>Banking-book rate risk</h4><p>'+escape(pack.irrbb.method)+'</p><p>'+escape(pack.irrbb.reference)+'</p>'+
  (pack.irrbb.ready?table(['Currency','Scenario','Shock (bp)','Base EVE','Base NII','ΔEVE','ΔNII'],pack.irrbb.results.flatMap(x=>[
   [x.currency,'Up',x.up.shockBps,x.base.eve,x.base.nii,x.up.deltaEve,x.up.deltaNii],
   [x.currency,'Down',x.down.shockBps,x.base.eve,x.base.nii,x.down.deltaEve,x.down.deltaNii]
  ])):'<p>IRRBB figures withheld. Resolve the evidence questions.</p>'):'';
 const e=pack.eligibleCapital;
 const eligible=e.active?'<h4>Expanded current capital assessment</h4><p>This capital stack feeds opening capital, the leverage numerator, projected capital and the mapped disclosures.</p>'+
 (e.ready?table(['Measure','₹ crore or %'],[
  ['CET1',e.cet1],['CET1 deductions',e.deducted],['AT1',e.at1],['Tier 1',e.tier1],['Recognised Tier 2 debt',e.tier2Debt],['General provision cap',e.provisionCap],['Recognised provisions',e.provisions],['Tier 2',e.tier2],['Total capital',e.total],['Total capital ratio (%)',e.conservation.ratios.total],['CET1 available for buffer',e.conservation.freeCet1],['CCB requirement',e.conservation.bufferRequirement],['CCB shortfall',e.conservation.bufferShortfall]
 ])+table(['Source ID','Class','Gross','Eligible DTL','Recognised amount or deduction','Rule','Evidence'],e.working.map(x=>[x.id,x.kind,x.gross,x.dtl,x.recognised,x.reference,x.evidence])):'<p>Expanded capital assessment withheld. Resolve the source and controls questions.</p>'):'';
 const shock=pack.npaShock;
 const npa=shock.active?'<h4>Annex IV NPA shocks</h4>'+
 (shock.ready?'<p>'+escape(shock.method)+'</p>'+table(['Severity','Net NPA target','Stressed net NPA','Gross migration','Additional provisions','RWA','CET1','Total capital ratio (%)'],
  shock.scenarios.map(x=>[x.key,x.target,x.netNpa,x.required,x.additionalProvision,x.rwa,x.cet1,x.totalRatio]))+
  shock.scenarios.map(x=>'<details><summary>'+escape(x.key)+' facility workings</summary>'+
    (x.restructured?table(['Facility','Restructured standard balance','Gross slippage (%)','Gross slippage'],x.restructured.slippages.map(y=>[y.id,y.gross,100*x.restructured.rate,y.amount])):'')+
    (x.groups.length?table(['Segment','Gross denominator','Opening net NPA','Target net NPA','Stressed net NPA'],x.groups.map(g=>[g.key,g.gross,g.netNpa,g.target,g.result])):'')+
    table(['Existing NPA','Opening provision','Stressed provision','Net NPA','Stressed RWA'],x.existing.map(y=>[y.id,y.openingProvision,y.provision,y.netNpa,y.rwa]))+
    table(['Performing facility','Migration','Substandard','Doubtful','Standard provision','Migrated provision','Migrated RWA'],x.migrated.map(y=>[y.id,y.grossMigration,y.substandard,y.grossDoubtful,y.standardProvision,y.npaProvision,y.npaRwa]))+'</details>').join(''):'<p>Selected NPA shocks withheld pending evidence.</p>'):'';
 const depletion=pack.collateralShock;
 const collateral=depletion.active?'<h4>Annex IV Shock 5 · collateral value depletion</h4>'+
 (depletion.ready?'<p>'+escape(depletion.method)+'</p>'+table(['Severity','Value decline %','Credit RWA change','Total RWA','CET1','Total capital ratio %'],
  depletion.scenarios.map(x=>[x.key,x.decline,x.creditRwaChange,x.totalRwa,x.cet1,x.capitalRatio]))+
  depletion.scenarios.map(x=>'<details><summary>'+escape(x.key)+' collateral workings</summary>'+
    table(['Facility','Opening value','Stressed value','Stressed special eligible value','Opening LTV %','Stressed LTV %','Opening RW %','Stressed RW %','Opening RWA','Stressed RWA','Treatment'],
     x.working.map(y=>[y.id,y.openingValue,y.stressedValue,y.stressedEligibleValue,y.openingLtv,y.stressedLtv,y.openingRw,y.stressedRw,y.openingRwa,y.stressedRwa,y.treatment]))+'</details>').join(''):
  '<p>Shock 5 withheld pending evidence or stressed treatment.</p>'):'';
 const rating=pack.ratingShock;
 const downgrade=rating.active?'<h4>Annex IV Shock 6 · counterparty rating downgrade</h4>'+
 (rating.ready?'<p>'+escape(rating.method)+'</p>'+table(['Severity','Target %','Effective %','Credit facility RWA change','CCR RWA change','CVA RWA change','Posted receivable RWA change','Total RWA change','Capital ratio %'],
  rating.scenarios.map(x=>[x.key,x.requestedPct,x.actualPct,x.after.loan-x.before.loan,x.after.ccr-x.before.ccr,x.after.cva-x.before.cva,x.after.posted-x.before.posted,x.rwaChange,x.capitalRatio]))+
  rating.scenarios.map(x=>'<details><summary>'+escape(x.key)+' rating workings</summary>'+
   table(['Opening grade','Borrowers','Unrounded target','Selected','Actual share %'],x.allocations.map(y=>[y.grade,y.borrowers,y.target,y.selected,y.share]))+
   table(['Borrower','Opening rating','Stressed rating','Approved rank'],x.chosen.map(y=>[y.borrower,y.grade,y.stressedRating,y.priority]))+
   table(['Facility','Borrower','Opening RW %','Stressed RW %','Opening RWA','Stressed RWA'],x.facilities.map(y=>[y.id,y.borrower,y.openingRw,y.stressedRw,y.openingRwa,y.stressedRwa]))+
   table(['Counterparty','Opening CVA weight','Stressed CVA weight','CVA exposure','Stressed discounted weighted exposure'],x.cvaBridge.map(y=>[y.borrower,y.openingWeight,y.stressedWeight,y.exposure,y.weighted]))+'</details>').join(''):
  '<p>Shock 6 withheld pending evidence or a supported downgrade treatment.</p>'):'';
 const nameShock=pack.singleNameShock;
 const defaults=nameShock.active?'<h4>Annex IV Shocks 7–9 · concentration defaults</h4>'+
 (nameShock.ready?'<p>'+escape(nameShock.method)+'</p>'+table(['Severity','Group or sectors','Selected borrowers','Default provisions','Credit RWA change','Total RWA','Stressed CET1','Capital ratio %'],
  nameShock.scenarios.map(x=>[x.key,x.groupId??x.segments.map(y=>y.id).join(', '),x.borrowers.map(y=>y.borrower).join(', '),x.loss,x.delta,x.rwa,x.cet1,x.capitalRatio]))+
  (nameShock.groupRanking.length?table(['Group','Gross exposure','Members','Tie priority'],nameShock.groupRanking.map(x=>[x.id,x.exposure,x.memberCount,x.priority])):'')+
  (nameShock.segmentRanking.length?table(['Industry or sector','Gross exposure','Borrowers','Tie priority'],nameShock.segmentRanking.map(x=>[x.id,x.exposure,x.borrowerCount,x.priority])):'')+
  '<details><summary>Opening ranking and tie controls</summary>'+table(['Borrower','Drawn','Gross undrawn','Gross derivative exposure','Ranking exposure','Tie priority'],
   nameShock.ranking.map(x=>[x.borrower,x.loan,x.undrawn,x.treasury,x.exposure,x.priority]))+'</details>'+
  nameShock.scenarios.map(x=>'<details><summary>'+escape(x.key)+' borrower and facility workings</summary>'+
   table(['Facility','Borrower','Segment','Gross','Provision','Net exposure','Borrower provision %','Opening RW %','Stressed RW %','Opening RWA','Stressed RWA'],
    x.facilityWork.map(w=>[w.id,w.borrower,w.segmentId,w.gross,w.provision,w.netExposure,w.provisionPct,w.openingRw,w.stressedRw,w.openingRwa,w.stressedRwa]))+'</details>').join(''):
  '<p>Selected concentration shocks withheld pending evidence or a supported default treatment.</p>'):'';
 const ax=pack.annexFx,ar=pack.annexIr;
 const annexFx=ax.active?'<h4>Annex IV foreign exchange and reverse stress</h4>'+
 (ax.ready?'<p>'+escape(ax.method)+'</p>'+table(['Scenario','Shock %','FX P&L','Actual NOOP','FX RWA','Tier 1 ratio %','Total capital ratio %'],
  ax.scenarios.map(x=>[x.key,x.shockPct,x.pnl,x.actual,x.fxRwa,x.tier1Ratio,x.totalRatio]))+
  (ax.reverse?table(['Reverse stress status','Approved max depreciation %','Threshold %','Depreciation at breach %','Tier 1 ratio at range end %'],
   [[ax.reverse.status,ax.reverse.maxDepreciationPct,ax.reverse.thresholdPct,ax.reverse.result?.shockPct,ax.reverse.endRatio]]):'')+
  [...ax.scenarios,...(ax.reverse?.result?[{...ax.reverse.result,key:'60-day reverse stress'}]:[])].map(x=>'<details><summary>'+escape(x.key)+' FX workings</summary>'+
   table(['Currency','Opening spot','Forward PV','Stressed net','Spot P&L','Forward P&L'],x.currencies.map(y=>[y.currency,y.openingSpot,y.openingForward,y.stressedNet,y.spotPnl,y.forwardPnl]))+
   table(['Trade','Opening MTM','Stressed MTM','P&L'],x.trades.map(y=>[y.id,y.openingMtm,y.stressedMtm,y.pnl]))+'</details>').join(''):'<p>FX scenarios withheld pending scope or valuation evidence.</p>'):'';
 const annexIr=ar.active?'<h4>Annex IV interest-rate stress</h4>'+
 (ar.ready?'<p>'+escape(ar.method)+'</p>'+table(['Scenario','Banking ΔEVE','Banking ΔNII','Trading P&L','Trading-only capital ratio %'],
  ar.scenarios.map(x=>[x.key,x.deltaEve,x.deltaNii,x.pnl,x.tradingOnlyCapitalRatio]))+
  ar.scenarios.map(x=>'<details><summary>'+escape(x.key)+' rate workings</summary>'+
   table(['Tenor (years)','Shock (bp)'],x.knots.map(y=>[y.tenor,y.bps]))+
   table(['Banking position','ΔEVE','ΔNII'],x.bankingRows.map(y=>[y.id,y.deltaEve,y.deltaNii]))+
   table(['Trading position','Opening proxy','Stressed proxy','Trading P&L'],x.trading.map(y=>[y.id,y.openingProxy,y.stressedProxy,y.pnl]))+'</details>').join(''):'<p>Interest-rate scenarios withheld pending scope or valuation evidence.</p>'):'';
 const eq=pack.equity;
 const equity=eq.active?'<h4>Annex IV equity-price stress</h4>'+
 (eq.ready?'<p>'+escape(eq.method)+'</p>'+table(['Severity','Price decline %','Pre-tax loss','Stressed equity RWA','Total RWA','CET1','Capital ratio %'],
  eq.scenarios.map(x=>[x.key,x.decline,x.loss,x.stressedEquityRwa,x.rwa,x.cet1,x.ratio]))+
  eq.scenarios.map(x=>'<details><summary>'+escape(x.key)+' equity workings</summary>'+
   table(['Position','Opening value','Stressed INR price','Stressed value','Loss'],x.working.map(y=>[y.id,y.openingValue,y.stressedPrice,y.stressedValue,y.loss]))+'</details>').join(''):
  '<p>Equity stress withheld pending the required controls.</p>'):'';
 const lq=pack.liquidity;
 const liquidity=lq.active?'<h4>Annex IV liquidity stress</h4>'+
 (lq.ready?'<p>'+escape(lq.method)+'</p>'+table(['Scenario','Severity','Horizon end','First shortfall','Peak funding gap','Closing cash'],
  lq.scenarios.map(x=>[x.type,x.severity,x.endDate,x.firstShortfall??'None',x.peakFundingGap,x.closingBalance]))+
  lq.scenarios.map(x=>'<details><summary>'+escape(x.type+' '+x.severity)+' liquidity workings</summary>'+
   table(['Date','Inflows','Outflows','Daily net flow','Cumulative cash'],x.ladder.map(y=>[y.date,y.inflow,y.outflow,y.net,y.balance]))+
   table(['Source','Category','Date','Base amount','Recognised/runoff %','Inflow','Outflow'],x.working.map(y=>[y.id,y.category,y.date,y.opening,y.rate,y.inflow,y.outflow]))+'</details>').join(''):
  '<p>Liquidity scenarios withheld pending the required source controls.</p>'):'';
 const cl=pack.capitalLiquidity;
 const actions=cl.active?'<h4>Combined capital–liquidity stress and management actions</h4>'+
 (cl.ready?'<p>'+escape(cl.method)+'</p>'+table(['Case','First shortfall','Peak funding gap','Closing cash','CET1','RWA','Capital ratio %'],
  [['Without actions',cl.without],['With actions',cl.with]].map(([name,x])=>[name,x.firstShortfall??'None',x.peakFundingGap,x.closingBalance,x.cet1,x.rwa,x.capitalRatio]))+
  table(['Asset','Action','Settlement','Proceeds','Cash repayment','Sale loss','Accrued funding cost','RWA removed'],
   cl.working.map(x=>[x.assetId,x.action,x.settlement,x.proceeds,x.repayment,x.loss,x.cost,x.removedRwa]))+
  '<details><summary>Daily cash comparison</summary>'+table(['Date','Without actions','Action cash flow','With actions'],cl.ladder.map(x=>[x.date,x.balance,x.actionFlow,x.withActions]))+'</details>':
  '<p>Management action scenario withheld pending source evidence.</p>'):'';
 const mc=pack.marketConversion;
 const conversion='<h4>Market RWA conversion</h4>'+table(['Risk','Pilot RWA','Table 45 comparison','Basis'],
  [['Interest rate',mc.ir.rwa,mc.ir.rwa,mc.ir.reference],['FX',mc.fx.pilotRwa,mc.fx.table45Rwa,mc.fx.reference]]);
 const ml=pack.marginLookback;
 const margin=ml.active?'<h4>Derivative margin look-back</h4>'+
 (ml.ready?'<p>'+escape(ml.method)+'</p>'+table(['Severity','Confidence %','Rank','Observation date','Cash outflow'],
  ml.quantiles.map(x=>[x.name,x.confidencePct,x.rank,x.date,x.outflow]))+
 (ml.settlement?table(['Scenario date field','Call date','Settlement date'],ml.settlement.map(x=>[x.field,x.call,x.settled])):'')+
 (ml.tailWorkings??[]).map(x=>'<details><summary>'+escape(x.name)+' trade revaluation and cash calls</summary>'+
  table(['Trade','Opening MTM','Stressed MTM','P&L'],[...x.swaps,...x.forwards].map(y=>[y.id,y.opening,y.stressed,y.pnl]))+
  table(['Netting set','Trades','Stressed MTM','Opening collateral','Target collateral','Signed cash outflow'],
   x.calls.map(y=>[y.id,y.tradeIds.join(', '),y.mtm,y.openingCollateral,y.target,y.netOutflow]))+'</details>').join(''):'<p>Margin look-back withheld pending scope and historical data.</p>'):'';
 const ra=pack.regulatoryApplicability;
 const rules='<h4>FX and CVA reporting-date review</h4><p>'+escape(ra.regime.reason)+'</p>'+
 table(['Risk','Charge','Pilot RWA','Same-charge comparison RWA','RWA difference','Basis','Review status','Evidence'],
  ra.cases.map(x=>[x.label,x.charge,x.pilotRwa,x.comparisonRwa,x.difference,x.basis,x.status,x.evidence]))+
 table(['Topic','Effective from','RBI source'],ra.changes.map(x=>[x.area,x.date,x.title+' · '+x.source]));
 const extras=[metrics,'',projection+runoff,table(['Metric','Value'],[
  ['Minimum capital at pilot 9% (₹ crore)',pack.metrics.rwa===null?null:pack.metrics.rwa*.09],
  ['Residual credit sensitivity (₹ crore)',pack.workings.details.addOn]])+eligible+conversion+rules,assumptions+irrbb+npa+collateral+downgrade+defaults+annexFx+annexIr+equity+margin+liquidity+actions];
 return '<h2>Section D ICAAP</h2><p>'+escape(pack.asOf)+' · '+escape(pack.rulebook)+'</p><p><strong>'+escape(pack.regulatoryStatus)+'</strong></p>'+
 pack.sections.map((x,i)=>'<h3>'+(i+1)+'. '+escape(x.title)+'</h3><p>'+escape(x.text||(x.key?'Maker input required.':''))+'</p>'+(extras[i]??'')).join('')+
 '<h2>Annex III disclosure mapping</h2><p>Amounts are in ₹ crore unless a measure specifies percentages or local currency. Calculated rows are scoped to the pilot.</p>'+
 table(['Template row','Measure','Value','Status','Workings or evidence'],pack.lines.map(x=>[x.id,x.label,x.value,x.status,x.source]))+
 '<h2>Regulatory coverage register</h2>'+table(['Item','Status','Owner','Source','Open requirement','Rulebook'],pack.coverage.map(x=>[x.item,x.status,x.owner,x.source,x.blocker,x.rulebook]))+
 '<h2>Review evidence</h2>'+table(['Open item','Details'],[
  ...pack.missing.map(k=>[prompts[k],'Maker input required']),
  ...pack.questions.map(q=>[q.section,q.message])
 ]);
}
export function exportHtml(pack,status,events,hash){
 return '<!doctype html><html lang="en"><meta charset="utf-8"><title>ICAAP pilot report</title><style>body{font:15px system-ui;max-width:1100px;margin:2rem auto;padding:0 1rem}table{border-collapse:collapse;width:100%;margin-bottom:1em}td,th{border:1px solid #bcc7ce;text-align:left;padding:.4em}h2{margin-top:1.5em}p{white-space:pre-wrap;overflow-wrap:anywhere}@media print{h2,h3{break-after:avoid}tr{break-inside:avoid}}</style><h1>ICAAP report pack</h1><p>'+escape(status)+'</p>'+reportBody(pack)+
 '<p>Snapshot digest '+escape(hash)+'</p>'+table(['Action','Role','Named reviewer','Comment','UTC time','Snapshot'],events.map(x=>[x.action,x.role,x.actor,x.comment,x.at,x.hash]))+'</html>';
}
