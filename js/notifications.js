/* ==========================================================================
   notifications.js – in-app notification panel, simulated emails and
   booking reminders.  Nothing is ever sent to a real email address.
   ========================================================================== */
TB.notify = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;

  var TYPE_ICON = { booking: 'clipboard', cancel: 'x', reminder: 'clock', email: 'mail', waitlist: 'list', system: 'info' };

  // n = { type, title, message, booking_id?, email?: {to, subject, body} }
  function add(n) {
    var item = {
      id: U.nextId('N-', TB.db.notifications, 4, 1),
      type: n.type || 'system', title: n.title || '', message: n.message || '',
      time: U.isoNow(), read: false,
      booking_id: n.booking_id || null, email: n.email || null
    };
    TB.db.notifications.unshift(item);
    if (TB.db.notifications.length > 80) TB.db.notifications.length = 80;
    TB.db.save('notifications');
    updateBadge();
    var panel = document.getElementById('notifPanel');
    if (panel && panel.classList.contains('open')) render();
    return item;
  }

  function unreadCount() { return TB.db.notifications.filter(function (n) { return !n.read; }).length; }

  function updateBadge() {
    var b = document.getElementById('notifBadge');
    if (!b) return;
    var c = unreadCount();
    b.hidden = c === 0;
    b.textContent = c > 9 ? '9+' : String(c);
  }

  function render() {
    var panel = document.getElementById('notifPanel');
    if (!panel) return;
    var list = TB.db.notifications;
    var items = list.length ? list.map(function (n) {
      return '<button type="button" class="notif-item' + (n.read ? '' : ' unread') + '" data-action="notif-open" data-id="' + esc(n.id) + '">' +
        '<span class="notif-icon t-' + esc(n.type) + '">' + ui.icon(TYPE_ICON[n.type] || 'info', 16) + '</span>' +
        '<span class="notif-text"><strong>' + esc(n.title) + '</strong><span>' + esc(n.message) + '</span>' +
        '<small>' + esc(U.relTime(n.time)) + (n.email ? ' · simulated email' : '') + '</small></span></button>';
    }).join('') : '<div class="notif-empty">' + ui.icon('bell', 28) + '<p>You are all caught up.</p></div>';

    panel.innerHTML =
      '<div class="panel-head"><strong>Notifications</strong>' +
      '<div class="panel-head-actions">' +
      '<button type="button" class="link-btn" data-action="notif-read-all">Mark all read</button>' +
      '<button type="button" class="link-btn" data-action="notif-clear">Clear all</button></div></div>' +
      '<div class="notif-list">' + items + '</div>' +
      '<div class="panel-foot">Emails and SMS in TableBook are simulated – nothing is actually sent.</div>';
  }

  function showEmail(n) {
    var e = n.email;
    if (!e) return;
    var m = ui.modal({
      title: 'Simulated email', size: 'md',
      body: '<div class="sim-banner">' + ui.icon('info', 16) + ' This is a preview only. No real email was sent.</div>' +
        '<dl class="email-meta"><dt>To</dt><dd>' + esc(e.to) + '</dd><dt>Subject</dt><dd>' + esc(e.subject) + '</dd><dt>Sent</dt><dd>' + esc(U.fmtDateTime(n.time)) + ' (simulated)</dd></dl>' +
        '<pre class="email-body">' + esc(e.body) + '</pre>',
      footer: '<button type="button" class="btn btn-ghost" data-copy>' + ui.icon('copy', 16) + ' Copy message</button><button type="button" class="btn btn-primary" data-modal-close>Close</button>'
    });
    m.foot.querySelector('[data-copy]').addEventListener('click', function () { copyText(e.body); });
  }

  function copyText(text) {
    var done = function () { ui.toast('Message copied to clipboard.', 'success'); };
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (err) { ui.toast('Could not copy automatically – select the text and copy it.', 'warning'); }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }

  // Creates a reminder for bookings that start within the next few hours today
  function checkReminders() {
    var today = U.todayStr(), nowM = U.nowMin(), lead = TB.config.reminderLeadMin, created = 0;
    TB.db.bookings.forEach(function (b) {
      if (b.booking_date !== today || b.reminder_notified) return;
      if (b.status !== 'Confirmed' && b.status !== 'Pending') return;
      var start = U.toMin(b.booking_time);
      if (start - nowM > lead || start + 30 < nowM) return;
      b.reminder_notified = true;
      var c = TB.get.customer(b.customer_id);
      var msg = TB.bookings.buildMessage(b, 'reminder');
      add({
        type: 'reminder', title: 'Reminder: ' + (c ? c.name : 'Guest') + ' at ' + U.fmtTime(b.booking_time),
        message: b.id + ' · ' + TB.get.tableName(b.table_id) + ' · ' + U.plural(b.party_size, 'guest') + ' (reminder email simulated)',
        booking_id: b.id, email: { to: c ? c.email : '', subject: msg.subject, body: msg.body }
      });
      created++;
    });
    if (created) TB.db.save('bookings');
    return created;
  }

  TB.actions['notif-open'] = function (d) {
    var n = TB.db.notifications.find(function (x) { return x.id === d.id; });
    if (!n) return;
    n.read = true;
    TB.db.save('notifications');
    updateBadge();
    TB.app.closeDropdowns();
    if (n.email) showEmail(n);
    else if (n.booking_id && TB.get.booking(n.booking_id)) TB.bookings.openDetail(n.booking_id);
  };
  TB.actions['notif-read-all'] = function () {
    TB.db.notifications.forEach(function (n) { n.read = true; });
    TB.db.save('notifications'); updateBadge(); render();
  };
  TB.actions['notif-clear'] = function () {
    TB.db.notifications.length = 0;
    TB.db.save('notifications'); updateBadge(); render();
  };

  return { add: add, render: render, updateBadge: updateBadge, showEmail: showEmail, copyText: copyText, checkReminders: checkReminders, unreadCount: unreadCount };
})();
