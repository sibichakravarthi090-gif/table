/* ==========================================================================
   data.js – settings, constants, Local Storage wrapper, demo (seed) data
   and the "database" (plain JavaScript arrays that are saved to Local Storage).

   Data model
     tables:   id, name, capacity, location, status, floor, type
     bookings: id, table_id, customer_id, booking_date, booking_time, duration,
               party_size, status, special_requests   (+ occasion, bill_amount, ...)
     customers: id, name, email, phone, preferences, total_visits, last_visit
     users:    id, username, password, role
   ========================================================================== */
(function () {
  'use strict';
  var U = TB.util;

  /* ---------- settings ---------- */
  TB.config = {
    appName: 'TableBook',
    restaurant: 'Violet Spoon Bistro',
    currency: '₹',
    openTime: '11:00',        // first booking slot
    closeTime: '23:30',       // every booking must end by this time
    slotStep: 30,             // minutes between booking slots
    durations: [60, 90, 120, 150, 180],
    defaultDuration: 90,
    reminderLeadMin: 120,     // reminders are generated this many minutes before a booking
    perGuestEstimate: 650,    // used to pre-fill the bill amount when completing a booking
    vipMultiplier: 1.6,
    storageVersion: 1
  };

  /* ---------- lists used by forms and filters ---------- */
  TB.const = {
    TABLE_TYPES: ['2-Seater', '4-Seater', '6-Seater', '8-Seater', 'VIP Table', 'Outdoor Table'],
    SEATER_CAPACITY: { '2-Seater': 2, '4-Seater': 4, '6-Seater': 6, '8-Seater': 8 },
    TABLE_STATUSES: ['Available', 'Reserved', 'Occupied', 'Out of Service'],
    // "Completed" is added to the five required statuses so a finished meal can be recorded.
    BOOKING_STATUSES: ['Pending', 'Confirmed', 'Seated', 'Completed', 'Cancelled', 'No-Show'],
    BLOCKING_STATUSES: ['Pending', 'Confirmed', 'Seated'],   // statuses that hold a table
    OCCASIONS: ['None', 'Birthday', 'Anniversary', 'Business Meeting', 'Date Night', 'Family Gathering', 'Celebration'],
    FLOORS: ['Ground Floor', 'First Floor', 'Second Floor', 'Rooftop'],
    LOCATIONS: ['Main Hall', 'Window Side', 'Family Section', 'VIP Lounge', 'Garden Patio', 'Bar Area', 'Rooftop Terrace'],
    ROLES: ['Admin', 'Manager', 'Staff'],
    WAITLIST_STATUSES: ['Waiting', 'Notified', 'Booked', 'Removed'],
    // Colours used by the SVG charts (the badges use the same colours in CSS)
    STATUS_COLORS: {
      'Pending': '#F59E0B', 'Confirmed': '#8B5CF6', 'Seated': '#10B981',
      'Completed': '#0EA5E9', 'Cancelled': '#EF4444', 'No-Show': '#6B7280'
    }
  };

  /* ---------- Local Storage wrapper ---------- */
  // If Local Storage is blocked (some private modes) the app keeps working in
  // memory and shows a warning that changes will not survive a refresh.
  TB.store = (function () {
    var NS = 'tablebook.v1.';
    var mem = {};
    var ok = true;
    try {
      localStorage.setItem(NS + '__test', '1');
      localStorage.removeItem(NS + '__test');
    } catch (e) { ok = false; }

    return {
      isPersistent: function () { return ok; },
      get: function (key, fallback) {
        try {
          var raw = ok ? localStorage.getItem(NS + key) : mem[key];
          if (raw === null || raw === undefined) return fallback;
          return JSON.parse(raw);
        } catch (e) {
          console.warn('TableBook: stored "' + key + '" could not be read, using defaults instead.');
          return fallback;
        }
      },
      set: function (key, value) {
        var raw = JSON.stringify(value);
        if (ok) {
          try { localStorage.setItem(NS + key, raw); return true; }
          catch (e) { ok = false; }   // quota exceeded or blocked -> fall back to memory
        }
        mem[key] = raw;
        return false;
      },
      remove: function (key) {
        try { if (ok) localStorage.removeItem(NS + key); } catch (e) { /* ignore */ }
        delete mem[key];
      }
    };
  })();

  /* ---------- demo data ---------- */
  var SEED_TABLES = [
    // id, name, capacity, location, floor, type, status
    ['T01', 'Table 1', 2, 'Window Side', 'Ground Floor', '2-Seater'],
    ['T02', 'Table 2', 2, 'Window Side', 'Ground Floor', '2-Seater'],
    ['T03', 'Table 3', 4, 'Main Hall', 'Ground Floor', '4-Seater'],
    ['T04', 'Table 4', 4, 'Main Hall', 'Ground Floor', '4-Seater'],
    ['T05', 'Table 5', 4, 'Main Hall', 'Ground Floor', '4-Seater'],
    ['T06', 'Table 6', 6, 'Main Hall', 'Ground Floor', '6-Seater'],
    ['T07', 'Table 7', 8, 'Main Hall', 'Ground Floor', '8-Seater'],
    ['T08', 'Table 8', 4, 'Family Section', 'First Floor', '4-Seater'],
    ['T09', 'Table 9', 4, 'Family Section', 'First Floor', '4-Seater'],
    ['T10', 'Table 10', 6, 'Family Section', 'First Floor', '6-Seater'],
    ['T11', 'VIP 1', 6, 'VIP Lounge', 'First Floor', 'VIP Table'],
    ['T12', 'VIP 2', 8, 'VIP Lounge', 'First Floor', 'VIP Table'],
    ['T13', 'Patio 1', 4, 'Garden Patio', 'Ground Floor', 'Outdoor Table'],
    ['T14', 'Patio 2', 4, 'Garden Patio', 'Ground Floor', 'Outdoor Table'],
    ['T15', 'Patio 3', 6, 'Garden Patio', 'Ground Floor', 'Outdoor Table']
  ];

  var SEED_CUSTOMERS = [
    // name, email, phone, preferences
    ['Arjun Mehta', 'arjun.mehta@example.com', '98410 22031', 'Prefers window seating. Vegetarian.'],
    ['Priya Raman', 'priya.raman@example.com', '99620 14577', 'Quiet corner table. Celebrates birthdays here.'],
    ['Karthik Subramanian', 'karthik.s@example.com', '97910 55832', 'No onion, no garlic (Jain diet).'],
    ['Ananya Iyer', 'ananya.iyer@example.com', '98840 67123', 'Vegan options. Needs a high chair for a toddler.'],
    ['Rahul Verma', 'rahul.verma@example.com', '90030 41268', 'Business lunches. Likes private tables.'],
    ['Sneha Pillai', 'sneha.pillai@example.com', '98943 70215', 'Peanut allergy – inform the kitchen.'],
    ['Vikram Nair', 'vikram.nair@example.com', '94440 88001', 'Prefers the outdoor patio.'],
    ['Divya Krishnan', 'divya.k@example.com', '99400 12789', 'Loves dessert platters.'],
    ['Mohammed Farhan', 'farhan.m@example.com', '98650 30417', 'Halal only. Usually books for large family groups.'],
    ['Lakshmi Narayanan', 'lakshmi.n@example.com', '97870 25644', 'Needs a wheelchair-accessible table.'],
    ['Suresh Kumar', 'suresh.kumar@example.com', '98420 91356', 'Regular guest. Prefers Table 3.'],
    ['Meera Joshi', 'meera.joshi@example.com', '99940 63018', 'Gluten-free menu.'],
    ['Rohan Das', 'rohan.das@example.com', '98400 74529', ''],
    ['Kavya Reddy', 'kavya.reddy@example.com', '90420 18873', 'Anniversary dinners. Likes a candlelit table.'],
    ['Aditya Singh', 'aditya.singh@example.com', '98947 52260', 'Prefers an early dinner around 7 PM.'],
    ['Pooja Sharma', 'pooja.sharma@example.com', '96770 31945', 'Vegetarian. Mild spice only.'],
    ['Nisha Thomas', 'nisha.thomas@example.com', '98430 87714', 'Seafood lover.'],
    ['Imran Sheikh', 'imran.sheikh@example.com', '99520 46032', ''],
    ['Deepa Menon', 'deepa.menon@example.com', '98941 29086', 'Prefers the VIP Lounge for group events.'],
    ['Sanjay Gupta', 'sanjay.gupta@example.com', '97500 63871', 'Corporate account – invoice required.']
  ];

  var SEED_REQUESTS = ['', '', '', '', '', 'Window seat please', 'Need a high chair for a toddler', 'Birthday cake will be brought along',
    'Vegetarian menu for the group', 'Quiet table, please', 'Please arrange a wheelchair-accessible table', 'Allergy: peanuts', 'Extra chairs for kids'];

  function seedUsers() {
    var now = U.isoNow();
    return [
      { id: 'U-001', username: 'admin', password: 'admin123', role: 'Admin', name: 'Rajesh Kumar', email: 'admin@example.com', created_at: now },
      { id: 'U-002', username: 'manager', password: 'manager123', role: 'Manager', name: 'Priya Nair', email: 'manager@example.com', created_at: now },
      { id: 'U-003', username: 'staff', password: 'staff123', role: 'Staff', name: 'Karan Patel', email: 'staff@example.com', created_at: now }
    ];
  }

  // Builds tables, customers, bookings, waitlist and notifications.
  // Dates are relative to "today", so the demo always looks current.
  function buildSeed() {
    var today = U.todayStr();
    var nowM = U.nowMin();
    var rnd = U.rng(20261213);
    var pick = function (list) { return list[Math.floor(rnd() * list.length)]; };

    var tables = SEED_TABLES.map(function (t) {
      return {
        id: t[0], name: t[1], capacity: t[2], location: t[3], floor: t[4], type: t[5],
        status: t[0] === 'T14' ? 'Out of Service' : 'Available',
        auto_status: 'Available'
      };
    });

    var customers = SEED_CUSTOMERS.map(function (c, i) {
      return {
        id: 'C-' + (1001 + i), name: c[0], email: c[1], phone: c[2], preferences: c[3],
        total_visits: 0, last_visit: '', created_at: U.addDays(today, -60 - i) + 'T10:00:00'
      };
    });

    var bookings = [];
    var lunch = ['12:00', '12:30', '13:00', '13:30', '14:00'];
    var dinner = ['19:00', '19:30', '20:00', '20:30', '21:00', '21:30'];
    var sizes = [2, 2, 2, 2, 3, 4, 4, 4, 5, 6, 6, 8];
    var durations = [60, 90, 90, 120];
    var counter = 1001;

    function occupies(status) { return status !== 'Cancelled' && status !== 'No-Show'; }
    function overlaps(aS, aE, bS, bE) { return aS < bE && bS < aE; }

    for (var off = -30; off <= 14; off++) {
      var date = U.addDays(today, off);
      var dow = U.parseDate(date).getDay();
      var busy = dow === 0 || dow === 5 || dow === 6;
      var count = busy ? 7 + Math.floor(rnd() * 4) : 4 + Math.floor(rnd() * 3);

      for (var i = 0; i < count; i++) {
        var time = rnd() < 0.35 ? pick(lunch) : pick(dinner);
        var duration = pick(durations);
        var party = pick(sizes);
        var start = U.toMin(time), end = start + duration;

        // Decide the status first, relative to "now"
        var status, r = rnd();
        if (date < today) {
          status = r < 0.80 ? 'Completed' : r < 0.89 ? 'Cancelled' : r < 0.95 ? 'No-Show' : 'Completed';
        } else if (date === today) {
          if (end <= nowM) status = r < 0.9 ? 'Completed' : 'No-Show';
          else if (start <= nowM) status = 'Seated';
          else status = r < 0.7 ? 'Confirmed' : 'Pending';
        } else {
          status = r < 0.68 ? 'Confirmed' : r < 0.9 ? 'Pending' : 'Cancelled';
        }

        var customer = pick(customers);

        // Find a table that fits and is free (only matters if the booking holds a table)
        var chosen = null;
        var candidates = tables.filter(function (t) { return t.status !== 'Out of Service' && t.capacity >= party; })
          .sort(function (a, b) { return a.capacity - b.capacity; });
        if (occupies(status)) {
          var customerBusy = bookings.some(function (b) {
            return b.customer_id === customer.id && b.booking_date === date && occupies(b.status) &&
              overlaps(start, end, U.toMin(b.booking_time), U.toMin(b.booking_time) + b.duration);
          });
          if (customerBusy) continue;
          for (var k = 0; k < candidates.length && !chosen; k++) {
            var t = candidates[k];
            var clash = bookings.some(function (b) {
              return b.table_id === t.id && b.booking_date === date && occupies(b.status) &&
                overlaps(start, end, U.toMin(b.booking_time), U.toMin(b.booking_time) + b.duration);
            });
            if (!clash) chosen = t;
          }
        } else {
          chosen = candidates[0] || null;
        }
        if (!chosen) continue;

        var createdDay = U.addDays(date, -(1 + Math.floor(rnd() * 6)));
        var createdMin = 540 + Math.floor(rnd() * 600);
        if (createdDay >= today) { createdDay = today; createdMin = Math.min(createdMin, Math.max(0, nowM - 5)); }

        var bill = 0;
        if (status === 'Completed') {
          bill = Math.round(party * (450 + rnd() * 450) * (chosen.type === 'VIP Table' ? TB.config.vipMultiplier : 1) / 10) * 10;
        }

        bookings.push({
          id: 'BK-' + counter++,
          table_id: chosen.id,
          customer_id: customer.id,
          booking_date: date,
          booking_time: time,
          duration: duration,
          party_size: party,
          status: status,
          special_requests: pick(SEED_REQUESTS),
          occasion: rnd() < 0.12 ? pick(TB.const.OCCASIONS.slice(1)) : 'None',
          bill_amount: bill,
          reminder_notified: date <= today,
          created_at: createdDay + 'T' + U.toTime(createdMin) + ':00',
          updated_at: createdDay + 'T' + U.toTime(createdMin) + ':00'
        });
      }
    }

    var waitlist = [
      { id: 'WL-001', name: 'Ritu Malhotra', phone: '98840 33412', party_size: 4, date: today, time: '20:00', preferred_type: 'Any', status: 'Waiting', notes: 'Prefers indoor seating.', created_at: U.isoNow() },
      { id: 'WL-002', name: 'Harish Babu', phone: '99620 70815', party_size: 2, date: today, time: '19:30', preferred_type: '2-Seater', status: 'Waiting', notes: '', created_at: U.isoNow() },
      { id: 'WL-003', name: 'Fatima Begum', phone: '97910 24680', party_size: 6, date: U.addDays(today, 1), time: '20:30', preferred_type: 'Any', status: 'Waiting', notes: 'Family dinner.', created_at: U.isoNow() }
    ];

    var notifications = [
      { id: 'N-0002', type: 'system', title: 'Demo data loaded', message: 'Sample tables, customers and bookings were created so you can explore every module.', time: U.isoNow(), read: false },
      { id: 'N-0001', type: 'system', title: 'Welcome to TableBook', message: 'Emails and SMS in this app are simulated – nothing is actually sent.', time: U.isoNow(), read: false }
    ];

    return { tables: tables, customers: customers, bookings: bookings, waitlist: waitlist, notifications: notifications };
  }

  /* ---------- the database ---------- */
  var COLLECTIONS = ['tables', 'bookings', 'customers', 'users', 'waitlist', 'notifications'];

  function cleanList(v) {
    return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object' && x.id; }) : null;
  }

  // Makes sure every booking has usable values even if saved data was edited by hand.
  function normalizeBooking(b) {
    b.duration = Number(b.duration) > 0 ? Number(b.duration) : TB.config.defaultDuration;
    b.party_size = Number(b.party_size) > 0 ? Number(b.party_size) : 1;
    if (TB.const.BOOKING_STATUSES.indexOf(b.status) === -1) b.status = 'Pending';
    if (!U.parseDate(b.booking_date)) b.booking_date = U.todayStr();
    if (isNaN(U.toMin(b.booking_time))) b.booking_time = '19:00';
    b.special_requests = b.special_requests || '';
    b.occasion = b.occasion || 'None';
    b.bill_amount = Number(b.bill_amount) || 0;
    return b;
  }

  function normalizeTable(t) {
    t.capacity = Number(t.capacity) > 0 ? Number(t.capacity) : 2;
    if (TB.const.TABLE_STATUSES.indexOf(t.status) === -1) t.status = 'Available';
    if (!t.auto_status) t.auto_status = t.status === 'Out of Service' ? 'Available' : t.status;
    t.location = t.location || 'Main Hall';
    t.floor = t.floor || 'Ground Floor';
    return t;
  }

  TB.db = {
    tables: [], bookings: [], customers: [], users: [], waitlist: [], notifications: [],

    load: function () {
      var S = TB.store;
      var data = {};
      COLLECTIONS.forEach(function (name) { data[name] = cleanList(S.get(name, null)); });
      var versionOk = S.get('version', null) === TB.config.storageVersion;

      if (!data.tables || !data.bookings || !data.customers || !versionOk) {
        var seed = buildSeed();           // first run (or damaged data): start from the demo data
        data.tables = seed.tables; data.bookings = seed.bookings; data.customers = seed.customers;
        data.waitlist = seed.waitlist; data.notifications = seed.notifications;
        S.set('version', TB.config.storageVersion);
        this._fresh = true;
      }
      if (!data.waitlist) data.waitlist = [];
      if (!data.notifications) data.notifications = [];
      if (!data.users || !data.users.length) data.users = seedUsers();

      this.tables = data.tables.map(normalizeTable);
      this.bookings = data.bookings.map(normalizeBooking);
      this.customers = data.customers;
      this.users = data.users;
      this.waitlist = data.waitlist;
      this.notifications = data.notifications;
      this.saveAll();
      this.recomputeCustomerStats();
    },

    save: function (name) { return TB.store.set(name, this[name]); },

    saveAll: function () {
      var self = this;
      COLLECTIONS.forEach(function (n) { self.save(n); });
    },

    // Re-creates demo tables, customers, bookings, waitlist and notifications.
    // User accounts are kept so the person who clicked reset stays signed in.
    resetDemo: function () {
      var seed = buildSeed();
      this.tables = seed.tables; this.bookings = seed.bookings; this.customers = seed.customers;
      this.waitlist = seed.waitlist; this.notifications = seed.notifications;
      this.saveAll();
      this.recomputeCustomerStats();
      TB.tables.syncStatuses();
    },

    // total_visits and last_visit are calculated from bookings (Seated or Completed).
    recomputeCustomerStats: function () {
      var today = U.todayStr();
      var stats = {};
      this.bookings.forEach(function (b) {
        if (b.status !== 'Completed' && b.status !== 'Seated') return;
        if (b.booking_date > today) return;
        var s = stats[b.customer_id] || (stats[b.customer_id] = { n: 0, last: '' });
        s.n++;
        if (b.booking_date > s.last) s.last = b.booking_date;
      });
      var changed = false;
      this.customers.forEach(function (c) {
        var s = stats[c.id] || { n: 0, last: '' };
        if (c.total_visits !== s.n || c.last_visit !== s.last) {
          c.total_visits = s.n; c.last_visit = s.last; changed = true;
        }
      });
      if (changed) this.save('customers');
    }
  };

  /* ---------- quick lookups (they never throw when something is missing) ---------- */
  TB.get = {
    table: function (id) { return TB.db.tables.find(function (t) { return t.id === id; }) || null; },
    customer: function (id) { return TB.db.customers.find(function (c) { return c.id === id; }) || null; },
    booking: function (id) { return TB.db.bookings.find(function (b) { return b.id === id; }) || null; },
    user: function (id) { return TB.db.users.find(function (u) { return u.id === id; }) || null; },
    waitlist: function (id) { return TB.db.waitlist.find(function (w) { return w.id === id; }) || null; },
    tableName: function (id) { var t = this.table(id); return t ? t.name : 'Removed table'; },
    customerName: function (id) { var c = this.customer(id); return c ? c.name : 'Deleted customer'; }
  };

  // Call after any change to bookings: refreshes customer visit counts and table statuses.
  TB.commit = function () {
    TB.db.recomputeCustomerStats();
    TB.tables.syncStatuses();
  };
})();
