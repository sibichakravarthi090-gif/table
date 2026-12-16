/* ==========================================================================
   reports.js – five reports with a date filter, CSV export and print / save
   as PDF (the browser's print dialog).
     Bookings · Table occupancy · Revenue · Customers · Status summary
   ========================================================================== */
TB.reports = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;

  var TYPES = [
    ['bookings', 'Bookings'], ['occupancy', 'Table occupancy'], ['revenue', 'Revenue'], ['customers', 'Customers'], ['status', 'Status summary']
  ];
  var state = null;

  function init() {
    var today = U.todayStr();
    state = { type: 'bookings', from: U.addDays(today, -29), to: today };
  }

  function rangeBookings() {
    return TB.db.bookings.filter(function (b) { return b.booking_date >= state.from && b.booking_date <= state.to; })
      .sort(function (a, b) { return (a.booking_date + a.booking_time).localeCompare(b.booking_date + b.booking_time); });
  }

  function daysInRange() { return Math.max(1, U.diffDays(state.from, state.to) + 1); }

  function dateList() {
    var out = [], n = daysInRange();
    for (var i = 0; i < n && i < 400; i++) out.push(U.addDays(state.from, i));
    return out;
  }

  /* ---------- builders: each returns { summary, columns, rows, chart } ---------- */
  function bookingsReport() {
    var list = rangeBookings();
    var guests = U.sum(list.filter(function (b) { return b.status !== 'Cancelled' && b.status !== 'No-Show'; }), function (b) { return b.party_size; });
    return {
      summary: [['Bookings', list.length], ['Guests expected / served', guests], ['Cancelled', list.filter(function (b) { return b.status === 'Cancelled'; }).length], ['No-shows', list.filter(function (b) { return b.status === 'No-Show'; }).length]],
      columns: ['Booking ID', 'Date', 'Time', 'Customer', 'Phone', 'Table', 'Guests', 'Duration (min)', 'Status', 'Occasion', 'Bill'],
      rows: list.map(function (b) {
        var c = TB.get.customer(b.customer_id);
        return [b.id, b.booking_date, b.booking_time, c ? c.name : 'Deleted customer', c ? c.phone : '', TB.get.tableName(b.table_id), b.party_size, b.duration, b.status, b.occasion === 'None' ? '' : b.occasion, b.status === 'Completed' ? b.bill_amount : ''];
      }),
      numeric: [6, 7, 10]
    };
  }

  function occupancyReport() {
    var list = rangeBookings().filter(function (b) { return b.status === 'Completed' || b.status === 'Seated' || b.status === 'Confirmed' || b.status === 'Pending'; });
    var available = (U.toMin(TB.config.closeTime) - U.toMin(TB.config.openTime)) * daysInRange();
    var rows = TB.db.tables.map(function (t) {
      var mine = list.filter(function (b) { return b.table_id === t.id; });
      var mins = U.sum(mine, function (b) { return b.duration; });
      var pct = Math.min(100, Math.round(mins / available * 1000) / 10);
      return { t: t, count: mine.length, hours: Math.round(mins / 6) / 10, pct: pct, guests: U.sum(mine, function (b) { return b.party_size; }) };
    }).sort(function (a, b) { return b.pct - a.pct; });
    var avg = rows.length ? Math.round(U.sum(rows, function (r) { return r.pct; }) / rows.length * 10) / 10 : 0;
    return {
      summary: [['Average occupancy', avg + '%'], ['Busiest table', rows[0] && rows[0].count ? rows[0].t.name : '—'], ['Table-hours booked', Math.round(U.sum(rows, function (r) { return r.hours; }) * 10) / 10], ['Tables', rows.length]],
      columns: ['Table', 'Type', 'Capacity', 'Floor', 'Bookings', 'Guests', 'Hours booked', 'Occupancy %'],
      rows: rows.map(function (r) { return [r.t.name, r.t.type, r.t.capacity, r.t.floor, r.count, r.guests, r.hours, r.pct]; }),
      numeric: [2, 4, 5, 6, 7],
      chart: { kind: 'bar', labels: rows.map(function (r) { return r.t.name.replace('Table ', 'T'); }), values: rows.map(function (r) { return r.pct; }), yFormat: function (v) { return Math.round(v) + '%'; }, tip: function (l, v) { return l + ': ' + v + '% occupied'; }, title: 'Occupancy by table (share of opening hours booked)' }
    };
  }

  function revenueReport() {
    var done = rangeBookings().filter(function (b) { return b.status === 'Completed'; });
    var byDay = {};
    done.forEach(function (b) { var d = byDay[b.booking_date] || (byDay[b.booking_date] = { rev: 0, n: 0, guests: 0 }); d.rev += b.bill_amount; d.n++; d.guests += b.party_size; });
    var days = dateList();
    var total = U.sum(done, function (b) { return b.bill_amount; });
    var guests = U.sum(done, function (b) { return b.party_size; });
    var best = days.reduce(function (acc, d) { return (byDay[d] && byDay[d].rev > acc.rev) ? { d: d, rev: byDay[d].rev } : acc; }, { d: '', rev: 0 });
    return {
      summary: [['Total revenue', U.fmtMoney(total)], ['Completed bookings', done.length], ['Average bill', U.fmtMoney(done.length ? total / done.length : 0)], ['Revenue per guest', U.fmtMoney(guests ? total / guests : 0)], ['Best day', best.d ? U.fmtDateShort(best.d) + ' (' + U.fmtMoney(best.rev) + ')' : '—']],
      columns: ['Date', 'Completed bookings', 'Guests', 'Revenue'],
      rows: days.filter(function (d) { return byDay[d]; }).map(function (d) { return [d, byDay[d].n, byDay[d].guests, byDay[d].rev]; }),
      numeric: [1, 2, 3], moneyCols: [3],
      chart: { kind: 'line', labels: days.map(U.fmtDateShort), values: days.map(function (d) { return byDay[d] ? byDay[d].rev : 0; }), yFormat: null, tip: function (l, v) { return l + ': ' + U.fmtMoney(v); }, title: 'Daily revenue (completed bookings)' },
      totalRow: ['Total', done.length, guests, total]
    };
  }

  function customersReport() {
    var map = {};
    rangeBookings().forEach(function (b) {
      var r = map[b.customer_id] || (map[b.customer_id] = { id: b.customer_id, bookings: 0, visits: 0, spend: 0, cancelled: 0, noShow: 0, last: '' });
      r.bookings++;
      if (b.status === 'Completed' || b.status === 'Seated') { r.visits++; if (b.booking_date > r.last) r.last = b.booking_date; }
      if (b.status === 'Completed') r.spend += b.bill_amount;
      if (b.status === 'Cancelled') r.cancelled++;
      if (b.status === 'No-Show') r.noShow++;
    });
    var rows = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.spend - a.spend || b.bookings - a.bookings; });
    var repeat = rows.filter(function (r) { return r.visits > 1; }).length;
    var firstTimers = rows.filter(function (r) { var c = TB.get.customer(r.id); return c && c.total_visits <= 1 && r.visits === 1; }).length;
    return {
      summary: [['Active customers', rows.length], ['Repeat guests', repeat], ['First-time guests', firstTimers], ['Total customers', TB.db.customers.length]],
      columns: ['Customer ID', 'Name', 'Phone', 'Email', 'Bookings', 'Visits', 'Cancelled', 'No-shows', 'Spend', 'Last visit'],
      rows: rows.map(function (r) { var c = TB.get.customer(r.id) || { name: 'Deleted customer', phone: '', email: '' }; return [r.id, c.name, c.phone, c.email, r.bookings, r.visits, r.cancelled, r.noShow, r.spend, r.last]; }),
      numeric: [4, 5, 6, 7, 8], moneyCols: [8]
    };
  }

  function statusReport() {
    var list = rangeBookings(), total = list.length;
    var rows = TB.const.BOOKING_STATUSES.map(function (s) {
      var mine = list.filter(function (b) { return b.status === s; });
      return [s, mine.length, total ? Math.round(mine.length / total * 1000) / 10 : 0, U.sum(mine, function (b) { return b.party_size; })];
    });
    return {
      summary: [['Total bookings', total], ['Completion rate', total ? Math.round(rows[3][1] / total * 100) + '%' : '—'], ['Cancellation rate', total ? Math.round(rows[4][1] / total * 100) + '%' : '—'], ['No-show rate', total ? Math.round(rows[5][1] / total * 100) + '%' : '—']],
      columns: ['Status', 'Bookings', 'Share %', 'Guests'],
      rows: rows, numeric: [1, 2, 3],
      donut: rows.map(function (r) { return { label: r[0], value: r[1], color: TB.const.STATUS_COLORS[r[0]] }; }), total: total
    };
  }

  function build() {
    switch (state.type) {
      case 'occupancy': return occupancyReport();
      case 'revenue': return revenueReport();
      case 'customers': return customersReport();
      case 'status': return statusReport();
      default: return bookingsReport();
    }
  }

  /* ---------- rendering ---------- */
  function cellText(r, i, rep) {
    var v = r[i];
    if (rep.moneyCols && rep.moneyCols.indexOf(i) > -1) return U.fmtMoney(v);
    if (state.type === 'bookings') {
      if (i === 1) return U.fmtDateShort(v);
      if (i === 2) return U.fmtTime(v);
      if (i === 10) return v === '' ? '' : U.fmtMoney(v);
    }
    if (state.type === 'revenue' && i === 0) return U.fmtDateShort(v);
    if (state.type === 'customers' && i === 9) return v ? U.fmtDateShort(v) : '';
    if (state.type === 'occupancy' && i === 7) return v + '%';
    if (state.type === 'status' && i === 2) return v + '%';
    return v === null || v === undefined ? '' : String(v);
  }

  function bodyHtml() {
    var rep = build();
    var out = '<div class="report-summary">' + rep.summary.map(function (s) { return '<div class="card mini-stat"><span>' + esc(s[0]) + '</span><strong>' + esc(s[1]) + '</strong></div>'; }).join('') + '</div>';
    if (rep.chart) out += '<div class="card"><div class="card-head"><h3>' + esc(rep.chart.title) + '</h3></div><div class="chart" id="repChart" style="min-height:240px"></div></div>';
    if (rep.donut) out += '<div class="card"><div class="card-head"><h3>Status distribution</h3></div><div class="chart" id="repDonut"></div></div>';
    if (!rep.rows.length) return out + '<div class="card">' + ui.emptyState('No data for this period', 'Try a wider date range.', '', 'bar-chart') + '</div>';

    var cols = rep.columns.map(function (c, i) { return '<th class="' + (rep.numeric && rep.numeric.indexOf(i) > -1 ? 'num' : '') + '">' + esc(c) + '</th>'; }).join('');
    var shown = rep.rows.slice(0, 300);
    var rowsHtml = shown.map(function (r) {
      return '<tr>' + r.map(function (_, i) {
        var txt = cellText(r, i, rep);
        var inner = (state.type === 'bookings' && i === 8) || (state.type === 'status' && i === 0) ? ui.badge(r[i]) : esc(txt);
        return '<td data-label="' + esc(rep.columns[i]) + '" class="' + (rep.numeric && rep.numeric.indexOf(i) > -1 ? 'num' : '') + '">' + inner + '</td>';
      }).join('') + '</tr>';
    }).join('');
    var foot = rep.totalRow ? '<tfoot><tr>' + rep.totalRow.map(function (v, i) { return '<td class="' + (i ? 'num' : '') + '"><strong>' + esc(rep.moneyCols && rep.moneyCols.indexOf(i) > -1 ? U.fmtMoney(v) : v) + '</strong></td>'; }).join('') + '</tr></tfoot>' : '';
    out += '<div class="card flush"><div class="table-wrap"><table class="data responsive report-table"><thead><tr>' + cols + '</tr></thead><tbody>' + rowsHtml + '</tbody>' + foot + '</table></div>' +
      (rep.rows.length > shown.length ? '<div class="pager"><span>Showing the first ' + shown.length + ' of ' + rep.rows.length + ' rows on screen. The CSV export contains all rows.</span></div>' : '') + '</div>';
    return out;
  }

  function drawCharts() {
    var rep = build();
    if (rep.chart) {
      var el = document.getElementById('repChart');
      if (rep.chart.kind === 'line') TB.charts.line(el, { labels: rep.chart.labels, values: rep.chart.values, yFormat: function (v) { return TB.config.currency + (v >= 1000 ? Math.round(v / 1000) + 'k' : Math.round(v)); }, tipFormat: rep.chart.tip, ariaLabel: rep.chart.title });
      else TB.charts.bar(el, { labels: rep.chart.labels, values: rep.chart.values, yFormat: rep.chart.yFormat, tipFormat: rep.chart.tip, ariaLabel: rep.chart.title });
    }
    if (rep.donut) TB.charts.donut(document.getElementById('repDonut'), { items: rep.donut, centerValue: rep.total, centerLabel: 'Bookings', ariaLabel: 'Booking status distribution' });
  }

  function refreshBody() {
    var box = document.getElementById('repBody');
    if (!box) return;
    box.innerHTML = bodyHtml();
    drawCharts();
  }

  function validRange() {
    if (!U.parseDate(state.from) || !U.parseDate(state.to)) return 'Choose both a start and an end date.';
    if (state.from > state.to) return 'The start date must be on or before the end date.';
    if (U.diffDays(state.from, state.to) > 730) return 'Please choose a range of two years or less.';
    return '';
  }

  function exportCSV() {
    var err = validRange();
    if (err) { ui.toast(err, 'error'); return; }
    var rep = build();
    if (!rep.rows.length) { ui.toast('There is no data to export for this period.', 'warning'); return; }
    var rows = [['TableBook – ' + TYPES.filter(function (t) { return t[0] === state.type; })[0][1] + ' report'], ['Period', state.from + ' to ' + state.to], ['Restaurant', TB.config.restaurant], []]
      .concat([rep.columns]).concat(rep.rows);
    if (rep.totalRow) rows.push(rep.totalRow);
    var name = 'tablebook-' + state.type + '-report_' + state.from + '_to_' + state.to + '.csv';
    U.download(name, '﻿' + U.toCSV(rows), 'text/csv;charset=utf-8');
    ui.toast('Exported ' + U.plural(rep.rows.length, 'row') + ' to ' + name, 'success');
  }

  function render(root) {
    if (!state) init();
    root.innerHTML =
      '<div class="card report-controls no-print"><div class="seg wide" role="tablist" aria-label="Report type">' + TYPES.map(function (t) {
        return '<button type="button" role="tab" class="' + (state.type === t[0] ? 'active' : '') + '" aria-selected="' + (state.type === t[0] ? 'true' : 'false') + '" data-action="rp-type" data-type="' + t[0] + '">' + esc(t[1]) + '</button>';
      }).join('') + '</div>' +
      '<form id="repForm" class="report-filters" novalidate>' +
      ui.field('From', ui.input('from', state.from, 'date'), { name: 'from' }) + ui.field('To', ui.input('to', state.to, 'date'), { name: 'to' }) +
      '<div class="chip-row quick-ranges"><button type="button" class="chip" data-action="rp-range" data-days="7">7 days</button><button type="button" class="chip" data-action="rp-range" data-days="30">30 days</button><button type="button" class="chip" data-action="rp-range" data-days="90">90 days</button><button type="button" class="chip" data-action="rp-range" data-days="all">All time</button></div>' +
      '<div class="report-actions"><button type="button" class="btn btn-primary" data-action="rp-csv">' + ui.icon('download', 16) + ' Export CSV</button><button type="button" class="btn btn-ghost" data-action="rp-print">' + ui.icon('printer', 16) + ' Print / Save as PDF</button></div></form>' +
      '<div class="form-alert" id="repAlert" hidden></div></div>' +
      '<div class="print-title"><h2>TableBook – ' + esc(TB.config.restaurant) + '</h2><p id="repPrintSub"></p></div>' +
      '<div id="repBody"></div>';
    var form = document.getElementById('repForm');
    var onChange = function () {
      state.from = form.from.value; state.to = form.to.value;
      var err = validRange(), alertBox = document.getElementById('repAlert');
      alertBox.hidden = !err;
      if (err) { alertBox.innerHTML = ui.icon('alert', 18) + '<div>' + esc(err) + '</div>'; document.getElementById('repBody').innerHTML = ''; return; }
      document.getElementById('repPrintSub').textContent = TYPES.filter(function (t) { return t[0] === state.type; })[0][1] + ' report · ' + state.from + ' to ' + state.to;
      refreshBody();
    };
    form.addEventListener('change', onChange);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    onChange();
  }

  TB.pages.reports = { title: 'Reports', subtitle: 'Analyse bookings, occupancy, revenue and customers', render: render };
  TB.actions['rp-type'] = function (d) { state.type = d.type; TB.app.refresh(); };
  TB.actions['rp-range'] = function (d) {
    var today = U.todayStr();
    if (d.days === 'all') {
      var dates = TB.db.bookings.map(function (b) { return b.booking_date; }).sort();
      state.from = dates.length ? dates[0] : U.addDays(today, -29);
      state.to = dates.length ? (dates[dates.length - 1] > today ? dates[dates.length - 1] : today) : today;
    } else { state.to = today; state.from = U.addDays(today, -(parseInt(d.days, 10) - 1)); }
    TB.app.refresh();
  };
  TB.actions['rp-csv'] = exportCSV;
  TB.actions['rp-print'] = function () {
    var err = validRange();
    if (err) { ui.toast(err, 'error'); return; }
    window.print();
  };

  return { exportCSV: exportCSV };
})();
