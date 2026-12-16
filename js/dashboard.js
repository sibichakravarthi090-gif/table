/* ==========================================================================
   dashboard.js – overview page. Everything is calculated from the live data
   every time the page renders, so it always reflects bookings and tables.
   ========================================================================== */
TB.dashboard = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;
  var trendDays = 14;

  function stats() {
    var today = U.todayStr(), nowM = U.nowMin();
    var B = TB.db.bookings, T = TB.db.tables;
    var count = function (s) { return T.filter(function (t) { return t.status === s; }).length; };
    var inService = T.filter(function (t) { return t.status !== 'Out of Service'; }).length;
    var occupied = count('Occupied'), reserved = count('Reserved');
    var completed = B.filter(function (b) { return b.status === 'Completed'; });
    var revenueOn = function (from, to) { return U.sum(completed.filter(function (b) { return b.booking_date >= from && b.booking_date <= to; }), function (b) { return b.bill_amount; }); };
    var monthStart = today.slice(0, 8) + '01';
    var todays = B.filter(function (b) { return b.booking_date === today && b.status !== 'Cancelled'; });
    var upcoming = B.filter(function (b) {
      return TB.availability.isBlocking(b.status) && (b.booking_date > today || (b.booking_date === today && U.toMin(b.booking_time) + b.duration > nowM && b.status !== 'Seated'));
    }).sort(function (a, b) { return (a.booking_date + a.booking_time).localeCompare(b.booking_date + b.booking_time); });
    return {
      total: B.length, todayCount: todays.length, todayGuests: U.sum(todays, function (b) { return b.party_size; }),
      available: count('Available'), occupied: occupied, reserved: reserved, outOfService: count('Out of Service'), tables: T.length,
      occupancy: inService ? Math.round((occupied + reserved) / inService * 100) : 0,
      revToday: revenueOn(today, today), revWeek: revenueOn(U.addDays(today, -6), today), revMonth: revenueOn(monthStart, today), revTotal: U.sum(completed, function (b) { return b.bill_amount; }),
      avgBill: completed.length ? U.sum(completed, function (b) { return b.bill_amount; }) / completed.length : 0,
      upcoming: upcoming,
      recent: B.slice().sort(function (a, b) { return (b.created_at || '').localeCompare(a.created_at || '') || b.id.localeCompare(a.id); }).slice(0, 6),
      waiting: TB.db.waitlist.filter(function (w) { return w.status === 'Waiting' || w.status === 'Notified'; }).length,
      occasions: upcoming.filter(function (b) { return b.occasion && b.occasion !== 'None'; }).slice(0, 4),
      statusCounts: TB.const.BOOKING_STATUSES.map(function (s) { return { label: s, value: B.filter(function (b) { return b.status === s; }).length, color: TB.const.STATUS_COLORS[s] }; })
    };
  }

  function trend(days) {
    var today = U.todayStr(), labels = [], bookings = [], revenue = [];
    for (var i = days - 1; i >= 0; i--) {
      var d = U.addDays(today, -i);
      labels.push(U.fmtDateShort(d));
      var day = TB.db.bookings.filter(function (b) { return b.booking_date === d; });
      bookings.push(day.filter(function (b) { return b.status !== 'Cancelled'; }).length);
      revenue.push(U.sum(day.filter(function (b) { return b.status === 'Completed'; }), function (b) { return b.bill_amount; }));
    }
    return { labels: labels, bookings: bookings, revenue: revenue };
  }

  function bookingRow(b, showWhen) {
    var c = TB.get.customer(b.customer_id);
    return '<li class="feed-item"><button type="button" class="feed-btn" data-action="bk-view" data-id="' + esc(b.id) + '">' + ui.avatar(c ? c.name : '?', 36) +
      '<span class="feed-main"><strong>' + esc(c ? c.name : 'Deleted customer') + '</strong><span class="muted">' + esc(TB.get.tableName(b.table_id)) + ' · ' + U.plural(b.party_size, 'guest') + '</span></span>' +
      '<span class="feed-side">' + (showWhen ? '<span>' + esc(b.booking_date === U.todayStr() ? 'Today' : U.fmtDateShort(b.booking_date)) + ', ' + esc(U.fmtTime(b.booking_time)) + '</span>' : '<span class="muted">' + esc(U.relTime(b.created_at)) + '</span>') + ui.badge(b.status) + '</span></button></li>';
  }

  function render(root) {
    var s = stats(), tr = trend(trendDays), user = TB.auth.current();
    var hour = new Date().getHours();
    var greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

    root.innerHTML =
      '<div class="welcome card"><div><h2>' + greet + ', ' + esc((user && user.name ? user.name : 'there').split(' ')[0]) + '</h2>' +
      '<p>' + (s.todayCount ? 'You have <strong>' + U.plural(s.todayCount, 'reservation') + '</strong> today for <strong>' + U.plural(s.todayGuests, 'guest') + '</strong>.' : 'No reservations yet today.') +
      (s.waiting ? ' <button type="button" class="link-btn" data-action="nav-go" data-page="waitlist">' + U.plural(s.waiting, 'party', 'parties') + ' on the waitlist</button>.' : '') + '</p></div>' +
      '<div class="welcome-actions"><button type="button" class="btn btn-primary" data-action="bk-new">' + ui.icon('plus', 16) + ' New booking</button>' +
      '<button type="button" class="btn btn-ghost" data-action="nav-go" data-page="availability">' + ui.icon('clock', 16) + ' Check availability</button></div></div>' +

      '<div class="stat-grid">' +
      ui.statCard({ label: 'Total bookings', value: s.total, sub: 'All time', icon: 'clipboard', tone: 'purple' }) +
      ui.statCard({ label: "Today's reservations", value: s.todayCount, sub: U.plural(s.todayGuests, 'guest') + ' expected', icon: 'calendar', tone: 'blue' }) +
      ui.statCard({ label: 'Table occupancy', value: s.occupancy + '%', sub: 'Occupied + reserved now', icon: 'percent', tone: 'pink' }) +
      ui.statCard({ label: 'Revenue today', value: U.fmtMoney(s.revToday), sub: U.fmtMoney(s.revMonth) + ' this month', icon: 'rupee', tone: 'green' }) +
      '</div>' +

      '<div class="stat-grid small">' +
      ui.statCard({ label: 'Available tables', value: s.available, sub: 'of ' + s.tables + ' tables', icon: 'table', tone: 'green' }) +
      ui.statCard({ label: 'Occupied tables', value: s.occupied, sub: 'Guests seated', icon: 'users', tone: 'red' }) +
      ui.statCard({ label: 'Reserved tables', value: s.reserved, sub: 'Arriving within the hour', icon: 'clock', tone: 'amber' }) +
      ui.statCard({ label: 'Out of service', value: s.outOfService, sub: 'Not bookable', icon: 'alert', tone: 'gray' }) +
      '</div>' +

      '<div class="grid-2">' +
      '<div class="card"><div class="card-head"><h3>Bookings trend</h3><span class="muted">Last ' + trendDays + ' days</span></div><div class="chart" id="chBookings"></div></div>' +
      '<div class="card"><div class="card-head"><h3>Revenue trend</h3><span class="muted">Completed bookings · last ' + trendDays + ' days</span></div><div class="chart" id="chRevenue"></div></div></div>' +

      '<div class="grid-3">' +
      '<div class="card"><div class="card-head"><h3>Booking status overview</h3></div><div class="chart" id="chStatus"></div></div>' +
      '<div class="card"><div class="card-head"><h3>Revenue summary</h3></div><dl class="kv tight"><dt>Today</dt><dd>' + esc(U.fmtMoney(s.revToday)) + '</dd><dt>Last 7 days</dt><dd>' + esc(U.fmtMoney(s.revWeek)) + '</dd><dt>This month</dt><dd>' + esc(U.fmtMoney(s.revMonth)) + '</dd><dt>All time</dt><dd>' + esc(U.fmtMoney(s.revTotal)) + '</dd><dt>Average bill</dt><dd>' + esc(U.fmtMoney(s.avgBill)) + '</dd></dl>' +
      '<div class="card-foot"><button type="button" class="link-btn" data-action="nav-go" data-page="reports">Open reports</button></div></div>' +
      '<div class="card"><div class="card-head"><h3>Special occasions</h3><span class="muted">Upcoming</span></div>' +
      (s.occasions.length ? '<ul class="feed">' + s.occasions.map(function (b) {
        return '<li class="feed-item"><button type="button" class="feed-btn" data-action="bk-view" data-id="' + esc(b.id) + '"><span class="occ-icon">' + ui.icon('gift', 18) + '</span><span class="feed-main"><strong>' + esc(b.occasion) + '</strong><span class="muted">' + esc(TB.get.customerName(b.customer_id)) + '</span></span><span class="feed-side"><span>' + esc(U.fmtDateShort(b.booking_date)) + ', ' + esc(U.fmtTime(b.booking_time)) + '</span></span></button></li>';
      }).join('') + '</ul>' : '<p class="muted pad">No special occasions coming up.</p>') + '</div></div>' +

      '<div class="grid-2">' +
      '<div class="card"><div class="card-head"><h3>Upcoming reservations</h3><button type="button" class="link-btn" data-action="nav-go" data-page="bookings">View all</button></div>' +
      (s.upcoming.length ? '<ul class="feed">' + s.upcoming.slice(0, 6).map(function (b) { return bookingRow(b, true); }).join('') + '</ul>' : ui.emptyState('Nothing upcoming', 'New reservations will appear here.', '', 'calendar')) + '</div>' +
      '<div class="card"><div class="card-head"><h3>Recent bookings</h3><button type="button" class="link-btn" data-action="nav-go" data-page="bookings">View all</button></div>' +
      (s.recent.length ? '<ul class="feed">' + s.recent.map(function (b) { return bookingRow(b, false); }).join('') + '</ul>' : ui.emptyState('No bookings yet', 'Create your first booking.', '', 'clipboard')) + '</div></div>';

    TB.charts.bar(document.getElementById('chBookings'), { labels: tr.labels, values: tr.bookings, tipFormat: function (l, v) { return l + ': ' + U.plural(v, 'booking'); }, ariaLabel: 'Bookings per day, last ' + trendDays + ' days' });
    TB.charts.line(document.getElementById('chRevenue'), { labels: tr.labels, values: tr.revenue, yFormat: function (v) { return TB.config.currency + (v >= 1000 ? Math.round(v / 1000) + 'k' : Math.round(v)); }, tipFormat: function (l, v) { return l + ': ' + U.fmtMoney(v); }, ariaLabel: 'Revenue per day, last ' + trendDays + ' days' });
    TB.charts.donut(document.getElementById('chStatus'), { items: s.statusCounts, centerValue: s.total, centerLabel: 'Bookings', ariaLabel: 'Booking status overview' });
  }

  TB.pages.dashboard = { title: 'Dashboard', subtitle: "Today's overview of your restaurant", render: render };
  return {};
})();
