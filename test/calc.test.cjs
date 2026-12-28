"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../assets/calc.js");

const CR = "1,00,00,000"; // one crore in rupees, Indian grouping
const base3b = (over) => Object.assign({
  ret: "gstr3b_m", period: "2026-10", filed: "2026-12-29", today: "2026-12-29", nil: false,
  prevTurnover: "1,20,00,000", heads: {}
}, over);
const ok = (input) => { const r = C.compute(input); assert.deepEqual(r.errors, []); return r.result; };
const errs = (input) => C.compute(input).errors.join(" | ");

// ---- Risk 1: the day count and the due date ----
test("due dates follow the rules and never move for a weekend", () => {
  assert.equal(C.dueDate("gstr3b_m", "2026-10"), "2026-11-20");
  assert.equal(C.dueDate("gstr3b_m", "2026-12"), "2027-01-20");
  assert.equal(C.dueDate("gstr1_m", "2026-11"), "2026-12-11");
  assert.equal(C.dueDate("gstr1_q", "2026-07"), "2026-10-13");
  assert.equal(C.dueDate("gstr3b_q", "2026-07", "Maharashtra"), "2026-10-22");
  assert.equal(C.dueDate("gstr3b_q", "2026-07", "Delhi"), "2026-10-24");
  assert.equal(C.dueDate("gstr3b_q", "2026-10", "Kerala"), "2027-01-22");
  assert.equal(C.dueDate("gstr3b_q", "2026-07", ""), null);
  assert.equal(C.dueDate("gstr4", "2023"), "2024-04-30"); // FY 2023-24: 30 April
  assert.equal(C.dueDate("gstr4", "2024"), "2025-06-30"); // FY 2024-25 onwards: 30 June
  assert.equal(C.dueDate("gstr9", "2025"), "2026-12-31");
  // 20 Sep 2026 is a Sunday: the due date stays the 20th.
  assert.equal(C.dueDate("gstr3b_m", "2026-08"), "2026-09-20");
  assert.equal(C.dueDate("gstr3b_q", "2026-08", "Delhi"), null, "a quarter starts in Apr/Jul/Oct/Jan");
});

test("filed on the due date costs nothing; the day after is one day late", () => {
  const onDue = ok(base3b({ filed: "2026-11-20" }));
  assert.equal(onDue.onTime, true);
  assert.equal(onDue.fee.total, 0);
  const next = ok(base3b({ filed: "2026-11-21" }));
  assert.equal(next.days, 1);
  assert.equal(next.fee.total, 5000); // Rs 50
  // leap year: due 20 Feb 2024, filed 1 Mar 2024 = 21..29 Feb (9) + 1 Mar = 10 days
  assert.equal(ok(base3b({ period: "2024-01", filed: "2024-03-01", today: "2024-03-01" })).days, 10);
});

test("a notified extension moves the due date only with its notification named", () => {
  assert.match(errs(base3b({ extDue: "2026-11-30" })), /notification that extended/);
  assert.match(errs(base3b({ extDue: "2026-11-15", extNote: "x" })), /must be after the normal due date/);
  const r = ok(base3b({ extDue: "2026-11-30", extNote: "Notification 99/2026-CT" }));
  assert.equal(r.days, 29); // 1..29 Dec
  assert.equal(r.extended, true);
  assert.equal(r.statutoryDue, "2026-11-20");
});

