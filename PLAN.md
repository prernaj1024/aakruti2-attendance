# AAKRUTI — Product Plan (v1)

Attendance & staff-management web app for **AAKRUTI Jewel Creation** (~20 staff, all paid monthly).

Main problems to solve:
1. **Proxy attendance** — someone marking attendance for a colleague.
2. **Remote attendance** — marking attendance from home.

Stack (decided): Next.js + TypeScript (frontend and backend), PostgreSQL.

**Status: product plan final (23 Oct 2026).**
All timings, amounts and limits below are **admin-configurable settings**, not hard-coded.

---

## 1. Roles

| Role | Can see / do |
|---|---|
| **Staff** | Own attendance, own leave, own payslips, own documents. Nobody else's. |
| **Admin** | Everything: all staff, approvals, salary, settings, tracking reports. |
| **Kiosk** (device, not a person) | Only displays the rotating check-in QR at the workshop entrance. |

No supervisor role in v1.

---

## 2. Anti-proxy check-in / check-out

All three checks must pass:

| Layer | Stops |
|---|---|
| **Geofence** — must be within the configured radius of the workshop | Marking from home |
| **Rotating QR** — scanned from the kiosk screen, changes every ~30 s; many staff can scan the same code, each only once | Fake GPS, shared screenshots |
| **Registered phone** — one approved phone per staff; new phone needs admin approval | Logging in as someone else on another phone |

- Same checks apply to **check-out** (no leaving early and checking out from home).
- Suspicious-but-allowed events (weak GPS, near the boundary, recently changed phone) are **flagged** for admin review.
- Admin **manual entry** is allowed for dead phone / broken GPS, with a mandatory reason; always logged.
- **No offline check-in** — workshop Wi-Fi is reliable and offline entries cannot be verified.
- Kiosk: any laptop/phone during development and pilot; **buy a dedicated Android tablet before go-live** (must stay on until 2 am for night-shift check-outs). Do not use a printed static QR.
- Known residual risk: someone physically carrying a colleague's phone. Selfie-at-check-in can be added later if needed.

---

## 3. Work schedule rules

| Rule | Value |
|---|---|
| Shift | **9:00 am – 6:00 pm**, same for everyone |
| Earliest check-in | 8:00 am (assumed default, admin-configurable) |
| Lunch break | **1:00 – 2:00 pm** (fixed) |
| Tea/coffee break | **4:30 – 4:45 pm** (fixed) |
| Breaks | Fixed; excluded from working hours automatically — no scanning |
| Net working time per day | 9 h − 1 h 15 min = **7 h 45 min** |
| Auto check-out | **6:20 pm** (unless night shift is on — see section 4) |
| Work-day cut-off | **2:00 am** — anything before 2 am belongs to the previous work day |
| Weekly off | **Sunday**, for everyone (paid) |

### Late marks & early-leave marks (counted separately)
- **Late** = check-in after **9:30 am** (more than 30 min after shift start).
- **Early leave** = check-out between **1:00 pm and 6:00 pm** without approved leave.
- **3 late marks in a month = ½ day deducted.**
- **3 early-leave marks in a month = ½ day deducted.**
- The two counters are separate (2 late + 1 early = no deduction). Both reset every month.

### Half day
- **1:00 pm is the half-day line** (aligned with lunch):
  - First half = 9:00 am – 1:00 pm; second half = 2:00 pm – 6:00 pm.
  - Check-out before 1:00 pm → half day.
  - Check-in after 1:00 pm → half day.
- Staff can apply for half-day leave (first half / second half).

### Forgotten check-out (automatic check-out)
- At **6:20 pm**, every session still open is auto-checked-out **unless night shift is on** for that staff member that day. Check-out time is recorded as **6:00 pm** (shift end) and flagged.
- If the staff member really stayed later, they file a correction for admin approval.
- A night-shift session still open at **2:00 am** is auto-closed at 2:00 am and flagged (see night-pay rule below).

---

## 4. Night shift

### Turning night shift on (either way stops the 6:20 pm auto check-out)
1. **Staff toggle** — the staff member switches on "Night shift tonight" in the app any time before 6:20 pm. A reminder is sent at 6:00 pm to anyone still checked in.
2. **Admin marks it** — for one staff member, several, or **everyone**, for a given date.

### Night-shift pay — tiers by verified check-out time

