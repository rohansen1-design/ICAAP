# RBI capital adequacy engine coverage
Reference edition: RBI/DOR/2025-26/151 as supplied, updated October 7, 2026. This is a module-level completion register and is not a paragraph-by-paragraph certification. Status refers to the raw-exposure pilot.

| Rule area | Pilot status | Data and acceptance work needed for complete coverage |
|---|---|---|
| Ch I applicability and effective dates | One domestic pilot date only | Identify entity type, geography, supervisor, reporting date and scope. Version each provision by effective date including permitted transitions. Fail safe when no verified rule applies. |
| Ch II scope and Board governance | Tracked as gaps | Entity perimeter/ownership, legal segmentation, consolidation/elimination transactions and approved policy evidence; test solo and group results. |
| Ch III regulatory capital A–H | Simple CET1 inputs and capital ratios | Instrument register and terms, finance/GL, eligibility mapping, deductions, separate AT1/T2, loss-absorption conditions, limits, amortisation, minority interests, foreign branches and overseas operations. Reconcile tiers and deductions to regulatory returns and source notes. |
| Ch IV A credit risk | Selected performing domestic classes; selected CCFs; REIT variants | Complete all other exposure categories, all CCFs, default and provision thresholds, corporate rating priority, PSE/bank/foreign/MDB cases, regulatory retail/CRE variants, investments and securitisation. Join uncapped borrower, connected-party, rating migration and aggregate records. Test threshold ties and conflicting amounts. |
| Ch IV A counterparty credit risk | Gross CEM and unhedged CVA for selected OTC cases | Trade cash flows/terms, valuations, margin, collateral, netting legal set, settlement, CCP/default-fund exposures and CVA. Recompute by netting set within the applicable rule regime and reconcile with treasury control totals. |
| Ch IV B external credit assessments | Partly uses long-term rating evidence | Accreditation/validity, currency/tenor, long and short-term applicability, multiple ratings, qualifying external assessments and history. |
| Ch IV C CRM | Selected matched government guarantees and matched own-bank INR deposit pilot | Security and guarantee registers with ties to facilities/netting sets, haircut schedules, adjusted EAD, maturity and FX mismatch, repo/netting, ECGC/other covered schemes, direct/indirect cover and collateral sharing. Test attribution and prevent double counting. |
| Ch IV D market risk | October 2026 reconciled FX spot-only pilot | Trading and FX positions, prices, maturities, yields, derivatives and sensitivities. Implement interest-rate specific and general risk, equity, FX, trading CDS, derivatives/options, illiquidity, aggregation. Reconcile instrument and desk P&L positions before accepting charges. |
| Ch IV E operational risk | BIA pilot for specified positive-year inputs | Map raw finance lines and exclusions, handle bank-specific permissions and unresolved non-positive income, benchmark against schedule and approved return. |
| Ch V A–D SREP and ICAAP | Residual CRM sensitivity and simplified capital plan | Bank approves risk materiality, policies, scenario severity and baseline; implement approved models across material risks incl. concentration, IRRBB, liquidity/contingency, credit underestimation and other relevant risks. Generate ¶238 report with traceable conclusions, capital and use evidence, and formal approvals. |
| Ch V E and Annex III disclosure | Limited integrated source-based disclosure extract | Generate Pillar 3 disclosures from the same approved run and reconcile all applicable tables against reports; distinguish mandatory narrative and governance fields from calculated values. |
| Ch VI buffers | Base CCB and indicative conservation bands | Date-specific D-SIB/G-SIB and CCCB rates/weights, bank-specific supervisory requirements, disclosure and full distribution decision controls. Test boundary cases and binding capital constraint. |
| Ch VII leverage | Limited non-D-SIB pilot for fully reconciled drawn and supported OBS, no derivatives/SFT | Exposure measure by on-balance assets, derivatives, SFTs and OBS by regime. Validate numerator and denominator, threshold, disclosures, and branch overlays. |
| Ch VIII and Annex I–II | Open | Record repeals, savings, capital issuance reports and evidence. Route implementation/Board requirements to workflow instead of numeric calculator. |
| Annex IV A–N stress testing | Aggregate forward and static reverse pilots | Full programme and exposures; run supported single and multi-factor shocks, include Basel/Indian regulatory shock specifications only where applicable, rate curves, market/FX, liquidity, facility/collateral-specific effects and cross-risk interactions. Test floor breaches, infeasible actions, granular RWA remeasurement and independently calibrated scenarios. |

## Separately issued or dated rules
Do not use announcement date as a proxy for regulatory effective date. Regulatory owner must verify applicability, transition and replacement effects per reporting date. The October 7 snapshot does not ingest the following documents automatically:

