# ICAAP Studio

Working controlled-pilot application for Indian commercial-bank ICAAP development.

## User documentation

- public/downloads/User_Guide.html
- public/downloads/Technical_Configuration.html
- public/downloads/Validation_Pack.html
- public/downloads/ICAAP_Input_Template.xlsx
- public/downloads/ICAAP_Demo_Inputs.xlsx

## Application components

- app/page.tsx: guided browser interface
- app/api/workspace/route.ts: authenticated revision API and hash-chain export
- lib/engine.mjs: deterministic validation and capital planning
- lib/workflow.mjs: role enforcement and state transitions
- lib/excel.ts: values-only XLSX import
- lib/report.ts: printable draft ICAAP report
- db/schema.ts and drizzle/: append-only revision schema

## Verification

Use Node 22 or later and install the locked dependencies.

```
npm ci
node --test tests/engine.test.mjs
node --experimental-strip-types --test tests/import.test.mjs
npx tsc --noEmit
npm run build
```

Use the Sites build/publish workflow for the hosted application. The DB binding is declared in .openai/hosting.json. Keep migrations schema-only; never edit applied migrations. On local preview apply the generated migration using the local D1 command in Technical Configuration. Authentication is supplied by the hosting platform. The development anonymous fallback applies only to isolated demo mode, never bank mode.

The Site starts owner-private. Open Bank assessment as owner before sharing access. Assign application roles separately. Real-account maker/approver acceptance requires two permitted user identities; demo role simulation never grants live permissions.

This release imports regulatory capital/RWA and externally assessed risk estimates. It is not a granular RWA, full IRRBB, liquidity survival or economic-capital engine. Bank-specific calibration, independent validation, security, data residency, retention and recovery approval are required before regulatory reliance.