| Check-out time | Pay |
|---|---|
| Before 10:00 pm | ₹0 |
| 10:00 pm – 11:29 pm | **₹120** |
| 11:30 pm – 1:29 am | **₹200** |
| 1:30 am – 2:00 am | **₹300** |

- Exactly 10:00 pm counts as ₹120; 9:59 pm gets nothing. Same edge rule at 11:30 pm and 1:30 am.
- Paid **automatically** and added to that month's salary.
- Tier boundaries and amounts are admin-configurable.
- **Auto-closed at 2 am = no night pay** (no verified check-out — the person may have gone home with the toggle on). Admin can approve the correct tier manually after checking.

### Admin tracking (paid automatically, but always visible)
- Today board shows who has night shift on and who is still in.
- Night-shift report per month: staff, date, check-in/out, how it was turned on (staff toggle / admin), tier, amount.
- Night-shift total shown as a separate line on the salary sheet and payslip.
- Admin can change or reverse any night-shift payment with a note before the month is locked.

---

## 5. Sunday work & comp-off

- Check-in works on Sundays (same anti-proxy checks); sessions are marked **"Sunday work"**.
- **4 hours or more** on a Sunday → **1 full comp-off day**.
- Less than 4 hours → **no comp-off** (hours are still recorded as Sunday work).
- Comp-off **lapses after 60 days** if not used.
- Recorded and shown separately in reports and on the payslip.

---

## 6. Leave rules

- **Admin-configurable**: admin can create/edit leave types and change allowances at any time, globally or per staff member.
- **Default allowance per month**: **2 sick leave + 1 casual leave**, credited on the 1st of each month.
- **Unused leave carries forward** month to month, and **resets once a year** — leave year is **January–December**; balances reset on 1 January.
- Leave types in v1: Casual (CL), Sick (SL), Comp-off, Unpaid.
- **Anti-clubbing rule (enforced at application time):** casual leave cannot be taken immediately before or after another type of leave (SL, comp-off, unpaid) to form one continuous absence. Which types may combine is configurable per leave type.
- **No sandwich rule**: Sundays and festival holidays between leave days are **never** counted as leave.
- Leave beyond the available balance becomes **unpaid** and is deducted from salary.
- Festival holidays: admin maintains a holiday calendar; holidays are paid and never deducted.

---

## 7. Salary calculation

**Daily rate = monthly salary ÷ 30** (every month, regardless of month length).

**Salary = monthly salary − deductions + additions**

| Paid (no deduction) | Deducted (× daily rate) | Added |
|---|---|---|
| Days worked | Unpaid leave days | Night-shift pay (₹120 / ₹200 / ₹300 per night) |
| Sundays | Absent days (no check-in, no approved leave) | Manual adjustments (with note) |
| Festival holidays | ½ day per 3 late marks | |
| CL / SL / comp-off within balance | ½ day per 3 early-leave marks | |
| | Half days not covered by leave | |

- Example: salary ₹15,000 → daily rate ₹500. 2 unpaid leave + 1 absent → 3 × ₹500 = ₹1,500 deducted. Night shifts: 2 × ₹120 + 1 × ₹200 + 1 × ₹300 = +₹740 → **₹14,240**.
- Joined mid-month: paid from joining date at the same ÷30 daily rate.
- Admin reviews the month, can add manual adjustments (with a note), then **locks the month**. Locked months cannot change.
- Payslip PDF generated per staff member; Excel export of the full month.

---

## 8. v1 features

### Staff (mobile-first, Hindi + English)
- **Language switch changes everything**: all text and the font switch together (Hindi text in a Devanagari font, English in the English font) — no mixed screens.
- Staff screens do **not** show designation tags (e.g. "Polisher") and do **not** show night-shift pay amounts; those are admin-only.
- Check in / check out (geofence + QR + registered phone) with a live "working for 3 h 12 m" timer
- "Night shift tonight" toggle
- My attendance — calendar view: present / absent / leave / holiday / Sunday work / night shift / late / early leave / flagged
- Correction request ("forgot to check out", etc.)
- Leave — balances (incl. comp-off with expiry date), apply (full / half day), track status
- My payslips (PDF), my documents
- Notifications (leave decision, auto check-out happened, comp-off earned / about to lapse, night-shift reminder)

