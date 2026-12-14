/* Mend — 엔진. 계산만 한다(DOM 없음). test/run.html이 이 파일만 불러 간다.
 *
 * 기산 규칙 (소비자기본법 시행령 [별표 1] 4. / 고시 [별표 Ⅲ] 주석)
 *   품질보증기간  : 구입일(인도일)부터. 구입일을 모르면 제조일 + 3개월부터.
 *   핵심부품 기간 : 구입일부터.
 *   부품보유기간  : 제조일부터. 연·월만 있으면 그 연·월의 말일이 제조일.
 *   제조사 보증서가 더 길면 그 기간이 우선.
 */
(function (root) {
  'use strict';

  const MS_DAY = 86400000;

  // ── 날짜 ────────────────────────────────────────────────
  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function parseISO(s) {
    if (typeof s !== 'string') return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt;
  }

  function toISO(dt) {
    return dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
  }

  function daysInMonth(y, mo) { return new Date(Date.UTC(y, mo, 0)).getUTCDate(); }

  // 달력 기준으로 N개월 뒤. 그 달에 같은 날이 없으면 말일(민법 제160조③).
  function addMonths(iso, n) {
    const dt = parseISO(iso);
    if (!dt) return null;
    const total = dt.getUTCFullYear() * 12 + dt.getUTCMonth() + n;
    const y = Math.floor(total / 12);
    const mo = total % 12; // 0-based
    const day = Math.min(dt.getUTCDate(), daysInMonth(y, mo + 1));
    return toISO(new Date(Date.UTC(y, mo, day)));
  }

  function addYears(iso, years) { return addMonths(iso, Math.round(years * 12)); }

  function diffDays(fromISO, toISO) {
    const a = parseISO(fromISO), b = parseISO(toISO);
    if (!a || !b) return null;
    return Math.round((b - a) / MS_DAY);
  }

  function monthsBetween(fromISO, toISO) {
    const a = parseISO(fromISO), b = parseISO(toISO);
    if (!a || !b) return null;
    let m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    if (b.getUTCDate() < a.getUTCDate()) m -= 1;
    return m;
  }

  // 제조 연·월 → 제조일(그 달 말일). 연도만 있으면 그 해 12월 31일.
  function manufactureDate(year, month) {
    if (!year) return null;
    const y = +year;
    if (!(y >= 1950 && y <= 2100)) return null;
    const mo = month ? +month : 12;
    if (!(mo >= 1 && mo <= 12)) return null;
    return y + '-' + pad(mo) + '-' + pad(daysInMonth(y, mo));
  }

  // ── 기간 판정 ───────────────────────────────────────────
  function periodEnd(startISO, years) {
    if (!startISO || !(years > 0)) return null;
    // 연 단위 기간의 마지막 날 — 기산일의 전날까지가 기간(민법 제160조②).
    const end = addYears(startISO, years);
    return end ? addMonths(end, 0) : null;
  }

  function leftDays(endISO, todayISO) {
    const d = diffDays(todayISO, endISO);
    return d === null ? null : d;
  }

  function assess(input, products, todayDefault) {
    const today = input.todayISO || todayDefault || toISO(new Date());
    const p = products[input.productId] || products.other;
    const out = { product: p, todayISO: today, warnings: [], claims: [], periods: {} };

    // 구입일 — 없으면 제조일 + 3개월
    let purchase = input.purchaseISO || null;
    let purchaseBasis = 'purchase';
    const made = manufactureDate(input.madeYear, input.madeMonth);
    if (!purchase && made) {
      purchase = addMonths(made, 3);
      purchaseBasis = 'manufacture+3m';
    }
    if (purchase && diffDays(purchase, today) < 0) {
      out.warnings.push('warn.futurePurchase');
    }
    if (!purchase) {
      out.warnings.push('warn.noDate');
      return out;
    }

    const warrantyYears = input.warrantyOverrideYears > 0 ? +input.warrantyOverrideYears : p.w;
    const warrantyOverridden = input.warrantyOverrideYears > 0 && +input.warrantyOverrideYears !== p.w;
    const partsYears = p.p;
    const partsStart = made || purchase;
    const partsBasis = made ? 'manufacture' : 'purchase';

    const wEnd = periodEnd(purchase, warrantyYears);
    const pEnd = periodEnd(partsStart, partsYears);

    const coreYears = input.coreOverrideYears > 0 ? +input.coreOverrideYears
      : (p.core ? p.core.y : null);
    const cEnd = p.core && coreYears ? periodEnd(purchase, coreYears) : null;
    const batteryEnd = p.battery ? periodEnd(purchase, p.battery) : null;

    out.periods = {
      purchase, purchaseBasis,
      manufacture: made, partsBasis,
      warranty: { years: warrantyYears, end: wEnd, left: leftDays(wEnd, today), overridden: warrantyOverridden },
      core: p.core ? { label: p.core.ko, labelEn: p.core.en, years: coreYears, end: cEnd, left: leftDays(cEnd, today), timer: p.core.timer || null } : null,
      battery: p.battery ? { years: p.battery, end: batteryEnd, left: leftDays(batteryEnd, today) } : null,
      parts: { years: partsYears, end: pEnd, left: leftDays(pEnd, today), start: partsStart },
      life: { years: partsYears, end: pEnd },
    };

    if (!made) out.warnings.push('warn.noManufacture');
    if (p.other) out.warnings.push('warn.tableMissing');
    if (p.similar) out.warnings.push('warn.similar');

    const wActive = out.periods.warranty.left !== null && out.periods.warranty.left >= 0;
    const cActive = out.periods.core && out.periods.core.left !== null && out.periods.core.left >= 0;
    const bActive = out.periods.battery && out.periods.battery.left !== null && out.periods.battery.left >= 0;
    out.batteryActive = !!bActive;
    const pActive = out.periods.parts.left !== null && out.periods.parts.left >= 0;

    const ageDays = diffDays(purchase, today);
    const hist = input.history || {};
    const sameRepairs = Math.max(0, +hist.sameDefectRepairs || 0);
    const otherRepairs = Math.max(0, +hist.otherPartRepairs || 0);
    const brokenNow = !!input.brokenNow;
    const part = input.issuePart || 'general';

    const price = input.price > 0 ? +input.price : null;
    const lifeMonths = Math.round(partsYears * 12);
    const usedMonths = Math.max(0, Math.min(lifeMonths, monthsBetween(purchase, today) || 0));

    // 부품보유기간 안인데 부품이 없어 못 고치는 경우 — 정액 감가 후 잔여금 + 구입가 10%
    if (price && pActive && input.noParts) {
      const residual = Math.max(0, Math.round(price * (1 - usedMonths / lifeMonths)));
      const refund = Math.min(price, Math.round(residual + price * 0.1));
      out.claims.push({
        id: 'refundNoParts', level: 'strong', amount: refund,
        residual, usedMonths, lifeMonths,
        cite: ['b3', 'b2'],
      });
    }

    if (brokenNow && !input.noParts) {
      if (ageDays !== null && ageDays <= 10) {
        out.claims.push({ id: 'exchange10', level: 'strong', cite: ['decree', 'b2'] });
      } else if (ageDays !== null && ageDays <= 30) {
        out.claims.push({ id: 'exchange30', level: 'likely', cite: ['decree', 'b2'] });
      }
    }

    if (brokenNow && ((sameRepairs >= 2 && hist.sameNow !== false) || otherRepairs >= 4)) {
      out.claims.push({ id: 'exchangeRepeat', level: 'likely', cite: ['b2'], sameRepairs, otherRepairs });
    }

    // 배터리는 보증기간(1년)보다 짧아 따로 뜨는 경우가 없다 — 화면에서 문구로만 알린다.
    if (wActive) {
      out.claims.push({ id: 'freeWarranty', level: 'strong', cite: ['b3', 'decree'], end: wEnd });
    } else if (cActive && part === 'core') {
      out.claims.push({ id: 'freeCore', level: 'strong', cite: ['b3'], end: cEnd });
    }

    if (!out.claims.length) {
      out.claims.push({ id: 'paid', level: 'check', cite: ['b3'] });
    }

    // 대표 판정 — 교환·환급 > 무상수리 > 유상
    const order = ['refundNoParts', 'exchange10', 'exchangeRepeat', 'exchange30', 'freeWarranty', 'freeCore', 'paid'];
    out.primary = out.claims.slice().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))[0].id;
    out.flags = { wActive, cActive, bActive, pActive, ageDays, sameRepairs, otherRepairs, brokenNow, part };
    out.age = { days: ageDays, months: usedMonths, years: usedMonths / 12, lifeShare: lifeMonths ? usedMonths / lifeMonths : null };
    if (pActive && out.periods.parts.left !== null && out.periods.parts.left <= 365) {
      out.warnings.push('warn.partsSoon');
    }
    return out;
  }

  // ── 수리 vs 교체 ────────────────────────────────────────
  // 같은 돈을 '얼마나 오래 쓰는지'로 나눠 연간 비용으로 비교한다.
  function decide(input, a, todayDefault) {
    const price = input.price > 0 ? +input.price : 0;
    const repairCost = input.repairCost >= 0 ? +input.repairCost : 0;
    const newPrice = input.newPrice >= 0 ? +input.newPrice : 0;
    const salvage = input.salvage >= 0 ? +input.salvage : 0;
    const newLife = input.newLifeYears > 0 ? +input.newLifeYears : (a.periods && a.periods.life ? a.periods.life.years : 5);
    const partsLeft = a.periods && a.periods.parts ? a.periods.parts.left : null;
    const suggestExtra = a.periods && a.periods.life && a.periods.life.left > 0
      ? Math.max(0.5, Math.round((a.periods.life.left / 365.25) * 10) / 10)
      : (partsLeft > 0 ? Math.max(0.5, Math.round((partsLeft / 365.25) * 10) / 10) : 0.5);
    const extraYears = input.extraYears > 0 ? +input.extraYears : suggestExtra;
    const out = { suggestExtra, extraYears, newLife, repairCost, newPrice, salvage, price };

    if (!(newPrice > 0) || !(extraYears > 0)) { out.ready = false; return out; }
    out.ready = true;

    out.repairPerYear = Math.round(repairCost / extraYears);
    out.replacePerYear = Math.round(Math.max(0, newPrice - salvage) / newLife);
    out.breakEvenYears = out.repairPerYear > 0
      ? Math.round((repairCost * newLife / Math.max(1, newPrice - salvage)) * 10) / 10
      : 0;
    const r = out.repairPerYear, q = out.replacePerYear;
    out.better = r === 0 ? 'repair'
      : (r < q * 0.85 ? 'repair' : (r > q * 1.15 ? 'replace' : 'close'));
    out.diffPerYear = Math.abs(r - q);
    out.caveats = [];
    if (partsLeft !== null && partsLeft >= 0 && extraYears * 365.25 > partsLeft) out.caveats.push('caveat.partsSooner');
    if (partsLeft !== null && partsLeft < 0) out.caveats.push('caveat.noParts');
    if (repairCost > 0 && newPrice > 0 && repairCost >= newPrice * 0.6) out.caveats.push('caveat.bigShare');
    if (salvage > 0 && price > 0 && salvage > price) out.caveats.push('caveat.salvageHigh');
    return out;
  }

  // ── 내보내기 ────────────────────────────────────────────
  function icsDate(iso) { return iso.replace(/-/g, ''); }

  function ics(items, labels) {
    const L = labels || {};
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mend//kKk//KO', 'CALSCALE:GREGORIAN',
    ];
    items.forEach((it) => {
      if (!it.date) return;
      const stamp = (it.date).replace(/-/g, '');
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + it.uid + '@mend.kKk');
      lines.push('DTSTAMP:' + icsDate(it.stamp || it.date) + 'T000000Z');
      lines.push('DTSTART;VALUE=DATE:' + stamp);
      lines.push('SUMMARY:' + escapeIcs(it.summary || ''));
      if (it.description) lines.push('DESCRIPTION:' + escapeIcs(it.description));
      lines.push('BEGIN:VALARM', 'TRIGGER:-P7D', 'ACTION:DISPLAY', 'DESCRIPTION:' + escapeIcs(it.summary || ''), 'END:VALARM');
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function escapeIcs(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  function csv(rows) {
    const body = rows.map((r) => r.map((cell) => {
      const s = cell === null || cell === undefined ? '' : String(cell);
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(',')).join('\r\n');
    return '\ufeff' + body + '\r\n';
  }

  root.MendCore = {
    parseISO, toISO, addMonths, addYears, diffDays, monthsBetween, manufactureDate,
    periodEnd, leftDays, assess, decide, ics, csv, escapeIcs,
  };
})(typeof window !== 'undefined' ? window : globalThis);
