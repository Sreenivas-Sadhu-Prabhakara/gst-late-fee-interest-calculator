/* GST late fee + interest — pure logic, no DOM, no network.
   Dates are "YYYY-MM-DD" strings worked on UTC day numbers, so a time zone never moves a date.
   Money is integer paise; interest uses BigInt so no binary float touches a rupee.
   Works as a browser global (GSTCALC) and a CommonJS module (node --test). */
(function (root) {
  "use strict";

  var R = (typeof module === "object" && module.exports) ? require("./rules.js") : root.GST_RULES;
  var DAY_MS = 86400000;
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // ---------- dates ----------
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, m) { return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
  function pad(n) { return String(n).padStart(2, "0"); }
  function iso(y, m, d) { return y + "-" + pad(m) + "-" + pad(d); }
  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s == null ? "" : s).trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 2017 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
    return { y: y, m: mo, d: d };
  }
  function dayNum(s) { var p = parseISO(s); return p ? Math.round(Date.UTC(p.y, p.m - 1, p.d) / DAY_MS) : null; }
  function daysBetween(a, b) { return dayNum(b) - dayNum(a); }
  // Same calendar date n years later; 29 Feb falls back to 28 Feb.
  function addYears(s, n) { var p = parseISO(s); return iso(p.y + n, p.m, Math.min(p.d, daysInMonth(p.y + n, p.m))); }
  function fmtDate(s) { var p = parseISO(s); return p ? p.d + " " + MONTHS[p.m - 1] + " " + p.y : "—"; }
  function todayISO(date) { var d = date || new Date(); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); }

  // ---------- money ----------
  // Rupees text -> integer paise. Blank -> {blank:true}. A comma is accepted only as a well-formed
  // thousands separator (Indian 1,00,000 or international 100,000); anything else is refused with a reason.
  function parseRupees(s) {
    var raw = String(s == null ? "" : s);
    var t = raw.replace(/^\s*(₹|rs\.?|inr)\s*/i, "").replace(/\s+/g, "");
    if (t === "") return { blank: true };
    var m = /^(\d[\d,]*)(?:\.(\d{1,2}))?$/.exec(t);
    if (!m) {
      if (/^-/.test(t)) return { error: "“" + raw.trim() + "” is negative; enter an amount of zero or more" };
      if (/\.\d{3,}$/.test(t)) return { error: "“" + raw.trim() + "” has more than two decimal places (paise)" };
      return { error: "“" + raw.trim() + "” is not an amount in rupees, like 1,25,000 or 125000.50" };
    }
    var whole = m[1];
    if (whole.indexOf(",") >= 0 && !/^\d{1,3}(,\d{3})+$/.test(whole) && !/^\d{1,2}(,\d{2})*,\d{3}$/.test(whole)) {
      return { error: "“" + raw.trim() + "”: the commas are not in thousands groups (write 1,00,000 or 100,000; use a point for paise)" };
    }
    whole = whole.replace(/,/g, "");
    if (whole.length > 13) return { error: "“" + raw.trim() + "” is too large for this tool" };
    var paise = Number(whole) * 100 + Number(((m[2] || "") + "00").slice(0, 2));
    return { paise: paise };
  }
  function group(n) { // Indian grouping of a non-negative integer string
    var s = String(n);
    if (s.length <= 3) return s;
    var last = s.slice(-3), rest = s.slice(0, -3);
    return rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last;
  }
  function fmtINR(paise, keepPaise) {
    var neg = paise < 0, p = Math.abs(paise), r = Math.floor(p / 100), f = p % 100;
    var s = "₹" + group(r) + ((keepPaise || f) ? "." + pad(f) : "");
    return neg ? "−" + s : s;
  }
  // a*b/c rounded half up, for non-negative BigInts.
  function mulDivHalfUp(a, b, c) { return (a * b * 2n + c) / (2n * c); }
  // Section 170: to the nearest rupee, 50 paise and above go up.
  function round170(paise) { return Math.floor((paise + 50) / 100) * 100; }

  // ---------- periods ----------
  // Month value "2026-11"; quarter value = its first month "2026-10"; year value = FY start "2025" (FY 2025-26).
  function periodInfo(kind, value) {
    var v = String(value || "");
    if (kind === "year") {
      if (!/^\d{4}$/.test(v)) return null;
      var y = +v;
      return { label: "FY " + y + "-" + pad((y + 1) % 100), start: iso(y, 4, 1), end: iso(y + 1, 3, 31), fyStart: y };
    }
    var m = /^(\d{4})-(\d{2})$/.exec(v);
    if (!m) return null;
    var yy = +m[1], mm = +m[2];
    if (mm < 1 || mm > 12 || (kind === "quarter" && (mm - 1) % 3 !== 0)) return null;
    var em = kind === "quarter" ? mm + 2 : mm;
    return {
      label: kind === "quarter" ? MONTHS[mm - 1] + "–" + MONTHS[em - 1] + " " + yy : MONTHS[mm - 1] + " " + yy,
      start: iso(yy, mm, 1), end: iso(yy, em, daysInMonth(yy, em)), y: yy, m: mm, endMonth: em
    };
  }
  // Options for the period list, newest first, up to the period that contains `today`.
  function periodOptions(kind, today) {
    var p = parseISO(today), out = [], i;
    if (kind === "year") {
      var fy = p.m >= 4 ? p.y : p.y - 1;
      for (i = fy; i >= fy - 5; i--) out.push({ value: String(i), label: periodInfo("year", String(i)).label });
      return out;
    }
    var step = kind === "quarter" ? 3 : 1, count = kind === "quarter" ? 17 : 49;
    var t = p.y * 12 + (p.m - 1);
    if (step === 3) t -= (p.m - 1) % 3;
    for (i = 0; i < count; i++, t -= step) {
      var v = Math.floor(t / 12) + "-" + pad((t % 12) + 1);
      out.push({ value: v, label: periodInfo(kind, v).label });
    }
    return out;
  }
  // An own property only, so a name like "toString" or "__proto__" is never read as a return type.
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined; }
  function fyLabel(fy) { return "FY " + fy + "-" + pad((fy + 1) % 100); }
  // Start year of the financial year whose turnover sets the fee: the year before the period's year
  // for the GSTR-3B / GSTR-1 caps, the period's own year for GSTR-9. null where turnover plays no part.
  function turnoverYear(retKey, periodValue) {
    var ret = own(R.RETURNS, retKey), p = ret && periodInfo(ret.period, periodValue);
    if (!p || (ret.fee.basis !== "preceding" && ret.fee.basis !== "relevant")) return null;
    var fy = ret.period === "year" ? p.fyStart : (p.m >= 4 ? p.y : p.y - 1);
    return ret.fee.basis === "preceding" ? fy - 1 : fy;
  }
  function stateDay(state) {
    if (R.STATES_22.indexOf(state) >= 0) return 22;
    if (R.STATES_24.indexOf(state) >= 0) return 24;
    return null;
  }
  // Statutory due date. Never moved for a Sunday or holiday: only a notified extension moves it.
  function dueDate(retKey, periodValue, state) {
    var ret = own(R.RETURNS, retKey);
    var p = ret && periodInfo(ret.period, periodValue);
    if (!p) return null;
    var d = ret.due;
    if (d.kind === "dec31") return iso(p.fyStart + 1, 12, 31);
    if (d.kind === "gstr4") return p.fyStart >= d.juneFromFyStart ? iso(p.fyStart + 1, 6, 30) : iso(p.fyStart + 1, 4, 30);
    var day = d.kind === "quarterByState" ? stateDay(state) : d.day;
    if (!day) return null;
    var em = p.endMonth === 12 ? 1 : p.endMonth + 1, ey = p.endMonth === 12 ? p.y + 1 : p.y;
    return iso(ey, em, day);
  }

  // ---------- late fee ----------
  function bandFor(bands, turnoverPaise) {
    for (var i = 0; i < bands.length; i++) if (bands[i].upTo === null || turnoverPaise <= bands[i].upTo) return bands[i];
    return bands[bands.length - 1];
  }
  // Returns the fee per Act and in total, with the rule that set it. days > 0.
  function lateFee(retKey, days, opts) {
    var ret = R.RETURNS[retKey], f = ret.fee, out = { days: days, sources: [] };
    if (retKey === "gstr9") {
      var agg = opts.aggTurnoverPaise;
      if (agg <= f.optionalUpTo) {
        out.perAct = 0; out.total = 0; out.optional = true; out.sources.push(f.optionalSource);
        out.why = "Aggregate turnover of " + fmtINR(agg) + " is not above Rs 2 crore, so GSTR-9 is optional for this year and no late fee is worked out.";
        return out;
      }
      var b9 = bandFor(f.bands, agg);
      var capPaise = Number(mulDivHalfUp(BigInt(opts.stateTurnoverPaise), BigInt(b9.capBp), 10000n));
      var byDays9 = days * b9.daily * 100;
      out.dailyPerAct = b9.daily; out.capPerAct = capPaise; out.capBinding = byDays9 > capPaise;
      out.exactPerAct = Math.min(byDays9, capPaise);
      out.perAct = round170(out.exactPerAct);
      out.band = b9.label; out.sources.push(b9.source, "s47");
      out.why = days + " days × Rs " + b9.daily * 2 + " a day (Rs " + b9.daily + " each Act, aggregate turnover " + b9.label + ")" +
        (out.capBinding ? ", capped at " + (b9.capBp / 100) * 2 + "% of turnover in the State (" + fmtINR(capPaise * 2, true) + ")" :
          "; the cap of " + (b9.capBp / 100) * 2 + "% of turnover in the State (" + fmtINR(capPaise * 2, true) + ") is not reached");
      out.total = out.perAct * 2;
      return out;
    }
    var nil = !!opts.nil, daily = nil ? f.nilDaily : f.daily, band = null, cap;
    if (nil) cap = f.nilCap;
    else { band = bandFor(f.bands, f.basis === "preceding" ? opts.prevTurnoverPaise : 0); cap = band.cap; }
    var byDays = days * daily;
    out.dailyPerAct = daily; out.capPerAct = cap * 100; out.capBinding = byDays > cap;
    out.exactPerAct = Math.min(byDays, cap) * 100; out.perAct = out.exactPerAct; out.total = out.perAct * 2;
    out.band = nil ? "nil return" : band.label;
    out.sources.push(f.dailySource, nil || !band.capSource ? f.capSource : band.capSource);
    out.why = days + " days × Rs " + daily * 2 + " a day (Rs " + daily + " CGST + Rs " + daily + " SGST" + (nil ? ", nil return" : "") + ")" +
      (out.capBinding ? ", capped at Rs " + group(cap * 2) + " (" + (nil ? "nil return" : "previous year's" + (opts.prevFy ? " (" + opts.prevFy + ")" : "") + " turnover " + band.label) + ")"
        : "; the cap of Rs " + group(cap * 2) + " (" + (nil ? "nil return" : "previous year's" + (opts.prevFy ? " (" + opts.prevFy + ")" : "") + " turnover " + band.label) + ") is not reached");
    return out;
  }

  // ---------- interest (GSTR-3B only) ----------
  var HEADS = [["igst", "IGST"], ["cgst", "CGST"], ["sgst", "SGST / UTGST"], ["cess", "Cess"]];
  function interest(heads, days, filedISO) {
    var I = R.INTEREST, proviso = filedISO >= I.ledgerProvisoFrom, rows = [], total = 0, exactTotal = 0;
    HEADS.forEach(function (h) {
      var x = heads[h[0]] || {}, cash = x.cash || 0, low = x.lowest || 0;
      var excluded = proviso ? Math.min(cash, low) : 0, base = cash - excluded;
      var exact = Number(mulDivHalfUp(BigInt(base), BigInt(I.ratePct * days), BigInt(100 * I.yearDays)));
      var payable = round170(exact);
      rows.push({ head: h[0], label: h[1], cash: cash, lowest: low, excluded: excluded, base: base, exact: exact, payable: payable, lowestIgnored: !proviso && low > 0 });
      total += payable; exactTotal += exact;
    });
    return { rows: rows, days: days, total: total, exactTotal: exactTotal, proviso: proviso };
  }

  // ---------- the whole calculation ----------
  // input: { ret, period, state, filed, today, nil (true/false/null), prevTurnover, aggTurnover, stateTurnover,
  //          extDue, extNote, heads: { igst:{cash,lowest}, ... } }  — amounts as typed text.
  function compute(input) {
    var errors = [], warnings = [], ret = own(R.RETURNS, input.ret);
    if (!ret) return { errors: ["Choose a return type."], warnings: warnings };
    var p = periodInfo(ret.period, input.period);
    if (!p) return { errors: ["Choose the period of the return."], warnings: warnings };
    if (ret.due.kind === "quarterByState" && !stateDay(input.state)) errors.push("Choose the State of your principal place of business: it sets the quarterly due date (22nd or 24th).");
    if (!input.filed) errors.push("Enter the date the return was or will be filed.");
    else if (!parseISO(input.filed)) errors.push("The filing date is not a real date.");
    if (ret.nilMeans && input.nil !== true && input.nil !== false) errors.push("Say whether this is a nil return: nil means " + ret.nilMeans + ".");

    function amount(text, name, required) {
      var r = parseRupees(text);
      if (r.error) { errors.push(name + ": " + r.error + "."); return null; }
      if (r.blank) { if (required) errors.push("Enter " + name + "."); return null; }
      return r.paise;
    }
    var prev = null, agg = null, st = null;
    var prevFy = ret.fee.basis === "preceding" ? fyLabel(turnoverYear(input.ret, input.period)) : "";
    if (ret.fee.basis === "preceding" && input.nil !== true) prev = amount(input.prevTurnover, "the aggregate turnover of the previous financial year, " + prevFy, true);
    if (input.ret === "gstr9") {
      agg = amount(input.aggTurnover, "the aggregate turnover of " + p.label, true);
      st = amount(input.stateTurnover, "the turnover in the State for " + p.label, agg !== null && agg > ret.fee.optionalUpTo);
    }
    var heads = {};
    if (ret.interest) HEADS.forEach(function (h) {
      var x = (input.heads || {})[h[0]] || {};
      heads[h[0]] = { cash: amount(x.cash, h[1] + " paid in cash", false) || 0, lowest: amount(x.lowest, "the lowest " + h[1] + " cash-ledger balance", false) || 0 };
    });
    if (ret.interest && input.nil === true && HEADS.some(function (h) { return heads[h[0]].cash > 0; })) {
      errors.push("A nil return has no tax to pay, but cash tax is entered. Either the return is not nil or the cash amounts belong to another period.");
    }

    var statutoryDue = dueDate(input.ret, input.period, input.state);
    var due = statutoryDue, extended = false;
    if (input.extDue) {
      if (!parseISO(input.extDue)) errors.push("The extended due date is not a real date.");
      else if (statutoryDue && input.extDue <= statutoryDue) errors.push("The extended due date must be after the normal due date (" + fmtDate(statutoryDue) + ").");
      else if (!String(input.extNote || "").trim()) errors.push("Enter the notification that extended the due date, or clear the extended date.");
      else { due = input.extDue; extended = true; }
    }
    if (errors.length) return { errors: errors, warnings: warnings };

    // Only the fee regime this tool holds: periods before it are refused, not priced under today's rule.
    var from = ret.feeFrom;
    if (p.start < from) return { errors: ["This tool holds the late-fee rules only for " + ret.form + " periods from " + fmtDate(from) + ". " + p.label + " was under earlier rules; work it out from the notifications of that time."], warnings: warnings };
    if (input.filed <= p.end) return { errors: ["The filing date (" + fmtDate(input.filed) + ") is not after the end of " + p.label + " (" + fmtDate(p.end) + "). A return is filed after its period ends."], warnings: warnings };

    var lastDay = addYears(due, R.BAR_YEARS);
    if (input.filed > lastDay) {
      return { errors: [p.label + " " + ret.form + " was due on " + fmtDate(due) + ". A return cannot be filed more than three years after its due date (the last day this tool allows is " + fmtDate(lastDay) + "), so there is no late fee to pay through the return. Take advice: the tax itself may still be demanded."], warnings: warnings, barred: true };
    }
    var days = daysBetween(due, input.filed);
    if (input.today && input.filed > input.today) warnings.push("The filing date is in the future, so this is a projection: each further day adds to the fee and interest.");
    if (daysBetween(input.filed, lastDay) <= 30) warnings.push("The three-year limit for filing this return ends around " + fmtDate(lastDay) + ". Check the date on the GST portal; after it the return cannot be filed at all.");
    if (input.ret === "gstr9" && st !== null && agg !== null && st > agg) warnings.push("Turnover in the State is more than the aggregate turnover. Check both figures: the cap is worked on the State turnover.");
    if (days > 0) warnings.push("Not applied: the late-fee waiver for businesses up to Rs 5 crore proposed by the GST Council in October 2026. It is in the CGST (Amendment) Bill 2026, introduced on 21 Dec 2026, and is not law.");

    var res = { ret: input.ret, form: ret.form, label: ret.label, period: p, statutoryDue: statutoryDue, due: due, extended: extended, extNote: extended ? String(input.extNote).trim() : "", filed: input.filed, lastDay: lastDay, days: Math.max(0, days), onTime: days <= 0, nil: input.nil };
    if (res.onTime) {
      res.fee = { perAct: 0, total: 0, why: "Filed on or before the due date: no late fee.", sources: ["s47"] };
      res.interest = ret.interest ? interest(heads, 0, input.filed) : null;
    } else {
      res.fee = lateFee(input.ret, days, { nil: input.nil, prevTurnoverPaise: prev, prevFy: prevFy, aggTurnoverPaise: agg, stateTurnoverPaise: st || 0 });
      res.interest = ret.interest ? interest(heads, days, input.filed) : null;
    }
    if (res.fee.exactPerAct && res.fee.exactPerAct !== res.fee.perAct) warnings.push("Late fee per Act " + fmtINR(res.fee.exactPerAct, true) + " is rounded to " + fmtINR(res.fee.perAct) + " under section 170.");
    if (res.interest) {
      res.interest.rows.forEach(function (r) {
        if (r.exact > 0 && r.payable === 0) warnings.push(r.label + " interest of " + fmtINR(r.exact, true) + " rounds to ₹0 under section 170 (less than 50 paise). It is not that no interest arose.");
        if (r.lowestIgnored) warnings.push("The " + r.label + " cash-ledger balance was not deducted: the rule 88B proviso that allows it starts on " + fmtDate(R.INTEREST.ledgerProvisoFrom) + " and this return was filed earlier.");
      });
      if (!res.onTime && res.interest.rows.every(function (r) { return r.cash === 0; }) && input.nil !== true) {
        warnings.push("No cash tax was entered, so interest is ₹0. Interest is charged only on tax paid from the cash ledger; if any tax was paid in cash, enter it by head.");
      }
    }
    res.totalPayable = res.fee.total + (res.interest ? res.interest.total : 0);
    return { errors: [], warnings: warnings, result: res };
  }

  var api = {
    parseISO: parseISO, daysBetween: daysBetween, addYears: addYears, fmtDate: fmtDate, todayISO: todayISO,
    parseRupees: parseRupees, fmtINR: fmtINR, round170: round170, mulDivHalfUp: mulDivHalfUp,
    periodInfo: periodInfo, periodOptions: periodOptions, stateDay: stateDay, dueDate: dueDate, turnoverYear: turnoverYear, fyLabel: fyLabel,
    lateFee: lateFee, interest: interest, compute: compute, HEADS: HEADS, RULES: R
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GSTCALC = api;
})(typeof self !== "undefined" ? self : this);
