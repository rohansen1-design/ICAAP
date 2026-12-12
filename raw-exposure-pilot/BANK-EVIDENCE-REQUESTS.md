# Bank evidence request workflow

The April statutory engine must query the bank for missing data and decisions rather than infer them. Each unresolved release gate should be represented as a request with:

- `id`: stable request identifier
- `category`: inventory, CCR, provision-cap, overlay, scope, or review
- `question`: plain-language request shown to the bank
- `requiredFields`: fields and accepted values
- `asOf` and `scope`: reporting date and solo/consolidated perimeter
- `evidenceRequired`: source extract, RBI decision, or reviewer attestation
- `blocking`: whether an incomplete response withholds statutory RWA/CRAR
- `status`: MISSING, SUBMITTED, ACCEPTED, REJECTED, or NOT_APPLICABLE
- `response`: bank-supplied values, decision, evidence reference, preparer, and reviewer

The request set must be generated from the current calculation and controls. It must include, where applicable:

1. Bank-wide population and source-control reconciliation.
2. CCR class populations and counterparty-default RWA by class.
3. Provision-cap denominator treatment for CCR, SFT, settlement, clearing and default-fund exposures.
4. Failed DvP and free-delivery settlement schedules.
5. Bilateral repo and reverse-repo evidence, including collateral eligibility and margining.
6. QCCP and non-QCCP trade and default-fund evidence.
7. Solo/consolidated scope and institution type.
8. D-SIB designation, CCCB rate and supervisory capital decisions.
9. Independent preparer and reviewer attestations.

A response may satisfy a request only when its fields, dates, scope, source identifiers and evidence reconcile to the modeled inventory. Missing, contradictory or unsupported responses remain blocking. RBI interpretation questions must remain separate from bank-data requests and cannot be closed by a bank response alone.

## Request lifecycle

1. Generate requests after every calculation from the active release blockers.
2. Present each request in the UI with its blocking gate and required evidence.
3. Accept responses only through the statutory-controls upload or an equivalent validated form.
4. Validate dates, scope, identifiers, totals, evidence references and reviewer fields.
5. Mark a request `ACCEPTED` only after reconciliation succeeds. Contradictions become `REJECTED` with a specific reason.
6. Recalculate the affected component and refresh the request set. Resolved requests must not be reused from an earlier reporting date.
7. Keep statutory RWA and CRAR withheld while any blocking request remains missing, rejected or unsupported.

The UI and calculation export should show the active request list, response status, blocking impact and the exact gate that each request controls. Synthetic fixtures may demonstrate the workflow but must remain marked synthetic and must not release statutory ratios.