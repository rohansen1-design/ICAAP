import test from 'node:test';
import assert from 'node:assert/strict';
import {runIntegrated} from './integrated.mjs';
import {integratedCase,integratedDerivativeCase,twoSwapCase,multiSetCase,forwardCase} from './integrated-demo.mjs';
const input=()=>structuredClone(integratedCase);
const otcInput=()=>structuredClone(integratedDerivativeCase);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
test('one original input snapshot computes all supported outcomes',()=>{
 const d=input(),r=runIntegrated(d);
 assert.deepEqual(r.questions,[]);
 assert.deepEqual(r.readiness,{capital:true,leverage:true,stress:true,disclosure:true});
 assert.deepEqual(d,integratedCase);
 near(r.working.positions[0].closingMillions,2);
 near(r.creditRwa,702.88);near(r.fx.rwa,10);near(r.capital.cet1,195);
 near(r.capital.totalRwa,702.88+10+6.35*12.5);
 near(r.leverage.denominator,555.8-5+2);
 near(r.leverage.ratio,195/552.8*100);
 near(r.stress[2].stressedRatio,19.83238179280432);
 near(r.disclosure.totalRatio,195/(702.88+10+6.35*12.5)*100);
});
test('missing lien or deposit control blocks capital and dependent outputs, not leverage',()=>{
 for(const change of [d=>d.protection[0].evidence='',d=>d.balance.protectionControl='']){
  const d=input();change(d);const r=runIntegrated(d);
  assert.equal(r.creditRwa,null);assert.equal(r.leverage.denominator,552.8);
  assert.deepEqual(r.readiness,{capital:false,leverage:true,stress:false,disclosure:false});
  assert.ok(r.questions.some(q=>q.effect==='Credit RWA'));
 }
});
test('missing control or scope blocks leverage while reconciled capital and stress remain visible',()=>{
 for(const change of [d=>d.balance.glAssets='',d=>d.balance.leverageEvidence='']){
  const d=input();change(d);const r=runIntegrated(d);
  assert.deepEqual(r.readiness,{capital:true,leverage:false,stress:true,disclosure:false});
  assert.ok(r.questions.some(q=>q.effect==='Leverage and disclosure'));
 }
});
test('missing capital record evidence prevents capital, leverage, stress and disclosure',()=>{
 const d=input();d.capital[0].evidence='';const r=runIntegrated(d);
 assert.deepEqual(r.readiness,{capital:false,leverage:false,stress:false,disclosure:false});
 assert.ok(r.questions.some(q=>q.section==='capital'&&q.field==='evidence'));
});
test('missing settlement or a mismatched position link blocks aggregate outputs',()=>{
 for(const change of [d=>d.spotTrades[0].settled='',d=>d.positions[0].facilityId='missing',d=>d.positions.shift()]){
  const d=input();change(d);const r=runIntegrated(d);
  assert.equal(r.disclosure,null);assert.equal(r.readiness.capital,false);
  assert.ok(r.questions.some(q=>q.section==='spotTrades'||q.section==='positions'));
 }
});
test('missing scenario approval blocks stress and disclosure while capital and leverage are ready',()=>{
 const d=input();d.plan.approval='';const r=runIntegrated(d);
 assert.deepEqual(r.readiness,{capital:true,leverage:true,stress:false,disclosure:false});
 assert.ok(r.questions.some(q=>q.row==='Plan'&&q.field==='approval'));
});
test('double-counted collateral and unsupported scope do not silently pass',()=>{
 const d=input();d.protection.push({...d.protection[0],id:'SECOND'});const r=runIntegrated(d);
 assert.equal(r.readiness.capital,false);assert.ok(r.questions.some(q=>q.section==='protection'&&q.field==='facilityId'));
});

