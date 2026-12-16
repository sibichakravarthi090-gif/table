# TableBook – Testing Report

This document says honestly what was tested, how, what failed, and what was **not** tested.

## How testing was done

- **Environment:** Google Chrome (headless) controlled by Playwright, loading `index.html` directly from disk (`file://`), exactly as a student would open it.
- **Two automated suites** (both are in the `tests/` folder and can be re-run):
  - `functional.js` – drives the real interface: clicks, typing, forms, downloads, page reloads.
  - `mobile.js` – checks layout and navigation at three viewport sizes: phone 390×844, small phone 320×640 and tablet 820×1180.
- **Visual checks:** screenshots of every page were opened and looked at (desktop, dark mode, phone, tablet).
- **Console monitoring:** every run records all console errors and warnings.
- **Final results**

| Suite | Checks | Passed |
|---|---|---|
| Functional | 117 | 117 |
| Mobile / tablet layout | 58 | 58 |

Plus: all 10 pages loaded and rendered with zero console errors, and a separate script verified reminders, print styles and keyboard handling.

## The 15 required test areas

| # | Requirement | How it was tested | Result |
|---|---|---|---|
| 1 | Adding a table | Empty form, duplicate name, type/capacity mismatch rejected; valid table saved with unique ID, appears in list and Local Storage | Pass |
| 2 | Editing a table | Name, floor and location changed and saved | Pass |
| 3 | Deleting a table | Deleted a free table; deleting a table with upcoming bookings is blocked with an explanation | Pass |
| 4 | Creating a booking | Validation of empty form, bad phone, bad email, too many guests, past date, closing time; valid booking saved, new customer auto-created, confirmation shown, notification created | Pass |
| 5 | Editing a booking | Time, occasion and requests changed; edit into a clash is rejected | Pass |
| 6 | Cancelling a booking | Status becomes Cancelled, record kept, cancellation notification created, table becomes available again | Pass |
| 7 | Preventing double bookings | Overlap inside an existing booking blocked; booking that ends exactly when another starts allowed; same guest cannot hold two overlapping bookings; auto-assign skips the busy table | Pass |
| 8 | Checking availability | 14 of 15 tables free on an empty day (1 out of service); 7 guests → only the two 8-seaters; count drops as bookings are added; cancelled bookings free the table; past dates rejected | Pass |
| 9 | Adding / editing customers | Validation, duplicate phone rejected, add, edit, search, profile with booking history, delete, delete blocked with upcoming bookings | Pass |
| 10 | Viewing the booking calendar | Chips shown, next / previous / Today navigation, status colours differ, clicking a booking opens details, create-from-calendar prefills the date | Pass |
| 11 | Updating dashboard statistics | Total and today's bookings +1 after creating; seating a guest moves the table from Reserved to Occupied; completing with a bill raises today's revenue by exactly that amount; floor plan colour follows each step; customer visits and last visit update | Pass |
| 12 | Exporting reports | CSV downloaded for all five reports and its contents inspected; date filters change the result set; an invalid range shows an error | Pass |
| 13 | Login and logout | Wrong / empty credentials, demo buttons, registration validation, new account login, logout, session after refresh, Staff and Manager menus, direct address of a forbidden page redirects | Pass |
| 14 | Saving data after refresh | Bookings, customers and tables identical after reload; created booking still visible; theme remembered; corrupted storage recovers | Pass |
| 15 | Responsive mobile navigation | Hamburger opens the menu, a link navigates and closes it, tapping the dark overlay closes it, at 390, 320 and 820 px | Pass |

Also covered: waitlist (add, convert to booking, marked Booked), notification panel (open, read, mark all read, simulated email preview), dark mode toggle, admin user management (add; cannot delete own account), backup download, reset demo data, reminders (created once, no duplicates), print stylesheet, keyboard (Escape closes dialogs, Tab stays inside dialogs), and **no horizontal overflow on any of the 10 pages at any tested size**.

## Bugs found by testing, and fixed

1. **Large dialogs collapsed on screen (real bug).** The booking form's size class `lg` clashed with an unrelated style used by the availability legend, shrinking the dialog to a 12-pixel box. The desktop click-tests still passed (the elements existed), but the mobile layout test noticed the submit button was off-screen, and a screenshot confirmed it. Fixed by renaming the legend class.
2. **Dialog autofocus could steal keystrokes (real bug).** The dialog moved keyboard focus to its first field 30 ms after opening, even if the user had already started typing elsewhere in it. It now only sets focus when nothing inside the dialog has focus.
3. **Calendar toolbar overflowed at 320 px (regression).** A styling tweak I made to line up the toolbar introduced overflow on the smallest phone. The mobile suite caught it and the toolbar now wraps on phones.

Several early test failures were mistakes in the tests, not the app (an ambiguous selector matching a hidden form, a wrong overlap calculation, and a wrong expectation that a table would go Available → Occupied when it correctly went Reserved → Occupied). They were corrected in the tests. One Playwright quirk – its `fill()` command occasionally inserts a shortened phone number – was confirmed to be a test-tool issue by typing real keystrokes into the same field 6 times without error.

## What was NOT tested

Please keep these in mind before relying on the project:

- **Other browsers.** Only Chrome was run. Firefox, Safari and Edge were not tested.
- **Real devices.** Phones and tablets were *emulated* with Chrome viewport sizes and touch events. Nothing was tried on a physical phone, so on-screen keyboards, notches and real touch behaviour are unverified.
- **Accessibility.** The code uses labels, roles, focus handling and keyboard support, but no screen-reader testing or formal accessibility audit (WCAG) was done.
- **Blocked Local Storage.** The in-memory fallback exists in the code but was not run. Corrupted storage was tested.
- **Several tabs open at once** editing the same data.
- **Time-dependent behaviour across time.** The once-a-minute refresh timer, reminders at different times of day, and behaviour across midnight or in other time zones were not exercised over real elapsed time; reminders and statuses were tested at the moment the tests ran. Tests that depend on "now" are skipped automatically if the restaurant is closed for new bookings at that moment.
- **PDF output.** The print stylesheet was verified, but the browser's *Save as PDF* result was not generated or inspected.
- **Large data volumes** (thousands of bookings) and performance.
- **GitHub Pages deployment** itself – the instructions were written but not carried out. Paths are all relative, so it is expected to work.

## Running the tests yourself

```bash
cd tests
npm install
npx playwright-core install chromium     # downloads a test browser (once)
npm test                                  # runs both suites
```

Use `npm run test:functional` or `npm run test:mobile` for one suite. Results, screenshots and downloaded CSV files are written to `tests/output/` (ignored by Git). To use an already-installed Chrome, set the `CHROME_PATH` environment variable to its executable.

Tests create bookings dated today and about six weeks ahead; they run in a fresh private browser each time and never touch your own data.
