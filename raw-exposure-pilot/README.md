# ICAAP Studio 2.0 Pilot 31
## Start on Windows
Extract this ZIP into a **new** folder. Use an IT-approved transfer route. With Node.js 22+ already installed, double-click START-WINDOWS.cmd or run **node start.mjs** from that folder. Open http://127.0.0.1:8821/. No dependencies are downloaded and no hosted sign-in is needed. The local server binds only to 127.0.0.1. On macOS/Linux use the same node command. Keep the terminal open while working.

## Walkthrough
1. Load credit case. Or upload CSV exports in Source data, map headers, and import. Use sample CSVs in the samples folder or download blank headers in the UI. Import a complete file for each group since an import replaces that group in the working draft.
2. Enter independently reconciled control totals (synthetic drawn 550.8; undrawn 10; guarantee face 40, all INR crore).
3. Resolve questions. Try changing NBFC-01 system exposure to 350 while leaving the bank's own exposure 500. Then try changing HOME-01 sanction date to 2024-03-01. Restore the synthetic case before submitting.
4. Examine Results & workings. Synthetic credit RWA after CRM is 705.88 crore, CET1 is 195 crore, operational charge is 6.35 crore and residual CRM sensitivity is 0.96 crore.
5. Under Review & audit, submit with a reason as Demo Maker. Switch to Approver and approve with a reason. Export the JSON audit pack. You can compare saved input snapshots, verify the hash chain and reproduce the selected result. Start next draft to revise an approved assessment. Use only synthetic data.

## Input data contract
All money is INR crore, including housing (80 lakh = 0.8 crore). Percentages are whole percentages (8 = 8%). Dates use YYYY-MM-DD. Scope is pinned to the user-supplied RBI/DOR/2025-26/151 edition updated 2026-10-07, with reporting date restricted to 2026-10-07. Application is a controlled demonstration and requires validation before reliance.

- **facilities**: use stable unique id and borrower. class = NBFC, CORPORATE, CIC, CENTRAL_GOVT or HOUSING; status = PERFORMING. Confirm appropriate regulatory classifications and use balances on the prescribed exposure basis. For housing, drawn includes principal, accrued interest and charges, and propertyValue is approved realisable value. For rated claims use a recognised long-term rating applicable to the claim and provide evidence. For unrated claims use explicit UNRATED and wasRated YES, NO or UNKNOWN. Confirm that systemExposure and bankExposure are comparable; do not substitute sanctioned limits for outstanding totals.
- **commitment**: none (zero undrawn), direct (direct credit substitute), certain (certain drawdown), performance, trade (short-term self-liquidating trade LC), short (ordinary commitment with original maturity up to one year), long (ordinary commitment over one year). Enter the actual maximum drawable undrawn amount. Use the commitment evidence field to document classification. Complex, cancellable, structured, or special cash-credit/overdraft treatments need external review and cannot be approximated using these labels.
- **guarantees**: one proportional, facility-specific, matched-currency, matched-maturity Central or State Government guarantee for a drawn claim. Link both ways using guaranteeId and facilityId. Document eligibility YES/NO and the approved legal evidence reference, including enforceability, specific scope and RBI eligibility. No shared cover, financial collateral haircuts, netting or mismatch formula in this pilot. Residential property is used for mortgage classification rather than double-counted as separate guarantee relief.
- **finance**: simple CET1 only. Enter legally eligible paid-up shares, reserves and deductions as source amounts. For each of the prior three years use net profit, provisions and contingencies, operating expenses, and signed net ¶216 exclusions. A signed exclusion is subtracted from gross income. Confirm treasuryScope and otherCapitalScope as NONE only for the synthetic/lending-only perimeter with documented scope. The pilot blocks total capital/RWA if another material Pillar 1 module is required.
- **plan**: upload or enter one approved planning case, including horizon, annual portfolio growth, profit and payout and stress assumptions. Baseline and weak guarantee recovery are incremental against gross default loss and constrained by that loss. The tool applies the incremental default scenario annually to the projected portfolio, rolls stressed CET1 forward and scales credit RWA with approved growth. It does not model repayment paths, migration-driven RWA uplift, scenario-dependent BIA or management actions. Static reverse stress is at unchanged RWA.

## Working and review limits
The engine shows ¶31–32, ¶47, ¶55–57, ¶84, guarantee substitution and ¶214–217 BIA workings. The Pillar 2 residual estimate is a matched scenario sensitivity under a bank methodology. It is included in the weaker-protection loss, so the separate add-on in that same stress is zero. The projected threshold is the 9% total minimum, before supervisory buffers or other constraints.

This pilot does not calculate full treasury market risk, SA-CCR/CVA, complex collateral CRM, capital instrument eligibility or all Pillar 2 risks and Annex IV stress tests. It ingests synthetic spot positions only; treasury trade valuation is outside scope. Expand the rules and data mappings and reconcile with independently calculated bank reference portfolios before production.

Audit data is saved in browser local storage for port 8791 and the exported audit package includes imported source text and mappings, values, rule and model version, results, reasons and simulated review records. A hash chain checks consistency but does not make local storage immutable. Clearing browser data clears local history. Keep exported evidence securely. Use a dedicated production database, verified backup and restore and bank authentication before live use. This pilot does not migrate or connect to the existing v1.1 database.

## Pilot 2 changes
The pilot also calculates CRE and CRE-RH and limited REIT treatments under ¶60–61B. Enter classification evidence, overseas-branch status for REITs and, where applicable, the capital-market classification decision. The pilot calculates the base capital conservation buffer and indicative Table 46 conservation rate after allocating CET1 to all three minima. It does not enforce a distribution decision or compute D-SIB/CCCB, buffers on G-SIB branches or other bank-specific overlays. Use the new port 8821 and separate browser key, leaving earlier demo records intact. See REGULATORY-COVERAGE.md for the scope of the complete engine and acceptance gates.

## Synthetic treasury extension
Choose **Load credit + FX case** to see the combined result. The editable source extracts under samples/ now include treasury positions, finance, facility, guarantee, and plan CSVs. Import treasury.csv under Treasury FX spot positions. For the combined case, import finance-fx.csv rather than finance.csv. Transcribe the independent totals from controls-fx.csv into the controls screen. Leave the old credit-only files for reproducing the original demonstration.

