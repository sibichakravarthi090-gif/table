/* ==========================================================================
   ui.js – reusable interface pieces: icons, modals, toasts, form helpers,
   data tables, pagination, tooltips.
   ========================================================================== */
TB.ui = (function () {
  'use strict';
  var U = TB.util, esc = U.esc;

  /* ---------- icons (inline SVG, so no internet connection is needed) ---------- */
  var ICONS = {
    'grid': '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
    'calendar': '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    'clipboard': '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="M9 14l2 2 4-4"/>',
    'layout': '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>',
    'table': '<ellipse cx="12" cy="8" rx="9" ry="3.5"/><path d="M5 10.5V20M19 10.5V20M12 11.5V20"/>',
    'users': '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    'user': '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
    'bell': '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    'moon': '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    'sun': '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
    'search': '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    'plus': '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    'edit': '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
    'trash': '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    'eye': '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
    'x': '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    'check': '<polyline points="20 6 9 17 4 12"/>',
    'clock': '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    'list': '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    'bar-chart': '<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>',
    'shield': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    'menu': '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
    'chevron-left': '<polyline points="15 18 9 12 15 6"/>',
    'chevron-right': '<polyline points="9 18 15 12 9 6"/>',
    'chevron-down': '<polyline points="6 9 12 15 18 9"/>',
    'download': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    'printer': '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    'mail': '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
    'star': '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    'refresh': '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    'info': '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    'alert': '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    'copy': '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    'phone': '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    'lock': '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    'send': '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    'gift': '<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>',
    'trending-up': '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
    'rupee': '<path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3a4 4 0 0 0 0-8"/>',
    'percent': '<line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
    'armchair': '<path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3"/><path d="M3 13a2 2 0 0 1 4 0v3h10v-3a2 2 0 0 1 4 0v5H3z"/><path d="M6 18v2M18 18v2"/>',
    'more': '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    'inbox': '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>'
  };

  function icon(name, size) {
    var s = size || 18;
    return '<svg class="icon" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || ICONS.info) + '</svg>';
  }

  // Fills <span data-icon="name"> placeholders that are written directly in index.html
  function hydrateIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(function (el) {
      if (el.getAttribute('data-icon-done') === el.getAttribute('data-icon')) return;
      el.innerHTML = icon(el.getAttribute('data-icon'), parseInt(el.getAttribute('data-size'), 10) || 18);
      el.setAttribute('data-icon-done', el.getAttribute('data-icon'));
    });
  }

  /* ---------- badges & small pieces ---------- */
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''); }

  function badge(status, label) {
    return '<span class="badge s-' + slug(status) + '">' + esc(label || status) + '</span>';
  }

  var AVATAR_TONES = ['#8B5CF6', '#7C3AED', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#6366F1'];
  function avatar(name, size) {
    var sum = 0, str = String(name || '?');
    for (var i = 0; i < str.length; i++) sum += str.charCodeAt(i);
    var px = size || 36;
    return '<span class="avatar" style="width:' + px + 'px;height:' + px + 'px;background:' + AVATAR_TONES[sum % AVATAR_TONES.length] + ';font-size:' + Math.round(px * 0.38) + 'px">' + esc(U.initials(name)) + '</span>';
  }

  function emptyState(title, message, actionHtml, iconName) {
    return '<div class="empty">' + icon(iconName || 'inbox', 40) + '<h4>' + esc(title) + '</h4>' +
      (message ? '<p>' + esc(message) + '</p>' : '') + (actionHtml || '') + '</div>';
  }

  function statCard(opts) {
    return '<div class="card stat' + (opts.cls ? ' ' + opts.cls : '') + '">' +
      '<div class="stat-icon ' + (opts.tone || '') + '">' + icon(opts.icon || 'grid', 22) + '</div>' +
      '<div class="stat-body"><div class="stat-label">' + esc(opts.label) + '</div>' +
      '<div class="stat-value">' + esc(opts.value) + '</div>' +
      (opts.sub ? '<div class="stat-sub">' + esc(opts.sub) + '</div>' : '') + '</div></div>';
  }

  /* ---------- toasts ---------- */
  function toast(message, type, ms) {
    var root = document.getElementById('toastRoot');
    if (!root) return;
    type = type || 'info';
    var iconName = { success: 'check', error: 'alert', warning: 'alert', info: 'info' }[type] || 'info';
    var el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.innerHTML = '<span class="toast-icon">' + icon(iconName, 18) + '</span><span class="toast-msg">' + esc(message) + '</span>' +
      '<button type="button" class="toast-close" aria-label="Dismiss">' + icon('x', 14) + '</button>';
    root.appendChild(el);
    while (root.children.length > 4) root.removeChild(root.firstChild);
    var remove = function () {
      el.classList.add('leaving');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 250);
    };
    el.querySelector('.toast-close').addEventListener('click', remove);
    setTimeout(remove, ms || (type === 'error' ? 6500 : 4200));
  }

  /* ---------- modals ---------- */
  var stack = [];
  var modalCounter = 0;

  function modal(opts) {
    var root = document.getElementById('modalRoot');
    var id = ++modalCounter;
    var backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML =
      '<div class="modal ' + (opts.size || '') + '" role="dialog" aria-modal="true" aria-labelledby="modalTitle' + id + '">' +
      '<div class="modal-head"><h3 id="modalTitle' + id + '">' + esc(opts.title || '') + '</h3>' +
      '<button type="button" class="btn-icon" data-modal-close aria-label="Close dialog">' + icon('x', 20) + '</button></div>' +
      '<div class="modal-body"></div>' +
      (opts.footer === false ? '' : '<div class="modal-foot"></div>') +
      '</div>';

    var box = backdrop.querySelector('.modal');
    var body = backdrop.querySelector('.modal-body');
    var foot = backdrop.querySelector('.modal-foot');
    if (typeof opts.body === 'string') body.innerHTML = opts.body; else if (opts.body) body.appendChild(opts.body);
    if (foot && opts.footer) foot.innerHTML = opts.footer;
    if (foot && !opts.footer) foot.style.display = 'none';

    var previouslyFocused = document.activeElement;
    var closed = false;
    var api = {
      el: backdrop, box: box, body: body, foot: foot,
      setTitle: function (t) { backdrop.querySelector('.modal-head h3').textContent = t; },
      close: function (result) {
        if (closed) return;
        closed = true;
        var i = stack.indexOf(api);
        if (i > -1) stack.splice(i, 1);
        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        if (!stack.length) document.body.classList.remove('modal-open');
        if (previouslyFocused && previouslyFocused.focus && document.contains(previouslyFocused)) {
          try { previouslyFocused.focus(); } catch (e) { /* ignore */ }
        }
        if (opts.onClose) opts.onClose(result);
      }
    };

    backdrop.addEventListener('mousedown', function (e) { backdrop._down = e.target === backdrop; });
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop && backdrop._down && opts.dismissable !== false) api.close();
      if (e.target.closest && e.target.closest('[data-modal-close]')) api.close();
    });

    root.appendChild(backdrop);
    stack.push(api);
    document.body.classList.add('modal-open');
    var first = body.querySelector('input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])');
    // Focus the first field – but never steal focus if the user has already started typing in the dialog
    setTimeout(function () {
      if (closed || box.contains(document.activeElement)) return;
      (first || box).focus({ preventScroll: true });
    }, 30);
    box.setAttribute('tabindex', '-1');
    return api;
  }

  function closeAllModals() { stack.slice().forEach(function (m) { m.close(); }); }
  function hasModal() { return stack.length > 0; }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && stack.length) {
      var top = stack[stack.length - 1];
      top.close();
    }
    // keep keyboard focus inside the top modal
    if (e.key === 'Tab' && stack.length) {
      var box = stack[stack.length - 1].box;
      var focusable = box.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      var firstEl = focusable[0], lastEl = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
    }
  });

  // Yes/No dialog that returns a Promise<boolean>
  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      var done = false;
      var m = modal({
        title: opts.title || 'Are you sure?', size: 'sm',
        body: '<p class="confirm-msg">' + (opts.html || esc(opts.message || '')) + '</p>',
        footer: '<button type="button" class="btn btn-ghost" data-no>' + esc(opts.cancelText || 'Cancel') + '</button>' +
          '<button type="button" class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-yes>' + esc(opts.confirmText || 'Confirm') + '</button>',
        onClose: function () { if (!done) { done = true; resolve(false); } }
      });
      m.foot.querySelector('[data-no]').addEventListener('click', function () { m.close(); });
      m.foot.querySelector('[data-yes]').addEventListener('click', function () { done = true; m.close(); resolve(true); });
      var yes = m.foot.querySelector('[data-yes]');
      setTimeout(function () { yes.focus(); }, 40);
    });
  }

  function alertDialog(title, html) {
    var m = modal({
      title: title, size: 'sm', body: '<div class="confirm-msg">' + html + '</div>',
      footer: '<button type="button" class="btn btn-primary" data-ok>OK</button>'
    });
    m.foot.querySelector('[data-ok]').addEventListener('click', function () { m.close(); });
    return m;
  }

  /* ---------- form helpers ---------- */
  // field('Label', '<input ...>', { name:'x', hint:'...', cls:'col-2', required:true })
  function field(label, control, o) {
    o = o || {};
    var forId = o.name ? ' for="f_' + esc(o.name) + '"' : '';
    return '<div class="field ' + (o.cls || '') + '">' +
      '<label' + forId + '>' + esc(label) + (o.required ? ' <span class="req" aria-hidden="true">*</span>' : '') + '</label>' +
      control +
      (o.hint ? '<div class="field-hint">' + o.hint + '</div>' : '') +
      '<div class="field-error" data-error-for="' + esc(o.name || '') + '" role="alert"></div></div>';
  }

  // "attrs" must only contain trusted, hard-coded attribute text
  function input(name, value, type, attrs) {
    return '<input class="input" id="f_' + esc(name) + '" name="' + esc(name) + '" type="' + (type || 'text') + '" value="' + esc(value) + '" ' + (attrs || '') + '>';
  }

  function textarea(name, value, attrs) {
    return '<textarea class="textarea" id="f_' + esc(name) + '" name="' + esc(name) + '" ' + (attrs || '') + '>' + esc(value) + '</textarea>';
  }

  // options: ['A','B'] or [{value:'a', label:'A'}]
  function select(name, options, selected, attrs) {
    var html = options.map(function (o) {
      var v = typeof o === 'object' ? o.value : o;
      var l = typeof o === 'object' ? o.label : o;
      return '<option value="' + esc(v) + '"' + (String(v) === String(selected) ? ' selected' : '') + '>' + esc(l) + '</option>';
    }).join('');
    return '<select class="select" id="f_' + esc(name) + '" name="' + esc(name) + '" ' + (attrs || '') + '>' + html + '</select>';
  }

  function clearErrors(form) {
    form.querySelectorAll('.field.has-error').forEach(function (f) { f.classList.remove('has-error'); });
    form.querySelectorAll('.field-error').forEach(function (e) { e.textContent = ''; });
    form.querySelectorAll('[aria-invalid]').forEach(function (e) { e.removeAttribute('aria-invalid'); });
    var alertBox = form.querySelector('.form-alert');
    if (alertBox) { alertBox.hidden = true; alertBox.innerHTML = ''; }
  }

  // errors: { fieldName: 'message', general: 'message' | ['m1','m2'] }
  function showErrors(form, errors) {
    clearErrors(form);
    var general = [];
    var firstInvalid = null;
    Object.keys(errors).forEach(function (key) {
      if (key === 'general') { general = general.concat(errors.general); return; }
      var slot = form.querySelector('[data-error-for="' + key + '"]');
      var control = form.querySelector('[name="' + key + '"]');
      if (slot) {
        slot.textContent = errors[key];
        if (slot.closest('.field')) slot.closest('.field').classList.add('has-error');
        if (control) { control.setAttribute('aria-invalid', 'true'); if (!firstInvalid) firstInvalid = control; }
      } else {
        general.push(errors[key]);
      }
    });
    if (general.length) {
      var box = form.querySelector('.form-alert');
      if (!box) {
        box = document.createElement('div');
        box.className = 'form-alert';
        box.setAttribute('role', 'alert');
        form.insertBefore(box, form.firstChild);
      }
      box.hidden = false;
      box.innerHTML = icon('alert', 18) + '<div>' + general.map(function (g) { return '<div>' + esc(g) + '</div>'; }).join('') + '</div>';
      if (!firstInvalid) box.scrollIntoView({ block: 'nearest' });
    }
    if (firstInvalid) { firstInvalid.focus(); }
  }

  /* ---------- data tables (turn into stacked cards on phones) ---------- */
  // columns: [{ label, cls, render(row) -> html }]
  function dataTable(columns, rows, rowAttrs) {
    var head = columns.map(function (c) { return '<th class="' + (c.cls || '') + '">' + esc(c.label) + '</th>'; }).join('');
    var body = rows.map(function (r) {
      var attrs = rowAttrs ? rowAttrs(r) : '';
      return '<tr' + (attrs ? ' ' + attrs : '') + '>' + columns.map(function (c) {
        return '<td data-label="' + esc(c.label) + '" class="' + (c.cls || '') + '">' + c.render(r) + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<div class="table-wrap"><table class="data responsive"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>';
  }

  function paginate(list, page, size) {
    var total = list.length;
    var pages = Math.max(1, Math.ceil(total / size));
    var p = U.clamp(page || 1, 1, pages);
    return { items: list.slice((p - 1) * size, p * size), page: p, pages: pages, total: total, from: total ? (p - 1) * size + 1 : 0, to: Math.min(total, p * size) };
  }

  function pager(pg, action) {
    if (!pg.total) return '';
    return '<div class="pager"><span>Showing ' + pg.from + '–' + pg.to + ' of ' + pg.total + '</span>' +
      '<div class="pager-btns">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="' + action + '" data-page="' + (pg.page - 1) + '"' + (pg.page <= 1 ? ' disabled' : '') + '>Previous</button>' +
      '<span class="pager-page">Page ' + pg.page + ' of ' + pg.pages + '</span>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="' + action + '" data-page="' + (pg.page + 1) + '"' + (pg.page >= pg.pages ? ' disabled' : '') + '>Next</button>' +
      '</div></div>';
  }

  /* ---------- tooltip for charts (elements with data-tip="...") ---------- */
  var tipEl = null;
  function showTip(target, x, y) {
    tipEl = tipEl || document.getElementById('tooltip');
    if (!tipEl) return;
    tipEl.textContent = target.getAttribute('data-tip');
    tipEl.hidden = false;
    var w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    var left = Math.min(Math.max(8, x - w / 2), window.innerWidth - w - 8);
    var top = y - h - 14;
    if (top < 8) top = y + 18;
    tipEl.style.left = left + 'px';
    tipEl.style.top = top + 'px';
  }
  function hideTip() { if (tipEl) tipEl.hidden = true; }
  document.addEventListener('mouseover', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) showTip(t, e.clientX, e.clientY);
  });
  document.addEventListener('mousemove', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) showTip(t, e.clientX, e.clientY); else hideTip();
  });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t && window.matchMedia('(hover: none)').matches) { var r = t.getBoundingClientRect(); showTip(t, r.left + r.width / 2, r.top); setTimeout(hideTip, 2500); }
  });

  return {
    icon: icon, hydrateIcons: hydrateIcons, slug: slug, badge: badge, avatar: avatar, emptyState: emptyState, statCard: statCard,
    toast: toast, modal: modal, closeAllModals: closeAllModals, hasModal: hasModal, confirm: confirmDialog, alert: alertDialog,
    field: field, input: input, textarea: textarea, select: select, showErrors: showErrors, clearErrors: clearErrors,
    dataTable: dataTable, paginate: paginate, pager: pager
  };
})();
