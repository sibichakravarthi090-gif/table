/* ==========================================================================
   users.js – Admin page: user accounts and data tools (backup, reset).
   Reminder: these accounts are a frontend simulation, not real security.
   ========================================================================== */
TB.users = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;

  var ROLE_INFO = {
    Admin: 'Full access, including user accounts and data tools.',
    Manager: 'Bookings, customers, floor plan, tables and reports.',
    Staff: 'Bookings, customers, floor plan, availability, calendar and waitlist.'
  };

  function adminCount() { return TB.db.users.filter(function (u) { return u.role === 'Admin'; }).length; }

  function validate(d, editing) {
    var errors = {};
    if (d.name.length < 2 || d.name.length > 60) errors.name = 'Enter a name (2–60 characters).';
    if (!editing) {
      if (!/^[a-zA-Z0-9._-]{3,20}$/.test(d.username)) errors.username = 'Use 3–20 letters, numbers, dots, dashes or underscores.';
      else if (TB.db.users.some(function (u) { return u.username.toLowerCase() === d.username.toLowerCase(); })) errors.username = 'That username is already taken.';
    }
    if (!U.isEmail(d.email)) errors.email = 'Enter a valid email address.';
    if (TB.const.ROLES.indexOf(d.role) === -1) errors.role = 'Choose a role.';
    if (!editing || d.password) { if (d.password.length < 6) errors.password = 'Use at least 6 characters.'; }
    if (editing && editing.role === 'Admin' && d.role !== 'Admin' && adminCount() <= 1) errors.role = 'There must always be at least one Admin.';
    return errors;
  }

  function openForm(id) {
    var u = id ? TB.get.user(id) : null;
    var v = u || { name: '', username: '', email: '', role: 'Staff' };
    var m = ui.modal({
      title: u ? 'Edit user' : 'Add user',
      body: '<form id="userForm" novalidate><div class="form-grid">' +
        ui.field('Full name', ui.input('name', v.name, 'text', 'maxlength="60"'), { name: 'name', required: true }) +
        ui.field('Username', ui.input('username', v.username, 'text', 'maxlength="20" autocomplete="off"' + (u ? ' disabled' : '')), { name: 'username', required: !u }) +
        ui.field('Email', ui.input('email', v.email || '', 'email', 'maxlength="80"'), { name: 'email', required: true }) +
        ui.field('Role', ui.select('role', TB.const.ROLES, v.role), { name: 'role', required: true, hint: '<span id="roleHint">' + esc(ROLE_INFO[v.role]) + '</span>' }) +
        ui.field(u ? 'New password' : 'Password', ui.input('password', '', 'password', 'autocomplete="new-password"'), { name: 'password', required: !u, cls: 'span-2', hint: u ? 'Leave empty to keep the current password.' : 'Demo only – do not use a real password.' }) +
        '</div></form>',
      footer: '<button type="button" class="btn btn-ghost" data-modal-close>Cancel</button><button type="submit" form="userForm" class="btn btn-primary">' + (u ? 'Save changes' : 'Add user') + '</button>'
    });
    var form = m.body.querySelector('#userForm');
    form.role.addEventListener('change', function () { m.body.querySelector('#roleHint').textContent = ROLE_INFO[form.role.value]; });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = { name: form.name.value.trim(), username: form.username.value.trim(), email: form.email.value.trim(), role: form.role.value, password: form.password.value };
      var errors = validate(d, u);
      if (Object.keys(errors).length) { ui.showErrors(form, errors); return; }
      if (u) {
        u.name = d.name; u.email = d.email; u.role = d.role;
        if (d.password) u.password = d.password;
        ui.toast('User "' + u.username + '" updated.', 'success');
      } else {
        TB.db.users.push({ id: U.nextId('U-', TB.db.users, 3, 1), username: d.username, password: d.password, role: d.role, name: d.name, email: d.email, created_at: U.isoNow() });
        ui.toast('User "' + d.username + '" added.', 'success');
      }
      TB.db.save('users');
      m.close();
      var me = TB.auth.current();
      if (!me || !TB.auth.canAccess('users')) { TB.app.onLogin(); return; }   // role changed on the signed-in account
      TB.app.renderChrome();
      TB.app.refresh();
    });
  }

  function remove(id) {
    var u = TB.get.user(id), me = TB.auth.current();
    if (!u) return;
    if (me && me.id === u.id) { ui.toast('You cannot delete the account you are signed in with.', 'warning'); return; }
    if (u.role === 'Admin' && adminCount() <= 1) { ui.toast('There must always be at least one Admin.', 'warning'); return; }
    ui.confirm({ title: 'Delete user "' + u.username + '"?', danger: true, confirmText: 'Delete user', html: 'This account will no longer be able to sign in.' }).then(function (ok) {
      if (!ok) return;
      TB.db.users = TB.db.users.filter(function (x) { return x.id !== id; });
      TB.db.save('users');
      ui.toast('User deleted.', 'success');
      TB.app.refresh();
    });
  }

  function backup() {
    var data = { app: 'TableBook', version: TB.config.storageVersion, exported_at: U.isoNow(), note: 'Contains demo passwords in plain text.',
      tables: TB.db.tables, bookings: TB.db.bookings, customers: TB.db.customers, waitlist: TB.db.waitlist, users: TB.db.users };
    U.download('tablebook-backup_' + U.todayStr() + '.json', JSON.stringify(data, null, 2), 'application/json');
    ui.toast('Backup downloaded.', 'success');
  }

  function resetDemo() {
    ui.confirm({
      title: 'Reset demo data?', danger: true, confirmText: 'Reset data',
      html: 'All tables, bookings, customers, waitlist entries and notifications will be replaced with fresh demo data dated around today. <strong>Your changes will be lost.</strong> User accounts are kept.'
    }).then(function (ok) {
      if (!ok) return;
      TB.db.resetDemo();
      TB.notify.updateBadge();
      ui.toast('Demo data restored.', 'success');
      TB.app.refresh();
    });
  }

  function render(root) {
    var me = TB.auth.current();
    root.innerHTML =
      '<div class="notice warn">' + ui.icon('shield', 18) + '<div><strong>Frontend simulation.</strong> Accounts and passwords live in this browser\'s Local Storage in plain text. This is not secure authentication – never enter real passwords.</div></div>' +
      '<div class="toolbar"><h3 class="grow">User accounts</h3><button type="button" class="btn btn-primary" data-action="us-add">' + ui.icon('user-plus', 16) + ' Add user</button></div>' +
      '<div class="card flush">' + ui.dataTable([
        { label: 'User', render: function (u) { return '<div class="cell-person">' + ui.avatar(u.name || u.username, 34) + '<div><strong>' + esc(u.name || u.username) + (me && me.id === u.id ? ' <span class="you">You</span>' : '') + '</strong><span class="muted">' + esc(u.email || '') + '</span></div></div>'; } },
        { label: 'Username', render: function (u) { return '<code>' + esc(u.username) + '</code>'; } },
        { label: 'Role', render: function (u) { return ui.badge(u.role === 'Admin' ? 'Confirmed' : u.role === 'Manager' ? 'Completed' : 'Seated', u.role); } },
        { label: 'Access', cls: 'wrap', render: function (u) { return '<span class="muted">' + esc(ROLE_INFO[u.role] || '') + '</span>'; } },
        { label: 'Actions', cls: 'actions', render: function (u) {
          return '<div class="row-actions"><button type="button" class="btn-icon sm" data-action="us-edit" data-id="' + esc(u.id) + '" aria-label="Edit ' + esc(u.username) + '" title="Edit">' + ui.icon('edit', 16) + '</button>' +
            '<button type="button" class="btn-icon sm danger" data-action="us-delete" data-id="' + esc(u.id) + '" aria-label="Delete ' + esc(u.username) + '" title="Delete">' + ui.icon('trash', 16) + '</button></div>';
        } }
      ], TB.db.users) + '</div>' +
      '<div class="toolbar"><h3 class="grow">Data tools</h3></div>' +
      '<div class="card data-tools"><div><h4>Download backup</h4><p class="muted">Saves tables, bookings, customers, waitlist and users as a JSON file.</p></div><button type="button" class="btn btn-ghost" data-action="us-backup">' + ui.icon('download', 16) + ' Download backup</button></div>' +
      '<div class="card data-tools"><div><h4>Reset demo data</h4><p class="muted">Replaces everything except user accounts with fresh sample data. Use this if you want to start over.</p></div><button type="button" class="btn btn-ghost danger-text" data-action="us-reset">' + ui.icon('refresh', 16) + ' Reset demo data</button></div>' +
      '<div class="card data-tools"><div><h4>Storage</h4><p class="muted">' + (TB.store.isPersistent() ? 'Data is saved in this browser\'s Local Storage and survives page refreshes.' : 'Local Storage is unavailable – changes will be lost when the page is closed.') + '</p></div></div>';
  }

  TB.pages.users = { title: 'Users & Data', subtitle: 'Manage accounts and data (Admin only)', render: render };
  TB.actions['us-add'] = function () { openForm(); };
  TB.actions['us-edit'] = function (d) { openForm(d.id); };
  TB.actions['us-delete'] = function (d) { remove(d.id); };
  TB.actions['us-backup'] = backup;
  TB.actions['us-reset'] = function () { if (!TB.auth.can('data.reset')) { ui.toast('Only Admins can reset data.', 'warning'); return; } resetDemo(); };

  return {};
})();