Treasury rows contain source ID, foreign currency, asset/liability side, nonnegative amount in foreign currency millions including accruals, INR per unit spot rate, position date, and benchmark evidence. Gross converted totals reconcile to ₹16.8 crore assets and ₹17.4 crore liabilities. The pilot computes USD long ₹8.4 crore, EUR short ₹9 crore, actual NOOP ₹9 crore, approved NOOP limit ₹10 crore, RWA ₹10 crore and FX capital charge ₹0.90 crore. Reference: October 2026 ¶199 and FMRD Annex I. The separate 1 April 2027 amendment is not enabled.

Use FX_SPOT_ONLY only after documented confirmation of the spot-only perimeter and exclusion of other active market/CCR/CVA treatments. The pilot excludes gold, derivatives, unsettled trades and structural adjustments; it does not make credit-risk calculations on treasury exports. Related credit must be assessed separately in the applicable facility data. The simple stress projection carries FX market RWA constant. Any unsupported treasury perimeter, missing evidence or failed reconciliation blocks aggregate RWA and approval.

## Pilot 4: synthetic OTC case
Choose **Load OTC case**. The single INR fixed/floating swap has effective notional ₹100 crore, positive MTM ₹2 crore, three years to maturity, and ₹0.10 crore incurred CVA loss under the documented DVA treatment. It produces ₹0.50 crore PFE, ₹2.50 crore gross CEM exposure, ₹2.40 crore default EAD, and ₹0.72 crore CCR default RWA at the mapped 30% borrower weight. The unhedged CVA charge uses ₹2.50 crore before incurred-CVA reduction, discounted at the notional-weighted effective maturity. The synthetic case is deliberately blocked from aggregate approval because associated market-risk modules remain open.

This release models gross CEM and unhedged CVA for plain-vanilla fixed/floating OTC interest-rate swaps and FX forwards, with one uncollateralised, unnetted trade per performing, domestically rated corporate/NBFC counterparty. It uses regulatory effective notional and source MTM from the treasury extract and calculates exposure and capital. It uses ACT/365 for the illustrative CVA maturity input and calendar anniversaries for CEM factor bands. Borrowers are joined by exact borrower key, which the client should map to a stable identifier. Credit protection, capital classification, trade valuation and incurred CVA/DVA accounting judgments still require validated source inputs and evidence. Unrated and otherwise unmapped counterparties, unsupported instruments or netting sets, CVA hedges, special resets and other CVA formula cases remain blocked. The 2027 regime is outside this release.

## Pilot 6: integrated portfolio
Start the app and open **Integrated synthetic portfolio workbench** or visit http://127.0.0.1:8821/integrated.html. The single case joins facility balances and OBS commitments, sovereign guarantee and own-bank cash deposit records, eligible common equity/reserves and goodwill, GL and separate borrower/treasury controls, opening FX balances and a same-day settled spot trade linked to the funded USD facility. The synthetic case contains no open derivatives or SFTs. The separate OTC case remains available with aggregate approval withheld.

The workbench supports exact CSV headers for this case. Download any extract from the workbench, edit it and import it, or edit fields in the workbench. To reproduce from CSVs use the integrated-samples folder. You can download a machine-readable disclosure draft and hash-protected run evidence from the final tab. To verify and replay an evidence export, run **node replay-integrated.mjs PATH_TO_EVIDENCE_JSON**. The workbench is local and in-memory, with evidence saved by export. The export logs field edits but does not authenticate approvers or store immutable bank approvals.

Expected: ₹195 crore CET1; ₹702.88 crore credit RWA; ₹10 crore spot FX RWA; ₹783.4356 crore total RWA; 24.8904% total capital ratio; ₹552.8 crore leverage exposure and 35.2750% leverage ratio; 20.0332% year-three stressed capital ratio. Leverage keeps the full drawn exposure without guarantee or cash collateral relief. The disclosure CSV is a synthetic summary, not a complete Annex III filing. This deliberately limited integrated pilot does not complete full Pillar 1, Pillar 2, Pillar 3, or statutory stress coverage. See REGULATORY-COVERAGE.md. Do not use live bank data here. No previous pilot or v1.1 data is imported.

## Integrated open swap demonstration

Open **Integrated portfolio**, select **Previous one-swap case**, then load the demo. That case starts with loans, cash collateral, CET1, settled FX and one open INR interest-rate swap. Use the files in **integrated-derivative-samples** to re-import the complete case. The earlier spot-only extracts remain in **integrated-samples** for the prior release.

In **Source extracts**, open the relevant record and clear one of these fields. Open **Questions** to see what to supply. Use **Load synthetic portfolio** to restore it before testing the next field.

| Source extract | Field to clear | Evidence requested |
| --- | --- | --- |
| Open OTC trade and valuation | valuationEvidence | Same-date treasury valuation, signed MTM and effective notional for the deal |
| Legal netting opinion | opinion | Linked Legal opinion confirming gross treatment |
| Margin statement | statement | Linked same-date statement confirming zero posted and received margin |

Each omission withholds the aggregate capital result, leverage, stress and disclosure. Loan credit RWA remains available. Removing only the interest-rate stress approval withholds stress and disclosure while preserving base capital and leverage.

The capital bridge adds ₹0.72 crore CCR RWA, ₹1.263209 crore CVA RWA and ₹21.734742 crore IRS market RWA. In leverage, the ₹1.90 crore derivative GL carrying amount is removed and ₹2.50 crore is added for replacement cost and potential future exposure. The scenario reprices both notional legs as a valuation proxy, measures the incremental P&L once in year one and carries that effect forward. It holds CCR/CVA RWA fixed by scenario assumption. Export disclosure CSV and the evidence JSON under **Disclosure & evidence**. Run **node --test** for the automated checks or **node replay-integrated.mjs path-to-evidence.json** to verify a saved run.

Supported terms are a single open three-year INR fixed/floating IRS with annual fixed payments, a next floating reset within a year, Zone 1 and Zone 2 duration legs, gross CEM, zero margin and an unhedged CVA calculation. This pilot requires synthetic data and provides a draft disclosure extract. Recognised bilateral netting, nonzero margin, multiple deals, additional treasury products and full regulatory disclosures need separate implementations and validation.

## Two swaps with netting and cash variation margin

Select the two-swap cash-margin case under Integrated portfolio. Select a different **Demo case** and use **Load demo case** to run the gross or zero-margin netted case. The **two-swap-samples** subfolders contain the full CSV extracts for each case.

