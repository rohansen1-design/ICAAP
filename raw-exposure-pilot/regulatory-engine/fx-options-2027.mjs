const present = value => typeof value === 'string' && value.trim() !== '';
const numeric = value => (typeof value === 'number' || present(value)) && Number.isFinite(Number(value));
const positive = value => numeric(value) && Number(value) > 0;

function sixMonthsAfter(asOf) {
 const date = new Date(asOf);
 const day = date.getUTCDate();
 date.setUTCDate(1);
 date.setUTCMonth(date.getUTCMonth()+6);
 const lastDay = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
 date.setUTCDate(Math.min(day,lastDay));
 return date.toISOString().slice(0,10);
}

export function simplifiedFxOptions({asOf,options,controls,positions,quotes,ask}) {
 const workings = [];
 const carved = new Set();
 if (!options.length && !controls.optionMethod) return {workings,carved};
 if (controls.optionMethod !== 'SIMPLIFIED_PURCHASED' || controls.purchasedOnly !== 'YES' ||
     !present(controls.optionInventoryEvidence) || !numeric(controls.optionCount) ||
     Number(controls.optionCount) !== options.length) {
  ask('optionInventory','Reconcile the complete option inventory and provide evidence of the simplified-method election and purchased-only eligibility.');
 }
 const ids = new Set();
 const cutoff = /^\d{4}-\d\d-\d\d$/.test(asOf) && Number.isFinite(Date.parse(asOf)) ? sixMonthsAfter(asOf) : null;
 for (const option of options) {
  const {id,currency,direction,side,style,quantity,strike,maturity,evidence,hedgeId} = option;
  const quote = quotes.get(currency);
  if (!present(id) || ids.has(id) || side !== 'PURCHASED' || style !== 'VANILLA' ||
      !['CALL','PUT'].includes(direction) || !/^[A-Z]{3}$/.test(currency) || ['INR','XAU'].includes(currency) ||
      option.quoteCurrency !== 'INR' || !positive(quantity) || !positive(strike) || !present(evidence) ||
      !quote || !positive(quote.rate) || quote.unit !== currency || !cutoff || !/^\d{4}-\d\d-\d\d$/.test(maturity) ||
      !Number.isFinite(Date.parse(maturity)) || new Date(maturity).toISOString().slice(0,10) !== maturity || maturity <= asOf) {
   ask('optionTerms','Supply unique, live purchased vanilla FX/INR option terms and the authorised spot quote. Other products require separate treatment.',id);
   continue;
  }
  ids.add(id);
  const call = direction === 'CALL';
  const spot = Number(quote.rate);
  const receivedCurrency = call ? currency : 'INR';
  const underlying = Number(quantity)*(call ? spot : Number(strike))/1e7;
  let intrinsic = null;
  let basis;
  let capitalCharge;
  if (present(hedgeId)) {
   const matches = positions.filter(row=>row.id===hedgeId);
   const hedge = matches.length===1?matches[0]:null;
   if (!hedge || carved.has(hedgeId) || hedge.currency !== currency || hedge.unit !== currency ||
       hedge.type !== (call ? 'LIABILITY' : 'ASSET') || Number(hedge.quantity) !== Number(quantity) ||
       !present(option.hedgeEvidence)) {
    ask('optionHedge','Identify a unique, fully matched cash position and provide hedge evidence.',id);
    continue;
   }
   basis = 'SPOT';
   let reference = spot;
   if (maturity > cutoff) {
    if (positive(option.forwardRate) && present(option.forwardEvidence) && option.forwardDate === asOf) {
     basis = 'FORWARD';
     reference = Number(option.forwardRate);
    } else if (option.forwardUnavailable === 'YES' && present(option.forwardEvidence)) {
     basis = 'ZERO_INTRINSIC';
     reference = Number(strike);
    } else {
     ask('optionForward','Supply the dated maturity-matched forward quote or document why it is unavailable for the RBI zero-intrinsic fallback.',id);
     continue;
    }
   }
   intrinsic = Math.max(0,(reference-Number(strike))*(call ? 1 : -1))*Number(quantity)/1e7;
   capitalCharge = Math.max(0,underlying*0.09-intrinsic);

  } else {
   if (option.hedgeStatus !== 'UNHEDGED' || !numeric(option.marketValueInrCrore) ||
       Number(option.marketValueInrCrore)<0 || !present(option.valuationEvidence) || option.valuationDate !== asOf) {
    ask('optionValuation','Confirm the option is unhedged and provide the dated INR market value and its valuation evidence.',id);
    continue;
   }
   basis = 'MARKET_VALUE_CAP';
   capitalCharge = Math.min(underlying*0.09,Number(option.marketValueInrCrore));
  }
  if (![underlying,intrinsic ?? 0,capitalCharge].every(Number.isFinite)) {
   ask('optionTerms','Resolve the numeric overflow in the option valuation.',id);
   continue;
  }
  if(present(hedgeId))carved.add(hedgeId);
  workings.push({id,direction,currency,receivedCurrency,quantity:Number(quantity),strike:Number(strike),
   spot,maturity,underlying,intrinsic,marketValueInrCrore:basis==='MARKET_VALUE_CAP'?Number(option.marketValueInrCrore):null,
   capitalCharge,basis,hedgeId:hedgeId??null,evidence,benchmark:quote.evidence,hedgeEvidence:option.hedgeEvidence??null,
   forwardRate:basis==='FORWARD'?Number(option.forwardRate):null,forwardEvidence:option.forwardEvidence??null,
   valuationEvidence:option.valuationEvidence??null});
 }
 return {workings,carved};
}
