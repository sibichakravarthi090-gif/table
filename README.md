# TableBook – Restaurant Table Booking System

> **Task ID:** WD-RES-003 · **Domain:** Table Booking – Food & Hospitality  
> **Company:** Data Alcott Systems · Web Development Internship (Project 2)

TableBook is a complete restaurant management dashboard that runs entirely in the browser. Staff can manage tables, take reservations, see a live floor plan, check availability, track customers, view a booking calendar and export reports. It is built with plain **HTML, CSS and JavaScript** – no frameworks, no build step, no backend.

| Dashboard | Floor plan |
|---|---|
| ![Dashboard](assets/images/screenshots/dashboard.png) | ![Floor plan](assets/images/screenshots/floor-plan.png) |

| Calendar | Dark mode |
|---|---|
| ![Calendar](assets/images/screenshots/calendar.png) | ![Dark mode](assets/images/screenshots/dark-mode.png) |

<p>
<img src="assets/images/screenshots/mobile-dashboard.png" alt="Mobile dashboard" width="220">
<img src="assets/images/screenshots/mobile-menu.png" alt="Mobile navigation menu" width="220">
</p>

---

## 1. Project objectives

1. Build a realistic, fully working table-booking application using only front-end technologies.
2. Prevent double bookings by checking time overlaps against existing reservations.
3. Keep tables, bookings and customers connected, so a change in one place updates everywhere (dashboard, floor plan, calendar, reports).
4. Persist all data in the browser with Local Storage.
5. Provide a professional, responsive interface for desktop, tablet and mobile.
6. Practise clean, modular, beginner-friendly code organisation.

## 2. Technologies used

| Technology | Used for |
|---|---|
| HTML5 | Page structure, forms, semantic layout |
| CSS3 | Design system (CSS variables), light/dark themes, responsive layout, animations |
| JavaScript (ES5-style, no modules) | All application logic |
| Local Storage | Saving data in the browser |
| Inline SVG | Icons and all charts (no chart library needed) |

No external libraries, fonts or CDN files are needed. The app works **offline**, even when `index.html` is opened directly from disk.

## 3. Features

**Required modules**

- **Dashboard** – total bookings, today's reservations, available / occupied / reserved tables, occupancy %, revenue (today / week / month / all time), recent bookings, upcoming reservations, status overview (donut chart), booking and revenue trend charts. Everything is recalculated from live data.
- **Table management** – add, edit, delete, view, search, filter by type / status / floor; card and list views. Six table types, four statuses.
- **Booking management** – create, view, edit, cancel; search; filter by date range and status; full validation; status workflow (Pending → Confirmed → Seated → Completed, plus Cancelled / No-Show).
- **Double-booking prevention** – a table cannot be booked for overlapping time windows, and the same guest cannot hold two overlapping bookings. Back-to-back bookings (one ends exactly when the next starts) are allowed.
- **Floor plan** – every table drawn as a visual element with its name, seat count, status colour and chairs; click a table to see its details and today's bookings; floors switch with tabs; status legend; updates instantly when bookings change.
- **Customer management** – add, edit, delete, search, sort, profile with booking history, visits, last visit, spend, cancellations and preferences.
- **Real-time availability** – choose date, time, guests, duration and table type; available tables are calculated from existing bookings (best-fit first), a day-long strip shows free tables for every time slot, unavailable tables list the reason, and you can book straight from a result.
- **Booking calendar** – monthly view, previous / next / Today, status-coloured booking chips, click a booking for details, "+" on a day (or the New booking button) to create a booking.
- **Automated confirmations (simulated)** – creating or confirming a booking generates a confirmation message with customer name, table, date and time, shows it in a dialog, and adds a notification. **No real email is ever sent** – every message is labelled as simulated.
- **Reports** – Bookings, Table occupancy, Revenue, Customers, Status summary; date filters with quick ranges; **CSV export** for every report; **Print / Save as PDF** through the browser's print dialog.
- **Login & registration** – simulated front-end authentication with three roles (Admin, Manager, Staff) and role-based navigation.

**Bonus features**

Booking reminders · Waitlist (with "table now free" matching and one-click conversion to a booking) · Special-occasion tracking · Simulated email / SMS notifications · Dark mode · Customer preferences · Dashboard charts · Notification panel · Admin user management · JSON backup download · "Reset demo data" button.

> **A note on statuses:** the brief lists five booking statuses. TableBook adds a sixth, **Completed**, so a finished meal can be recorded and its bill counted in revenue reports.