In **Calculations**, compare the gross replacement cost (₹2.00 crore), net replacement cost (₹0.80 crore), gross PFE (₹0.80 crore) and net PFE (₹0.512 crore). In the margined case, eligible cash reduces derivative replacement cost to zero for leverage, while PFE remains ₹0.512 crore. The ₹0.80 crore actual cash received remains an on-balance-sheet asset, so total leverage exposure is unchanged between the netted and margined cases. Capital recognises eligible collateral against credit exposure and the unhedged CVA calculation uses collateral-adjusted exposure before incurred CVA. The market-risk and rate shock calculations use the same trades for all three cases. The scenario holds CCR/CVA RWA fixed and carries the one-time swap P&L forward.

Try clearing the second trade's valuation evidence, the set's legal opinion or the linked margin statement. The Maker gets a question and all four dependent outputs are withheld. An omitted margin cash GL amount with otherwise complete evidence withholds leverage and disclosure only. Export the disclosure CSV and evidence JSON from the final tab, then use the replay command above.

The portfolio is pinned to two three-year INR swaps with the same rated counterparty, a shared floating reset date, a common fixed duration band, no CVA hedges and no posted margin. The margined case supports only same-currency cash received to cover the full positive net MTM, with zero threshold and minimum transfer amount. The platform stores evidence references and Maker confirmations. Independent legal and source validation is required.

## Six swaps, two counterparties and three sets

Select **Six swaps · multiple counterparties** under Integrated portfolio. Re-import the synthetic extracts from **multi-set-samples**. The Legal set register assigns each trade exactly once. The margin statements and Finance margin accounting use the same set IDs. The calculations tab shows the reconciliation by set and the CVA aggregation by counterparty.

- **SET-01** receives ₹0.80 crore of eligible variation margin against ₹0.80 crore of net replacement cost. Its derivative leverage exposure is ₹0.512 crore.
- **SET-02** remains gross. Its negative-MTM trade does not reduce the positive replacement cost. Its derivative leverage exposure is ₹1.00 crore.
- **SET-03** posts ₹1.00 crore. The verified refundable cash receivable is included in GL assets and removed in the leverage bridge. Its PFE and derivative leverage exposure are ₹0.36 crore. The approved pilot treatment separately risk-weights the refundable receivable as a direct counterparty claim, adding ₹0.50 crore of RWA. Posted margin does not reduce CCR exposure.

The bank-wide outputs are ₹810.229628 crore total RWA, ₹565.472 crore leverage exposure, and a 19.052113% final-year stressed capital ratio. The scenario holds treasury credit RWA fixed, recalculates IRS market RWA and carries forward one-time swap proxy P&L. The disclosure is a synthetic extract. The supplied 7 October 2026 rulebook, INR-only terms, a common duration band in each of two zones and one recognised legal set per counterparty define this pilot's scope.

For the missing-evidence demonstration, clear SET-03's Legal opinion, misassign SET-01's cash statement to SET-03, or clear the SET-03 posting amount in Finance margin accounting. The final case withholds leverage and disclosure only. Completed set workings remain visible in Calculations when an unrelated set is blocked. Run **node --test** to verify the independent trade-to-bank benchmark and evidence tests.

## Integrated USD/INR forwards

The Integrated portfolio opens with **Two USD/INR forwards and six swaps**. To compare the open positions, choose the one-forward case and load the demo. The **forward-samples** subfolders contain the complete input extracts for each case.

The engine discounts both legs at the dated currency yields, reconciles their net MTM to the independent valuation, and uses the spot INR-equivalent of USD principal under the approved synthetic notional convention. The receive-USD forward increases the existing USD long; the smaller pay-USD forward reduces that position. Gross positive replacement cost and potential exposure are still calculated deal by deal. CVA uses combined IRS and FX exposures and notional-weighted maturity per counterparty. The general market risk calculation places the INR leg in the same duration band as the existing IRS floating legs and the USD leg in a separate currency ladder.

The synthetic stress applies a 10% USD/INR increase and the approved INR rate shock. It applies spot translation and forward revaluation once, with USD yields and credit RWA fixed, and recalculates FX and general interest-rate market RWA. The stress report's P&L includes the spot translation when this scenario is active. Detailed trade and currency workings remain in the evidence snapshot. Test missing inputs under **Source extracts**, inspect **Questions**, and export the disclosure and replayable evidence under **Disclosure & evidence**.

This pilot supports one or two uncollateralised deliverable USD/INR forwards outside recognised netting agreements, each settling on the common IRS floating reset date. It uses the supplied 7 October 2026 rulebook and a draft disclosure extract. Other forward products, recognised forward netting, separate maturity bands and a full regulatory disclosure return are outside this scope.

## Section D report and pilot review

1. Open **Integrated portfolio** and select **Report & review**. The default case includes six swaps and two USD/INR forwards.
2. As **Maker**, select **Load sample narrative** to populate the demonstration, or complete the seven narrative fields. Review the eight Section D sections and the scoped Annex III mapping. The report pulls calculated figures directly from the engine.
3. Enter a review comment and **Submit pilot snapshot**. The submitted revision freezes the source inputs, imported file contents, edits, narrative and workings.
4. Switch to **Approver**. Use **Reproduce snapshot**, then return it with a comment or approve it. For a return, switch back to **Maker**, update the narrative or inputs, and resubmit. History retains both revisions.
5. Download the approved pilot HTML and replay evidence JSON. Open the HTML locally or print to PDF. Run **node replay-report.mjs ICAAP_Report_Evidence.json** to reproduce the approved snapshot, or use the in-app replay button.

This workflow is a local synthetic demonstration. Maker and Approver are selectable demo roles. Review state persists in this browser on the local server origin. Export evidence before clearing browser storage. Review approval covers the scoped pilot snapshot. The regulatory report stays in draft pending full coverage and formal Board approval. Unmapped or unsupported disclosures remain explicit gaps. The digest verifies the snapshot contents and reproducibility; role labels do not authenticate the reviewer. Existing live code and data are separate.

## IRRBB and coverage register

Load **Integrated portfolio with IRRBB**. The three **irrbb-samples** CSVs supplement the existing two-forward portfolio. The positions file uses local currency crore, whole-year bullet maturities, annual coupons and fractional years to the first floating reset. Enter an independent asset and liability principal control per currency and document ALM scope, method, monitoring cadence and scenario approval.

**Report & review** includes the EVE and 12-month NII scenarios under Section D and maps each change directly to DF-9. Review the coverage register covering the eight Section D headings and 18 Annex III table families. Selected mapped rows are displayed separately with source references. Open items identify an owner and required evidence or engine work. The register is a pilot-scope map and does not enumerate every unmapped row in the RBI templates.

