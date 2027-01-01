#!/usr/bin/env node
/* AssetCheck smoke + logic tests. Run: node tests/smoke.test.js
   Extracts the pure core from index.html, exercises every workflow,
   independently decodes the generated QR matrices, and checks the
   HTML/UI wiring (script syntax, referenced element IDs, no external
   resources). Exits non-zero on any failure. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const htmlPath = path.join(__dirname, "..", "index.html");
const html = fs.readFileSync(htmlPath, "utf8");

let passed = 0, failed = 0;
const failures = [];
function ok(cond, label) {
  if (cond) { passed++; }
  else { failed++; failures.push(label); console.error("FAIL: " + label); }
}
function eq(actual, expected, label) {
  ok(actual === expected, label + " (expected " + JSON.stringify(expected) + ", got " + JSON.stringify(actual) + ")");
}

/* ---- Load core ---- */
const coreMatch = html.match(/<script id="assetcheck-core">([\s\S]*?)<\/script>/);
ok(!!coreMatch, "core script present in index.html");
eval(coreMatch[1]);
const C = globalThis.AssetCheckCore;
ok(!!C, "AssetCheckCore exported");

/* ---- Seed + dashboard + alerts (fixed clock) ---- */
const NOW = new Date(2026, 11, 29, 12, 0, 0);
let s = C.seedState(NOW);
eq(s.assets.length, 12, "seed has 12 fictional assets");
ok(s.assets.every(a => a.demo), "every seed asset flagged demo");
ok(s.assets.every(a => /fictional/i.test(a.notes)), "every seed asset labeled fictional in notes");
let dash = C.dashboard(s, NOW);
eq(dash.total, 12, "dashboard total");
eq(dash.checkedOut, 3, "dashboard checked out");
eq(dash.available, 8, "dashboard available");
eq(dash.maintenance, 1, "dashboard maintenance");
eq(dash.overdue, 1, "dashboard overdue (drill)");
const alertList = C.alerts(s, NOW);
eq(alertList.length, 6, "alerts: 1 overdue + 2 due-soon + 2 maintenance-overdue + 1 maintenance-soon");
eq(alertList[0].kind, "overdue", "critical alerts sort first");
ok(alertList.some(a => a.kind === "maintenance-overdue" && a.assetId === "AST-1003"), "ladder maintenance overdue alert");
ok(alertList.some(a => a.kind === "maintenance-soon" && a.assetId === "AST-1006"), "BP monitor maintenance-soon alert");
const overdue = C.overdueCheckouts(s, NOW);
eq(overdue.length, 1, "one overdue checkout");
eq(overdue[0].assetName, "Cordless drill driver", "overdue asset name resolved");
ok(overdue[0].hoursOverdue >= 24, "overdue hours computed");

/* ---- Add / validate / update / delete ---- */
let r = C.addAsset(s, { name: "", category: "Power tools" });
ok(!r.ok && r.errors.some(e => /Name is required/.test(e)), "add rejects missing name");
r = C.addAsset(s, { id: "AST-1001", name: "Duplicate" });
ok(!r.ok && r.errors.some(e => /already used/.test(e)), "add rejects duplicate ID");
r = C.addAsset(s, { id: "bad id!", name: "Bad" });
ok(!r.ok, "add rejects malformed ID");
r = C.addAsset(s, { name: "Angle grinder", category: "Power tools", serial: "SN-DEMO-0101",
  location: "Tool crib", maintenanceDue: "2027-03-01" });