## 4. Demo login credentials

| Role | Username | Password | Can access |
|---|---|---|---|
| **Admin** | `admin` | `admin123` | Everything, including Users & data |
| **Manager** | `manager` | `manager123` | Everything except Users & data |
| **Staff** | `staff` | `staff123` | Dashboard, Bookings, Calendar, Availability, Waitlist, Floor plan, Customers |

On the login screen, the **Use** button next to each account fills in the form for you. You can also create a new account on the **Create account** tab.

Role details:

- **Staff** cannot open Tables, Reports or Users & data (the menu items are hidden and typing the address redirects to the dashboard).
- **Managers** can add / edit / delete tables and customers and open Reports.
- **Admins** can also add / edit / delete user accounts, download a backup and reset the demo data.

> ⚠️ **This is not real security.** The login is a front-end simulation for learning and demonstration. Usernames and passwords are stored in the browser's Local Storage **in plain text**, and anyone who can open the browser's developer tools can read or change them. A real application must verify credentials on a server and store only salted password hashes. Never enter a real password.

## 5. How to run the project

TableBook needs **no installation, no Node.js and no internet connection**.

### Option A – Open the file directly (simplest)

1. Unzip the project.
2. Double-click `index.html`. It opens in your browser and works.

### Option B – Visual Studio Code with Live Server (recommended for development)

