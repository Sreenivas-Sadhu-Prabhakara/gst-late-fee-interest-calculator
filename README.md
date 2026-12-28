# GST late fee & interest calculator

Choose the GST return and its period, enter the filing date and the tax paid in cash, and get
the **late fee** under CGST Act section 47, per day and capped, and the **18% interest** under
section 50 and rule 88B, to the paisa. It also gives the rupee amount to pay under section 170,
with the rule behind each figure. Part of **Open MSME**, free and open-source tools for micro and
small businesses in India and the Philippines.

## What it does

- Returns covered: GSTR-3B (monthly and quarterly/QRMP), GSTR-1 (monthly and quarterly), GSTR-4
  (annual, composition) and GSTR-9 (annual return).
- Works out the statutory due date. For quarterly GSTR-3B it uses the 22nd or 24th, by the State
  of your principal place of business. It does not move the due date for a Sunday or holiday; a
  notified extension can be entered, and the notification must be named.
- **Days late** = filing date − due date. Filing on the due date is day 0. The day after is day 1.
- **Late fee**: days × the daily fee, capped. For GSTR-3B and GSTR-1 the cap comes from the
  previous year's aggregate turnover (the form names that year and clears the figure when the period
  moves to another year) (nil returns have their own lower rate and cap). For GSTR-9
  the daily fee comes from that year's aggregate turnover, and the cap is a share of turnover in
  the State. Shown as CGST + SGST/UTGST.
- **Interest** (GSTR-3B only), head by head (IGST, CGST, SGST/UTGST, cess):
  (cash paid − lowest cash-ledger balance from due date to filing) × 18% × days ÷ 365. It is
  rounded half up to the paisa, then to the nearest rupee under section 170. The ledger
  deduction (rule 88B proviso) is used only for returns filed on or after 10 Jul 2024.
- Refuses a return more than three years past its due date, which can no longer be filed. Also
  refuses periods older than the fee rules it holds, and contradictory input (for example a nil
  return with cash tax). A refusal says why. It never shows ₹0.
- Warns when interest or a fee rounds to ₹0 under section 170, when the filing date is in the
  future (a projection), and when the three-year limit is near.
- Print / Save PDF of the result. Entries are kept in this browser (localStorage) across reloads.

## Who it's for

Small taxpayers who filed late, or are about to, and the accountants who file for them. Use it
to check the figure the GST portal shows before paying.

## The rules it implements

All figures live in one file, `assets/rules.js`. Checked on 29 Dec 2026 against the official text
unless marked secondary.