test('open INR swap reconciles capital, leverage, stress and disclosure',()=>{
 const r=runIntegrated(otcInput()),x=r.working.irs;
 assert.deepEqual(r.questions,[]);
 assert.ok(Object.values(r.readiness).every(Boolean));
 near(x.ccr.working[0].rc,2);near(x.ccr.working[0].pfe,.5);
 near(x.ccr.working[0].eadDefault,2.4);near(x.ccr.defaultRwa,.72);
 const maturity=1096/365;
 near(x.ccr.cvaRwa,2.33*.007*2.5*(1-Math.exp(-.05*maturity))/.05/.09);
 const fixedSensitivity=(5/1.06+2*5/1.06**2+3*105/1.06**3)/1.06*.008;
 const t=92/365, floatPv=100*(1+.06*t)/1.06**t;
 const floatSensitivity=floatPv*t/1.06*.01;
 near(x.market.rwa,(fixedSensitivity-.6*floatSensitivity)*12.5);
 near(r.disclosure.totalRwa,r.disclosure.creditRwa+r.disclosure.operationalRwa+r.disclosure.fxRwa+x.ccr.defaultRwa+x.ccr.cvaRwa+x.market.rwa);
 near(r.leverage.denominator,557.7-5-1.9+2+2.5);
 near(r.disclosure.leverageRatio,195/555.3*100);
 const spot=runIntegrated(input());
 for(const [i,p] of r.stress.entries()){
  near(p.rwa-p.baseRwa,x.stressed.rwa-x.market.rwa);
  near(p.stressedCapital-spot.stress[i].stressedCapital,x.stressPnl);
  near(p.derivativePnl,i===0?x.stressPnl:0);
 }
 near(r.disclosure.stressFinalYear.stressedRatio,100*r.stress.at(-1).stressedCapital/r.stress.at(-1).rwa);
});

for(const [section,remove,field] of [
 ['derivatives',d=>delete d.derivatives[0].valuationEvidence,'valuationEvidence'],
 ['netting',d=>delete d.netting,'opinion'],
 ['margin',d=>delete d.margin,'statement']
]){
 test('withhold dependent outputs and identify missing '+section,()=>{
  const d=otcInput();remove(d);
  const r=runIntegrated(d);
  assert.deepEqual(r.readiness,{capital:false,leverage:false,stress:false,disclosure:false});
  assert.equal(r.capital.totalRwa,null);assert.equal(r.leverage,null);
  assert.deepEqual(r.stress,[]);assert.equal(r.disclosure,null);near(r.creditRwa,702.88);
  assert.ok(r.questions.some(q=>q.section===section&&q.field===field&&/(Supply|Provide)/.test(q.message)));
 });
}
test('missing IRS scenario approval withholds stress and disclosure only',()=>{
 const d=otcInput();delete d.irsScenario.approval;
 const r=runIntegrated(d);
 assert.deepEqual(r.readiness,{capital:true,leverage:true,stress:false,disclosure:false});
 assert.ok(r.questions.some(q=>q.section==='irsScenario'&&q.field==='approval'));
});
test('missing trade, nonzero margin or recognised netting prevents gross treatment',()=>{
 for(const change of [d=>d.derivatives=[],d=>d.margin.posted='1',d=>d.netting.status='RECOGNISED']){
  const d=otcInput();change(d);const r=runIntegrated(d);
  assert.equal(r.capital.totalRwa,null);assert.equal(r.leverage,null);
 }
});

test('two-swap gross, netted and margined runs reconcile all four outputs',()=>{
 const expected=[
  ['GROSS',2,.8,0,2.7,2.8,555.6],
  ['NETTED',.8,.512,0,1.212,1.312,554.112],
  ['MARGINED',.8,.512,.8,.412,.512,554.112]
 ];
 for(const [mode,rc,pfe,margin,defaultEad,derivativeLeverage,totalLeverage] of expected){
  const r=runIntegrated(twoSwapCase(mode)),x=r.working.irs, set=x.ccr.set;
  assert.deepEqual(r.questions,[]);
  assert.ok(Object.values(r.readiness).every(Boolean));
  near(set.grossRc,2);near(set.netRc,.8);near(set.grossPfe,.8);
  near(set.rc,rc);near(set.pfe,pfe);near(set.collateral,margin);near(set.eadDefault,defaultEad);
  near(x.ccr.defaultRwa,.3*defaultEad);
  near(x.ccr.cvaCharge,2.33*.007*(rc+pfe-margin)*(1-Math.exp(-.05*(1096/365)))/.05);
  near(r.disclosure.totalRwa,702.88+10+6.35*12.5+x.market.rwa+x.ccr.defaultRwa+x.ccr.cvaRwa);
  near(r.leverage.derivativeExposure,derivativeLeverage);
  near(r.leverage.denominator,totalLeverage);
  near(r.leverage.cashAsset,margin);
  near(r.disclosure.leverageExposure,totalLeverage);
  near(r.disclosure.stressFinalYear.stressedRatio,100*r.stress.at(-1).stressedCapital/r.stress.at(-1).rwa);
  const base=runIntegrated(input());
  near(r.stress[0].stressedCapital-base.stress[0].stressedCapital,x.stressPnl);
  near(r.stress[1].stressedCapital-base.stress[1].stressedCapital,x.stressPnl);
  assert.ok(x.market.vertical>0);
  near(x.market.charge,x.market.net+x.market.vertical+x.market.horizontal);
 }
});