1. Install [Visual Studio Code](https://code.visualstudio.com/).
2. Open VS Code → **File → Open Folder…** → choose the `TableBook` folder.
3. Open the **Extensions** panel (`Ctrl+Shift+X`), search for **Live Server** (by Ritwick Dey) and click **Install**.
4. Right-click `index.html` in the file explorer → **Open with Live Server**.
5. The app opens at `http://127.0.0.1:5500` and reloads automatically when you save a file.

### Option C – Python's built-in server

```bash
cd TableBook
python -m http.server 8000      # on some systems: python3
# then open http://localhost:8000
```

### First use

1. Sign in as **admin / admin123**.
2. Explore the Dashboard, then try **Bookings → New booking**.
3. If you ever want to start over: **Users & data → Reset demo data** (Admin only).

> **Tip:** Local Storage is kept **per browser and per address**. Opening the app with Live Server (`127.0.0.1:5500`) and by double-clicking (`file://`) gives two separate sets of data – this is normal.

## 6. Project structure

```
TableBook/
├── index.html              Login screen + application shell
├── css/
│   └── style.css           Design system, themes, components, responsive rules, print styles
├── js/
│   ├── utils.js            Date / time / validation / CSV helper functions
│   ├── data.js             Settings, constants, Local Storage wrapper, demo data, database
│   ├── ui.js               Icons, modals, toasts, form helpers, data tables, pagination
│   ├── charts.js           SVG line, bar and donut charts
│   ├── auth.js             Login, registration, logout, role permissions
│   ├── notifications.js    Notification panel, simulated emails, booking reminders
│   ├── availability.js     Overlap engine + "Availability" page
│   ├── tables.js           Table management + automatic table status
│   ├── floorplan.js        Interactive floor plan
│   ├── bookings.js         Booking CRUD, status workflow, confirmations
│   ├── customers.js        Customer management and profiles
│   ├── calendar.js         Monthly booking calendar
│   ├── waitlist.js         Waitlist management
│   ├── reports.js          Five reports, filters, CSV export, print
│   ├── dashboard.js        Dashboard statistics and charts
│   ├── users.js            Admin: user accounts and data tools
│   └── script.js           App controller: routing, navigation, theme, global events
├── assets/images/          Logo, favicon, screenshots
├── tests/                  Optional automated browser tests (see TESTING.md)
├── README.md
├── PROJECT_REPORT.md
├── TESTING.md
└── .gitignore
```

The brief suggested a structure with eight JavaScript files. TableBook uses those same files (`script.js`, `data.js`, `tables.js`, `bookings.js`, `customers.js`, `calendar.js`, `reports.js`, `auth.js`) **plus** nine smaller ones, so that no file grows too large. Scripts are loaded in a fixed order at the bottom of `index.html`, and each file adds its own part to one shared object called `TB`.

## 7. How data is stored

All data lives in your browser's **Local Storage** as JSON, using these keys (each begins with `tablebook.v1.`):

| Key | Contents |
|---|---|
| `tables` | `id, name, capacity, location, floor, type, status` |
| `bookings` | `id, table_id, customer_id, booking_date, booking_time, duration, party_size, status, special_requests` (+ `occasion`, `bill_amount`, timestamps) |
| `customers` | `id, name, email, phone, preferences, total_visits, last_visit` |
| `users` | `id, username, password, role` (+ name, email) |
| `waitlist`, `notifications` | Waitlist entries and the notification list |
| `session` | Which user is signed in |
| `theme` | `light` or `dark` |

How the pieces connect:

- A booking stores a `table_id` and a `customer_id`; names are always looked up from those IDs, so editing a customer or table is reflected in every booking.
- `total_visits` and `last_visit` are **calculated** from Seated / Completed bookings, so they can never drift out of sync.
- Table statuses (Available / Reserved / Occupied) are derived from today's bookings. **Out of Service** is set by hand. A table can also be pinned to a status by ticking *Keep this status manually*.
- IDs are unique and never reused: `T01…`, `BK-1001…`, `C-1001…`, `U-001…`.
- A table or customer that has **upcoming bookings cannot be deleted** – you are told which bookings to cancel first.

**Demo data.** On first launch the app creates 15 tables, 20 customers and a few hundred bookings spread from 30 days ago to 14 days ahead, relative to today, so the dashboard and charts look realistic. The data is generated from a fixed seed, so it is repeatable. **Reset demo data** recreates it.

**Corrupted or missing data.** If stored data is damaged (for example, edited by hand), the app falls back to fresh demo data instead of crashing. If the browser blocks Local Storage, the app keeps working in memory and warns you that changes will not survive a refresh.

**Backup.** Admins can download all data as a JSON file from **Users & data**.

## 8. Customising the restaurant

Open `js/data.js` and edit the `TB.config` block at the top:

```js
restaurant: 'Violet Spoon Bistro',   // name shown in the sidebar and in messages
currency: '₹',
openTime: '11:00',  closeTime: '23:30',   // booking hours
slotStep: 30,                              // minutes between time slots
durations: [60, 90, 120, 150, 180],
reminderLeadMin: 120,                      // reminders appear this many minutes before a booking
```

After changing the demo data in `data.js`, use **Reset demo data** (or clear the site's Local Storage) to see the change.

## 9. Deploying to GitHub Pages

GitHub Pages hosts static sites for free – perfect for TableBook.

1. Create an account at [github.com](https://github.com) and click **New repository**. Name it, for example, `tablebook`. Keep it **Public** (free GitHub Pages needs a public repository on most plans). Do **not** add a README, because the project already has one.
2. Upload the project. With Git installed, open a terminal **inside the TableBook folder**:
   ```bash
   git init
   git add .
   git commit -m "TableBook – restaurant table booking system"
   git branch -M main
   git remote add origin https://github.com/<your-username>/tablebook.git
   git push -u origin main
   ```
   *(No Git? On the repository page choose **Add file → Upload files**, drag in the **contents** of the TableBook folder – so that `index.html` sits at the top level – and click **Commit changes**.)*
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment → Source**, choose **Deploy from a branch**. Select branch **main** and folder **/ (root)**, then click **Save**.
5. Wait one to two minutes. Your site appears at  
   `https://<your-username>.github.io/tablebook/`
6. Sign in with the demo credentials above.

Notes: all file paths in the project are relative, so it works under the `/tablebook/` sub-path with no changes. Each visitor's data is stored only in **their own** browser – visitors do not see each other's bookings.

## 10. Testing

The project was tested in a real Chrome browser (automated with Playwright): 117 functional checks and 58 layout checks passed in the final run. `TESTING.md` lists exactly what was tested, the bugs that were found and fixed, and – just as important – **what was not tested**.

To run the optional tests yourself (needs Node.js 18+):

```bash
cd tests
npm install
npx playwright-core install chromium
npm test
```

## 11. Known limitations

- **Front-end only.** There is no server, so data exists only in one browser; there is no real multi-user sync.
- **Authentication is simulated** and not secure (see section 4).
- **Emails and SMS are simulated.** Nothing is sent anywhere.
- **PDF export** uses the browser's *Print → Save as PDF*; there is no custom PDF generator.
- Table status is calculated when the page loads, after each change, and once a minute while the app is open.
- The floor plan arranges tables automatically by location and floor; tables cannot be dragged to custom positions.

## 12. Browser support

Built for current versions of Chrome, Edge, Firefox and Safari. It was automatically tested in **Chrome only**.

---

*Built for the Data Alcott Systems Web Development Internship.*
