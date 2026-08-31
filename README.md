# TradeComply

Local **global trade compliance program hub**. Import-first operating system for classification, valuation, origin evidence, screening ingest, policy-to-control alignment, regulatory radar, exception queue, recordkeeping, and KPI dashboards.

This is a **program management tool**. It is **not legal advice** and is **not a substitute for a licensed customs broker**.

## Run

```bash
npm install
npm run db:setup
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000). Home is the **program overview**: health, exceptions, duty, coverage, and radar from the database. Click any tile to open the records underneath.

Static HTML screenshot preview (no app interaction): [http://localhost:3000/preview/index.html](http://localhost:3000/preview/index.html).

Static HTML screenshot preview (no app interaction): [http://localhost:3000/preview/index.html](http://localhost:3000/preview/index.html).

- `db:setup` writes a local SQLite URL, generates Prisma Client, resets the schema, and seeds demo data from `samples/`.
- No login. Single-user. No required cloud APIs.
- Optional live USITC HTS refresh is on the HTS page; if it fails, the bundled snapshot in `data/hts/us-hts-snapshot.json` is used.

Tests:

```bash
npm test
npx tsc --noEmit
```

## What it does

1. Ingest XLS / XLSX / CSV / PDF / DOCX via upload or URL fetch.
2. Company + site + broker grain. SKU master is the system of record for HTS / origin / ECCN.
3. Duty exposure from ACE extracts or broker files using valuation + tariff book rates — not only the duty column the broker typed.
4. HTS validation against the **edition in force on the entry date**.
5. Origin / FTA claims tested against evidence (declaration / COO), not just the SPI flag.
6. Restricted-party **results ingest** (no live screening APIs).
7. Corporate policy vs local control plans, with gaps.
8. Regulations in force and upcoming.
9. Exception queue (owned, due-dated) for every automated fail.
10. Audit trail and source-file retention (default entry date + 5 years).
11. Visual **program overview** (home) plus KPI dashboards for Legal, Operations, Board, Finance. Click any overview tile or KPI card to open the source queue or master.

Missing source data produces an explicit **insufficient-data** state. Values are labeled **estimated vs taken-from-file** and **ACE vs broker**. Export fields (ECCN, license, AES ITN) live on the same Product / Document / Line objects; export filing screens are Phase 2.

## Data model

Jurisdiction-aware. **US is seeded**. EU / UK / CA exist as empty jurisdictions with the same schema — no fake TARIC / UKGT data.

| Object | Role |
| --- | --- |
| Company, Site, Broker | Org grain. Every entry, policy, plan, and KPI rolls up here. |
| Product (SKU) | System of record: HTS + edition, origin, ECCN, programs, valuation notes, review, supporting docs. |
| Document | Type, upload\|url, broker, hash, retained-until, parse warnings, extract, accept/reject. |
| ColumnMap | Persisted per broker + file type. |
| Entry / Line | Shared ACE and broker shape. Lines copy SKU and may diverge. |
| HtsRecord | Versioned tariff book: rates, chapter notes, valid\|invalid\|replaced. |
| ValuationCheck | complete\|incomplete, missing elements, estimated dutiable value. |
| OriginCheck | qualified\|not\|unknown from evidence, not a legal ROO engine. |
| ScreeningResult | Ingested list result. No live list calls. |
| Policy / Clause / ControlPlan / Control / Gap | Alignment and exceptions. |
| Regulation | active\|upcoming\|repealed. |
| Exception | Deduped on type + entity + open. Close requires a reason. |
| AuditEvent | Append-only. |
| KpiSnapshot | Computed, never invented. |

## KPI formulas (last 90 days unless noted)

If the denominator is 0, the UI shows **insufficient data** (not 0% or 100%).

### Legal

- **Alignment score** = mapped controls that are aligned / policy clauses requiring a control
- **Open policy gaps** = count status ≠ aligned
- **HTS exception rate** = exceptions of `invalid_hts` or `hts_divergence` / entry lines
- **Screening hit count** = open `screening_hit` + potential
- **Upcoming regs for review** = regulations `status=upcoming` with effective date ≤ 180 days

### Operations

- **Document completeness** = entries with source file retained AND no `qty_uom_missing` / entries
- **HTS fail rate** = lines with invalid/replaced HTS / lines
- **ACE vs broker discrepancy rate** = lines matched on entry+HTS+value where duty or HTS differs / matched lines
- **Exception SLA** = exceptions closed on or before due date / exceptions due in period
- **Top exception types** = count by type, open

### Board

**Program health (0–100).** Components only if that component has data; weights renormalize.

- Classification quality 20% = 100 × (1 − HTS fail rate)
- Valuation completeness 15% = complete lines / lines
- Origin/FTA evidence 15% = FTA claims with evidence + non-claim lines with origin / lines
- Screening coverage 15% = entries meeting 30-day IOR+supplier screen / entries
- Policy alignment 15% = alignment score × 100
- Exception hygiene 10% = 100 if no overdue open exceptions, else 100 × (1 − overdue open / open)
- Recordkeeping 10% = entries with retained source file / entries

Also: residual duty exposure $, material upcoming regs (top 5), audit readiness (open gaps or exceptions aged > 90 days), incidents (types tagged incident; seed starts at 0 unless a hit is tagged).

### Finance

- Duty paid vs estimated vs exposure (three numbers, same period)
- Duty by HTS / origin / month
- Rate-mismatch cash impact = sum \|file duty − book duty\|
- Preference savings = general-rate duty − special-rate duty, only where SPI present AND evidence ≠ missing
- ACE vs broker duty delta on matched entries

Hover the **ƒ** on each metric for the formula.

## Seed

`npm run db:setup` creates:

- 1 US importer (Meridian Industrial Goods, IOR 98-123456700)
- 2 sites (Los Angeles DC, Newark Fulfillment)
- 2 brokers (Pacific Customs Brokers, Atlantic Trade Services)
- ≥10 SKUs, ≥5 entries with lines (ACE + broker overlap with HTS and duty mismatches)
- Screening mix (clear + hit + potential + coverage gaps)
- 1 policy + 1 control plan with ≥2 deliberate gaps
- ≥8 regulations (active + upcoming)
- Exceptions generated from rules
- KPI snapshots for all four dashboards

Re-uploading `samples/broker_entries.csv` recalculates duty, HTS flags, and opens exceptions.

## Phase 2 backlog (not built)

- Live CBP ACE / ABI login
- Live denied-party APIs (OFAC, Entity List, etc.)
- Liquidation, protest, CF-28/29
- ACE reconciliation
- Drawback
- FTZ / bonded warehouse
- PGA hold workflows
- CROSS / binding rulings search
- CTPAT / AEO program management
- Training records
- Internal audit / CAPA module
- Quota / TRQ
- CBAM / EUDR / other ESG-trade
- Multi-currency FX engine
- Export license determination / AES filing
- Full legal rules of origin engines
- Multi-user auth / SSO
- Docker / prod deploy

## Disclaimer

TradeComply is a program management tool. It is not legal advice and is not a substitute for a licensed customs broker.