// ---- Risk 2: the wrong cap, band or nil treatment ----
test("worked example: GSTR-3B Oct 2026 filed 29 Dec 2026, 39 days", () => {
  // Due 20 Nov 2026. Days 21-30 Nov (10) + 1-29 Dec (29) = 39. Fee 39 x 50 = 1,950 (cap 2,000 not reached).
  // CGST: (45,000 - 5,000) x 18% x 39/365 = 769.315 -> 769.32 -> Rs 769. SGST the same.
  // IGST: 1,20,000 x 18% x 39/365 = 2,307.945 -> 2,307.95 -> Rs 2,308.
  const r = ok(base3b({ heads: { igst: { cash: "1,20,000" }, cgst: { cash: "45,000", lowest: "5,000" }, sgst: { cash: "45000", lowest: "5000" } } }));
  assert.equal(r.days, 39);
  assert.equal(r.fee.perAct, 97500);
  assert.equal(r.fee.total, 195000);
  assert.equal(r.fee.capBinding, false);
  const by = Object.fromEntries(r.interest.rows.map((x) => [x.head, x]));
  assert.equal(by.cgst.base, 4000000);
  assert.equal(by.cgst.exact, 76932);
  assert.equal(by.cgst.payable, 76900);
  assert.equal(by.igst.exact, 230795);
  assert.equal(by.igst.payable, 230800);
  assert.equal(r.interest.total, 384600);
  assert.equal(r.totalPayable, 579600);
});

test("GSTR-3B / GSTR-1 caps at the exact turnover limits", () => {
  // Jun 2026, due 20 Jul 2026, filed 28 Oct 2026: 11 + 31 + 30 + 28 = 100 days -> Rs 5,000 before any cap.
  const at = (t, ret) => ok(base3b({ ret: ret || "gstr3b_m", period: "2026-06", filed: "2026-10-28", prevTurnover: t })).fee;
  assert.equal(at("1,50,00,000").days, 100);
  assert.equal(at("1,50,00,000").total, 200000); // exactly Rs 1.5 crore is "up to": cap Rs 2,000
  assert.equal(at("1,50,00,000").capBinding, true);
  assert.equal(at("15000000.01").total, 500000); // one paisa above: cap Rs 5,000, fee Rs 5,000
  assert.equal(at("5,00,00,000").total, 500000);
  assert.equal(at("1,50,00,000", "gstr1_m").total, 200000);
  // Jan 2025, due 20 Feb 2025, filed 17 Dec 2025: 8 + 275 + 17 = 300 days -> 15,000; above 5 crore cap 10,000.
  const big = ok(base3b({ period: "2025-01", filed: "2025-12-17", today: "2025-12-17", prevTurnover: "6,00,00,000" })).fee;
  assert.equal(big.days, 300);
  assert.equal(big.total, 1000000);
  assert.equal(big.perAct, 500000);
});

test("nil return: Rs 20 a day, at most Rs 500, and nil cannot carry cash tax", () => {
  assert.equal(ok(base3b({ nil: true, period: "2026-10", filed: "2026-12-10" })).fee.total, 40000); // 20 days x 20
  assert.equal(ok(base3b({ nil: true, filed: "2026-12-29" })).fee.total, 50000); // 39 x 20 = 780 -> cap 500
  assert.match(errs(base3b({ nil: true, heads: { cgst: { cash: "100" } } })), /nil return has no tax/);
  assert.match(errs(base3b({ nil: null })), /nil return/);
  // GSTR-1 nil means no outward supplies; the question names that.
  assert.match(errs(base3b({ ret: "gstr1_m", nil: undefined })), /no outward supplies/);
});

test("GSTR-4: cap Rs 2,000 (Rs 500 nil) whatever the turnover", () => {
  // FY 2024-25 due 30 Jun 2025, filed 30 Sep 2025: 31 + 31 + 30 = 92 days -> 4,600 -> cap 2,000.
  const g = (nil) => ok({ ret: "gstr4", period: "2024", filed: "2025-09-30", today: "2026-12-29", nil }).fee;
  assert.equal(g(false).days, 92);
  assert.equal(g(false).total, 200000);
  assert.equal(g(true).total, 50000);
  const r = ok({ ret: "gstr4", period: "2024", filed: "2025-09-30", nil: false });
  assert.equal(r.interest, null); // no tax is paid with GSTR-4
});

