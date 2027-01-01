# AssetCheck — architecture notes

## Shape of the build

One dependency-free file, `index.html`, split into three layers:

1. **Markup + CSS** — semantic sections for the four views (Assets, Alerts, QR labels,
   Data & settings), native `<dialog>` elements for add/edit, check-out, check-in,
   detail/history, and camera scanning. CSS custom properties with a
   `prefers-color-scheme: dark` variant, responsive layout, and a print stylesheet that
   isolates the label sheet (`body.printing-labels`).
2. **Core logic** (`<script id="assetcheck-core">`) — pure, DOM-free functions exposed as
   `AssetCheckCore`. All business rules live here: validation, checkout/check-in state
   transitions, overdue/alert computation, search/filter, CSV parse/serialize/import,
   label-code encode/parse, the QR encoder, demo seeding, and backup shape validation.
   Because it's DOM-free, `tests/smoke.test.js` extracts and unit-tests it directly in Node.
3. **UI layer** (`<script id="assetcheck-ui">`) — state load/save, rendering (escaped
   template strings), event delegation (`data-action` / `data-label-toggle`), dialogs,
   toasts, file download/import, camera scanning, and `#asset=ID` deep-link handling.
   The UI never mutates state except through core functions, so validation can't be
   bypassed by a rendering path.

No external requests of any kind: no CDN, fonts, analytics, or images. It runs from
`file://`, any static host, or a USB stick.

## Data model

```jsonc
state = {
  version: 1,
  settings: { orgName, labelBaseUrl },
  assets:    [{ id, name, category, serial, location, status, condition,
                maintenanceDue /* YYYY-MM-DD */, notes, demo?, createdAt, updatedAt }],
  checkouts: [{ id, assetId, person, checkedOutAt, dueBack, returnedAt,
                conditionOut, conditionIn, notesOut, notesIn }],
  audit:     [{ id, assetId, assetName, type, actor, detail, at }],
  seq:       { asset, checkout, audit }
}
```

Rules enforced in core (not just UI):

- Asset IDs are unique (case-insensitive), 2–32 chars, and **immutable** — printed labels
  encode them.
- `checked-out` status can only be entered via `checkoutAsset` (records who/when/due)
  and only left via `checkinAsset`; hand-edits and CSV imports that try are rejected or
  normalized with a warning.
- An asset with an active checkout cannot be deleted or status-edited.
- Due-back must be after check-out; return time cannot precede check-out.
- Duplicate serial numbers produce a warning, not a hard block (legit duplicates exist;
  silent duplicates don't get saved either).

## Persistence

- `localStorage` key `assetcheck.v1`, saved on every mutation, restored on load with
  shape validation (`validateStateShape` + `normalizeState`); corrupt/absent data falls
  back to the labeled fictional demo seed.
- Portability is a feature, not an afterthought: assets CSV, checkout-history CSV, and a
  full JSON backup/restore. CSV import upserts by ID, tolerates quoted commas/newlines,
  `MM/DD/YYYY` dates, and header aliases, and reports per-line errors/warnings.
- Known limit: one browser profile = one registry. See migration path below.

## QR encoder (self-contained, no vendored code)

Written for this product against ISO/IEC 18004; no third-party QR library is included,
so there is no third-party license to track.

- **ECC level M, byte mode**, auto-selecting:
  - **Version 3** (29×29) for payloads ≤ 42 bytes: 44 data + 26 ECC codewords, 1 block.
  - **Version 5** (37×37) for payloads ≤ 84 bytes: 86 data + 2×24 ECC codewords,
    2 interleaved blocks — enough for a hosted label URL.
- Reed–Solomon over GF(256) with primitive polynomial `0x11d`, generator roots
  α⁰…αⁿ⁻¹; mask chosen from all 8 patterns by penalty score (runs, 2×2 blocks,
  dark-module proportion); format information with BCH(15,5) and the standard XOR mask;
  7 remainder bits (both versions).
- Payloads: `ASSETCHECK:<id>` by default, or `<labelBaseUrl>/#asset=<id>`
  (`{id}` placeholder supported). Over 84 bytes → the label shows a deterministic
  visual bar pattern **labeled "not scannable"** plus fix instructions, instead of
  emitting a broken code.
- Verified by an independent decoder in the test suite: format-info BCH check, both
  format copies agree, unmasking, zigzag extraction, block de-interleaving, byte-mode
  payload parse, Reed–Solomon syndrome = 0 for every block, and function-pattern checks
  (finders/separators, alignment, timing, dark module) across payload sizes including
  the 42/43-byte version boundary and 84-byte maximum.

## Scanning

Three entry paths, in order of magic: `#asset=ID` deep link (hosted labels),
in-app camera via `BarcodeDetector` where available (Chromium-based browsers; stream
tracks are stopped on close/detect), and manual code entry accepting `ASSETCHECK:ID`,
a hosted URL, or a bare ID (`parseAssetCode`).

## Security / privacy posture

- No network calls, no credentials, no secrets in the codebase (verified by scan at
  delivery). All user data is rendered through an HTML escaper.
- Data never leaves the device in this build. That is a privacy feature and a sync
  limitation; both are stated in the UI/docs rather than hidden.
- Not a compliance product: no HIPAA/regulated-device claims anywhere.

## Migration path to hosted multi-user

The core is deliberately transport-agnostic: every mutation is a pure function over the
JSON state shape above. A hosted version can lift `AssetCheckCore` server-side (or keep
it client-side against an API) with tables mirroring `assets` / `checkouts` / `audit`,
add auth + per-location tenancy, and import existing local registries via the JSON
backup format — pilot data carries over instead of being thrown away.

## Testing

`node tests/smoke.test.js` — 305 assertions at delivery, covering core workflows,
CSV/JSON round-trips and malformed input, QR encode→independent-decode, script syntax,
UI element-ID wiring (every `$(id)` the UI references exists in the markup), and the
no-external-resources guarantee. No headless-browser visual pass was available in the
build environment; that's the one manual check before a live demo.
