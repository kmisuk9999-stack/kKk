/* Baseline — put three quotes on one baseline.
   Pure functions only: no DOM, no storage, no network.
   Everything here is unit-tested in /test/run.html. */
(function (root) {
  'use strict';

  var VAT_RATE = 0.1;

  /* ---------- market presets ---------- */
  var MARKETS = {
    moving: {
      ko: '이사', en: 'Moving',
      items: [
        { key: 'base',      ko: '기본 운송료',        en: 'Base transport fee' },
        { key: 'packing',   ko: '포장·정리',          en: 'Packing and putting back' },
        { key: 'ladderFrom',ko: '출발지 사다리차',    en: 'Ladder truck, origin' },
        { key: 'ladderTo',  ko: '도착지 사다리차',    en: 'Ladder truck, destination' },
        { key: 'elevator',  ko: '엘리베이터 사용료·보양', en: 'Lift fee and protection' },
        { key: 'ac',        ko: '에어컨 탈부착',      en: 'Air conditioner disconnect' },
        { key: 'tv',        ko: '벽걸이 TV 설치',     en: 'Wall-mounted TV' },
        { key: 'furniture', ko: '가구 분해·조립',     en: 'Furniture take-down' },
        { key: 'waste',     ko: '폐가구·폐기물 처리', en: 'Old furniture disposal' },
        { key: 'storage',   ko: '보관이사(창고)',     en: 'Storage days' }
      ],
      questions: [
        { ko: '방문 견적인가요, 전화 견적인가요? 방문 견적이면 짐 목록을 서로 확인한 날짜가 언제인가요?',
          en: 'Was this a visit or a phone quote? If a visit, what date did you both check the inventory?' },
        { ko: '차량 톤수와 대수, 작업 인원이 견적서에 적혀 있나요?',
          en: 'Does the quote state the truck size, number of trucks and crew size?' },
        { ko: '사다리차가 출발지·도착지 두 곳 모두에 포함인가요? 사용이 어려우면 대체 작업비는 얼마인가요?',
          en: 'Is the ladder truck included at both ends? If it cannot be used, what is the alternative cost?' },
        { ko: '이사 당일 금액이 오르는 조건이 있다면 무엇이고, 얼마까지 오를 수 있나요?',
          en: 'What could raise the price on the day, and by how much?' },
        { ko: '화물자동차 운송주선사업 허가와 적재물배상책임보험 가입 여부를 확인할 수 있나요?',
          en: 'Can you confirm your moving business licence and cargo liability insurance?' }
      ]
    },
    clinic: {
      ko: '성형·시술', en: 'Clinic',
      items: [
        { key: 'surgery',    ko: '수술·시술비',        en: 'Procedure fee' },
        { key: 'anesthesia', ko: '마취·수면',          en: 'Anaesthesia / sedation' },
        { key: 'meds',       ko: '약값·압박복·드레싱', en: 'Medicine, garment, dressings' },
        { key: 'aftercare',  ko: '사후관리·경과 관찰', en: 'Aftercare visits' },
        { key: 'revision',   ko: '재수술 시 비용',     en: 'Revision cost' },
        { key: 'stitches',   ko: '실밥 제거·추가 시술', en: 'Stitch removal / extras' },
        { key: 'adjunct',    ko: '추가 시술·보조 요법', en: 'Add-on treatment' }
      ],
      questions: [
        { ko: '상담한 의사가 직접 집도하나요? 수술 당일 다른 의사로 바뀌는 경우가 있나요?',
          en: 'Will the doctor I consulted perform it? Can another doctor take over on the day?' },
        { ko: '재수술이 필요할 때 본인 부담은 얼마이고, 그 기간과 조건은 어떻게 되나요?',
          en: 'If a revision is needed, what do I pay, within what period and on what conditions?' },
        { ko: '마취 방식과 마취과 전문의 참여 여부를 알려 주세요. 마취 비용이 위 금액에 포함인가요?',
          en: 'Which anaesthesia, and is an anaesthesiologist present? Is it inside this price?' },
        { ko: '부작용이 생겼을 때 추가 치료 비용은 누가 부담하나요?',
          en: 'If a complication occurs, who pays for the extra treatment?' },
        { ko: '이 금액이 적용되는 기간(이벤트·할인)과 취소·변경 규정을 알려 주세요.',
          en: 'How long does this price apply, and what are the cancellation and change rules?' }
      ]
    },
    interior: {
      ko: '인테리어·수리', en: 'Interior',
      items: [
        { key: 'demolition', ko: '철거·폐기물',        en: 'Demolition and waste' },
        { key: 'electrical', ko: '전기·조명',          en: 'Electrical and lighting' },
        { key: 'plumbing',   ko: '수전·배관',          en: 'Plumbing and taps' },
        { key: 'tile',       ko: '타일·욕실',          en: 'Tile and bathroom' },
        { key: 'paper',      ko: '도배·장판',          en: 'Wallpaper and flooring' },
        { key: 'carpentry',  ko: '목공·가구',          en: 'Carpentry and built-ins' },
        { key: 'appliance',  ko: '가전 설치',          en: 'Appliance fitting' },
        { key: 'as',         ko: '하자보수(AS)',       en: 'Defect warranty' }
      ],
      questions: [
        { ko: '공정표와 완공 예정일이 문서로 있나요? 지연되면 어떤 조건이 적용되나요?',
          en: 'Is there a written schedule and completion date? What applies if it slips?' },
        { ko: '자재 등급과 브랜드가 견적서에 적혀 있나요? 같은 등급으로 바꿀 수 있나요?',
          en: 'Are material grades and brands stated? Can they be fixed at the same grade?' },
        { ko: '추가 공정이 생기면 어떤 방식으로 견적과 승인을 받나요?',
          en: 'If extra work appears, how is it quoted and approved?' },
        { ko: '하자보수 기간과 범위를 알려 주세요. 보증서를 주시나요?',
          en: 'What is the defect warranty period and scope? Do I get it in writing?' },
        { ko: '인건비와 자재비가 나뉘어 있나요? 부가세 포함 금액인가요?',
          en: 'Are labour and materials split out? Is VAT included?' }
      ]
    }
  };

  var CUSTOM = { ko: '직접 만들기', en: 'Custom', items: [], questions: [] };

  /* ---------- helpers ---------- */
  function num(v) {
    if (v === null || v === undefined || v === '') return 0;
    var n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function hasAmount(v) {
    return v !== null && v !== undefined && v !== '' && isFinite(Number(v));
  }
  function won(n) {
    var v = Math.round(num(n));
    var sign = v < 0 ? '-' : '';
    return sign + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(prefix) {
    return (prefix || 'q') + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  }

  function itemsFor(market) {
    var m = MARKETS[market] || CUSTOM;
    return clone(m.items);
  }

  function newProject(market, title) {
    var m = MARKETS[market] || CUSTOM;
    return {
      id: uid('p'),
      market: MARKETS[market] ? market : 'custom',
      title: title || '',
      items: itemsFor(market),
      quotes: [],
      decision: { quoteId: '', reason: '', deposit: '', balanceDate: '', cancel: '' },
      createdAt: new Date().toISOString()
    };
  }

  function emptyQuote(vendor) {
    return {
      id: uid('v'),
      vendor: vendor || '',
      date: '',
      stated: '',
      vatIncluded: true,
      discount: '',
      discountOn: false,
      discountNote: '',
      validity: '',
      deposit: '',
      memo: '',
      items: {},
      conditions: []
    };
  }

  function setMarket(project, market) {
    var items = itemsFor(market);
    var old = {};
    (project.items || []).forEach(function (it) { old[it.key] = it; });
    project.items = items;
    project.market = MARKETS[market] ? market : 'custom';
    /* keep amounts whose key survives the switch */
    (project.quotes || []).forEach(function (q) {
      var next = {};
      items.forEach(function (it) {
        if (q.items && q.items[it.key]) next[it.key] = q.items[it.key];
      });
      q.items = next;
    });
    return project;
  }

  function addItem(project, label) {
    var key = 'c_' + Math.random().toString(36).slice(2, 7);
    project.items.push({ key: key, ko: label, en: label, custom: true });
    return key;
  }

  function cell(quote, key) {
    var c = quote.items && quote.items[key];
    if (!c) return { status: 'none', amount: null };
    return { status: c.status === 'in' || c.status === 'extra' ? c.status : 'none', amount: c.amount };
  }

  /* ---------- the calculation ---------- */
  function computeQuote(project, quote) {
    var stated = Math.round(num(quote.stated));
    var extras = [];
    var extrasSum = 0;
    var unknownExtras = 0;
    var includedSum = 0;

    (project.items || []).forEach(function (it) {
      var c = cell(quote, it.key);
      if (c.status === 'extra') {
        if (hasAmount(c.amount)) {
          var a = Math.round(num(c.amount));
          extrasSum += a;
          if (a > 0) extras.push({ key: it.key, amount: a });
        } else {
          unknownExtras++;
        }
      } else if (c.status === 'in' && hasAmount(c.amount)) {
        includedSum += Math.round(num(c.amount));
      }
    });

    var vat = quote.vatIncluded === false ? Math.round((stated + extrasSum) * VAT_RATE) : 0;
    var discount = quote.discountOn ? Math.max(0, Math.round(num(quote.discount))) : 0;
    var total = stated + extrasSum + vat - discount;

    var conditions = quote.conditions || [];
    var conditional = 0;
    var conditionalUnknown = 0;
    conditions.forEach(function (c) {
      if (hasAmount(c.amount)) conditional += Math.round(num(c.amount));
      else conditionalUnknown++;
    });

    return {
      stated: stated,
      includedSum: includedSum,
      extrasSum: extrasSum,
      extras: extras,
      unknownExtras: unknownExtras,
      vat: vat,
      discount: discount,
      total: total,
      conditional: conditional,
      conditionalUnknown: conditionalUnknown,
      worst: total + conditional,
      uplift: stated > 0 ? (total - stated) / stated : 0
    };
  }

  /* Item is "missing" in a quote when another quote prices it and this one
     says nothing (or says it is not included). That gap is what turns into
     a request for money on the day. */
  function matrix(project) {
    var items = project.items || [];
    var quotes = project.quotes || [];

    var priced = {};
    items.forEach(function (it) {
      priced[it.key] = quotes.some(function (q) {
        var c = cell(q, it.key);
        return c.status !== 'none' && hasAmount(c.amount) && num(c.amount) > 0;
      });
    });

    var rows = items.map(function (it) {
      var cells = quotes.map(function (q) {
        var c = cell(q, it.key);
        return {
          key: it.key,
          status: c.status,
          amount: hasAmount(c.amount) ? Math.round(num(c.amount)) : null,
          missing: c.status === 'none' && priced[it.key],
          unknown: c.status === 'extra' && !hasAmount(c.amount)
        };
      });
      return {
        item: it,
        cells: cells,
        anyPriced: priced[it.key]
      };
    });

    var perQuote = quotes.map(function (q) {
      var calc = computeQuote(project, q);
      var missing = [];
      var unknown = [];
      rows.forEach(function (r) {
        var c = r.cells[quotes.indexOf(q)];
        if (c.missing) missing.push(r.item.key);
        if (c.unknown) unknown.push(r.item.key);
        /* an item nobody mentions but everyone else prices is the same gap */
        if (c.status === 'none' && !priced[r.item.key]) {
          /* unpriced by everyone: not counted as missing */
        }
      });
      return {
        quoteId: q.id,
        vendor: q.vendor,
        calc: calc,
        missing: missing,
        unknown: unknown,
        riskCount: missing.length + unknown.length
      };
    });

    return { rows: rows, perQuote: perQuote, priced: priced };
  }

  /* Which quote looks cheapest, and which one is cheapest once every line is
     put on the same footing. The gap between the two is the product. */
  function summary(project) {
    var m = matrix(project);
    var list = m.perQuote.filter(function (p) {
      var q = project.quotes.filter(function (x) { return x.id === p.quoteId; })[0];
      return q && num(q.stated) > 0;
    });

    function minBy(arr, pick) {
      var best = null;
      arr.forEach(function (p) {
        if (!best || pick(p) < pick(best)) best = p;
      });
      return best;
    }

    var byStated = list.length ? minBy(list, function (p) { return p.calc.stated; }) : null;
    var byTotal = list.length ? minBy(list, function (p) { return p.calc.total; }) : null;
    var byWorst = list.length ? minBy(list, function (p) { return p.calc.worst; }) : null;
    var maxTotal = list.length ? list.reduce(function (a, b) { return a.calc.total > b.calc.total ? a : b; }) : null;

    var flip = null;
    if (byStated && byTotal && byStated.quoteId !== byTotal.quoteId) {
      flip = {
        lookedCheap: byStated,
        actuallyCheap: byTotal,
        gap: byStated.calc.total - byTotal.calc.total
      };
    }

    return {
      count: project.quotes.length,
      priced: list.length,
      byStated: byStated,
      byTotal: byTotal,
      byWorst: byWorst,
      maxTotal: maxTotal,
      spread: maxTotal && byTotal ? maxTotal.calc.total - byTotal.calc.total : 0,
      flip: flip,
      rows: m.rows,
      perQuote: m.perQuote
    };
  }

  /* ---------- questions ---------- */
  function questions(project) {
    var m = matrix(project);
    var out = [];
    var seen = {};

    function push(o) {
      var k = o.type + '|' + (o.vendor || '') + '|' + (o.key || '') + '|' + o.text.ko;
      if (seen[k]) return;
      seen[k] = 1;
      out.push(o);
    }

    m.perQuote.forEach(function (p) {
      var q = project.quotes.filter(function (x) { return x.id === p.quoteId; })[0];
      if (!q) return;
      p.missing.forEach(function (key) {
        var it = project.items.filter(function (i) { return i.key === key; })[0];
        if (!it) return;
        push({
          type: 'missing', vendor: q.vendor, key: key,
          text: {
            ko: '「' + (q.vendor || '이 업체') + '」 견적에 ' + it.ko + ' 금액이 없습니다. 포함인지, 별도이면 얼마인지 물어보세요.',
            en: 'The quote from "' + (q.vendor || 'this vendor') + '" has no price for ' + it.en + '. Ask whether it is included, and if not, how much.'
          }
        });
      });
      p.unknown.forEach(function (key) {
        var it = project.items.filter(function (i) { return i.key === key; })[0];
        if (!it) return;
        push({
          type: 'unknown', vendor: q.vendor, key: key,
          text: {
            ko: '「' + (q.vendor || '이 업체') + '」의 ' + it.ko + '은(는) "별도"라고만 적혀 있습니다. 금액을 확정해 달라고 하세요.',
            en: '"' + (q.vendor || 'This vendor') + '" lists ' + it.en + ' as extra with no amount. Ask them to fix the number.'
          }
        });
      });
      (q.conditions || []).forEach(function (c, i) {
        push({
          type: 'condition', vendor: q.vendor, key: 'c' + i,
          text: {
            ko: '「' + (q.vendor || '이 업체') + '」의 조건부 금액(' + (c.label || '조건') + ')이 실제로 발생하는 조건과 시점을 확인하세요.',
            en: 'For "' + (q.vendor || 'this vendor') + '", confirm when the conditional amount (' + (c.label || 'condition') + ') actually applies.'
          }
        });
      });
      if (q.validity) {
        push({
          type: 'validity', vendor: q.vendor, key: 'v',
          text: {
            ko: '「' + (q.vendor || '이 업체') + '」 견적 유효기간(' + q.validity + ')이 지나면 금액이 어떻게 바뀌나요?',
            en: 'What happens to "' + (q.vendor || 'this vendor') + '\'s" price after the stated validity (' + q.validity + ')?'
          }
        });
      }
    });

    var preset = (MARKETS[project.market] || CUSTOM).questions || [];
    preset.forEach(function (q, i) {
      push({ type: 'preset', key: 'p' + i, text: { ko: q.ko, en: q.en } });
    });

    return out;
  }

  /* ---------- exports ---------- */
  function csv(project) {
    var quotes = project.quotes || [];
    var rows = [];
    var head = ['항목 / Item'].concat(quotes.map(function (q) { return q.vendor || '(업체)'; }));
    rows.push(head);

    function esc(v) {
      var s = String(v === null || v === undefined ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }

    (project.items || []).forEach(function (it) {
      var line = [it.ko + ' / ' + it.en];
      quotes.forEach(function (q) {
        var c = cell(q, it.key);
        if (c.status === 'none') line.push('');
        else if (!hasAmount(c.amount)) line.push(c.status === 'extra' ? '별도(미정)' : '포함');
        else line.push((c.status === 'extra' ? '별도 ' : '') + num(c.amount));
      });
      rows.push(line);
    });

    var stated = ['표시가 / Stated'].concat(quotes.map(function (q) { return num(q.stated); }));
    var total = ['같은 기준 합계 / Same-basis total'].concat(quotes.map(function (q) { return computeQuote(project, q).total; }));
    var worst = ['조건 발생 시 / If conditions hit'].concat(quotes.map(function (q) { return computeQuote(project, q).worst; }));
    var missing = ['물어볼 항목 수 / Open items'].concat(quotes.map(function (q) {
      var p = matrix(project).perQuote.filter(function (x) { return x.quoteId === q.id; })[0];
      return p ? p.riskCount : 0;
    }));
    rows.push(stated, total, worst, missing);

    return rows.map(function (r) { return r.map(esc).join(','); }).join('\r\n');
  }

  function totalOf(project) {
    var s = summary(project);
    return {
      count: s.count,
      lowStated: s.byStated ? s.byStated.calc.stated : 0,
      lowTotal: s.byTotal ? s.byTotal.calc.total : 0,
      flipGap: s.flip ? s.flip.gap : 0
    };
  }

  function validate(data) {
    if (!data || typeof data !== 'object') return false;
    if (!Array.isArray(data.items) || !Array.isArray(data.quotes)) return false;
    return data.quotes.every(function (q) { return q && typeof q === 'object'; });
  }

  var api = {
    VAT_RATE: VAT_RATE,
    MARKETS: MARKETS,
    CUSTOM: CUSTOM,
    num: num,
    won: won,
    hasAmount: hasAmount,
    itemsFor: itemsFor,
    newProject: newProject,
    emptyQuote: emptyQuote,
    setMarket: setMarket,
    addItem: addItem,
    cell: cell,
    computeQuote: computeQuote,
    matrix: matrix,
    summary: summary,
    questions: questions,
    csv: csv,
    totalOf: totalOf,
    validate: validate,
    uid: uid
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BaselineCore = api;
})(typeof window !== 'undefined' ? window : this);