Clear a curve reference or change a control amount to see the Maker question. It withholds the DF-9 figures and pilot report submission while preserving Pillar 1 workings. The approved snapshot includes the portfolio, approvals, position-level cash flows and all scenario movements. The IRRBB prototype does not change capital requirements or the existing bank-wide stress scenario. It is limited to illustrative parallel shocks, contractual runoff EVE and first-year NII on the opening portfolio. Behavioural deposits, prepayments, nonparallel scenarios, production currency materiality and full regulatory validation are open. The funding examples and ALM control totals are synthetic. Role selectors remain local demo controls.

## Authenticated review pilot

Open **Integrated portfolio → Authenticated review**, or visit http://127.0.0.1:8821/pilot.html. Use the one-time owner setup code shown in the terminal to activate a named Owner account. Sign in and generate separate Maker and Approver invitations. Share each short-lived code privately with the named recipient. The app generates the code and does not send mail. Recipients enter their email, code and a new password to activate, then sign in.

Use separate browser profiles to demonstrate Maker and Approver sessions against the same server. The Maker can save the synthetic case or import a calculation-evidence JSON from the integrated workbench and complete its Section D narrative. Submit with a review comment. The Approver refreshes, reproduces the frozen snapshot and returns or approves it with a comment. The Maker can revise and resubmit a returned assessment. Download the approved HTML and evidence, then run **node replay-report.mjs ICAAP_Report_Evidence.json**.

One single-process server owns one synthetic assessment. The server persists accounts, revisions, named review events and prior drafts under **pilot-data-v31/pilot.json**. Set **ICAAP_PILOT_DATA** to a protected writable directory for an isolated copy. Sessions expire and a restart requires sign-in. Stop the process before backing up its store. The older browser-local review remains a separate demo. This version uses local password authentication, loopback HTTP and app-level audit history. Bank SSO, secure multi-user hosting, administrator revocation and tamper-resistant audit storage need bank integration. Keep this pilot on synthetic data.

## Full regulatory engine work

See **regulatory-engine/clause-register.csv** for the indexed scope and **regulatory-engine/README.md** for the implementation order. This release applies the paragraph 219 BIA capital charge multiplier of 12.5 for operational-risk RWA. Earlier pilot snapshots should be reproduced using their original release and recalculated in this release as new assessments. The authenticated pilot now uses port 8821 and a separate default data directory. Do not point it at a prior release's review store.

## Expanded eligible capital assessment

Open **Integrated portfolio → Report & review**, using the default **Expanded eligible capital assessment** case. Under **Source extracts**, review or replace the three capital CSVs supplied in **capital-engine-samples**. Enter source balances in ₹ crore and confirm the specified instrument terms using legal and finance evidence. The report checks gross controls independently, deducts eligible intangibles and loss DTAs from CET1, applies Tier 2 debt recognition by exact remaining maturity, and caps eligible general provisions at 1.25% of scoped standardised credit RWA. Reconciled total and credit RWA feed the working directly from the integrated portfolio.

In the expanded case, current capital, leverage, projections and mapped disclosures use the same eligible capital stack. The expanded calculation supports domestic solo capital and the conservation buffer only. Consolidation, threshold deductions, netting of deferred tax, other capital instruments, D-SIB, countercyclical and supervisory buffers need additional coverage. The legal confirmations document review of terms and do not independently interpret contracts.

## Integrated capital runoff

The default expanded capital case feeds the eligible Tier 1 numerator and separately controlled gross accounting assets into leverage. In the synthetic bridge, gross deducted-class assets are ₹11 crore and the eligible regulatory deduction is ₹10 crore. The remaining ₹1 crore stays in the leverage denominator. The DF-18 rows show the bridge.

Approved assumptions hold AT1, gross eligible provisions and deductions fixed, and assume no replacement issuance. The projection applies annual maturity bands to each Tier 2 debt instrument and recalculates the provision cap on the projected credit RWA path. The opening ₹20 crore debt is recognised at ₹12 crore, then ₹8 crore, ₹4 crore and nil over the three anniversary dates. The legacy CET1-only portfolios remain selectable for regression and comparison. The expanded scenario withholds projections when AT1 could reach its 6.125% CET1 pilot guardrail. Instrument-level loss absorption and funding effects are outside this model.

## Funded non-performing exposures

Open the default **Integrated capital and non-performing exposures** case. The supplemental CSVs in **npa-samples** replace the facility and related control, plan and balance extracts in the expanded capital case. NPA drawn amounts are gross before specific provisions and partial write-offs, which are supplied separately. Reconcile all funded NPA exposures of the same borrower to the repeated independent gross and provision controls. For qualifying residential mortgages, the facility provision ratio sets the weight. For unsecured NPAs, the borrower-level funded provision ratio sets the weight. The facility applies its own provisions and write-offs to derive net exposure.

The demo adds ₹30 crore of RWA and ₹32 crore to leverage assets after the ₹8 crore reduction for provisions and partial write-offs. Existing NPAs and their RWA are held fixed in the approved pilot stress scenario; only performing exposures are subject to incremental default modelling. The workbench shows detailed NPA workings, and the report includes a scoped NPA bridge alongside the loan risk charge. Full DF-3 disclosure, recognised secured portions, the special collateral rule, mixed funded and unfunded defaulted exposures and Annex IV NPA shock calibration remain outside the pilot.

## Collateral for funded NPAs

Open **Non-performing exposures with collateral** in the integrated workbench. The supplementary CSVs in **npa-collateral-samples** provide the updated facility, protection and control extracts. The case applies eligible same-currency own-bank cash after provisions and write-offs; the cash relief is limited to the remaining exposure. The deposit supports one facility and requires a documented lien and matched maturity.

For the special collateral route, confirm clear title to realise sale proceeds and appropriate them, and provide independently supported full gross coverage. Land and buildings require an expert valuation no more than three years old. Plant and machinery require good working condition and audited depreciated value from a balance sheet no more than 18 months old. Recognition is capped at that audited amount. When facility provisions including documented partial write-offs are at least 15%, a qualifying exposure can use 100% if it improves the ordinary unsecured treatment. Below the threshold the ordinary treatment applies. Physical collateral does not further reduce the net exposure. The plot and machinery examples each contribute ₹17 crore RWA; cash relief reduces the first facility from ₹17 crore to ₹11 crore.

