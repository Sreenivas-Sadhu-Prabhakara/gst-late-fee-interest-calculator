/* The ONE file of GST figures this tool uses. Every rate, cap and due date is here, with
   the notification it comes from. Change a figure here (and its source) if the law changes;
   calc.js holds no numbers of its own. Amounts are whole rupees PER ACT: the same amount is
   due under the CGST Act and again under the State (SGST) or UT (UTGST) Act.
   Checked against official text on 29 Dec 2026 unless a figure says otherwise. */
(function (root) {
  "use strict";

  var CBIC = "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/";
  var COUNCIL = "https://gstcouncil.gov.in/sites/default/files/2024-05/";

  var SOURCES = {
    s47: { name: "CGST Act, section 47 (late fee)", url: CBIC + "acts/2017_CGST_act/active/chapter9/section47_v1.00.html" },
    s50: { name: "CGST Act, section 50 (interest)", url: CBIC + "acts/2017_CGST_act/active/chapter10/section50_v1.00.html" },
    r88b: { name: "CGST Rules, rule 88B (manner of calculating interest)", url: CBIC + "rules/cgst_rules/active/chapter9/rule88b_v1.00.html" },
    s170: { name: "CGST Act, section 170 (rounding off)", url: CBIC + "acts/2017_CGST_act/active/chapter21/section170_v1.00.html" },
    n76_2018: { name: "Notification 76/2018-Central Tax, 31 Dec 2018 (GSTR-3B daily late fee)", url: COUNCIL + "notfctn-76-central-tax-english-2018.pdf" },
    n19_2021: { name: "Notification 19/2021-Central Tax, 1 Jun 2021 (GSTR-3B caps)", url: COUNCIL + "notfctn-19-central-tax-english-2021.pdf" },
    n4_2018: { name: "Notification 4/2018-Central Tax, 23 Jan 2018 (GSTR-1 daily late fee)", url: COUNCIL + "notification-4-2018-central_tax-english.pdf" },
    n20_2021: { name: "Notification 20/2021-Central Tax, 1 Jun 2021 (GSTR-1 caps)", url: COUNCIL + "notfctn-20-central-tax-english-2021.pdf" },
    n21_2021: { name: "Notification 21/2021-Central Tax, 1 Jun 2021 (GSTR-4 caps, amends 73/2017)", url: COUNCIL + "notfctn-21-central-tax-english-2021.pdf" },
    gstr4daily: { name: "Notification 73/2017-Central Tax, 29 Dec 2017 (GSTR-4 daily late fee)", url: COUNCIL + "notfctn-73-central-tax-english.pdf" },
    n7_2023: { name: "Notification 07/2023-Central Tax, 31 Mar 2023 (GSTR-9 fee from FY 2022-23)", url: COUNCIL + "07_eng.pdf" },
    gstr9opt: { name: "GSTR-9 optional up to Rs 2 crore aggregate turnover (secondary source)", url: "https://www.aaptaxlaw.com/gst-online/gstr-9-gstr-9c-annual-return-due-date-fy-2025-26-late-fee.html" },
    n83_2020: { name: "Notification 83/2020-Central Tax, 10 Nov 2020 (GSTR-1 due 11th / 13th)", url: COUNCIL + "notfctn-83-central-tax-english-2020.pdf" },
    r61: { name: "CGST Rules, rule 61 (GSTR-3B due 20th; quarterly 22nd/24th by State)", url: CBIC + "rules/cgst_rules/active/chapter8/rule61_v1.00.html" },
    r62: { name: "CGST Rules, rule 62 (GSTR-4 due 30 April; 30 June from FY 2024-25)", url: CBIC + "rules/cgst_rules/active/chapter8/rule62_v1.00.html" },
    gstr9due: { name: "GSTR-9 due 31 December after the year (rule 80; secondary source)", url: "https://www.smfgindiacredit.com/knowledge-center/gst-return-late-fees.aspx" },
    bar3y: { name: "GSTN advisory: returns cannot be filed after three years from the due date", url: "https://www.mahagst.gov.in/public/uploads/gstnadvisory/1768890686_379%20Advisory%20to%20file%20pending%20returns%20before%20expiry%20of%20three%20years.pdf" },
    bill2026: { name: "CGST (Amendment) Bill 2026, introduced 21 Dec 2026, not law", url: "https://prsindia.org/billtrack/the-central-goods-and-services-tax-amendment-bill-2026" }
  };

  // Turnover limits in paise. "up to" in the notifications includes the limit itself.
  var CR = 100000 * 100 * 100; // one crore rupees in paise
  var monthlyBands = [ // preceding-year aggregate turnover -> cap per Act (rupees)
    { upTo: 1.5 * CR, cap: 1000, label: "up to Rs 1.5 crore" },
    { upTo: 5 * CR, cap: 2500, label: "more than Rs 1.5 crore, up to Rs 5 crore" },
    { upTo: null, cap: 5000, label: "more than Rs 5 crore", capSource: "s47" }
  ];

  var RETURNS = {
    gstr3b_m: {
      feeFrom: "2021-06-01", // first period start the fee rule below covers
      label: "GSTR-3B (monthly)", form: "GSTR-3B", period: "month", interest: true,
      due: { kind: "nextMonthDay", day: 20, source: "r61" },
      nilMeans: "the total tax payable in the return is nil (tax set off from input tax credit is NOT nil)",
      fee: { daily: 25, nilDaily: 10, nilCap: 250, bands: monthlyBands, basis: "preceding", dailySource: "n76_2018", capSource: "n19_2021" }
    },
    gstr3b_q: {
      feeFrom: "2021-04-01", // first period start the fee rule below covers
      label: "GSTR-3B (quarterly, QRMP)", form: "GSTR-3B", period: "quarter", interest: true,
      due: { kind: "quarterByState", source: "r61" },
      nilMeans: "the total tax payable in the return is nil (tax set off from input tax credit is NOT nil)",
      fee: { daily: 25, nilDaily: 10, nilCap: 250, bands: monthlyBands, basis: "preceding", dailySource: "n76_2018", capSource: "n19_2021" }
    },
    gstr1_m: {
      feeFrom: "2021-06-01", // first period start the fee rule below covers
      label: "GSTR-1 (monthly)", form: "GSTR-1", period: "month", interest: false,
      due: { kind: "nextMonthDay", day: 11, source: "n83_2020" },
      nilMeans: "there were no outward supplies in the period",
      fee: { daily: 25, nilDaily: 10, nilCap: 250, bands: monthlyBands, basis: "preceding", dailySource: "n4_2018", capSource: "n20_2021" }
    },
    gstr1_q: {
      feeFrom: "2021-04-01", // first period start the fee rule below covers
      label: "GSTR-1 (quarterly, QRMP)", form: "GSTR-1", period: "quarter", interest: false,
      due: { kind: "nextMonthDay", day: 13, source: "n83_2020" },
      nilMeans: "there were no outward supplies in the quarter",
      fee: { daily: 25, nilDaily: 10, nilCap: 250, bands: monthlyBands, basis: "preceding", dailySource: "n4_2018", capSource: "n20_2021" }
    },
    gstr4: {
      // FY 2022-23 on. FY 2021-22 is refused: its fee was also waived for 1 May-30 Jun 2022 (Notification
      // 07/2022-CT, later amended) and capped for returns filed 1 Apr-31 Aug 2023 (02/2023-CT, 22/2023-CT).
      feeFrom: "2022-04-01", // first period start the fee rule below covers
      label: "GSTR-4 (annual, composition)", form: "GSTR-4", period: "year", interest: false,
      // FY 2024-25 onwards: 30 June; earlier years: 30 April (rule 62 and its proviso).
      due: { kind: "gstr4", source: "r62", juneFromFyStart: 2024 },
      nilMeans: "the total tax payable in the return is nil",
      fee: { daily: 25, nilDaily: 10, nilCap: 250, bands: [{ upTo: null, cap: 1000, label: "any turnover" }], basis: "none", dailySource: "gstr4daily", capSource: "n21_2021" }
    },
    gstr9: {
      feeFrom: "2022-04-01", // first period start the fee rule below covers
      label: "GSTR-9 (annual return)", form: "GSTR-9", period: "year", interest: false,
      due: { kind: "dec31", source: "gstr9due" },
      nilMeans: null,
      // Bands by aggregate turnover of THAT year; cap is basis points of turnover in the State, per Act.
      fee: { basis: "relevant", optionalUpTo: 2 * CR, optionalSource: "gstr9opt", bands: [
        { upTo: 5 * CR, daily: 25, capBp: 2, label: "up to Rs 5 crore", source: "n7_2023" },
        { upTo: 20 * CR, daily: 50, capBp: 2, label: "more than Rs 5 crore, up to Rs 20 crore", source: "n7_2023" },
        { upTo: null, daily: 100, capBp: 25, label: "more than Rs 20 crore", source: "s47" }
      ] }
    }
  };

  // Rule 61(1)(ii): quarterly GSTR-3B due day by principal place of business.
  var STATES_22 = ["Chhattisgarh", "Madhya Pradesh", "Gujarat", "Maharashtra", "Karnataka", "Goa", "Kerala", "Tamil Nadu", "Telangana", "Andhra Pradesh", "Daman and Diu and Dadra and Nagar Haveli", "Puducherry", "Andaman and Nicobar Islands", "Lakshadweep"];
  var STATES_24 = ["Himachal Pradesh", "Punjab", "Uttarakhand", "Haryana", "Rajasthan", "Uttar Pradesh", "Bihar", "Sikkim", "Arunachal Pradesh", "Nagaland", "Manipur", "Mizoram", "Tripura", "Meghalaya", "Assam", "West Bengal", "Jharkhand", "Odisha", "Jammu and Kashmir", "Ladakh", "Chandigarh", "Delhi"];

  var INTEREST = {
    ratePct: 18, yearDays: 365, source: "s50",
    // Rule 88B(1) proviso (Notification 12/2024-CT dated 10 Jul 2024): cash already in the ledger on the
    // due date and left there until debited is not charged. Applied to returns filed on or after this date.
    ledgerProvisoFrom: "2024-07-10"
  };

  var BAR_YEARS = 3; // returns more than three years past the due date cannot be filed

  var api = { SOURCES: SOURCES, RETURNS: RETURNS, STATES_22: STATES_22, STATES_24: STATES_24, INTEREST: INTEREST, BAR_YEARS: BAR_YEARS, CRORE_PAISE: CR, CHECKED: "29 Dec 2026" };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GST_RULES = api;
})(typeof self !== "undefined" ? self : this);
