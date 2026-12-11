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
