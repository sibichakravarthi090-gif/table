/* ==========================================================================
   floorplan.js – interactive restaurant floor plan.
   Tables are laid out automatically in zones (by location) for each floor,
   so newly added tables appear on the plan without extra setup.
   ========================================================================== */
TB.floorplan = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;
  var state = { floor: null, selected: null };

  function floors() {
    var used = {};
    TB.db.tables.forEach(function (t) { used[t.floor] = true; });
    var ordered = TB.const.FLOORS.filter(function (f) { return used[f]; });
    Object.keys(used).forEach(function (f) { if (ordered.indexOf(f) === -1) ordered.push(f); });
    return ordered;
  }

  function seatsAround(cap) {
    // draws little chair dots around the table shape
    var n = Math.min(cap, 10), out = '';
    for (var i = 0; i < n; i++) {
      var ang = (360 / n) * i - 90;
      out += '<i class="seat" style="transform:rotate(' + ang + 'deg) translate(var(--seat-r)) rotate(' + (-ang) + 'deg)"></i>';
    }
    return out;
  }

  function tableNode(t, nowInfo) {
    var shape = t.capacity >= 6 ? 'wide' : t.capacity <= 2 ? 'round-sm' : 'round';
    var next = nowInfo[t.id];
    return '<button type="button" class="ftable ' + shape + ' t-' + ui.slug(t.status) + (state.selected === t.id ? ' selected' : '') + (t.type === 'VIP Table' ? ' vip' : '') + '" data-action="fp-select" data-id="' + esc(t.id) + '" ' +
      'aria-label="' + esc(t.name + ', ' + t.capacity + ' seats, ' + t.status) + '" aria-pressed="' + (state.selected === t.id ? 'true' : 'false') + '">' +
      '<span class="seats">' + seatsAround(t.capacity) + '</span>' +
      '<span class="ftable-top"><strong>' + esc(t.name) + '</strong><small>' + t.capacity + ' seats</small></span>' +
      (next ? '<span class="ftable-next">' + esc(next) + '</span>' : '') + '</button>';
  }

  // short text such as "Next 7:30 PM" for each table
  function nextInfo() {
    var today = U.todayStr(), nowM = U.nowMin(), map = {};
    TB.db.bookings.filter(function (b) { return b.booking_date === today && (b.status === 'Confirmed' || b.status === 'Pending'); })
      .sort(function (a, b) { return a.booking_time.localeCompare(b.booking_time); })
      .forEach(function (b) { if (!map[b.table_id] && U.toMin(b.booking_time) + b.duration > nowM) map[b.table_id] = 'Next ' + U.fmtTime(b.booking_time); });
    return map;
  }

  function planHtml() {
    var list = TB.db.tables.filter(function (t) { return t.floor === state.floor; });
    if (!list.length) return ui.emptyState('No tables on this floor', 'Add tables from the Tables page.', '', 'layout');
    var zones = {}, order = [];
    list.sort(function (a, b) { return a.id.localeCompare(b.id, undefined, { numeric: true }); }).forEach(function (t) {
      if (!zones[t.location]) { zones[t.location] = []; order.push(t.location); }
      zones[t.location].push(t);
    });
    var info = nextInfo();
    return '<div class="plan-room"><div class="plan-door">Entrance</div>' + order.map(function (z) {
      return '<section class="zone"><h4 class="zone-title">' + esc(z) + '</h4><div class="zone-tables">' + zones[z].map(function (t) { return tableNode(t, info); }).join('') + '</div></section>';
    }).join('') + '</div>';
  }

  function legendHtml() {
    return '<div class="legend-row" aria-label="Status legend">' + TB.const.TABLE_STATUSES.map(function (s) {
      var n = TB.db.tables.filter(function (t) { return t.status === s && t.floor === state.floor; }).length;
      return '<span class="legend-item"><i class="legend-swatch t-' + ui.slug(s) + '"></i>' + esc(s) + ' <b>' + n + '</b></span>';
    }).join('') + '</div>';
  }

  function sideHtml() {
    var t = state.selected && TB.get.table(state.selected);
    if (!t) return '<div class="card side-card">' + ui.emptyState('Select a table', 'Click any table on the plan to see its details and today\'s bookings.', '', 'table') + '</div>';
    var today = U.todayStr();
    var list = TB.db.bookings.filter(function (b) { return b.table_id === t.id && b.booking_date === today && b.status !== 'Cancelled'; })
      .sort(function (a, b) { return a.booking_time.localeCompare(b.booking_time); });
    var active = list.find(function (b) { return b.status === 'Seated'; });
    return '<div class="card side-card"><div class="detail-head"><div class="table-glyph t-' + ui.slug(t.status) + '">' + ui.icon('table', 24) + '</div>' +
      '<div><h4>' + esc(t.name) + '</h4><span class="muted">' + esc(t.id) + ' · ' + esc(t.type) + '</span></div></div>' +
      '<div class="side-status">' + ui.badge(t.status) + '</div>' +
      '<dl class="kv"><dt>Capacity</dt><dd>' + t.capacity + ' seats</dd><dt>Location</dt><dd>' + esc(t.location) + '</dd><dt>Floor</dt><dd>' + esc(t.floor) + '</dd></dl>' +
      (active ? '<div class="notice ok">' + ui.icon('users', 18) + '<div>Currently seated: <strong>' + esc(TB.get.customerName(active.customer_id)) + '</strong> (' + U.plural(active.party_size, 'guest') + ')</div></div>' : '') +
      '<h5 class="mini-title">Today\'s bookings</h5>' +
      (list.length ? '<ul class="mini-list">' + list.map(function (b) {
        return '<li><span><button type="button" class="link-btn" data-action="bk-view" data-id="' + esc(b.id) + '">' + esc(U.fmtTime(b.booking_time)) + '</button> ' + esc(TB.get.customerName(b.customer_id)) + '</span>' + ui.badge(b.status) + '</li>';
      }).join('') + '</ul>' : '<p class="muted">Nothing booked today.</p>') +
      '<div class="side-actions"><button type="button" class="btn btn-primary btn-block" data-action="bk-new" data-table="' + esc(t.id) + '">' + ui.icon('plus', 16) + ' New booking</button>' +
      '<button type="button" class="btn btn-ghost btn-block" data-action="tb-view" data-id="' + esc(t.id) + '">' + ui.icon('eye', 16) + ' Full details</button></div></div>';
  }

  function render(root) {
    var fl = floors();
    if (!state.floor || fl.indexOf(state.floor) === -1) state.floor = fl[0] || null;
    if (state.selected && !TB.get.table(state.selected)) state.selected = null;
    if (!fl.length) { root.innerHTML = '<div class="card">' + ui.emptyState('No tables yet', 'Add tables first to see the floor plan.', '', 'layout') + '</div>'; return; }

    root.innerHTML = '<div class="plan-top"><div class="seg wide" role="tablist" aria-label="Floors">' + fl.map(function (f) {
      return '<button type="button" role="tab" class="' + (f === state.floor ? 'active' : '') + '" aria-selected="' + (f === state.floor ? 'true' : 'false') + '" data-action="fp-floor" data-floor="' + esc(f) + '">' + esc(f) + '</button>';
    }).join('') + '</div><span class="muted">Live status for ' + esc(U.fmtDate(U.todayStr())) + '</span></div>' +
      '<div id="fpLegend">' + legendHtml() + '</div>' +
      '<div class="plan-layout"><div class="card plan-card" id="fpPlan">' + planHtml() + '</div><div id="fpSide">' + sideHtml() + '</div></div>';
  }

  TB.pages.floorplan = { title: 'Floor Plan', subtitle: 'See every table and its live status', render: render };

  TB.actions['fp-floor'] = function (d) { state.floor = d.floor; state.selected = null; TB.app.refresh(); };
  TB.actions['fp-select'] = function (d) {
    state.selected = state.selected === d.id ? null : d.id;
    document.getElementById('fpPlan').innerHTML = planHtml();
    document.getElementById('fpSide').innerHTML = sideHtml();
    if (window.matchMedia('(max-width: 900px)').matches && state.selected) document.getElementById('fpSide').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return { select: function (id) { state.selected = id; } };
})();