This extension supports only individually allocated own-bank cash and one qualifying physical collateral asset per facility. Combinations of financial and special collateral, more complex mitigation, Annex IV NPA shocks and full DF-3 remain open.

## Annex IV NPA increase shock

In **Integrated portfolio**, the default Annex IV NPA increase case opens an approved synthetic pool. Use **Source extracts** to select comma-separated BASELINE, MEDIUM and SEVERE scenarios and reconcile the classifications, opening net NPAs and standard provisions. The **shock-samples** folder contains the inputs changed from the NPA collateral case. See **Report & review** for facility workings and the capital bridge.

The scoped ¶63(2) method solves gross migration to reach net NPA targets after applying stressed provision floors of 1%, 30% and 100%. Existing provisions are not released. Treasury RWA stays fixed, Tier 2 debt rolls forward one year, and additional provisions hit CET1 before tax or offsets. The default case allocates 5% of migrated balances to doubtful exposures. A missing control, infeasible migration or potential AT1 loss-absorption trigger withholds the selected shock. Other Annex IV tests and full DF-3 remain open.

## Annex IV industry and specified-sector shocks

The default case runs Shock 2 (top five industries) and Shock 3 (Agriculture, Power, Real Estate, Telecom and Roads), independently, at Baseline and Medium. The increases are 3 and 5 percentage points on the opening net NPA ratio. The approved pilot denominator is gross funded exposure on a fixed opening basis. Shock 1 can be selected separately or disabled with NONE in the shared controls.

Import the synthetic supplements in **targeted-shock-samples**. Reconcile each mapped segment to independently sourced opening gross funded balance and net NPAs before CRM. Provide evidence for industry and sector classifications and for scope exclusions. If there is a tie at fifth place, supply the selected tied industry and the approved reason. The sample selects IND-E, while both IND-E and IND-F belong to Roads and are included in the separate sector scenario.

The engine allocates migration within each selected group using approved available capacity. It retains opening specific provisions on existing NPAs, retains the opening standard coverage on non-migrated balances, and uses the approved 30% substandard and 100% doubtful rates on migrated positions. These are pilot assumptions for the targeted shocks. The results are a one-year pre-tax sensitivity with no management actions, unchanged treasury RWA and contractual Tier 2 runoff. Report & review shows group targets, facility workings and the capital bridge. Other Annex IV tests and the full DF-3 schedule remain open.

## Annex IV Shock 4

The default **Annex IV restructured asset slippage** case takes 20%, 30% and 40% gross slippage on a reconciled opening funded restructured standard asset pool. Select one or more severities and supply a unique facility ID, qualifying restructured balance and evidence for each record. The **restructured-shock-samples** CSVs supplement the industry/sector case after selecting the restructured demo. The scenario applies the share to each eligible balance, checks it against approved migration capacity and presents gross slippage and resulting net NPAs separately.

The synthetic scenario uses the shared pre-tax capital bridge, 5% doubtful migration share, 30% substandard and 100% doubtful provision assumptions. Existing NPA provisions and treasury RWA are held fixed, and Tier 2 debt runs off one year. Shock 4 is standalone and can be selected alongside the earlier tests without combining losses. Unverified classifications, inconsistencies and insufficient migration capacity withhold the scenario.

## Annex IV Shock 5

Open the default **Annex IV collateral value depletion** case. The severity applies the regulatory 10%, 15% or 20% depletion to in-scope performing mortgage valuations and special NPA physical security. The **collateral-shock-samples** CSVs supplement the NPA collateral case. Record perimeter evidence, the selected severities and the scope approvals.

Report & review shows the original and stressed eligible values, LTV, credit risk weights and facility-to-portfolio RWA bridge. A mortgage leaving supported bands withholds the scenario. Physical NPA collateral that falls below full gross coverage loses the special risk weight and is reassessed under the ordinary borrower provisioning band. Plant and machinery remains capped at independently evidenced audited depreciated value. Existing nominal INR cash and evidenced qualifying residential NPA classifications are held fixed. The scenario measures point-in-time RWA sensitivity without changing provisions, earnings or instrument maturity. The stressed credit RWA base recomputes the eligible general provision cap. Full reporting and additional collateral and provisioning treatments remain open.

## Annex IV Shock 6

Open **Annex IV counterparty rating downgrade**. The test selects 5%, 10% or 20% within each reconciled opening rating grade, rounded up to whole borrowers under the approved pilot assumption. Within each grade, use the approved named priority. The report shows the requested and effective selection and applies one external rating notch to all linked facilities and recognised treasury exposures. The facility, counterparty and portfolio workings reconcile incremental loan, CCR, CVA and posted collateral receivable RWA.

The **rating-shock-samples** extracts supplement the expanded capital case. Reconcile unique rated and excluded borrower counts and give evidence for opening grades and priorities. This point-in-time sensitivity applies only to supported performing externally rated corporates and NBFCs. It holds earnings, provisions and outstanding debt maturities fixed and reapplies the Tier 2 provision cap. Missing evidence, mixed treatments, unsupported stressed grades or a potential AT1 trigger withhold the affected shock. Internal ratings, default transitions and broader rating mappings remain outside the pilot.

## Annex IV Shock 7

Open **Annex IV largest borrower defaults**. The pilot ranks performing borrower IDs across all linked drawn facilities, gross contractual commitments and gross derivative credit equivalents before recognised netting and margin. These ranking conventions require approved perimeter and independent named balances. At a cutoff tie, provide distinct approved priorities. The sample ranks the first name using two facilities and exercises a third-place tie.

The model defaults the largest one, two or three names in separate scenarios. Funded unsecured INR corporate loans are supported. A selected name with an unfunded, secured, guaranteed or treasury exposure withholds the scenario pending a supported default treatment. The Maker supplies the loss percentage and evidence for each affected loan. The full additional loss is treated as a pre-tax specific provision against CET1. The remaining balance receives the NPA risk weight based on the selected borrower's aggregate provisions. The Tier 2 provision cap is recalculated. No management action, tax benefit or maturity effect is included.

The **single-name-shock-samples** files supplement the expanded eligible capital case. Review the ranked names, selected loss assumptions and facility RWA bridge in **Report & review**.

## Annex IV Shock 8

Open **Annex IV largest borrower group default**. Supply an evidenced connected group or UNGROUPED decision for each opening ranked borrower. Reconcile each group's independently sourced opening exposure and company-member count to the approved borrower ranking. The engine ranks groups by the sum of the existing gross funded, undrawn and derivative credit exposure basis. Enter an approved group priority if the largest group is tied, or borrower priorities if member exposures tie at a selection cutoff.

