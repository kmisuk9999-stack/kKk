/* Bulletin — the engine. Numbers, sentences and one printable page; no DOM.
 * test/run.html loads this file on its own.
 *
 * The rule this file encodes: a month-end report is not a status update, it is the
 * arithmetic of a retainer restated as one page a client can read in ninety seconds —
 * what was done, what moved, how much of their money was used, and what is waiting on them.
 */
(function (root) {
  'use strict';

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  var LIMITS = { freeClients: 2, freeMonths: 2 };

  // Where a client who receives a free page can come back to. The printed line is the
  // only return path an agency's client has, so it carries the address itself.
  var HOME_URL = 'https://kmisuk9999-stack.github.io/kKk/apps/bulletin/';
  var HOME_LABEL = 'kmisuk9999-stack.github.io/kKk/apps/bulletin/';

  // ── primitives ─────────────────────────────────────────────────────────────

  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    if (v === null || v === undefined) return 0;
    var cleaned = String(v).replace(/[^0-9.\-]/g, '');
    if (cleaned === '' || cleaned === '-' || cleaned === '.') return 0;
    var n = parseFloat(cleaned);
    return isFinite(n) ? n : 0;
  }

  function has(v) {
    return v !== null && v !== undefined && String(v).trim() !== '';
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function round(n, places) {
    var p = Math.pow(10, places === undefined ? 2 : places);
    return Math.round(n * p) / p;
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function thousands(n) {
    var parts = String(Math.abs(n)).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (n < 0 ? '-' : '') + parts.join('.');
  }

  function money(n, cur) {
    var c = cur || '$';
    var v = Math.round(num(n));
    return (v < 0 ? '-' : '') + c + thousands(Math.abs(v));
  }

  function hoursText(n) {
    var v = round(num(n), 1);
    return (v % 1 === 0 ? String(v) : v.toFixed(1)) + ' h';
  }

  function numText(n, unit) {
    var v = round(num(n), unit === '%' ? 1 : 2);
    var s = v % 1 === 0 ? thousands(v) : thousands(v);
    return s + (unit && unit !== '$' ? unit : '');
  }

  function metricText(v, unit, cur) {
    if (unit === '$') {
      var m = num(v);
      if (Math.abs(m % 1) > 1e-9) return (m < 0 ? '-' : '') + (cur || '$') + thousands(Math.abs(round(m, 1)));
      return money(m, cur);
    }
    return numText(v, unit);
  }

  function pct(prev, now) {
    var p = num(prev), n = num(now);
    if (p === 0) return null;
    return round(((n - p) / Math.abs(p)) * 100, 1);
  }

  function signed(n, unit) {
    var v = round(num(n), 1);
    var s = (v > 0 ? '+' : '') + (v % 1 === 0 ? thousands(v) : v.toFixed(1));
    return s + (unit && unit !== '$' ? ' ' + unit : '');
  }

  // ── calendar keys ──────────────────────────────────────────────────────────

  function monthKey(d) {
    var dt = d instanceof Date ? d : new Date();
    return dt.getUTCFullYear() + '-' + String(dt.getUTCMonth() + 1).padStart(2, '0');
  }

  function isMonthKey(k) {
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(k || ''));
  }

  function monthParts(k) {
    var s = String(k || '');
    return { year: parseInt(s.slice(0, 4), 10) || 0, month: parseInt(s.slice(5, 7), 10) || 0 };
  }

  function monthLabel(k) {
    if (!isMonthKey(k)) return '';
    var p = monthParts(k);
    return MONTHS[p.month - 1] + ' ' + p.year;
  }

  function shiftMonth(k, n) {
    if (!isMonthKey(k)) return monthKey();
    var p = monthParts(k);
    var idx = p.year * 12 + (p.month - 1) + n;
    var year = Math.floor(idx / 12);
    var month = (idx % 12) + 1;
    return year + '-' + String(month).padStart(2, '0');
  }

  function prevMonth(k) { return shiftMonth(k, -1); }
  function nextMonth(k) { return shiftMonth(k, 1); }

  function monthList(keys) {
    return (keys || []).filter(isMonthKey).slice().sort();
  }

  function daysApart(a, b) {
    var A = new Date(String(a) + 'T00:00:00Z').getTime();
    var B = new Date(String(b) + 'T00:00:00Z').getTime();
    if (!isFinite(A) || !isFinite(B)) return 0;
    return Math.round((B - A) / 86400000);
  }

  // ── rows and totals ────────────────────────────────────────────────────────

  function uid(prefix) {
    return (prefix || 'r') + Math.random().toString(36).slice(2, 8);
  }

  function emptyReport(month) {
    return {
      month: month || monthKey(),
      metrics: [],
      did: [],
      hours: { used: '', included: '' },
      extras: [],
      decisions: [],
      next: [],
      note: '',
      status: 'draft',
      sentAt: ''
    };
  }

  function metricDelta(m) {
    var now = num(m.now), prev = num(m.prev);
    var bothKnown = has(m.now) && has(m.prev);
    var diff = now - prev;
    var p = bothKnown ? pct(prev, now) : null;
    var dir = !bothKnown ? 'unknown' : diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
    var better = m.better === 'down' ? 'down' : 'up';
    var good = dir === 'flat' || dir === 'unknown' ? null : (dir === better);
    return { now: now, prev: prev, diff: diff, pct: p, dir: dir, good: good, known: bothKnown };
  }

  function metricRows(report) {
    return (report && report.metrics ? report.metrics : [])
      .filter(function (m) { return m && has(m.label) && (has(m.now) || has(m.prev)); })
      .map(function (m) {
        var d = metricDelta(m);
        d.id = m.id;
        d.label = String(m.label).trim();
        d.unit = m.unit || '';
        d.better = m.better === 'down' ? 'down' : 'up';
        d.hasPrev = has(m.prev);
        d.hasNow = has(m.now);
        return d;
      });
  }

  function picks(report, n) {
    var rows = metricRows(report);
    var known = rows.filter(function (r) { return r.known; });
    var list = known.length ? known : rows;
    return list.slice(0, n || 3);
  }

  function movement(report) {
    var rows = metricRows(report).filter(function (r) { return r.known; });
    var up = 0, down = 0, flat = 0;
    rows.forEach(function (r) {
      if (r.dir === 'up') up++;
      else if (r.dir === 'down') down++;
      else flat++;
    });
    var improving = rows.filter(function (r) { return r.good === true; }).length;
    return { total: rows.length, up: up, down: down, flat: flat, improving: improving };
  }

  function burn(report, client) {
    var r = report || {};
    var c = client || {};
    var used = num(r.hours && r.hours.used);
    var included = has(r.hours && r.hours.included) ? num(r.hours.included) : num(c.included);
    var fee = num(c.fee);
    var rate = included > 0 ? fee / included : 0;
    var over = Math.max(0, used - included);
    var left = Math.max(0, included - used);
    var usedPct = included > 0 ? round((used / included) * 100, 0) : null;
    return {
      used: used,
      included: included,
      fee: fee,
      rate: rate,
      over: round(over, 2),
      overValue: Math.round(over * rate),
      left: round(left, 2),
      leftValue: Math.round(left * rate),
      usedPct: usedPct,
      hasData: included > 0 || used > 0
    };
  }

  function extrasTotal(report) {
    var list = (report && report.extras) || [];
    return list.reduce(function (sum, e) { return sum + num(e && e.amount); }, 0);
  }

  function countLines(list) {
    return (list || []).filter(function (x) { return x && has(x.text); }).length;
  }

  function cleanLines(list) {
    return (list || [])
      .map(function (x) { return String((x && x.text) || '').trim(); })
      .filter(function (s) { return s !== ''; });
  }

  // ── sentences ──────────────────────────────────────────────────────────────

  function pctPhrase(m) {
    if (m.pct === null) return m.now === 0 ? 'none last month' : 'new this month';
    var v = Math.abs(m.pct);
    var shown = v >= 10 ? String(Math.round(v)) : String(v);
    return (m.pct > 0 ? 'up ' : m.pct < 0 ? 'down ' : 'flat, ') + (m.pct === 0 ? '' : shown + '%');
  }

  function verdict(report, client) {
    var mv = movement(report);
    var b = burn(report, client);
    var bits = [];
    if (mv.total > 0) {
      if (mv.improving === mv.total && mv.total > 1) {
        bits.push('Every number that moved went the right way (' + mv.total + ' of ' + mv.total + ').');
      } else if (mv.improving === 0 && mv.total > 1) {
        bits.push('None of the ' + mv.total + ' numbers we track moved in the right direction.');
      } else {
        bits.push(mv.improving + ' of ' + mv.total + ' tracked numbers moved the right way.');
      }
    }
    if (b.usedPct !== null && b.included > 0) {
      if (b.over > 0) {
        bits.push('Hours ran ' + b.usedPct + '% of the retainer (' + hoursText(b.used) + ' of ' + hoursText(b.included) +
          '), ' + hoursText(b.over) + ' over — about ' + money(b.overValue, curry(client)) + ' at the retainer rate.');
      } else {
        bits.push(hoursText(b.used) + ' of the ' + hoursText(b.included) + ' included hours were used (' + b.usedPct + '%).');
      }
    } else if (b.used > 0) {
      bits.push(hoursText(b.used) + ' of work went into the month.');
    }
    if (!bits.length) bits.push('Add a number or the retainer hours and this line writes itself.');
    return bits.join(' ');
  }

  function curry(client) { return (client && client.currency) || '$'; }

  function narrative(report, client, studio) {
    var c = client || {};
    var cur = curry(c);
    var out = [];
    var mv = movement(report);
    var b = burn(report, client);
    var month = monthLabel(report && report.month) || 'The month';
    var done = cleanLines(report && report.did);
    var extras = extrasTotal(report);
    var decisions = cleanLines(report && report.decisions);
    var next = cleanLines(report && report.next);

    // 1. how the month landed
    if (mv.total > 0) {
      var line = month + ' closed with ' + mv.improving + ' of ' + mv.total + ' tracked numbers moving the right way';
      var worst = metricRows(report).filter(function (r) { return r.good === false; })[0];
      if (worst) line += ', and ' + worst.label + ' the one that did not (' + pctPhrase(worst) + ')';
      out.push(line + '.');
    } else if (done.length) {
      out.push(month + ' closed with ' + done.length + (done.length === 1 ? ' piece' : ' pieces') + ' of work delivered and no numbers on the page yet — say the word and we will pick the three that matter to you and track them from here.');
    }

    // 2. the retainer arithmetic
    if (b.hasData && b.included > 0) {
      if (b.over > 0) {
        out.push('The retainer covered ' + hoursText(b.included) + ' and the month took ' + hoursText(b.used) +
          '. The ' + hoursText(b.over) + ' past the line is ' + money(b.overValue, cur) +
          ' at the ' + money(b.rate, cur) + '/h the retainer works out to, and it is quoted below rather than absorbed.');
      } else {
        out.push('The month used ' + hoursText(b.used) + ' of the ' + hoursText(b.included) +
          ' included (' + b.usedPct + '%), leaving ' + hoursText(b.left) + ' — about ' + money(b.leftValue, cur) + ' of work still paid for.');
      }
    }

    // 3. extras
    if (extras > 0) {
      out.push('Work outside the retainer was quoted and agreed before it started: ' + money(extras, cur) + ' this month, invoiced separately.');
    }

    // 4. what is waiting on them
    if (decisions.length === 1) {
      out.push('One thing is waiting on your side: ' + decisions[0]);
    } else if (decisions.length > 1) {
      out.push(decisions.length + ' things are waiting on your side, and they are the only things holding next month back.');
    }

    // 5. next month
    if (next.length) {
      out.push('Next month: ' + next.slice(0, 3).join('; ') + '.');
    }

    return out;
  }

  function first(name) {
    var s = String(name || '').trim();
    if (!s) return 'there';
    return s.split(/\s+/)[0];
  }

  function email(report, client, studio) {
    var c = client || {};
    var s = studio || {};
    var month = monthLabel(report && report.month) || 'This month';
    var picksList = picks(report, 3);
    var b = burn(report, client);
    var cur = curry(c);
    var done = cleanLines(report && report.did);
    var decisions = cleanLines(report && report.decisions);
    var next = cleanLines(report && report.next);
    var extras = extrasTotal(report);

    var subject = month + ' — ' + (c.name ? c.name + ' in one page' : 'the month in one page');

    var lines = [];
    lines.push('Hi ' + first(c.contact) + ',');
    lines.push('');
    lines.push(month + ' is closed and the one-page report is attached. The short version:');
    lines.push('');
    if (done.length) {
      lines.push('· ' + done.length + (done.length === 1 ? ' piece of work' : ' pieces of work') + ' delivered, starting with ' + done[0].replace(/\.$/, '') + '.');
    }
    picksList.forEach(function (m) {
      var nowTxt = metricText(m.now, m.unit, cur);
      var prevTxt = metricText(m.prev, m.unit, cur);
      lines.push('· ' + m.label + ': ' + nowTxt + ' (' + pctPhrase(m) + ' on ' + prevTxt + ').');
    });
    if (b.hasData && b.included > 0) {
      lines.push('· Hours: ' + hoursText(b.used) + ' of ' + hoursText(b.included) + ' included' +
        (b.over > 0 ? ' — ' + hoursText(b.over) + ' over, quoted at ' + money(b.overValue, cur) + '.' : '.'));
    }
    if (extras > 0) {
      lines.push('· Outside the retainer: ' + money(extras, cur) + ', agreed before the work started and on a separate invoice.');
    }
    if (decisions.length === 1) {
      lines.push('');
      lines.push('One thing I need from you: ' + decisions[0].replace(/\.$/, '') + '.');
    } else if (decisions.length > 1) {
      lines.push('');
      lines.push('What I need from you (' + decisions.length + '):');
      decisions.forEach(function (d) { lines.push('  – ' + d.replace(/\.$/, '')); });
    }
    if (next.length) {
      lines.push('');
      lines.push('Next month: ' + next.slice(0, 3).map(function (x) { return x.replace(/\.$/, ''); }).join('; ') + '.');
    }
    lines.push('');
    lines.push('If any number deserves a longer conversation, reply with the one you want to talk about and I will walk you through it.');
    lines.push('');
    lines.push(s.owner || s.name || '');
    if (s.owner && s.name) lines.push(s.name);

    return { subject: subject, body: lines.join('\n') };
  }

  // ── the printable page ─────────────────────────────────────────────────────

  function tileHTML(m, cur) {
    var nowTxt = metricText(m.now, m.unit, cur);
    var deltaTxt = m.known ? pctPhrase(m) : 'no last month to compare';
    var cls = m.good === true ? 'up' : m.good === false ? 'down' : 'flat';
    return '<div class="tile"><div class="tile__label">' + esc(m.label) + '</div>' +
      '<div class="tile__now">' + esc(nowTxt) + '</div>' +
      '<div class="tile__delta ' + cls + '">' + esc(deltaTxt) + '</div></div>';
  }

  function tableHTML(report, cur) {
    var rows = metricRows(report);
    if (!rows.length) return '';
    var head = '<tr><th>Number</th><th class="n">Last month</th><th class="n">This month</th><th>Change</th></tr>';
    var body = rows.map(function (m) {
      var a = m.hasPrev ? metricText(m.prev, m.unit, cur) : '—';
      var b = metricText(m.now, m.unit, cur);
      var ch = m.known ? pctPhrase(m) : '—';
      var cls = m.good === true ? 'up' : m.good === false ? 'down' : 'flat';
      return '<tr><td>' + esc(m.label) + '</td><td class="n">' + esc(a) + '</td><td class="n">' + esc(b) +
        '</td><td class="' + cls + '">' + esc(ch) + '</td></tr>';
    }).join('');
    return '<table class="num"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
  }

  function listHTML(list, ordered) {
    var items = cleanLines(list);
    if (!items.length) return '';
    var tag = ordered ? 'ol' : 'ul';
    return '<' + tag + '>' + items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</' + tag + '>';
  }

  function articleHTML(opts) {
    var o = opts || {};
    var report = o.report || emptyReport();
    var client = o.client || {};
    var studio = o.studio || {};
    var cur = curry(client);
    var b = burn(report, client);
    var extras = extrasTotal(report);
    var tiles = picks(report, 3);
    var month = monthLabel(report.month);
    var accent = /^#[0-9a-fA-F]{6}$/.test(String(studio.accent || '')) ? studio.accent : '#24606b';
    var free = !!o.free;

    var budget = '';
    if (b.hasData && b.included > 0) {
      var fillPct = clamp(b.usedPct === null ? 0 : b.usedPct, 0, 100);
      var over = b.over > 0;
      budget = '<section class="blk">' +
        '<h2>Hours against the retainer</h2>' +
        '<div class="hbar"><span style="width:' + fillPct + '%;background:' + (over ? '#a8542f' : accent) + '"></span></div>' +
        '<p class="line">' + esc(hoursText(b.used)) + ' used of ' + esc(hoursText(b.included)) + ' included' +
        (over
          ? ' — ' + esc(hoursText(b.over)) + ' over, quoted at ' + esc(money(b.overValue, cur)) + ' (' + esc(money(b.rate, cur)) + '/h).'
          : ' — ' + esc(hoursText(b.left)) + ' left, about ' + esc(money(b.leftValue, cur)) + ' of paid work unused.') +
        '</p></section>';
    } else if (b.used > 0) {
      budget = '<section class="blk"><h2>Hours</h2><p class="line">' + esc(hoursText(b.used)) + ' of work this month.</p></section>';
    }

    var extrasBlk = '';
    if (extras > 0) {
      var rows = (report.extras || []).filter(function (e) { return e && has(e.what); });
      extrasBlk = '<section class="blk"><h2>Outside the retainer</h2><ul>' + rows.map(function (e) {
        return '<li>' + esc(String(e.what).trim()) + ' <b>' + esc(money(e.amount, cur)) + '</b></li>';
      }).join('') + '</ul><p class="line"><b>' + esc(money(extras, cur)) + '</b> quoted and agreed before it started, invoiced separately from the retainer.</p></section>';
    }

    var verdictLine = verdict(report, client);

    return '<article class="page">' +
      '<header class="rhead">' +
      '<div class="from">' + esc(studio.name || 'Your studio') + '</div>' +
      '<h1>' + esc(client.name || 'Client') + '</h1>' +
      '<p class="when">' + esc(month) + (client.contact ? ' · prepared for ' + esc(client.contact) : '') + '</p>' +
      '</header>' +
      '<p class="verdict">' + esc(verdictLine) + '</p>' +
      (tiles.length ? '<section class="tiles">' + tiles.map(function (m) { return tileHTML(m, cur); }).join('') + '</section>' : '') +
      (listHTML(report.did) ? '<section class="blk"><h2>What we did</h2>' + listHTML(report.did) + '</section>' : '') +
      (tableHTML(report, cur) ? '<section class="blk"><h2>Where the numbers moved</h2>' + tableHTML(report, cur) + '</section>' : '') +
      budget + extrasBlk +
      (listHTML(report.decisions) ? '<section class="blk"><h2>Waiting on you</h2>' + listHTML(report.decisions, true) + '</section>' : '') +
      (listHTML(report.next) ? '<section class="blk"><h2>Next month</h2>' + listHTML(report.next) + '</section>' : '') +
      (has(report.note) ? '<section class="blk"><h2>A note</h2><p class="line">' + esc(String(report.note).replace(/\n/g, ' ')) + '</p></section>' : '') +
      '<footer>' + (free
        ? 'Made with Bulletin — one page per client, every month. <a href="' + HOME_URL + '">' + HOME_LABEL + '</a>'
        : esc(has(studio.footer) ? studio.footer : (studio.name || '') + ' · one page, every month.')) + '</footer>' +
      '</article>';
  }

  function pageHTML(opts) {
    var o = opts || {};
    var client = o.client || {};
    var studio = o.studio || {};
    var accent = /^#[0-9a-fA-F]{6}$/.test(String(studio.accent || '')) ? studio.accent : '#24606b';
    return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>' + esc(monthLabel(o.report && o.report.month)) + ' — ' + esc(client.name || 'Client') + ' · one page</title>' +
      '<style>' + pageCSS(accent) + '</style></head><body>' +
      articleHTML(o) + '</body></html>';
  }

  function pageCSS(accent) {
    return '*{box-sizing:border-box}' +
      'body{margin:0;background:#eceae3;color:#191a1c;font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}' +
      '.page{width:210mm;min-height:297mm;margin:0 auto;padding:20mm 18mm 16mm;background:#fffdf9;box-shadow:0 1px 3px rgba(0,0,0,.14)}' +
      '.rhead{border-bottom:2px solid ' + accent + ';padding-bottom:12px;margin-bottom:16px}' +
      '.from{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:' + accent + ';font-weight:700}' +
      'h1{font-size:26px;line-height:1.15;margin:8px 0 4px;letter-spacing:-.02em}' +
      '.when{margin:0;color:#5d6064;font-size:13px}' +
      '.verdict{font-size:14px;line-height:1.55;margin:0 0 16px;color:#2b2d30}' +
      '.tiles{display:flex;gap:10px;margin:0 0 18px}' +
      '.tile{flex:1;border:1px solid #dcd8cd;border-radius:8px;padding:10px 12px;background:#faf8f2}' +
      '.tile__label{font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#6a6d71}' +
      '.tile__now{font-size:21px;font-weight:700;letter-spacing:-.02em;margin:3px 0 1px}' +
      '.tile__delta{font-size:11.5px;color:#6a6d71}.tile__delta.up{color:#2c6b4f}.tile__delta.down{color:#a8542f}' +
      '.blk{margin:0 0 15px;page-break-inside:avoid}' +
      'h2{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:' + accent + ';margin:0 0 7px;font-weight:700}' +
      'ul,ol{margin:0;padding-left:18px}li{margin:0 0 3px}' +
      '.line{margin:6px 0 0;font-size:13.5px;color:#3c3f43}' +
      'table.num{width:100%;border-collapse:collapse;font-size:13px}' +
      'table.num th{text-align:left;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:#6a6d71;border-bottom:1px solid #dcd8cd;padding:0 6px 5px 0;font-weight:600}' +
      'table.num td{padding:5px 6px 5px 0;border-bottom:1px solid #eeebe3}' +
      'table.num td.n,table.num th.n{text-align:right;font-variant-numeric:tabular-nums}' +
      'td.up{color:#2c6b4f}td.down{color:#a8542f}' +
      '.hbar{height:9px;border-radius:5px;background:#e8e4d8;overflow:hidden;margin:2px 0 0}' +
      '.hbar span{display:block;height:100%}' +
      'footer{margin-top:22px;padding-top:10px;border-top:1px solid #dcd8cd;font-size:11px;color:#7c7f83}' +
      'footer a{color:inherit;text-decoration:underline}' +
      '@page{size:A4;margin:0}' +
      '@media print{body{background:#fff}.page{box-shadow:none;width:auto;min-height:0;margin:0;padding:14mm 14mm}}';
  }

  // ── exports and limits ────────────────────────────────────────────────────

  function csv(state) {
    var s = state || {};
    var rows = [['client', 'month', 'hours_used', 'hours_included', 'retainer_fee', 'hours_pct', 'over_hours', 'over_value', 'extras_total', 'items_delivered', 'waiting_on_client', 'status']];
    (s.clients || []).forEach(function (c) {
      var byMonth = (s.reports || {})[c.id] || {};
      Object.keys(byMonth).sort().forEach(function (k) {
        var r = byMonth[k];
        if (!r) return;
        var b = burn(r, c);
        rows.push([
          c.name || '', k,
          b.used, b.included, b.fee,
          b.usedPct === null ? '' : b.usedPct,
          b.over, b.overValue, extrasTotal(r),
          countLines(r.did), countLines(r.decisions), r.status || 'draft'
        ]);
      });
    });
    return rows.map(function (row) {
      return row.map(function (cell) {
        var v = String(cell === null || cell === undefined ? '' : cell);
        return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      }).join(',');
    }).join('\n');
  }

  function canAddClient(state) {
    var s = state || {};
    return (s.clients || []).length < LIMITS.freeClients;
  }

  function monthAllowed(month, current, pro) {
    if (pro) return true;
    var start = shiftMonth(current || monthKey(), -(LIMITS.freeMonths - 1));
    return String(month) >= start && String(month) <= String(current || monthKey());
  }

  function normalize(input) {
    var s = input && typeof input === 'object' ? input : {};
    var out = { v: 1, studio: {}, clients: [], reports: {}, active: {}, pro: { key: '', at: '' } };
    var st = s.studio || {};
    out.studio = {
      name: String(st.name || ''),
      owner: String(st.owner || ''),
      email: String(st.email || ''),
      accent: /^#[0-9a-fA-F]{6}$/.test(String(st.accent || '')) ? st.accent : '#24606b',
      footer: String(st.footer || '')
    };
    out.clients = (Array.isArray(s.clients) ? s.clients : []).filter(function (c) { return c && has(c.name); }).map(function (c) {
      return {
        id: String(c.id || uid('c')),
        name: String(c.name || '').trim(),
        contact: String(c.contact || ''),
        fee: num(c.fee),
        included: num(c.included),
        currency: String(c.currency || '$'),
        started: isMonthKey(c.started) ? c.started : '',
        note: String(c.note || '')
      };
    });
    var reports = s.reports && typeof s.reports === 'object' ? s.reports : {};
    Object.keys(reports).forEach(function (cid) {
      if (!out.clients.some(function (c) { return c.id === cid; })) return;
      var byMonth = reports[cid] || {};
      out.reports[cid] = {};
      Object.keys(byMonth).forEach(function (k) {
        if (!isMonthKey(k) || !byMonth[k]) return;
        var r = byMonth[k];
        out.reports[cid][k] = {
          month: k,
          metrics: (Array.isArray(r.metrics) ? r.metrics : []).map(function (m) {
            return {
              id: String(m.id || uid('m')),
              label: String(m.label || ''),
              now: has(m.now) ? m.now : '',
              prev: has(m.prev) ? m.prev : '',
              unit: String(m.unit || ''),
              better: m.better === 'down' ? 'down' : 'up'
            };
          }),
          did: (Array.isArray(r.did) ? r.did : []).map(function (x) { return { id: String(x.id || uid('d')), text: String(x.text || '') }; }),
          hours: { used: has(r.hours && r.hours.used) ? r.hours.used : '', included: has(r.hours && r.hours.included) ? r.hours.included : '' },
          extras: (Array.isArray(r.extras) ? r.extras : []).map(function (x) { return { id: String(x.id || uid('e')), what: String(x.what || ''), amount: has(x.amount) ? x.amount : '' }; }),
          decisions: (Array.isArray(r.decisions) ? r.decisions : []).map(function (x) { return { id: String(x.id || uid('q')), text: String(x.text || '') }; }),
          next: (Array.isArray(r.next) ? r.next : []).map(function (x) { return { id: String(x.id || uid('n')), text: String(x.text || '') }; }),
          note: String(r.note || ''),
          status: r.status === 'sent' ? 'sent' : 'draft',
          sentAt: String(r.sentAt || '')
        };
      });
    });
    var ac = s.active || {};
    out.active = {
      client: out.clients.some(function (c) { return c.id === ac.client; }) ? ac.client : (out.clients[0] ? out.clients[0].id : ''),
      month: isMonthKey(ac.month) ? ac.month : monthKey()
    };
    if (s.pro && typeof s.pro === 'object') {
      out.pro = { key: String(s.pro.key || ''), at: String(s.pro.at || '') };
    }
    return out;
  }

  // a realistic first run, so the desk is not an empty form
  function sample() {
    var m = monthKey();
    var prev = prevMonth(m);
    var cid = 'c-demo';
    var st = {
      v: 1,
      studio: { name: 'Northline Studio', owner: 'Jordan Park', email: '', accent: '#24606b', footer: '' },
      clients: [
        { id: cid, name: 'Harbor Coffee Co.', contact: 'Mina Seo', fee: 2400, included: 20, currency: '$', started: prev, note: '' },
        { id: 'c-demo-2', name: 'Fieldwork Analytics', contact: 'Tom Alvarez', fee: 1800, included: 16, currency: '$', started: prev, note: '' }
      ],
      reports: {},
      active: { client: cid, month: m },
      pro: { key: '', at: '' }
    };
    st.reports[cid] = {};
    st.reports[cid][m] = {
      month: m,
      metrics: [
        { id: 'm1', label: 'Online orders', now: 412, prev: 356, unit: '', better: 'up' },
        { id: 'm2', label: 'Revenue per order', now: 31.4, prev: 34.2, unit: '$', better: 'up' },
        { id: 'm3', label: 'Email list', now: 2140, prev: 1988, unit: '', better: 'up' },
        { id: 'm4', label: 'Cost per booking', now: 4.8, prev: 6.1, unit: '$', better: 'down' }
      ],
      did: [
        { id: 'd1', text: 'Rebuilt the ordering page for mobile: three taps to checkout instead of six.' },
        { id: 'd2', text: 'Wrote and scheduled four October emails, including the subscription reminder.' },
        { id: 'd3', text: 'Set up a weekly stock alert so the sold-out card does not go live again.' }
      ],
      hours: { used: 23.5, included: '' },
      extras: [{ id: 'e1', what: 'Gift-card flow (quoted 12 Nov, approved before build)', amount: 480 }],
      decisions: [{ id: 'q1', text: 'Pick one of two checkout button colours — the A/B test needs your call by Friday.' }],
      next: [
        { id: 'n1', text: 'Two landing pages for the winter blend' },
        { id: 'n2', text: 'Turn the email sequence into an automatic welcome series' }
      ],
      note: '',
      status: 'draft',
      sentAt: ''
    };
    st.reports[cid][prev] = {
      month: prev,
      metrics: [
        { id: 'm1', label: 'Online orders', now: 356, prev: 330, unit: '', better: 'up' },
        { id: 'm2', label: 'Revenue per order', now: 34.2, prev: 33.8, unit: '$', better: 'up' }
      ],
      did: [{ id: 'd1', text: 'Launched the subscription card and the Friday pickup window.' }],
      hours: { used: 18, included: '' },
      extras: [],
      decisions: [],
      next: [{ id: 'n1', text: 'Mobile ordering rebuild' }],
      note: '',
      status: 'sent',
      sentAt: prev + '-30'
    };
    st.reports['c-demo-2'] = {};
    st.reports['c-demo-2'][m] = {
      month: m,
      metrics: [{ id: 'm1', label: 'Dashboards delivered', now: 3, prev: 2, unit: '', better: 'up' }],
      did: [{ id: 'd1', text: 'Shipped the retention dashboard and the weekly digest email.' }],
      hours: { used: 15, included: '' },
      extras: [],
      decisions: [],
      next: [{ id: 'n1', text: 'Warehouse cost model' }],
      note: '',
      status: 'draft',
      sentAt: ''
    };
    return normalize(st);
  }

  var API = {
    MONTHS: MONTHS,
    LIMITS: LIMITS,
    num: num, has: has, clamp: clamp, round: round, esc: esc,
    thousands: thousands, money: money, hoursText: hoursText, numText: numText, metricText: metricText,
    pct: pct, signed: signed,
    monthKey: monthKey, isMonthKey: isMonthKey, monthLabel: monthLabel,
    shiftMonth: shiftMonth, prevMonth: prevMonth, nextMonth: nextMonth,
    monthList: monthList, daysApart: daysApart,
    uid: uid, emptyReport: emptyReport,
    metricDelta: metricDelta, metricRows: metricRows, picks: picks, movement: movement,
    burn: burn, extrasTotal: extrasTotal, countLines: countLines, cleanLines: cleanLines,
    pctPhrase: pctPhrase, verdict: verdict, narrative: narrative, email: email,
    articleHTML: articleHTML, pageHTML: pageHTML, pageCSS: pageCSS, csv: csv,
    canAddClient: canAddClient, monthAllowed: monthAllowed,
    normalize: normalize, sample: sample
  };

  if (typeof module === 'object' && module.exports) module.exports = API;
  root.BulletinCore = API;
})(typeof window !== 'undefined' ? window : globalThis);
