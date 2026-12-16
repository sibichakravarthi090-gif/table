/* ==========================================================================
   availability.js – the engine that decides whether a table is free, plus
   the "Check availability" page.

   A table is free for a request when:
     1. it is not Out of Service,
     2. it has enough seats for the party, and
     3. no other Pending / Confirmed / Seated booking on the same date overlaps
        the requested time window.
   Nothing is hard-coded – the answer is always calculated from the bookings.
   ========================================================================== */
TB.availability = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;

  function endMin(b) { return U.toMin(b.booking_time) + Number(b.duration || 0); }
  function overlap(aS, aE, bS, bE) { return aS < bE && bS < aE; }
  function isBlocking(status) { return TB.const.BLOCKING_STATUSES.indexOf(status) > -1; }

  // All slot start times in the opening hours, e.g. ["11:00","11:30",...,"23:00"]
  function slots() {
    var out = [];
    var open = U.toMin(TB.config.openTime), close = U.toMin(TB.config.closeTime);
    for (var m = open; m < close; m += TB.config.slotStep) out.push(U.toTime(m));
    return out;
  }

  // Bookings that overlap the window and would clash on this table
  function tableConflicts(tableId, date, startMin, dur, excludeId) {
    return TB.db.bookings.filter(function (b) {
      return b.table_id === tableId && b.booking_date === date && b.id !== excludeId &&
        isBlocking(b.status) && overlap(startMin, startMin + dur, U.toMin(b.booking_time), endMin(b));
    });
  }

  // Bookings of the same customer that overlap the window (a guest cannot be in two places)
  function customerConflicts(customerId, date, startMin, dur, excludeId) {
    if (!customerId) return [];
    return TB.db.bookings.filter(function (b) {
      return b.customer_id === customerId && b.booking_date === date && b.id !== excludeId &&
        isBlocking(b.status) && overlap(startMin, startMin + dur, U.toMin(b.booking_time), endMin(b));
    });
  }

  // True when the window has already finished (used to hide past slots today)
  function isPast(date, time, dur) {
    var today = U.todayStr();
    if (date < today) return true;
    if (date > today) return false;
    return U.toMin(time) + dur <= U.nowMin();
  }

  function endsBeforeClosing(time, dur) { return U.toMin(time) + dur <= U.toMin(TB.config.closeTime); }

  // p = { date, time, duration, guests, type, excludeId }
  function analyze(p) {
    var start = U.toMin(p.time);
    var dur = Number(p.duration) || TB.config.defaultDuration;
    var guests = Number(p.guests) || 1;
    return TB.db.tables.map(function (t) {
      var ok = true, reason = '';
      if (t.status === 'Out of Service') { ok = false; reason = 'Out of service'; }
      else if (t.capacity < guests) { ok = false; reason = 'Seats ' + t.capacity + ' (needs ' + guests + ')'; }
      else {
        var c = tableConflicts(t.id, p.date, start, dur, p.excludeId);
        if (c.length) { ok = false; reason = 'Booked ' + U.fmtTime(c[0].booking_time) + '–' + U.fmtTime(endMin(c[0])) + ' (' + c[0].id + ')'; }
      }
      var typeMatch = !p.type || p.type === 'Any' || t.type === p.type;
      return { table: t, ok: ok, reason: reason, typeMatch: typeMatch, extra: t.capacity - guests };
    });
  }

  function sortBestFit(list) {
    return list.slice().sort(function (a, b) {
      if (a.typeMatch !== b.typeMatch) return a.typeMatch ? -1 : 1;
      if (a.extra !== b.extra) return a.extra - b.extra;
      return a.table.id < b.table.id ? -1 : 1;
    });
  }

  function freeTables(p) { return sortBestFit(analyze(p).filter(function (r) { return r.ok; })); }

  // The table to pick when the user chooses "Auto-assign"
  function bestTable(p) {
    var list = freeTables(p);
    return list.length ? list[0].table : null;
  }

  // For every slot of the day: how many suitable tables are free?
  function slotCounts(p) {
    var dur = Number(p.duration) || TB.config.defaultDuration;
    return slots().map(function (time) {
      var blocked = !endsBeforeClosing(time, dur) || isPast(p.date, time, dur);
      var count = blocked ? 0 : freeTables({ date: p.date, time: time, duration: dur, guests: p.guests, type: p.type, excludeId: p.excludeId })
        .filter(function (r) { return r.typeMatch; }).length;
      return { time: time, count: count, blocked: blocked };
    });
  }

  // Closest alternative times that have at least one table (used in the booking form)
  function nearestSlots(p, limit) {
    var want = U.toMin(p.time);
    return slotCounts({ date: p.date, duration: p.duration, guests: p.guests, type: 'Any', excludeId: p.excludeId })
      .filter(function (s) { return s.count > 0 && s.time !== p.time; })
      .sort(function (a, b) { return Math.abs(U.toMin(a.time) - want) - Math.abs(U.toMin(b.time) - want); })
      .slice(0, limit || 4);
  }

  function defaultTime(date) {
    var all = slots();
    if (date !== U.todayStr()) return all.indexOf('19:00') > -1 ? '19:00' : all[0];
    var now = U.nowMin();
    for (var i = 0; i < all.length; i++) if (U.toMin(all[i]) >= now) return all[i];
    return null;   // restaurant is closed for new slots today
  }

  /* ------------------------------------------------------------------ */
  /* Page: Check availability                                           */
  /* ------------------------------------------------------------------ */
  var state = null;

  function initState() {
    var today = U.todayStr();
    var time = defaultTime(today);
    state = { date: time ? today : U.addDays(today, 1), time: time || defaultTime(U.addDays(today, 1)), guests: 2, duration: TB.config.defaultDuration, type: 'Any', showUnavailable: false };
  }

  function formHtml() {
    var timeOpts = slots().map(function (t) { return { value: t, label: U.fmtTime(t) }; });
    var durOpts = TB.config.durations.map(function (d) { return { value: d, label: d + ' minutes' }; });
    var typeOpts = [{ value: 'Any', label: 'Any table type' }].concat(TB.const.TABLE_TYPES.map(function (t) { return { value: t, label: t }; }));
    return '<form class="card avail-form" id="availForm" novalidate>' +
      '<div class="form-grid cols-5">' +
      ui.field('Date', ui.input('date', state.date, 'date', 'min="' + U.todayStr() + '"'), { name: 'date' }) +
      ui.field('Time', ui.select('time', timeOpts, state.time), { name: 'time' }) +
      ui.field('Guests', ui.input('guests', state.guests, 'number', 'min="1" max="20" step="1" inputmode="numeric"'), { name: 'guests' }) +
      ui.field('Duration', ui.select('duration', durOpts, state.duration), { name: 'duration' }) +
      ui.field('Preferred table type', ui.select('type', typeOpts, state.type), { name: 'type' }) +
      '</div>' +
      '<div class="avail-form-foot"><span class="muted">Results update as you change the options.</span>' +
      '<button type="submit" class="btn btn-primary">' + ui.icon('refresh', 16) + ' Check availability</button></div>' +
      '</form>';
  }

  function validateState() {
    var errors = {};
    if (!U.parseDate(state.date)) errors.date = 'Choose a valid date.';
    else if (state.date < U.todayStr()) errors.date = 'The date cannot be in the past.';
    else if (U.diffDays(U.todayStr(), state.date) > 365) errors.date = 'Bookings open up to one year ahead.';
    if (!(state.guests >= 1 && state.guests <= 20) || Math.floor(state.guests) !== state.guests) errors.guests = 'Enter 1 to 20 guests.';
    if (!errors.date && !errors.guests) {
      if (!endsBeforeClosing(state.time, state.duration)) errors.time = 'This visit would end after closing time (' + U.fmtTime(TB.config.closeTime) + ').';
      else if (isPast(state.date, state.time, state.duration)) errors.time = 'That time has already passed today.';
    }
    return errors;
  }

  function resultHtml() {
    var errors = validateState();
    var keys = Object.keys(errors);
    if (keys.length) {
      return '<div class="card"><div class="form-alert">' + ui.icon('alert', 18) + '<div>' + keys.map(function (k) { return '<div>' + esc(errors[k]) + '</div>'; }).join('') + '</div></div></div>';
    }

    var p = { date: state.date, time: state.time, duration: state.duration, guests: state.guests, type: state.type };
    var all = analyze(p);
    var free = sortBestFit(all.filter(function (r) { return r.ok; }));
    var preferred = free.filter(function (r) { return r.typeMatch; });
    var others = free.filter(function (r) { return !r.typeMatch; });
    var unavailable = all.filter(function (r) { return !r.ok; });
    var window = U.fmtTime(state.time) + ' – ' + U.fmtTime(U.toMin(state.time) + state.duration);

    var out = '';
    var good = free.length > 0;
    out += '<div class="avail-summary ' + (good ? 'ok' : 'bad') + '">' + ui.icon(good ? 'check' : 'alert', 22) +
      '<div><strong>' + (good ? U.plural(free.length, 'table') + ' available' : 'No tables available') + '</strong>' +
      '<span>' + esc(U.plural(state.guests, 'guest')) + ' · ' + esc(U.fmtDate(state.date)) + ' · ' + esc(window) + '</span></div></div>';

    // Time strip
    var counts = slotCounts({ date: state.date, duration: state.duration, guests: state.guests, type: state.type });
    out += '<div class="card"><div class="card-head"><h3>Availability across the day</h3><span class="muted">Free tables per start time</span></div><div class="slot-strip">' +
      counts.map(function (s) {
        var tone = s.blocked ? 'off' : s.count === 0 ? 'none' : s.count <= 2 ? 'low' : 'high';
        return '<button type="button" class="slot ' + tone + (s.time === state.time ? ' selected' : '') + '" data-action="av-slot" data-time="' + s.time + '"' + (s.blocked ? ' disabled' : '') + '>' +
          '<span class="slot-time">' + esc(U.fmtTime(s.time)) + '</span><span class="slot-count">' + (s.blocked ? '–' : s.count) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="slot-legend"><span><i class="lg-dot high"></i>3+ free</span><span><i class="lg-dot low"></i>1–2 free</span><span><i class="lg-dot none"></i>None</span><span><i class="lg-dot off"></i>Unavailable</span></div></div>';

    // Table cards
    function cards(list) {
      return '<div class="avail-grid">' + list.map(function (r) {
        var t = r.table;
        var fit = r.extra === 0 ? 'Perfect fit' : '+' + r.extra + ' extra ' + (r.extra === 1 ? 'seat' : 'seats');
        return '<div class="card avail-card">' +
          '<div class="avail-card-top"><div><h4>' + esc(t.name) + '</h4><span class="muted">' + esc(t.location) + ' · ' + esc(t.floor) + '</span></div>' + ui.badge('Available') + '</div>' +
          '<div class="avail-card-meta"><span>' + ui.icon('armchair', 16) + ' ' + t.capacity + ' seats</span><span>' + ui.icon('table', 16) + ' ' + esc(t.type) + '</span><span class="fit">' + esc(fit) + '</span></div>' +
          '<button type="button" class="btn btn-primary btn-sm btn-block" data-action="av-book" data-table="' + esc(t.id) + '">Book this table</button></div>';
      }).join('') + '</div>';
    }

    if (preferred.length) {
      out += '<div class="section-title">' + (state.type !== 'Any' ? 'Matching "' + esc(state.type) + '"' : 'Available tables') + ' <span class="count">' + preferred.length + '</span></div>' + cards(preferred);
    } else if (state.type !== 'Any' && others.length) {
      out += '<div class="notice warn">' + ui.icon('info', 18) + '<div>No <strong>' + esc(state.type) + '</strong> is free at this time. Other tables that fit are shown below.</div></div>';
    }
    if (others.length) {
      out += '<div class="section-title">' + (state.type !== 'Any' ? 'Other tables that fit' : 'Available tables') + ' <span class="count">' + others.length + '</span></div>' + cards(others);
    }

    if (!free.length) {
      var near = nearestSlots({ date: state.date, time: state.time, duration: state.duration, guests: state.guests }, 5);
      out += '<div class="card">' + ui.emptyState('Fully booked at this time', near.length ? 'Try one of these nearby times:' : 'No other time works for this party on this date. Try another date or a smaller party.',
        near.length ? '<div class="chip-row">' + near.map(function (s) { return '<button type="button" class="chip" data-action="av-slot" data-time="' + s.time + '">' + esc(U.fmtTime(s.time)) + ' · ' + s.count + ' free</button>'; }).join('') + '</div>' : '', 'clock') +
        '<div class="center"><button type="button" class="btn btn-ghost" data-action="av-waitlist">' + ui.icon('list', 16) + ' Add to waitlist</button></div></div>';
    }

    // Unavailable (with reasons)
    if (unavailable.length) {
      out += '<details class="card unavail"' + (state.showUnavailable ? ' open' : '') + ' id="unavailBox"><summary>' + U.plural(unavailable.length, 'table') + ' not available</summary>' +
        '<ul class="reason-list">' + unavailable.map(function (r) {
          return '<li><strong>' + esc(r.table.name) + '</strong> <span class="muted">(' + r.table.capacity + ' seats, ' + esc(r.table.type) + ')</span><span class="reason">' + esc(r.reason) + '</span></li>';
        }).join('') + '</ul></details>';
    }
    return out;
  }

  function readForm(form) {
    state.date = form.date.value;
    state.time = form.time.value;
    state.guests = parseInt(form.guests.value, 10);
    state.duration = parseInt(form.duration.value, 10);
    state.type = form.type.value;
  }

  function renderResults() {
    var box = document.getElementById('availResult');
    if (box) {
      var details = document.getElementById('unavailBox');
      if (details) state.showUnavailable = details.open;
      box.innerHTML = resultHtml();
    }
  }

  TB.pages.availability = {
    title: 'Availability',
    subtitle: 'Find a free table for any date, time and party size',
    render: function (root) {
      if (!state) initState();
      root.innerHTML = formHtml() + '<div id="availResult" class="avail-result"></div>';
      var form = document.getElementById('availForm');
      var onChange = function () { readForm(form); renderResults(); };
      form.addEventListener('input', onChange);
      form.addEventListener('change', onChange);
      form.addEventListener('submit', function (e) { e.preventDefault(); onChange(); ui.toast('Availability recalculated from current bookings.', 'info', 2200); });
      renderResults();
    }
  };

  TB.actions['av-slot'] = function (d) {
    state.time = d.time;
    var sel = document.getElementById('f_time');
    if (sel) sel.value = d.time;
    renderResults();
  };

  TB.actions['av-book'] = function (d) {
    TB.bookings.openForm({ preset: { date: state.date, time: state.time, duration: state.duration, party_size: state.guests, table_id: d.table } });
  };

  TB.actions['av-waitlist'] = function () {
    TB.waitlist.openForm({ preset: { date: state.date, time: state.time, party_size: state.guests, preferred_type: state.type } });
  };

  return {
    slots: slots, tableConflicts: tableConflicts, customerConflicts: customerConflicts, analyze: analyze, freeTables: freeTables,
    bestTable: bestTable, slotCounts: slotCounts, nearestSlots: nearestSlots, isPast: isPast, endsBeforeClosing: endsBeforeClosing,
    defaultTime: defaultTime, endMin: endMin, isBlocking: isBlocking
  };
})();
