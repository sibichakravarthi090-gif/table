/* ==========================================================================
   customers.js – customer directory: add, edit, delete, search, profiles
   with booking history. total_visits and last_visit are calculated from
   Seated / Completed bookings (see TB.db.recomputeCustomerStats).
   ========================================================================== */
TB.customers = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;
  var PAGE_SIZE = 12;
  var filters = { q: '', sort: 'name', page: 1 };

  function historyOf(id) {
    return TB.db.bookings.filter(function (b) { return b.customer_id === id; })
      .sort(function (a, b) { return (b.booking_date + b.booking_time).localeCompare(a.booking_date + a.booking_time); });
  }

  function statsOf(id) {
    var h = historyOf(id);
    return {
      all: h.length,
      completed: h.filter(function (b) { return b.status === 'Completed'; }).length,
      cancelled: h.filter(function (b) { return b.status === 'Cancelled'; }).length,
      noShow: h.filter(function (b) { return b.status === 'No-Show'; }).length,
      spend: U.sum(h.filter(function (b) { return b.status === 'Completed'; }), function (b) { return b.bill_amount; }),
      upcoming: h.filter(function (b) { return b.booking_date >= U.todayStr() && TB.availability.isBlocking(b.status); })
    };
  }

  function validate(d, editingId) {
    var errors = {};
    if (d.name.length < 2 || d.name.length > 60) errors.name = 'Enter the full name (2–60 characters).';
    if (!U.isEmail(d.email)) errors.email = 'Enter a valid email address.';
    else {
      var dupE = TB.db.customers.find(function (c) { return c.id !== editingId && String(c.email).toLowerCase() === d.email.toLowerCase(); });
      if (dupE) errors.email = 'Email already used by ' + dupE.name + ' (' + dupE.id + ').';
    }
    if (!U.isPhone(d.phone)) errors.phone = 'Enter a valid phone number (at least 10 digits).';
    else {
      var dupP = TB.db.customers.find(function (c) { return c.id !== editingId && U.normPhone(c.phone) === U.normPhone(d.phone); });
      if (dupP) errors.phone = 'Phone already used by ' + dupP.name + ' (' + dupP.id + ').';
    }
    if (d.preferences.length > 400) errors.preferences = 'Keep preferences under 400 characters.';
    return errors;
  }

  function openForm(id) {
    var c = id ? TB.get.customer(id) : null;
    if (id && !c) { ui.toast('That customer no longer exists.', 'error'); return; }
    var v = c || { name: '', email: '', phone: '', preferences: '' };
    var body = '<form id="customerForm" novalidate><div class="form-grid">' +
      ui.field('Customer ID', '<input class="input" value="' + esc(c ? c.id : U.nextId('C-', TB.db.customers, 4, 1001)) + '" disabled>', { name: 'id', hint: 'Generated automatically.' }) +
      ui.field('Full name', ui.input('name', v.name, 'text', 'maxlength="60" autocomplete="off"'), { name: 'name', required: true }) +
      ui.field('Email', ui.input('email', v.email, 'email', 'maxlength="80" autocomplete="off"'), { name: 'email', required: true }) +
      ui.field('Phone number', ui.input('phone', v.phone, 'tel', 'maxlength="20" inputmode="tel" placeholder="98765 43210"'), { name: 'phone', required: true }) +
      ui.field('Preferences', ui.textarea('preferences', v.preferences, 'rows="3" maxlength="400" placeholder="Seating, diet, allergies, favourite dishes…"'), { name: 'preferences', cls: 'span-2' }) +
      '</div></form>';
    var m = ui.modal({
      title: c ? 'Edit customer' : 'Add customer', body: body,
      footer: '<button type="button" class="btn btn-ghost" data-modal-close>Cancel</button><button type="submit" form="customerForm" class="btn btn-primary">' + (c ? 'Save changes' : 'Add customer') + '</button>'
    });
    var form = m.body.querySelector('#customerForm');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = { name: form.name.value.trim(), email: form.email.value.trim(), phone: form.phone.value.trim(), preferences: form.preferences.value.trim() };
      var errors = validate(d, c && c.id);
      if (Object.keys(errors).length) { ui.showErrors(form, errors); return; }
      if (c) { Object.assign(c, d); ui.toast('Customer "' + c.name + '" updated.', 'success'); }
      else {
        TB.db.customers.push({ id: U.nextId('C-', TB.db.customers, 4, 1001), name: d.name, email: d.email, phone: d.phone, preferences: d.preferences, total_visits: 0, last_visit: '', created_at: U.isoNow() });
        ui.toast('Customer "' + d.name + '" added.', 'success');
      }
      TB.db.save('customers');
      m.close();
      TB.app.refresh();
    });
  }

  function openProfile(id) {
    var c = TB.get.customer(id);
    if (!c) { ui.toast('That customer no longer exists.', 'error'); return; }
    var s = statsOf(id), h = historyOf(id);
    var canDelete = TB.auth.can('customer.delete');
    var body = '<div class="detail-head">' + ui.avatar(c.name, 54) + '<div><h4>' + esc(c.name) + '</h4><span class="muted">' + esc(c.id) + '</span></div></div>' +
      '<div class="mini-stats"><div><strong>' + c.total_visits + '</strong><span>Visits</span></div><div><strong>' + esc(U.fmtMoney(s.spend)) + '</strong><span>Total spend</span></div><div><strong>' + s.cancelled + '</strong><span>Cancelled</span></div><div><strong>' + s.noShow + '</strong><span>No-shows</span></div></div>' +
      '<dl class="kv"><dt>Phone</dt><dd>' + esc(c.phone) + '</dd><dt>Email</dt><dd>' + esc(c.email) + '</dd>' +
      '<dt>Last visit</dt><dd>' + (c.last_visit ? esc(U.fmtDate(c.last_visit)) : '<span class="muted">No visits yet</span>') + '</dd>' +
      '<dt>Preferences</dt><dd>' + (c.preferences ? esc(c.preferences) : '<span class="muted">None recorded</span>') + '</dd></dl>' +
      '<h5 class="mini-title">Booking history (' + h.length + ')</h5>' +
      (h.length ? '<ul class="mini-list history">' + h.slice(0, 12).map(function (b) {
        return '<li><span><button type="button" class="link-btn" data-action="bk-view" data-id="' + esc(b.id) + '">' + esc(b.id) + '</button> ' + esc(U.fmtDateShort(b.booking_date)) + ', ' + esc(U.fmtTime(b.booking_time)) + ' · ' + esc(TB.get.tableName(b.table_id)) +
          (b.occasion && b.occasion !== 'None' ? ' <span class="occ" title="' + esc(b.occasion) + '">' + ui.icon('gift', 13) + '</span>' : '') + '</span>' + ui.badge(b.status) + '</li>';
      }).join('') + (h.length > 12 ? '<li class="muted">…and ' + (h.length - 12) + ' older bookings</li>' : '') + '</ul>' : '<p class="muted">No bookings yet.</p>');
    ui.modal({
      title: 'Customer profile', body: body,
      footer: (canDelete ? '<button type="button" class="btn btn-ghost danger-text" data-action="cu-delete" data-id="' + esc(id) + '">' + ui.icon('trash', 16) + ' Delete</button>' : '') +
        '<button type="button" class="btn btn-ghost" data-action="cu-edit" data-id="' + esc(id) + '">' + ui.icon('edit', 16) + ' Edit</button>' +
        '<button type="button" class="btn btn-primary" data-action="cu-book" data-id="' + esc(id) + '">' + ui.icon('plus', 16) + ' New booking</button>'
    });
  }

  function remove(id) {
    if (!TB.auth.can('customer.delete')) { ui.toast('Only Admins and Managers can delete customers.', 'warning'); return; }
    var c = TB.get.customer(id);
    if (!c) return;
    var s = statsOf(id);
    if (s.upcoming.length) {
      ui.alert('Cannot delete ' + c.name, '<p>This customer has <strong>' + U.plural(s.upcoming.length, 'upcoming booking') + '</strong> (' + s.upcoming.slice(0, 4).map(function (b) { return esc(b.id); }).join(', ') + '). Cancel them first.</p>');
      return;
    }
    ui.closeAllModals();
    ui.confirm({
      title: 'Delete ' + c.name + '?', danger: true, confirmText: 'Delete customer',
      html: 'This removes <strong>' + esc(c.name) + '</strong> (' + esc(c.id) + ').' + (s.all ? ' Their ' + U.plural(s.all, 'past booking') + ' will remain in reports and show "Deleted customer".' : '')
    }).then(function (ok) {
      if (!ok) return;
      TB.db.customers = TB.db.customers.filter(function (x) { return x.id !== id; });
      TB.db.save('customers');
      ui.toast('Customer "' + c.name + '" deleted.', 'success');
      TB.app.refresh();
    });
  }

  function filtered() {
    var q = filters.q.trim().toLowerCase(), qd = U.normPhone(q);
    var list = TB.db.customers.filter(function (c) {
      if (!q) return true;
      return (c.id + ' ' + c.name + ' ' + c.email + ' ' + c.phone + ' ' + c.preferences).toLowerCase().indexOf(q) > -1 || (qd.length >= 4 && U.normPhone(c.phone).indexOf(qd) > -1);
    });
    var sorters = {
      name: function (a, b) { return a.name.localeCompare(b.name); },
      visits: function (a, b) { return b.total_visits - a.total_visits || a.name.localeCompare(b.name); },
      recent: function (a, b) { return (b.last_visit || '').localeCompare(a.last_visit || '') || a.name.localeCompare(b.name); }
    };
    return list.sort(sorters[filters.sort] || sorters.name);
  }

  function listHtml() {
    var list = filtered();
    var pg = ui.paginate(list, filters.page, PAGE_SIZE);
    filters.page = pg.page;
    if (!list.length) return '<div class="card">' + ui.emptyState('No customers found', TB.db.customers.length ? 'Try a different search.' : 'Add your first customer.', '', 'users') + '</div>';
    return '<div class="card flush">' + ui.dataTable([
      { label: 'Customer', render: function (c) { return '<div class="cell-person">' + ui.avatar(c.name, 34) + '<div><button type="button" class="link-btn strong" data-action="cu-view" data-id="' + esc(c.id) + '">' + esc(c.name) + '</button><span class="muted">' + esc(c.id) + '</span></div></div>'; } },
      { label: 'Contact', render: function (c) { return esc(c.phone) + '<span class="muted block">' + esc(c.email) + '</span>'; } },
      { label: 'Preferences', cls: 'wrap', render: function (c) { return c.preferences ? '<span class="clamp">' + esc(c.preferences) + '</span>' : '<span class="muted">—</span>'; } },
      { label: 'Visits', render: function (c) { return String(c.total_visits); } },
      { label: 'Last visit', render: function (c) { return c.last_visit ? esc(U.fmtDateShort(c.last_visit) + ' ' + c.last_visit.slice(0, 4)) : '<span class="muted">—</span>'; } },
      { label: 'Actions', cls: 'actions', render: function (c) {
        return '<div class="row-actions"><button type="button" class="btn-icon sm" data-action="cu-view" data-id="' + esc(c.id) + '" aria-label="View ' + esc(c.name) + '" title="View profile">' + ui.icon('eye', 16) + '</button>' +
          '<button type="button" class="btn-icon sm" data-action="cu-edit" data-id="' + esc(c.id) + '" aria-label="Edit ' + esc(c.name) + '" title="Edit">' + ui.icon('edit', 16) + '</button>' +
          (TB.auth.can('customer.delete') ? '<button type="button" class="btn-icon sm danger" data-action="cu-delete" data-id="' + esc(c.id) + '" aria-label="Delete ' + esc(c.name) + '" title="Delete">' + ui.icon('trash', 16) + '</button>' : '') + '</div>';
      } }
    ], pg.items) + ui.pager(pg, 'cu-page') + '</div>';
  }

  function render(root) {
    root.innerHTML = '<div class="toolbar"><div class="search">' + ui.icon('search', 18) + '<input type="search" class="input" id="cuSearch" placeholder="Search name, phone, email, preferences…" value="' + esc(filters.q) + '" aria-label="Search customers"></div>' +
      '<select class="select" id="cuSort" aria-label="Sort customers"><option value="name"' + (filters.sort === 'name' ? ' selected' : '') + '>Sort: Name</option><option value="visits"' + (filters.sort === 'visits' ? ' selected' : '') + '>Sort: Most visits</option><option value="recent"' + (filters.sort === 'recent' ? ' selected' : '') + '>Sort: Recent visit</option></select>' +
      '<button type="button" class="btn btn-primary" data-action="cu-add">' + ui.icon('user-plus', 16) + ' Add customer</button></div>' +
      '<div class="chip-row summary-chips"><span class="chip static">' + U.plural(TB.db.customers.length, 'customer') + '</span></div>' +
      '<div id="cuList">' + listHtml() + '</div>';
    document.getElementById('cuSearch').addEventListener('input', U.debounce(function (e) { filters.q = e.target.value; filters.page = 1; document.getElementById('cuList').innerHTML = listHtml(); }, 150));
    document.getElementById('cuSort').addEventListener('change', function (e) { filters.sort = e.target.value; filters.page = 1; document.getElementById('cuList').innerHTML = listHtml(); });
  }

  TB.pages.customers = { title: 'Customers', subtitle: 'Guest profiles, preferences and visit history', render: render };

  TB.actions['cu-add'] = function () { openForm(); };
  TB.actions['cu-edit'] = function (d) { ui.closeAllModals(); openForm(d.id); };
  TB.actions['cu-view'] = function (d) { ui.closeAllModals(); openProfile(d.id); };
  TB.actions['cu-delete'] = function (d) { remove(d.id); };
  TB.actions['cu-book'] = function (d) { ui.closeAllModals(); TB.bookings.openForm({ preset: { customer_id: d.id } }); };
  TB.actions['cu-page'] = function (d) { filters.page = parseInt(d.page, 10) || 1; document.getElementById('cuList').innerHTML = listHtml(); };

  return { openProfile: openProfile, openForm: openForm, statsOf: statsOf };
})();
