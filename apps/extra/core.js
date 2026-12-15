/* Extra — the engine. Numbers and words only; no DOM. test/run.html loads this file alone.
 *
 * The rule this file encodes: a request is not priced by how it feels, it is priced by
 * hours × the rate the project was actually sold at. Anything else is a guess dressed up
 * as generosity.
 */
(function (root) {
  'use strict';

  const DEFAULTS = {
    currency: '$',
    client: '',
    project: '',
    provider: '',
    includes: '',
    number: '01',
    fee: 0,
    hours: 0,
    rateOverride: 0,
    incrementMin: 15,
    rushFactor: 1.5,
    roundTo: 5,
    projectsPerYear: 12,
    timelineDays: 0,
    payOn: 'approval',
    requests: [],
  };

  function toNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    if (v === null || v === undefined) return 0;
    const cleaned = String(v).replace(/[^0-9.\-]/g, '');
    if (cleaned === '' || cleaned === '-' || cleaned === '.') return 0;
    const n = parseFloat(cleaned);
    return isFinite(n) ? n : 0;
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  // Billable hours: rounded up to the increment you invoice in. 15 min is the default
  // because a quarter hour is the smallest slice most freelancers can defend out loud.
  function roundHours(h, stepMin) {
    const step = stepMin > 0 ? stepMin : 1;
    const hh = Math.max(0, toNum(h));
    const units = Math.ceil((hh * 60) / step - 1e-9);
    return (units * step) / 60;
  }

  function roundMoney(v, step) {
    const n = toNum(v);
    if (!step || step <= 0) return n;
    return Math.round(n / step) * step;
  }

  // Rate the project was sold at. Fee ÷ hours is the number a client cannot argue with,
  // because it is the one they agreed to.
  function baseRate(input) {
    const s = Object.assign({}, DEFAULTS, input || {});
    const override = toNum(s.rateOverride);
    if (override > 0) return override;
    const fee = toNum(s.fee);
    const hours = toNum(s.hours);
    if (hours > 0 && fee > 0) return fee / hours;
    return 0;
  }

  function requestSummary(requests) {
    const list = (requests || []).map((r) => String(r.text || '').trim()).filter(Boolean);
    if (!list.length) return 'the extra you asked about';
    if (list.length === 1) return list[0];
    if (list.length === 2) return list[0] + ' and ' + list[1];
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }

  // How the requests are named inside a sentence. One request is quoted, because the client
  // wrote it; three are called what they are, because a sentence listing three things reads
  // like an accusation.
  const NUMBER_WORD = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };

  function subject(requests) {
    const list = (requests || []).map((r) => String(r.text || '').trim()).filter(Boolean);
    if (!list.length) return { label: 'the extra you asked about', plural: false, quoted: false };
    if (list.length === 1) return { label: '\u201c' + list[0] + '\u201d', plural: false, quoted: true };
    const n = NUMBER_WORD[list.length] || String(list.length);
    return { label: 'the ' + n + ' additions you sent', plural: true, quoted: false };
  }

  function compute(input) {
    const s = Object.assign({}, DEFAULTS, input || {});
    const rate = baseRate(s);
    const fee = toNum(s.fee);
    const hours = toNum(s.hours);
    const stepMin = toNum(s.incrementMin) || 15;
    const rush = toNum(s.rushFactor) || 1;
    const roundTo = toNum(s.roundTo);

    const requests = (s.requests || []).map((r, i) => {
      const rawHours = toNum(r.hours);
      const billable = roundHours(rawHours, stepMin);
      const factor = r.rush ? rush : 1;
      const gross = billable * rate * factor;
      const amount = roundMoney(gross, roundTo);
      return {
        id: r.id || 'r' + (i + 1),
        text: String(r.text || '').trim(),
        rawHours,
        billable,
        rush: !!r.rush,
        factor,
        amount,
      };
    });

    const extraHours = requests.reduce((a, r) => a + r.billable, 0);
    const extraAmount = requests.reduce((a, r) => a + r.amount, 0);
    const newTotal = fee + extraAmount;
    const hoursIfAbsorbed = hours + extraHours;
    const absorbedRate = hoursIfAbsorbed > 0 ? fee / hoursIfAbsorbed : 0;
    const dropPct = rate > 0 && absorbedRate > 0 ? 1 - absorbedRate / rate : 0;
    const perYear = Math.round(clamp(toNum(s.projectsPerYear), 0, 400));

    return {
      rate,
      fee,
      hours,
      requests,
      count: requests.filter((r) => r.billable > 0 || r.text).length,
      extraHours,
      extraAmount,
      newTotal,
      absorbedRate,
      dropPct,
      hoursIfAbsorbed,
      projection: extraAmount * perYear,
      projectsPerYear: perYear,
      empty: !(fee > 0 || hours > 0 || requests.some((r) => r.billable > 0)),
      canPrice: rate > 0 && extraHours > 0,
    };
  }

  function money(v, currency) {
    const n = toNum(v);
    const cur = currency === undefined ? '$' : String(currency);
    const neg = n < 0;
    const abs = Math.abs(n);
    const whole = Math.round(abs * 100) / 100;
    const isInt = Math.abs(whole - Math.round(whole)) < 1e-9;
    let body = isInt ? String(Math.round(whole)) : whole.toFixed(2);
    const parts = body.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    body = parts.join('.');
    return (neg ? '-' : '') + cur + body;
  }

  function hoursText(h) {
    const n = Math.round(toNum(h) * 100) / 100;
    if (Math.abs(n - 1) < 1e-9) return '1 hour';
    const isInt = Math.abs(n - Math.round(n)) < 1e-9;
    return (isInt ? String(Math.round(n)) : String(n)) + ' hours';
  }

  function pct(v) {
    return String(Math.round(toNum(v) * 100)) + '%';
  }

  // ── the words ───────────────────────────────────────────────────────────────
  // Four replies, one decision each. They are written to be sent as they are, in the
  // order a project usually goes wrong: a friendly yes, a firm no, a two-line answer,
  // and the one where you decide to give it away on the record.
  function scripts(input) {
    const s = Object.assign({}, DEFAULTS, input || {});
    const c = compute(s);
    const cur = s.currency || '$';
    const client = String(s.client || '').trim() || 'there';
    const sub = subject(s.requests);
    const what = sub.label;
    const it = sub.plural ? 'those' : 'that';
    const be = sub.plural ? 'are' : 'is';
    const pron = sub.plural ? 'they are' : 'it is';
    const price = money(c.extraAmount, cur);
    const total = money(c.newTotal, cur);
    const fee = money(c.fee, cur);
    const hrs = hoursText(c.extraHours);

    const warm =
      'Hi ' + client + ',\n\n' +
      'Good idea, and yes, I can do it. I checked it against what we agreed: ' + what +
      ' ' + be + ' not part of the current scope. It is about ' + hrs + ' of work, which is ' + price +
      ' at the rate this project was priced at (' + money(c.rate, cur) + ' an hour), so the project total would move from ' + fee + ' to ' + total + '.\n\n' +
      'Two ways to take it:\n' +
      '1. Add it now. I will send a one-page change order, and I start as soon as you approve it.\n' +
      '2. Hold it for a second phase. I keep it on the list and we pick it up after this round is delivered.\n\n' +
      'Tell me which and I will set it up. The current work is not affected either way.\n';

    const firm =
      'Hi ' + client + ',\n\n' +
      'On ' + what + ': ' + it + (sub.plural ? ' sit' : ' sits') + ' outside the scope we agreed, so ' + pron + ' not covered by the ' + fee + ' project fee. Priced at the same rate as the rest of the project ' + (sub.plural ? 'they come' : 'it comes') + ' to ' + hrs + ' of work, ' + price + ', and ' + (sub.plural ? 'they would take' : 'it would take') + ' the total to ' + total + '.\n\n' +
      'To start ' + (sub.plural ? 'them' : 'it') + ' I need one thing: a yes on the change order below. If the budget is fixed, the other option is to trade ' + (sub.plural ? 'them' : 'it') + ' for something already in scope, and I will tell you plainly what I would trade.\n\n' +
      'The agreed deliverables are unaffected and stay on schedule.\n';

    const shortLead = sub.quoted ? what.charAt(0).toUpperCase() + what.slice(1) : what.charAt(0).toUpperCase() + what.slice(1);
    const short =
      shortLead + ' ' + be + ' out of scope. ' + hrs + ' of work at this project\'s rate: ' + price +
      '. Change order attached, total becomes ' + total + '. Say go and I start; say later and I hold ' + (sub.plural ? 'them' : 'it') + ' for phase two.';

    const waive =
      'Hi ' + client + ',\n\n' +
      'I will include ' + what + ' this time at no charge, and I have noted ' + (sub.plural ? 'them' : 'it') + ' on the project file as ' + hrs + ' of extra work (' + price + ' at this project\'s rate). So we are clear for the rest of the project: anything outside the agreed scope gets a change order first, and this is the one time I am absorbing it.\n\n' +
      'Nothing else changes. You will have ' + (sub.plural ? 'them' : 'it') + ' with the rest of this round.\n';

    return { warm, firm, short, waive };
  }

  function changeOrder(input) {
    const s = Object.assign({}, DEFAULTS, input || {});
    const c = compute(s);
    const cur = s.currency || '$';
    const client = String(s.client || '').trim() || '—';
    const project = String(s.project || '').trim() || '—';
    const provider = String(s.provider || '').trim() || '—';
    const includes = String(s.includes || '').trim();
    const includesLine = includes ? (/[.!?]$/.test(includes) ? includes : includes + '.') : 'As agreed in the project scope.';
    const payOn = s.payOn === 'invoice' ? 'with the final invoice' : 'on approval of this change order';

    const lines = [];
    lines.push('CHANGE ORDER');
    lines.push('');
    lines.push('Change order no.: ' + String(s.number || '01').trim());
    lines.push('Project: ' + project);
    lines.push('Client: ' + client);
    lines.push('From: ' + provider);
    lines.push('');
    lines.push('1. Original agreement');
    lines.push('   ' + includesLine + ' Fixed fee ' + money(c.fee, cur) + ' for about ' + hoursText(c.hours) + ' of work.');
    lines.push('');
    lines.push('2. Requested change');
    c.requests.filter((r) => r.text || r.billable > 0).forEach((r, i) => {
      lines.push('   ' + (i + 1) + ') ' + (r.text || 'Additional work') + ' — ' + hoursText(r.billable) + (r.rush ? ' (rush)' : '') + ', ' + money(r.amount, cur));
    });
    if (!c.requests.length) lines.push('   —');
    lines.push('');
    lines.push('3. Additional work');
    lines.push('   ' + hoursText(c.extraHours) + ' at ' + money(c.rate, cur) + ' an hour, the rate this project was priced at.');
    lines.push('');
    lines.push('4. Additional fee');
    lines.push('   ' + money(c.extraAmount, cur));
    lines.push('');
    lines.push('5. Revised project total');
    lines.push('   ' + money(c.newTotal, cur) + ' (was ' + money(c.fee, cur) + ')');
    lines.push('');
    lines.push('6. Effect on delivery');
    lines.push('   ' + (toNum(s.timelineDays) > 0 ? 'Adds about ' + Math.round(toNum(s.timelineDays)) + ' working day(s) to the delivery date.' : 'No change to the delivery date.'));
    lines.push('');
    lines.push('7. Payment');
    lines.push('   The additional fee is due ' + payOn + '.');
    lines.push('');
    lines.push('8. Approval');
    lines.push('   Approved, this change order adds item 2 to the agreement and changes the project total to item 5. Nothing else in the original agreement changes.');
    lines.push('');
    lines.push('   Client: ______________________  Signature: ______________  Date: __________');
    lines.push('   Provider: ____________________  Signature: ______________  Date: __________');
    lines.push('');
    return lines.join('\n');
  }

  function csv(rows) {
    const body = (rows || []).map((r) => r.map((cell) => {
      const v = cell === null || cell === undefined ? '' : String(cell);
      return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }).join(',')).join('\r\n');
    return '\ufeff' + body + '\r\n';
  }

  function ledger(state) {
    const s = Object.assign({}, DEFAULTS, state || {});
    const c = compute(s);
    const cur = s.currency || '$';
    const rows = [['project', 'client', 'request', 'hours', 'rush', 'amount', 'project_fee', 'rate']];
    c.requests.filter((r) => r.text || r.billable > 0).forEach((r) => {
      rows.push([
        String(s.project || '').trim(),
        String(s.client || '').trim(),
        r.text,
        r.billable,
        r.rush ? 'yes' : 'no',
        r.amount,
        c.fee,
        Math.round(c.rate * 100) / 100,
      ]);
    });
    return csv(rows);
  }

  // The one number worth repeating out loud in a sales page: what the habit costs a year.
  function summaryLine(input) {
    const s = Object.assign({}, DEFAULTS, input || {});
    const c = compute(s);
    const cur = s.currency || '$';
    if (!c.canPrice) return 'Add the agreed fee, the hours it was priced at, and one request.';
    return hoursText(c.extraHours) + ' unpaid, ' + money(c.extraAmount, cur) + ' at this project\'s rate. Absorb it and you are working at ' +
      money(c.absorbedRate, cur) + ' an hour instead of ' + money(c.rate, cur) + ' (' + pct(c.dropPct) + ' down).';
  }

  root.ExtraCore = {
    DEFAULTS, toNum, clamp, roundHours, roundMoney, baseRate, compute,
    money, hoursText, pct, scripts, changeOrder, csv, ledger, summaryLine, requestSummary, subject,
  };
})(typeof window !== 'undefined' ? window : globalThis);