| Rule | Figure used | Source | Checked |
|------|-------------|--------|---------|
| CGST Act s.47(1), (2) | Rs 100/day per Act; max Rs 5,000 per Act (s.47(1)); 0.25% of State turnover per Act (s.47(2)) | https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter9/section47_v1.00.html | 29 Dec 2026 |
| Notification 76/2018-CT | GSTR-3B: Rs 25/day per Act (Rs 10 if nil) | https://gstcouncil.gov.in/sites/default/files/2024-05/notfctn-76-central-tax-english-2018.pdf | 29 Dec 2026 |
| Notification 19/2021-CT | GSTR-3B caps from June 2021: Rs 250 nil / Rs 1,000 up to Rs 1.5 cr / Rs 2,500 up to Rs 5 cr, per Act | https://gstcouncil.gov.in/sites/default/files/2024-05/notfctn-19-central-tax-english-2021.pdf | 29 Dec 2026 |
| Notification 4/2018-CT | GSTR-1: Rs 25/day per Act (Rs 10 if no outward supplies) | https://gstcouncil.gov.in/sites/default/files/2024-05/notification-4-2018-central_tax-english.pdf | 29 Dec 2026 |
| Notification 20/2021-CT | GSTR-1 caps from June 2021: same as GSTR-3B | https://gstcouncil.gov.in/sites/default/files/2024-05/notfctn-20-central-tax-english-2021.pdf | 29 Dec 2026 |
| Notification 21/2021-CT (amends 73/2017) | GSTR-4 cap Rs 250 nil / Rs 1,000 per Act (in force from FY 2021-22; this tool uses it from FY 2022-23, see below) | https://gstcouncil.gov.in/sites/default/files/2024-05/notfctn-21-central-tax-english-2021.pdf | 29 Dec 2026 |
| Notification 73/2017-CT | GSTR-4: Rs 25/day per Act (Rs 10 if the tax payable is nil) | https://gstcouncil.gov.in/sites/default/files/2024-05/notfctn-73-central-tax-english.pdf | 29 Dec 2026 |
| Notifications 07/2022-CT and 02/2023-CT (amend 73/2017) | GSTR-4 FY 2021-22: fee waived for 1 May to 30 Jun 2022, and capped for returns filed 1 Apr to 30 Jun 2023 (extended to 31 Aug 2023). The tool does not hold these windows, so it **refuses FY 2021-22** | https://gstcouncil.gov.in/sites/default/files/2024-05/07_2022_ct_eng_3_1.pdf ; https://gstcouncil.gov.in/sites/default/files/2024-05/02_eng.pdf | 29 Dec 2026 |
| Notification 07/2023-CT | GSTR-9 from FY 2022-23: up to Rs 5 cr Rs 25/day, Rs 5–20 cr Rs 50/day, per Act, both capped at 0.02% of State turnover per Act | https://gstcouncil.gov.in/sites/default/files/2024-05/07_eng.pdf | 29 Dec 2026 |
| GSTR-9 optional up to Rs 2 crore | no fee worked out at or below Rs 2 cr. **Secondary source** | https://www.aaptaxlaw.com/gst-online/gstr-9-gstr-9c-annual-return-due-date-fy-2025-26-late-fee.html | via law_check, 22 Dec 2026 |
| CGST Act s.50(1), (2) | 18% a year; on the cash portion for a late return; from the day after the due date | https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter10/section50_v1.00.html | 29 Dec 2026 |
| CGST Rules r.88B(1) and proviso | cash already in the ledger on the due date and kept to the debit is not charged (proviso by Notification 12/2024-CT, 10 Jul 2024) | https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter9/rule88b_v1.00.html | 29 Dec 2026 |
| CGST Act s.170 | round to the nearest rupee, 50 paise up | https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter21/section170_v1.00.html | 29 Dec 2026 |
| CGST Rules r.61 | GSTR-3B due 20th; quarterly 22nd / 24th by State (list in rules.js) | https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter8/rule61_v1.00.html | 29 Dec 2026 |
| Notification 83/2020-CT | GSTR-1 due 11th; 13th for quarterly filers | https://gstcouncil.gov.in/sites/default/files/2024-05/notfctn-83-central-tax-english-2020.pdf | 29 Dec 2026 |
| CGST Rules r.62 | GSTR-4 due 30 April; 30 June from FY 2024-25 | https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter8/rule62_v1.00.html | 29 Dec 2026 |
| GSTR-9 due date | 31 December after the year. **Secondary source** | https://www.smfgindiacredit.com/knowledge-center/gst-return-late-fees.aspx | via law_check, 22 Dec 2026 |
| Three-year bar | a return cannot be filed more than three years after its due date | https://www.mahagst.gov.in/public/uploads/gstnadvisory/1768890686_379%20Advisory%20to%20file%20pending%20returns%20before%20expiry%20of%20three%20years.pdf | via law_check, 22 Dec 2026 |
| Proposed Rs 5 crore waiver | **not applied**: CGST (Amendment) Bill 2026, introduced 21 Dec 2026, not law | https://prsindia.org/billtrack/the-central-goods-and-services-tax-amendment-bill-2026 | via law_check, 22 Dec 2026 |

## Install and run

A static page: no build, no dependencies, no network calls.

```sh
python3 -m http.server 8137      # then open http://localhost:8137/
npm test                          # or: node --test   (core logic in assets/calc.js)
```

## Scope and accuracy (what it does NOT do)

- No interest on tax paid outside a return (DRC-03, after a notice), on credit wrongly taken and
  used (s.50(3)), or on late QRMP monthly payments (PMT-06). Rule 88B(2) and (3) are not covered.
- If proceedings under s.73, 74 or 74A started before the return was filed, interest runs on the
  whole tax, not only the cash part. This tool does not handle that case.
- Not covered: GSTR-9C, GSTR-5, GSTR-6, GSTR-7, GSTR-8 and CMP-08. Also not covered: periods
  before the fee rules above (GSTR-3B/GSTR-1 before June 2021, GSTR-4 before FY 2022-23, GSTR-9
  before FY 2022-23). These are refused rather than priced under today's rule.
- "Nil" is the user's answer to the question on screen. Notification 19/2021 words it as "central
  tax payable ... is nil". The tool does not derive it from the figures. It only refuses a nil
  return that carries cash tax.
- The last day under the three-year bar is taken as the same date three years after the
  (extended) due date. The portal may count it a day differently.
- It files nothing and reads nothing from the GST portal. The portal's own figure is what you pay.
- Data: entries stay in this browser's localStorage on this device. Anyone who uses this browser
  profile can read them. No turnover figure or GSTIN is ever sent anywhere.

MIT licensed.