ok(r.ok, "add succeeds");
eq(r.asset.id, "AST-1013", "auto ID continues sequence");
ok(r.warnings.some(w => /Serial/.test(w)), "duplicate serial warns but saves");
r = C.addAsset(s, { name: "Bad date", maintenanceDue: "03/01/2027" });
ok(!r.ok, "add rejects non-ISO maintenance date from form API");
r = C.updateAsset(s, "AST-1013", { location: "Van 2" });
ok(r.ok && r.changes.length === 1, "update records one change");
ok(C.auditFor(s, "AST-1013").some(e => e.type === "updated" && /Van 2/.test(e.detail)), "update written to audit");
r = C.updateAsset(s, "AST-1013", { id: "AST-9999" });
ok(!r.ok && /cannot change/.test(r.errors[0]), "asset ID is immutable (labels encode it)");
r = C.updateAsset(s, "AST-1001", { status: "available" });
ok(!r.ok && /checked out/.test(r.errors[0]), "cannot hand-set status while checked out");
r = C.updateAsset(s, "AST-1013", { status: "checked-out" });
ok(!r.ok && /Use Check out/.test(r.errors[0]), "cannot hand-set checked-out status");
r = C.deleteAsset(s, "AST-1001");
ok(!r.ok, "cannot delete a checked-out asset");
r = C.deleteAsset(s, "AST-1013");
ok(r.ok && !C.findAsset(s, "AST-1013"), "delete works for available asset");
ok(C.auditFor(s, "AST-1013").some(e => e.type === "deleted"), "deletion kept in audit history");

/* ---- Checkout / check-in flow ---- */
r = C.checkoutAsset(s, "AST-1003", { person: "", dueBack: new Date(NOW.getTime() + 864e5).toISOString() }, { at: NOW.toISOString() });
ok(!r.ok && r.errors.some(e => /Who is taking/.test(e)), "checkout requires a person");
r = C.checkoutAsset(s, "AST-1003", { person: "Lee", dueBack: new Date(NOW.getTime() - 36e5).toISOString() }, { at: NOW.toISOString() });
ok(!r.ok && r.errors.some(e => /after the check-out/.test(e)), "checkout rejects past due-back");
r = C.checkoutAsset(s, "AST-1001", { person: "Lee", dueBack: new Date(NOW.getTime() + 864e5).toISOString() }, { at: NOW.toISOString() });
ok(!r.ok && /cannot be checked out/.test(r.errors.join(" ")), "double checkout prevented");
r = C.checkoutAsset(s, "AST-1003", { person: "Lee Park", dueBack: new Date(NOW.getTime() + 2 * 864e5).toISOString(),
  condition: "fair", notes: "Gutter job" }, { at: NOW.toISOString() });
ok(r.ok, "checkout succeeds");
eq(C.findAsset(s, "AST-1003").status, "checked-out", "asset status flips to checked-out");
eq(C.activeCheckoutFor(s, "AST-1003").person, "Lee Park", "active checkout recorded");
r = C.checkinAsset(s, "AST-1002", {});
ok(!r.ok && /not checked out/.test(r.errors[0]), "check-in of available asset rejected");
const lateReturn = new Date(NOW.getTime() + 3 * 864e5).toISOString();
r = C.checkinAsset(s, "AST-1003", { condition: "needs-repair", destination: "maintenance",
  location: "Repair bench", notes: "Bent rung" }, { at: lateReturn });
ok(r.ok && r.late === true, "late check-in flagged late");
eq(C.findAsset(s, "AST-1003").status, "maintenance", "check-in can route to maintenance");
eq(C.findAsset(s, "AST-1003").location, "Repair bench", "return location recorded");
eq(C.findAsset(s, "AST-1003").condition, "needs-repair", "return condition recorded");
const audit1003 = C.auditFor(s, "AST-1003");
ok(audit1003.some(e => e.type === "checked-out") && audit1003.some(e => e.type === "checked-in" && /late/.test(e.detail)),
  "audit history covers out + late in");
ok(C.checkoutsFor(s, "AST-1002").length === 1 && C.checkoutsFor(s, "AST-1002")[0].returnedAt,
  "seed round-trip checkout history present");
ok(C.knownPeople(s).includes("Lee Park"), "known people includes new borrower");

