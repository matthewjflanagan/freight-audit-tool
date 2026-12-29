# Flanagan Freight Audit

Private workspace for a solo freight-cost consultant. It imports parcel (UPS, FedEx) and LTL invoice files, audits them against each client's contract, and produces a client-ready savings report plus a dispute CSV.

Sample clients and sample files in this repo are fictional. Do not commit real shipper invoices or contract data.

## Run locally

```bash
npm install
npm test
npm run samples
env -u DATABASE_URL npm run dev
```

Open the local URL Next prints. On this machine the app uses an embedded Postgres-compatible database in `.pglite/` and a simulated viewer. The published app uses Grok Bot sign-in and its own Postgres database.

## Data model

Every row is owned by the signed-in viewer (`clients.owner_sub`).

| Table | What it holds |
| --- | --- |
| `clients` | Shipper profile, retainer flag, sample marker |
| `contracts` | One row per client and carrier: mode, DIM divisor, fuel basis, FAK class |
| `service_terms` | Discount percent and minimum by service |
| `accessorial_terms` | Agreed accessorial prices, or not allowed |
| `benchmarks` | User-entered target rates by carrier, lane, zone, and weight band |
| `column_mappings` | Remembered CSV/XLSX mapping per client and carrier |
| `audit_settings` | Per-client thresholds |
| `imports` | One uploaded file per client, carrier, and month |
| `shipments` | Normalized shipment and charge header |
| `shipment_charges` | Accessorial lines |
| `audit_runs` | Latest audit totals for a client and month |
| `findings` | Rule, evidence, and dollar impact |

Canonical shipment fields after mapping: tracking or PRO number, ship date, delivery date, promised date, origin and destination ZIP, zone, service, actual and billed weight, dimensions, freight class, base charge, discount, fuel, each accessorial, and total.

## Audit rules

Rules live in `src/lib/audit/rules/` and are registered in `src/lib/audit/rules/index.ts`. The engine in `src/lib/audit/engine.ts` runs them in order. Duplicate rebills are marked first so later rules skip those extra copies.

Each finding stores:

- the rule text
- evidence fields
- billed and expected amounts when they apply
- dollar impact
- whether the dollars are recoverable (dispute or refund) or go-forward (rate or renegotiation)

Recoverable headline totals are capped at each shipment's billed total so overlapping rules do not overstate the claim.

Current rules:

1. Duplicate tracking or PRO, and repeated accessorial lines
2. Accessorials not on the contract, or billed above the agreed price
3. DIM weight versus the contracted divisor
4. Fuel surcharge above the contracted percent or cap
5. Discount below the contracted service discount
6. LTL freight class above the contracted FAK
7. Near-list pricing and amounts above a user-entered benchmark
8. Guaranteed services delivered after the promised date

## How to add a rule

1. Create `src/lib/audit/rules/my-rule.ts` that exports an `AuditRule`:

```ts
import type { AuditRule } from "../types";

export const myRule: AuditRule = {
  id: "my_rule",
  name: "Short name",
  category: "my_category",
  description: "What the rule checks, in language a client can read.",
  run(ctx) {
    return ctx.shipments.flatMap((shipment) => {
      if (ctx.duplicateExtraIds.has(shipment.id)) return [];
      // Return FindingDraft objects with evidence and a positive impact.
      return [];
    });
  },
};
```

2. Add the rule to `RULES` in `src/lib/audit/rules/index.ts`.
3. If the rule needs a new threshold, add it to `Thresholds` and `DEFAULT_THRESHOLDS` in `src/lib/audit/types.ts`, then expose it on the client setup page.
4. Add a unit test in `tests/audit-rules.test.ts`.
5. Re-run `npm test`.

Keep the rule pure: it should read shipments, contracts, benchmarks, and thresholds, and return findings. Persistence stays in `src/lib/audit/store.ts`.

## Demo flow

1. Open the workspace. Two fictional Charlotte shippers load automatically: Piedmont Precision Components and Queen City Supply Co.
2. October and November 2026 are already imported and audited.
3. Download a December sample file from the import page, map the columns, and import it.
4. Run the audit, open the dashboard, download the PDF savings report, and download the dispute CSV.

## Limits of v1

- No direct carrier API or EDI pickup
- Benchmarks are rates the consultant enters, not a purchased rating database
- DIM and class dollar impacts are estimates from the billed transportation charge
- Ocean, air, duty, and HTS checks are out of scope
- Fuel tables that change weekly are represented as a contracted percent or a cap
