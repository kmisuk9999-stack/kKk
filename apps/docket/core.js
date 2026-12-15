/* Docket — engine.
   Pure functions only. No DOM, no storage, no network: test/run.html loads this
   file alone and checks every number and sentence the desk can produce. */
(function (root) {
  'use strict';

  var VERSION = '20261216a';

  /* -------------------------------------------------------------- families
     Six families of evidence. They are the six shapes a year of work actually
     takes when someone else reads it: what you shipped, what moved, what was
     outside the job, who got better, how the work works, and what went wrong
     somewhere else because of you. */
  var FAMILIES = [
    {
      code: 'execution', name: 'Execution', kinds: 'shipped work',
      verbs: ['Shipped', 'Delivered', 'Closed', 'Released', 'Landed'],
      askWhat: 'the thing that was promised, on the date it was promised',
      back: 'Of what I shipped, which one mattered most to you? I would rather aim next cycle at that than guess.'
    },
    {
      code: 'impact', name: 'Impact', kinds: 'a number that moved',
      verbs: ['Cut', 'Grew', 'Saved', 'Recovered', 'Doubled'],
      askWhat: 'a number the business already watches, moving the right way',
      back: 'This is the number I moved. Is there a better one I should be moving next year?'
    },
    {
      code: 'scope', name: 'Scope', kinds: 'bigger than the job',
      verbs: ['Took on', 'Absorbed', 'Consolidated', 'Replaced', 'Carried'],
      askWhat: 'work nobody assigned, that the role did not strictly include',
      back: 'This sat outside my role. Do you want me to keep absorbing that, or should it belong to someone with the title?'
    },
    {
      code: 'people', name: 'People', kinds: 'someone made better',
      verbs: ['Mentored', 'Unblocked', 'Trained', 'Onboarded', 'Coached'],
      askWhat: 'someone else doing better because of hours you spent on them',
      back: 'Who would you say I helped most this year? I would like that to count for something.'
    },
    {
      code: 'systems', name: 'Systems', kinds: 'how the work works',
      verbs: ['Built', 'Automated', 'Simplified', 'Standardised', 'Instrumented'],
      askWhat: 'a change to the way the team works that survives your leaving',
      back: 'Now that this one runs itself, which process would you want me to fix next?'
    },
    {
      code: 'risk', name: 'Risk', kinds: 'what did not happen',
      verbs: ['Caught', 'Prevented', 'Hardened', 'Contained', 'De-escalated'],
      askWhat: 'a problem you found before it cost anything',
      back: 'What nearly went wrong this year that I never heard about? I would like to be earlier next time.'
    }
  ];

  /* Six forms a statement can take. Two are free, four belong to the kit, and
     four more work on any family. Six families × six forms + four universal
     forms are the forty statements the kit advertises. */
  var FORMS = [
    { code: 'claim', name: 'The claim', kit: false, blurb: 'One sentence for the box on the form.' },
    { code: 'story', name: 'The story', kit: false, blurb: 'Context, what you did, what changed.' },
    { code: 'numberfirst', name: 'The number first', kit: true, blurb: 'For the manager who skims.' },
    { code: 'packet', name: 'Promotion packet', kit: true, blurb: 'For the person above your manager.' },
    { code: 'cv', name: 'One line for a CV', kit: true, blurb: 'Same fact, no company shorthand.' },
    { code: 'ask', name: 'The ask', kit: true, blurb: 'The sentence that turns evidence into a question.' }
  ];

  var UNIVERSAL = [
    { code: 'oneline', name: 'The one-liner', kit: true, blurb: 'For a summary box with a character limit.' },
    { code: 'thirty', name: 'Thirty seconds out loud', kit: true, blurb: 'What to say when asked in a corridor.' },
    { code: 'check', name: 'The check-back', kit: true, blurb: 'Hands the judgment back without deferring.' },
    { code: 'forward', name: 'The forward line', kit: true, blurb: 'Ends on next cycle, not last year.' }
  ];

  /* -------------------------------------------------------------- the eight
     The questions most review forms actually ask, mapped to the family whose
     evidence answers them. The last two are not evidence questions, and the
     engine does not pretend they are. */
  var QUESTIONS = [
    { key: 'q1', family: 'execution', ask: 'What were your biggest accomplishments this period?', label: 'Accomplishments' },
    { key: 'q2', family: 'impact', ask: 'Where did your work move a number the business watches?', label: 'Business impact' },
    { key: 'q3', family: 'scope', ask: 'What did you do that was beyond your role?', label: 'Beyond the role' },
    { key: 'q4', family: 'people', ask: 'How did you help other people do their work better?', label: 'Others' },
    { key: 'q5', family: 'systems', ask: 'What did you change about how the team works?', label: 'How we work' },
    { key: 'q6', family: 'risk', ask: 'What problem did you catch before it cost anything?', label: 'Early warning' },
    { key: 'q7', family: '', ask: 'What would you do differently?', label: 'Hindsight' },
    { key: 'q8', family: '', ask: 'What do you want to be responsible for next period?', label: 'Next year' }
  ];

  var BANDS = [
    { min: 85, code: 'defensible', word: 'defensible' },
    { min: 60, code: 'onefact', word: 'one fact short' },
    { min: 35, code: 'thin', word: 'thin' },
    { min: 0, code: 'memory', word: 'a memory' }
  ];

  /* -------------------------------------------------------------- numbers */
  function isNum(v) {
    if (v === null || v === undefined || v === '') return false;
    var n = Number(String(v).replace(/[,\s$%]/g, ''));
    return isFinite(n);
  }

  function num(v) {
    if (v === null || v === undefined) return 0;
    var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }

  function round(x, dp) {
    var f = Math.pow(10, dp === undefined ? 2 : dp);
    return Math.round((x + Number.EPSILON) * f) / f;
  }

  function fmt(n, dp) {
    if (n === null || n === undefined || n === '' || !isFinite(Number(n))) return '—';
    var v = round(Number(n), dp === undefined ? 0 : dp);
    var parts = String(Math.abs(v)).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (v < 0 ? '-' : '') + parts.join('.');
  }

  function pct(a, b) {
    var x = Number(a), y = Number(b);
    if (!isFinite(x) || !isFinite(y) || x === 0) return null;
    return round(((y - x) / Math.abs(x)) * 100, 1);
  }

  function money(n) {
    if (!isFinite(Number(n)) || n === '' || n === null || n === undefined) return '';
    return '$' + fmt(n, 0);
  }

  function plural(n, one, many) {
    return n + ' ' + (Math.abs(n) === 1 ? one : (many || one + 's'));
  }

  /* ----------------------------------------------------------------- dates */
  function normDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
    if (!m) return '';
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return '';
    return m[0];
  }

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function kDate(iso) {
    var d = normDate(iso);
    if (!d) return '—';
    return MONTHS[+d.slice(5, 7) - 1] + ' ' + (+d.slice(8, 10)) + ', ' + d.slice(0, 4);
  }

  function shortDate(iso) {
    var d = normDate(iso);
    if (!d) return '—';
    return MONTHS[+d.slice(5, 7) - 1] + " '" + d.slice(2, 4);
  }

  function daysBetween(a, b) {
    var x = normDate(a), y = normDate(b);
    if (!x || !y) return null;
    return Math.round((Date.parse(y + 'T00:00:00Z') - Date.parse(x + 'T00:00:00Z')) / 86400000);
  }

  function weeksBetween(a, b) {
    var d = daysBetween(a, b);
    return d === null ? null : Math.round(d / 7);
  }

  function period(cycle) {
    var s = cycle && cycle.start ? normDate(cycle.start) : '';
    var e = cycle && cycle.end ? normDate(cycle.end) : '';
    if (s && e) return kDate(s) + ' – ' + kDate(e);
    if (e) return 'cycle ending ' + kDate(e);
    if (s) return 'cycle from ' + kDate(s);
    return 'no period set';
  }

  /* ------------------------------------------------------------- catalogue */
  function families() { return FAMILIES.slice(); }
  function family(code) {
    for (var i = 0; i < FAMILIES.length; i++) if (FAMILIES[i].code === code) return FAMILIES[i];
    return null;
  }
  function familyName(code) {
    var f = family(code);
    return f ? f.name : 'Unfiled';
  }
  function forms(includeKit) {
    return FORMS.filter(function (f) { return includeKit || !f.kit; });
  }
  function allForms() { return FORMS.concat(UNIVERSAL); }
  function questions() { return QUESTIONS.map(function (q) { return { key: q.key, ask: q.ask, label: q.label, family: q.family }; }); }

  /* --------------------------------------------------------------- evidence
     A claim survives a review when it carries a number, a witness, a place it
     is recorded, and a sentence about what actually changed. The weights below
     are the whole opinion the product has: 40 points for a number, because a
     number is the only part a manager cannot re-describe. */
  function grade(entry) {
    var e = entry || {};
    var score = 0;
    var missing = [];
    var hasNumbers = (isNum(e.before) && isNum(e.after)) || isNum(e.money);
    if (hasNumbers) score += 40; else missing.push('a number');
    if (String(e.witness || '').trim()) score += 18; else missing.push('someone who saw it');
    if (String(e.artifact || '').trim()) score += 17; else missing.push('where it is written down');
    if (String(e.result || '').trim().length >= 15) score += 15; else missing.push('what actually changed');
    if (String(e.action || '').trim().length >= 12) score += 10; else missing.push('what you did');
    var band = BANDS.filter(function (b) { return score >= b.min; })[0] || BANDS[BANDS.length - 1];
    return { score: score, missing: missing, band: band.code, word: band.word };
  }

  function quantified(entry) { return isNum(entry.before) && isNum(entry.after) || isNum(entry.money); }

  function delta(entry) {
    if (!isNum(entry.before) || !isNum(entry.after)) return null;
    var p = pct(num(entry.before), num(entry.after));
    return {
      before: num(entry.before),
      after: num(entry.after),
      abs: round(num(entry.after) - num(entry.before), 4),
      pct: p,
      dir: p === null ? '' : (p > 0 ? 'up' : p < 0 ? 'down' : 'flat')
    };
  }

  /* ------------------------------------------------------------ validation */
  function validate(draft) {
    var d = draft || {};
    var errs = [];
    if (!family(d.family)) errs.push('Pick which kind of evidence this is.');
    if (!normDate(d.date)) errs.push('The date needs to be a real day, written YYYY-MM-DD.');
    if (String(d.title || '').trim().length < 4) errs.push('The title is missing — four words is enough.');
    if (String(d.action || '').trim().length < 8) errs.push('What you actually did is missing.');
    if (isNum(d.before) !== isNum(d.after) && (String(d.before || '').trim() || String(d.after || '').trim())) {
      errs.push('A change needs both ends: the before and the after.');
    }
    if (isNum(d.money) && num(d.money) < 0) errs.push('Money saved cannot be below zero.');
    return errs;
  }

  /* ------------------------------------------------------------- sentences */
  function pick(arr, seed) {
    var i = Math.abs(Math.round(seed)) % arr.length;
    return arr[i];
  }

  function unitOf(entry) { return String(entry.unit || '').trim(); }

  function metricShort(entry) {
    var d = delta(entry);
    if (!d) {
      if (isNum(entry.money)) return money(entry.money) + ' a year';
      return '';
    }
    var u = unitOf(entry) ? ' ' + unitOf(entry) : '';
    return fmt(d.before, dpOf(entry)) + ' → ' + fmt(d.after, dpOf(entry)) + u +
      (d.pct === null ? '' : ' (' + fmt(Math.abs(d.pct), 1) + '% ' + d.dir + ')');
  }

  function dpOf(entry) {
    var vals = [entry.before, entry.after];
    var dp = 0;
    for (var i = 0; i < vals.length; i++) {
      var s = String(vals[i] === undefined || vals[i] === null ? '' : vals[i]);
      if (s.indexOf('.') !== -1) dp = Math.min(2, s.split('.')[1].length);
    }
    return dp;
  }

  function metricPhrase(entry) {
    var d = delta(entry);
    var bits = [];
    if (d) {
      var u = unitOf(entry) ? ' ' + unitOf(entry) : '';
      bits.push((d.dir === 'down' ? 'down ' : d.dir === 'up' ? 'up ' : 'flat ') +
        'from ' + fmt(d.before, dpOf(entry)) + ' to ' + fmt(d.after, dpOf(entry)) + u +
        (d.pct === null ? '' : ' (' + fmt(Math.abs(d.pct), 1) + '%)'));
    }
    if (isNum(entry.money)) bits.push('worth ' + money(entry.money) + ' a year');
    return bits.join(', ');
  }

  function withComma(base, tail) {
    if (!tail) return base;
    return base.replace(/[.,;:\s]+$/, '') + ', ' + tail;
  }

  function withStop(base, tail) {
    if (!tail) return /[.!?]$/.test(base) ? base : base + '.';
    return base.replace(/[.,;:\s]+$/, '') + ', ' + tail + '.';
  }

  function metricInline(entry) {
    var d = delta(entry);
    var bits = [];
    if (d) {
      var u = unitOf(entry) ? ' ' + unitOf(entry) : '';
      bits.push(fmt(d.before, dpOf(entry)) + ' → ' + fmt(d.after, dpOf(entry)) + u +
        (d.pct === null || d.dir === 'flat' ? '' : ', ' + fmt(Math.abs(d.pct), 1) + '% ' + d.dir));
    }
    if (isNum(entry.money)) bits.push(money(entry.money) + ' a year');
    return bits.join(', ');
  }

  function gerund(title) {
    var w = String(title || '').trim().split(/\s+/)[0].toLowerCase();
    return w.length > 4 && /ing$/.test(w);
  }

  /* The family verb only fits a title that starts with a thing ('support
     response time'); a title that starts with an activity ('mentoring two
     interns') is its own sentence and takes no verb. */
  function verbLine(entry, verb) {
    var title = String(entry.title || 'untitled work').trim();
    return gerund(title) ? cap(title) : verb + ' ' + lowerFirst(title);
  }

  function resultLine(entry) {
    var r = String(entry.result || '').trim();
    return r ? lowerFirst(r).replace(/[.\s]+$/, '') : '';
  }

  function lowerFirst(s) {
    var t = String(s || '').trim();
    if (!t) return '';
    if (t.slice(0, 2) === t.slice(0, 2).toUpperCase() && t.slice(0, 2) !== t.slice(0, 2).toLowerCase()) {
      /* an acronym or a proper noun: leave it alone */
      return t;
    }
    return t.charAt(0).toLowerCase() + t.slice(1);
  }

  function cap(s) {
    var t = String(s || '');
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  }

  function statement(entry, formCode) {
    var e = entry || {};
    var f = family(e.family) || FAMILIES[0];
    var verb = pick(f.verbs, e.id || 0);
    var title = String(e.title || 'untitled work').trim();
    var mShort = metricShort(e);
    var mPhrase = metricPhrase(e);
    var saw = String(e.witness || '').trim();
    var wrote = String(e.artifact || '').trim();
    var result = String(e.result || '').trim();
    var action = String(e.action || '').trim();
    var problem = String(e.problem || '').trim();

    switch (formCode) {
      case 'claim':
        var cl = cap(title);
        var rl = resultLine(e);
        if (rl) cl += ': ' + rl;
        var inl = metricInline(e);
        if (inl) cl += ' (' + inl + ')';
        return /[.!?]$/.test(cl) ? cl : cl + '.';

      case 'story':
        var open = problem ? withStop(cap(problem), '') : 'The work was ' + f.askWhat + '.';
        var act = action ? withStop('I ' + lowerFirst(action), '') : '';
        var res = result ? withStop(cap(result), '') : '';
        var met = mShort ? 'The number went ' + mShort + '.' : '';
        return [open, act, res, met].filter(Boolean).join(' ');

      case 'numberfirst':
        return withStop(mShort ? cap(mShort) : cap(title), 'the work behind it: ' + lowerFirst(title)) +
          (saw ? ' ' + cap(saw) + ' saw it happen.' : '');
      case 'packet':
        return withStop(cap(title) + ' — ' + (resultLine(e) || 'work that changed how ' + f.kinds + ' ran'), mPhrase) +
          (wrote ? ' Recorded at ' + wrote + '.' : '');

      case 'cv':
        return verbLine(e, verb) +
          (mShort ? ' (' + mShort + ')' : '') +
          (isNum(e.money) && !mShort ? ' (' + money(e.money) + ' a year)' : '') + '.';

      case 'ask':
        var dd = delta(e);
        if (dd) {
          var uu = unitOf(e) ? ' ' + unitOf(e) : '';
          return 'I took ' + lowerFirst(title) + ' from ' + fmt(dd.before, dpOf(e)) + ' to ' + fmt(dd.after, dpOf(e)) + uu +
            (dd.pct === null || dd.dir === 'flat' ? '' : ' (' + fmt(Math.abs(dd.pct), 1) + '% ' + dd.dir + ')') +
            '; where does that land in this cycle\'s rating?';
        }
        return 'This is the work I would point at first: ' + lowerFirst(title) +
          '. What would you need to see to call that a strong year?';

      case 'oneline':
        return withStop(verbLine(e, verb), mShort || mPhrase);

      case 'thirty':
        var out = [];
        out.push('The situation: ' + (problem ? lowerFirst(problem).replace(/[.!?]$/, '') : f.askWhat) + '.');
        if (action) out.push('I ' + lowerFirst(action).replace(/[.!?]$/, '') + '.');
        if (result) out.push('What changed: ' + lowerFirst(result).replace(/[.!?]$/, '') + '.');
        if (mShort) out.push('The number: ' + mShort + '.');
        return out.join(' ');

      case 'check':
        return withStop(cap(title), mPhrase) + ' ' + f.back;
      case 'forward':
        return 'Having done ' + lowerFirst(title) + ', the next thing I want is to run it without you noticing.';

      default:
        return withStop(verbLine(e, verb), mPhrase);
    }
  }

  function statements(entry, includeKit) {
    var list = forms(includeKit).map(function (f) {
      return { code: f.code, name: f.name, kit: !!f.kit, text: statement(entry, f.code) };
    });
    if (includeKit) {
      UNIVERSAL.forEach(function (f) {
        list.push({ code: f.code, name: f.name, kit: true, text: statement(entry, f.code) });
      });
    }
    return list;
  }

  /* --------------------------------------------------------------- sorting */
  function sortEntries(list) {
    return (list || []).slice().sort(function (a, b) {
      var da = normDate(a.date) || '0000-00-00';
      var db = normDate(b.date) || '0000-00-00';
      if (da === db) return (b.id || 0) - (a.id || 0);
      return da < db ? 1 : -1;
    });
  }

  function ranked(list) {
    return (list || []).slice().sort(function (a, b) {
      var ga = grade(a).score, gb = grade(b).score;
      if (gb !== ga) return gb - ga;
      return (normDate(b.date) || '') < (normDate(a.date) || '') ? -1 : 1;
    });
  }

  function inFamily(list, code) {
    return (list || []).filter(function (e) { return e.family === code; });
  }

  function bestIn(list, code) {
    var f = inFamily(list, code);
    return f.length ? ranked(f)[0] : null;
  }

  /* --------------------------------------------------------------- summary */
  function summary(list) {
    var s = { entries: (list || []).length, families: 0, weak: 0, defensible: 0, withNumber: 0, money: 0, newest: '' };
    var codes = {};
    (list || []).forEach(function (e) {
      codes[e.family] = 1;
      var g = grade(e);
      if (g.band === 'defensible') s.defensible++;
      if (g.score < 60) s.weak++;
      if (quantified(e)) s.withNumber++;
      if (isNum(e.money)) s.money += num(e.money);
      var d = normDate(e.date);
      if (d && d > s.newest) s.newest = d;
    });
    s.families = Object.keys(codes).length;
    return s;
  }

  function coverage(list) {
    return FAMILIES.map(function (f) {
      var group = inFamily(list, f.code);
      var best = group.length ? ranked(group)[0] : null;
      return {
        code: f.code,
        name: f.name,
        count: group.length,
        best: best,
        score: best ? grade(best).score : 0,
        filled: group.length > 0
      };
    });
  }

  function summaryLine(list) {
    var s = summary(list);
    if (!s.entries) return 'No entries yet. The year is still in your head — start with the one project you would mention first.';
    return plural(s.entries, 'entry', 'entries') + ' · ' + s.families + ' of 6 families · ' +
      s.withNumber + ' with a number · ' + s.weak + (s.weak === 1 ? ' needs a fact' : ' need a fact') +
      (s.newest ? ' · newest ' + kDate(s.newest) : '');
  }

  /* ------------------------------------------------------ the review answers
     A draft answer for each form question, built from the strongest entry in
     that family. It is a draft with a hole in it where the user's judgment
     goes — never a finished answer, because the desk does not know your year. */
  function draftAnswer(key, list) {
    var q = null;
    for (var i = 0; i < QUESTIONS.length; i++) if (QUESTIONS[i].key === key) q = QUESTIONS[i];
    if (!q) return '';
    if (!q.family) {
      if (key === 'q7') {
        var thin = (list || []).filter(function (e) { return grade(e).score < 60; })[0];
        return thin
          ? 'One thing I would do differently: ' + lowerFirst(thin.title) + '. I did the work but I could not show what changed, which is a lesson about recording, not about the work.'
          : 'One thing I would do differently: I would write the result down in the week it happened, rather than reconstructing it in December.';
      }
      return 'Next period I want to own ' + (FAMILIES.filter(function (f) {
        return inFamily(list, f.code).length === 0;
      })[0] || FAMILIES[0]).askWhat + ' — and be able to show the number for it.';
    }
    var best = bestIn(list, q.family);
    if (!best) {
      return 'Nothing recorded yet for this one. If something belongs here, add it and this box writes itself.';
    }
    var st = statement(best, 'claim');
    var extra = '';
    var d = delta(best);
    if (d && st.indexOf(fmt(d.after, dpOf(best)) + (unitOf(best) ? ' ' + unitOf(best) : '')) === -1) {
      extra = ' The number: ' + metricShort(best) + '.';
    } else if (!d && isNum(best.money) && st.indexOf(money(best.money)) === -1) {
      extra = ' The number: ' + money(best.money) + ' a year.';
    }
    return st + extra;
  }

  function answers(list) {
    return QUESTIONS.map(function (q) {
      return { key: q.key, ask: q.ask, label: q.label, text: draftAnswer(q.key, list) };
    });
  }

  /* ------------------------------------------------------------ negotiation
     Three claims, the number to lead with, and the question to ask back. The
     three claims are the highest-scoring entries, one per family at most, so
     the sheet cannot turn into six versions of the same story. */
  function claims(list, limit) {
    var want = limit || 3;
    var out = [];
    var usedFamily = {};
    ranked(list).forEach(function (e) {
      if (out.length >= want) return;
      if (usedFamily[e.family]) return;
      usedFamily[e.family] = 1;
      out.push({
        entry: e,
        family: familyName(e.family),
        claim: statement(e, 'claim'),
        number: metricShort(e),
        back: (family(e.family) || {}).back || '',
        score: grade(e).score
      });
    });
    ranked(list).forEach(function (e) {
      if (out.length >= want) return;
      if (out.some(function (c) { return c.entry.id === e.id; })) return;
      out.push({
        entry: e,
        family: familyName(e.family),
        claim: statement(e, 'claim'),
        number: metricShort(e),
        back: (family(e.family) || {}).back || '',
        score: grade(e).score
      });
    });
    return out.slice(0, want);
  }

  function headlineNumber(list) {
    var best = null;
    (list || []).forEach(function (e) {
      if (isNum(e.money) && (!best || num(e.money) > num(best.money))) best = e;
    });
    if (best) return { kind: 'money', value: num(best.money), text: money(best.money) + ' a year', entry: best };
    var pcts = (list || []).map(function (e) {
      var d = delta(e);
      return d && d.pct !== null ? { e: e, v: Math.abs(d.pct) } : null;
    }).filter(Boolean).sort(function (a, b) { return b.v - a.v; });
    if (pcts.length) {
      return { kind: 'pct', value: pcts[0].v, text: fmt(pcts[0].v, 1) + '% ' + (delta(pcts[0].e) || {}).dir + ' — ' + metricShort(pcts[0].e), entry: pcts[0].e };
    }
    var s = summary(list);
    if (s.entries) return { kind: 'count', value: s.entries, text: plural(s.entries, 'recorded result', 'recorded results'), entry: null };
    return { kind: 'none', value: 0, text: 'no numbers yet', entry: null };
  }

  function gaps(list) {
    var out = [];
    var s = summary(list);
    if (!s.entries) return ['Nothing is written down yet. Start with the project you would name first if asked in a lift.'];
    coverage(list).forEach(function (c) {
      if (!c.filled) out.push('No ' + c.name.toLowerCase() + ' entry — ' + (family(c.code) || {}).askWhat + '.');
    });
    var thin = (list || []).filter(function (e) { return grade(e).score < 60; });
    if (thin.length) out.push(plural(thin.length, 'entry', 'entries') + ' would not survive a follow-up question (no number, no witness, or nothing that changed).');
    var seen = {};
    (list || []).forEach(function (e) { seen[e.family] = (seen[e.family] || 0) + 1; });
    Object.keys(seen).forEach(function (k) {
      if (seen[k] >= 4) out.push(seen[k] + ' entries are ' + familyName(k).toLowerCase() + ' — a review that hears one note four times sounds like a single project.');
    });
    if (!out.length) out.push('All six families have something in them and every entry carries a fact. The gap left is the ask.');
    return out.slice(0, 5);
  }

  function peerEmail(list, name) {
    var who = String(name || '').trim() || 'there';
    var s = summary(list);
    var first = s.entries
      ? 'I am putting my review for this cycle together and I want it to be accurate rather than generous.'
      : 'I am putting my review for this cycle together and I have left it too late to remember it well.';
    return 'Hi ' + who + ' — ' + first +
      ' Could you tell me one thing I did this year that made your work easier, and roughly what changed because of it?' +
      ' A sentence is plenty, and I will quote it exactly as you write it or not at all.';
  }

  /* ----------------------------------------------------------------- runway
     Evidence is collected, not remembered, so the useful output in December is
     a short list of what to do this week — not a longer form to fill in. */
  function runway(cycle, today) {
    var end = cycle && cycle.end ? normDate(cycle.end) : '';
    var now = normDate(today) || '';
    if (!end || !now) {
      return { weeks: null, text: 'Set the date the review is due and this turns into a countdown.', steps: [] };
    }
    var w = Math.round((daysBetween(now, end) || 0) / 7);
    var steps;
    if (w < 0) {
      steps = ['The date has passed. Work from what is written down and say plainly which entries are missing a fact.'];
    } else if (w === 0) {
      steps = ['It is this week. Pick the three entries with a number, print the sheet, and take the questions with you.'];
    } else if (w <= 2) {
      steps = ['Ask two people for one specific sentence each — the peer note is already written for you.',
        'Add a number to every entry you intend to use. An entry without one is a description, not evidence.'];
    } else if (w <= 5) {
      steps = ['Write one line for each week you can still remember, then stop. Six good lines beat thirty vague ones.',
        'Ask two people now, while the work is still recent enough for them to recall a detail.'];
    } else {
      steps = ['Add one line a week from now on. The line takes two minutes while it is fresh and an hour in December.',
        'Keep the number in the same line as the work — the number is the only part that survives a reorganisation.'];
    }
    return { weeks: w, text: w + (w === 1 ? ' week' : ' weeks') + ' until the review date', steps: steps };
  }

  /* ------------------------------------------------------------------ sheet */
  function sheet(list, opts) {
    var o = opts || {};
    var s = summary(list);
    var c = claims(list, 3);
    return {
      name: String(o.name || '').trim(),
      role: String(o.role || '').trim(),
      cycle: period(o.cycle || {}),
      target: String(o.target || '').trim(),
      summary: summaryLine(list),
      stats: s,
      claims: c,
      headline: headlineNumber(list),
      gaps: gaps(list),
      coverage: coverage(list),
      answerCount: answers(list).filter(function (a) { return a.text && a.text.indexOf('Nothing recorded') === -1; }).length,
      printed: kDate(o.today || '')
    };
  }

  /* -------------------------------------------------------------------- csv */
  function cell(v) {
    var s = String(v === null || v === undefined ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function csv(list) {
    var head = ['date', 'family', 'title', 'what_i_did', 'what_changed', 'before', 'after', 'unit', 'money_a_year', 'witness', 'artifact', 'evidence', 'band'];
    var lines = [head.join(',')];
    sortEntries(list).slice().reverse().forEach(function (e) {
      var g = grade(e);
      lines.push([
        e.date, e.family, e.title, e.action, e.result,
        e.before === undefined ? '' : e.before, e.after === undefined ? '' : e.after,
        e.unit || '', isNum(e.money) ? num(e.money) : '',
        e.witness || '', e.artifact || '', g.score, g.band
      ].map(cell).join(','));
    });
    return lines.join('\n');
  }

  root.DocketCore = {
    VERSION: VERSION,
    families: families,
    family: family,
    familyName: familyName,
    forms: forms,
    allForms: allForms,
    questions: questions,
    isNum: isNum,
    num: num,
    round: round,
    fmt: fmt,
    pct: pct,
    money: money,
    plural: plural,
    normDate: normDate,
    kDate: kDate,
    shortDate: shortDate,
    daysBetween: daysBetween,
    weeksBetween: weeksBetween,
    period: period,
    grade: grade,
    quantified: quantified,
    delta: delta,
    metricShort: metricShort,
    metricPhrase: metricPhrase,
    metricInline: metricInline,
    dpOf: dpOf,
    validate: validate,
    statement: statement,
    statements: statements,
    sortEntries: sortEntries,
    ranked: ranked,
    inFamily: inFamily,
    bestIn: bestIn,
    summary: summary,
    summaryLine: summaryLine,
    coverage: coverage,
    draftAnswer: draftAnswer,
    answers: answers,
    claims: claims,
    headlineNumber: headlineNumber,
    gaps: gaps,
    peerEmail: peerEmail,
    runway: runway,
    sheet: sheet,
    csv: csv
  };
})(typeof window !== 'undefined' ? window : this);