/* ---- Search / filter / sort ---- */
eq(C.filterAssets(s, { query: "drill" }).length, 2, "search matches name substring");
eq(C.filterAssets(s, { query: "AST-1004" })[0].name, "Digital multimeter", "search by ID");
eq(C.filterAssets(s, { query: "sam rivera" }).length, 1, "search by current holder");
eq(C.filterAssets(s, { category: "Clinical equipment" }).length, 2, "filter by category");
eq(C.filterAssets(s, { status: "maintenance" }).length, 2, "filter by status (scrubber + ladder)");
eq(C.filterAssets(s, { location: "Front counter" }).length, 2, "filter by location");
eq(C.filterAssets(s, { query: "zzz-no-match" }).length, 0, "no-match search is empty, not an error");
const byMaint = C.filterAssets(s, { sort: "maintenance" });
ok(byMaint[0].maintenanceDue <= byMaint[1].maintenanceDue, "maintenance sort ascending");
eq(C.filterAssets(s, { sort: "id" })[0].id, "AST-1001", "ID sort");

/* ---- CSV export / import round-trip ---- */
const csv = C.assetsToCSV(s);
ok(csv.startsWith("id,name,category,serial,location,status,condition,maintenance_due,notes"), "assets CSV header");
let s2 = C.emptyState();
let imp = C.importAssetsCSV(s2, csv);
eq(imp.added, 12, "CSV round-trip adds all assets");
eq(imp.errors.length, 0, "CSV round-trip has no errors");
ok(imp.warnings.length >= 2, "checked-out rows imported as available with warnings");
eq(C.findAsset(s2, "AST-1001").status, "available", "imported checked-out normalized to available");
eq(C.findAsset(s2, "AST-1010").status, "maintenance", "maintenance status survives round-trip");

const tricky = 'id,name,category,serial,location,status,condition,maintenance_due,notes\r\n' +
  'AST-2001,"Saw, circular 7-1/4""",Power tools,SN-9,"Shop, bay 2",available,good,01/15/2027,"Line one\nLine two"\r\n' +
  ',No ID Widget,Other,,,available,good,,\r\n' +
  'AST-2002,,Other,,,available,good,,\r\n' +
  'AST-2003,Bad Date,Other,,,available,good,2027-13-40,\r\n';
imp = C.importAssetsCSV(s2, tricky);
eq(imp.added, 2, "tricky CSV: quoted + auto-ID rows added");
eq(imp.errors.length, 2, "tricky CSV: missing-name and bad-date rows reported");
eq(C.findAsset(s2, "AST-2001").name, 'Saw, circular 7-1/4"', "quoted commas/quotes parsed");
eq(C.findAsset(s2, "AST-2001").maintenanceDue, "2027-01-15", "MM/DD/YYYY date normalized");
ok(/Line one\nLine two/.test(C.findAsset(s2, "AST-2001").notes), "embedded newline in quoted field parsed");
imp = C.importAssetsCSV(s2, 'id,name\nAST-2001,"Renamed saw"\n');
eq(imp.updated, 1, "import upserts by ID");
eq(C.findAsset(s2, "AST-2001").name, "Renamed saw", "upsert applied");
imp = C.importAssetsCSV(s2, "foo,bar\n1,2\n");
ok(!imp.ok && /name/.test(imp.errors[0]), "import without name column rejected with guidance");
imp = C.importAssetsCSV(s2, 'id,name\nAST-9,"unterminated\n');
ok(!imp.ok && /unterminated/.test(imp.errors[0]), "unterminated quote rejected");
const coCsv = C.checkoutsToCSV(s);
ok(coCsv.includes("Demo: Sam Rivera") && coCsv.split("\r\n").length >= 6, "checkout history CSV has records");

