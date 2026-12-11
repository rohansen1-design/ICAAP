# Regulatory closure gate — April 2027

The covered subtotal is not statutory total RWA. Do not promote it to a statutory return until all applicable exposures and exclusions are reconciled.

| Area | Existing implementation | Closure evidence required |
|---|---|---|
| Credit and CRM | Corporate, NBFC, sovereign, bank, retail, MSME, specialised lending, ADC, property, NPA and selected CRM | Clause-level risk weight and eligibility verification; secured NPA and write-off tests; remaining exposure inventory |
| CCR and CVA | Covered derivatives and CVA | Product and netting perimeter reconciliation; unsupported trades explicitly identified |
| Market risk | IR, equity, FX | Instrument coverage, scalars and conversion factor independently checked against applicable direction |
| Operational risk | Covered standalone bucket | Scope and business indicator reconciliation; unsupported buckets identified |
| Capital and leverage | Eligible capital numerator and leverage bridge | Instrument eligibility, deductions and regulatory overlays independently reconciled |
| Stress and Pillar 2 | Common scenario orchestration, external residual charges | Latest regression, input reconciliation and no-double-count review |

## Release gates
- Record exact RBI source, effective date, clause, expected result and independent reviewer for each material rule.
- Run all regression and browser tests on the release commit, including secured NPA, transmission, projections and management comparison.
- Reconcile unsupported exposure inventory; never interpret missing coverage as zero.
- Keep statutory total RWA withheld until the applicable perimeter is complete.
- Keep demonstration assumptions labelled synthetic; do not claim production or regulatory sign-off.

## Regulatory traceability register

The entries below record the clauses checked against RBI's published HTML. Verification is limited to the treatments stated in each row.

| RBI document and publication date | Effective date and scope | Clause and treatment checked | Code and regression evidence | Open points |
|---|---|---|---|---|
| [Commercial Banks – Prudential Norms on Capital Adequacy, Eleventh Amendment Directions, 2026](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13743&Mode=0), RBI/2026-27/297, 23 October 2026 | 1 April 2027. Live calculation in this application covers the supported domestic solo perimeter. | ¶266(1) excludes SFT assets measured under ¶268 from the on-balance-sheet exposure component. ¶268(2) adds measured principal assets and current counterparty exposure. ¶268(5), Bank A without netting, independently supplies 103 on balance sheet, 103 for SFT and 206 total. | `regulatory-engine/leverage-2027.mjs`, `leverage-disclosure-2027.mjs` and the Bank A case in `leverage-2027.test.mjs`. | The official disclosure annex PDF returned HTTP 503. Draft LR1/LR2 arithmetic was reconciled using existing row definitions. Confirm official row definitions, averaging, accounting cash netting, securities exclusions and broader SFT coverage before disclosure release. SFT input currently reaches the calculator via structured data. |
| Same Eleventh Amendment | 1 April 2027. Supported domestic solo netting sets. | ¶267A(2)–(5) specifies alpha 1.4, PFE multiplier 1, replacement cost floored at zero after qualifying cash VM adjustments, and deduction of the qualifying posted VM receivable recognised as an asset. | `leverage-2027.mjs`, `leverage-disclosure-2027.mjs` and the combined denominator test in `leverage-2027.test.mjs`. | Verify referenced SA-CCR add-on and margined maturity-factor provisions independently. Confirm gross-up and evidence for cases outside the supported accounting inputs. |
| [Commercial Banks – Capital Charge for Credit Risk, Standardised Approach Directions, 2026](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13399), RBI/DOR/2026-27/397, 27 April 2026, read with the Eleventh Amendment | 1 April 2027. Banking-book exposures of commercial banks within ¶3. | Credit ¶22 Table 19 rows 9–10 prescribe transitional 30% / 40% / 5% for the three supported ordinary/UCC categories, then 40% / 40% / 10% after three years. Large working-capital CC/OD is 20% at aggregate limits of ₹150 crore and above. Leverage ¶269(4) excludes the row 9 transition. | `credit-2027.mjs`, `credit-2027.test.mjs`, and `leverage-2027.mjs`. | Verify classification evidence for the aggregate working-capital threshold and support for other OBS rows. |

## Demonstration walkthrough

Start the server with `node raw-exposure-pilot/start.mjs` and open `http://localhost:8822/april-2027.html`. Use the synthetic portfolio to review the inputs and covered risk components. In the stress panel, select **Moderate** or **Severe**, then **Run multifactor stress**. Edit the shock inputs and run again to show a customised scenario. Download the management CSV and detailed workings after a run. Use the IRRBB and liquidity panels to explain the separate sensitivities and funding results. The stress and projection ratios demonstrated in this flow are indicative. Statutory April RWA and CRAR remain withheld.

## Continuation

Start with the market and SA-CCR operative source provisions and amendments. Verify dates, applicability, charges, scalars, add-ons and cross-module product coverage against the official text, then encode dated parameter versions and independent benchmarks. Resolve the Tier 1 and Tier 2 holding deduction sequence and trading-residual source controls before promoting adjusted ratios. Recalculate those deductions in each stress and forecast period, then connect validated coverage and rule versions to the statutory release assessment. The governance and calculation gaps in the closure table remain open.
