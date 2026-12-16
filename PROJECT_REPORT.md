# Project Report – TableBook: Restaurant Table Booking System

**Task ID:** WD-RES-003 · **Domain:** Table Booking – Food & Hospitality  
**Organisation:** Data Alcott Systems · **Programme:** Web Development Internship (Project 2)  
**Prepared by:** *[Your name]* · **Date:** *[Submission date]*

## 1. Introduction

Restaurants lose money when tables are double-booked, when staff cannot see at a glance which tables are free, and when customer details are scattered across notebooks and messages. TableBook is a web application that brings reservations, tables, customers and reports into one dashboard. It runs completely in the browser: all data is held in JavaScript arrays and objects and saved in Local Storage, so it needs no server or database and can be hosted for free on GitHub Pages.

## 2. Objective

- Build a complete, working table-booking system using HTML, CSS and JavaScript, where every button and form does real work.
- Prevent double bookings by comparing time windows, not just start times.
- Keep tables, bookings and customers linked so that every screen stays consistent.
- Provide role-based access for Admin, Manager and Staff, clearly described as a simulation.
- Deliver a responsive, professional interface in the required purple colour scheme.
- Test the application properly and report honestly on what was and was not verified.

## 3. Technologies used

| Area | Choice and reason |
|---|---|
| HTML5 | Semantic structure and native form controls (date, number, tel, email) |
| CSS3 | CSS variables for the #8B5CF6 / white / #EDE7FF palette and for light and dark themes; Grid and Flexbox for responsive layouts; no framework |
| JavaScript | Plain scripts organised into 17 small files sharing one `TB` object; works even when opened from disk |
| Local Storage | Persists tables, bookings, customers, users, waitlist and settings |
| Inline SVG | Icons and three chart types (line, bar, donut) written by hand, so the app needs no libraries or internet |
| Playwright + Chrome | Automated testing of the real interface |

React, Bootstrap and Tailwind were deliberately not used: the project is small enough that plain code is easier for a beginner to read, and it removes any build step.

## 4. Features implemented

**All ten required modules** were completed:

1. **Dashboard** – bookings, occupancy, table counts, revenue, recent and upcoming bookings, status chart and two trend charts, all computed live.
2. **Table management** – full CRUD, search, filters, six table types, four statuses, safe deletion.
3. **Booking management** – create, edit, cancel, search, date and status filters, validation, and a status workflow.
4. **Floor plan** – an interactive visual plan with status colours, selection, details, a legend, and live updates.
5. **Customer management** – CRUD, search, profiles, booking history, preferences, calculated visit counts.
6. **Real-time availability** – checks any date, time, party size and table type against real bookings, with a whole-day slot view and reasons for unavailable tables.
7. **Booking calendar** – monthly view with navigation, status colours, booking details and create-from-calendar.
8. **Simulated confirmations** – confirmation message, dialog and notification; clearly labelled as simulated.
9. **Reports** – five reports with date filters, CSV export and print-to-PDF.
10. **Login and registration** – three roles with role-based menus and page protection.

**Bonus features:** booking reminders, waitlist, special-occasion tracking, simulated email and SMS, dark mode, customer preferences, dashboard charts, a notification panel, user management, JSON backup and a demo-data reset.

One design decision to note: a sixth booking status, **Completed**, was added to the five required so that finished meals and their bills can be recorded for revenue reporting.

## 5. Learning outcomes

- **Modelling related data.** Storing IDs instead of copies (a booking holds `table_id` and `customer_id`) keeps every screen consistent, and calculating values such as total visits from bookings prevents them going out of date.
- **Interval logic.** Two bookings clash only when `startA < endB` and `startB < endA`. This one rule correctly allows back-to-back bookings and blocks every overlap.
- **Working with dates and times.** Using local date strings (`YYYY-MM-DD`) and minutes-since-midnight avoids time-zone surprises.
- **Validation and error handling.** Checking every input, showing clear messages next to the field, escaping user text before putting it into the page, and recovering from damaged stored data.
- **Responsive design.** CSS Grid, media queries, and turning tables into stacked cards on phones.
- **Code organisation.** Splitting an application into focused files with one clear responsibility each.
- **Professional testing.** Writing automated browser tests, reading screenshots, and recording honestly what has not been verified.

## 6. Challenges faced

- **Keeping everything in sync.** A booking change must update the table status, the floor plan, the customer's visits, the calendar, the dashboard and the reports. This was solved by deriving values from one source of truth instead of storing copies.
- **Double-booking edge cases.** Besides simple overlaps, the system had to handle editing a booking (ignoring itself), cancelled bookings (which free the table), the same guest booking two tables at once, and visits that would run past closing time.
- **Automatic table status.** A table's status depends on the current time, so it is calculated from today's bookings and refreshed after changes and every minute, with a manual override and an "Out of Service" state.
- **A hidden styling clash.** A reusable class name (`lg`) was accidentally used for two different things, which shrank the large booking dialog to a tiny box. The click-based tests still passed; it was found only because the mobile test checked that the submit button was actually on screen. This was a useful lesson that passing tests are not the same as a correct-looking page, so screenshots must be reviewed too.
- **Honest scope.** Authentication and emails cannot be real in a front-end project. They are clearly labelled as simulations in the interface and documentation instead of pretending otherwise.

## 7. Conclusion

TableBook meets the project brief: all required modules are implemented and working, the bonus features are included, and the interface is responsive and consistent. Automated tests in Chrome covered all fifteen required test areas, with 117 functional and 58 layout checks passing; the testing report lists the bugs that were found and fixed, and the areas that remain untested (other browsers, real phones, accessibility audits and long-running time behaviour). The project is a solid base that could later grow into a full system by adding a server, a database, real authentication and real email delivery.