/* ---- JSON backup shape / persistence round-trip ---- */
const restored = C.normalizeState(JSON.parse(JSON.stringify(s)));
eq(restored.assets.length, s.assets.length, "JSON round-trip preserves assets");
eq(restored.checkouts.length, s.checkouts.length, "JSON round-trip preserves checkouts");
eq(C.dashboard(restored, NOW).overdue, 1, "restored state still computes overdue");
ok(C.validateStateShape({ assets: [] }) !== "", "incomplete backup rejected");
ok(C.validateStateShape(JSON.parse(JSON.stringify(s))) === "", "real backup validates");
ok(html.includes('localStorage.setItem(STORAGE_KEY'), "UI persists to localStorage");
ok(html.includes('localStorage.getItem(STORAGE_KEY'), "UI restores from localStorage");

/* ---- Label codes ---- */
eq(C.qrPayloadForAsset({ id: "AST-1001" }, ""), "ASSETCHECK:AST-1001", "default QR payload");
eq(C.qrPayloadForAsset({ id: "AST-1001" }, "https://tools.example.com/ac/"),
  "https://tools.example.com/ac/#asset=AST-1001", "hosted QR payload URL");
eq(C.qrPayloadForAsset({ id: "AST-1001" }, "https://x.example/a/{id}"),
  "https://x.example/a/AST-1001", "{id} placeholder payload");
eq(C.parseAssetCode("ASSETCHECK:AST-1001"), "AST-1001", "parse ASSETCHECK code");
eq(C.parseAssetCode("https://tools.example.com/ac/#asset=AST-1008"), "AST-1008", "parse hosted URL code");
eq(C.parseAssetCode("  AST-1004 "), "AST-1004", "parse raw ID");
eq(C.parseAssetCode(""), "", "parse empty code");

