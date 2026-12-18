# AAKRUTI mockups

Design reference for the new app. These are **mockups, not app code**: they show the agreed look and behaviour of the key screens.

- **Live, clickable version:** https://claude.ai/artifact/NvPUx96D9EpRpwhGD1bMm3 (private to the owner until shared)
- **Copied here on:** 23 Oct 2026. If the online canvas changes later, this copy does not update by itself.

## Screens

| File | Screen |
|---|---|
| `Main.dc.html` | Staff · Home (checked in) — timer, check-out button, night-shift toggle, month summary, Hindi/English switch |
| `CheckIn.dc.html` | Staff · Scan to check out — camera viewfinder with location / phone / QR checks |
| `CheckedIn.dc.html` | Staff · Success — times, breaks, hours worked |
| `AdminToday.dc.html` | Admin · Today board — status filters, "needs your attention" list, staff table (10 per page, search) |
| `Kiosk.dc.html` | Kiosk · Entrance tablet — rotating QR, clock, instructions |
| `canvas.json` | Layout of the screens on the design canvas |

The `.dc.html` files are in the design canvas's own format: they render inside the canvas, not when opened directly in a browser. All names and numbers in them are sample data.

## Design decisions captured here

- Warm ivory background, gold for the main action, deep-brown text.
- Status colours always paired with a label: green on time, amber late, red absent, blue on leave, purple night shift.
- Language switch changes all text **and** the font (Devanagari for Hindi, Plus Jakarta Sans for English).
- Staff screens show no designation and no night-pay amounts.
- Admin lists are paginated (10 per page) per filter, with search, so they scale to any number of staff.