Baseline defaults the largest three members of the largest group, Medium the largest five, and Severe all members. If the group has fewer members, the pilot defaults all available members. The **group-default-samples** extracts supplement the previous single-name case and include the expanded equity controls for this demonstration. Shock 8 uses the same facility-level loss and NPA RWA bridge as Shock 7. Both can be selected as independent results. Existing provisions, other positions, debt maturities and management actions are fixed as described for Shock 7. Selected members with unsupported exposures withhold the outcome.

The supplied group mapping is for this synthetic stress scenario. Bank regulatory group aggregation and additional default exposure treatments require validation.

## Annex IV Shock 9

Open **Annex IV largest sector defaults**. Supply a single approved whole-borrower industry or sector assignment, or an explicit evidenced OUT_OF_SCOPE decision, for every ranked performing borrower. Reconcile independent exposure and borrower-count controls for every sector. Specify the ranking dimension and approved priorities for cutoff ties. The engine ranks segments using the shared concentration exposure basis and defaults all eligible borrowers in the top one, three or five segments for the selected severity.

The **segment-default-samples** files supplement the prior group-default case after selecting the new demo. Shock 9 uses the funded unsecured INR corporate default engine with approved facility loss rates. A selected borrower with guarantees, collateral, undrawn commitments or treasury exposure requires a separate default treatment. Multi-segment allocation of an individual borrower is outside this pilot. Shocks 7–9 are individually selectable standalone results. Report & review traces borrower assignments, rank, cutoff and facility loss and RWA.

## Annex IV market risk · FX and interest rates

Open **Annex IV FX and interest-rate shocks**. The **market-annex-samples** CSVs supplement the expanded eligible capital case. Select the FX directions and severities, plus the reverse test and its approved maximum depreciation. Shocked INR per unit of foreign currency rates revalue reconciled spot and forward positions at fixed yields. The 30-day severity reports show P&L and FX RWA. The frozen-book 60-day reverse scenario solves for a 3% Tier 1/RWA ratio using the stressed FX RWA and reports the approved range when there is no crossing. This is a sensitivity with fixed capital instruments, without balance sheet roll, loss absorption or management actions.

Select parallel up and down severities (250/300/400 bp), steepening and inversion. The approved steepening convention anchors 0 bp at 15 days and +100 bp at 25 years. Inversion anchors +250 bp at 1 year and −100 bp at 10 years. The curve interpolates linearly with flat ends. The INR banking portfolio reports EVE and first-year NII from cash flows and repricing. Trading shows fixed-contractual-leg IRS and INR forward leg valuation proxy P&L with fixed RWA, rates in other currencies and spot. The trading-only capital ratio excludes banking EVE and NII. The sensitivity does not project funding, valuation adjustments, behaviour or daily horizon evolution.

## Annex IV trading equity price stress

Open **Annex IV equity-price stress**. The **equity-annex-samples** files supplement the eligible capital case with the reconciled equity positions, independent fair-value control and adjusted GL balance. This scope is long INR listed trading equity, unaffiliated nonfinancial issuers, at most 10% issuer ownership, with the applicable 11.25% specific charge evidenced. The engine applies that charge and the 9% general charge, and converts the sum to equity RWA using the 12.5 multiplier in paragraph 212 Table 45. It includes fair value in leverage exposure and populates the mapped equity charge rows. Issuer cases requiring a different charge or deduction are withheld.

Report & review shows the 40%, 50% and 60% price declines, the direct loss to CET1 and the equity RWA recalculation. This is a pre-tax fixed-inventory sensitivity. Asset sales, capital actions and other scenario effects are excluded. For the existing capital planning stress, opening equity RWA is carried forward unchanged; the Annex IV equity scenario is separate.

## Liquidity build inputs

Next, reconcile opening cash, unencumbered liquid assets, contractual inflows and outflows, deposits, wholesale funding, commitments and margin calls. Run dated cash-flow ladders for institution-specific, market-wide and combined scenarios with evidenced runoff rates, inflow restrictions, haircuts and counterbalancing capacity. Report the cumulative funding gap and earliest shortfall, with facility and asset workings and a reproducible evidence snapshot.

## Annex IV liquidity stress pilot

Open **Annex IV liquidity stress**. The **liquidity-annex-samples** CSVs supplement the equity case. Supply opening available INR cash, unique dated cash flows and liquid asset sources, and independent amount and count controls by category. A liquidity source may appear once so asset monetisation and contractual inflow cannot both be recognised from the same source. Support the dates with the approved calendar. Institution scenarios must reach five business days and market and combined scenarios one calendar month. Report & review shows the daily ladder, first daily shortfall, peak funding gap, closing cash and line-by-line workings.

The supported Table 65(6) categories include deposit runoff, repo and commitments, bond/stock/securitisation haircuts and approved contractual flows. Encumbered assets are recognised at zero. Margin stress cash amounts are supplied from independent historical look-back workings; the tool does not estimate those distributions. The synthetic ladder is a separate INR liquidity assessment and does not change regulatory capital or leverage. Controls and assumptions must support complete source coverage and distinct scenario dates. The pilot uses same-day net settlement and does not estimate intraday gaps, liquidity costs, emergency assistance or second-round impacts.

## Combined capital and liquidity stress

Open **Combined capital and liquidity stress**. The **capital-liquidity-samples** extracts supplement the previous liquidity scenario. Select a combined severity and reconcile the secured borrowing treatment, action timing, whole-lot available assets, approvals and cash proceeds. An asset source can appear once across base liquidity recognition, management sales and pledges. Secured borrowing is restricted to an evidenced case with no incremental RWA; financing arrangements that create additional exposures are outside the calculation.

The report compares the first shortfall, funding gap, closing cash, CET1, RWA and total capital ratio with and without actions. Sales realise pre-tax losses and remove their trading equity RWA. Pledged assets remain on balance sheet and continue to attract RWA. The stress recognises secured-loan principal on settlement, accrues simple ACT/365 interest to the earlier of repayment and horizon end, and deducts principal and interest from cash if repayment is inside the horizon. The base liquidity scenario is a cash ladder and has no standalone capital valuation or earnings shock.

### Market-risk conversion review