test("GSTR-9: optional up to Rs 2 crore, bands by that year's turnover, cap on State turnover", () => {
  const g9 = (agg, st, filed) => ok({ ret: "gstr9", period: "2024", filed: filed || "2026-03-31", aggTurnover: agg, stateTurnover: st });
  const opt = g9("2,00,00,000", "");
  assert.equal(opt.fee.optional, true);
  assert.equal(opt.fee.total, 0);
  assert.match(opt.fee.why, /optional/);
  // Due 31 Dec 2025, filed 31 Mar 2026 = 90 days.
  let f = g9("2,00,00,000.01", "2,50,00,000").fee; // just above 2 crore: Rs 25/Act/day
  assert.equal(f.days, 90);
  assert.equal(f.total, 450000); // 90 x 50; cap 0.04% of 2.5 cr = 10,000 not reached
  f = g9("3,00,00,000", "1,00,00,000").fee; // cap 0.02% x 1 crore = 2,000 per Act
  assert.equal(f.capBinding, true);
  assert.equal(f.total, 400000);
  f = g9("5,00,00,000", "5,00,00,000").fee; // exactly 5 crore: still the Rs 25 band
  assert.equal(f.dailyPerAct, 25);
  f = g9("20,00,00,000", "20,00,00,000").fee; // exactly 20 crore: Rs 50 band
  assert.equal(f.dailyPerAct, 50);
  assert.equal(f.total, 900000);
  f = g9("25,00,00,000", "25,00,00,000").fee; // above 20 crore: Rs 100 per Act, cap 0.25%
  assert.equal(f.dailyPerAct, 100);
  assert.equal(f.total, 1800000);
  assert.match(errs({ ret: "gstr9", period: "2024", filed: "2026-03-31", aggTurnover: "3,00,00,000" }), /turnover in the State/);
});

// ---- Risk 3: interest on the wrong base ----
test("interest only on cash, less cash already in the ledger since the due date", () => {
  const i = C.interest({ cgst: { cash: 1000000, lowest: 1500000 }, sgst: { cash: 1000000, lowest: 0 } }, 30, "2026-12-29");
  const by = Object.fromEntries(i.rows.map((x) => [x.head, x]));
  assert.equal(by.cgst.excluded, 1000000); // never more than the cash debited
  assert.equal(by.cgst.base, 0);
  assert.equal(by.cgst.payable, 0);
  // 10,000 x 18% x 30/365 = 147.945 -> 147.95 -> 148
  assert.equal(by.sgst.exact, 14795);
  assert.equal(by.sgst.payable, 14800);
});

test("the rule 88B ledger proviso applies only to returns filed from 10 Jul 2024", () => {
  // Apr 2024 due 20 May 2024. Filed 30 Jun 2024 (41 days): no deduction: 10,000 x 18% x 41/365 = 202.19.
  const before = C.compute(base3b({ period: "2024-04", filed: "2024-06-30", today: "2024-06-30", heads: { cgst: { cash: "10000", lowest: "10000" } } }));
  const row = before.result.interest.rows.find((x) => x.head === "cgst");
  assert.equal(row.exact, 20219);
  assert.ok(before.warnings.some((w) => /not deducted/.test(w)));
  const after = ok(base3b({ period: "2024-04", filed: "2024-07-10", today: "2024-07-10", heads: { cgst: { cash: "10000", lowest: "10000" } } }));
  assert.equal(after.interest.total, 0);
});

test("no cash entered on a late return says why interest is zero", () => {
  const r = C.compute(base3b({}));
  assert.equal(r.result.interest.total, 0);
  assert.ok(r.warnings.some((w) => /No cash tax was entered/.test(w)));
});