/* ---- QR encoder: independent decode of the matrix ---- */
const GF_EXP = [], GF_LOG = [];
(function () { let x = 1; for (let i = 0; i < 255; i++) { GF_EXP[i] = x; GF_LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]; })();
const gfMul = (a, b) => (a && b) ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;
const MASK_FNS = [
  (r, c) => (r + c) % 2 === 0, r => r % 2 === 0, (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => (r * c) % 2 + (r * c) % 3 === 0,
  (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0,
  (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0];

function functionMap(size) {
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const mark = (x, y) => { if (x >= 0 && x < size && y >= 0 && y < size) fn[y][x] = true; };
  for (let i = 0; i < size; i++) { mark(6, i); mark(i, 6); }              // timing
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) mark(x, y);       // finder+separator TL
  for (let y = 0; y < 8; y++) for (let x = size - 8; x < size; x++) mark(x, y); // TR
  for (let y = size - 8; y < size; y++) for (let x = 0; x < 8; x++) mark(x, y); // BL
  const ac = size - 7; for (let y = ac - 2; y <= ac + 2; y++) for (let x = ac - 2; x <= ac + 2; x++) mark(x, y); // alignment
  for (let k = 0; k <= 5; k++) mark(8, k);
  mark(8, 7); mark(8, 8); mark(7, 8);
  for (let k = 9; k < 15; k++) mark(14 - k, 8);
  for (let k = 0; k < 8; k++) mark(size - 1 - k, 8);
  for (let k = 8; k < 15; k++) mark(8, size - 15 + k);
  mark(8, size - 8); // dark module
  return fn;
}
function decodeQr(q) {
  const size = q.size, m = q.modules, fn = functionMap(size);
  // format bits, first copy
  let bits = 0;
  const bitAt = (x, y, k) => { if (m[y][x]) bits |= (1 << k); };
  for (let k = 0; k <= 5; k++) bitAt(8, k, k);
  bitAt(8, 7, 6); bitAt(8, 8, 7); bitAt(7, 8, 8);
  for (let k = 9; k < 15; k++) bitAt(14 - k, 8, k);
  let bits2 = 0;
  const bitAt2 = (x, y, k) => { if (m[y][x]) bits2 |= (1 << k); };
  for (let k = 0; k < 8; k++) bitAt2(size - 1 - k, 8, k);
  for (let k = 8; k < 15; k++) bitAt2(8, size - 15 + k, k);
  const raw = bits ^ 0x5412;
  const data5 = raw >> 10, eccIndicator = data5 >> 3, mask = data5 & 7;
  // BCH check: raw must be divisible by generator 0x537
  let rem = raw;
  for (let i = 14; i >= 10; i--) if ((rem >> i) & 1) rem ^= (0x537 << (i - 10));
  // extract data bits in zigzag order, unmasking
  const stream = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!fn[y][x]) stream.push(m[y][x] !== MASK_FNS[mask](y, x) ? 1 : 0);
      }
    }
  }
  const rawCodewords = [];
  for (let i = 0; i + 8 <= stream.length; i += 8)
    rawCodewords.push(stream.slice(i, i + 8).reduce((v, b) => (v << 1) | b, 0));
  const remainderBits = stream.slice(rawCodewords.length * 8);
  // De-interleave blocks (V3-M: 1x(44+26); V5-M: 2x(43+24))
  const spec = size === 29 ? { blocks: 1, blockLen: 44, eccLen: 26 } : { blocks: 2, blockLen: 43, eccLen: 24 };
  const dataBlocks = Array.from({ length: spec.blocks }, () => []);
  const eccBlocks = Array.from({ length: spec.blocks }, () => []);
  let p = 0;
  for (let i = 0; i < spec.blockLen; i++) for (let b = 0; b < spec.blocks; b++) dataBlocks[b].push(rawCodewords[p++]);
  for (let i = 0; i < spec.eccLen; i++) for (let b = 0; b < spec.blocks; b++) eccBlocks[b].push(rawCodewords[p++]);
  const codewords = dataBlocks.flat();
  // parse byte-mode segment
  const bitStr = codewords.map(cw => cw.toString(2).padStart(8, "0")).join("");
  const mode = bitStr.slice(0, 4), len = parseInt(bitStr.slice(4, 12), 2);
  const bytes = [];
  for (let i = 0; i < len; i++) bytes.push(parseInt(bitStr.slice(12 + i * 8, 20 + i * 8), 2));
  // Reed-Solomon syndrome: codeword polynomial must vanish at alpha^0..alpha^25
  let syndromesZero = true;
  for (let b = 0; b < spec.blocks; b++) {
    const blockAll = dataBlocks[b].concat(eccBlocks[b]);
    for (let root = 0; root < spec.eccLen; root++) {
      let acc = 0;
      for (const cw of blockAll) acc = gfMul(acc, GF_EXP[root]) ^ cw;
      if (acc !== 0) syndromesZero = false;
    }
  }
  return { bits, bits2, eccIndicator, mask, bchRemainder: rem, codewords, rawCodewords, remainderBits,
    mode, len, text: Buffer.from(bytes).toString("utf8"), syndromesZero };
}

