/* ==========================================================================
   tables.js – Table management (CRUD, search, filters) and automatic
   table-status calculation.

   Status rules
   - "Out of Service" is always set by hand.
   - Every other status is calculated from today's bookings:
       Occupied  = a Seated booking whose time window includes "now"
                   (or a Seated booking today that has not been completed yet)
       Reserved  = a Pending/Confirmed booking that is running now or starts within 60 minutes
       Available = otherwise
   - A table can be pinned to a status by ticking "Keep this status manually".
   ========================================================================== */
TB.tables = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;
  var RESERVE_LEAD = 60;
  var filters = { q: '', type: 'All', status: 'All', floor: 'All', view: 'cards' };

  /* ---------- status calculation ---------- */
  function computeStatus(table, now) {
    var today = now.date, nowM = now.min;
    var occupied = false, reserved = false;
    TB.db.bookings.forEach(function (b) {
      if (b.table_id !== table.id || b.booking_date !== today) return;
      var s = U.toMin(b.booking_time), e = s + b.duration;
      if (b.status === 'Seated') { occupied = true; }
      else if ((b.status === 'Confirmed' || b.status === 'Pending') && nowM < e && s - nowM <= RESERVE_LEAD) { reserved = true; }
    });
    return occupied ? 'Occupied' : reserved ? 'Reserved' : 'Available';
  }

  // Returns true when at least one table changed
  function syncStatuses() {
    var now = { date: U.todayStr(), min: U.nowMin() }, changed = false;
    TB.db.tables.forEach(function (t) {
      if (t.status === 'Out of Service' || t.manual) return;
      var s = computeStatus(t, now);
      if (s !== t.status) { t.status = s; changed = true; }
    });
    if (changed) TB.db.save('tables');
    return changed;
  }

  function upcomingActive(tableId) {
    var today = U.todayStr();
    return TB.db.bookings.filter(function (b) {
      return b.table_id === tableId && b.booking_date >= today && TB.availability.isBlocking(b.status);
    });
  }

  function bookingsFor(tableId) {
    return TB.db.bookings.filter(function (b) { return b.table_id === tableId; })
      .sort(function (a, b) { return (b.booking_date + b.booking_time).localeCompare(a.booking_date + a.booking_time); });
  }

  /* ---------- validation ---------- */
  function validate(d, editingId) {
    var errors = {};
    if (d.name.length < 1 || d.name.length > 30) errors.name = 'Enter a table name (1–30 characters).';
    else if (TB.db.tables.some(function (t) { return t.id !== editingId && t.name.toLowerCase() === d.name.toLowerCase(); })) errors.name = 'Another table already uses this name.';
    if (!(d.capacity >= 1 && d.capacity <= 20) || Math.floor(d.capacity) !== d.capacity) errors.capacity = 'Capacity must be a whole number from 1 to 20.';
    var fixed = TB.const.SEATER_CAPACITY[d.type];
    if (!errors.capacity && fixed && fixed !== d.capacity) errors.capacity = d.type + ' must have exactly ' + fixed + ' seats. Change the type or the capacity.';
    if (TB.const.TABLE_TYPES.indexOf(d.type) === -1) errors.type = 'Choose a table type.';
    if (!d.location) errors.location = 'Enter a location.';
    if (!d.floor) errors.floor = 'Choose a floor.';
    if (TB.const.TABLE_STATUSES.indexOf(d.status) === -1) errors.status = 'Choose a status.';
    if (editingId && !errors.capacity) {
      var clash = upcomingActive(editingId).filter(function (b) { return b.party_size > d.capacity; });
      if (clash.length) errors.capacity = 'Upcoming booking ' + clash[0].id + ' has ' + clash[0].party_size + ' guests, which would not fit.';
    }
    if (editingId && d.status === 'Out of Service' && !errors.status) {
      var future = upcomingActive(editingId);
      if (future.length) errors.status = 'Cannot take this table out of service: ' + U.plural(future.length, 'upcoming booking') + ' (e.g. ' + future[0].id + ' on ' + U.fmtDateShort(future[0].booking_date) + '). Cancel or move them first.';
    }
    return errors;
  }

  /* ---------- add / edit form ---------- */
  function openForm(id) {
    if (!TB.auth.can('table.write')) { ui.toast('Only Admins and Managers can change tables.', 'warning'); return; }
    var t = id ? TB.get.table(id) : null;
    if (id && !t) { ui.toast('That table no longer exists.', 'error'); return; }
    var v = t || { name: '', capacity: 4, type: '4-Seater', location: 'Main Hall', floor: 'Ground Floor', status: 'Available', manual: false };
    var newId = t ? t.id : U.nextId('T', TB.db.tables, 2, 1);
    var typeOpts = TB.const.TABLE_TYPES, statusOpts = TB.const.TABLE_STATUSES;

    var body = '<form id="tableForm" novalidate>' +
      '<div class="form-grid">' +
      ui.field('Table ID', '<input class="input" id="f_id" value="' + esc(newId) + '" disabled>', { name: 'id', hint: 'Generated automatically.' }) +
      ui.field('Table name', ui.input('name', v.name, 'text', 'maxlength="30" placeholder="e.g. Table 16"'), { name: 'name', required: true }) +
      ui.field('Table type', ui.select('type', typeOpts, v.type), { name: 'type', required: true }) +
      ui.field('Capacity (seats)', ui.input('capacity', v.capacity, 'number', 'min="1" max="20" step="1" inputmode="numeric"'), { name: 'capacity', required: true }) +
      ui.field('Location', '<input class="input" id="f_location" name="location" list="locList" value="' + esc(v.location) + '" maxlength="40"><datalist id="locList">' + TB.const.LOCATIONS.map(function (l) { return '<option value="' + esc(l) + '">'; }).join('') + '</datalist>', { name: 'location', required: true }) +
      ui.field('Floor', ui.select('floor', TB.const.FLOORS, v.floor), { name: 'floor', required: true }) +
      ui.field('Status', ui.select('status', statusOpts, v.status), { name: 'status', required: true, cls: 'span-2',
        hint: 'Available / Reserved / Occupied update automatically from bookings unless you keep the status manually.' }) +
      '</div>' +
      '<label class="check"><input type="checkbox" name="manual"' + (v.manual ? ' checked' : '') + '> <span>Keep this status manually (do not update from bookings)</span></label>' +
      '</form>';

    var m = ui.modal({
      title: t ? 'Edit table ' + t.id : 'Add table', body: body,
      footer: '<button type="button" class="btn btn-ghost" data-modal-close>Cancel</button><button type="submit" form="tableForm" class="btn btn-primary">' + (t ? 'Save changes' : 'Add table') + '</button>'
    });
    var form = m.body.querySelector('#tableForm');

    // Picking a fixed seater type fills in its capacity
    form.type.addEventListener('change', function () {
      var cap = TB.const.SEATER_CAPACITY[form.type.value];
      if (cap) form.capacity.value = cap;
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = {
        name: form.name.value.trim(), type: form.type.value, capacity: Number(form.capacity.value),
        location: form.location.value.trim(), floor: form.floor.value, status: form.status.value, manual: form.manual.checked
      };
      var errors = validate(d, t && t.id);
      if (Object.keys(errors).length) { ui.showErrors(form, errors); return; }
      if (t) {
        Object.assign(t, { name: d.name, type: d.type, capacity: d.capacity, location: d.location, floor: d.floor, status: d.status, manual: d.manual || d.status === 'Out of Service' });
        ui.toast('Table "' + t.name + '" updated.', 'success');
      } else {
        TB.db.tables.push({ id: newId, name: d.name, type: d.type, capacity: d.capacity, location: d.location, floor: d.floor, status: d.status, manual: d.manual || d.status === 'Out of Service' });
        ui.toast('Table "' + d.name + '" added.', 'success');
      }
      TB.db.save('tables');
      syncStatuses();
      m.close();
      TB.app.refresh();
    });
  }

  /* ---------- details ---------- */
  function openDetail(id) {
    var t = TB.get.table(id);
    if (!t) { ui.toast('That table no longer exists.', 'error'); return; }
    var today = U.todayStr();
    var list = bookingsFor(id);
    var upcoming = list.filter(function (b) { return b.booking_date >= today && TB.availability.isBlocking(b.status); })
      .sort(function (a, b) { return (a.booking_date + a.booking_time).localeCompare(b.booking_date + b.booking_time); }).slice(0, 6);
    var canWrite = TB.auth.can('table.write');
    var body = '<div class="detail-head"><div class="table-glyph t-' + ui.slug(t.status) + '">' + ui.icon('table', 26) + '</div><div><h4>' + esc(t.name) + '</h4><span class="muted">' + esc(t.id) + ' · ' + esc(t.type) + '</span></div>' + ui.badge(t.status) + '</div>' +
      '<dl class="kv"><dt>Capacity</dt><dd>' + t.capacity + ' seats</dd><dt>Location</dt><dd>' + esc(t.location) + '</dd><dt>Floor</dt><dd>' + esc(t.floor) + '</dd>' +
      '<dt>Status mode</dt><dd>' + (t.status === 'Out of Service' ? 'Set manually' : t.manual ? 'Pinned manually' : 'Automatic (from bookings)') + '</dd>' +
      '<dt>Total bookings</dt><dd>' + list.length + '</dd></dl>' +
      '<h5 class="mini-title">Upcoming reservations</h5>' +
      (upcoming.length ? '<ul class="mini-list">' + upcoming.map(function (b) {
        return '<li><button type="button" class="link-btn" data-action="bk-view" data-id="' + esc(b.id) + '">' + esc(b.id) + '</button> ' + esc(TB.get.customerName(b.customer_id)) +
          '<span class="muted">' + esc(U.fmtDateShort(b.booking_date)) + ', ' + esc(U.fmtTime(b.booking_time)) + '</span></li>';
      }).join('') + '</ul>' : '<p class="muted">No upcoming reservations for this table.</p>');
    ui.modal({
      title: 'Table details', body: body,
      footer: (canWrite ? '<button type="button" class="btn btn-ghost" data-action="tb-edit" data-id="' + esc(id) + '">' + ui.icon('edit', 16) + ' Edit</button>' : '') +
        '<button type="button" class="btn btn-primary" data-action="bk-new" data-table="' + esc(id) + '">' + ui.icon('plus', 16) + ' Book this table</button>'
    });
  }

  /* ---------- delete ---------- */
  function remove(id) {
    if (!TB.auth.can('table.write')) { ui.toast('Only Admins and Managers can delete tables.', 'warning'); return; }
    var t = TB.get.table(id);
    if (!t) return;
    var future = upcomingActive(id);
    if (future.length) {
      ui.alert('Cannot delete ' + t.name,
        '<p>This table has <strong>' + U.plural(future.length, 'upcoming booking') + '</strong> (' + future.slice(0, 4).map(function (b) { return esc(b.id); }).join(', ') + (future.length > 4 ? ', …' : '') + ').</p>' +
        '<p class="muted">Cancel or move those bookings first, or mark the table <strong>Out of Service</strong> after they are cleared.</p>');
      return;
    }
    var history = bookingsFor(id).length;
    ui.confirm({
      title: 'Delete ' + t.name + '?', danger: true, confirmText: 'Delete table',
      html: 'This permanently removes <strong>' + esc(t.name) + '</strong> (' + esc(t.id) + ').' + (history ? ' ' + U.plural(history, 'past booking') + ' will stay in the history and show "Removed table".' : '')
    }).then(function (ok) {
      if (!ok) return;
      TB.db.tables = TB.db.tables.filter(function (x) { return x.id !== id; });
      TB.db.save('tables');
      ui.toast('Table "' + t.name + '" deleted.', 'success');
      TB.app.refresh();
    });
  }

  /* ---------- page ---------- */
  function filtered() {
    var q = filters.q.trim().toLowerCase();
    return TB.db.tables.filter(function (t) {
      if (filters.type !== 'All' && t.type !== filters.type) return false;
      if (filters.status !== 'All' && t.status !== filters.status) return false;
      if (filters.floor !== 'All' && t.floor !== filters.floor) return false;
      if (q && (t.id + ' ' + t.name + ' ' + t.location + ' ' + t.type + ' ' + t.floor).toLowerCase().indexOf(q) === -1) return false;
      return true;
    }).sort(function (a, b) { return a.id.localeCompare(b.id, undefined, { numeric: true }); });
  }

  function rowActions(t) {
    var canWrite = TB.auth.can('table.write');
    return '<div class="row-actions">' +
      '<button type="button" class="btn-icon sm" data-action="tb-view" data-id="' + esc(t.id) + '" aria-label="View ' + esc(t.name) + '" title="View">' + ui.icon('eye', 16) + '</button>' +
      (canWrite ? '<button type="button" class="btn-icon sm" data-action="tb-edit" data-id="' + esc(t.id) + '" aria-label="Edit ' + esc(t.name) + '" title="Edit">' + ui.icon('edit', 16) + '</button>' +
        '<button type="button" class="btn-icon sm danger" data-action="tb-delete" data-id="' + esc(t.id) + '" aria-label="Delete ' + esc(t.name) + '" title="Delete">' + ui.icon('trash', 16) + '</button>' : '') + '</div>';
  }

  function listHtml() {
    var list = filtered();
    if (!list.length) {
      return '<div class="card">' + ui.emptyState('No tables match', TB.db.tables.length ? 'Try clearing the search or filters.' : 'Add your first table to get started.',
        TB.db.tables.length ? '<button type="button" class="btn btn-ghost" data-action="tb-clear">Clear filters</button>' : '', 'table') + '</div>';
    }
    if (filters.view === 'list') {
      return '<div class="card flush">' + ui.dataTable([
        { label: 'ID', render: function (t) { return '<strong>' + esc(t.id) + '</strong>'; } },
        { label: 'Name', render: function (t) { return esc(t.name); } },
        { label: 'Type', render: function (t) { return esc(t.type); } },
        { label: 'Capacity', render: function (t) { return t.capacity + ' seats'; } },
        { label: 'Location', render: function (t) { return esc(t.location); } },
        { label: 'Floor', render: function (t) { return esc(t.floor); } },
        { label: 'Status', render: function (t) { return ui.badge(t.status); } },
        { label: 'Actions', cls: 'actions', render: rowActions }
      ], list) + '</div>';
    }
    return '<div class="table-cards">' + list.map(function (t) {
      return '<div class="card table-card"><div class="table-card-top"><div class="table-glyph t-' + ui.slug(t.status) + '">' + ui.icon('table', 22) + '</div>' +
        '<div class="table-card-title"><h4>' + esc(t.name) + '</h4><span class="muted">' + esc(t.id) + ' · ' + esc(t.type) + '</span></div>' + ui.badge(t.status) + '</div>' +
        '<div class="table-card-meta"><span>' + ui.icon('armchair', 15) + ' ' + t.capacity + ' seats</span><span>' + ui.icon('layout', 15) + ' ' + esc(t.location) + '</span><span>' + ui.icon('grid', 15) + ' ' + esc(t.floor) + '</span></div>' +
        rowActions(t) + '</div>';
    }).join('') + '</div>';
  }

  function render(root) {
    var canWrite = TB.auth.can('table.write');
    var total = TB.db.tables.length;
    var counts = {};
    TB.const.TABLE_STATUSES.forEach(function (s) { counts[s] = TB.db.tables.filter(function (t) { return t.status === s; }).length; });

    root.innerHTML =
      '<div class="toolbar">' +
      '<div class="search">' + ui.icon('search', 18) + '<input type="search" class="input" id="tbSearch" placeholder="Search by name, ID, location…" value="' + esc(filters.q) + '" aria-label="Search tables"></div>' +
      '<select class="select" id="tbType" aria-label="Filter by type">' + ['All'].concat(TB.const.TABLE_TYPES).map(function (o) { return '<option value="' + esc(o) + '"' + (filters.type === o ? ' selected' : '') + '>' + (o === 'All' ? 'All types' : esc(o)) + '</option>'; }).join('') + '</select>' +
      '<select class="select" id="tbStatus" aria-label="Filter by status">' + ['All'].concat(TB.const.TABLE_STATUSES).map(function (o) { return '<option value="' + esc(o) + '"' + (filters.status === o ? ' selected' : '') + '>' + (o === 'All' ? 'All statuses' : esc(o)) + '</option>'; }).join('') + '</select>' +
      '<select class="select" id="tbFloor" aria-label="Filter by floor">' + ['All'].concat(TB.const.FLOORS).map(function (o) { return '<option value="' + esc(o) + '"' + (filters.floor === o ? ' selected' : '') + '>' + (o === 'All' ? 'All floors' : esc(o)) + '</option>'; }).join('') + '</select>' +
      '<div class="seg" role="group" aria-label="View mode"><button type="button" class="' + (filters.view === 'cards' ? 'active' : '') + '" data-action="tb-view-mode" data-mode="cards" aria-label="Card view">' + ui.icon('grid', 16) + '</button>' +
      '<button type="button" class="' + (filters.view === 'list' ? 'active' : '') + '" data-action="tb-view-mode" data-mode="list" aria-label="List view">' + ui.icon('list', 16) + '</button></div>' +
      (canWrite ? '<button type="button" class="btn btn-primary" data-action="tb-add">' + ui.icon('plus', 16) + ' Add table</button>' : '') + '</div>' +
      '<div class="chip-row summary-chips"><span class="chip static">' + total + ' tables</span>' +
      TB.const.TABLE_STATUSES.map(function (s) { return '<span class="chip static">' + ui.badge(s, counts[s]) + ' ' + esc(s) + '</span>'; }).join('') + '</div>' +
      (canWrite ? '' : '<div class="notice">' + ui.icon('lock', 18) + '<div>Staff accounts can view tables but cannot add, edit or delete them.</div></div>') +
      '<div id="tbList">' + listHtml() + '</div>';

    function bind(id, key) {
      document.getElementById(id).addEventListener('change', function (e) { filters[key] = e.target.value; document.getElementById('tbList').innerHTML = listHtml(); });
    }
    bind('tbType', 'type'); bind('tbStatus', 'status'); bind('tbFloor', 'floor');
    document.getElementById('tbSearch').addEventListener('input', U.debounce(function (e) { filters.q = e.target.value; document.getElementById('tbList').innerHTML = listHtml(); }, 150));
  }

  TB.pages.tables = { title: 'Tables', subtitle: 'Add, edit and organise your dining tables', render: render };

  TB.actions['tb-add'] = function () { openForm(); };
  TB.actions['tb-edit'] = function (d) { ui.closeAllModals(); openForm(d.id); };
  TB.actions['tb-view'] = function (d) { openDetail(d.id); };
  TB.actions['tb-delete'] = function (d) { remove(d.id); };
  TB.actions['tb-view-mode'] = function (d) { filters.view = d.mode; TB.app.refresh(); };
  TB.actions['tb-clear'] = function () { filters = { q: '', type: 'All', status: 'All', floor: 'All', view: filters.view }; TB.app.refresh(); };

  return { syncStatuses: syncStatuses, computeStatus: computeStatus, openForm: openForm, openDetail: openDetail, upcomingActive: upcomingActive, bookingsFor: bookingsFor };
})();
