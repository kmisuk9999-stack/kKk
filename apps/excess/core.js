/* ------------------------------------------------------------------
   Excess: core engine (original, dependency-free, no network).

   After the damage is done, the insurer pays the repair minus the
   excess. What the claim really costs is the rebuild: the no-claims
   discount steps back, and a loading sits on the next renewals. Excess
   compares paying for the loss yourself against claiming, over the
   years it takes the premium to come back down, and sets the break-even
   damage size. If you claim, it assembles the pack: loss schedule,
   evidence checklist, adjuster questions, notification letter and the
   dates that matter.

   The engine is a rule desk on the numbers the user enters: it does not
   read a policy, contact an insurer, or predict a renewal quote. It
   carries generic defaults from published industry ranges, labelled as
   such, and every one of them can be replaced with the figure printed
   on the user's own policy schedule. Nothing leaves the tab.

   Exported as `ExcessCore` in the browser and as a CommonJS module for
   the test runner in node.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ExcessCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------- the five kinds of policy ---------- */

  var TYPES = [
    {
      id: "auto", order: 0, en: "Auto", ko: "자동차",
      defaultLoading: 30, lowLoading: 20, highLoading: 50,
      defaultLoadingYears: 3, defaultHorizon: 5,
      hasNcd: true, defaultNcdYears: 5, defaultStepBack: 2,
      defaultExcess: 500, defaultPremium: 1200,
      trap: {
        en: "One fault claim usually steps the no-claims discount back two years and adds a loading (often 20 to 50%) for about three years. Comprehensive claims (theft, weather, vandalism, an animal) usually do not raise rates, or only a little.",
        ko: "자기 과실 청구 한 번이면 무사고 할인이 보통 2년 깎이고 3년 정도 할증(흔히 20~50%)이 붙습니다. 도난·날씨·손괴·동물 같은 종합보험 청구는 보통 보험료를 올리지 않거나 조금만 올립니다."
      },
      source: "Selectra 2026; MoneySuperMarket 2025; CarGurus 2025"
    },
    {
      id: "home", order: 1, en: "Home", ko: "주택",
      defaultLoading: 20, lowLoading: 14, highLoading: 26,
      defaultLoadingYears: 5, defaultHorizon: 5,
      hasNcd: false, defaultNcdYears: 0, defaultStepBack: 0,
      defaultExcess: 1000, defaultPremium: 1800,
      trap: {
        en: "A first home claim raised premiums 14 to 26% on average (Insure.com 2026), and a first water claim about 25%. Claims stay on the shared loss history (CLUE) for five to seven years. Many advisers say avoid claims under twice the deductible.",
        ko: "주택 보험 첫 청구는 평균 14~26% 올랐고(Insure.com 2026), 첫 누수 청구는 약 25%였습니다. 청구 기록은 공유 이력(CLUE)에 5~7년 남습니다. 자기부담금의 두 배 아래 청구는 피하라는 조언이 많습니다."
      },
      source: "Insure.com 2026; Rate.com 2025; TDI Texas 2026"
    },
    {
      id: "renters", order: 2, en: "Renters", ko: "임차인",
      defaultLoading: 10, lowLoading: 0, highLoading: 20,
      defaultLoadingYears: 3, defaultHorizon: 3,
      hasNcd: false, defaultNcdYears: 0, defaultStepBack: 0,
      defaultExcess: 250, defaultPremium: 180,
      trap: {
        en: "Renters policies are cheap, so a loading matters less than the excess and the sub-limits. Most claims are under the excess or under a single-item cap (often $100 to $500).",
        ko: "임차인 보험은 보험료가 작아 할증보다 자기부담금과 단일 품목 한도가 더 중요합니다. 대부분의 청구가 자기부담금이나 단일 품목 한도(흔히 $100~$500) 아래에 걸립니다."
      },
      source: "Policy schedules; single-item limits"
    },
    {
      id: "phone", order: 3, en: "Phone", ko: "휴대폰",
      defaultLoading: 0, lowLoading: 0, highLoading: 10,
      defaultLoadingYears: 0, defaultHorizon: 3,
      hasNcd: false, defaultNcdYears: 0, defaultStepBack: 0,
      defaultExcess: 99, defaultPremium: 10, premiumMonthly: true,
      trap: {
        en: "Phone plans do not step a discount down, but the monthly fee is sunk either way: most cost $8 to $17 a month with a $50 to $250 excess, and most allow two or three claims a year. A repair is usually cheaper than the premiums.",
        ko: "휴대폰 보험은 할인이 깎이지는 않지만 월 보험료는 이미 나가는 돈입니다. 보통 월 $8~$17에 자기부담금 $50~$250이고 연간 청구 한도는 2~3회입니다. 보통 수리비가 보험료보다 쌉니다."
      },
      source: "US PIRG 2025; Insurify 2025; Kiplinger 2026"
    },
    {
      id: "travel", order: 4, en: "Travel", ko: "여행",
      defaultLoading: 0, lowLoading: 0, highLoading: 10,
      defaultLoadingYears: 0, defaultHorizon: 3,
      hasNcd: false, defaultNcdYears: 0, defaultStepBack: 0,
      defaultExcess: 75, defaultPremium: 30,
      trap: {
        en: "Travel claims below the excess were the leading reason claims were rejected in 2024 and 2025 (13.5% then 15.9% of rejections). The excess is charged per person, per claim, per section, and a single-trip policy is not renewed.",
        ko: "자기부담금보다 적은 여행 보험 청구는 2024~2025년 거절 사유 1위였습니다(거절의 13.5%에서 15.9%). 자기부담금은 사람별·청구별·섹션별로 붙고, 단건 여행 보험은 갱신되지 않습니다."
      },
      source: "Total Travel Protection 2025; True Traveller 2025; ABI 2024"
    }
  ];

  var CURRENCIES = [
    { code: "USD", symbol: "$", locale: "en-US", en: "US dollar", ko: "미국 달러" },
    { code: "GBP", symbol: "£", locale: "en-GB", en: "British pound", ko: "영국 파운드" },
    { code: "EUR", symbol: "€", locale: "de-DE", en: "Euro", ko: "유로" },
    { code: "CAD", symbol: "C$", locale: "en-CA", en: "Canadian dollar", ko: "캐나다 달러" },
    { code: "AUD", symbol: "A$", locale: "en-AU", en: "Australian dollar", ko: "호주 달러" },
    { code: "KRW", symbol: "₩", locale: "ko-KR", en: "Korean won", ko: "대한민국 원" }
  ];

  /* Typical UK blended no-claims scale (Selectra 2026): discount % by
     consecutive claim-free years. Insurers vary by about 5 points. */
  var NCD_SCALE = [0, 30, 40, 50, 60, 65, 67, 68, 70, 75, 75];
  var NCD_CAP = 9;

  var TYPE_BY_ID = {};
  TYPES.forEach(function (t) { TYPE_BY_ID[t.id] = t; });
  var CUR_BY_CODE = {};
  CURRENCIES.forEach(function (c) { CUR_BY_CODE[c.code] = c; });

  function typeById(id) { return TYPE_BY_ID[id] || TYPE_BY_ID.auto; }
  function currencyById(code) { return CUR_BY_CODE[code] || CUR_BY_CODE.USD; }

  /* ---------- dates ---------- */

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function isoToUTC(s) {
    if (typeof s !== "string") return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt.getTime();
  }

  function utcToISO(t) {
    var d = new Date(t);
    return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
  }

  function addDays(iso, n) {
    var t = isoToUTC(iso);
    if (t === null) return null;
    return utcToISO(t + n * 86400000);
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function num(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === "string") {
      v = v.trim();
      if (v === "") return null;
      if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) v = v.replace(/,/g, "");
      else v = v.replace(/,/g, ".");
    }
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  function round2(x) { return Math.round(x * 100) / 100; }

  /* ---------- no-claims discount ---------- */

  function ncdDiscount(years) {
    var y = Math.max(0, Math.min(NCD_CAP, Math.floor(num(years) || 0)));
    return NCD_SCALE[y];
  }

  function ncdAfterClaim(years, stepBack) {
    var y = Math.max(0, num(years) || 0);
    var s = Math.max(0, num(stepBack) || 0);
    return Math.max(0, y - s);
  }

  /* ---------- money ---------- */

  function fmtMoney(n, code, opts) {
    opts = opts || {};
    if (n === null || n === undefined || !isFinite(n)) return "";
    var c = currencyById(code);
    var cur = c.code === "GBP" ? "GBP" : c.code;
    var frac = opts.decimals;
    if (frac === undefined) frac = c.code === "KRW" ? 0 : (Math.abs(n) < 100 && Math.round(n) !== n ? 2 : 0);
    try {
      return new Intl.NumberFormat(c.locale, {
        style: "currency", currency: cur, minimumFractionDigits: frac, maximumFractionDigits: frac
      }).format(n);
    } catch (e) {
      var r = Number(n).toFixed(frac).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      return c.symbol + r;
    }
  }

  /* ---------- assessment ---------- */

  function cleanItems(items) {
    var out = [];
    (items || []).forEach(function (it, i) {
      if (!it) return;
      var cost = num(it.cost);
      if (cost === null || cost <= 0) return;
      out.push({
        label: String(it.label || "").trim() || ("Item " + (i + 1)),
        cost: cost,
        covered: it.covered !== false
      });
    });
    return out;
  }

  function assess(input) {
    input = input || {};
    var type = typeById(input.type);
    var currency = currencyById(input.currency).code;

    var items = cleanItems(input.items);
    var loss = 0, coveredLoss = 0;
    items.forEach(function (it) {
      loss += it.cost;
      if (it.covered) coveredLoss += it.cost;
    });

    var excess = Math.max(0, num(input.excess) !== null ? num(input.excess) : type.defaultExcess);
    var limitRaw = num(input.limit);
    var limit = (limitRaw !== null && limitRaw > 0) ? limitRaw : null;

    var premiumRaw = num(input.premium);
    var premium = premiumRaw !== null && premiumRaw >= 0 ? premiumRaw : type.defaultPremium;
    var monthly = input.premiumPeriod ? input.premiumPeriod === "month" : !!type.premiumMonthly;
    var annualPremium = monthly ? premium * 12 : premium;

    var hasNcd = !!type.hasNcd && input.ncd !== false;
    var ncdYears = hasNcd ? Math.max(0, Math.min(15, num(input.ncdYears) !== null ? num(input.ncdYears) : type.defaultNcdYears)) : 0;
    var stepBack = hasNcd ? Math.max(0, Math.min(5, num(input.ncdStepBack) !== null ? num(input.ncdStepBack) : type.defaultStepBack)) : 0;
    var ncdProtected = hasNcd && input.ncdProtected === true;

    var atFault = input.atFault !== false;
    var flags = {
      injury: !!input.injury,
      thirdParty: !!input.thirdParty,
      totalLoss: !!input.totalLoss,
      comprehensive: !!input.comprehensive
    };

    var loadingPct = num(input.loadingPct);
    if (loadingPct === null || loadingPct < 0) loadingPct = type.defaultLoading;
    var loadingYears = num(input.loadingYears);
    if (loadingYears === null || loadingYears < 0) loadingYears = type.defaultLoadingYears;
    loadingYears = Math.min(10, Math.round(loadingYears));
    var horizon = num(input.horizon);
    if (horizon === null || horizon < 1) horizon = type.defaultHorizon;
    horizon = Math.max(1, Math.min(10, Math.round(horizon)));

    /* effective terms after the claim-type switches */
    var effLoadingPct = loadingPct;
    var effLoadingYears = loadingYears;
    var effStepBack = stepBack;
    var reasons = [];
    if (!atFault) {
      effLoadingPct = 0; effLoadingYears = 0; effStepBack = 0;
    }
    if (flags.comprehensive) {
      effLoadingPct = Math.min(effLoadingPct, 10);
      effStepBack = 0;
    }
    if (ncdProtected) effStepBack = 0;
    var ncdStillSteps = hasNcd && effStepBack > 0;

    /* what the insurer pays */
    var capBase = limit !== null ? Math.min(coveredLoss, limit) : coveredLoss;
    var payout = Math.max(0, capBase - excess);
    var excessPaid = coveredLoss > 0 ? Math.min(excess, capBase) : 0;
    var uncovered = loss - coveredLoss;
    var eligible = payout > 0 && coveredLoss > 0;

    /* premium paths */
    var base, dCur;
    if (hasNcd) {
      dCur = ncdDiscount(ncdYears);
      base = annualPremium / (1 - dCur / 100);
    } else {
      dCur = 0;
      base = annualPremium;
    }

    var ladder = [];
    var totalExtra = 0, totalLoading = 0, totalNcd = 0, totalNoClaim = 0;
    var afterClaimYears = ncdStillSteps ? ncdAfterClaim(ncdYears, effStepBack) : ncdYears;
    for (var k = 1; k <= horizon; k++) {
      var noClaimPremium, claimPremium;
      if (hasNcd) {
        var ny = ncdYears + k;
        var cy = ncdStillSteps ? Math.min(NCD_CAP, afterClaimYears + (k - 1)) : ny;
        var dNo = ncdDiscount(ny);
        var dCl = ncdDiscount(cy);
        noClaimPremium = base * (1 - dNo / 100);
        var loadMul = (k <= effLoadingYears) ? (1 + effLoadingPct / 100) : 1;
        claimPremium = base * (1 - dCl / 100) * loadMul;
      } else {
        noClaimPremium = annualPremium;
        var loadMul2 = (k <= effLoadingYears) ? (1 + effLoadingPct / 100) : 1;
        claimPremium = annualPremium * loadMul2;
      }
      var extra = Math.max(0, claimPremium - noClaimPremium);
      var loadingPart = (k <= effLoadingYears) ? noClaimPremium * effLoadingPct / 100 : 0;
      var ncdPart = Math.max(0, extra - loadingPart);
      totalExtra += extra;
      totalLoading += loadingPart;
      totalNcd += ncdPart;
      totalNoClaim += noClaimPremium;
      ladder.push({
        year: k,
        noClaimYears: hasNcd ? ncdYears + k : null,
        claimYears: hasNcd ? Math.min(NCD_CAP, cy) : null,
        noClaimDiscount: hasNcd ? ncdDiscount(ncdYears + k) : null,
        claimDiscount: hasNcd ? ncdDiscount(Math.min(NCD_CAP, cy)) : null,
        noClaimPremium: round2(noClaimPremium),
        claimPremium: round2(claimPremium),
        extra: round2(extra),
        loadingPart: round2(loadingPart),
        ncdPart: round2(ncdPart)
      });
    }

    var absorbTotal = loss;
    var claimTotal = eligible ? (loss - payout) + totalExtra : loss;
    var diff = eligible ? absorbTotal - claimTotal : 0; /* positive: claiming leaves more in your pocket */
    var breakEven = eligible ? excess + totalExtra : excess;

    /* the loading at which claiming stops being cheaper: p* = (payout - ncdPart) / S * 100 */
    var sYears = Math.max(0, Math.min(effLoadingYears, horizon));
    var sSum = 0;
    for (var j = 0; j < sYears; j++) sSum += ladder[j].noClaimPremium;
    var maxLoading = null;
    if (eligible && sSum > 0) maxLoading = round2((payout - totalNcd) / sSum * 100);

    /* verdict */
    var verdict;
    if (coveredLoss <= 0) verdict = "no-cover";
    else if (payout <= 0) verdict = "below-excess";
    else if (flags.injury || flags.thirdParty || flags.totalLoss) verdict = "claim-anyway";
    else if (diff > 0 && diff >= Math.max(1, loss * 0.05)) verdict = "claim";
    else if (diff < 0 && -diff >= Math.max(1, loss * 0.05)) verdict = "absorb";
    else verdict = "line";

    var marginPct = loss > 0 ? round2(diff / loss * 100) : 0;

    /* alerts */
    if (!eligible && coveredLoss > 0) {
      reasons.push({
        id: "below-excess",
        en: "The covered loss is at or below the excess, so the insurer would pay nothing." + (uncovered > 0 ? " Uncovered items are yours to pay either way." : ""),
        ko: "보상 대상 손해가 자기부담금 이하라 보험사가 지급할 금액이 없습니다." + (uncovered > 0 ? " 보상되지 않는 항목은 어느 쪽이든 직접 부담합니다." : "")
      });
    }
    if (eligible && excess > 0 && loss < 2 * excess) {
      reasons.push({
        id: "two-excess",
        en: "The loss is under twice your excess. Many advisers suggest paying home and small claims like this yourself: the payout is thin and the claim stays on record.",
        ko: "손해가 자기부담금의 두 배가 되지 않습니다. 주택·소액 청구는 직접 부담하라는 조언이 많습니다. 돌려받는 돈은 적고 청구 기록은 남습니다."
      });
    }
    if (ncdProtected) {
      reasons.push({
        id: "protected",
        en: "Protected no-claims keeps the discount but not the price: a loading can still apply at renewal, and the protection usually covers one or two claims in a set period before it drops.",
        ko: "무사고 할인 보호는 할인율을 지켜 줄 뿐 보험료를 지켜 주지는 않습니다. 갱신 때 할증은 붙을 수 있고, 보통 정해진 기간에 한두 번 청구까지만 보호됩니다."
      });
    }
    if (!atFault && eligible) {
      reasons.push({
        id: "not-at-fault",
        en: "On a not-at-fault claim where your insurer recovers the money, the bonus is usually not touched. Some states and insurers still add a little (up to about 10%) to the next renewal.",
        ko: "상대 과실 청구에서 보험사가 비용을 회수하면 할인은 보통 그대로입니다. 다만 일부 주와 보험사는 다음 갱신에 약간(최대 10% 정도) 올리기도 합니다."
      });
    }
    if (flags.comprehensive) {
      reasons.push({
        id: "comprehensive",
        en: "Comprehensive claims (theft, weather, vandalism, an animal) are usually not loaded the way fault collisions are. The loading here is capped at 10% and the bonus is kept.",
        ko: "도난·날씨·손괴·동물 같은 종합보험 청구는 자기 과실 충돌처럼 할증되지 않는 경우가 많습니다. 여기서는 할증을 10%로 제한하고 할인은 유지했습니다."
      });
    }
    if (flags.injury || flags.thirdParty) {
      reasons.push({
        id: "liability",
        en: "Injury or third-party damage is not an absorb decision: notify the insurer and let it handle the liability, whatever your own excess says.",
        ko: "부상이나 제3자 피해는 직접 부담으로 결정할 일이 아닙니다. 자기부담금이 어떻든 보험사에 알리고 책임 처리를 맡기세요."
      });
    }
    if (flags.totalLoss) {
      reasons.push({
        id: "total-loss",
        en: "A total loss (write-off) is almost always worth claiming unless you have no cover at all.",
        ko: "전손(폐차 수준의 손해)은 보상 자체가 없는 경우가 아니면 청구하는 것이 거의 항상 유리합니다."
      });
    }
    if (type.id === "home" && eligible) {
      reasons.push({
        id: "home-loading",
        en: "A first home claim raised premiums 14 to 26% on average (Insure.com 2026); a water claim about 25%. The record stays on the shared loss history for five to seven years.",
        ko: "주택 보험 첫 청구는 평균 14~26% 올랐고(Insure.com 2026) 누수 청구는 약 25%였습니다. 청구 기록은 공유 이력에 5~7년 남습니다."
      });
    }
    if (type.id === "phone" && eligible) {
      reasons.push({
        id: "phone-trap",
        en: "Most phone plans allow two or three claims a year, and the monthly fee is paid whether you claim or not. Check whether the repair needs approval first.",
        ko: "휴대폰 보험은 보통 연간 2~3회까지 청구할 수 있고, 월 보험료는 청구 여부와 상관없이 나갑니다. 수리 전에 사전 승인이 필요한지 확인하세요."
      });
    }
    if (type.id === "travel" && coveredLoss > 0 && excess > 0 && coveredLoss <= excess) {
      reasons.push({
        id: "travel-excess",
        en: "Claims below the excess were the top rejection reason in travel insurance in 2024 and 2025 (13.5% then 15.9% of rejections).",
        ko: "자기부담금보다 적은 청구는 2024~2025년 여행 보험 거절 사유 1위였습니다(거절의 13.5%에서 15.9%)."
      });
    }
    if (limit !== null && coveredLoss > limit) {
      reasons.push({
        id: "limit",
        en: "Your covered loss is above the policy limit you entered, so the payout is capped at that limit.",
        ko: "보상 대상 손해가 입력한 보험 한도를 넘어 지급액이 그 한도로 제한됩니다."
      });
    }

    return {
      type: type.id,
      currency: currency,
      items: items,
      loss: round2(loss),
      coveredLoss: round2(coveredLoss),
      uncovered: round2(uncovered),
      excess: round2(excess),
      excessPaid: round2(excessPaid),
      limit: limit,
      payout: round2(payout),
      premium: round2(premium),
      premiumPeriod: monthly ? "month" : "year",
      annualPremium: round2(annualPremium),
      basePremium: round2(base),
      ncdYears: ncdYears,
      ncdDiscount: dCur,
      ncdStepBack: stepBack,
      ncdAfterClaim: ncdStillSteps ? afterClaimYears : ncdYears,
      ncdStillSteps: ncdStillSteps,
      ncdProtected: ncdProtected,
      atFault: atFault,
      flags: flags,
      effectiveLoadingPct: effLoadingPct,
      effectiveLoadingYears: effLoadingYears,
      horizon: horizon,
      ladder: ladder,
      totalExtra: round2(totalExtra),
      totalLoading: round2(totalLoading),
      totalNcd: round2(totalNcd),
      absorbTotal: round2(absorbTotal),
      claimTotal: round2(claimTotal),
      diff: round2(diff),
      marginPct: marginPct,
      breakEven: round2(breakEven),
      maxLoading: maxLoading,
      eligible: eligible,
      verdict: verdict,
      reasons: reasons
    };
  }

  /* ---------- evidence checklist ---------- */

  var EVIDENCE = {
    auto: [
      ["Photos of the damage from four sides, plus a close-up with a coin or ruler for scale.", "피해 부위를 네 방향에서, 동전이나 자를 대고 가까이 찍은 사진."],
      ["A photo of the whole vehicle with the number plate visible.", "번호판이 보이는 차량 전체 사진."],
      ["The other driver's name, phone, insurer and policy number (or a note that it was a single-vehicle incident).", "상대 운전자 이름·전화·보험사·증권번호(또는 단독 사고임을 메모)."],
      ["The other vehicle's registration and a photo of its damage.", "상대 차량 번호와 상대 차량 피해 사진."],
      ["Police report or incident reference number, if one was made.", "경찰 신고 접수번호(신고한 경우)."],
      ["Dashcam footage exported today, before it overwrites.", "덮어쓰기 전에 오늘 내보낸 블랙박스 영상."],
      ["Two written repair estimates from independent shops.", "독립 정비소 두 곳의 서면 견적서."],
      ["Your policy schedule showing the excess, no-claims years and whether the bonus is protected.", "자기부담금·무사고 연수·할인 보호 여부가 적힌 보험 증권."],
      ["Witness names and phone numbers.", "목격자 성명과 연락처."],
      ["Photos or records of any injury, reported at once.", "부상 사진·기록(즉시 신고)."],
      ["Everything exchanged with the other side, kept in one folder.", "상대방과 주고받은 모든 연락 내용."],
      ["A short timeline of what happened, in order, with times.", "시간순으로 적은 짧은 사고 경과."]
    ],
    home: [
      ["Photos of the damage wide, mid and close, before anything is moved or thrown away.", "옮기거나 버리기 전에 피해를 전체·중간·근접으로 찍은 사진."],
      ["A photo or video walk-through with narration.", "나레이션을 넣은 사진·영상."],
      ["Receipts or proof of purchase for the damaged items, or a card statement line.", "피해 물품의 영수증·구매 증빙, 또는 카드 명세서 줄."],
      ["Serial and model numbers and purchase dates for appliances and electronics.", "가전·전자제품의 일련번호, 모델명, 구입일."],
      ["A room-by-room list with quantity, age and replacement cost.", "방별 목록(수량, 사용 연수, 교체 비용)."],
      ["The plumber's, electrician's or contractor's written report on the cause.", "누수·전기·시공 업체의 원인 진단서."],
      ["Two or three itemized repair quotes.", "항목별 수리 견적 두세 곳."],
      ["Your policy schedule and endorsements showing the deductible and sub-limits.", "자기부담금과 한도가 적힌 증권과 특약."],
      ["Maintenance and service records for the system involved.", "문제가 된 설비의 점검·정비 기록."],
      ["Police or fire service report number for fire, theft or vandalism.", "화재·도난·손괴의 경찰·소방 접수번호."],
      ["Photos of temporary repairs and receipts for emergency work (tarpaulin, drying, locks).", "임시 조치 사진과 긴급 비용 영수증(방수포, 건조, 잠금장치)."],
      ["Receipts for temporary accommodation or storage.", "임시 숙소·보관 비용 영수증."]
    ],
    renters: [
      ["Photos of the damage wide, mid and close.", "피해 사진(전체·중간·근접)."],
      ["A copy of your lease and the inventory or check-in list.", "임대차 계약서와 입주 물품 목록."],
      ["Receipts or proof of purchase for the damaged items.", "피해 물품 영수증·구매 증빙."],
      ["Serial and model numbers of electronics.", "전자제품 일련번호와 모델명."],
      ["A room-by-room list with quantity, age and replacement cost.", "방별 목록(수량, 사용 연수, 교체 비용)."],
      ["The landlord's or building's notice or report.", "집주인·건물 관리의 통지 또는 보고서."],
      ["Photos showing where the fault lies (building pipe, neighbour's unit, your own).", "책임 소재가 보이는 사진(건물 배관, 옆집, 본인 과실)."],
      ["A police report number for theft or burglary.", "도난·침입의 경찰 접수번호."],
      ["Your policy schedule showing the deductible per claim.", "사고당 자기부담금이 적힌 증권."],
      ["Receipts for a hotel or temporary stay if the unit is unusable.", "거주할 수 없을 때의 숙소 비용 영수증."]
    ],
    phone: [
      ["Photos of the damage from the front, back and edge.", "앞·뒤·옆에서 찍은 피해 사진."],
      ["IMEI or serial number (Settings > About, or on the box).", "IMEI·일련번호(설정 > 정보 또는 박스)."],
      ["Proof of purchase and the purchase date (receipt, carrier bill or email).", "구매 영수증과 구매일(영수증·통신요금서·메일)."],
      ["A written repair quote from a shop or the maker.", "수리점·제조사의 서면 견적서."],
      ["Police report number and tracker details for theft or loss.", "도난·분실의 경찰 접수번호와 기기 위치 추적 기록."],
      ["The plan terms: excess by repair type, yearly claim limit, claim fee.", "약관: 수리 유형별 자기부담금, 연간 청구 한도, 청구 수수료."],
      ["Photos or video showing what still switches on and works.", "전원이 켜지고 어떤 기능이 작동하는지 보이는 사진·영상."],
      ["A note of anything the plan requires before repair (approval first, approved shop).", "수리 전 약관 요구사항(사전 승인, 지정 수리점)."]
    ],
    travel: [
      ["Receipts, invoices and card statements for everything claimed.", "청구하는 모든 지출의 영수증·인보이스·카드 명세서."],
      ["The police, airline, hotel or carrier report for loss, theft or delay.", "분실·도난·지연의 경찰·항공사·호텔·운송사 보고서."],
      ["The property irregularity report (PIR) number for delayed or lost baggage.", "수하물 지연·분실의 PIR 번호."],
      ["Photos of damaged items or baggage.", "피해 물품·수하물 사진."],
      ["Proof of travel dates: tickets, boarding passes, booking confirmation.", "여행 일자 증빙: 항공권, 탑승권, 예약 확인서."],
      ["The carrier's written notice of the delay or cancellation.", "운송사의 서면 지연·취소 통지."],
      ["A note of the excess per person, per claim, per section.", "사람별·청구별·섹션별 자기부담금 메모."],
      ["Medical report and receipts if the claim is medical (call the assistance line first).", "의료 청구라면 소견서와 영수증(먼저 지원 전화)."],
      ["Anything you were asked to sign but did not accept, kept in writing.", "수락하지 않은데 서명을 요구받은 문서."],
      ["A short timeline with times and places.", "시간과 장소를 적은 짧은 경과."]
    ]
  };

  function evidence(typeId) {
    var arr = EVIDENCE[typeById(typeId).id] || EVIDENCE.auto;
    return arr.map(function (p, i) { return { no: i + 1, en: p[0], ko: p[1] }; });
  }

  /* ---------- adjuster questions ---------- */

  var QUESTIONS = [
    ["Is this claim recorded against my policy even if I decide not to go ahead?", "진행하지 않아도 이 청구가 내 증권에 기록되나요?"],
    ["Will this claim step back my no-claims discount, and by how many years?", "이 청구로 무사고 할인이 몇 년 깎이나요?"],
    ["Will a loading apply at my next renewal, and for how many years?", "다음 갱신 때 할증이 붙나요, 몇 년 동안인가요?"],
    ["What is my excess, and is any part of it recoverable if the other side is at fault?", "자기부담금은 얼마이고, 상대 과실이면 돌려받을 수 있나요?"],
    ["Do you settle with a cash payment, an approved repairer, or my chosen shop?", "현금 정산, 지정 정비소, 내가 고른 업체 중 어떻게 정산하나요?"],
    ["What labour rate and which parts are in the estimate?", "견적의 시간당 공임과 사용하는 부품은 무엇인가요?"],
    ["Will you pay for a courtesy car, temporary accommodation or storage, and for how long?", "대차, 임시 숙소, 보관비를 지원하나요, 얼마 동안인가요?"],
    ["If an item is replaced, will you take off for betterment or depreciation?", "물건을 교체하면 새 값 차액이나 감가상각을 빼나요?"],
    ["If the repair exceeds the written estimate, who do I call before work continues?", "수리비가 견적을 넘으면 작업 전에 누구에게 연락하나요?"],
    ["Please put the decision, the figures and the reasons in writing.", "결정과 금액, 이유를 서면으로 보내 주세요."]
  ];

  function adjusterQuestions() {
    return QUESTIONS.map(function (p, i) { return { no: i + 1, en: p[0], ko: p[1] }; });
  }

  /* ---------- the notification letter ---------- */

  function letterSubject(details, res, lang) {
    var d = details || {};
    var ko = lang === "ko";
    var policy = (d.policyNumber || "").trim();
    var date = d.incidentDate || res.today || todayISO();
    var claim = res.verdict === "absorb" || res.verdict === "below-excess" || res.verdict === "no-cover" ? false : true;
    if (ko) {
      return (claim ? "사고 통지 및 보험금 청구" : "보험금 청구 없이 사고 통지") +
        ", 증권 " + (policy || "[증권번호]") + ", " + date;
    }
    return (claim ? "Notification of incident and claim" : "Notification of incident without a claim") +
      ", policy " + (policy || "[policy number]") + ", " + date;
  }

  function letter(details, res, lang) {
    var d = details || {};
    var ko = lang === "ko";
    var cur = res.currency;
    var money = function (n) { return fmtMoney(n, cur); };
    var claim = !(res.verdict === "absorb" || res.verdict === "below-excess" || res.verdict === "no-cover");
    var name = (d.name || "").trim() || (ko ? "[이름]" : "[Your name]");
    var insurer = (d.insurer || "").trim() || (ko ? "[보험사]" : "[Insurer]");
    var policy = (d.policyNumber || "").trim() || (ko ? "[증권번호]" : "[policy number]");
    var date = d.incidentDate || res.today || todayISO();
    var time = (d.incidentTime || "").trim();
    var place = (d.incidentLocation || "").trim() || (ko ? "[장소]" : "[place]");
    var what = (d.description || "").trim() || (ko ? "[무슨 일이 있었는지 한두 문장]" : "[what happened, in one or two sentences]");
    var other = (d.otherParty || "").trim();
    var ref = (d.policeRef || "").trim();
    var lines = [];
    if (ko) {
      lines.push("수신: " + insurer + " 보상팀");
      lines.push("제목: " + letterSubject(d, res, "ko"));
      lines.push("");
      lines.push("안녕하세요. 저는 " + name + "이고, 증권 번호 " + policy + "의 가입자입니다.");
      lines.push("다음 사고를 통지드립니다.");
      lines.push("");
      lines.push("- 일시: " + date + (time ? " " + time : ""));
      lines.push("- 장소: " + place);
      lines.push("- 경과: " + what);
      if (other) lines.push("- 상대방: " + other);
      if (ref) lines.push("- 신고 접수번호: " + ref);
      lines.push("");
      lines.push("손해 내역과 견적:");
      res.items.forEach(function (it) {
        lines.push("- " + it.label + ": " + money(it.cost) + (it.covered ? "" : " (보상 대상 아님)"));
      });
      lines.push("총 손해: " + money(res.loss) + " · 자기부담금: " + money(res.excess));
      lines.push("");
      if (claim) {
        lines.push("이 사고에 대해 청구하겠습니다. 자기부담금 " + money(res.excess) + "을 제외한 " + money(res.payout) + "의 지급을 요청드립니다.");
        lines.push("수리 방식(현금 정산 또는 지정 정비소)과 예상 정산 금액을 서면으로 알려 주세요.");
      } else {
        lines.push("이번에는 보험금을 청구하지 않고 손해를 직접 부담하려 합니다. 다만 약관에 따라 사고를 통지드립니다.");
        lines.push("이 통지가 무사고 할인이나 다음 갱신 보험료에 어떤 영향이 있는지 서면으로 확인해 주세요.");
      }
      lines.push("");
      lines.push("첨부: " + (ko ? "피해 사진, 수리 견적서, 사고 경과 메모" : ""));
      lines.push("");
      lines.push("감사합니다.");
      lines.push(name);
      lines.push(ko ? "연락처: [전화·이메일]" : "");
    } else {
      lines.push("To: " + insurer + " claims team");
      lines.push("Subject: " + letterSubject(d, res, "en"));
      lines.push("");
      lines.push("Dear claims team,");
      lines.push("");
      lines.push("I am " + name + ", the policyholder under policy " + policy + ". I am writing to tell you about an incident.");
      lines.push("");
      lines.push("- Date and time: " + date + (time ? " " + time : ""));
      lines.push("- Location: " + place);
      lines.push("- What happened: " + what);
      if (other) lines.push("- Other party: " + other);
      if (ref) lines.push("- Reference number: " + ref);
      lines.push("");
      lines.push("Loss and estimates:");
      res.items.forEach(function (it) {
        lines.push("- " + it.label + ": " + money(it.cost) + (it.covered ? "" : " (not covered)"));
      });
      lines.push("Total loss: " + money(res.loss) + " · excess: " + money(res.excess));
      lines.push("");
      if (claim) {
        lines.push("I am claiming under my policy and asking for a settlement of " + money(res.payout) + " after my excess of " + money(res.excess) + ".");
        lines.push("Please tell me in writing how you will settle (cash payment or approved repairer) and what the settlement is likely to be.");
      } else {
        lines.push("I am not making a claim on this occasion and will cover the loss myself. I am notifying you of the incident as the policy requires.");
        lines.push("Please confirm in writing whether this notification affects my no-claims discount or my premium at the next renewal.");
      }
      lines.push("");
      lines.push("Attached: photographs of the damage, repair estimates and a short note of what happened.");
      lines.push("");
      lines.push("Yours sincerely,");
      lines.push(name);
      lines.push("Contact: [phone / email]");
    }
    return lines.join("\n");
  }

  /* ---------- calendar ---------- */

  function icsEscape(s) {
    return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }

  function utf8Len(str) {
    var n = 0;
    for (var i = 0; i < str.length; i++) {
      var c = str.codePointAt(i);
      if (c > 0xFFFF) i++;
      n += c <= 0x7F ? 1 : c <= 0x7FF ? 2 : c <= 0xFFFF ? 3 : 4;
    }
    return n;
  }

  function foldLine(line) {
    var out = [], cur = "", curBytes = 0, limit = 73;
    for (var i = 0; i < line.length; i++) {
      var cp = line.codePointAt(i);
      var ch = String.fromCodePoint(cp);
      if (cp > 0xFFFF) i++;
      var b = cp <= 0x7F ? 1 : cp <= 0x7FF ? 2 : cp <= 0xFFFF ? 3 : 4;
      if (curBytes + b > limit) {
        out.push(cur);
        cur = " " + ch;
        curBytes = 1 + b;
      } else {
        cur += ch;
        curBytes += b;
      }
    }
    out.push(cur);
    return out.join("\r\n");
  }

  function compactDate(iso) { return iso.replace(/-/g, ""); }

  function ics(res, details, opts) {
    opts = opts || {};
    details = details || {};
    var lang = opts.lang === "ko" ? "ko" : "en";
    var date = details.incidentDate || res.today || todayISO();
    if (isoToUTC(date) === null) date = todayISO();
    var windowDays = num(details.notifyDays);
    if (windowDays === null || windowDays < 1) windowDays = 30;
    windowDays = Math.round(windowDays);
    var stamp = opts.now || (todayISO().replace(/-/g, "") + "T000000Z");
    var insurer = (details.insurer || "").trim() || (lang === "ko" ? "보험사" : "the insurer");
    var policy = (details.policyNumber || "").trim();
    var L = function (en, ko) { return lang === "ko" ? ko : en; };
    var lines = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "PRODID:-//Excess//Claim desk//" + lang.toUpperCase(),
      "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "X-WR-CALNAME:" + icsEscape(L("Excess claim dates", "Excess 청구 일정")),
      "BEGIN:VTIMEZONE", "TZID:Asia/Seoul", "BEGIN:STANDARD",
      "DTSTART:19700101T000000", "TZOFFSETFROM:+0900", "TZOFFSETTO:+0900",
      "TZNAME:KST", "END:STANDARD", "END:VTIMEZONE"
    ];
    var events = [
      {
        id: "notify", date: addDays(date, windowDays),
        summary: L("Report the incident to " + insurer, insurer + "에 사고 통지"),
        desc: L("Last day inside the notice window you entered (" + windowDays + " days). Report even if you decide not to claim: policies require prompt notice.",
                "입력한 통지 기간(" + windowDays + "일)의 마지막 날입니다. 청구하지 않기로 했어도 통지는 해야 합니다. 약관은 지체 없는 통지를 요구합니다.") +
          (policy ? "\nPolicy: " + policy : "")
      },
      {
        id: "chase", date: addDays(date, Math.min(14, windowDays)),
        summary: L("Ask " + insurer + " for a claim reference", insurer + "에 청구 접수번호 요청"),
        desc: L("Get the claim reference, the name of the handler and the next step in writing.",
                "청구 접수번호, 담당자 이름, 다음 절차를 서면으로 받아 두세요.")
      },
      {
        id: "decision", date: addDays(date, Math.min(30, Math.max(windowDays, 30))),
        summary: L("Check the decision in writing", "결정 내용을 서면으로 확인"),
        desc: L("Ask for the decision, the figures and the reasons in writing. If the repair estimate is disputed, ask what it is based on.",
                "결정과 금액, 이유를 서면으로 요청하세요. 수리 견적이 다르면 근거가 무엇인지 물어보세요.")
      }
    ];
    events.forEach(function (ev) {
      if (!ev.date) return;
      var end = addDays(ev.date, 1);
      lines.push("BEGIN:VEVENT");
      lines.push("UID:excess-" + ev.id + "-" + compactDate(ev.date) + "@kmisuk9999-stack.github.io");
      lines.push("DTSTAMP:" + stamp);
      lines.push("DTSTART;VALUE=DATE:" + compactDate(ev.date));
      lines.push("DTEND;VALUE=DATE:" + compactDate(end));
      lines.push("SUMMARY:" + icsEscape(ev.summary));
      lines.push("DESCRIPTION:" + icsEscape(ev.desc));
      lines.push("END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(foldLine).join("\r\n") + "\r\n";
  }

  /* ---------- CSV ---------- */

  function csvCell(v) {
    var s = v === null || v === undefined ? "" : String(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function csv(res, lang) {
    var ko = lang === "ko";
    var rows = [[ko ? "항목" : "item", ko ? "보상" : "covered", ko ? "금액" : "cost", ko ? "통화" : "currency"]];
    res.items.forEach(function (it) {
      rows.push([it.label, it.covered ? (ko ? "예" : "yes") : (ko ? "아니요" : "no"), String(it.cost), res.currency]);
    });
    rows.push([ko ? "총 손해" : "total loss", "", String(res.loss), res.currency]);
    rows.push([ko ? "보상 대상" : "covered loss", "", String(res.coveredLoss), res.currency]);
    rows.push([ko ? "자기부담금" : "excess", "", String(res.excess), res.currency]);
    rows.push([ko ? "예상 지급액" : "estimated payout", "", String(res.payout), res.currency]);
    return "\ufeff" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n") + "\r\n";
  }

  /* ---------- worked examples ---------- */

  var EXAMPLE_DEFS = [
    {
      id: "dent", name: { en: "Auto dent, UK", ko: "자동차 찌그러짐, 영국" },
      input: {
        type: "auto", currency: "GBP", excess: 250, premium: 560, premiumPeriod: "year",
        ncdYears: 5, ncdStepBack: 2, ncdProtected: false, atFault: true,
        loadingPct: 20, loadingYears: 3, horizon: 5,
        items: [{ label: { en: "Rear bumper dent and paint", ko: "뒤 범퍼 찌그러짐과 도장" }, cost: 450, covered: true }]
      }
    },
    {
      id: "bump", name: { en: "At-fault collision, US", ko: "자기 과실 충돌, 미국" },
      input: {
        type: "auto", currency: "USD", excess: 500, premium: 1500, premiumPeriod: "year",
        ncd: false, ncdYears: 0, ncdStepBack: 2, ncdProtected: false, atFault: true,
        loadingPct: 30, loadingYears: 3, horizon: 5,
        items: [
          { label: { en: "Front bumper", ko: "앞 범퍼" }, cost: 1800, covered: true },
          { label: { en: "Headlight", ko: "헤드라이트" }, cost: 900, covered: true },
          { label: { en: "Rental car, 5 days", ko: "대차 5일" }, cost: 400, covered: true }
        ]
      }
    },
    {
      id: "leak", name: { en: "Home water leak, US", ko: "주택 누수, 미국" },
      input: {
        type: "home", currency: "USD", excess: 1000, premium: 2000, premiumPeriod: "year",
        atFault: true, loadingPct: 20, loadingYears: 5, horizon: 5,
        items: [
          { label: { en: "Emergency plumber", ko: "긴급 배관공" }, cost: 500, covered: true },
          { label: { en: "Drywall repair", ko: "석고보드 보수" }, cost: 900, covered: true },
          { label: { en: "Flooring", ko: "바닥재" }, cost: 1400, covered: true }
        ]
      }
    },
    {
      id: "phone", name: { en: "Phone screen, US", ko: "휴대폰 화면, 미국" },
      input: {
        type: "phone", currency: "USD", excess: 99, premium: 10, premiumPeriod: "month",
        atFault: true, loadingPct: 0, loadingYears: 0, horizon: 3,
        items: [{ label: { en: "Screen replacement", ko: "화면 교체" }, cost: 280, covered: true }]
      }
    },
    {
      id: "bag", name: { en: "Lost baggage, UK", ko: "수하물 분실, 영국" },
      input: {
        type: "travel", currency: "GBP", excess: 75, premium: 30, premiumPeriod: "year",
        atFault: true, loadingPct: 0, loadingYears: 0, horizon: 3,
        items: [
          { label: { en: "Clothes in the bag", ko: "가방 안 의류" }, cost: 400, covered: true },
          { label: { en: "Toiletries", ko: "세면도구" }, cost: 60, covered: true }
        ]
      }
    }
  ];

  function localizeInput(def, lang) {
    var inp = JSON.parse(JSON.stringify(def.input));
    inp.lang = lang;
    inp.today = def.today || todayISO();
    inp.incidentDate = def.incidentDate || inp.today;
    inp.items = inp.items.map(function (it) {
      return { label: it.label[lang], cost: it.cost, covered: it.covered };
    });
    inp.name = def.name[lang];
    return inp;
  }

  function examples(lang, today) {
    lang = lang === "ko" ? "ko" : "en";
    return EXAMPLE_DEFS.map(function (ex) {
      var d = { today: today || todayISO() };
      var copy = { id: ex.id, name: ex.name, input: JSON.parse(JSON.stringify(ex.input)) };
      copy.today = d.today;
      copy.incidentDate = d.today;
      copy.input.lang = lang;
      copy.input.today = d.today;
      copy.input.incidentDate = d.today;
      copy.input.items = copy.input.items.map(function (it) {
        return { label: it.label[lang], cost: it.cost, covered: it.covered };
      });
      return { id: copy.id, name: copy.name[lang], input: copy.input };
    });
  }

  return {
    TYPES: TYPES,
    CURRENCIES: CURRENCIES,
    NCD_SCALE: NCD_SCALE,
    NCD_CAP: NCD_CAP,
    typeById: typeById,
    currencyById: currencyById,
    ncdDiscount: ncdDiscount,
    ncdAfterClaim: ncdAfterClaim,
    fmtMoney: fmtMoney,
    isoToUTC: isoToUTC,
    addDays: addDays,
    todayISO: todayISO,
    round2: round2,
    assess: assess,
    evidence: evidence,
    adjusterQuestions: adjusterQuestions,
    letter: letter,
    letterSubject: letterSubject,
    ics: ics,
    icsEscape: icsEscape,
    utf8Len: utf8Len,
    foldLine: foldLine,
    csv: csv,
    csvCell: csvCell,
    examples: examples
  };
});