for(const [section,field,remove] of [
 ['derivatives','valuationEvidence',d=>delete d.derivatives[1].valuationEvidence],
 ['nettingSet','opinion',d=>delete d.nettingSet.opinion],
 ['nettingSet','opinion',d=>d.nettingSet.trade2='OTHER-TRADE'],
 ['marginSet','statement',d=>delete d.marginSet],
 ['marginSet','statement',d=>d.marginSet.setId='OTHER-SET'],
 ['marginSet','statement',d=>delete d.marginSet.settlementEvidence],
 ['marginSet','statement',d=>d.marginSet.received='0.5']
]){
 test('set evidence gate for '+section+' '+remove.toString(),()=>{
  const d=twoSwapCase('MARGINED');remove(d);
  const r=runIntegrated(d);
  assert.deepEqual(r.readiness,{capital:false,leverage:false,stress:false,disclosure:false});
  assert.equal(r.capital.totalRwa,null);assert.equal(r.leverage,null);assert.equal(r.disclosure,null);
  near(r.creditRwa,702.88);
  assert.ok(r.questions.some(q=>q.section===section&&q.field===field&&(section!=='derivatives'||q.row===1)));
 });
}
test('missing margin cash GL control withholds leverage and disclosure only',()=>{
 const d=twoSwapCase('MARGINED');delete d.balance.marginCashAsset;
 const r=runIntegrated(d);
 assert.deepEqual(r.readiness,{capital:true,leverage:false,stress:true,disclosure:false});
 assert.ok(r.questions.some(q=>q.field==='marginCashAsset'));
});

test('six-swap results reconcile against independent trade-to-bank benchmark',()=>{
 const r=runIntegrated(multiSetCase()),{ccr,market,stressed}=r.working.irs;
 assert.deepEqual(r.questions,[]);
 assert.ok(Object.values(r.readiness).every(Boolean));
 const [received,gross,posted]=ccr.sets;
 near(received.pfe,.8*(.4+.6*.8/2));near(gross.eadDefault,1);
 near(posted.pfe,.9*.4);near(posted.eadBefore,.36);near(posted.postedReceivableRwa,.5);
 near(ccr.defaultRwa,(.412+1)*.3+.36*.5);
 const weighted=(ead,w)=>ead*w*(1-Math.exp(-.05*1096/365))/.05;
 const x=weighted(1.512,.007),y=weighted(.36,.008);
 near(ccr.cvaCharge,2.33*Math.sqrt(x*x+y*y+.5*x*y));
 const calc=yieldRate=>{
  const t=92/365, fpv=(.05/(1+yieldRate)+.05/(1+yieldRate)**2+1.05/(1+yieldRate)**3);
  const flpv=(1+.06*t)/(1+yieldRate)**t;
  const fixed=(.05/(1+yieldRate)+.1/(1+yieldRate)**2+3.15/(1+yieldRate)**3)/(1+yieldRate)*.008;
  const floating=flpv*t/(1+yieldRate)*.01;
  // Receive-float notional 220, pay-float notional 180.
  return {pnlValue:40*(flpv-fpv),rwa:(40*Math.abs(fixed-floating)+16*floating+9*(fixed+floating))*12.5};
 };
 near(market.rwa,calc(.06).rwa);near(stressed.rwa,calc(.04).rwa);
 near(r.stress[0].derivativePnl,calc(.04).pnlValue-calc(.06).pnlValue);
 near(r.stress[1].derivativePnl,0);
 near(r.disclosure.totalRwa,707.88+10+6.35*12.5+.6036+ccr.cvaRwa+market.rwa+.5);
 near(r.leverage.denominator,570.7-5-3.1-1+2+(.512+1+.36));
 near(r.disclosure.leverageExposure,r.leverage.denominator);
 near(r.disclosure.stressFinalYear.stressedRatio,100*r.stress.at(-1).stressedCapital/r.stress.at(-1).rwa);
});