- [Standardised credit risk, 2026 directions, effective April 1, 2027](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13399).
- [CVA framework, 2026 directions, effective April 1, 2027](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13729).
- [October 23, 2026 amendment to leverage framework](https://rbi.org.in/Scripts/NotificationUser.aspx?Id=13743&Mode=0), including date-specific links to the new credit risk CCF regime.
- Also verify relevant credit facilities, concentration, FX, and disclosure cross-references and subsequent amendments at implementation. A lack of alert is not a certification of current regulation.

## Acceptance gate for a complete engine
Every applicable clause should have its source version, effective period, scope, raw data schema, input question, calculator or governed workflow, worked example and acceptance test. Validate trade/facility-level calculations against an independently calculated reference portfolio and consolidate/reconcile three tiers, RWA, leverage, disclosures and stressed values. Missing data or an unsupported treatment must block final approval in the affected scope. Bank judgment must be explicitly attributed. Ensure historical run replay using pinned rules and models; test independent Maker/Approver identity, recovery and audit retention before deployment.

## Pilot 6 integrated IRS
The synthetic integrated path adds one gross unmargined INR fixed/floating IRS to the spot-only mixed case. It uses ¶85(2)–(3) for counterparty default and CVA, ¶194 Tables 35–36 and ¶206–207 for the duration treatment of the notional legs, and ¶267 for derivative leverage exposure. Bank-approved stress uses parallel yield shifts, proxy revaluation and constant CCR/CVA RWA. The evidence export records the source inputs, rules, calculations and disclosure results. Recognised netting and nonzero margin are outside this pilot.

## Pilot 7 two-swap set
One rated counterparty and two same-currency swaps across gross, eligible bilateral netting and a fully covered received INR variation-margin case. Paragraphs 85(2)–(3), 87(2), 157–165 and 267 govern the CCR, CVA and derivative leverage paths. The portfolio uses the ¶194 market risk duration ladder (5% vertical and 40% adjacent zone disallowance), restricted to two common bands. Evidence references, regulatory decisions and reconciliations are replayable. The synthetic rate shock uses proxy revaluation and constant CCR/CVA RWA. Other products, collateral types, posted margin, multiple sets and full regulatory disclosures remain outside the pilot.

## Pilot 8 multi-set portfolio
The supplied 7 October 2026 edition remains the basis. CEM and margin inputs are calculated per set under ¶85 and ¶87. Counterparty CVA uses the sum of set-level collateral-adjusted EAD and a notional-weighted maturity. The portfolio supports one recognised set plus a separate gross group per name. Under ¶267(5) eligible cash received reduces RC, and a separately recorded qualifying cash variation margin receivable is deducted from leverage exposure. The synthetic case treats its independently refundable posted asset as a separately risk-weighted direct claim under an approved pilot assumption. The export distinguishes this from CCR and CVA. ¶194 market risk is aggregated across all trades in the two common bands. Posted or received noncash collateral, different maturity/reset bands, multiple recognised agreements for a single counterparty and full disclosures are outside this scope.

## Pilot 9 USD/INR forwards
The integrated extension adds gross CEM and unhedged CVA (¶85), spot plus forward NOOP (¶199), separate USD and INR duration ladder treatment (¶194 and ¶206–207), and gross RC plus PFE for leverage (¶267). The references are to the supplied 7 October 2026 edition. Legal evidence confirms these contracts are outside recognised close-out netting and margin. The synthetic valuation uses discounted single cash flows, and the scenario combines USD/INR translation with the INR rate shock, with fixed USD yields and credit RWA. The export is a draft disclosure extract.

## Pilot 10 report mapping

The Section D report follows the eight headings in paragraph 238(2) of the supplied edition. Section D narrative prompts and the computed outputs populate the HTML report. The Annex III extract maps selected DF-2, DF-7, DF-10, DF-11, DF-17 and DF-18 rows. It flags missing publication-scope, consolidation, policy and product evidence and undisclosed or unsupported rows. The DF-18 results bridge includes the posted-margin receivable in on-balance-sheet exposure and deducts it in the derivative section. Separate CCR/CVA and other RWA remain traceable in the calculation evidence. The in-tool review applies to the scoped pilot snapshot. Formal Board approval and full disclosure readiness are separate.

## Pilot 11 IRRBB and coverage

The report includes a register for Section D paragraph 238(2) and all DF-1 to DF-18 table families under the supplied October 2026 rulebook, with selected row mappings and evidence gaps. DF-9 includes the prototype's upward and downward EVE and 12-month NII movements per currency. The prototype uses dated flat yields, annual contractual amortisation at maturity, one-for-one coupon sensitivity after the first floating reset and no replacement or growth. These settings support a synthetic benchmark. Production behavioural modelling, material currency assessment, prescribed scenario compliance, bank validation and Board approval remain open.

## Pilot 14 current eligible capital

The optional capital assessment in report evidence supports selected ¶12, ¶16, ¶20, ¶21, ¶24 Table 2, ¶26, ¶28(1) and ¶28(2)(i) treatments with independently controlled inputs. Domestic simple CCB follows ¶11 and ¶251. Gross instrument amounts are reconciled before eligibility and haircut calculations. This scope excludes threshold deductions and additional buffers. Existing integrated leverage and projected ratios use the CET1-only capital register.

## Pilot 15 integrated eligible capital
The optional expanded capital register supplies opening capital, Tier 1 and adjusted leverage assets (¶266), annual Tier 2 progression (¶24 Table 2), conservation headroom, and selected DF-11 and DF-18 lines. The projected provision cap follows scoped standardised credit RWA. Approved scenario assumptions and a guardrail for possible AT1 loss absorption are recorded. Production loss-absorption, refinancing, supervisory overlays and the other unmapped returns remain open.

## Pilot 16 funded NPAs
The supplied October edition ¶63–65 and ¶68 are mapped for domestic funded unsecured NPAs and qualifying residential mortgages. Borrower aggregation, facility net exposure, gross and provision controls, leverage carrying amount bridge and stress scope are traceable. ¶65 eligible secured-portion calculations, ¶66–67 special collateral and full DF-3 schedules remain open.

## Pilot 17 NPA collateral
The October edition's ¶63–67 and ¶160–162 now support eligible own-bank cash and the limited full-coverage physical collateral route. Gross coverage, facility-level threshold, borrower provision band, valuation ageing, title and audited valuation cap are traceable. Leverage uses the net carrying amount before collateral. Multiple or combined assets and additional financial collateral require separate implementation.

## Pilot 19 Annex IV Shock 2 and Shock 3
The targeted tests under Annex IV ¶63(3)–(4) increase net NPA ratios by 3 or 5 percentage points in the selected segments. The pilot ranks industries by approved opening gross funded exposure, requires a fifth-place tie decision, uses independently controlled opening segment ratios, and solves each target separately. Pilot migration applies approved assumptions and reuses the capital bridge. Each scenario is standalone.

## Pilot 20 Annex IV Shock 4
Paragraph 63(5) is implemented for scoped funded restructured standard assets. Results reconcile gross slippage to an independent opening control, then apply the approved migration and provisioning assumptions in a separate scenario. Other shocks, including Shock 5 collateral depletion, remain open.

## Pilot 21 Annex IV Shock 5
Paragraph 63(6) is implemented as a scoped physical collateral value sensitivity. The existing loan RWA engine re-evaluates affected mortgages and NPA treatments with stressed values. Provisioning, cash valuations and non-credit effects are fixed under the approved assumptions. Unsupported post-shock loan bands are withheld. The full collateral universe and subsequent Annex IV shocks are outside current scope.

## Pilot 22 Annex IV Shock 6
Paragraph 63(7) is implemented for supported externally rated performing borrowers. Grade-based targeting, borrower deduplication, rounding and named selection are recorded. The shocked grades are recalculated through credit and the scoped treasury treatments. Internal-rating mapping and unsupported stress floor or default grades remain open.

## Pilot 23 Annex IV Shock 7
Paragraph 63(8) is implemented for default of the largest individual borrowers in a controlled credit sensitivity. Named opening ranking balances and priority are independently reconciled. Selected supported financed assets flow through a loss, specific provision and default credit RWA bridge, with the Tier 2 provision cap recalculated. Defaults involving guarantees, collateral, uncancelled commitments or treasury exposure require other treatment and are withheld. Group and sector concentration tests remain open.

## Pilot 24 Annex IV Shock 8
Paragraph 63(9) is mapped to reconciled opening group exposures, ranked members and scoped standalone losses on funded unsecured INR corporate claims. Group and member ties require evidence of approved priority where selection changes. Shock 7 and Shock 8 run independently. The largest-industry and sector default requirements in Shock 9 remain open.

## Pilot 25 Annex IV Shock 9
Paragraph 63(10) is implemented for reconciled opening industry or sector concentrations and scoped defaults on financed unsecured INR corporate claims. It uses the approved whole-borrower segment assignment and gross exposure ranking from the concentration model. Broader exposure treatments, allocated multi-segment borrowers and other Annex IV risk families remain open.

## Pilot 26 Annex IV FX and IR
Scoped paragraph 64(1) spot and forward translation, actual/limit FX RWA and frozen-book reverse stress, and paragraph 64(2) INR banking-book EVE/NII and trading-leg sensitivity. Curve interpolation, cash-flow proxy, fixed credit and other risk parameters and calculation controls are explicit. Equity, liquidity and full trading-book revaluation remain outside scope.

## Pilot 27 Annex IV trading equity
The scoped equity position classes use ¶195–196 and ¶198 Table 39, with ¶212 Table 45 for equity RWA. The ¶64(3) shock reprices positions, flows the loss to CET1 and changes equity RWA. Liquidity and broader trading instruments remain open. Existing non-equity market risk charge conversions require separate review against Table 45 and risk-specific provisions.

## Pilot 28 Annex IV liquidity
The scoped INR liquidity ladder implements selected ¶65(2)–(6) timing, minimum horizons, runoff and haircut categories. Institution, market-wide and combined scenarios have distinct approved timing and severity parameters. It excludes encumbered assets and rejects repeated source IDs. Look-back cash margin stresses are reconciled as supplied inputs. Multiple currencies, behavioural or operational modelling of inflows, look-back models and feedback into earnings and capital remain open.

## Pilot 29 capital and liquidity management actions
The synthetic combined scenario adds sequenced approved whole-lot sales and secured borrowing to the existing ¶65 cash ladder, including losses, accrual and derecognition of sold equity RWA. Interest-rate trading RWA now implements the ¶185 and ¶212 12.5 conversion. Paragraph 199 FX risk weight and its Table 45 comparison are disclosed as an outstanding interpretation. Non-pilot asset classes, incremental secured financing counterparty exposure and CVA methods remain open.

## Pilot 30 derivative margin percentile stress
The scoped ¶65(6) look-back module computes nearest-rank 95%, 99% and 99.9% margin outflows on aligned historically shocked netting-set cash flows for the current book. It reconciles distinct set-date observations and independently sourced signed controls, and drives the liquidity cash ladder and action bridge directly. Trade-level valuation, factor history construction and CSA call mechanics are supplied by the Treasury/CSA replay process.

## Pilot 31 historical trade-to-margin replay
The scoped ¶65(6) liquidity route now generates the look-back cash flow panel from aligned market observations, current INR swaps, USD/INR forwards, evidenced collateral balances and agreed thresholds and MTA. Forward trades in the pilot are gross without recognised collateral. Eligible-set outflows and next-business-day timing feed the existing ladder and action comparison. Full market valuation and broader CSA terms remain open.

### Pilot 32. FX and CVA conversion review

| Treatment | Pilot disposition |
|---|---|
| FX under legacy ¶199 | 100% of applicable approved limit or actual open position, whichever is higher. Report compares with 12.5 times the charge under ¶185 and ¶212 Table 45. Local treatment requires sign-off. |
| CVA under legacy ¶85(3) | Legacy charge divided by 9% is the existing pilot convention. Report shows the 12.5 arithmetic sensitivity on that charge. The conversion basis remains open for review. |
| Revised FX, CVA and leverage effective 1 April 2027 | Reporting-date gate withholds results. Implementation and parallel validation remain pending. |

### Revised FX calculation kernel

`regulatory-engine/fx-2027.mjs` implements the supported positions in the shorthand method of RBI/DOR/2026-27/472, paragraphs 64–84, effective 1 April 2027. It takes mapped signed-direction nominal source rows and dated spot benchmarks, outputs INR crore, and retains row-level evidence and the currency, gold and capital charge workings. INR legs remain visible with zero FX exposure. Source control references and extract counts are mandatory. The paragraph 83 benchmark and evidence withholding tests are in `fx-2027.test.mjs`.

This standalone calculation is internal to the regulatory engine. The integrated reporting-date gate remains closed for April 2027 onwards. The kernel withholds results if the inventory has options, deductions, consolidation proxies or optional future flows. Full balance and inventory reconciliation, distinct treatment of those positions, and the effective-date RWA bridge remain pending.

### Revised FX structural positions

For each overseas position, the FX engine records the overseas entity, operation type, structural eligibility decision and quarter-end source balance. To apply an exemption, the Maker supplies the same-perimeter quarter-end CET1 and RWA records, per-currency RWA on a permitted basis, and evidence of the policy, election and minimum period and lifetime conditions. The supported election applies the smaller of eligible net structural long positions and quarter-end CET1 ratio times the qualifying currency RWA. The working shows gross position inputs, exemption cap, actual exclusion and net currency exposure. Documented include-all elections are also supported. This stage covers the illustrated long-position method. Alternative hedge-sizing methodologies require separate validation.

### Revised FX purchased options

The simplified FX calculation supports live, purchased vanilla options against INR. Under RBI/DOR/2026-27/472, paragraphs 85–88 and Table 6, it computes the option charge from the value of the asset received at exercise. A purchased option can be unhedged or linked to a fully matched opposite cash position. The cash row is removed from shorthand NOP exactly once. The engine separately shows the shorthand and option charges and retains source evidence. For paired options with more than six months to expiry, it asks for forward evidence or a documented zero-intrinsic fallback. Written, exotic, gold and cross-currency options and alternate regulatory methods remain pending. The integrated April 2027 reporting gate stays closed.
