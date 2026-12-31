# Changelog

All notable changes to DMG Studio are recorded here, newest first. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Every pull request adds a line under **Unreleased**; the `technical-writer` agent keeps it tidy and `github-specialist` checks it before a PR.

Categories: **Added**, **Changed**, **Fixed**, **Removed**, **Security**.

## [Unreleased]

### Added
- Redesign of the customer site and admin in the studio's poster and promo-reel style: always dark, the warmer red-orange, wide uppercase headings, pill buttons and grouped lists. Red now means a signal: solid for booked or your picked hour, an outline for waiting, nothing for free. On phones the start time is picked on a spinning wheel with a Wheel | List switch (the list shows taken times greyed out and marked); dialogs open as sheets that slide up; pages fade between each other. Admin gets a translucent sidebar and tab bar, iOS-style settings lists and a Today timeline of the room's day. Animations are off for visitors who prefer reduced motion. No API changes.
- The promo under the home heading is now a bubble that hops with a red dot until it is tapped; a tap opens the offer as a pop-up that grows out of the bubble and shrinks back into it on close. It never opens by itself.
- After a booking is done (the confirmation page, or the GCash page once the receipt is sent), a short guide shows where to find it again: on phones it dims the page, rings "More", then opens the menu and rings "My booking"; on wider screens it rings the "My booking" link in the header. It shows once per device and closes with Got it, Skip, Escape or a tap on the page.
- Guitar and bass repair and restoration promo: a "Repair & restoration" card (setup, restringing, fret work, electronics, restoration, refinishing and repainting) with "Message us for a quote" on Messenger, a call button and an email button (subject "Guitar / bass repair quote"). It opens from the new "More" menu in the header and from a "New at DMG: Guitar & bass repair" section on the home page, between "The studio" and the house rules. On phones the header shows only More and Book; "My booking" moves into the More menu. Price, timing and drop-off are agreed with each customer, so the card lists none.
- "The studio" on the home page shows nine of the studio's own photos, led by the Pearl kit under the warm ceiling light, then the Hartke bass rig, the kit close up, the Laney keyboard amp, a Zildjian cymbal, the bass head, the room, the lounge and the BOSS guitar amp. All are colour-graded to that lead photo (deep blacks, navy curtains, warm amber highlights). Tiles load a small copy; tapping one opens a sharper one. Shown until photos are uploaded in Admin → Studio page.
- The photo viewer zooms (pinch, double-tap or double-click, mouse wheel, or the zoom button; drag to look around) and goes full screen (button or F; the browser's own full screen where it allows it). Swiping only changes photo when not zoomed in.
- When no start time fits the picked hours on a day (or the studio is closed), the booking card suggests what does: a shorter session that still fits that day with its start times, another studio that day, and the next day within two weeks that fits the picked hours. A tap picks it. If none fit, it says so and asks the customer to message the studio.
- "Change date or time" on My booking is now a request the studio approves or declines: the booking keeps its time, the new time is held (new setting `reschedule_hold_hours`, 1 to 72, default 24), the customer can withdraw, and staff get a "Change requests" list with Approve and Decline plus emails to both sides. New `POST /api/bookings/reschedule/withdraw` and `GET /api/admin/reschedule-requests` with `.../:id/approve` and `/decline`; `POST /api/bookings/reschedule` now creates a pending request; see `docs/API.md`.
- New studio setting `show_faq` (default on) lets the owner hide the FAQ section on the public site from the admin page; the saved FAQ text is kept. It is returned in `settings` from `GET /api/site` and saved with `PUT /api/admin/settings` (must be `true` or `false`, else `400` with a `show_faq` field error); see `docs/API.md`.
- Before the GCash QR appears, customers now get a pop-up with the Schedule Cancellation Policy and the Rescheduling Policy and must tick "I have read and agree" to continue (or go Back). The number of hours in the text is the "Online cancellation and rescheduling close" setting, so it always matches the rule the server enforces (set it to 48 in Admin → Settings for the 48 hour policy). The server also refuses the QR unless the page sends `policyAccepted: true` (`409`, `code: "policy_required"`), and records one `policy_accepted` entry per booking in the GCash audit trail (shown to staff as "Agreed to the cancellation and rescheduling policy"). `POST /api/bookings/payment-qr` now needs `policyAccepted: true`; see `docs/API.md`.
- The ten project agents in `.claude/agents/` are now tracked in git, so every machine gets the same team (the rest of `.claude/` stays local).
- Admin → Studio page can now edit the FAQ (add, delete, reorder), the house rules and the site-wide text (home, header and footer, booking pages, how-to-book steps), each with its own Save and "Reset to default". Nothing changes on the public site until something is saved; anything left blank keeps the built-in wording. New `PUT /api/admin/content/copy`; `copy` is added to `GET /api/admin/content` and to `content` in `GET /api/site`.

### Changed
- The booking and GCash forms no longer mark fields "(optional)" (band name, notes, GCash reference). Admin forms still do.
- "Confirmed" is green again everywhere it is a status (customer ticket, admin lists, the confirmed blocks on the admin Today timeline); red stays for waiting items.
- The "Visit" link in the header is now "More", a small menu with Visit and Repair & restoration.
- The default landmark is now "Near Global Oil Gas Station • 5th Avenue, C-3 Road", and the opening hours given to search engines are 8 AM to 11 PM. (A landmark or hours saved in the admin still win.)
- Customer wording now says a change of date or time is a request the studio confirms (default FAQ answer, the house rule on Home, and the note on the review step); the booking keeps its current time until then.

### Removed
- The "Today, Thu, Dec 31 / Right now: …" heading above the home page's day board. The Today / Tomorrow buttons already show which day is on the board.
- The tagline under the logo in the footer, and its "Footer tagline" field in Admin → Studio page.
- The "How to read the timeline" button on the public schedule board (staff still have it).
- The sentence "Then, enter your booking details on the next page." under the home heading is gone.
- The small "The studios, as they are" label above the home gallery is gone, and the gallery heading now reads "The studio" instead of "Inside the studio".
- The small labels above the house rules ("Before you come"), the questions ("FAQ") and the Visit section ("Find the door") on the home page are gone, and the FAQ heading now reads "FAQs" instead of "Questions". The short line above those headings stays.
- The animated "How to book" walkthrough is hidden for now: no pop-up opens by itself and the "How to book" / "How to find it" buttons are gone. Switch `SHOW_HOW_TO_GUIDE` in `frontend/src/config/site.js` to bring it back.

- The "DMG Studio" title and description at the top of the booking card on the home page are hidden for now. Switch `SHOW_BOOKING_CARD_HEADER` in `frontend/src/config/site.js` to bring them back.

### Fixed
- Changing page no longer flashes the next page for a split second before the loading screen covers it.
- The map card on the Visit section no longer prints a maps URL as the address.
- Payment page: after the receipt is sent, the big booking code card and the "Save your booking code" note now show there too (not on the QR page, where the customer is still paying).
- Home booking card: the "pick a start time" hint is a calm neutral line instead of red, and the summary now shows the free promo hour (for example "2-5 PM (2 hours + 1 hour free)") exactly as the Book page does, only when it applies.
- Book page on phones: the bottom bar now says what is still missing before "Review booking" (choose how to pay, choose 50% or 100%, or add name, mobile and email) without changing its height; the button stays tappable for the details so the missing fields get marked.
- Review step: the mobile number is formatted like elsewhere, and a note says late changes are not accepted and may forfeit the slot and partial payment.
- Payment page: "Proceed" is now "Send my receipt" with an "Add your receipt screenshot first" hint, the policy pop-up's "Back" is now "Not now" (goes to the booking status page) and says how long the slot stays held, and the receipt-sent text no longer says "if you gave an email" (email is required).
- My booking: a "Lost your code?" line with the Messenger link, a "Pay with GCash" button for bookings still waiting for payment, and an actionable "Message the studio" button with the cancellation cutoff when a paid booking cannot be cancelled online.
- Change date or time dialog: states the move deadline, and explains the striped marker on start times (free hour included).
- Default FAQ: the cancel/move answer now says customers can change or cancel online in My booking until the policy deadline, the payment answer mentions the policy and email, and a short "How does the free hour work?" answer was added (text saved in the admin keeps overriding these defaults).
- Admin on phones: the bottom navigation fits on one row (six tabs, no wrapping); the Studio page stays reachable from Settings.
- Admin Studio page editor: Enter no longer breaks saving rules or site text, site-text errors show a reason, saving one section keeps unsaved edits in the others, FAQ fields flag what is missing, the unused walkthrough group is hidden, removed text keys are cleaned up on save, open public pages refresh saved changes, an expired login says so, the Settings link to the Studio page is clearer, and stale tabs reload once after a deploy.
- Booking confirmation page: the booking code is now much bigger and stays on one line on phones, and a "Save your booking code" note above it says to take a screenshot or tap Copy code (customer feedback: the code was easy to overlook).
- Booking summary: the peso sign no longer runs into the first digit of the bold total, in the summary and in the bottom bar on phones.
- Opening hours read "Open daily from 10 AM to 10 PM" instead of "Open every day, ..." (booking card and the Visit section) when the studio is open all week.
- The "How long" heading on the home booking card now reads "Select Your Booking Duration".
- "How long" buttons on the home booking card now read "2 hrs", "3 hrs" and so on ("1 hr" stays singular).
- Book page on phones: removed the large empty gap between the summary and the footer. The bottom bar now sticks while booking and rests above the footer at the end of the page.

### Changed
- Wording: the promo reads "Book 2 hours, get the next hour FREE!" with a new note that the complimentary hour is added automatically when the following hour is available; the booking form's "Your name" field is now "Name" and it asks for the "Number of band members" ("Solo", 2 to 8) and rooms say "Up to 8 band members"; the default address is "10-U-A Baltazar St. Grace Park West, Caloocan, 1405 Metro Manila" (a studio that saved its own address in Admin → Studio page keeps that one).
- The studio's Google Maps link ("Open in Google Maps", "Get directions", the address on the booking card) now points to the new link.
- A customer's name and band name are now kept on one line (line breaks and control characters become spaces), so the "Hi <name>," line in customer emails cannot be split into extra lines.
- The Home link to My booking now reads "Need to reschedule? Click here" (was "Move your booking").
- Booking page: "Pick a start time" now reads "Select a preferred time" (booking card, summary, bottom bar, day view and the server's error message), and the Evening group of start times begins at 6 PM (was 5 PM).
- One-time reset on server start: a studio that had saved the old cutoff (24 hours) and lead time (1 hour) moves to the defaults, 48 hours and 0 hours, so the first slot today is the next :00 or :30. It runs once (marker setting `defaults_reset_48h_lead0`) and only touches those two old values; any other saved value, and later changes in Admin → Settings, are kept.
- The cancellation and rescheduling cutoff now defaults to 48 hours (was 24) for a new database, matching the studio policy. A studio that already saved a value keeps it until it is changed in Admin → Settings, where the field is now called "Online cancellation and rescheduling close". The house rule on the home page and the note on the booking review step now say "cancel or reschedule".
- The "Book 2 hours, get the next hour free" offer moved from a band below the schedule to a compact card right under the home heading, so customers see it before they pick a time.
- Phone polish pass (checked at 375 px wide): every link and button in the header, footer and booking steps now has a full 44 px tap target (logo, "Visit", "Open in Maps", phone, email, Messenger, Facebook, "My booking", "Staff login", the step buttons) with a quick press fade; the red small text on dark ("Select Your Booking Duration", the chosen day) is a lighter red (about 6:1 contrast instead of 3.8:1, new `--accent-text`); the booking form asks the keyboard for capitals on names, a "Next" key and no autocorrect on the email.
- The email address is now required to book online (the form no longer says "optional", and `POST /api/bookings` returns `400` with `fields.email` when it is missing or malformed). Staff-entered bookings in admin can still leave it empty.
- The "Who's coming" heading on the booking page and review step now reads "Your details", matching the step name above it.
- Booking review step: the band name now comes first under "Your details", labelled "Band name", ahead of the contact name.
- House rules now list eight rules (equipment, timing, cleanliness, food and drinks, volume, smoking and vaping, damages, belongings) in the studio's new wording. The cancellation rule is still added after them automatically.
- House rules use the studio's updated wording (food and drink, damage, cancellation), under a "House rules" heading.
- Home intro now reads "Select your preferred rehearsal date & time. Then, enter your booking details on the next page."
- Home heading now reads "Book a session".
- Footer on phones is compact: ruled sections with small mono labels, 40px contact rows, and socials as pill buttons.
- Time slots on the home booking card and the Book page are grouped into Morning, Afternoon and Evening and show start times only (3 per row on phones), so the list is about a third shorter. On phones the page now glides to the times after a date is picked, and to "Book now" after a time is picked on the home card.

### Fixed
- A maps URL saved as an address line no longer overflows the footer columns or the booking card on phones: the footer shows it as an "Open in Maps" link, the card shows the street line, and long text wraps.

### Removed
- "Pay at the studio" is hidden on the booking page for now, so customers pay by GCash. Nothing is preselected: they must tap Pay with GCash and then Pay 50% or Pay 100% before "Review booking" unlocks. The "How do I pay?" answer follows. Switch `PAY_AT_STUDIO` in `frontend/src/config/site.js` to bring it back; it also shows again on its own if GCash is turned off in the admin. The server and the admin still handle pay-at-the-studio bookings.
- "and a studio" from the home page intro line, and the "Studio A, full band setup" and "Waiting area" gallery placeholder captions.
- The "N left" badge on the start-time buttons in the booking card and the booking page.
- The "Pick your studio" section on the home page and its "Studios" link in the top menu. Booking still lets people choose a studio.

### Added
- Mobile and tablet pass: the footer no longer scrolls sideways on phones (one column at 480px and below), "My booking" stays in the header down to 320px (the small "STUDIO" word hides under 360px instead), touch screens (phones and tablets) get 44px tap targets, and timeline cells are at least 44px wide on touch screens so a tablet can tap a half hour. Tutorial cursor positions now scale with the stage so they stay on target on phones.
- Cross-browser pass: fallbacks for browsers without `color-mix` (Safari before 16.2, Chrome before 111, Firefox before 113) and without `dvh`, so Cleaning bars stay different from Booked bars and dialogs fit; hover colors no longer stick after a tap; vendor prefixes and explicit build targets (`es2020`; Safari 15, Chrome 90, Firefox 90, Edge 90) in `vite.config.js`.
- Loading screen: still 3 seconds on every public page change, now skippable (tap, Enter or Escape after 0.6 s, with a "Tap to skip" hint), the first load counts from when the page started loading, the page behind it cannot be tabbed into, and reduced-motion users wait about 1 second. The page is Studio Black from the first paint, so there is no white flash.
- Accessibility on phones: the date picker and photo viewer keep keyboard focus inside and return it on close; day buttons read their full date; the "Visit" link scrolls without reloading the site and lands below the header; the booking bar hides only while the on-screen keyboard is really open; the Pay page loads on demand.
- Search engine basics: `robots.txt` (keeps `/admin`, `/api` and booking pages out of search), `sitemap.xml`, a canonical link, social preview tags and schema.org `MusicVenue` details (name, address, phone, hours, map pin) in `index.html`, plus a `favicon.ico`. The icon links carry `?v=4`, so browsers and Google fetch the current logo instead of an old cached one; bump that number whenever the logo changes.
- A 3 second loading screen on the public site: the three faders of the logo slide into place, then "DMG Studio" appears. It plays on the first load and again on every change of page on the public site (never in the admin, and not for a #link on the same page), and people who prefer reduced motion see the final logo without the sliding.

### Changed
- Booking page: no payment option is preselected any more. "Review booking" stays disabled, with a "Choose how you’ll pay" message next to the Payment options and the button, until the customer picks a payment option (and, for GCash, 50% or 100%).
- "Open in Maps" (on the map card), "Get directions" and the address link in the booking card now open the studio's Google Maps link (https://maps.app.goo.gl/s4b9nN47RTX6WbNa9). The map pin is fixed in `config/site.js`; the "Map search" field was removed from Admin → Studio because an old saved value kept the pin on the street.
- Booked bars on the schedule are white with dark text, not the studio's color. Studios still saved with the old gold or teal show in amber (`#F5A524`) or Mute Grey where their color is still used (display only, the database is unchanged). The rest of the site stays on the brand red.
- The default studio phone number is now 0955 950 0088.
- The default address is now "JXWH+J4J, Baltazar St, Grace Park West, Caloocan, Metro Manila" and the default map search is the exact coordinates of that plus code (14.6465996,120.9777696, the pin from the studio's Google Maps link), so the map pin lands on the studio door instead of the street.
- The site now follows the DMG Studio brand sheet ("Faders" concept): Studio Black `#111214`, Paper `#F2EFE9`, Mute Grey `#A9A49B` and and a single Rec Red `#E0322B` accent replace the plum and gold theme, in light and dark mode. Labels use JetBrains Mono (new `@fontsource/jetbrains-mono` dependency) next to Archivo.
- The DMG logo is the Faders mark (three mixer faders, the middle one red) with "DMG" over "STUDIO", in the site header, footer and admin. The browser tab and phone home-screen icons use the Faders mark on black. The old logo image was removed.
- The footer's "Talk to us" now also shows the studio email address (a mailto link, hidden when no email is set).
- The default studio contact details on the site are now 0917 483 5387 and dmgperformance@gmail.com.
- Site header, footer and staff area show the DMG logo with "Studio" next to it.
- FAQ "What if we run late?" now says extending is not possible online and must be asked at the studio.
- House rule on instruments now reads "You can bring your own instruments, cables, sticks and picks." (the cymbals sentence is removed).
- "Inside the studio": tapping a photo enlarges it over a dimmed page, with left and right arrows (also keys and swipe) that loop through the photos. The "Studio B for duos" placeholder is removed.

- The DMG logo replaces the old coloured-bars mark in the site header, footer, staff area and login, and is now the browser tab and home-screen icon.
- Studio alert emails to staff no longer include the "Studio: ..." line.
- The "Need to reschedule? Move your booking" link on the home page now sits below the live timeline instead of in the hero text.
- The server now refuses to start without `--dev` (exit code 1, one `[startup] Refusing to start: ...` line) when `ADMIN_PASSWORD` is missing, blank, `changeme`, the `.env.example` placeholder or shorter than 8 characters; there is no `changeme` fallback outside `npm run dev`. A missing or short (under 32 characters) `ADMIN_TOKEN_SECRET` only warns. Values are never logged.
- Customer and admin wording says "studio" instead of "room" everywhere (pages, admin, server messages and emails). Code names and API fields (`rooms`, `roomId`) are unchanged, and studio names saved in the database are left as typed.
- The line "30 min is kept after each session for cleaning." is no longer shown on the Book page, the home booking card or the reschedule dialog. The cleaning gap itself still applies.
- GCash: the manual "send to our number and type a reference" option is replaced by a QR in Settings. The studio uploads its GCash QR once and every GCash booking gets a QR with the exact amount; `gcash_name` and `gcash_number` are no longer shown to customers or returned by `GET /api/site` (the stored values are kept and shown read-only to staff), and `paymentRef` is now ignored on `POST /api/bookings` (the reference number comes with the screenshot). Older manual GCash bookings stay readable under the "Older" filter. `gcash_enabled` now also needs a stored QR.
- Customers can no longer cancel a GCash booking online once a screenshot was sent or the payment was received (`canCancel` is `false`, `409` with a "message the studio" note); they can still reschedule (new `canReschedule`). Cancelling a booking that took money sets it to "refund due" for staff.
- Admin Confirm and "Reopen as confirmed" are refused for a GCash booking until its deposit is received (`PATCH /api/admin/bookings/:id` returns `409` with `code: "gcash_payment_required"`); the booking dialog and Today page link to GCash payments instead.
- New booking status `expired` (a pending GCash booking whose hold ran out). `/api/admin/overview` `pending` counts GCash bookings still waiting for a screenshot. Booking code + phone matches are now rate limited: 30 failed matches per 15 minutes per IP (`LOOKUP_FAIL_LIMIT`), shared by lookup, cancel, reschedule and every payment route; an IP over the limit gets `429` even with a correct code and phone.
- The error handler no longer logs request bodies or error objects: body-parser errors are answered before anything is logged, and other errors log only the kind and message.
- `TRUST_PROXY` (new, default `1`) sets how many reverse proxies are trusted for the client IP used by the rate limits.
- Cleaning buffer: start times can be :00 or :30, and `buffer_minutes` (admin setting "Cleaning time after each booking", default 30, 0/30/60/90/120) is kept clear after every booking, so customers lose that gap after existing live bookings when this deploys; existing bookings are not moved or cancelled, and back-to-back pairs show a warning on the admin Schedule.
- "Book a room" is now just "Book" on the home page hero, the nav button, the Book page title and the page description.
- Default address, landmark and map are now the studio's real location (10-U-A Baltazar St, Grace Park West, Caloocan, near 5th Avenue LRT Station).
- Book page: arriving from the home card with a time already picked now opens on "Your details" (no tour popup); "Change room, day or time" goes back to the picker. If the time no longer fits, it returns to the picker with a notice.
- "How to book" tour: new animated calendar picture and updated steps for the home card and the Book page (the old Today / Tomorrow / Other picture is gone).
- Book page: the day picker is now the same month calendar as the home page card (open and few-left markers, full and closed days greyed), replacing the scrolling date strip and the "Or pick a date" popup. Calendar and start times now sit together under "Date and time", with the same "N left" time chips as the home card.
- Home page now opens with a plain booking card (room, hours, month calendar with open/few/full markers, start-time chips, "Book now" to /book with room, date, hours and start prefilled); the live board moves below it and the tour no longer opens by itself on Home. /book accepts a `hours` query param.
- Date picker: "Or pick a date" and "Other date" open a small themed calendar instead of the browser one; days you cannot book are greyed.
- Book page list: shows only taken hours and your pick (no "open" rows), top to bottom; "Your booking" is now "Your pick · N hr" and "Free" is "Bonus hour · free", so rows are not mistaken for existing bookings.
- Phone only (640px and under): nav links, day and List/Timeline switchers, "How to book" and dialog close buttons are now at least 44px tall for easier tapping. Tablet and desktop are unchanged.
- README rewritten in English (was Taglish) and now mentions rescheduling in My booking.
- Book page: the time preview has the same List / Timeline switcher as the home page; on phones the day switcher fits without scrolling.
- Phone layout: open slots in the list view show the Book button beside the time, the reschedule link is a full-width card, and dialogs get a bottom-sheet grab handle.
- Split the project into `frontend/` (Vite + React) and `backend/` (Express + SQLite) folders, managed as npm workspaces. Commands are unchanged (`npm run dev`, `build`, `start`, `seed:demo`); run `npm install` after pulling. `.env` and `data/` stay at the project root.

### Added
- `npm run check:env`: pre-deployment checklist that prints PASS / WARN / FAIL per setting by name only (no values, no paths) and exits with code 1 on any FAIL.
- Backups: `npm run backup` (online-consistent database copy, gallery uploads and private receipts in a `dmg-backup-YYYYMMDD-HHMMSS` folder under `BACKUP_DIR`, default `backups/`, git-ignored; optional AES-256 `.7z` with `BACKUP_PASSPHRASE` and 7-Zip; keeps the newest per day for 30 days and per month for 6 months; `backup.log`), `npm run backup:verify -- <path>` (read-only integrity check and counts), `deploy/schedule-backup.ps1` (daily 04:30 Windows task, registered only after typing YES) and the restore steps in `deploy/restore.md`. New optional `BACKUP_DIR`, `BACKUP_PASSPHRASE` and `SEVENZIP_PATH`.
- GCash screenshot payments with no gateway and no fee. A customer chooses **Pay 50%** or **Pay 100%** ("Book for ₱…"); the booking is `pending` and holds its slot for `gcash_hold_minutes` (default 30) while the customer scans a QR with the exact amount (`POST /api/bookings/payment-qr`) and uploads a receipt screenshot (`POST /api/bookings/payment-proof`, JPEG/PNG/WebP, 15 MB, up to 3). "Pay later" (`POST /api/bookings/release`) frees the slot; with no screenshot in time the booking becomes `expired` and the slot is freed. A new `/booking/:code/pay` page, plus payment notes on My booking and the booking page, show where a payment stands (`payment` object and `stage` on every booking, `serverTime` for the countdown).
- Admin **GCash payments** page: every GCash booking with its screenshots (private, admin-only) and history. **Received & Confirmed**, **Not yet received** (no auto-cancel; the customer can upload again), balance recording for 50% bookings (**paid at the studio (cash)** or **paid in GCash**, which needs a screenshot) that marks the booking **PAID**, top-up when the total goes up, and **Refund recorded**. Backed by `/api/admin/payments/*`; a badge on the sidebar and `overview.paymentsWaiting` count screenshots to check. Each action is saved in an audit trail (optional `staffName`).
- Settings: upload the studio's GCash QR once (decoded in the browser, stored privately, only a masked summary is shown) with a "Test QR (₱1.00)" preview (`/api/admin/settings/gcash-qr`), plus `gcash_hold_minutes` and `receipt_retention_days` (default 60).
- Payment emails (confirmed, not yet received, hold expired) through Gmail with `SMTP_USER` and `SMTP_PASS`, sent only when the customer gave an email. Email is skipped when those are not set and never blocks an action. New optional `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT` and `PUBLIC_SITE_URL`.
- Email notifications to the studio inbox: one email for each new booking made on the website, each GCash receipt upload, and each customer cancel or reschedule online (not for walk-ins, Pay later, hold expiry or staff actions). Admin Settings has a new "Email notifications" section with the recipient (`notify_email`, empty = `SMTP_USER`), three switches (`notify_new_booking`, `notify_payment_proof`, `notify_customer_changes`, default on) and **Send test email** (`POST /api/admin/settings/test-email`, limited by the new `TEST_EMAIL_RATE_LIMIT`, default 5 per 10 minutes). `GET` and `PUT /api/admin/settings` now return `mail: { configured, notifyTo }`, `PUBLIC_SITE_URL` also adds an admin link to studio emails, and SMTP connections now time out (15 s to connect, 30 s idle).
- Receipt screenshots are stored in `RECEIPT_DIR` (default `data/private/receipts`, git-ignored) and deleted after `receipt_retention_days`.
- Tests for GCash payments, the QR code with amount and the mailer (`tests/gcash-payments.test.js`, `tests/emv.test.js`, `tests/mailer.test.js`); run with `node --test tests/*.test.js`.
- Contact details (address, landmark, map search, phone, email, Messenger, social links) are editable by the owner; `GET /api/site` returns them as `content.contact` and `PUT /api/admin/content/contact` saves them (unset values fall back to the site defaults).
- Gallery uploads: the owner can add, caption, reorder and delete "Inside the studio" photos (`/api/admin/gallery`, up to 24 photos, JPEG/PNG/WebP, 5 MB each), served from `/media/gallery/`. Files live in `UPLOAD_DIR` (default `data/uploads/`, git-ignored).
- Admin Today page: a month calendar above the rooms board that shows how many bookings each day has (orange when some are waiting for approval); tap a day to see that day's rooms. Backed by `GET /api/admin/calendar?month=YYYY-MM`.
- `GET /api/availability/month?month=YYYY-MM`: per-day status (open, few, full, closed) for a whole month, for calendars.
- Customers can reschedule from My booking: `POST /api/bookings/reschedule` moves the date and start time (same room and hours, same cutoff as cancelling), with an animated walkthrough and a "Need to reschedule?" link on the home page.
- `docs/API.md`: reference for every public and admin endpoint.
- `CHANGELOG.md`: this file.
- `tools/agents-api/`: local HTTP API to list and run the project agents through the Claude Agent SDK (list, run, stream events, cancel, history).
- GCash pay page reads the receipt screenshot in the customer's browser (OCR, no third-party service) and pre-fills the reference number and shows the amount found; staff see these as admin-only hints with a flag for a reference used on another booking (`X-Receipt-Ref`, `X-Receipt-Amount`, `payment.receiptCheck`).
- OCR engine files are copied from `node_modules` into `frontend/public/ocr` before `npm run dev` and `npm run build` (git-ignored, about 15 MB).

### Security
- `.env.example` now has a placeholder `ADMIN_PASSWORD` that the server rejects. The example password in earlier versions of `.env.example` is in the git history and therefore public: any install still using it must change it now.
- GCash receipts hold names and phone numbers, so they are stored outside `/media` in a private folder (the server refuses to start if `RECEIPT_DIR` is inside `UPLOAD_DIR` or `frontend/dist`), checked by file signature against the declared type, saved under random names, and only ever streamed to a logged-in admin (`nosniff`, `Content-Security-Policy: default-src 'none'`, `no-store`).
- The studio's GCash QR text (it holds the owner's account details) is stored apart from the ordinary settings and is never returned, logged or sent to the public; staff see a masked summary and customers see one drawn QR per booking.
- Customer uploads need the booking code and phone (sent in headers, not the URL), are rate limited per IP (`UPLOAD_RATE_LIMIT`, `LOOKUP_FAIL_LIMIT`), and the limit, booking and content-type checks run before the image is read, so an anonymous client cannot make the server buffer 15 MB per request.
- Gallery uploads are admin-only, limited to 5 MB and 24 photos, accept only JPEG, PNG and WebP (checked by file signature, no GIF or SVG), are stored under server-generated names outside the database, and are served with `nosniff`; `/media` cannot reach files outside the upload folder.

### Removed
- Admin Today page: the separate "Waiting for approval" list; waiting bookings now show beside the calendar for the picked day, and the count stays in the stats and the Bookings badge.
- Public Home and Book pages and the admin Today page no longer offer the List view; they show the timeline only. The admin Schedule page keeps both.

## [1.0.0]

### Added
- Public site: live schedule of the day (DAW style), rooms and rates, gallery, house rules, FAQ, map and contact.
- Three-step booking flow with automatic free-hour promo, booking code and `.ics` calendar download.
- "My booking" page to look up or cancel a booking with the code and mobile number.
- Admin dashboard: today, bookings (search, filters, confirm, decline, reschedule, notes), schedule with walk-ins and blocked time, rooms, and settings.
- Express and SQLite backend with server-side double-booking protection.
