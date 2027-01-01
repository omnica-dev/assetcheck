# AssetCheck — pricing & pitch (OmniTrack)

> Honest status: AssetCheck is a newly built MVP. It has **no customers, no revenue, and
> no usage data yet**. Everything below about pricing and willingness-to-pay is a
> **hypothesis to test in pilots**, not a track record. Demo data in the app is fictional
> and labeled as such.

## The pain

Small crews and clinics lose track of shared equipment constantly:

- "Who has the rotary hammer?" — nobody knows; someone drives to the shop to check.
- Tools walk off between vans/jobs and are only missed when the next job needs them.
- Calibration/maintenance dates (multimeter, BP monitor, suction unit) live on a sticky
  note or in one person's head, and lapse quietly.
- Existing asset software is priced and built for warehouses/enterprises — barcode
  scanners, per-seat licensing, onboarding projects. A 6-person plumbing shop or a
  2-room clinic bounces off it.

AssetCheck's wedge: **print QR labels on paper, stick them on tools, done.** No scanner
hardware, no app install for the crew, no IT project.

## Who pays

| Segment | Example buyer | What they track |
|---|---|---|
| Trades (plumbing, electrical, HVAC, GC) | Owner / ops lead, 3–30 staff | Power tools, ladders, test gear across vans & jobs |
| Clinics / home-health agencies | Practice manager | BP monitors, suction units, tablets, loaner equipment |
| Small shops / rental counters | Shop owner | Loaner tools, demo units, shared equipment |

The buyer is the person who gets the "where is it?" phone calls and pays to replace
missing tools. One location = one registry (one shop, one clinic, one yard).

## Offer & pricing hypothesis

- **Front door — 14-day free pilot, done-for-you setup.** We import their tool list
  (CSV), print the first label sheet with them, and check out the first five tools
  together. Zero hardware, zero card up front. The pilot is the sales call: if the
  overdue list catches one missing tool in two weeks, the value is proven in their data,
  not in a pitch deck.
- **Recurring — $49/month per location** (hypothesis). Flat per location, not per seat,
  because the crew checking tools in/out shouldn't be a pricing decision. Includes the
  hosted registry, label printing, alerts, CSV/backup export, and setup help.
- **Expansion** is per additional location (second shop/van yard/clinic) at the same
  rate — matches how these businesses actually grow.
- **Cross-sell front door:** businesses without a web presence can start with Omnica's
  published landing-page/site services and add AssetCheck once they're a client;
  AssetCheck pilots are equally a front door into care plans and other OmniTrack tools.

Why $49: it's below the cost of replacing one decent cordless tool per year, trivially
justifiable if it prevents a single loss or a couple of wasted trips a month, and high
enough to be real recurring revenue per location. This needs pilot validation — the
first 3–5 pilots should explicitly test price acceptance at $49 vs. a lower anchor.

## 30-second pitch

> "You know the drill — literally. Nobody knows who has it. AssetCheck puts a printed QR
> label on every tool. Your crew scans it with their phone when they take it and when it
> comes back. You get one screen: what's out, who has it, what's overdue, and what's due
> for maintenance. No scanners to buy, no app for the crew to install. We set up your
> first label sheet free and you try it for 14 days — if it doesn't catch something in
> two weeks, don't pay us."

## Honest limits (say these out loud in a pilot)

- **This build is local-first, single-browser.** Data lives in one browser's storage;
  two devices don't sync yet. For a pilot, run it on the shop counter tablet/computer
  (that's also where labels get printed) — and export backups. Multi-user hosted sync is
  roadmap item #1 and the thing the $49/month ultimately pays for.
- **Alerts are in-app only** in this build — no email/text nudges yet. The overdue list
  is accurate; someone has to open it.
- **Camera scanning depends on the browser** (`BarcodeDetector`, Chromium-based).
  Everywhere else: phone camera app reads the code, or type the asset ID. Labels always
  print the human-readable ID for exactly this reason.
- **Not a compliance system.** No HIPAA claims, no sterile-processing or regulated-device
  tracking claims, no depreciation/accounting. It's an equipment log.
- **QR payload limit 84 characters** — plenty for hosted URLs, but very long URLs fall
  back to a labeled non-scannable visual code rather than a broken QR.

## Roadmap (in pilot-feedback order)

1. **Hosted multi-user version** — accounts, per-location registry, phone + counter
   tablet in sync, role permissions (admin vs. crew check-in/out). The existing JSON
   state shape is the migration seed.
2. **Notifications** — email/text overdue nudges to the holder and a morning digest to
   the owner.
3. **Reservations & kits** — book the thermal camera for Thursday; check out a "job kit"
   (drill + ladder + meter) in one scan.
4. **Maintenance work orders** — completing maintenance resets the due date and logs
   cost/vendor; recurring intervals per category.
5. **Label stock templates** — Avery-style sheet layouts, weatherproof label guidance.
6. **Reports** — utilization, loss/damage rate by person/category, CSV/API export to
   accounting tools.
7. **OmniTrack siblings** — vehicle/equipment location check-ins, delivery proof —
   same label + scan pattern, sold as add-ons per location.

## Pilot success criteria (what would prove the hypothesis)

- A pilot location labels ≥80% of shared tools within the 14 days.
- At least one overdue/missing item is caught by the alerts view.
- Owner opens the dashboard unprompted at least weekly after setup.
- Owner accepts $49/month/location at pilot end without a discount fight.

If pilots fail these, the fix is positioning/onboarding first, price second — don't
discount a product nobody has adopted yet.
