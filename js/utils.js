/* ==========================================================================
   utils.js – small helper functions shared by every module.
   Everything is attached to one global object called TB so the files can
   work together without a build tool.
   ========================================================================== */
window.TB = window.TB || {};
TB.pages = TB.pages || {};      // every page module registers itself here
TB.actions = TB.actions || {};  // click handlers, found through data-action="..."

TB.util = (function () {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  /* ---------- text safety ---------- */

  // Escape user-entered text before it is placed into HTML (prevents XSS).
  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  /* ---------- dates (always local time, format YYYY-MM-DD) ---------- */

  function dateToStr(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function todayStr() { return dateToStr(new Date()); }

  // Returns a Date at local midnight, or null when the text is not a real date.
  function parseDate(s) {
    if (typeof s !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return null;
    return d;
  }

  function addDays(s, n) {
    var d = parseDate(s) || new Date();
    d.setDate(d.getDate() + n);
    return dateToStr(d);
  }

  function diffDays(a, b) {
    var da = parseDate(a), db = parseDate(b);
    if (!da || !db) return 0;
    return Math.round((db - da) / 86400000);
  }

  function fmtDate(s) {
    var d = parseDate(s);
    if (!d) return '—';
    return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  function fmtDateShort(s) {
    var d = parseDate(s);
    if (!d) return '—';
    return d.getDate() + ' ' + MONTHS[d.getMonth()];
  }

  /* ---------- times (stored as "HH:MM" 24-hour text) ---------- */

  function toMin(t) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
    if (!m) return NaN;
    return +m[1] * 60 + +m[2];
  }

  function toTime(min) { return pad(Math.floor(min / 60)) + ':' + pad(min % 60); }

  function fmtTime(t) {
    var mins = typeof t === 'number' ? t : toMin(t);
    if (isNaN(mins)) return '—';
    var h = Math.floor(mins / 60) % 24, m = mins % 60;
    var ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + pad(m) + ' ' + ap;
  }

  function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }

  // Local timestamp such as 2026-12-13T11:44:05 (no timezone suffix).
  function isoNow() {
    var d = new Date();
    return dateToStr(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  function fmtDateTime(iso) {
    var d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return '—';
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ', ' + fmtTime(d.getHours() * 60 + d.getMinutes());
  }

  function relTime(iso) {
    var d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return '';
    var secs = Math.round((Date.now() - d.getTime()) / 1000);
    if (secs < 45) return 'just now';
    var mins = Math.round(secs / 60);
    if (mins < 60) return mins + ' min ago';
    var hrs = Math.round(mins / 60);
    if (hrs < 24) return hrs + ' h ago';
    var days = Math.round(hrs / 24);
    return days + ' d ago';
  }

  function daysInMonth(year, monthIndex) { return new Date(year, monthIndex + 1, 0).getDate(); }

  /* ---------- numbers & text ---------- */

  function fmtMoney(n) {
    var v = Number(n);
    var cur = (TB.config && TB.config.currency) || '₹';
    if (!isFinite(v)) return cur + '0';
    return cur + Math.round(v).toLocaleString('en-IN');
  }

  function plural(n, word, pluralWord) {
    return n + ' ' + (n === 1 ? word : (pluralWord || word + 's'));
  }

  function initials(name) {
    var parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    var first = parts[0].charAt(0), last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  }

  function sum(list, fn) {
    return list.reduce(function (t, x) { return t + (Number(fn ? fn(x) : x) || 0); }, 0);
  }

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, ms);
    };
  }

  /* ---------- IDs ---------- */

  // nextId('BK-', bookings, 4, 1001) -> "BK-1043" (one more than the biggest existing number)
  function nextId(prefix, items, width, start) {
    var max = (start || 1) - 1;
    items.forEach(function (it) {
      var n = parseInt(String(it.id || '').replace(/\D/g, ''), 10);
      if (!isNaN(n) && n > max) max = n;
    });
    return prefix + String(max + 1).padStart(width || 1, '0');
  }

  function randomId(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ---------- validation helpers ---------- */

  function normPhone(s) {
    var d = String(s || '').replace(/\D/g, '');
    return d.length > 10 ? d.slice(-10) : d;
  }

  function isPhone(s) {
    var str = String(s || '').trim();
    var digits = str.replace(/\D/g, '');
    return /^\+?[\d\s\-()]+$/.test(str) && digits.length >= 10 && digits.length <= 13;
  }

  function isEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim()); }

  /* ---------- seeded random numbers (so demo data is repeatable) ---------- */

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- CSV export ---------- */

  // rows = array of arrays. Cells are quoted when needed and neutralised
  // against spreadsheet formula injection (cells starting with = + - @).
  function toCSV(rows) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        var s = cell === null || cell === undefined ? '' : String(cell);
        if (typeof cell !== 'number' && /^[=+\-@]/.test(s)) s = "'" + s;
        if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
        return s;
      }).join(',');
    }).join('\r\n');
  }

  // Triggers a browser download of text (works from file:// as well).
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  return {
    MONTHS: MONTHS, MONTHS_FULL: MONTHS_FULL, DAYS: DAYS,
    esc: esc, pad: pad,
    dateToStr: dateToStr, todayStr: todayStr, parseDate: parseDate, addDays: addDays, diffDays: diffDays,
    fmtDate: fmtDate, fmtDateShort: fmtDateShort, daysInMonth: daysInMonth,
    toMin: toMin, toTime: toTime, fmtTime: fmtTime, nowMin: nowMin, isoNow: isoNow, fmtDateTime: fmtDateTime, relTime: relTime,
    fmtMoney: fmtMoney, plural: plural, initials: initials, sum: sum, clamp: clamp, debounce: debounce,
    nextId: nextId, randomId: randomId,
    normPhone: normPhone, isPhone: isPhone, isEmail: isEmail,
    rng: rng, toCSV: toCSV, download: download
  };
})();