for (const payload of ["A", "ASSETCHECK:AST-1001", "https://tools.example.com/assetcheck/#asset=AST-1012",
    "x".repeat(42), "y".repeat(43), "z".repeat(84), "café-☕-AST-7"]) {
  const q = C.qrMatrix(payload);
  const expectV5 = Buffer.byteLength(payload, "utf8") > 42;
  eq(q.size, expectV5 ? 37 : 29, "QR size for " + JSON.stringify(payload.slice(0, 24)));
  eq(q.version, expectV5 ? 5 : 3, "QR version for " + JSON.stringify(payload.slice(0, 24)));
  const d = decodeQr(q);
  eq(d.text, payload, "QR round-trip decodes payload " + JSON.stringify(payload.slice(0, 24)));
  eq(d.mode, "0100", "QR byte mode indicator");
  eq(d.eccIndicator, 0, "QR format ECC indicator is M (00)");
  eq(d.mask, q.mask, "QR format mask matches applied mask");
  eq(d.bits, d.bits2, "both format-info copies agree");
  eq(d.bchRemainder, 0, "format info BCH check passes");
  eq(d.rawCodewords.length, expectV5 ? 134 : 70, "total codewords (V3: 44+26, V5: 86+48)");
  ok(d.syndromesZero, "Reed-Solomon syndromes all zero (valid ECC)");
  ok(d.remainderBits.length === 7 && d.remainderBits.every(b => b === 0), "7 zero remainder bits");
  // function patterns
  const m = q.modules;
  ok(m[0][0] && m[0][6] && !m[0][7] && m[6][0] && !m[7][0] && !m[7][7], "finder + separator TL");
  ok(m[0][q.size - 1] && m[0][q.size - 7] && !m[0][q.size - 8], "finder + separator TR");
  ok(m[q.size - 1][0] && m[q.size - 7][0] && !m[q.size - 8][0], "finder + separator BL");
  const ac = q.size - 7; ok(m[ac][ac] && m[ac - 2][ac - 2] && !m[ac - 1][ac - 1] && m[ac + 2][ac + 2], "alignment pattern");
  ok(m[6][8] && !m[6][9] && m[8][6] && !m[9][6], "timing patterns alternate");
  ok(m[q.size - 8][8] === true, "dark module set");
}
let threw = false;
try { C.qrMatrix("x".repeat(85)); } catch (e) { threw = /84/.test(e.message); }
ok(threw, "QR rejects payload over 84 bytes with guidance");
threw = false;
try { C.qrMatrix(""); } catch (e) { threw = true; }
ok(threw, "QR rejects empty payload");
const bars = C.barcodeBars("AST-1001");
ok(bars.length === 48 && bars.every(w => w >= 1 && w <= 3), "fallback visual bars deterministic shape");
ok(JSON.stringify(bars) === JSON.stringify(C.barcodeBars("AST-1001")), "fallback bars stable per ID");

/* ---- HTML / UI wiring ---- */
const uiMatch = html.match(/<script id="assetcheck-ui">([\s\S]*?)<\/script>/);
ok(!!uiMatch, "UI script present");
for (const [name, src] of [["core", coreMatch[1]], ["ui", uiMatch[1]]]) {
  let compiles = true;
  try { new vm.Script(src); } catch (e) { compiles = false; console.error(e); }
  ok(compiles, name + " script syntax-checks");
}
const referencedIds = new Set();
for (const m of uiMatch[1].matchAll(/\$\("([A-Za-z0-9_-]+)"\)/g)) referencedIds.add(m[1]);
ok(referencedIds.size >= 40, "UI references a substantial set of element IDs (" + referencedIds.size + ")");
for (const id of referencedIds)
  ok(html.includes('id="' + id + '"'), "element #" + id + " exists in HTML");
ok(!/<script[^>]+src=/.test(html) && !/<link[^>]+href=/.test(html) && !/<img[^>]+src="https?:/.test(html),
  "no external scripts/styles/images (opens from disk, offline)");
ok(/Demo data/.test(html) && /fictional/i.test(html), "demo data labeled in UI");
ok(html.includes("does not send email or text"), "alerts honestly labeled in-app only");
ok(html.includes("not scannable"), "fallback code honestly labeled not scannable");
for (const view of ["assets", "alerts", "labels", "data"])
  ok(html.includes('id="view-' + view + '"'), "view section present: " + view);
ok(html.includes("@media print") && html.includes("printing-labels"), "print label sheet CSS present");
ok(html.includes("BarcodeDetector"), "camera scanning wired with fallback");
ok(!/TODO|FIXME|lorem ipsum/i.test(html), "no TODO/lorem placeholders in app");

console.log("\nAssetCheck tests: " + passed + " passed, " + failed + " failed (" + (passed + failed) + " total)");
if (failed) { console.error("Failures:\n- " + failures.join("\n- ")); process.exit(1); }
