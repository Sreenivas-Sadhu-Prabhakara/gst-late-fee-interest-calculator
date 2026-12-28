/* Page wiring: reads the form, calls GSTCALC.compute, draws the result. No numbers live here. */
(function () {
  "use strict";
  var C = window.GSTCALC, R = window.GST_RULES, KEY = "omsme-gst-late-fee-v1";
  var $ = function (id) { return document.getElementById(id); };
  var nil = null, clearedNote = "";
  // The financial year each turnover box was typed for, so a figure for one year never prices another.
  var typedFor = { prev: null, g9: null };

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") el.textContent = attrs[k];
      else if (k === "cls") el.className = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function srcLink(key) {
    var s = R.SOURCES[key];
    return s ? h("a", { href: s.url, rel: "noopener", text: s.name }) : h("span", { text: key });
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  // ---------- static parts ----------
  function buildStatic() {
    var st = $("state");
    [[22, R.STATES_22], [24, R.STATES_24]].forEach(function (g) {
      var og = h("optgroup", { label: "Quarterly GSTR-3B due on the " + g[0] + "th" });
      g[1].forEach(function (s) { og.appendChild(h("option", { value: s, text: s })); });
      st.appendChild(og);
    });
    var heads = $("heads");
    C.HEADS.forEach(function (hd) {
      heads.appendChild(h("fieldset", { cls: "head" }, [
        h("legend", { text: hd[1] }),
        h("div", { cls: "field" }, [
          h("label", { "for": "cash-" + hd[0], text: "Paid in cash" }),
          h("div", { cls: "inp has-pre" }, [h("span", { cls: "pre", text: "₹" }), h("input", { type: "text", id: "cash-" + hd[0], inputmode: "decimal", autocomplete: "off", placeholder: "0" })])
        ]),
        h("div", { cls: "field" }, [
          h("label", { "for": "low-" + hd[0], text: "Lowest cash balance, due date to filing" }),
          h("div", { cls: "inp has-pre" }, [h("span", { cls: "pre", text: "₹" }), h("input", { type: "text", id: "low-" + hd[0], inputmode: "decimal", autocomplete: "off", placeholder: "0" })])
        ])
      ]));
    });
    // Rules table, drawn from rules.js so the page and the arithmetic cannot disagree.
    var tb = document.querySelector("#rules-table tbody"), rows = [];
    var rs = R.RETURNS, I = R.INTEREST;
    var rupees = function (n) { return "₹" + Number(n).toLocaleString("en-IN"); };
    ["gstr3b_m", "gstr1_m", "gstr4"].forEach(function (k) {
      var f = rs[k].fee, form = rs[k].form;
      rows.push([form + " late fee per day", rupees(f.daily * 2) + " (" + rupees(f.nilDaily * 2) + " if nil)", f.dailySource]);
      rows.push([form + " cap, nil return", rupees(f.nilCap * 2), f.capSource]);
      f.bands.forEach(function (b) { rows.push([form + " cap, turnover " + b.label, rupees(b.cap * 2), b.capSource || f.capSource]); });
    });
    rows.push(["GSTR-9 fee", "none: optional up to ₹2 crore aggregate turnover", rs.gstr9.fee.optionalSource]);
    rs.gstr9.fee.bands.forEach(function (b) {
      rows.push(["GSTR-9 per day, turnover " + b.label, rupees(b.daily * 2) + ", cap " + (b.capBp * 2 / 100) + "% of turnover in the State", b.source]);
    });
    rows.push(["GSTR-3B monthly due", "20th of the next month", "r61"]);
    rows.push(["GSTR-3B quarterly due", "22nd or 24th of the month after the quarter, by State", "r61"]);
    rows.push(["GSTR-1 due", "11th of the next month; 13th after the quarter (QRMP)", "n83_2020"]);
    rows.push(["GSTR-4 due", "30 April after the year; 30 June from FY 2024-25", "r62"]);
    rows.push(["GSTR-9 due", "31 December after the year", "gstr9due"]);
    rows.push(["Interest", I.ratePct + "% a year on tax paid in cash, days late ÷ " + I.yearDays, "s50"]);
    rows.push(["Cash already in the ledger", "not charged, for returns filed from " + C.fmtDate(I.ledgerProvisoFrom) + " (Notification 12/2024-CT)", "r88b"]);
    rows.push(["Rounding", "to the nearest rupee, 50 paise and above up, per head", "s170"]);
    rows.push(["Oldest return that can be filed", R.BAR_YEARS + " years from its due date", "bar3y"]);
    rows.push(["Proposed waiver up to ₹5 crore", "not applied: not law", "bill2026"]);
    rows.forEach(function (r) {
      tb.appendChild(h("tr", {}, [h("td", { "data-label": "Figure", text: r[0] }), h("td", { "data-label": "Value", text: r[1] }), h("td", { "data-label": "Source" }, [srcLink(r[2])])]));
    });
    $("checked").textContent = "Figures checked against the sources on " + R.CHECKED + ". Where a source is marked secondary, the notification text itself was not opened: check it before relying on that figure. All figures live in assets/rules.js.";
  }

  // ---------- form state ----------
  function setNil(v) {
    nil = v;
    document.querySelectorAll("[data-nil]").forEach(function (b) { b.setAttribute("aria-pressed", String(String(v) === b.getAttribute("data-nil"))); });
  }
  function fillPeriods(keep) {
    var ret = R.RETURNS[$("ret").value], sel = $("period");
    clear(sel);
    sel.appendChild(h("option", { value: "", text: "Choose the period" }));
    C.periodOptions(ret.period, C.todayISO()).forEach(function (o) { sel.appendChild(h("option", { value: o.value, text: o.label })); });
    sel.value = keep || "";
    if (sel.value !== (keep || "")) sel.value = "";
  }
  function showFields() {
    var k = $("ret").value, ret = R.RETURNS[k];
    $("state-field").hidden = ret.due.kind !== "quarterByState";
    $("nil-field").hidden = !ret.nilMeans;
    $("nil-means").textContent = ret.nilMeans ? "Nil means " + ret.nilMeans + "." : "";
    $("prev-field").hidden = ret.fee.basis !== "preceding" || nil === true;
    $("g9-fields").hidden = k !== "gstr9";
    $("heads-block").hidden = !ret.interest || nil === true;
    var fy = C.turnoverYear(k, $("period").value), fyText = fy === null ? "" : " (" + C.fyLabel(fy) + ")";
    $("prev-fy").textContent = ret.fee.basis === "preceding" ? fyText : "";
    $("agg-fy").textContent = $("state-fy").textContent = k === "gstr9" ? fyText : "";
  }
  // When the period moves to another financial year, clear the turnover typed for the old one.
  function checkTurnoverYear() {
    var k = $("ret").value, fy = C.turnoverYear(k, $("period").value), slot = k === "gstr9" ? "g9" : "prev";
    if (fy === null) return "";
    var ids = slot === "g9" ? ["aggTurnover", "stateTurnover"] : ["prevTurnover"], was = typedFor[slot];
    typedFor[slot] = fy;
    if (was === null || was === fy || !ids.some(function (id) { return $(id).value; })) return "";
    ids.forEach(function (id) { $(id).value = ""; });
    return " Cleared the turnover: it was entered for " + C.fyLabel(was) + ", and this period needs " + C.fyLabel(fy) + ".";
  }
  function clearDependent(why) {
    var had = $("extDue").value || $("extNote").value || C.HEADS.some(function (hd) { return $("cash-" + hd[0]).value || $("low-" + hd[0]).value; });
    $("extDue").value = ""; $("extNote").value = "";
    C.HEADS.forEach(function (hd) { $("cash-" + hd[0]).value = ""; $("low-" + hd[0]).value = ""; });
    clearedNote = had ? "Cleared the cash amounts and any extended due date: they belonged to the " + why + " you changed." : "";
  }

  function read() {
    var heads = {};
    C.HEADS.forEach(function (hd) { heads[hd[0]] = { cash: $("cash-" + hd[0]).value, lowest: $("low-" + hd[0]).value }; });
    return {
      ret: $("ret").value, period: $("period").value, state: $("state").value, nil: nil, filed: $("filed").value,
      prevTurnover: $("prevTurnover").value, aggTurnover: $("aggTurnover").value, stateTurnover: $("stateTurnover").value,
      extDue: $("extDue").value, extNote: $("extNote").value, heads: heads
    };
  }
  function save(input) { try { localStorage.setItem(KEY, JSON.stringify(input)); } catch (e) { /* private mode: nothing kept */ } }
  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { s = null; }
    if (!s || !Object.prototype.hasOwnProperty.call(R.RETURNS, s.ret)) return;
    $("ret").value = s.ret;
    fillPeriods(s.period);
    ["state", "filed", "prevTurnover", "aggTurnover", "stateTurnover", "extDue", "extNote"].forEach(function (k) { if (typeof s[k] === "string") $(k).value = s[k]; });
    if (s.extDue || s.extNote) $("ext").open = true;
    C.HEADS.forEach(function (hd) { var x = (s.heads || {})[hd[0]] || {}; $("cash-" + hd[0]).value = x.cash || ""; $("low-" + hd[0]).value = x.lowest || ""; });
    setNil(s.nil === true || s.nil === false ? s.nil : null);
  }

  // ---------- result ----------
  function row(label, value, cls) { return h("tr", cls ? { cls: cls } : {}, [h("td", { text: label }), h("td", { cls: "num", text: value })]); }
  function render() {
    var input = read(); save(input);
    input.today = C.todayISO(); // taken now, not when the page was opened
    var out = C.compute(input), box = $("result"), errBox = $("errors");
    clear(box); clear(errBox);
    if (clearedNote) errBox.appendChild(h("span", { cls: "info", text: clearedNote + " " }));
    if (out.errors.length) {
      out.errors.forEach(function (e) { errBox.appendChild(h("span", { cls: "err", text: e + " " })); });
      box.appendChild(h("p", { cls: out.barred ? "barred" : "empty", text: out.barred ? out.errors[0] : "No figure yet: " + out.errors[0] }));
      return;
    }
    var r = out.result, F = C.fmtINR;
    box.appendChild(h("div", { cls: "result-primary" }, [
      h("div", { cls: "k", text: "Total to pay, rounded to the rupee" }),
      h("div", { cls: "v", text: F(r.totalPayable) }),
      h("div", { cls: "sub", text: r.onTime ? "Filed on time: no late fee and no interest." :
        "Late fee " + F(r.fee.total) + (r.interest ? " + interest " + F(r.interest.total) : "") + " · " + r.days + " day" + (r.days === 1 ? "" : "s") + " late" })
    ]));
    box.appendChild(h("dl", { cls: "facts" }, [
      h("dt", { text: "Return" }), h("dd", { text: r.label + ", " + r.period.label + (r.nil === true ? ", nil" : "") }),
      h("dt", { text: "Due date" }), h("dd", { text: C.fmtDate(r.due) + (r.extended ? " (extended from " + C.fmtDate(r.statutoryDue) + " by " + r.extNote + ")" : "") }),
      h("dt", { text: "Filed" }), h("dd", { text: C.fmtDate(r.filed) }),
      h("dt", { text: "Days late" }), h("dd", { text: r.onTime ? "0" : r.days + " (" + C.fmtDate(nextDay(r.due)) + " to " + C.fmtDate(r.filed) + ")" }),
      h("dt", { text: "Last day it can be filed" }), h("dd", { text: C.fmtDate(r.lastDay) })
    ]));

    var fee = r.fee;
    box.appendChild(h("h3", { cls: "subh", text: "Late fee (section 47)" }));
    var ft = h("table", { cls: "breakdown" }, [h("tbody", {}, [
      row("CGST", F(fee.perAct)), row("SGST / UTGST", F(fee.perAct)), row("Late fee", F(fee.total), "total")
    ])]);
    box.appendChild(ft);
    box.appendChild(h("p", { cls: "why", text: fee.why }));

    if (r.interest) {
      var I = r.interest;
      box.appendChild(h("h3", { cls: "subh", text: "Interest (section 50, rule 88B)" }));
      var body = h("tbody");
      I.rows.forEach(function (x) {
        body.appendChild(h("tr", {}, [
          h("td", { "data-label": "Head", text: x.label }),
          h("td", { cls: "num", "data-label": "Cash paid", text: F(x.cash) }),
          h("td", { cls: "num", "data-label": "Left out", text: x.excluded ? "−" + F(x.excluded) : "—" }),
          h("td", { cls: "num", "data-label": "To the paisa", text: F(x.exact, true) }),
          h("td", { cls: "num", "data-label": "To pay", text: F(x.payable) })
        ]));
      });
      body.appendChild(h("tr", { cls: "total" }, [h("td", { "data-label": "", text: "Interest" }), h("td", { "data-label": "" }), h("td", { "data-label": "" }),
        h("td", { cls: "num", "data-label": "To the paisa", text: F(I.exactTotal, true) }), h("td", { cls: "num", "data-label": "To pay", text: F(I.total) })]));
      box.appendChild(h("div", { cls: "tablewrap", tabindex: "0", role: "region", "aria-label": "Interest by head" }, [
        h("table", { cls: "breakdown stack" }, [h("thead", {}, [h("tr", {}, ["Head", "Cash paid", "Left out", "To the paisa", "To pay"].map(function (t, i) { return h("th", { cls: i ? "num" : "", text: t }); }))]), body])
      ]));
      box.appendChild(h("p", { cls: "why", text: "Each head: (cash paid − left out) × " + R.INTEREST.ratePct + "% × " + I.days + " ÷ " + R.INTEREST.yearDays +
        ", rounded half up to the paisa, then to the rupee under section 170." + (I.proviso ? "" : " Cash already in the ledger is not left out for a return filed before " + C.fmtDate(R.INTEREST.ledgerProvisoFrom) + ".") }));
    } else {
      box.appendChild(h("p", { cls: "why", text: "No interest is worked out for " + r.form + ": no tax is paid with it. Interest on late tax is charged with the return or challan that pays the tax." }));
    }

    if (out.warnings.length) box.appendChild(h("ul", { cls: "note warnlist" }, out.warnings.map(function (w) { return h("li", { text: w }); })));
    var srcs = [R.RETURNS[r.ret].due.source, "bar3y"].concat(fee.sources || []).concat(r.interest ? ["s50", "r88b", "s170"] : ["s170"]);
    box.appendChild(h("p", { cls: "fine", text: "Rules used:" }));
    box.appendChild(h("ul", { cls: "srcs" }, srcs.filter(function (s, i) { return srcs.indexOf(s) === i; }).map(function (s) { return h("li", {}, [srcLink(s)]); })));
    box.appendChild(h("p", { cls: "fine", text: "Worked out on " + C.fmtDate(input.today) + " by the Open MSME GST late fee calculator. Check against the GST portal before paying." }));
  }
  function nextDay(d) { var p = C.parseISO(d), t = new Date(Date.UTC(p.y, p.m - 1, p.d + 1)); return t.toISOString().slice(0, 10); }

  // ---------- events ----------
  buildStatic();
  fillPeriods("");
  load();
  checkTurnoverYear();
  showFields();
  render();

  $("ret").addEventListener("change", function () { fillPeriods(""); setNil(null); clearDependent("return"); showFields(); render(); });
  $("period").addEventListener("change", function () {
    clearDependent("period");
    var t = checkTurnoverYear();
    if (t) clearedNote = ((clearedNote || "") + t).trim();
    showFields(); render();
  });
  document.querySelectorAll("[data-nil]").forEach(function (b) {
    b.addEventListener("click", function () { setNil(b.getAttribute("data-nil") === "true"); clearedNote = ""; showFields(); render(); });
  });
  $("today").addEventListener("click", function () { $("filed").value = C.todayISO(); clearedNote = ""; render(); });
  $("inputs").addEventListener("input", function (e) { if (e.target.id !== "period" && e.target.id !== "ret") { clearedNote = ""; render(); } });
  $("state").addEventListener("change", render);
  $("print").addEventListener("click", function () { window.print(); });
  $("reset").addEventListener("click", function () {
    if (!window.confirm("Clear every entry on this page?")) return;
    try { localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ }
    $("ret").value = "gstr3b_m"; fillPeriods("");
    ["state", "filed", "prevTurnover", "aggTurnover", "stateTurnover"].forEach(function (k) { $(k).value = ""; });
    clearDependent("page"); clearedNote = ""; typedFor = { prev: null, g9: null }; setNil(null); showFields(); render();
  });
})();