// ---- Risk 4: money precision, rounding and typed numbers ----
test("amounts: strict thousands grouping, paise, refusals that say what was typed", () => {
  assert.equal(C.parseRupees("1,00,000").paise, 10000000);
  assert.equal(C.parseRupees("100,000").paise, 10000000);
  assert.equal(C.parseRupees("12,34,56,789.5").paise, 12345678950);
  assert.equal(C.parseRupees("1,234,567").paise, 123456700);
  assert.equal(C.parseRupees("₹ 0.07").paise, 7);
  assert.equal(C.parseRupees("Rs 250").paise, 25000);
  assert.equal(C.parseRupees("  ").blank, true);
  for (const bad of ["1,5", "1,00,00", "80,50", "1250,50", "10,00"]) assert.match(C.parseRupees(bad).error, /thousands groups/, bad);
  assert.match(C.parseRupees("-5").error, /negative/);
  assert.match(C.parseRupees("1.005").error, /two decimal/);
  assert.match(C.parseRupees("1e5").error, /not an amount/);
  assert.match(errs(base3b({ prevTurnover: "1,5" })), /previous financial year, FY 2025-26: “1,5”/);
});

test("section 170 rounding, and interest that rounds to nothing is named", () => {
  assert.equal(C.round170(14749), 14700);
  assert.equal(C.round170(14750), 14800);
  // Rs 10 cash, 39 days: 10 x 18% x 39/365 = 0.19 -> Rs 0, with a warning that it arose.
  const r = C.compute(base3b({ heads: { cgst: { cash: "10" } } }));
  assert.equal(r.result.interest.rows.find((x) => x.head === "cgst").exact, 19);
  assert.equal(r.result.interest.total, 0);
  assert.ok(r.warnings.some((w) => /rounds to ₹0 under section 170/.test(w)));
  // GSTR-9 cap with paise: 0.02% of 1,23,45,678.90 = 2,469.1357.. -> 2,469.14 -> Rs 2,469 per Act.
  const g = C.compute({ ret: "gstr9", period: "2024", filed: "2026-04-30", aggTurnover: "3,00,00,000", stateTurnover: "1,23,45,678.90" });
  assert.equal(g.result.fee.days, 120);
  assert.equal(g.result.fee.exactPerAct, 246914);
  assert.equal(g.result.fee.total, 493800);
  assert.ok(g.warnings.some((w) => /rounded to ₹2,469 under section 170/.test(w)));
  assert.equal(C.fmtINR(1234567890), "₹1,23,45,678.90");
});

test("interest on large sums is exact (BigInt), no float drift", () => {
  // Rs 500 crore cash, 1000 days: 5e11 paise x 18 x 1000 / 36500 = 246,575,342,465.75 -> ...466 paise
  const i = C.interest({ igst: { cash: 50000000000000 / 100 } }, 1000, "2026-12-29");
  assert.equal(i.rows[0].exact, 246575342466);
});

// ---- Risk 5: a fee for a return that cannot be filed, or under rules this tool does not hold ----
test("three years after the due date the return is refused, not priced", () => {
  // Jan 2024 due 20 Feb 2024: last day 20 Feb 2027.
  const last = C.compute(base3b({ period: "2024-01", filed: "2027-02-20" }));
  assert.deepEqual(last.errors, []);
  assert.ok(last.warnings.some((w) => /three-year limit/.test(w)));
  assert.ok(last.warnings.some((w) => /projection/.test(w)));
  const over = C.compute(base3b({ period: "2024-01", filed: "2027-02-21" }));
  assert.equal(over.barred, true);
  assert.equal(over.result, undefined);
  assert.match(over.errors[0], /cannot be filed more than three years/);
});

test("periods before the fee rule this tool holds are refused", () => {
  assert.match(errs(base3b({ period: "2021-05", filed: "2022-01-01", today: "2022-01-01" })), /only for GSTR-3B periods from 1 Jun 2021/);
  assert.match(errs({ ret: "gstr9", period: "2021", filed: "2023-02-01", aggTurnover: "3,00,00,000", stateTurnover: "1" }), /from 1 Apr 2022/);
});

test("the proposed Rs 5 crore waiver is never applied, and says so", () => {
  const r = C.compute(base3b({ prevTurnover: "50,00,000" }));
  assert.equal(r.result.fee.total, 195000);
  assert.ok(r.warnings.some((w) => /Not applied: the late-fee waiver/.test(w) && /not law/.test(w)));
});