The INR IRS and forward interest-rate market charge now uses the 12.5 RWA multiplier in paragraphs 185 and 212 Table 45. The model retains the paragraph 199 specific FX calculation based on the 100% open position risk weight and displays the alternative Table 45 result using 12.5 times the 9% FX charge. Confirm the interpretation before regulatory use. CVA remains on its existing pilot basis pending a separate rule-version and method review. Prior snapshots retain their original calculation release.

## Derivative margin historical look-back

Open **Derivative margin look-back and liquidity**. Import the **margin-lookback-samples** files on the combined capital–liquidity case. Provide a complete aligned panel of historically shocked cash margin observations on the current eligible netting sets. In this pilot, the input is the one-day INR net cash outflow by scenario date and set from the Treasury/CSA replay. A negative value is a receipt. Provide an independent window and date count, evidence of the date population, and a signed aggregate per set. At least 1,000 independently controlled dates are required in this pilot to calculate the 99.9% nearest rank.

Each daily scenario sums positive outflow by set without offsetting across netting sets. The nearest-rank 95%, 99% and 99.9% outflows populate the one reconciled MARGIN line. The report retains the order statistic, observation date, source inputs and cash ladder. Missing, misaligned or unreconciled active look-back inputs block liquidity and management actions without blocking opening regulatory capital. The pilot calculates quantiles from supplied historical current-book margin cash flows. Generating the historical market factor scenarios and replaying legal margin terms from trade-level source data remain outside scope.

## Historical trade and margin replay

Open **Historical trade and margin replay**. The **margin-replay-samples** CSVs supplement the combined capital–liquidity case. Reconcile 1,000 or more aligned dates of INR and USD parallel rate moves and USD/INR percentage moves to independent count, window and signed factor controls. Supply the approved margin terms per eligible set. The pilot uses the opening integrated proxy legs to revalue swaps and discounted legs to revalue gross forwards, which remain outside the margin calls. Apply the valuation changes to opening signed MTMs, then reconcile target and existing net cash collateral, thresholds, minimum transfer amounts and next-business-day settlement.

The base treasury module currently admits zero thresholds and zero minimum transfer amounts for its eligible sets, so historical replay terms must agree with those zero terms in this demonstration. The report retains all input market records and shows trade and set-level workings at the 95%, 99% and 99.9% selected observation dates. Positive outflows across sets feed the dated ladder without offsets for receipts in other sets. Weekend and supplied holidays delay the settlement. This is frozen current-book proxy revaluation with a parallel move per curve. Full curve replay, collateral substitution, independent amount, dispute and settlement extensions and regulatory validation remain open.

### Pilot 32. FX and CVA reporting-date review

Open the integrated demonstration and generate the Section D report. In the FX and CVA regulatory review, the pilot shows its capital charge, RWA, a comparison at 12.5 times the same charge, and the difference in ₹ crore. The comparison does not flow into capital, leverage, stress or disclosure. On the FX and CVA validation evidence screen, enter `PARA_199_PILOT` for FX or `LEGACY_9_PCT_PILOT` for legacy CVA alongside a reference to the corresponding review evidence. Leave unresolved items open. Pilot approval preserves the evidence and figures for replay. Regulatory interpretation is a separate review.

This version calculates on 7 October 2026 only. The revised RBI FX, CVA and leverage provisions effective 1 April 2027 require a separate implementation. Keep the previous pilot to replay prior review snapshots.


### April 2027 credit and FX workbench

Run the local server and choose **Open the April 2027 credit and FX workbench** on the home page. The synthetic example starts with credit RWA of ₹641.24 crore and FX capital charge of ₹0.72 crore. To test missing evidence, download the CBS CSV, clear the NBFC rating history, then upload the edited CSV. The Maker question names the facility and the credit total is withheld. Replace the CSV with the resolved data and recalculate. Use **Start blank** for empty templates. Download the draft calculation and evidence to retain inputs, workings and the session activity log. The workbench uses browser memory and CSV files. The April 2027 full capital and disclosure pack is still pending. Structural FX calculation inputs are presently supported by the engine interface.

### April 2027 review

Activate named Maker and Approver accounts through the pilot access page, then return to the April workbench. The Maker saves the inputs and submits the saved revision with a note. The Approver can load, reproduce, return or approve the frozen snapshot. Approved evidence downloads include calculations, saved revisions and named audit events. The existing local pilot data file now holds a separate April review record. Back up the pilot data directory for retention. This workflow approves credit and FX module outputs only.

The April 2027 workbench shows the FX RWA conversion and a covered credit-plus-FX subtotal. It withholds total Pillar 1 RWA until the remaining treatments are implemented and calculated. April review schema 2 freezes the reconciliation with the snapshot. Existing schema 1 snapshots replay using their original calculation output layout.

### Operational risk finance inputs

The April workbench adds Excel-compatible CSVs for three years of mapped finance source data and operational-risk scope controls. The engine calculates the Business Indicator and operational-risk RWA for the supported standalone bucket 1 case. The finance fields are mapped according to amended Table 8 and must link to independent statement reconciliations. Group allocation, corporate actions, and buckets 2 and 3 require separate coverage. Snapshot review version 3 includes the operational-risk workings and the earlier snapshot layouts remain replayable.

### April 2027 counterparty credit risk

The April workbench accepts open-trade, netting and margin, and reconciliation CSVs. It supports eligible vanilla bilateral FX forwards and fixed–floating swaps, with at most one trade per asset class per set, and an evidenced unrated corporate or NBFC treatment. Positive variation margin and net independent collateral are received amounts from the bank's perspective. Use dated treasury valuations and document INR notional translation, netting enforceability, margin terms and MPOR. The supported daily cash case uses the standard ten-business-day minimum and requires evidence that no elevated floor applies. The synthetic two-trade set produces approximately ₹4.927255 crore CCR RWA. Earlier April approvals retain their original replay formats.

CEM, clearing, other collateral and margin conventions, multi-trade hedging sets, broader counterparty weights, and incurred CVA adjustments remain outside this increment. CVA capital and total Pillar 1 RWA remain pending.

### April 2027 CVA risk

The April workbench implements reduced BA-CVA for the supported standalone bilateral SA-CCR perimeter. Upload the CVA method and perimeter, issuer and sector mapping, and trade maturity evidence CSVs. CVA uses the linked SA-CCR set EADs, the documented final-contractual-maturity fallback and the standard one-year floor. The issuer credit-quality field must be supported by an issuer rating review. Hedges receive no recognition under this method. Cash-flow-derived maturity, short-term floor exemptions, full BA-CVA, alternative treatment and broader CCR product coverage remain pending. Review version 5 freezes the CVA workings and supports replay of earlier snapshots.

