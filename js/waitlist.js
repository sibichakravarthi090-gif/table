/* ==========================================================================
   waitlist.js – guests who could not get a table. Staff can see which
   waiting parties now fit a free table and convert them into bookings.
   ========================================================================== */
TB.waitlist = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;
  var filter = 'Active';

  function validate(d) {
    var errors = {};
    if (d.name.length < 2 || d.name.length > 60) errors.name = 'Enter the guest\'s name (2–60 characters).';
    if (!U.isPhone(d.phone)) errors.phone = 'Enter a valid phone number (at least 10 digits).';
    if (!(d.party_size >= 1 && d.party_size <= 20) || Math.floor(d.party_size) !== d.party_size) errors.party_size = 'Guests must be a whole number from 1 to 20.';
    if (!U.parseDate(d.date)) errors.date = 'Choose a valid date.';
    else if (d.date < U.todayStr()) errors.date = 'The date cannot be in the past.';
    if (isNaN(U.toMin(d.time))) errors.time = 'Choose a time.';
    if (d.notes.length > 200) errors.notes = 'Keep notes under 200 characters.';
    return errors;
  }

  function openForm(opts) {
    opts = opts || {};
    var w = opts.id ? TB.get.waitlist(opts.id) : null;
    if (opts.id && !w) { ui.toast('That entry no longer exists.', 'error'); return; }
    var p = opts.preset || {};
    var v = w || { name: '', phone: '', party_size: p.party_size || 2, date: p.date || U.todayStr(), time: p.time || TB.availability.defaultTime(p.date || U.todayStr()) || '19:00', preferred_type: p.preferred_type || 'Any', notes: '' };
    var timeOpts = TB.availability.slots().map(function (t) { return { value: t, label: U.fmtTime(t) }; });
    var typeOpts = ['Any'].concat(TB.const.TABLE_TYPES);
    var m = ui.modal({
      title: w ? 'Edit waitlist entry' : 'Add to waitlist',
      body: '<form id="wlForm" novalidate><div class="form-grid">' +
        ui.field('Guest name', ui.input('name', v.name, 'text', 'maxlength="60"'), { name: 'name', required: true }) +
        ui.field('Phone number', ui.input('phone', v.phone, 'tel', 'maxlength="20" inputmode="tel"'), { name: 'phone', required: true }) +
        ui.field('Date', ui.input('date', v.date, 'date', 'min="' + U.todayStr() + '"'), { name: 'date', required: true }) +
        ui.field('Preferred time', ui.select('time', timeOpts, v.time), { name: 'time', required: true }) +
        ui.field('Guests', ui.input('party_size', v.party_size, 'number', 'min="1" max="20" step="1" inputmode="numeric"'), { name: 'party_size', required: true }) +
        ui.field('Preferred table type', ui.select('preferred_type', typeOpts, v.preferred_type), { name: 'preferred_type' }) +
        ui.field('Notes', ui.textarea('notes', v.notes, 'rows="2" maxlength="200"'), { name: 'notes', cls: 'span-2' }) +
        '</div></form>',
      footer: '<button type="button" class="btn btn-ghost" data-modal-close>Cancel</button><button type="submit" form="wlForm" class="btn btn-primary">' + (w ? 'Save changes' : 'Add to waitlist') + '</button>'
    });
    var form = m.body.querySelector('#wlForm');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = { name: form.name.value.trim(), phone: form.phone.value.trim(), party_size: Number(form.party_size.value), date: form.date.value, time: form.time.value, preferred_type: form.preferred_type.value, notes: form.notes.value.trim() };
      var errors = validate(d);
      if (Object.keys(errors).length) { ui.showErrors(form, errors); return; }
      if (w) { Object.assign(w, d); ui.toast('Waitlist entry updated.', 'success'); }
      else {
        var item = Object.assign({ id: U.nextId('WL-', TB.db.waitlist, 3, 1), status: 'Waiting', created_at: U.isoNow() }, d);
        TB.db.waitlist.push(item);
        TB.notify.add({ type: 'waitlist', title: 'Added to waitlist: ' + d.name, message: U.plural(d.party_size, 'guest') + ' · ' + U.fmtDateShort(d.date) + ', ' + U.fmtTime(d.time) });
        ui.toast(d.name + ' added to the waitlist.', 'success');
      }
      TB.db.save('waitlist');
      m.close();
      TB.app.refresh();
    });
  }

  // Which free tables would fit this waiting party right now?
  function matches(w) {
    if (w.date < U.todayStr() || TB.availability.isPast(w.date, w.time, TB.config.defaultDuration)) return [];
    if (!TB.availability.endsBeforeClosing(w.time, TB.config.defaultDuration)) return [];
    return TB.availability.freeTables({ date: w.date, time: w.time, duration: TB.config.defaultDuration, guests: w.party_size, type: w.preferred_type })
      .filter(function (r) { return r.typeMatch; });
  }

  function setStatus(id, status) {
    var w = TB.get.waitlist(id);
    if (!w) return;
    w.status = status;
    TB.db.save('waitlist');
    TB.app.refresh();
  }

  function book(id) {
    var w = TB.get.waitlist(id);
    if (!w) return;
    var existing = TB.db.customers.find(function (c) { return U.normPhone(c.phone) === U.normPhone(w.phone); });
    var best = TB.availability.bestTable({ date: w.date, time: w.time, duration: TB.config.defaultDuration, guests: w.party_size, type: w.preferred_type }) ||
      TB.availability.bestTable({ date: w.date, time: w.time, duration: TB.config.defaultDuration, guests: w.party_size });
    TB.bookings.openForm({ waitlistId: id, preset: { date: w.date, time: w.time, party_size: w.party_size, table_id: best ? best.id : '', customer_id: existing ? existing.id : '' } });
    // pre-fill guest details for new customers once the modal exists
    if (!existing) {
      var form = document.getElementById('bookingForm');
      if (form) { form.name.value = w.name; form.phone.value = w.phone; }
    }
  }

  function filtered() {
    var list = TB.db.waitlist.slice().sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); });
    if (filter === 'Active') return list.filter(function (w) { return w.status === 'Waiting' || w.status === 'Notified'; });
    if (filter === 'All') return list;
    return list.filter(function (w) { return w.status === filter; });
  }

  function render(root) {
    var list = filtered();
    var active = TB.db.waitlist.filter(function (w) { return w.status === 'Waiting' || w.status === 'Notified'; }).length;
    var rows = list.length ? ui.dataTable([
      { label: 'Guest', render: function (w) { return '<div class="cell-person">' + ui.avatar(w.name, 32) + '<div><strong>' + esc(w.name) + '</strong><span class="muted">' + esc(w.phone) + '</span></div></div>'; } },
      { label: 'When', render: function (w) { return esc(U.fmtDateShort(w.date)) + ', ' + esc(U.fmtTime(w.time)); } },
      { label: 'Guests', render: function (w) { return String(w.party_size) + '<span class="muted block">' + esc(w.preferred_type === 'Any' ? 'Any table' : w.preferred_type) + '</span>'; } },
      { label: 'Table match', cls: 'wrap', render: function (w) {
        if (w.status !== 'Waiting' && w.status !== 'Notified') return '<span class="muted">—</span>';
        var m = matches(w);
        return m.length ? '<span class="badge s-available">' + U.plural(m.length, 'table') + ' free</span>' : '<span class="muted">None free yet</span>';
      } },
      { label: 'Status', render: function (w) { return ui.badge(w.status === 'Waiting' ? 'Pending' : w.status === 'Notified' ? 'Confirmed' : w.status === 'Booked' ? 'Completed' : 'Cancelled', w.status); } },
      { label: 'Actions', cls: 'actions', render: function (w) {
        var open = w.status === 'Waiting' || w.status === 'Notified';
        return '<div class="row-actions">' +
          (open ? '<button type="button" class="btn btn-primary btn-sm" data-action="wl-book" data-id="' + esc(w.id) + '">Book table</button>' +
            (w.status === 'Waiting' ? '<button type="button" class="btn-icon sm" data-action="wl-notify" data-id="' + esc(w.id) + '" aria-label="Mark ' + esc(w.name) + ' as notified" title="Mark as notified (simulated)">' + ui.icon('send', 16) + '</button>' : '') +
            '<button type="button" class="btn-icon sm" data-action="wl-edit" data-id="' + esc(w.id) + '" aria-label="Edit entry" title="Edit">' + ui.icon('edit', 16) + '</button>' : '') +
          '<button type="button" class="btn-icon sm danger" data-action="wl-remove" data-id="' + esc(w.id) + '" aria-label="' + (open ? 'Remove from waitlist' : 'Delete entry') + '" title="' + (open ? 'Remove' : 'Delete') + '">' + ui.icon(open ? 'x' : 'trash', 16) + '</button></div>';
      } }
    ], list) : ui.emptyState('Waitlist is empty', 'Guests who cannot get a table can be added here and booked when one frees up.', '', 'list');
    root.innerHTML = '<div class="toolbar"><select class="select" id="wlFilter" aria-label="Filter waitlist">' + ['Active', 'Booked', 'Removed', 'All'].map(function (f) { return '<option' + (filter === f ? ' selected' : '') + '>' + f + '</option>'; }).join('') + '</select>' +
      '<span class="muted grow">' + U.plural(active, 'party', 'parties') + ' waiting</span>' +
      '<button type="button" class="btn btn-primary" data-action="wl-add">' + ui.icon('plus', 16) + ' Add to waitlist</button></div>' +
      '<div class="card flush">' + rows + '</div>';
    document.getElementById('wlFilter').addEventListener('change', function (e) { filter = e.target.value; TB.app.refresh(); });
  }

  TB.pages.waitlist = { title: 'Waitlist', subtitle: 'Guests waiting for a table', render: render };
  TB.actions['wl-add'] = function () { openForm(); };
  TB.actions['wl-edit'] = function (d) { openForm({ id: d.id }); };
  TB.actions['wl-book'] = function (d) { book(d.id); };
  TB.actions['wl-notify'] = function (d) {
    var w = TB.get.waitlist(d.id);
    if (!w) return;
    TB.notify.add({ type: 'waitlist', title: 'Waitlist guest notified: ' + w.name, message: 'Simulated SMS to ' + w.phone + ': "A table may be available for ' + U.plural(w.party_size, 'guest') + ' at ' + U.fmtTime(w.time) + '."' });
    setStatus(d.id, 'Notified');
    ui.toast('Notification simulated for ' + w.name + '. No SMS was actually sent.', 'info');
  };
  TB.actions['wl-remove'] = function (d) {
    var w = TB.get.waitlist(d.id);
    if (!w) return;
    var open = w.status === 'Waiting' || w.status === 'Notified';
    ui.confirm({ title: open ? 'Remove from waitlist?' : 'Delete entry?', danger: true, confirmText: open ? 'Remove' : 'Delete', html: open ? '<strong>' + esc(w.name) + '</strong> will be removed from the waitlist.' : 'This entry will be deleted permanently.' }).then(function (ok) {
      if (!ok) return;
      if (open) { setStatus(d.id, 'Removed'); ui.toast('Removed from waitlist.', 'success'); }
      else { TB.db.waitlist = TB.db.waitlist.filter(function (x) { return x.id !== d.id; }); TB.db.save('waitlist'); TB.app.refresh(); ui.toast('Entry deleted.', 'success'); }
    });
  };

  // Called by the booking form after a booking made from the waitlist is saved
  function markBooked(id) {
    var w = TB.get.waitlist(id);
    if (w && (w.status === 'Waiting' || w.status === 'Notified')) { w.status = 'Booked'; TB.db.save('waitlist'); }
  }

  return { openForm: openForm, matches: matches, markBooked: markBooked };
})();
