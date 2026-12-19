(function () {
  'use strict';

  var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var cfg = null, SITES = [];
  var view = 'ALL', range = '30d';
  var report = null, reportErr = null;
  var REPORT_MS = 60000;

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Number(n).toLocaleString('en-US'); };
  var pct = function (a, b) { return b ? Math.round(a / b * 100) + '%' : '—'; };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
    return null;
  }

  function idxOf(id) { for (var i = 0; i < SITES.length; i++) if (SITES[i].id === id) return i; return -1; }
  function colorOf(i) { return i >= 0 && i < 8 ? 'var(--s' + (i + 1) + ')' : 'var(--ink-2)'; }
  function clsOf(i) { return i >= 0 && i < 8 ? 'd' + (i + 1) : ''; }
  function visible(s) { return view === 'ALL' || s.id === view; }
  function nameOf(id) { var i = idxOf(id); return i < 0 ? id : SITES[i].name; }

  function getJSON(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || ('Server answered ' + r.status));
        return j;
      });
    });
  }

  /* ---------- data loading, auto refresh ---------- */

  function loadReport() {
    var asked = range;
    return getJSON('/api/report?range=' + asked).then(function (j) {
      if (asked !== range) return;
      report = j; reportErr = null;
      renderReport(); renderErrors(); renderStatus();
    }).catch(function (e) { reportErr = e.message; renderStatus(); });
  }

  function every(fn, ms) {
    (function tick() {
      if (!document.hidden) fn();
      setTimeout(tick, ms);
    })();
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) loadReport();
    renderStatus();
  });

  /* ---------- helpers ---------- */

  function sum(list, f) { return list.reduce(function (a, x) { return a + f(x); }, 0); }
  function okSites(list) { return list.filter(function (s) { return !s.error && visible(s); }); }

  function totalsFor(sitesList) {
    var t = { users: 0, newUsers: 0, sessions: 0, views: 0, engaged: 0, keyEvents: 0 };
    sitesList.forEach(function (s) { for (var k in t) t[k] += s.totals[k] || 0; });
    return t;
  }

  function mergePairs(lists) {
    var m = {};
    lists.forEach(function (rows) { rows.forEach(function (r) { m[r[0]] = (m[r[0]] || 0) + r[1]; }); });
    return Object.keys(m).map(function (n) { return [n, m[n]]; }).sort(function (a, b) { return b[1] - a[1]; });
  }

  function niceStep(max) {
    var steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000];
    for (var i = 0; i < steps.length; i++) if (max / steps[i] <= 5) return steps[i];
    return 10000;
  }

  function dayLabel(iso) { return MONTHS[+iso.slice(5, 7) - 1] + ' ' + (+iso.slice(8, 10)); }

  function dayList(start, end) {
    var out = [];
    var t = Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10));
    var stop = Date.UTC(+end.slice(0, 4), +end.slice(5, 7) - 1, +end.slice(8, 10));
    for (; t <= stop; t += 86400000) out.push(new Date(t).toISOString().slice(0, 10));
    return out;
  }

  /* ---------- generic bar chart (stacked by site) ---------- */

  function barChart(el, s) {
    var n = s.cats.length;
    var totals = s.values.map(function (v) { return v.reduce(function (a, b) { return a + b; }, 0); });
    var max = Math.max.apply(null, totals.concat([0]));
    var step = max === 0 ? 1 : niceStep(max);
    var top = max === 0 ? 4 : Math.ceil(max / step) * step;
    var W = Math.max(300, el.clientWidth), H = W < 520 ? 200 : 240;
    var m = { l: 34, r: 8, t: 20, b: 26 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var slot = iw / n, bw = Math.max(2, Math.min(n <= 8 ? 44 : 22, slot * 0.7));
    var y = function (v) { return m.t + ih - (v / top) * ih; };

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(s.aria) + '">';
    for (var v = 0; v <= top; v += step) {
      svg += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="' + (v === 0 ? 'var(--axis)' : 'var(--grid)') + '"/>';
      svg += '<text class="tick" x="' + (m.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>';
    }
    var peak = max > 0 && s.peak ? totals.indexOf(max) : -1;
    for (var i = 0; i < n; i++) {
      var cx = m.l + slot * i + slot / 2, x = cx - bw / 2, acc = 0;
      s.keys.forEach(function (k, j) {
        var val = s.values[i][j];
        if (!val) return;
        var y0 = y(acc), y1 = y(acc + val);
        svg += '<rect x="' + x + '" y="' + y1 + '" width="' + bw + '" height="' + (y0 - y1) + '" fill="' + k.color + '" stroke="var(--surface)" stroke-width="1.5" rx="1"/>';
        acc += val;
      });
      if (s.cats[i].label) svg += '<text class="tick" x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(s.cats[i].label) + '</text>';
      if (i === peak) svg += '<text class="val" x="' + cx + '" y="' + (y(max) - 6) + '" text-anchor="middle">' + max + '</text>';
      svg += '<rect class="hit" data-i="' + i + '" x="' + (m.l + slot * i) + '" y="' + m.t + '" width="' + slot + '" height="' + ih + '" fill="transparent"/>';
    }
    if (max === 0) svg += '<text class="tick" x="' + (W / 2) + '" y="' + (m.t + ih / 2) + '" text-anchor="middle">' + esc(s.emptyText) + '</text>';
    svg += '</svg>';
    el.innerHTML = svg;

    var tip = $('tip');
    function show(e) {
      var hit = e.target.closest ? e.target.closest('.hit') : null;
      if (!hit) { tip.hidden = true; return; }
      tip.innerHTML = s.tip(+hit.getAttribute('data-i'), totals);
      tip.hidden = false;
      var x = e.clientX + 12, yy = e.clientY + 12, w = tip.offsetWidth, h = tip.offsetHeight;
      if (x + w > window.innerWidth - 8) x = e.clientX - w - 12;
      if (yy + h > window.innerHeight - 8) yy = e.clientY - h - 12;
      tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, yy) + 'px';
    }
    var node = el.firstChild;
    node.addEventListener('mousemove', show);
    node.addEventListener('click', show);
    node.addEventListener('mouseleave', function () { tip.hidden = true; });
  }

  /* ---------- line chart: current period (solid) vs previous period (dashed) ---------- */

  function lineChart(el, s) {
    var n = s.cur.length;
    var max = Math.max.apply(null, s.cur.concat(s.prev, [0]));
    var step = max === 0 ? 1 : niceStep(max);
    var top = max === 0 ? 4 : Math.ceil(max / step) * step;
    var W = Math.max(300, el.clientWidth), H = W < 520 ? 200 : 240;
    var m = { l: 34, r: 12, t: 16, b: 26 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var x = function (i) { return m.l + (n > 1 ? iw * i / (n - 1) : iw / 2); };
    var y = function (v) { return m.t + ih - (v / top) * ih; };
    var path = function (vals) { return vals.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(''); };

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(s.aria) + '">';
    for (var v = 0; v <= top; v += step) {
      svg += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="' + (v === 0 ? 'var(--axis)' : 'var(--grid)') + '"/>';
      svg += '<text class="tick" x="' + (m.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>';
    }
    s.labels.forEach(function (l, i) {
      if (l) svg += '<text class="tick" x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="' + (i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle') + '">' + esc(l) + '</text>';
    });
    svg += '<path d="' + path(s.prev) + '" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="3 4" opacity=".75" stroke-linejoin="round"/>';
    svg += '<path d="' + path(s.cur) + '" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
    svg += '<circle id="' + el.id + '-dot" r="4" fill="var(--accent)" stroke="var(--surface)" stroke-width="2" cx="' + x(n - 1) + '" cy="' + y(s.cur[n - 1]) + '"/>';
    if (max === 0) svg += '<text class="tick" x="' + (W / 2) + '" y="' + (m.t + ih / 2 - 10) + '" text-anchor="middle">' + esc(s.emptyText) + '</text>';
    for (var i = 0; i < n; i++) {
      var slot = iw / Math.max(1, n - 1);
      svg += '<rect class="hit" data-i="' + i + '" x="' + (x(i) - slot / 2) + '" y="' + m.t + '" width="' + slot + '" height="' + ih + '" fill="transparent"/>';
    }
    svg += '</svg>';
    el.innerHTML = svg;

    var tip = $('tip'), dot = $(el.id + '-dot');
    function show(e) {
      var hit = e.target.closest ? e.target.closest('.hit') : null;
      if (!hit) { tip.hidden = true; return; }
      var i = +hit.getAttribute('data-i');
      dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(s.cur[i]));
      tip.innerHTML = s.tip(i);
      tip.hidden = false;
      var tx = e.clientX + 12, ty = e.clientY + 12, w = tip.offsetWidth, h = tip.offsetHeight;
      if (tx + w > window.innerWidth - 8) tx = e.clientX - w - 12;
      if (ty + h > window.innerHeight - 8) ty = e.clientY - h - 12;
      tip.style.left = Math.max(8, tx) + 'px'; tip.style.top = Math.max(8, ty) + 'px';
    }
    var node = el.firstChild;
    node.addEventListener('mousemove', show);
    node.addEventListener('click', show);
    node.addEventListener('mouseleave', function () { tip.hidden = true; });
  }

  // key = 'd28' or 'd7'. Adds up the chosen sites (users are not de-duplicated across sites, same as the Users tile).
  function renderRolling(id, key, label, shown) {
    var cur = dayList(report.start, report.end);
    var prev = dayList(report.prevStart, report.prevEnd);
    function series(dates, pick) {
      var maps = shown.map(function (s) { var mm = {}; (s.rolling && s.rolling[pick] || []).forEach(function (r) { mm[r.date] = r[key]; }); return mm; });
      return dates.map(function (d) { return maps.reduce(function (a, mm) { return a + (mm[d] || 0); }, 0); });
    }
    var c = series(cur, 'cur'), p = series(prev, 'prev');
    var tickEvery = Math.ceil(cur.length / (window.innerWidth < 560 ? 4 : 7));
    var now = c[c.length - 1] || 0, before = p[p.length - 1] || 0, diff = now - before;
    var delta = before ? (diff >= 0 ? '↑ ' : '↓ ') + Math.abs(Math.round(diff / before * 1000) / 10) + '%' : (diff > 0 ? '↑ new' : '–');
    $(id + '-head').innerHTML = '<span class="big">' + fmt(now) + '</span><span class="delta ' + (diff > 0 ? 'up' : diff < 0 ? 'down' : '') + '">' +
      (diff >= 0 ? '+' : '') + fmt(diff) + ' (' + delta + ') vs previous period</span>';
    $(id + '-legend').innerHTML = '<span><i class="key-line"></i>' + dayLabel(report.start) + ' – ' + dayLabel(report.end) + '</span>' +
      '<span><i class="key-dash"></i>' + dayLabel(report.prevStart) + ' – ' + dayLabel(report.prevEnd) + '</span>';
    lineChart($(id + '-chart'), {
      cur: c, prev: p,
      labels: cur.map(function (d, i) { return i % tickEvery === 0 || i === cur.length - 1 ? dayLabel(d) : ''; }),
      aria: label + ' per day, ' + dayLabel(report.start) + ' to ' + dayLabel(report.end) + ', compared with the previous period',
      emptyText: 'No active users in this period',
      tip: function (i) {
        return '<b>' + dayLabel(cur[i]) + '</b><div class="r">' + label + ': ' + c[i] + '</div>' +
          '<div class="r" style="color:var(--ink-2)">' + dayLabel(prev[i]) + ': ' + p[i] + '</div>';
      }
    });
  }

  function legendHtml(keys) {
    return keys.length > 1 ? keys.map(function (k) { return '<span><i class="dot ' + k.cls + '"></i>' + esc(k.name) + '</span>'; }).join('') : '';
  }

  function list(title, hint, rows, share) {
    var head = '<section class="card"><h2>' + title + '</h2><p class="hint">' + hint + '</p>';
    if (!rows.length) return head + '<p class="empty">No visits in this period.</p></section>';
    var max = rows[0][1], total = sum(rows, function (r) { return r[1]; });
    return head + '<ul class="rows">' + rows.map(function (r) {
      return '<li class="row"><span class="lab" title="' + esc(r[0]) + '">' + esc(r[0]) + '</span><span class="num">' + fmt(r[1]) +
        (share ? '<small>' + pct(r[1], total) + '</small>' : '') + '</span><span class="track"><span class="fill" style="width:' + Math.max(2, r[1] / max * 100) + '%"></span></span></li>';
    }).join('') + '</ul></section>';
  }

  function miniList(title, rows) {
    if (!rows.length) return '<div><h3>' + title + '</h3><p class="empty">Nobody right now.</p></div>';
    var max = rows[0][1];
    return '<div><h3>' + title + '</h3><ul class="rows">' + rows.map(function (r) {
      return '<li class="row"><span class="lab" title="' + esc(r[0]) + '">' + esc(r[0]) + '</span><span class="num">' + fmt(r[1]) +
        '</span><span class="track"><span class="fill" style="width:' + Math.max(8, r[1] / max * 100) + '%"></span></span></li>';
    }).join('') + '</ul></div>';
  }

  /* ---------- rendering ---------- */

  function renderControls() {
    var html = '<button type="button" data-v="ALL" aria-pressed="' + (view === 'ALL') + '"><span class="dot"></span>All sites</button>';
    SITES.forEach(function (s, i) {
      html += '<button type="button" data-v="' + esc(s.id) + '" aria-pressed="' + (view === s.id) + '"><span class="dot ' + clsOf(i) + '"></span>' + esc(s.name) + '</button>';
    });
    $('switch').innerHTML = html;
    document.querySelectorAll('#range-switch button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-r') === range));
    });
    if (view === 'ALL') document.documentElement.style.removeProperty('--accent');
    else document.documentElement.style.setProperty('--accent', colorOf(idxOf(view)));
  }

  function renderStatus() {
    var pill = $('status'), text = $('status-text');
    var stamp = null;
    if (report) stamp = report.generatedAt;
    if (reportErr && !report) { pill.setAttribute('data-state', 'error'); text.textContent = 'Cannot reach the server. Retrying…'; return; }
    if (document.hidden) { pill.setAttribute('data-state', 'paused'); text.textContent = 'Paused while this tab is hidden'; return; }
    if (!stamp) { pill.setAttribute('data-state', 'loading'); text.textContent = 'Connecting…'; return; }
    pill.setAttribute('data-state', 'live');
    text.textContent = 'Live · updated ' + new Date(stamp).toLocaleTimeString();
  }

  function renderErrors() {
    var seen = {}, out = [];
    [report].forEach(function (x) {
      if (!x) return;
      x.sites.forEach(function (s) {
        if (!s.error) return;
        var key = s.id + s.error;
        if (seen[key]) return;
        seen[key] = 1;
        out.push('<div class="err"><b>' + esc(s.name) + ':</b> ' + esc(s.error) + '</div>');
      });
    });
    $('errors').innerHTML = out.join('');
  }

  function renderReport() {
    if (!report) return;
    var all = report.sites.filter(function (s) { return !s.error; });
    var shown = all.filter(visible);

    $('range-text').textContent = dayLabel(report.start) + ' to ' + dayLabel(report.end) + ', ' + report.end.slice(0, 4) + '.';

    // summary tiles
    var T = totalsFor(shown);
    var when = range === '7d' ? 'in the last 7 days' : range === '30d' ? 'in the last 30 days' : 'in the last 90 days';
    var tiles = [
      ['Sessions', fmt(T.sessions), 'visits ' + when],
      ['Users', fmt(T.users), T.users === 0 ? 'no visitors' : fmt(T.newUsers) + ' new' + (T.users > T.newUsers ? ', ' + fmt(T.users - T.newUsers) + ' returning' : '')],
      ['Page views', fmt(T.views), (T.sessions ? (T.views / T.sessions).toFixed(1) : '0.0') + ' per session'],
      ['Engagement rate', pct(T.engaged, T.sessions), fmt(T.engaged) + ' engaged sessions'],
      ['Key events', fmt(T.keyEvents), T.keyEvents === 0 ? 'none recorded' : 'conversions']
    ];
    $('kpis').innerHTML = tiles.map(function (t) {
      return '<div class="kpi"><div class="eyebrow">' + t[0] + '</div><div class="v">' + t[1] + '</div><div class="n">' + t[2] + '</div></div>';
    }).join('');

    // daily chart
    var days = dayList(report.start, report.end);
    var keys = shown.map(function (s) { return { color: colorOf(idxOf(s.id)), cls: clsOf(idxOf(s.id)), name: s.name }; });
    var maps = shown.map(function (s) { var m = {}; s.daily.forEach(function (d) { m[d.date] = d; }); return m; });
    var tickEvery = Math.ceil(days.length / (window.innerWidth < 560 ? 5 : 9));
    barChart($('chart'), {
      cats: days.map(function (d, i) { return { label: i % tickEvery === 0 ? dayLabel(d) : '' }; }),
      keys: keys,
      values: days.map(function (d) { return maps.map(function (m) { return m[d] ? m[d].sessions : 0; }); }),
      peak: true,
      aria: 'Sessions per day, ' + dayLabel(report.start) + ' to ' + dayLabel(report.end),
      emptyText: 'No sessions in this period',
      tip: function (i, totals) {
        var h = '<b>' + dayLabel(days[i]) + '</b>';
        keys.forEach(function (k, j) { h += '<div class="r"><span class="dot ' + k.cls + '"></span>' + esc(k.name) + ': ' + (maps[j][days[i]] ? maps[j][days[i]].sessions : 0) + '</div>'; });
        if (keys.length > 1) h += '<div class="r">All sites: ' + totals[i] + ' sessions</div>';
        return h;
      }
    });
    $('legend').innerHTML = legendHtml(keys);
    $('ch-hint').textContent = (view === 'ALL' ? 'Stacked by site. ' : nameOf(view) + '. ') + 'Days with no visits are left empty.';

    var th = '<tr><th>Date</th>' + keys.map(function (k) { return '<th>' + esc(k.name) + ' sessions</th>'; }).join('') + (keys.length > 1 ? '<th>Total</th>' : '') + '<th>Page views</th></tr>';
    var rows = '';
    days.forEach(function (d) {
      var vals = maps.map(function (m) { return m[d] ? m[d].sessions : 0; });
      var tot = vals.reduce(function (a, b) { return a + b; }, 0);
      if (!tot) return;
      var views = maps.reduce(function (a, m) { return a + (m[d] ? m[d].views : 0); }, 0);
      rows += '<tr><td>' + dayLabel(d) + '</td>' + vals.map(function (v) { return '<td>' + v + '</td>'; }).join('') + (keys.length > 1 ? '<td>' + tot + '</td>' : '') + '<td>' + views + '</td></tr>';
    });
    $('daily-table').innerHTML = th + (rows || '<tr><td colspan="' + (keys.length + 3) + '">No sessions in this period</td></tr>');

    // rolling active users (28-day and 7-day)
    renderRolling('roll28', 'd28', '28-day active users', shown);
    renderRolling('roll7', 'd7', '7-day active users', shown);

    // sites table
    $('sites-card').hidden = view !== 'ALL';
    var st = '<tr><th>Site</th><th>Sessions</th><th>Users</th><th>Page views</th><th>Engagement</th><th>Key events</th><th>Top channel</th></tr>';
    all.forEach(function (s) {
      var t = s.totals, top = s.channels[0];
      st += '<tr><td><button type="button" data-v="' + esc(s.id) + '"><span class="dot ' + clsOf(idxOf(s.id)) + '"></span>' + esc(s.name) + '</button></td><td>' + fmt(t.sessions) + '</td><td>' + fmt(t.users) + '</td><td>' + fmt(t.views) + '</td><td>' + pct(t.engaged, t.sessions) + '</td><td>' + fmt(t.keyEvents) + '</td><td>' + (top ? esc(top[0]) : '—') + '</td></tr>';
    });
    $('sites-table').innerHTML = st;

    // breakdowns
    var pages;
    if (view === 'ALL') {
      pages = [];
      shown.forEach(function (s) { s.pages.forEach(function (r) { pages.push([s.name + '  ' + r[0], r[1]]); }); });
      pages.sort(function (a, b) { return b[1] - a[1]; });
      pages = pages.slice(0, 10);
    } else {
      pages = shown[0] ? shown[0].pages : [];
    }
    $('breakdowns').innerHTML =
      list('Traffic channels', 'Sessions by default channel group', mergePairs(shown.map(function (s) { return s.channels; })), true) +
      list('Top pages', 'Page views, top 10', pages, false) +
      list('Countries', 'Sessions by country', mergePairs(shown.map(function (s) { return s.countries; })).slice(0, 10), true) +
      list('Devices', 'Sessions by device type', mergePairs(shown.map(function (s) { return s.devices; })), true);

    // key events
    var names = {};
    shown.forEach(function (s) { s.events.forEach(function (e) { names[e.name] = 1; }); });
    var evNames = Object.keys(names);
    if (!evNames.length) {
      $('conv-table').innerHTML = '';
      $('conv-note').textContent = 'No key events were recorded in this period. If you expect leads or purchases, check that your forms and buttons send them to GA4 and that they are marked as key events in Admin > Events.';
    } else {
      var ct = '<tr><th>Key event</th>' + shown.map(function (s) { return '<th>' + esc(s.name) + '</th>'; }).join('') + '</tr>';
      evNames.forEach(function (n) {
        ct += '<tr><td>' + esc(n) + '</td>' + shown.map(function (s) {
          var e = s.events.filter(function (x) { return x.name === n; })[0];
          return '<td>' + (e ? fmt(e.count) : 0) + '</td>';
        }).join('') + '</tr>';
      });
      $('conv-table').innerHTML = ct;
      $('conv-note').textContent = '';
    }
  }

  function renderAll() { renderControls(); renderReport(); renderErrors(); renderStatus(); }

  /* ---------- events ---------- */

  function setView(v) { view = v; store('ga-view', v); renderAll(); }
  function setRange(r) { range = r; store('ga-range', r); renderControls(); loadReport(); }

  $('switch').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-v]'); if (b) setView(b.getAttribute('data-v'));
  });
  $('sites-table').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-v]'); if (b) { setView(b.getAttribute('data-v')); window.scrollTo(0, 0); }
  });
  $('range-switch').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-r]'); if (b) setRange(b.getAttribute('data-r'));
  });
  var rt_;
  window.addEventListener('resize', function () { clearTimeout(rt_); rt_ = setTimeout(function () { renderReport(); }, 150); });

  /* ---------- start ---------- */

  getJSON('/api/config').then(function (c) {
    cfg = c; SITES = c.sites;
    var v = store('ga-view'), r = store('ga-range');
    if (v && (v === 'ALL' || idxOf(v) >= 0)) view = v;
    if (r === '7d' || r === '30d' || r === '90d') range = r;
    renderControls();
    every(loadReport, REPORT_MS);
  }).catch(function (e) {
    $('status').setAttribute('data-state', 'error');
    $('status-text').textContent = 'Cannot reach the server: ' + e.message;
  });
})();