for(const [description,change,section,id] of [
 ['missing Legal opinion',d=>delete d.nettingSets[2].opinion,'nettingSets','SET-03'],
 ['misallocated cash margin',d=>d.marginSets[0].setId='SET-03','marginSets','SET-01'],
 ['borrower mismatch',d=>d.nettingSets[2].borrower=d.nettingSets[0].borrower,'nettingSets','SET-03'],
 ['duplicate trade membership',d=>d.nettingSets[1].trade2=d.nettingSets[0].trade2,'nettingSets','SET-02'],
 ['unverified posted margin receivable',d=>delete d.marginSets[2].refundableAsset,'marginSets','SET-03']
]){
 test(description+' withholds totals with a targeted set question',()=>{
  const d=multiSetCase();change(d);
  const r=runIntegrated(d);
  assert.deepEqual(r.readiness,{capital:false,leverage:false,stress:false,disclosure:false});
  near(r.creditRwa,707.88);
  assert.ok(r.working.irs.partialSets.length>0);
  assert.ok(r.questions.some(q=>q.section===section&&q.message.includes(id)));
 });
}
test('omitted posted GL receivable withholds only leverage and disclosure',()=>{
 const d=multiSetCase();delete d.marginLedger[2].postedReceivable;
 const r=runIntegrated(d);
 assert.deepEqual(r.readiness,{capital:true,leverage:false,stress:true,disclosure:false});
 assert.ok(r.questions.some(q=>q.section==='marginLedger'&&q.row===2&&q.message.includes('SET-03')));
});

test('one and two FX forwards reconcile from both legs to bank-wide outcomes',()=>{
 const base=runIntegrated(multiSetCase()),t=92/365,T=1096/365;
 for(const count of [1,2]){
  const r=runIntegrated(forwardCase(count)),f=r.working.forwards;
  assert.deepEqual(r.questions,[]);
  assert.ok(Object.values(r.readiness).every(Boolean));
  const short=count===2?.9:0, inrReceive=count===2?77:0;
  const mtm1=(126/1.04**t-124/1.06**t)/10;
  const mtm2=count===2?(77/1.06**t-75.6/1.04**t)/10:0;
  const e1=mtm1+.126,e2=mtm2+.084*short;
  near(f.valued[0].mtm,mtm1);
  near(r.fx.rwa,8.4+84*(1.5-short)/1.04**t/10);
  near(f.defaultRwa,e1*.3+e2*.5);
  near(r.leverage.denominator,565.472+e1+e2);
  const m1=(220*T+12.6*t)/(220+12.6),m2=(180*T+8.4*short*t)/(180+8.4*short);
  const a=.007*(1.512+e1)*(1-Math.exp(-.05*m1))/.05;
  const b=.008*(.36+e2)*(1-Math.exp(-.05*m2))/.05;
  near(f.combined.cvaRwa,2.33*Math.sqrt(a*a+b*b+.5*a*b)/.09);
  const inrWeight=(inrReceive-124)/1.06**t/10*t/1.06*.01;
  const oneUsd=(1.5-short)*84/1.04**t/10*t/1.04*.01;
  const usdMatched=short*84/1.04**t/10*t/1.04*.01;
  near(f.market.usdCharge,oneUsd+.05*usdMatched);
  near(f.market.inrFloating,base.working.irs.market.floatingWeighted+inrWeight);
  const pnl=.84+(1.5-short)*8.4/1.04**t/10+(inrReceive-124)*(1/1.04**t-1/1.06**t)/10;
  near(r.stress[0].fxPnl,pnl);near(r.stress[1].fxPnl,0);
  near(r.disclosure.stressedFxRwa,r.fx.rwa*1.1);
  near(r.disclosure.totalRwa,707.88+6.35*12.5+r.fx.rwa+.6036+.5+f.defaultRwa+f.combined.cvaRwa+f.market.rwa);
  near(r.disclosure.stressFinalYear.stressedRatio,100*r.stress.at(-1).stressedCapital/r.stress.at(-1).rwa);
 }
});

for(const [field,change] of [
 ['settlement',d=>delete d.forwards[1].settlement],
 ['receiveCurrency',d=>delete d.forwards[1].receiveCurrency],
 ['valuationEvidence',d=>delete d.forwards[1].mtm],
 ['legalEvidence',d=>delete d.forwards[1].legalEvidence]
]){
 test('missing forward '+field+' identifies trade and withholds affected results',()=>{
  const d=forwardCase();change(d);const r=runIntegrated(d);
  assert.deepEqual(r.readiness,{capital:false,leverage:false,stress:false,disclosure:false});
  near(r.creditRwa,707.88);
  assert.equal(r.working.irs.ccr.sets.length,3);
  assert.ok(r.questions.some(q=>q.section==='forwards'&&q.row===1&&q.field===field&&q.message.includes('FWD-02')));
 });
}
test('missing FX scenario approval keeps base capital and leverage',()=>{
 const d=forwardCase();delete d.fxScenario.approval;
 const r=runIntegrated(d);
 assert.deepEqual(r.readiness,{capital:true,leverage:true,stress:false,disclosure:false});
});