// ---- Risk 6: a failure that reads as "nothing to pay" ----
test("missing or impossible input blocks the result instead of showing Rs 0", () => {
  assert.match(errs(base3b({ filed: "" })), /date the return was/);
  assert.match(errs(base3b({ filed: "2026-02-30" })), /not a real date/);
  assert.match(errs(base3b({ filed: "2026-10-31" })), /not after the end of Oct 2026/);
  assert.match(errs(base3b({ prevTurnover: "" })), /aggregate turnover of the previous/);
  assert.match(errs(base3b({ ret: "gstr3b_q", period: "2026-07", state: "" })), /State/);
  assert.match(errs(base3b({ period: "" })), /period/);
  assert.match(errs(base3b({ ret: "nope" })), /return type/);
});

test("period lists start at the current period and use explicit values", () => {
  const m = C.periodOptions("month", "2026-12-29");
  assert.equal(m[0].value, "2026-12");
  assert.equal(m[1].label, "Nov 2026");
  const q = C.periodOptions("quarter", "2026-12-29");
  assert.equal(q[0].value, "2026-10");
  assert.equal(q[0].label, "Oct–Dec 2026");
  assert.equal(q[1].value, "2026-07");
  const y = C.periodOptions("year", "2026-03-15");
  assert.equal(y[0].value, "2025");
  assert.equal(y[0].label, "FY 2025-26");
});

// ---- Review fixes (MSME-192 review, 29 Dec 2026) ----
test("review: the turnover year is named, so a figure for one year is not silently used for another", () => {
  assert.equal(C.turnoverYear("gstr3b_m", "2026-03"), 2024); // Mar 2026 is in FY 2025-26: cap from FY 2024-25
  assert.equal(C.turnoverYear("gstr3b_m", "2026-04"), 2025);
  assert.equal(C.turnoverYear("gstr3b_q", "2026-01"), 2024);
  assert.equal(C.turnoverYear("gstr1_m", "2026-11"), 2025);
  assert.equal(C.turnoverYear("gstr9", "2024"), 2024); // GSTR-9: that year's own turnover
  assert.equal(C.turnoverYear("gstr4", "2024"), null);
  assert.equal(C.fyLabel(2025), "FY 2025-26");
  assert.match(ok(base3b({})).fee.why, /previous year's \(FY 2025-26\) turnover up to Rs 1\.5 crore/);
  assert.match(errs(base3b({ period: "2026-03", filed: "2026-05-01", prevTurnover: "" })), /previous financial year, FY 2024-25/);
});

test("review: a return type that is an Object property name is refused, not crashed on", () => {
  for (const k of ["toString", "__proto__", "constructor", "hasOwnProperty"]) assert.match(errs(base3b({ ret: k })), /return type/, k);
  assert.equal(C.dueDate("constructor", "2026-10"), null);
  assert.equal(C.turnoverYear("toString", "2026-10"), null);
});

test("review: GSTR-4 FY 2021-22 is refused (waivers this tool does not hold); FY 2022-23 is priced", () => {
  // FY 2021-22 filed 25 Jun 2022 fell in the Notification 07/2022 waiver; filed in May 2023, in the 02/2023 amnesty.
  assert.match(errs({ ret: "gstr4", period: "2021", filed: "2022-06-25", nil: false }), /only for GSTR-4 periods from 1 Apr 2022/);
  assert.match(errs({ ret: "gstr4", period: "2021", filed: "2023-05-15", nil: false }), /earlier rules/);
  // FY 2022-23 due 30 Apr 2023, filed 15 May 2023: 15 days x Rs 50 = Rs 750.
  const r = ok({ ret: "gstr4", period: "2022", filed: "2023-05-15", nil: false });
  assert.equal(r.days, 15);
  assert.equal(r.fee.total, 75000);
  assert.equal(C.RULES.SOURCES.gstr4daily.url.indexOf("gstcouncil.gov.in"), 8);
});