### April 2027 equity market risk

The workbench accepts listed cash equity and reconciliation CSVs. It shows gross and absolute net exposure and the two 9% base charges by national market. Equity RWA remains pending the paragraph 40 aggregation formula verification and broader instrument coverage. Equity evidence is frozen in review version 6, with earlier layouts supported on replay.

### April 2027 trading-book interest-rate risk

The workbench accepts INR HFT central and state government bullet bonds with evidenced regular annual or semiannual payments. It uses ACT/365 fixed for the supported synthetic duration calculation, computes cash flows and modified duration, and shows the RBI band and zone workings. Source evidence must confirm that the bond schedule and valuation conventions fit the supported calculation. This stage calculates the base charge. Derivative market-risk legs, other issuers, broader bond conventions and final market-risk aggregation require further coverage. Prior review layouts remain supported on replay.

### April derivative interest-rate risk

Upload one dated derivative terms and evidence record per reconciled treasury trade. For HFT forwards give the receive and pay currencies and INR-equivalent fair values of the notional underlyings. For a live single-currency plain swap, also supply fixed side, regular coupon terms and next floating reset. The engine keeps currency ladders separate, keeps unsettled legs at final maturity for the forward, and uses the next reset for the swap floating leg. The calculation uses the supported ACT/365 fixed cash-flow convention and does not apply optional pre-ladder derivative matching. Combined market-risk RWA remains pending formula verification and broader scope coverage. Review version 8 preserves the derivative workings and replays prior layouts.

### April market-risk reconciliation

RBI paragraphs 39–40 use scalars of 1.30 for IR, 3.50 for equity and 1.20 for FX, followed by a 12.5 RWA multiplier. The linked forward nominal legs are reconciled in the FX position file by trade ID against the derivative terms file. The synthetic portfolio includes the forward and offsetting USD funding so its FX base charge is still ₹0.72 crore. The earlier unscaled FX line is replaced in the current reconciliation. Review version 9 freezes the scaled reconciliation and previous layouts replay using their original rules. The combined result covers the supported synthetic scope, and complete Pillar 1 RWA remains withheld.

### April eligible capital numerator

Upload the instrument and reserve, regulatory deductions, and independent finance controls CSVs for the same domestic solo date. The supported calculation reconciles gross source balances, applies the eligible DTL deduction treatment and Tier 2 instrument run-off, and shows CET1, Tier 1, Tier 2 and total capital. Nonzero general provisions require the final standardised credit RWA basis and are gated. Capital and leverage ratios remain withheld pending their respective denominators. Review version 10 records the numerator and retains prior replay versions.

### April 2027 leverage exposure

Upload the leverage accounting and scope controls and leverage margin decisions. The supported domestic solo case reconciles drawn CBS loans, other accounting assets and gross positive derivative marks to accounting assets, subtracts the evidenced Tier 1 asset deduction and removes derivative assets before adding the regulatory exposure. It uses derivative add-ons with multiplier one and no cash variation margin relief, and uses unphased CCFs for supported commitments. It requires evidence of no SFT or other unsupported exposure. The April 1 synthetic snapshot shows an indicative ratio. Quarter-end snapshots can report the quarter-end ratio for the supported scope. Full leverage disclosures and additional exposure treatments remain pending. Review version 11 stores the leverage workings and supports earlier replay layouts.

### Quarter-end leverage disclosures

Load the quarter-end disclosure case in the April workbench and download the draft LR1 and LR2 CSV from Results. The supported current-period domestic solo, non-D-SIB case ties both templates to the same denominator and includes the SA-CCR alpha adjustment in LR2 rows 8 and 9. The export requires quarter-end, published-assets and policy evidence. The comparative column and narrative and consolidated disclosure remain outstanding. Review layout 12 freezes the disclosure workings and retains prior replay layouts.

### Approved comparative LR2 periods

Approve the June quarter-end case, then sign in as Maker and choose **Start next reporting period** with a note. Load the September quarter-end case, save, submit and approve it. Download the comparative LR2 draft from the approved review card. The service replays the immediately preceding approved quarter of the same perimeter, populates both columns, and reconciles movements. Existing approvals remain in history. The quantitative export includes both snapshot hashes. Publication still requires the comparative narrative and applicable consolidated disclosure.

### April sovereign guarantee substitution

Load the guaranteed NBFC case. The facility CSV carries the guarantee ID and rating withdrawal decision. The guarantee CSV carries allocated INR coverage and legal evidence. The supported treatment is a single direct central or state guarantee covering a performing funded corporate or NBFC facility on a pro-rata basis, without maturity or currency mismatch or other protection. Workings show the protected and unprotected RWA separately. The engine retains the unprotected counterparty risk weight in derivative CCR. Review layout 13 replays earlier snapshots. Multiple ratings and rating substitution, non-sovereign guarantees and other CRM treatments remain separate coverage items.

### External rating register

For supported domestic performing corporates and NBFCs, set facility ratingStatus to REGISTER and supply the external ratings CSV with eligibility, status and ODR evidence. Use ISSUE for multiple assessments of the same issue, or SUBSTITUTE for a single eligible issuer or other long-term issue. Document seniority, liability class and applicable maturity in substitution cases. The working retains the full input inventory, chosen candidates, withdrawn and INC status evidence, and the weight used. Short-term and conflicting substitution cases require separate coverage. Review version 14 retains rating workings and prior layout replay.

### Financial collateral under the comprehensive approach

Load the financial collateral case. Link one financial collateral ID to the funded facility and provide the allocation, INR-equivalent valuation, legal and custody evidence and effective maturities. Supported collateral is an INR Central or State Government security or eligible term deposit with the lending bank. The tool uses the secured-lending holding period, revaluation interval and ACT/365 fixed maturity fractions. It applies the standard maturity-mismatch treatment without claiming the own-bank deposit renewal exception. Multiple protection types, other financial collateral and special treatments require further implementation. Review version 15 freezes the haircut working; earlier snapshots retain their original layout.

### Collateral and guarantee on one facility

Select **Load collateral and guarantee case**. Enter the funded exposure amount allocated to collateral, the guarantee amount and evidence of non-overlapping legal protection. The haircuts apply within the assigned collateral portion and the guarantee receives substitution only on its separate portion. The uncovered portion and the residual collateral portion retain the underlying risk weight. This implementation covers the supported single sovereign guarantee and single financial collateral item. Review version 16 preserves the allocation and prior replay layouts.