### Admin (desktop-first, works on phone)
- **Today board** — in / late / absent / on leave / flagged / night shift on
- **Staff** — add / edit / deactivate; designation, salary, joining date; approve phone changes
- **Attendance** — monthly grid for all staff, review flags, approve corrections, manual entry with reason
- **Night shifts** — mark night shift for one / several / all staff on a date; monthly report; change or reverse with note
- **Leave** — approve / reject with note; leave types, monthly allowances, carry-forward, yearly reset, anti-clubbing settings
- **Calendar** — festival holidays
- **Salary** — monthly run, review, adjustments, lock, payslips, Excel export
- **Documents** — upload per staff (ID proofs, contracts)
- **Settings** — workshop location + radius, kiosk devices, shift/break timings, auto check-out time, late/early/half-day rules, night-shift tiers, comp-off rules
- **Activity log** — who changed what, when, old → new value

### Automatic (scheduled jobs)
- 1st of month: credit monthly leave allowance, apply carry-forward
- 1 January: reset leave balances
- 6:00 pm: night-shift reminder to anyone still checked in
- 6:20 pm: auto check-out (recorded as 6:00 pm) for sessions without night shift on; flagged
- 2:00 am: auto-close night-shift sessions still open; flagged, no night pay until admin reviews
- Daily: mark absences (no check-in, no approved leave, not Sunday/holiday); expire comp-offs older than 60 days
- Late / early-leave marks, half days, night-shift tiers, Sunday work → computed from sessions
- Comp-off credit after Sunday work

---

## 9. Main records (high level)

Staff · Registered phones · Workshop location · Kiosk devices · Schedule settings (shift, breaks, auto check-out, rules) · Night-shift pay tiers · Attendance sessions (with location, flags, type: normal / night / Sunday) · Night-shift markings (staff toggle / admin) · Correction requests · Leave types · Leave balances & monthly credits · Leave requests · Comp-off credits (with expiry) · Holidays · Salary runs · Payslips · Documents · Notifications · Activity log

---

## 10. Build phases

| Phase | Scope |
|---|---|
| **0. Foundation** | Project setup, database, auth (staff: phone + PIN; admin: password + authenticator + backup codes), roles, dev / staging / production |
| **1. People** | Staff management, phone registration & approval, workshop location, kiosk devices, schedule settings |
| **2. Attendance** ⭐ | Kiosk QR, geofence check-in/out, today board, flags, auto check-outs, corrections, manual entry, late/early/half-day/Sunday detection, night-shift toggle & admin marking |
| **3. Leave & calendar** | Leave types, monthly credits, carry-forward & yearly reset, anti-clubbing, requests & approvals, comp-off with expiry, holidays |
| **4. Salary** | Salary engine, night-shift tiers, monthly run, adjustments, month lock, payslip PDF, Excel export |
| **5. Polish** | Documents, notifications, Hindi, activity log & night-shift reports, install-as-app (PWA) |
| **6. Launch** | Automated tests, backups, monitoring, pilot with 3–4 staff for a week, full rollout |

Phase 2 can be piloted on its own before leave and salary are finished.

### Hosting
- **Deferred.** v1 is built and tested locally (local PostgreSQL). Hosting and production file storage are chosen before launch — candidates: Railway paid plan (Singapore) + Cloudflare R2, or Vercel + managed Postgres.
- Nightly automated database backup once hosted.
- Web first; a native mobile staff app (Expo / React Native) comes later — see ARCHITECTURE.md.
- Start fresh — no data migration from the old app (staff list re-entered or imported from a spreadsheet).

---

## 11. Built for growth

Nothing is tied to 20 staff. The design must handle growth without a rewrite:

- **Unlimited staff** — lists are searchable, filterable and paginated; bulk import staff from Excel; bulk actions (mark night shift for all, approve many).
- **Departments / designations** — for filtering and reports.
- **Workplaces (branches)** — modelled from day one: each has its own location, geofence radius and kiosk(s). With one workplace the app simply hides the branch selector.
- **Multiple kiosks per workplace** — e.g. a second entrance.
- **Shifts and policies as records, not hard-coded** — today one shift and one leave policy for everyone; later different shifts or policies per department are a setting change.
- **Roles** — only staff and admin now, but permissions are structured so a "manager" role can be added later.

---

## 12. Open questions

None — all product decisions are made. Next: architecture & tech stack.
