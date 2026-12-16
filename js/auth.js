/* ==========================================================================
   auth.js – simulated login, registration, logout and role permissions.

   IMPORTANT: this is a *frontend simulation*. Usernames and passwords are
   kept in Local Storage in plain text, which anyone with access to the
   browser can read. Real applications must check credentials on a server and
   store only salted password hashes. Do not use real passwords here.
   ========================================================================== */
TB.auth = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;

  // Which roles may open which pages
  var PAGE_ACCESS = {
    dashboard: ['Admin', 'Manager', 'Staff'],
    bookings: ['Admin', 'Manager', 'Staff'],
    floorplan: ['Admin', 'Manager', 'Staff'],
    availability: ['Admin', 'Manager', 'Staff'],
    calendar: ['Admin', 'Manager', 'Staff'],
    customers: ['Admin', 'Manager', 'Staff'],
    waitlist: ['Admin', 'Manager', 'Staff'],
    tables: ['Admin', 'Manager'],
    reports: ['Admin', 'Manager'],
    users: ['Admin']
  };

  // Which roles may perform sensitive actions
  var ACTION_ACCESS = {
    'table.write': ['Admin', 'Manager'],
    'customer.delete': ['Admin', 'Manager'],
    'data.reset': ['Admin'],
    'users.manage': ['Admin']
  };

  function current() {
    var s = TB.store.get('session', null);
    if (!s || !s.userId) return null;
    return TB.get.user(s.userId);
  }

  function can(action) {
    var u = current();
    return !!u && (ACTION_ACCESS[action] || []).indexOf(u.role) > -1;
  }

  function canAccess(page) {
    var u = current();
    return !!u && (PAGE_ACCESS[page] || []).indexOf(u.role) > -1;
  }

  function setAlert(el, message, type) {
    if (!el) return;
    if (!message) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.className = 'form-alert' + (type === 'success' ? ' success' : '');
    el.innerHTML = ui.icon(type === 'success' ? 'check' : 'alert', 18) + '<div>' + esc(message) + '</div>';
  }

  function login(username, password) {
    var name = String(username || '').trim().toLowerCase();
    if (!name || !password) return { ok: false, error: 'Please enter both username and password.' };
    var user = TB.db.users.find(function (u) { return String(u.username).toLowerCase() === name && u.password === password; });
    if (!user) return { ok: false, error: 'Incorrect username or password.' };
    TB.store.set('session', { userId: user.id, at: U.isoNow() });
    return { ok: true, user: user };
  }

  function logout() { TB.store.remove('session'); }

  function validateRegistration(d) {
    var errors = {};
    if (d.name.length < 2 || d.name.length > 60) errors.name = 'Enter your full name (2–60 characters).';
    if (!/^[a-zA-Z0-9._-]{3,20}$/.test(d.username)) errors.username = 'Use 3–20 letters, numbers, dots, dashes or underscores.';
    else if (TB.db.users.some(function (u) { return String(u.username).toLowerCase() === d.username.toLowerCase(); })) errors.username = 'That username is already taken.';
    if (!U.isEmail(d.email)) errors.email = 'Enter a valid email address.';
    if (d.password.length < 6) errors.password = 'Use at least 6 characters.';
    if (d.confirm !== d.password) errors.confirm = 'Passwords do not match.';
    if (TB.const.ROLES.indexOf(d.role) === -1) errors.general = 'Choose a valid role.';
    return errors;
  }

  function switchTab(tab) {
    var isLogin = tab !== 'register';
    document.getElementById('loginForm').hidden = !isLogin;
    document.getElementById('registerForm').hidden = isLogin;
    document.querySelectorAll('[data-action="auth-tab"]').forEach(function (b) {
      var active = b.getAttribute('data-tab') === (isLogin ? 'login' : 'register');
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function bindUI() {
    // password show/hide buttons
    document.querySelectorAll('[data-action="toggle-pw"]').forEach(function (b) { b.innerHTML = ui.icon('eye', 18); });

    var loginForm = document.getElementById('loginForm');
    var registerForm = document.getElementById('registerForm');

    loginForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var res = login(loginForm.username.value, loginForm.password.value);
      if (!res.ok) { setAlert(document.getElementById('loginAlert'), res.error); return; }
      setAlert(document.getElementById('loginAlert'), '');
      loginForm.reset();
      TB.app.onLogin();
    });

    registerForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = {
        name: registerForm.name.value.trim(),
        username: registerForm.username.value.trim(),
        email: registerForm.email.value.trim(),
        role: registerForm.role.value,
        password: registerForm.password.value,
        confirm: registerForm.confirm.value
      };
      var errors = validateRegistration(data);
      if (Object.keys(errors).length) { ui.showErrors(registerForm, errors); return; }
      ui.clearErrors(registerForm);
      TB.db.users.push({
        id: U.nextId('U-', TB.db.users, 3, 1), username: data.username, password: data.password,
        role: data.role, name: data.name, email: data.email, created_at: U.isoNow()
      });
      TB.db.save('users');
      registerForm.reset();
      switchTab('login');
      loginForm.username.value = data.username;
      loginForm.password.value = '';
      setAlert(document.getElementById('loginAlert'), 'Account created. Sign in with your new username and password.', 'success');
      loginForm.password.focus();
    });
  }

  TB.actions['auth-tab'] = function (d) { switchTab(d.tab); };
  TB.actions['demo-fill'] = function (d) {
    var form = document.getElementById('loginForm');
    switchTab('login');
    form.username.value = d.user;
    form.password.value = d.pass;
    setAlert(document.getElementById('loginAlert'), '');
    form.querySelector('button[type=submit]').focus();
  };
  TB.actions['toggle-pw'] = function (d, el) {
    var input = document.getElementById(d.target);
    if (!input) return;
    var show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    el.innerHTML = ui.icon(show ? 'eye-off' : 'eye', 18);
  };

  return { current: current, can: can, canAccess: canAccess, login: login, logout: logout, bindUI: bindUI, pageAccess: PAGE_ACCESS };
})();
