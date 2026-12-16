/* ==========================================================================
   script.js – application controller.
   Starts the app, shows login or the dashboard shell, builds the role-based
   navigation, handles hash routing (#/bookings), the theme, dropdown menus,
   the mobile menu and one global click handler for every data-action button.
   ========================================================================== */
TB.app = (function () {
  'use strict';
  var U = TB.util, ui = TB.ui, esc = U.esc;

  var NAV = [
    { group: 'Overview', items: [['dashboard', 'Dashboard', 'grid']] },
    { group: 'Reservations', items: [['bookings', 'Bookings', 'clipboard'], ['calendar', 'Calendar', 'calendar'], ['availability', 'Availability', 'clock'], ['waitlist', 'Waitlist', 'list']] },
    { group: 'Restaurant', items: [['floorplan', 'Floor plan', 'layout'], ['tables', 'Tables', 'table'], ['customers', 'Customers', 'users']] },
    { group: 'Insights', items: [['reports', 'Reports', 'bar-chart']] },
    { group: 'Admin', items: [['users', 'Users & data', 'shield']] }
  ];

  var currentPage = null;

  /* ---------- theme ---------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelectorAll('[data-theme-btn]').forEach(function (b) {
      b.innerHTML = ui.icon(theme === 'dark' ? 'sun' : 'moon', 20);
      b.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      b.setAttribute('title', theme === 'dark' ? 'Light mode' : 'Dark mode');
    });
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#14111f' : '#8B5CF6');
  }

  function toggleTheme() {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    TB.store.set('theme', next);
    applyTheme(next);
  }

  /* ---------- navigation ---------- */
  function pageFromHash() {
    var m = /^#\/([a-z]+)/.exec(location.hash || '');
    return m ? m[1] : 'dashboard';
  }

  function navigate(page) {
    if (pageFromHash() === page && currentPage === page) { refresh(); return; }
    location.hash = '#/' + page;      // triggers the hashchange handler
  }

  function renderNav() {
    var user = TB.auth.current();
    var nav = document.getElementById('nav');
    if (!user) { nav.innerHTML = ''; return; }
    nav.innerHTML = NAV.map(function (g) {
      var items = g.items.filter(function (i) { return TB.auth.canAccess(i[0]); });
      if (!items.length) return '';
      return '<div class="nav-group"><div class="nav-label">' + esc(g.group) + '</div>' + items.map(function (i) {
        return '<a class="nav-link' + (currentPage === i[0] ? ' active' : '') + '" href="#/' + i[0] + '" data-nav="' + i[0] + '"' + (currentPage === i[0] ? ' aria-current="page"' : '') + '>' + ui.icon(i[2], 20) + '<span>' + esc(i[1]) + '</span></a>';
      }).join('') + '</div>';
    }).join('');
  }

  function renderChrome() {
    var user = TB.auth.current();
    if (!user) return;
    document.getElementById('brandRestaurant').textContent = TB.config.restaurant;
    document.getElementById('userAvatar').innerHTML = ui.avatar(user.name || user.username, 36);
    document.getElementById('userName').textContent = user.name || user.username;
    document.getElementById('userRole').textContent = user.role;
    document.getElementById('userPanel').innerHTML =
      '<div class="user-panel-head">' + ui.avatar(user.name || user.username, 44) + '<div><strong>' + esc(user.name || user.username) + '</strong><span class="muted">' + esc(user.email || user.username) + '</span></div></div>' +
      '<div class="user-panel-role">' + ui.badge(user.role === 'Admin' ? 'Confirmed' : user.role === 'Manager' ? 'Completed' : 'Seated', user.role) + '</div>' +
      '<button type="button" class="menu-item" data-action="theme-toggle">' + ui.icon('moon', 18) + ' Toggle dark mode</button>' +
      '<button type="button" class="menu-item" data-action="logout">' + ui.icon('log-out', 18) + ' Sign out</button>';
    document.getElementById('sidebarFoot').innerHTML =
      '<div class="role-card">' + ui.icon('shield', 18) + '<div><strong>' + esc(user.role) + ' access</strong><span>' + esc({ Admin: 'All modules', Manager: 'Operations & reports', Staff: 'Front-of-house tools' }[user.role]) + '</span></div></div>';
    renderNav();
    applyTheme(document.documentElement.getAttribute('data-theme'));
    TB.notify.updateBadge();
  }

  function renderPage() {
    var user = TB.auth.current();
    if (!user) return;
    var page = pageFromHash();
    if (!TB.pages[page]) page = 'dashboard';
    if (!TB.auth.canAccess(page)) {
      ui.toast('Your ' + user.role + ' role cannot open that page.', 'warning');
      page = 'dashboard';
      history.replaceState(null, '', '#/dashboard');
    }
    currentPage = page;
    var def = TB.pages[page];
    var view = document.getElementById('view');
    var scroll = view.scrollTop;
    document.getElementById('pageTitle').textContent = def.title;
    document.getElementById('pageSub').textContent = def.subtitle || '';
    document.title = def.title + ' · TableBook';
    try { def.render(view); }
    catch (err) {
      console.error('TableBook: could not render "' + page + '"', err);
      view.innerHTML = '<div class="card">' + ui.emptyState('Something went wrong', 'This page could not be displayed. Try refreshing the page.', '', 'alert') + '</div>';
    }
    renderNav();
    view.scrollTop = scroll;
  }

  // Re-draws the page that is open (after data changes)
  function refresh() {
    if (!TB.auth.current()) return;
    TB.tables.syncStatuses();
    TB.notify.updateBadge();
    renderPage();
  }

  function onRoute() {
    closeDropdowns(); closeNav();
    var view = document.getElementById('view');
    if (!TB.auth.current()) return;
    renderPage();
    view.scrollTop = 0;
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
  }

  /* ---------- login / logout ---------- */
  function showAuth() {
    document.getElementById('appShell').hidden = true;
    document.getElementById('authScreen').hidden = false;
    document.title = 'Sign in · TableBook';
    applyTheme(document.documentElement.getAttribute('data-theme'));
    var u = document.getElementById('loginUser');
    if (u) setTimeout(function () { u.focus({ preventScroll: true }); }, 50);
  }

  function showApp() {
    document.getElementById('authScreen').hidden = true;
    document.getElementById('appShell').hidden = false;
    renderChrome();
    if (!location.hash || location.hash === '#') history.replaceState(null, '', '#/dashboard');
    TB.tables.syncStatuses();
    TB.notify.checkReminders();
    renderChrome();
    renderPage();
  }

  function onLogin() {
    var user = TB.auth.current();
    if (!user) { showAuth(); return; }
    history.replaceState(null, '', '#/dashboard');
    showApp();
    ui.toast('Welcome, ' + (user.name || user.username).split(' ')[0] + '! Signed in as ' + user.role + '.', 'success');
    if (TB.db._fresh) { TB.db._fresh = false; }
    if (!TB.store.isPersistent()) ui.toast('Local Storage is blocked in this browser, so changes will not survive a refresh.', 'warning', 9000);
  }

  function logout() {
    ui.closeAllModals();
    TB.auth.logout();
    closeDropdowns(); closeNav();
    currentPage = null;
    history.replaceState(null, '', location.pathname + location.search);
    showAuth();
    ui.toast('You have been signed out.', 'info');
  }

  /* ---------- dropdowns & mobile nav ---------- */
  function closeDropdowns() {
    document.querySelectorAll('.dd.open').forEach(function (d) {
      d.classList.remove('open');
      var panel = d.querySelector('.dropdown-panel');
      if (panel) panel.classList.remove('open');
      var trigger = d.querySelector('[aria-expanded]');
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
    });
  }

  function toggleDropdown(id) {
    var dd = document.getElementById(id);
    var wasOpen = dd.classList.contains('open');
    closeDropdowns();
    if (wasOpen) return;
    dd.classList.add('open');
    dd.querySelector('.dropdown-panel').classList.add('open');
    dd.querySelector('[aria-expanded]').setAttribute('aria-expanded', 'true');
    if (id === 'notifDD') TB.notify.render();
  }

  function openNav() {
    document.body.classList.add('nav-open');
    var b = document.querySelector('.hamburger');
    if (b) b.setAttribute('aria-expanded', 'true');
  }
  function closeNav() {
    document.body.classList.remove('nav-open');
    var b = document.querySelector('.hamburger');
    if (b) b.setAttribute('aria-expanded', 'false');
  }

  /* ---------- global events ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) {
      if (!e.target.closest('.dd')) closeDropdowns();
      var link = e.target.closest('.nav-link');
      if (link) closeNav();
      return;
    }
    if (el.disabled) return;
    var name = el.getAttribute('data-action');
    var fn = TB.actions[name];
    if (!fn) { console.warn('TableBook: no handler for data-action="' + name + '"'); ui.toast('That action is not available.', 'error'); return; }
    if (el.tagName === 'A') e.preventDefault();
    if (!e.target.closest('.dd .dropdown-panel') || name === 'notif-open') { /* keep panel open for in-panel actions */ }
    try { fn(el.dataset, el, e); }
    catch (err) { console.error('TableBook: action "' + name + '" failed', err); ui.toast('Something went wrong. Please try again.', 'error'); }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeDropdowns(); closeNav(); }
  });

  window.addEventListener('hashchange', onRoute);

  TB.actions['theme-toggle'] = toggleTheme;
  TB.actions['nav-toggle'] = function () { document.body.classList.contains('nav-open') ? closeNav() : openNav(); };
  TB.actions['nav-close'] = closeNav;
  TB.actions['nav-go'] = function (d) { ui.closeAllModals(); navigate(d.page); };
  TB.actions['notif-toggle'] = function () { toggleDropdown('notifDD'); };
  TB.actions['user-toggle'] = function () { toggleDropdown('userDD'); };
  TB.actions['logout'] = logout;

  /* ---------- background updates ---------- */
  // Every minute: refresh table statuses and reminders; redraw live pages when it is safe.
  function tick() {
    if (!TB.auth.current()) return;
    var changed = TB.tables.syncStatuses();
    var reminders = TB.notify.checkReminders();
    TB.notify.updateBadge();
    var safe = !ui.hasModal() && !(document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName));
    if ((changed || reminders) && safe && (currentPage === 'dashboard' || currentPage === 'floorplan')) renderPage();
  }

  /* ---------- start ---------- */
  function start() {
    try {
      TB.db.load();
      TB.store.set('lastOpened', U.isoNow());
      ui.hydrateIcons(document);
      TB.auth.bindUI();
      applyTheme(document.documentElement.getAttribute('data-theme'));
      if (TB.auth.current()) { TB.tables.syncStatuses(); showApp(); } else showAuth();
      setInterval(tick, 60000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
    } catch (err) {
      console.error('TableBook failed to start', err);
      document.body.insertAdjacentHTML('afterbegin', '<div class="noscript">TableBook could not start (' + esc(err.message) + '). Try clearing this site\'s data in your browser and reloading.</div>');
    }
  }

  document.addEventListener('DOMContentLoaded', start);

  return { refresh: refresh, onLogin: onLogin, closeDropdowns: closeDropdowns, renderChrome: renderChrome, navigate: navigate };
})();
