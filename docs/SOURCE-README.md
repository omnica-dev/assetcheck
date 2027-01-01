# AssetCheck — QR tool & asset checkout (OmniTrack)

AssetCheck is the first built **OmniTrack** product in Alonza's **Omnica** suite: a QR-label
tool/equipment checkout system for trades crews, clinics, and small shops. Print a label,
stick it on the tool, and anyone can see who has it, when it's due back, and what's overdue —
**no scanner hardware, no app install, no account needed** for this build.

> **Status:** MVP-functional local build, ready for polish and pilot demos.
> **Demo data:** the starter registry (12 tools, fictional people/locations) is clearly
> labeled "Demo" in the app. There are no real customers or usage numbers behind this yet.
> **Pricing is a hypothesis:** 14-day free pilot, then **$49/month per location**
> (see `docs/PRICING-AND-PITCH.md`).

## Run it

Open `index.html` in any modern browser — double-click it, or serve the folder:

```bash
# optional; opening the file directly works too
python3 -m http.server 8000
# then visit http://localhost:8000/
```

Everything (HTML, CSS, JS, QR encoder) is in that one file. There are no external
requests, so it works offline and from disk. Data persists in the browser's
`localStorage` on that device/browser profile.

**Hosted-label tip:** if you put `index.html` on a web server, set the *label base URL*
in **Data & settings** (e.g. `https://tools.example.com/assetcheck/`) before printing
labels. QR codes then encode a URL that opens AssetCheck straight to that asset.
Without it, codes encode `ASSETCHECK:AST-1001`-style text, which you type/paste into
the scan box (or scan in-app where the browser supports camera barcode detection).

## What works

- **Asset registry** — name, category, serial, home location, status
  (available / checked out / maintenance / lost / retired), condition, maintenance-due
  date, notes. Add/edit/delete with validation; asset IDs are immutable because printed
  labels encode them. Duplicate serials warn instead of silently saving.
- **Printable QR labels** — real QR codes generated in-browser by a self-contained
  encoder written for this product (ECC level M, byte mode, Version 3 up to 42 bytes /
  Version 5 up to 84 bytes, so hosted URLs fit). Select assets, print the sheet, cut
  along the dashed lines. If a payload ever exceeds 84 bytes, the label falls back to a
  visual code that is **explicitly labeled "not scannable"** with instructions to shorten
  the base URL — never a fake QR.
- **Check-out / check-in** — who, when, due back, condition out/in, notes, return
  location, optional route-to-maintenance on return. Double check-outs, past due dates,
  and status hand-edits that would bypass the flow are rejected with plain-language errors.
- **Overdue list + alerts view** — overdue returns, returns due within 24 hours, and
  maintenance due within 14 days (or overdue), sorted most-urgent first.
  *In-app only:* this local build sends no email/text notifications, and says so in the UI.
- **Maintenance-due dates** per asset, surfaced in the registry, detail view, and alerts.
- **Search & filter** — free text (name/ID/serial/location/current holder), category,
  status, location, and sorting (name/status/maintenance/location/ID). Empty states explain
  what to do next.
- **Audit history per asset** — created/updated/checked-out/checked-in/deleted entries
  with actor, timestamp, and change detail, plus full checkout history.
- **CSV export/import** — assets CSV (round-trips, quoted fields supported), checkout
  history CSV, and a downloadable import template. Import upserts by ID, accepts
  `MM/DD/YYYY` or `YYYY-MM-DD` maintenance dates, and reports per-line errors/warnings.
  Rows claiming "checked-out" import as available with a warning, because a real checkout
  must record who/when/due-back.
- **Full JSON backup/restore** — assets, checkouts, audit history, and settings.
- **Dashboard counts** — total, available, checked out, overdue, in maintenance, open alerts.
- **Scan entry** — type/paste a code, open a `#asset=AST-1001` link, or use the camera
  where the browser supports `BarcodeDetector` (Chromium-based browsers; elsewhere the app
  says so and points you to the phone camera app or manual entry).
- **Accessible, mobile-responsive UI** — labeled controls, focus states, dialogs,
  aria-live toasts, dark-mode support, print stylesheet for label sheets.

## 3-minute demo script

1. Open `index.html`. Point at the yellow **Demo data** banner — everything is fictional.
   Dashboard shows 12 assets, 3 checked out, **1 overdue**, open alerts.
2. **Alerts tab:** the cordless drill is overdue with "Demo: Sam Rivera"; the ladder's
   maintenance is overdue; the BP monitor's maintenance is due within days.
3. **Assets tab:** search `drill`, then search `Sam Rivera` (finds tools by current holder).
4. Click **Check in** on the overdue drill → condition "good", note "returned late, cleaned"
   → dashboard overdue drops to 0 and the audit history records the late return.
5. **Check out** the thermal camera to yourself, due tomorrow → it flips to checked out
   everywhere, with holder + due time shown in the registry.
6. **QR labels tab:** print-preview the sheet. Each label carries a real QR code + asset ID.
   Scan one with a phone camera to show the encoded `ASSETCHECK:AST-…` payload.
7. **Data & settings:** export the assets CSV and the JSON backup; show the CSV template.
   Then **Clear everything** and import the CSV back to prove the round-trip
   (or restore the JSON backup to get checkouts/audit back too).

## Data & privacy notes

- All data stays in the browser (`localStorage`, key `assetcheck.v1`). Nothing is sent
  anywhere; there is no server, account, or analytics in this build.
- That also means: **one browser = one registry.** Two phones won't see each other's
  checkouts until a hosted/multi-user version exists (see roadmap in the pitch doc).
  Export a JSON backup regularly; clearing browser site data erases the registry.
- Don't put regulated/clinical records in it. It's an equipment log, not a medical
  record system, and makes no HIPAA or compliance claims.

## Tests

```bash
node tests/smoke.test.js
```

305 assertions, all passing at delivery: seed/dashboard/alerts math, CRUD validation,
checkout/check-in rules, search/filter, CSV round-trip + malformed-input handling,
JSON backup validation, label-code parsing, an **independent QR decoder** in the test
(format-info BCH, unmasking, zigzag extraction, block de-interleaving, byte-mode parse,
Reed–Solomon syndrome check, finder/alignment/timing/dark-module checks), script syntax
checks, UI element-ID wiring, and a no-external-resources check.
Note: no headless-browser visual pass was run in the build environment; open the file
once in a browser before a live demo.

## Files

| File | Purpose |
|---|---|
| `index.html` | The whole app (UI + core logic + QR encoder), dependency-free |
| `tests/smoke.test.js` | Node test suite (see above) |
| `docs/PRICING-AND-PITCH.md` | Who pays, pain, offer, hypothesis pricing, honest limits, roadmap |
| `docs/ARCHITECTURE.md` | Design, data model, QR encoder, storage, migration path |
