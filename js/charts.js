/* ==========================================================================
   charts.js – small hand-written SVG charts (no external library needed).
   Colours come from CSS variables so the charts follow light / dark mode.
   ========================================================================== */
TB.charts = (function () {
  'use strict';
  var U = TB.util, esc = U.esc;
  var uid = 0;

  // Rounds a maximum value up to a "nice" number for the y axis
  function niceMax(v) {
    if (v <= 4) return 4;
    var pow = Math.pow(10, Math.floor(Math.log10(v)));
    var n = v / pow;
    var nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return nice * pow;
  }

  function shortNumber(n) {
    if (n >= 100000) return (n / 100000).toFixed(n % 100000 === 0 ? 0 : 1) + 'L';
    if (n >= 1000) return (n / 1000).toFixed(n % 1000 === 0 ? 0 : 1) + 'k';
    return String(Math.round(n * 10) / 10);
  }

  // Shared frame: grid lines, y labels and x labels
  function frame(o, W, H, m, yMax) {
    var plotW = W - m.l - m.r, plotH = H - m.t - m.b;
    var out = '';
    var ticks = 4;
    for (var i = 0; i <= ticks; i++) {
      var y = m.t + plotH - (plotH * i / ticks);
      var val = yMax * i / ticks;
      out += '<line class="ch-grid" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y + '" y2="' + y + '"/>';
      out += '<text class="ch-axis" x="' + (m.l - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + esc((o.yFormat || shortNumber)(val)) + '</text>';
    }
    var n = o.labels.length;
    var every = Math.max(1, Math.ceil(n / 7));
    o.labels.forEach(function (l, idx) {
      if (idx % every !== 0 && idx !== n - 1) return;
      if (idx !== n - 1 && n - 1 - idx < every / 2 && n > 7) return;
      var x = o.bars ? m.l + plotW / n * (idx + 0.5) : m.l + (n === 1 ? plotW / 2 : plotW * idx / (n - 1));
      out += '<text class="ch-axis" x="' + x + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(l) + '</text>';
    });
    return out;
  }

  // Line / area chart: opts = { labels, values, yFormat, tipFormat, ariaLabel }
  function line(el, o) {
    if (!el) return;
    if (!o.values.length || !o.values.some(function (v) { return v > 0; })) {
      el.innerHTML = '<div class="chart-empty">No data for this period yet</div>';
      return;
    }
    var W = 640, H = 260, m = { l: 46, r: 16, t: 14, b: 32 };
    var yMax = niceMax(Math.max.apply(null, o.values));
    var plotW = W - m.l - m.r, plotH = H - m.t - m.b;
    var n = o.values.length;
    var pts = o.values.map(function (v, i) {
      return { x: m.l + (n === 1 ? plotW / 2 : plotW * i / (n - 1)), y: m.t + plotH - plotH * v / yMax, v: v };
    });
    var d = 'M' + pts[0].x + ' ' + pts[0].y;
    for (var i = 1; i < pts.length; i++) {
      var mid = (pts[i - 1].x + pts[i].x) / 2;
      d += ' C' + mid + ' ' + pts[i - 1].y + ' ' + mid + ' ' + pts[i].y + ' ' + pts[i].x + ' ' + pts[i].y;
    }
    var area = d + ' L' + pts[n - 1].x + ' ' + (m.t + plotH) + ' L' + pts[0].x + ' ' + (m.t + plotH) + ' Z';
    var gid = 'lg' + (++uid);
    var tip = o.tipFormat || function (l, v) { return l + ': ' + v; };
    var html = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.ariaLabel || 'Line chart') + '" preserveAspectRatio="xMidYMid meet">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="ch-stop-top"/><stop offset="1" class="ch-stop-bottom"/></linearGradient></defs>' +
      frame({ labels: o.labels, yFormat: o.yFormat }, W, H, m, yMax) +
      '<path d="' + area + '" fill="url(#' + gid + ')"/>' +
      '<path class="ch-line" d="' + d + '" fill="none"/>';
    pts.forEach(function (p, idx) {
      html += '<circle class="ch-dot" cx="' + p.x + '" cy="' + p.y + '" r="4" data-tip="' + esc(tip(o.labels[idx], p.v)) + '"/>';
      html += '<circle class="ch-hit" cx="' + p.x + '" cy="' + p.y + '" r="12" data-tip="' + esc(tip(o.labels[idx], p.v)) + '"/>';
    });
    el.innerHTML = html + '</svg>';
  }

  // Bar chart: opts = { labels, values, yFormat, tipFormat }
  function bar(el, o) {
    if (!el) return;
    if (!o.values.length || !o.values.some(function (v) { return v > 0; })) {
      el.innerHTML = '<div class="chart-empty">No data for this period yet</div>';
      return;
    }
    var W = 640, H = 260, m = { l: 50, r: 12, t: 14, b: 32 };
    var yMax = niceMax(Math.max.apply(null, o.values));
    var plotW = W - m.l - m.r, plotH = H - m.t - m.b;
    var n = o.values.length;
    var slot = plotW / n, bw = Math.min(46, slot * 0.62);
    var tip = o.tipFormat || function (l, v) { return l + ': ' + v; };
    var html = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.ariaLabel || 'Bar chart') + '" preserveAspectRatio="xMidYMid meet">' +
      frame({ labels: o.labels, yFormat: o.yFormat, bars: true }, W, H, m, yMax);
    o.values.forEach(function (v, i) {
      var h = Math.max(v > 0 ? 2 : 0, plotH * v / yMax);
      var x = m.l + slot * i + (slot - bw) / 2, y = m.t + plotH - h;
      html += '<rect class="ch-bar" x="' + x + '" y="' + y + '" width="' + bw + '" height="' + h + '" rx="5" data-tip="' + esc(tip(o.labels[i], v)) + '"/>';
    });
    el.innerHTML = html + '</svg>';
  }

  // Donut chart: opts = { items:[{label,value,color}], centerValue, centerLabel }
  function donut(el, o) {
    if (!el) return;
    var total = U.sum(o.items, function (i) { return i.value; });
    if (!total) { el.innerHTML = '<div class="chart-empty">No data for this period yet</div>'; return; }
    var R = 70, C = 2 * Math.PI * R, offset = 0;
    var svg = '<svg viewBox="0 0 200 200" role="img" aria-label="' + esc(o.ariaLabel || 'Donut chart') + '"><g transform="rotate(-90 100 100)">' +
      '<circle class="ch-donut-track" cx="100" cy="100" r="' + R + '" fill="none" stroke-width="26"/>';
    o.items.forEach(function (it) {
      if (!it.value) return;
      var len = C * it.value / total;
      svg += '<circle cx="100" cy="100" r="' + R + '" fill="none" stroke-width="26" stroke="' + it.color + '" stroke-dasharray="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-offset) + '" data-tip="' + esc(it.label + ': ' + it.value + ' (' + Math.round(it.value / total * 100) + '%)') + '"/>';
      offset += len;
    });
    svg += '</g><text class="ch-center-value" x="100" y="102" text-anchor="middle">' + esc(o.centerValue !== undefined ? o.centerValue : total) + '</text>' +
      '<text class="ch-center-label" x="100" y="122" text-anchor="middle">' + esc(o.centerLabel || 'Total') + '</text></svg>';
    var legend = '<ul class="legend">' + o.items.map(function (it) {
      return '<li><span class="legend-dot" style="background:' + it.color + '"></span><span class="legend-label">' + esc(it.label) + '</span><strong>' + it.value + '</strong></li>';
    }).join('') + '</ul>';
    el.innerHTML = '<div class="donut-wrap"><div class="donut-svg">' + svg + '</div>' + legend + '</div>';
  }

  return { line: line, bar: bar, donut: donut };
})();
