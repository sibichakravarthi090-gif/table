/* ==========================================================================
   calendar.js – monthly booking calendar.
   Every day cell lists its bookings as coloured chips (colour = status).
   Click a chip to open the booking, click the "+" on a day to create one.
   ========================================================================== */
TB.calendar = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;
  var MAX_CHIPS = 3;
  var view = null;   // { y, m }
  var statusFilter = 'All';

  function init() { var d = new Date(); view = { y: d.getFullYear(), m: d.getMonth() }; }

  function monthBookings() {
    var prefix = view.y + '-' + U.pad(view.m + 1) + '-';
    var map = {};
    TB.db.bookings.forEach(function (b) {
      if (b.booking_date.indexOf(prefix) !== 0) return;
      if (statusFilter !== 'All' && b.status !== statusFilter) return;
      (map[b.booking_date] = map[b.booking_date] || []).push(b);
    });
    Object.keys(map).forEach(function (k) { map[k].sort(function (a, b) { return a.booking_time.localeCompare(b.booking_time); }); });
    return map;
  }

  function gridHtml() {
    var map = monthBookings();
    var first = new Date(view.y, view.m, 1).getDay();
    var days = U.daysInMonth(view.y, view.m);
    var today = U.todayStr();
    var cells = '';
    for (var i = 0; i < first; i++) cells += '<div class="cal-cell blank" aria-hidden="true"></div>';
    for (var d = 1; d <= days; d++) {
      var ds = view.y + '-' + U.pad(view.m + 1) + '-' + U.pad(d);
      var list = map[ds] || [];
      var isPast = ds < today;
      var chips = list.slice(0, MAX_CHIPS).map(function (b) {
        var c = TB.get.customer(b.customer_id);
        return '<button type="button" class="cal-chip s-' + ui.slug(b.status) + '" data-action="bk-view" data-id="' + esc(b.id) + '" title="' + esc((c ? c.name : 'Guest') + ' · ' + b.status) + '">' +
          '<span class="cal-time">' + esc(U.fmtTime(b.booking_time).replace(':00', '').replace(' ', '')) + '</span><span class="cal-name">' + esc(c ? c.name.split(' ')[0] : 'Guest') + '</span></button>';
      }).join('');
      var more = list.length > MAX_CHIPS ? '<button type="button" class="cal-more" data-action="cal-day" data-date="' + ds + '">+' + (list.length - MAX_CHIPS) + ' more</button>' : '';
      cells += '<div class="cal-cell' + (ds === today ? ' today' : '') + (isPast ? ' past' : '') + '" data-date="' + ds + '">' +
        '<div class="cal-cell-head"><button type="button" class="cal-daynum" data-action="cal-day" data-date="' + ds + '" aria-label="' + esc(U.fmtDate(ds)) + ', ' + U.plural(list.length, 'booking') + '">' + d + '</button>' +
        (list.length ? '<span class="cal-count">' + list.length + '</span>' : '') +
        (!isPast ? '<button type="button" class="cal-add" data-action="bk-new" data-date="' + ds + '" aria-label="New booking on ' + esc(U.fmtDate(ds)) + '" title="New booking">' + ui.icon('plus', 14) + '</button>' : '') + '</div>' +
        '<div class="cal-chips">' + chips + more + '</div></div>';
    }
    var trailing = (7 - (first + days) % 7) % 7;
    for (var j = 0; j < trailing; j++) cells += '<div class="cal-cell blank" aria-hidden="true"></div>';
    return '<div class="cal-grid" role="grid" aria-label="' + esc(U.MONTHS_FULL[view.m] + ' ' + view.y) + '">' +
      U.DAYS.map(function (n) { return '<div class="cal-dow" role="columnheader">' + n + '</div>'; }).join('') + cells + '</div>';
  }

  function summaryHtml() {
    var map = monthBookings(), total = 0, byStatus = {};
    Object.keys(map).forEach(function (k) { map[k].forEach(function (b) { total++; byStatus[b.status] = (byStatus[b.status] || 0) + 1; }); });
    return '<strong>' + U.plural(total, 'booking') + '</strong> this month' + (total ? ' · ' + TB.const.BOOKING_STATUSES.filter(function (s) { return byStatus[s]; }).map(function (s) { return byStatus[s] + ' ' + s.toLowerCase(); }).join(', ') : '');
  }

  function render(root) {
    if (!view) init();
    root.innerHTML =
      '<div class="cal-toolbar"><div class="cal-nav">' +
      '<button type="button" class="btn-icon" data-action="cal-prev" aria-label="Previous month">' + ui.icon('chevron-left', 20) + '</button>' +
      '<h3 id="calTitle">' + esc(U.MONTHS_FULL[view.m] + ' ' + view.y) + '</h3>' +
      '<button type="button" class="btn-icon" data-action="cal-next" aria-label="Next month">' + ui.icon('chevron-right', 20) + '</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="cal-today">Today</button></div>' +
      '<div class="cal-tools"><select class="select" id="calStatus" aria-label="Filter by status">' + ['All'].concat(TB.const.BOOKING_STATUSES).map(function (s) { return '<option value="' + esc(s) + '"' + (statusFilter === s ? ' selected' : '') + '>' + (s === 'All' ? 'All statuses' : esc(s)) + '</option>'; }).join('') + '</select>' +
      '<button type="button" class="btn btn-primary" data-action="bk-new">' + ui.icon('plus', 16) + ' New booking</button></div></div>' +
      '<div class="card cal-card"><div class="cal-summary" id="calSummary">' + summaryHtml() + '</div><div id="calGrid">' + gridHtml() + '</div>' +
      '<div class="legend-row">' + TB.const.BOOKING_STATUSES.map(function (s) { return '<span class="legend-item"><i class="legend-swatch s-' + ui.slug(s) + '"></i>' + esc(s) + '</span>'; }).join('') + '</div></div>';
    document.getElementById('calStatus').addEventListener('change', function (e) { statusFilter = e.target.value; TB.app.refresh(); });
  }

  function dayModal(date) {
    var list = TB.db.bookings.filter(function (b) { return b.booking_date === date; }).sort(function (a, b) { return a.booking_time.localeCompare(b.booking_time); });
    var body = list.length ? '<ul class="mini-list day-list">' + list.map(function (b) {
      var c = TB.get.customer(b.customer_id);
      return '<li><span><button type="button" class="link-btn strong" data-action="bk-view" data-id="' + esc(b.id) + '">' + esc(U.fmtTime(b.booking_time)) + '</button> ' + esc(c ? c.name : 'Guest') +
        '<span class="muted block">' + esc(TB.get.tableName(b.table_id)) + ' · ' + U.plural(b.party_size, 'guest') + '</span></span>' + ui.badge(b.status) + '</li>';
    }).join('') + '</ul>' : ui.emptyState('No bookings', 'Nothing is booked on this day yet.', '', 'calendar');
    ui.modal({
      title: U.fmtDate(date), body: body,
      footer: date >= U.todayStr() ? '<button type="button" class="btn btn-primary" data-action="bk-new" data-date="' + date + '">' + ui.icon('plus', 16) + ' New booking on this day</button>' : '<button type="button" class="btn btn-ghost" data-modal-close>Close</button>'
    });
  }

  function move(delta) {
    view.m += delta;
    if (view.m < 0) { view.m = 11; view.y--; } else if (view.m > 11) { view.m = 0; view.y++; }
    TB.app.refresh();
  }

  TB.pages.calendar = { title: 'Calendar', subtitle: 'Monthly view of all reservations', render: render };
  TB.actions['cal-prev'] = function () { move(-1); };
  TB.actions['cal-next'] = function () { move(1); };
  TB.actions['cal-today'] = function () { init(); TB.app.refresh(); };
  TB.actions['cal-day'] = function (d) { dayModal(d.date); };

  return {};
})();
