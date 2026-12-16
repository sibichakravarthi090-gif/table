/* ==========================================================================
   bookings.js – create / view / edit / cancel bookings, status workflow,
   double-booking prevention, simulated confirmations, bookings page.
   ========================================================================== */
TB.bookings = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc, A = TB.availability;

  var PAGE_SIZE = 10;
  var filters = { q: '', status: 'All', range: 'upcoming', date: '', page: 1 };

  /* ---------- simulated messages ---------- */
  function buildMessage(b, kind) {
    var c = TB.get.customer(b.customer_id) || { name: 'Guest' };
    var t = TB.get.table(b.table_id);
    var rest = TB.config.restaurant;
    var when = U.fmtDate(b.booking_date) + ' at ' + U.fmtTime(b.booking_time);
    var details = [
      'Booking ID : ' + b.id,
      'Name       : ' + c.name,
      'Table      : ' + (t ? t.name + ' (' + t.location + ')' : 'To be assigned'),
      'Date       : ' + U.fmtDate(b.booking_date),
      'Time       : ' + U.fmtTime(b.booking_time) + ' – ' + U.fmtTime(U.toMin(b.booking_time) + b.duration),
      'Guests     : ' + b.party_size
    ];
    if (b.occasion && b.occasion !== 'None') details.push('Occasion   : ' + b.occasion);
    if (b.special_requests) details.push('Requests   : ' + b.special_requests);
    var block = details.join('\n');
    var subject, intro, outro;
    if (kind === 'cancellation') {
      subject = 'Your reservation at ' + rest + ' has been cancelled (' + b.id + ')';
      intro = 'Dear ' + c.name + ',\n\nYour reservation for ' + when + ' has been cancelled.';
      outro = 'We hope to welcome you another time. You can book again whenever you like.';
    } else if (kind === 'reminder') {
      subject = 'Reminder: your table at ' + rest + ' today at ' + U.fmtTime(b.booking_time);
      intro = 'Dear ' + c.name + ',\n\nThis is a friendly reminder of your reservation today at ' + U.fmtTime(b.booking_time) + '.';
      outro = 'Please arrive on time – we hold tables for 15 minutes. Reply to this message if your plans change.';
    } else if (b.status === 'Pending') {
      subject = 'We received your reservation request (' + b.id + ')';
      intro = 'Dear ' + c.name + ',\n\nThank you for choosing ' + rest + '. Your request for ' + when + ' is received and is awaiting confirmation.';
      outro = 'We will confirm your table shortly.';
    } else {
      subject = 'Booking confirmed at ' + rest + ' (' + b.id + ')';
      intro = 'Dear ' + c.name + ',\n\nYour table at ' + rest + ' is confirmed for ' + when + '.';
      outro = 'We look forward to welcoming you. Please arrive on time – we hold tables for 15 minutes.';
    }
    return { subject: subject, body: intro + '\n\n' + block + '\n\n' + outro + '\n\n– ' + rest };
  }

  // Creates the in-app notification (with a simulated email attached) and returns the message
  function announce(b, kind) {
    var c = TB.get.customer(b.customer_id);
    var msg = buildMessage(b, kind);
    var titles = { confirmation: 'Booking confirmed', pending: 'Booking received', cancellation: 'Booking cancelled' };
    var key = kind === 'cancellation' ? 'cancellation' : (b.status === 'Pending' ? 'pending' : 'confirmation');
    TB.notify.add({
      type: kind === 'cancellation' ? 'cancel' : 'booking',
      title: titles[key] + ': ' + (c ? c.name : 'Guest'),
      message: b.id + ' · ' + TB.get.tableName(b.table_id) + ' · ' + U.fmtDateShort(b.booking_date) + ', ' + U.fmtTime(b.booking_time) + ' (email simulated)',
      booking_id: b.id, email: { to: c ? c.email : '', subject: msg.subject, body: msg.body }
    });
    return { subject: msg.subject, body: msg.body, to: c ? c.email : '' };
  }

  function showConfirmation(b, kind) {
    var c = TB.get.customer(b.customer_id) || {};
    var msg = buildMessage(b, kind || 'confirmation');
    var heading = b.status === 'Pending' ? 'Booking received' : 'Booking confirmed';
    var m = ui.modal({
      title: heading, size: 'md',
      body: '<div class="confirm-hero">' + ui.icon('check', 28) + '<div><h4>' + esc(b.id) + ' · ' + esc(TB.get.tableName(b.table_id)) + '</h4><p>' + esc(c.name || 'Guest') + ' · ' + esc(U.fmtDate(b.booking_date)) + ' · ' + esc(U.fmtTime(b.booking_time)) + '</p></div></div>' +
        '<div class="sim-banner">' + ui.icon('info', 16) + ' Simulated email to <strong>' + esc(c.email || '—') + '</strong>. TableBook does not send real emails.</div>' +
        '<div class="email-subject">' + esc(msg.subject) + '</div><pre class="email-body">' + esc(msg.body) + '</pre>',
      footer: '<button type="button" class="btn btn-ghost" data-copy>' + ui.icon('copy', 16) + ' Copy message</button><button type="button" class="btn btn-primary" data-modal-close>Done</button>'
    });
    m.foot.querySelector('[data-copy]').addEventListener('click', function () { TB.notify.copyText(msg.body); });
  }

  /* ---------- data helpers ---------- */
  function findCustomer(phone, email, preferredId) {
    var ph = U.normPhone(phone), em = String(email || '').toLowerCase();
    var byId = preferredId && TB.get.customer(preferredId);
    if (byId && U.normPhone(byId.phone) === ph) return byId;
    return TB.db.customers.find(function (c) { return ph && U.normPhone(c.phone) === ph; }) ||
      TB.db.customers.find(function (c) { return em && String(c.email).toLowerCase() === em; }) || null;
  }

  function endTime(b) { return U.toMin(b.booking_time) + b.duration; }

  /* ---------- validation (used by the form) ---------- */
  // d = { name, phone, email, party_size, table_id ('' = auto), date, time, duration, status, occasion, special_requests }
  function validate(d, editing, customer) {
    var errors = {};
    if (d.name.length < 2 || d.name.length > 60) errors.name = 'Enter the guest\'s name (2–60 characters).';
    if (!U.isPhone(d.phone)) errors.phone = 'Enter a valid phone number (at least 10 digits).';
    if (!U.isEmail(d.email)) errors.email = 'Enter a valid email address.';
    if (!(d.party_size >= 1 && d.party_size <= 20) || Math.floor(d.party_size) !== d.party_size) errors.party_size = 'Guests must be a whole number from 1 to 20.';
    if (!U.parseDate(d.date)) errors.date = 'Choose a valid date.';
    else if (U.diffDays(U.todayStr(), d.date) > 365) errors.date = 'Bookings can be made up to one year ahead.';
    if (isNaN(U.toMin(d.time))) errors.time = 'Choose a time.';
    if (!(d.duration >= 30 && d.duration <= 300)) errors.duration = 'Choose a duration.';
    if (TB.const.BOOKING_STATUSES.indexOf(d.status) === -1) errors.status = 'Choose a status.';
    if (d.special_requests.length > 300) errors.special_requests = 'Keep special requests under 300 characters.';

    if (!errors.date && !errors.time && !errors.duration) {
      var open = U.toMin(TB.config.openTime), start = U.toMin(d.time);
      var unchanged = editing && editing.booking_date === d.date && editing.booking_time === d.time && editing.duration === d.duration;
      if (start < open) errors.time = 'We open at ' + U.fmtTime(TB.config.openTime) + '.';
      else if (!A.endsBeforeClosing(d.time, d.duration)) errors.time = 'The visit would end after closing (' + U.fmtTime(TB.config.closeTime) + '). Choose an earlier time or shorter duration.';
      else if (!unchanged && d.status !== 'Cancelled' && d.status !== 'No-Show' && d.status !== 'Completed' && A.isPast(d.date, d.time, d.duration)) {
        errors[d.date < U.todayStr() ? 'date' : 'time'] = d.date < U.todayStr() ? 'The date cannot be in the past.' : 'That time has already passed.';
      }
    }

    // Table checks (only when the booking will hold a table)
    var holds = A.isBlocking(d.status);
    if (d.table_id) {
      var t = TB.get.table(d.table_id);
      if (!t) errors.table_id = 'The selected table no longer exists.';
      else if (!errors.party_size && d.party_size > t.capacity) errors.table_id = t.name + ' seats ' + t.capacity + ', but the party has ' + d.party_size + ' guests.';
      else if (holds && t.status === 'Out of Service') errors.table_id = t.name + ' is out of service.';
      else if (holds && !errors.date && !errors.time && !errors.duration) {
        var clash = A.tableConflicts(t.id, d.date, U.toMin(d.time), d.duration, editing && editing.id);
        if (clash.length) {
          errors.table_id = 'Double booking blocked: ' + t.name + ' is already booked ' + U.fmtTime(clash[0].booking_time) + '–' + U.fmtTime(endTime(clash[0])) + ' (' + clash[0].id + ').';
        }
      }
    } else if (holds && !errors.date && !errors.time && !errors.duration && !errors.party_size) {
      if (!A.bestTable({ date: d.date, time: d.time, duration: d.duration, guests: d.party_size, excludeId: editing && editing.id })) {
        errors.table_id = 'No table is free for ' + U.plural(d.party_size, 'guest') + ' at this time. Pick another time or add the guest to the waitlist.';
      }
    }

    // The same guest cannot hold two overlapping bookings
    if (holds && customer && !errors.date && !errors.time && !errors.duration) {
      var cc = A.customerConflicts(customer.id, d.date, U.toMin(d.time), d.duration, editing && editing.id);
      if (cc.length) errors.general = customer.name + ' already has booking ' + cc[0].id + ' at ' + U.fmtTime(cc[0].booking_time) + ' that overlaps this time.';
    }
    return errors;
  }

  /* ---------- booking form ---------- */
  // opts: { id } to edit, or { preset: {...} } to create
  function openForm(opts) {
    opts = opts || {};
    var fromWaitlist = opts.waitlistId || null;   // set when the booking is made from a waitlist entry
    var editing = opts.id ? TB.get.booking(opts.id) : null;
    if (opts.id && !editing) { ui.toast('That booking no longer exists.', 'error'); return; }
    var preset = opts.preset || {};
    var cust = editing ? TB.get.customer(editing.customer_id) : (preset.customer_id ? TB.get.customer(preset.customer_id) : null);

    var date = editing ? editing.booking_date : (preset.date || U.todayStr());
    var time = editing ? editing.booking_time : (preset.time || A.defaultTime(date) || A.slots()[0]);
    if (!editing && date === U.todayStr() && !preset.time && !A.defaultTime(date)) { date = U.addDays(date, 1); time = A.defaultTime(date); }
    var v = {
      name: cust ? cust.name : '', phone: cust ? cust.phone : '', email: cust ? cust.email : '',
      party_size: editing ? editing.party_size : (preset.party_size || 2),
      table_id: editing ? editing.table_id : (preset.table_id || ''),
      date: date, time: time,
      duration: editing ? editing.duration : (preset.duration || TB.config.defaultDuration),
      status: editing ? editing.status : 'Confirmed',
      occasion: editing ? editing.occasion : (preset.occasion || 'None'),
      special_requests: editing ? editing.special_requests : ''
    };

    var timeOpts = A.slots().map(function (t) { return { value: t, label: U.fmtTime(t) }; });
    if (!timeOpts.some(function (o) { return o.value === v.time; })) timeOpts.unshift({ value: v.time, label: U.fmtTime(v.time) });
    var durOpts = TB.config.durations.slice();
    if (durOpts.indexOf(v.duration) === -1) { durOpts.push(v.duration); durOpts.sort(function (a, b) { return a - b; }); }
    var statusOpts = editing ? TB.const.BOOKING_STATUSES : ['Pending', 'Confirmed', 'Seated'];

    var existing = '<option value="">— New or typed below —</option>' + TB.db.customers.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (cust && cust.id === c.id ? ' selected' : '') + '>' + esc(c.name) + ' · ' + esc(c.phone) + '</option>';
    }).join('');

    var body = '<form id="bookingForm" novalidate>' +
      '<div class="form-section">Guest</div>' +
      '<div class="form-grid">' +
      ui.field('Existing customer', '<select class="select" id="f_customer" name="customer">' + existing + '</select>', { name: 'customer', cls: 'span-2', hint: 'Pick a returning guest to fill in their details, or type a new guest below – new guests are added to Customers automatically.' }) +
      ui.field('Customer name', ui.input('name', v.name, 'text', 'maxlength="60" autocomplete="off"'), { name: 'name', required: true }) +
      ui.field('Contact number', ui.input('phone', v.phone, 'tel', 'maxlength="20" inputmode="tel" placeholder="98765 43210"'), { name: 'phone', required: true }) +
      ui.field('Email', ui.input('email', v.email, 'email', 'maxlength="80" autocomplete="off"'), { name: 'email', required: true, cls: 'span-2' }) +
      '</div>' +
      '<div class="form-section">Reservation</div>' +
      '<div class="form-grid cols-3">' +
      ui.field('Date', ui.input('date', v.date, 'date', (editing ? '' : 'min="' + U.todayStr() + '"')), { name: 'date', required: true }) +
      ui.field('Time', ui.select('time', timeOpts, v.time), { name: 'time', required: true }) +
      ui.field('Duration', '<select class="select" id="f_duration" name="duration">' + durOpts.map(function (d) { return '<option value="' + d + '"' + (d === v.duration ? ' selected' : '') + '>' + d + ' min</option>'; }).join('') + '</select>', { name: 'duration', required: true }) +
      ui.field('Number of guests', ui.input('party_size', v.party_size, 'number', 'min="1" max="20" step="1" inputmode="numeric"'), { name: 'party_size', required: true }) +
      ui.field('Table', '<select class="select" id="f_table_id" name="table_id"></select>', { name: 'table_id', required: true, cls: 'span-2' }) +
      '</div>' +
      '<div id="availHint" class="avail-hint" aria-live="polite"></div>' +
      '<div class="form-grid">' +
      ui.field('Status', ui.select('status', statusOpts, v.status), { name: 'status', required: true }) +
      ui.field('Special occasion', ui.select('occasion', TB.const.OCCASIONS, v.occasion), { name: 'occasion' }) +
      ui.field('Special requests', ui.textarea('special_requests', v.special_requests, 'rows="2" maxlength="300" placeholder="Allergies, high chair, window seat…"'), { name: 'special_requests', cls: 'span-2' }) +
      '</div></form>';

    var m = ui.modal({
      title: editing ? 'Edit booking ' + editing.id : 'New booking', size: 'lg', body: body,
      footer: '<button type="button" class="btn btn-ghost" data-modal-close>Cancel</button><button type="submit" form="bookingForm" class="btn btn-primary">' + (editing ? 'Save changes' : 'Create booking') + '</button>'
    });
    var form = m.body.querySelector('#bookingForm');
    var tableSel = form.table_id;
    var hint = m.body.querySelector('#availHint');

    function current() {
      return { date: form.date.value, time: form.time.value, duration: parseInt(form.duration.value, 10), guests: parseInt(form.party_size.value, 10), status: form.status.value };
    }

    // Rebuilds the table dropdown so each option shows whether it is free for the chosen window
    function refreshTables() {
      var c = current(), keep = tableSel.value || (editing ? '' : v.table_id) || '';
      if (tableSel.options.length) keep = tableSel.value;
      var valid = U.parseDate(c.date) && !isNaN(U.toMin(c.time)) && c.duration > 0 && c.guests >= 1;
      var info = valid ? A.analyze({ date: c.date, time: c.time, duration: c.duration, guests: c.guests, excludeId: editing && editing.id }) : [];
      var byId = {}; info.forEach(function (r) { byId[r.table.id] = r; });
      var html = '<option value="">Auto-assign best available table</option>';
      TB.db.tables.slice().sort(function (a, b) { return a.id.localeCompare(b.id, undefined, { numeric: true }); }).forEach(function (t) {
        var r = byId[t.id];
        var label = t.name + ' · ' + t.capacity + ' seats · ' + t.type + (r ? (r.ok ? ' ✓ free' : ' ✗ ' + r.reason) : '');
        html += '<option value="' + esc(t.id) + '"' + (t.id === keep ? ' selected' : '') + '>' + esc(label) + '</option>';
      });
      tableSel.innerHTML = html;
      if (keep && !TB.get.table(keep)) tableSel.value = '';

      if (!valid || !A.isBlocking(c.status)) { hint.innerHTML = ''; return; }
      var free = info.filter(function (r) { return r.ok; });
      if (!A.endsBeforeClosing(c.time, c.duration)) {
        hint.className = 'avail-hint warn'; hint.innerHTML = ui.icon('alert', 16) + ' <span>This visit would end after closing time.</span>'; return;
      }
      if (free.length) {
        hint.className = 'avail-hint ok';
        hint.innerHTML = ui.icon('check', 16) + ' <span><strong>' + U.plural(free.length, 'table') + '</strong> free for ' + U.plural(c.guests, 'guest') + ' at ' + esc(U.fmtTime(c.time)) + '.</span>';
      } else {
        var near = A.nearestSlots({ date: c.date, time: c.time, duration: c.duration, guests: c.guests, excludeId: editing && editing.id }, 4);
        hint.className = 'avail-hint bad';
        hint.innerHTML = ui.icon('alert', 16) + ' <span>No table is free at this time.' + (near.length ? ' Try: ' + near.map(function (s) { return '<button type="button" class="link-btn" data-pick-time="' + s.time + '">' + esc(U.fmtTime(s.time)) + '</button>'; }).join(', ') : '') + '</span>';
      }
    }

    tableSel.innerHTML = '<option value="">Auto-assign best available table</option>';
    if (v.table_id) { tableSel.innerHTML += '<option value="' + esc(v.table_id) + '" selected>' + esc(TB.get.tableName(v.table_id)) + '</option>'; }
    refreshTables();
    ['date', 'time', 'duration', 'party_size', 'status'].forEach(function (n) {
      form[n].addEventListener('input', refreshTables); form[n].addEventListener('change', refreshTables);
    });
    hint.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pick-time]');
      if (b) { form.time.value = b.getAttribute('data-pick-time'); refreshTables(); }
    });

    // choosing an existing customer fills the contact fields
    form.customer.addEventListener('change', function () {
      var c = TB.get.customer(form.customer.value);
      if (c) { form.name.value = c.name; form.phone.value = c.phone; form.email.value = c.email; }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = {
        name: form.name.value.trim(), phone: form.phone.value.trim(), email: form.email.value.trim(),
        party_size: Number(form.party_size.value), table_id: form.table_id.value, date: form.date.value, time: form.time.value,
        duration: parseInt(form.duration.value, 10), status: form.status.value, occasion: form.occasion.value,
        special_requests: form.special_requests.value.trim()
      };
      var customer = findCustomer(d.phone, d.email, form.customer.value);
      var errors = validate(d, editing, customer);
      if (Object.keys(errors).length) { ui.showErrors(form, errors); return; }

      // Resolve the table (auto-assign picks the tightest fit)
      var tableId = d.table_id;
      if (!tableId && A.isBlocking(d.status)) tableId = A.bestTable({ date: d.date, time: d.time, duration: d.duration, guests: d.party_size, excludeId: editing && editing.id }).id;
      if (!tableId) tableId = (editing && editing.table_id) || '';
      if (!tableId) { ui.showErrors(form, { table_id: 'Choose a table.' }); return; }

      // Create the customer if this is a new guest
      var createdCustomer = false;
      if (!customer) {
        customer = {
          id: U.nextId('C-', TB.db.customers, 4, 1001), name: d.name, email: d.email, phone: d.phone,
          preferences: '', total_visits: 0, last_visit: '', created_at: U.isoNow()
        };
        TB.db.customers.push(customer);
        TB.db.save('customers');
        createdCustomer = true;
      }

      var saved, wasStatus = editing ? editing.status : null;
      if (editing) {
        var timeChanged = editing.booking_date !== d.date || editing.booking_time !== d.time;
        Object.assign(editing, {
          customer_id: customer.id, table_id: tableId, booking_date: d.date, booking_time: d.time, duration: d.duration,
          party_size: d.party_size, status: d.status, special_requests: d.special_requests, occasion: d.occasion, updated_at: U.isoNow()
        });
        if (timeChanged) editing.reminder_notified = false;
        saved = editing;
      } else {
        saved = {
          id: U.nextId('BK-', TB.db.bookings, 4, 1001), table_id: tableId, customer_id: customer.id,
          booking_date: d.date, booking_time: d.time, duration: d.duration, party_size: d.party_size, status: d.status,
          special_requests: d.special_requests, occasion: d.occasion, bill_amount: 0, reminder_notified: false,
          created_at: U.isoNow(), updated_at: U.isoNow()
        };
        TB.db.bookings.push(saved);
      }
      TB.db.save('bookings');
      TB.commit();
      TB.notify.checkReminders();
      if (fromWaitlist && !editing) TB.waitlist.markBooked(fromWaitlist);
      m.close();

      var justConfirmed = (!editing && (saved.status === 'Confirmed' || saved.status === 'Pending')) || (editing && wasStatus !== 'Confirmed' && saved.status === 'Confirmed');
      if (justConfirmed) { announce(saved, 'confirmation'); showConfirmation(saved); }
      else ui.toast(editing ? 'Booking ' + saved.id + ' updated.' : 'Booking ' + saved.id + ' created.', 'success');
      if (createdCustomer) ui.toast('New customer "' + customer.name + '" added.', 'info');
      TB.app.refresh();
    });
  }

  /* ---------- details ---------- */
  function openDetail(id) {
    var b = TB.get.booking(id);
    if (!b) { ui.toast('That booking no longer exists.', 'error'); return; }
    var c = TB.get.customer(b.customer_id), t = TB.get.table(b.table_id);
    var today = U.todayStr();
    var body = '<div class="detail-head">' + ui.avatar(c ? c.name : '?', 46) + '<div><h4>' + esc(c ? c.name : 'Deleted customer') + '</h4><span class="muted">' + esc(b.id) + '</span></div>' + ui.badge(b.status) + '</div>' +
      '<dl class="kv">' +
      '<dt>Contact</dt><dd>' + (c ? esc(c.phone) + '<br><span class="muted">' + esc(c.email) + '</span>' : '—') + '</dd>' +
      '<dt>Table</dt><dd>' + esc(t ? t.name + ' · ' + t.capacity + ' seats · ' + t.location : 'Removed table') + '</dd>' +
      '<dt>Date</dt><dd>' + esc(U.fmtDate(b.booking_date)) + '</dd>' +
      '<dt>Time</dt><dd>' + esc(U.fmtTime(b.booking_time) + ' – ' + U.fmtTime(endTime(b))) + ' <span class="muted">(' + b.duration + ' min)</span></dd>' +
      '<dt>Guests</dt><dd>' + b.party_size + '</dd>' +
      '<dt>Occasion</dt><dd>' + (b.occasion && b.occasion !== 'None' ? ui.icon('gift', 14) + ' ' + esc(b.occasion) : '<span class="muted">None</span>') + '</dd>' +
      '<dt>Special requests</dt><dd>' + (b.special_requests ? esc(b.special_requests) : '<span class="muted">None</span>') + '</dd>' +
      (b.status === 'Completed' ? '<dt>Bill amount</dt><dd>' + esc(U.fmtMoney(b.bill_amount)) + '</dd>' : '') +
      '<dt>Created</dt><dd>' + esc(U.fmtDateTime(b.created_at)) + '</dd></dl>';

    var btn = function (act, label, cls, ic) { return '<button type="button" class="btn ' + cls + '" data-action="' + act + '" data-id="' + esc(id) + '">' + (ic ? ui.icon(ic, 16) + ' ' : '') + label + '</button>'; };
    var foot = '';
    if (b.status === 'Pending') foot += btn('bk-confirm', 'Confirm', 'btn-primary', 'check');
    if (b.status === 'Confirmed') foot += btn('bk-seat', 'Seat guests', 'btn-primary', 'users');
    if (b.status === 'Seated') foot += btn('bk-complete', 'Complete', 'btn-primary', 'check');
    if (b.status === 'Pending' || b.status === 'Confirmed') {
      if (b.booking_date <= today) foot += btn('bk-noshow', 'No-show', 'btn-ghost');
      foot += btn('bk-cancel', 'Cancel booking', 'btn-ghost danger-text', 'x');
    }
    foot += btn('bk-edit', 'Edit', 'btn-ghost', 'edit');
    if (b.status === 'Confirmed' || b.status === 'Pending') foot += btn('bk-message', 'View confirmation', 'btn-ghost', 'mail');
    ui.modal({ title: 'Booking details', body: body, footer: foot });
  }

  /* ---------- status changes ---------- */
  function conflictOnReopen(b) { return A.tableConflicts(b.table_id, b.booking_date, U.toMin(b.booking_time), b.duration, b.id); }

  function setStatus(id, status, extra) {
    var b = TB.get.booking(id);
    if (!b) { ui.toast('That booking no longer exists.', 'error'); return false; }
    b.status = status;
    b.updated_at = U.isoNow();
    if (extra) Object.assign(b, extra);
    TB.db.save('bookings');
    TB.commit();
    ui.closeAllModals();
    TB.app.refresh();
    return true;
  }

  function confirmBooking(id) {
    var b = TB.get.booking(id);
    if (!b) return;
    if (conflictOnReopen(b).length) { ui.toast('Cannot confirm: the table is now double-booked at that time.', 'error'); return; }
    setStatus(id, 'Confirmed');
    announce(b, 'confirmation');
    showConfirmation(b);
  }

  function seat(id) {
    var b = TB.get.booking(id);
    if (!b) return;
    if (b.booking_date !== U.todayStr()) { ui.toast('Guests can only be seated on the booking date (' + U.fmtDateShort(b.booking_date) + ').', 'warning'); return; }
    setStatus(id, 'Seated');
    ui.toast(TB.get.customerName(b.customer_id) + ' seated at ' + TB.get.tableName(b.table_id) + '.', 'success');
  }

  function complete(id) {
    var b = TB.get.booking(id);
    if (!b) return;
    var t = TB.get.table(b.table_id);
    var suggested = b.bill_amount || Math.round(b.party_size * TB.config.perGuestEstimate * (t && t.type === 'VIP Table' ? TB.config.vipMultiplier : 1) / 10) * 10;
    var m = ui.modal({
      title: 'Complete booking ' + b.id, size: 'sm',
      body: '<form id="billForm" novalidate>' + ui.field('Bill amount (' + TB.config.currency + ')', ui.input('bill', suggested, 'number', 'min="0" max="1000000" step="10" inputmode="numeric"'), { name: 'bill', hint: 'Used for revenue reports. Pre-filled with an estimate – change it to the real bill.' }) + '</form>',
      footer: '<button type="button" class="btn btn-ghost" data-modal-close>Cancel</button><button type="submit" form="billForm" class="btn btn-primary">Mark completed</button>'
    });
    var form = m.body.querySelector('#billForm');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var amount = Number(form.bill.value);
      if (form.bill.value === '' || !isFinite(amount) || amount < 0 || amount > 1000000) { ui.showErrors(form, { bill: 'Enter an amount between 0 and 1,000,000.' }); return; }
      m.close();
      setStatus(id, 'Completed', { bill_amount: Math.round(amount) });
      ui.toast('Booking ' + id + ' completed. Table is free again.', 'success');
    });
  }

  function cancel(id) {
    var b = TB.get.booking(id);
    if (!b) return;
    ui.confirm({
      title: 'Cancel booking ' + b.id + '?', danger: true, confirmText: 'Cancel booking', cancelText: 'Keep booking',
      html: 'The reservation for <strong>' + esc(TB.get.customerName(b.customer_id)) + '</strong> on ' + esc(U.fmtDate(b.booking_date)) + ' at ' + esc(U.fmtTime(b.booking_time)) + ' will be cancelled and the table released.'
    }).then(function (ok) {
      if (!ok) return;
      setStatus(id, 'Cancelled');
      announce(b, 'cancellation');
      ui.toast('Booking ' + id + ' cancelled. Cancellation message simulated.', 'success');
    });
  }

  function noShow(id) {
    var b = TB.get.booking(id);
    if (!b) return;
    ui.confirm({ title: 'Mark as no-show?', confirmText: 'Mark no-show', html: 'Booking <strong>' + esc(b.id) + '</strong> will be marked as a no-show and the table released.' }).then(function (ok) {
      if (!ok) return;
      setStatus(id, 'No-Show');
      ui.toast('Booking ' + id + ' marked as no-show.', 'info');
    });
  }

  /* ---------- bookings page ---------- */
  var RANGES = [['upcoming', 'Today & upcoming'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'Next 7 days'], ['past', 'Past'], ['all', 'All dates'], ['custom', 'Specific date…']];

  function inRange(b) {
    var today = U.todayStr();
    switch (filters.range) {
      case 'upcoming': return b.booking_date >= today;
      case 'today': return b.booking_date === today;
      case 'tomorrow': return b.booking_date === U.addDays(today, 1);
      case 'week': return b.booking_date >= today && b.booking_date <= U.addDays(today, 6);
      case 'past': return b.booking_date < today;
      case 'custom': return !filters.date || b.booking_date === filters.date;
      default: return true;
    }
  }

  function filtered() {
    var q = filters.q.trim().toLowerCase();
    var list = TB.db.bookings.filter(function (b) {
      if (!inRange(b)) return false;
      if (filters.status !== 'All' && b.status !== filters.status) return false;
      if (q) {
        var c = TB.get.customer(b.customer_id);
        var hay = (b.id + ' ' + (c ? c.name + ' ' + c.phone + ' ' + c.email : '') + ' ' + TB.get.tableName(b.table_id) + ' ' + b.special_requests).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    var asc = ['upcoming', 'today', 'tomorrow', 'week'].indexOf(filters.range) > -1;
    list.sort(function (a, b) { var r = (a.booking_date + a.booking_time).localeCompare(b.booking_date + b.booking_time); return asc ? r : -r; });
    return list;
  }

  function rowActions(b) {
    var open = b.status === 'Pending' || b.status === 'Confirmed';
    return '<div class="row-actions">' +
      '<button type="button" class="btn-icon sm" data-action="bk-view" data-id="' + esc(b.id) + '" aria-label="View booking ' + esc(b.id) + '" title="View">' + ui.icon('eye', 16) + '</button>' +
      '<button type="button" class="btn-icon sm" data-action="bk-edit" data-id="' + esc(b.id) + '" aria-label="Edit booking ' + esc(b.id) + '" title="Edit">' + ui.icon('edit', 16) + '</button>' +
      (open ? '<button type="button" class="btn-icon sm danger" data-action="bk-cancel" data-id="' + esc(b.id) + '" aria-label="Cancel booking ' + esc(b.id) + '" title="Cancel booking">' + ui.icon('x', 16) + '</button>' : '') + '</div>';
  }

  function listHtml() {
    var list = filtered();
    var pg = ui.paginate(list, filters.page, PAGE_SIZE);
    filters.page = pg.page;
    if (!list.length) {
      return '<div class="card">' + ui.emptyState('No bookings found', 'Try a different search, date or status.', '<button type="button" class="btn btn-ghost" data-action="bk-clear">Clear filters</button>', 'clipboard') + '</div>';
    }
    return '<div class="card flush">' + ui.dataTable([
      { label: 'Booking', render: function (b) { return '<button type="button" class="link-btn strong" data-action="bk-view" data-id="' + esc(b.id) + '">' + esc(b.id) + '</button>'; } },
      { label: 'Customer', render: function (b) { var c = TB.get.customer(b.customer_id); return '<div class="cell-person">' + ui.avatar(c ? c.name : '?', 32) + '<div><strong>' + esc(c ? c.name : 'Deleted customer') + '</strong><span class="muted">' + esc(c ? c.phone : '') + '</span></div></div>'; } },
      { label: 'Table', render: function (b) { return esc(TB.get.tableName(b.table_id)); } },
      { label: 'Date & time', render: function (b) { return esc(U.fmtDateShort(b.booking_date)) + ', ' + esc(U.fmtTime(b.booking_time)) + '<span class="muted block">' + b.duration + ' min</span>'; } },
      { label: 'Guests', render: function (b) { return String(b.party_size) + (b.occasion && b.occasion !== 'None' ? ' <span class="occ" title="' + esc(b.occasion) + '">' + ui.icon('gift', 14) + '</span>' : ''); } },
      { label: 'Status', render: function (b) { return ui.badge(b.status); } },
      { label: 'Actions', cls: 'actions', render: rowActions }
    ], pg.items) + ui.pager(pg, 'bk-page') + '</div>';
  }

  function render(root) {
    root.innerHTML =
      '<div class="toolbar">' +
      '<div class="search">' + ui.icon('search', 18) + '<input type="search" class="input" id="bkSearch" placeholder="Search name, phone, ID, table…" value="' + esc(filters.q) + '" aria-label="Search bookings"></div>' +
      '<select class="select" id="bkRange" aria-label="Filter by date">' + RANGES.map(function (r) { return '<option value="' + r[0] + '"' + (filters.range === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select>' +
      '<input type="date" class="input" id="bkDate" aria-label="Specific date" value="' + esc(filters.date) + '"' + (filters.range === 'custom' ? '' : ' hidden') + '>' +
      '<select class="select" id="bkStatus" aria-label="Filter by status">' + ['All'].concat(TB.const.BOOKING_STATUSES).map(function (s) { return '<option value="' + esc(s) + '"' + (filters.status === s ? ' selected' : '') + '>' + (s === 'All' ? 'All statuses' : esc(s)) + '</option>'; }).join('') + '</select>' +
      '<button type="button" class="btn btn-primary" data-action="bk-new">' + ui.icon('plus', 16) + ' New booking</button></div>' +
      '<div id="bkList">' + listHtml() + '</div>';

    var refreshList = function () { document.getElementById('bkList').innerHTML = listHtml(); };
    document.getElementById('bkSearch').addEventListener('input', U.debounce(function (e) { filters.q = e.target.value; filters.page = 1; refreshList(); }, 150));
    document.getElementById('bkStatus').addEventListener('change', function (e) { filters.status = e.target.value; filters.page = 1; refreshList(); });
    document.getElementById('bkRange').addEventListener('change', function (e) {
      filters.range = e.target.value; filters.page = 1;
      var d = document.getElementById('bkDate');
      d.hidden = filters.range !== 'custom';
      if (filters.range === 'custom' && !filters.date) { filters.date = U.todayStr(); d.value = filters.date; }
      refreshList();
    });
    document.getElementById('bkDate').addEventListener('change', function (e) { filters.date = e.target.value; filters.page = 1; refreshList(); });
  }

  TB.pages.bookings = { title: 'Bookings', subtitle: 'Create, edit and manage reservations', render: render };

  TB.actions['bk-new'] = function (d) {
    ui.closeAllModals();
    var preset = {};
    if (d.table) preset.table_id = d.table;
    if (d.date) preset.date = d.date;
    openForm({ preset: preset });
  };
  TB.actions['bk-view'] = function (d) { ui.closeAllModals(); openDetail(d.id); };
  TB.actions['bk-edit'] = function (d) { ui.closeAllModals(); openForm({ id: d.id }); };
  TB.actions['bk-cancel'] = function (d) { cancel(d.id); };
  TB.actions['bk-confirm'] = function (d) { confirmBooking(d.id); };
  TB.actions['bk-seat'] = function (d) { seat(d.id); };
  TB.actions['bk-complete'] = function (d) { ui.closeAllModals(); complete(d.id); };
  TB.actions['bk-noshow'] = function (d) { noShow(d.id); };
  TB.actions['bk-message'] = function (d) { var b = TB.get.booking(d.id); if (b) { ui.closeAllModals(); showConfirmation(b); } };
  TB.actions['bk-page'] = function (d) { filters.page = parseInt(d.page, 10) || 1; document.getElementById('bkList').innerHTML = listHtml(); };
  TB.actions['bk-clear'] = function () { filters = { q: '', status: 'All', range: 'all', date: '', page: 1 }; TB.app.refresh(); };

  return {
    openForm: openForm, openDetail: openDetail, buildMessage: buildMessage, validate: validate, endTime: endTime,
    setFilters: function (f) { Object.assign(filters, f, { page: 1 }); }
  };
})();
