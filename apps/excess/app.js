/* ------------------------------------------------------------------
   Excess: page controller. Reads and writes localStorage only; no
   network requests, no analytics, no third-party code.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.ExcessCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var KEY = "excess.v1";
  var TITLES = {
    en: "Excess: is the damage worth claiming, or cheaper to pay yourself?",
    ko: "Excess: 이 손해는 청구하는 게 나을까, 직접 부담하는 게 나을까?"
  };

  function blankState() {
    return {
      lang: "en", type: "auto", currency: "USD",
      items: [],
      excess: "", premium: "", premiumPeriod: "year", limit: "",
      ncd: true, ncdYears: "5", ncdStepBack: "2", ncdProtected: false, atFault: true,
      loadingPct: "30", loadingYears: "3", horizon: "5",
      injury: false, thirdParty: false, totalLoss: false, comprehensive: false,
      details: { name: "", insurer: "", policyNumber: "", incidentDate: C.todayISO(), incidentTime: "", notifyDays: "30", incidentLocation: "", description: "", otherParty: "", policeRef: "" },
      checks: {}, log: [], example: null, letterDirty: false
    };
  }

  var state = blankState();
  var current = null;

  function L(en, ko) { return state.lang === "ko" ? ko : en; }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function money(n) { return C.fmtMoney(n, state.currency); }

  function longDate(iso) {
    if (!iso || C.isoToUTC(iso) === null) return "";
    try {
      var d = new Date(iso + "T00:00:00Z");
      return new Intl.DateTimeFormat(state.lang === "ko" ? "ko-KR" : "en-GB",
        { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
    } catch (e) { return iso; }
  }

  function save() {
    try {
      var copy = JSON.parse(JSON.stringify(state));
      delete copy.letterDirty;
      localStorage.setItem(KEY, JSON.stringify(copy));
    } catch (e) { /* storage may be unavailable */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return false;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object" || !s.type) return false;
      var b = blankState();
      Object.keys(b).forEach(function (k) { if (s[k] !== undefined) b[k] = s[k]; });
      b.details = b.details || {};
      var dd = state.details;
      Object.keys(dd).forEach(function (k) { if (s.details && s.details[k] !== undefined) b.details[k] = s.details[k]; });
      b.lang = s.lang === "ko" ? "ko" : "en";
      b.log = Array.isArray(s.log) ? s.log : [];
      b.checks = (s.checks && typeof s.checks === "object") ? s.checks : {};
      b.letterDirty = false;
      state = b;
      return true;
    } catch (e) { return false; }
  }

  /* ---------- language ---------- */

  function applyLang() {
    document.documentElement.lang = state.lang;
    document.title = TITLES[state.lang];
    $$("[data-en]").forEach(function (el) {
      var v = el.getAttribute("data-" + state.lang);
      if (v !== null && v !== undefined && v !== "") el.textContent = v;
    });
    $$("[data-lang]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-lang") === state.lang ? "true" : "false");
    });
    // re-translate selects whose options carry data-en/data-ko
    $$("option[data-en]").forEach(function (opt) {
      var v = opt.getAttribute("data-" + state.lang);
      if (v) opt.textContent = v;
    });
  }

  /* ---------- form <-> state ---------- */

  var FIELDS = ["currency", "excess", "premium", "premiumPeriod", "limit", "ncdYears", "ncdStepBack", "loadingPct", "loadingYears", "horizon"];

  function readForm() {
    FIELDS.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) state[id] = el.value;
    });
    state.ncd = $("#ncd").checked;
    state.ncdProtected = $("#ncdProtected").checked;
    state.atFault = $("#atFault").checked;
    state.injury = $("#flagInjury").checked;
    state.thirdParty = $("#flagThirdParty").checked;
    state.totalLoss = $("#flagTotalLoss").checked;
    state.comprehensive = $("#flagComprehensive").checked;
    var d = state.details;
    d.name = $("#dName").value;
    d.insurer = $("#dInsurer").value;
    d.policyNumber = $("#dPolicy").value;
    d.incidentDate = $("#dDate").value;
    d.incidentTime = $("#dTime").value;
    d.notifyDays = $("#dNotifyDays").value;
    d.incidentLocation = $("#dLocation").value;
    d.description = $("#dDescription").value;
    d.otherParty = $("#dOther").value;
    d.policeRef = $("#dRef").value;
    // items
    $$(".rowEdit").forEach(function (row, i) {
      if (!state.items[i]) return;
      state.items[i].label = $(".rowLabel", row).value;
      state.items[i].cost = $(".rowCost", row).value;
      state.items[i].covered = $(".rowCov", row).checked;
    });
  }

  function writeForm() {
    var t = C.typeById(state.type);
    FIELDS.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = state[id] === null || state[id] === undefined ? "" : state[id];
    });
    $("#ncd").checked = !!state.ncd;
    $("#ncdProtected").checked = !!state.ncdProtected;
    $("#atFault").checked = state.atFault !== false;
    $("#flagInjury").checked = !!state.injury;
    $("#flagThirdParty").checked = !!state.thirdParty;
    $("#flagTotalLoss").checked = !!state.totalLoss;
    $("#flagComprehensive").checked = !!state.comprehensive;
    var d = state.details;
    $("#dName").value = d.name || "";
    $("#dInsurer").value = d.insurer || "";
    $("#dPolicy").value = d.policyNumber || "";
    $("#dDate").value = d.incidentDate || "";
    $("#dTime").value = d.incidentTime || "";
    $("#dNotifyDays").value = d.notifyDays || "30";
    $("#dLocation").value = d.incidentLocation || "";
    $("#dDescription").value = d.description || "";
    $("#dOther").value = d.otherParty || "";
    $("#dRef").value = d.policeRef || "";
    $$("[data-type]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-type") === state.type ? "true" : "false");
    });
    $$("[data-example]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-example") === state.example ? "true" : "false");
    });
    var ncdRow = $("#ncdField");
    var ncdToggle = $("#ncdToggleField");
    var protectedRow = $("#ncdProtected");
    var isAuto = t.hasNcd;
    if (ncdRow) ncdRow.style.display = isAuto && state.ncd ? "" : "none";
    if (ncdToggle) ncdToggle.style.display = isAuto ? "" : "none";
    if (protectedRow) protectedRow.disabled = !(isAuto && state.ncd);
    renderItems();
    updateTypeCard();
  }

  function renderItems() {
    var host = $("#items");
    host.innerHTML = "";
    state.items.forEach(function (it, i) {
      var row = document.createElement("div");
      row.className = "rowEdit";
      row.innerHTML =
        '<input type="text" class="rowLabel" aria-label="Item" value="' + esc(it.label || "") + '" />' +
        '<input type="text" inputmode="decimal" class="rowCost" aria-label="Cost" value="' + esc(it.cost === undefined ? "" : it.cost) + '" />' +
        '<label class="rowCovered"><input type="checkbox" class="rowCov"' + (it.covered !== false ? " checked" : "") + ' /> <span>' + esc(L("covered", "보상")) + '</span></label>' +
        '<button type="button" class="rowDel" aria-label="Remove">×</button>';
      $(".rowDel", row).addEventListener("click", function () {
        state.items.splice(i, 1);
        state.letterDirty = false;
        writeForm(); render(); save();
      });
      $$("input", row).forEach(function (inp) {
        inp.addEventListener("input", function () {
          state.items[i].label = $(".rowLabel", row).value;
          state.items[i].cost = $(".rowCost", row).value;
          state.items[i].covered = $(".rowCov", row).checked;
          state.letterDirty = false;
          render(); save();
        });
      });
      host.appendChild(row);
    });
    $("#itemsEmpty").hidden = state.items.length > 0;
  }

  /* ---------- input for the engine ---------- */

  function buildInput(src) {
    src = src || state;
    var items = (src.items || []).map(function (it) {
      return { label: it.label || "", cost: it.cost, covered: it.covered !== false };
    });
    return {
      type: src.type, currency: src.currency, items: items,
      excess: src.excess, premium: src.premium, premiumPeriod: src.premiumPeriod,
      limit: src.limit, ncd: src.ncd, ncdYears: src.ncdYears, ncdStepBack: src.ncdStepBack,
      ncdProtected: src.ncdProtected, atFault: src.atFault,
      loadingPct: src.loadingPct, loadingYears: src.loadingYears, horizon: src.horizon,
      injury: src.injury, thirdParty: src.thirdParty, totalLoss: src.totalLoss, comprehensive: src.comprehensive,
      today: (src.details && src.details.incidentDate) || C.todayISO()
    };
  }

  /* ---------- type grid ---------- */

  function renderTypeGrid() {
    var host = $("#typeGrid");
    host.innerHTML = "";
    C.TYPES.forEach(function (t) {
      var card = document.createElement("div");
      card.className = "typeCard";
      card.setAttribute("data-card", t.id);
      var meta = L(
        "loading " + t.defaultLoading + "% for " + t.defaultLoadingYears + " yr",
        "할증 " + t.defaultLoading + "% · " + t.defaultLoadingYears + "년"
      );
      if (t.hasNcd) meta = L("bonus steps back " + t.defaultStepBack + " yr · loading " + t.defaultLoading + "%", "할인 " + t.defaultStepBack + "년 감소 · 할증 " + t.defaultLoading + "%");
      card.innerHTML =
        '<div class="typeCard__top"><h3>' + esc(L(t.en, t.ko)) + '</h3><span class="meta">' + esc(meta) + '</span></div>' +
        '<p>' + esc(L(t.trap.en, t.trap.ko)) + '</p>' +
        '<span class="src">' + esc(t.source) + '</span>' +
        '<button type="button" class="btn btn--small" data-settype="' + t.id + '">' + esc(L("Use this type", "이 종류로 계산")) + '</button>';
      $("button", card).addEventListener("click", function () {
        applyType(t.id, true);
        document.getElementById("desk").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      host.appendChild(card);
    });
    updateTypeCard();
  }

  function updateTypeCard() {
    $$("[data-card]").forEach(function (c) {
      c.classList.toggle("on", c.getAttribute("data-card") === state.type);
    });
    var t = C.typeById(state.type);
    var hint = $("#ncdHint");
    if (hint) {
      hint.textContent = L(
        "At " + state.ncdYears + " yr the bonus is " + C.ncdDiscount(state.ncdYears) + "%. One fault claim drops it to " + C.ncdAfterClaim(state.ncdYears, state.ncdStepBack) + " yr (" + C.ncdDiscount(C.ncdAfterClaim(state.ncdYears, state.ncdStepBack)) + "%).",
        state.ncdYears + "년이면 할인 " + C.ncdDiscount(state.ncdYears) + "%입니다. 과실 청구 한 번에 " + C.ncdAfterClaim(state.ncdYears, state.ncdStepBack) + "년(" + C.ncdDiscount(C.ncdAfterClaim(state.ncdYears, state.ncdStepBack)) + "%)으로 줄어듭니다."
      );
    }
    $$("[data-settype]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-settype") === state.type ? "true" : "false");
    });
    void t;
  }

  function applyType(id, useDefaults) {
    var t = C.typeById(id);
    state.type = t.id;
    state.example = null;
    if (useDefaults) {
      state.loadingPct = String(t.defaultLoading);
      state.loadingYears = String(t.defaultLoadingYears);
      state.horizon = String(t.defaultHorizon);
      state.excess = String(t.defaultExcess);
      state.premium = String(t.defaultPremium);
      state.premiumPeriod = t.premiumMonthly ? "month" : "year";
      state.ncd = !!t.hasNcd;
      state.ncdYears = String(t.defaultNcdYears);
      state.ncdStepBack = String(t.defaultStepBack);
      state.ncdProtected = false;
      state.atFault = true;
      state.injury = false; state.thirdParty = false; state.totalLoss = false; state.comprehensive = false;
      state.letterDirty = false;
    }
    writeForm(); render(); save();
  }

  /* ---------- examples ---------- */

  function loadExample(id) {
    var list = C.examples(state.lang, C.todayISO());
    var ex = list.filter(function (e) { return e.id === id; })[0] || list[0];
    var inp = ex.input;
    state.type = inp.type;
    state.currency = inp.currency;
    state.items = inp.items.map(function (it) { return { label: it.label, cost: String(it.cost), covered: it.covered !== false }; });
    state.excess = String(inp.excess);
    state.premium = String(inp.premium);
    state.premiumPeriod = inp.premiumPeriod || "year";
    state.limit = "";
    state.ncd = inp.ncd !== false;
    state.ncdYears = String(inp.ncdYears === undefined ? 0 : inp.ncdYears);
    state.ncdStepBack = String(inp.ncdStepBack === undefined ? 2 : inp.ncdStepBack);
    state.ncdProtected = !!inp.ncdProtected;
    state.atFault = inp.atFault !== false;
    state.loadingPct = String(inp.loadingPct);
    state.loadingYears = String(inp.loadingYears);
    state.horizon = String(inp.horizon);
    state.injury = false; state.thirdParty = false; state.totalLoss = false; state.comprehensive = false;
    state.details.incidentDate = C.todayISO();
    state.example = id;
    state.letterDirty = false;
    writeForm(); render(); save();
  }

  /* ---------- verdict ---------- */

  var TIER_LABEL = {
    absorb: ["Pay it yourself", "직접 부담"],
    line: ["On the line", "손익분기 부근"],
    claim: ["File the claim", "청구하기"],
    "claim-anyway": ["Claim anyway", "무조건 청구"],
    "below-excess": ["Below the excess", "자기부담금 이하"],
    "no-cover": ["Not covered", "보상 대상 없음"]
  };

  function tierFor(v) {
    if (v === "claim-anyway") return "override";
    if (v === "claim") return "claim";
    if (v === "line") return "line";
    return "absorb";
  }

  function verdictSentence(r) {
    if (r.verdict === "absorb") {
      return L(
        "The payout of " + money(r.payout) + " would be eaten by " + money(r.totalExtra) + " in extra premiums over " + r.horizon + " years. Pay the " + money(r.loss) + " yourself and keep the bonus.",
        "지급받을 " + money(r.payout) + "은 " + r.horizon + "년 동안 더 내는 보험료 " + money(r.totalExtra) + "에 먹힙니다. " + money(r.loss) + "을 직접 부담하고 할인을 지키세요."
      );
    }
    if (r.verdict === "claim") {
      return L(
        "The payout of " + money(r.payout) + " beats the " + money(r.totalExtra) + " the claim adds to your premiums. Claim, and send the pack.",
        "지급받을 " + money(r.payout) + "이 청구로 늘어나는 보험료 " + money(r.totalExtra) + "보다 큽니다. 청구하고 준비물을 보내세요."
      );
    }
    if (r.verdict === "line") {
      return L(
        "The two totals are within 5%. If the fault or the paperwork is unclear, paying it yourself is the safer side.",
        "두 총비용이 5% 안에서 갈립니다. 과실이나 서류가 불분명하면 직접 부담하는 쪽이 안전합니다."
      );
    }
    if (r.verdict === "claim-anyway") {
      return L(
        "Injury, third-party damage or a total loss is not an absorb decision. Notify the insurer and let it handle liability, whatever the maths says.",
        "부상, 제3자 피해, 전손은 직접 부담으로 정할 일이 아닙니다. 계산과 관계없이 보험사에 알리고 책임 처리를 맡기세요."
      );
    }
    if (r.verdict === "below-excess") {
      return L(
        "The covered loss is at or below your excess of " + money(r.excess) + ", so the insurer pays nothing. Pay it yourself.",
        "보상 대상 손해가 자기부담금 " + money(r.excess) + " 이하라 보험사가 지급할 금액이 없습니다. 직접 부담하세요."
      );
    }
    return L("Nothing in the loss lines is covered by this policy.", "손해 항목 중 이 보험이 보상하는 항목이 없습니다.");
  }

  function render() {
    var input = buildInput();
    var r = C.assess(input);
    current = r;

    var empty = $("#verdictEmpty"), body = $("#verdictBody");
    if (r.loss <= 0) {
      empty.hidden = false; body.hidden = true;
    } else {
      empty.hidden = true; body.hidden = false;
      var t = C.typeById(r.type);
      var label = TIER_LABEL[r.verdict] || TIER_LABEL["no-cover"];
      $("#verdictName").textContent = L(t.en, t.ko) + " · " + (r.ncdStillSteps ? L(r.ncdYears + " yr bonus", "무사고 " + r.ncdYears + "년") : r.currency);
      var tier = $("#verdictTier");
      tier.textContent = L(label[0], label[1]);
      tier.setAttribute("data-tier", tierFor(r.verdict));
      if (r.eligible) {
        $("#verdictNumber").innerHTML = esc(money(r.breakEven)) + '<small>' + esc(L("break-even damage", "손익분기 손해액")) + '</small>';
      } else {
        $("#verdictNumber").innerHTML = esc(money(r.loss)) + '<small>' + esc(L("the loss to pay yourself", "직접 부담할 손해")) + '</small>';
      }
      var sub;
      if (!r.eligible) {
        sub = r.coveredLoss <= 0
          ? L("No covered loss in the lines above.", "위 항목에 보상 대상 손해가 없습니다.")
          : L("Covered loss " + money(r.coveredLoss) + " is at or below the excess of " + money(r.excess) + ".", "보상 대상 손해 " + money(r.coveredLoss) + "이 자기부담금 " + money(r.excess) + " 이하입니다.");
      } else if (r.diff > 0) {
        sub = L("Claiming saves " + money(r.diff) + " over " + r.horizon + " years against paying it yourself.", r.horizon + "년 기준으로 청구하면 직접 부담보다 " + money(r.diff) + " 덜 듭니다.");
      } else if (r.diff < 0) {
        sub = L("Claiming costs " + money(-r.diff) + " more over " + r.horizon + " years than paying it yourself.", r.horizon + "년 기준으로 청구하면 직접 부담보다 " + money(-r.diff) + " 더 듭니다.");
      } else {
        sub = L("Both paths cost the same over " + r.horizon + " years.", r.horizon + "년 기준으로 두 경로의 비용이 같습니다.");
      }
      $("#verdictSub").innerHTML = sub;
      $("#verdictSay").textContent = verdictSentence(r);

      var kv = [];
      kv.push([L("Loss", "손해"), money(r.loss)]);
      if (r.uncovered > 0) kv.push([L("Not covered", "보상 제외"), money(r.uncovered)]);
      kv.push([L("Excess", "자기부담금"), money(r.excess)]);
      kv.push([L("Payout if you claim", "청구 시 지급액"), money(r.payout)]);
      kv.push([L("Extra premiums, " + r.horizon + " yr", "추가 보험료 " + r.horizon + "년"), money(r.totalExtra)]);
      if (r.ncdStillSteps) kv.push([L("Lost discount part", "할인 감소분"), money(r.totalNcd)]);
      kv.push([L("Total if you claim", "청구 시 총비용"), "<b>" + esc(money(r.claimTotal)) + "</b>"]);
      kv.push([L("Total if you pay yourself", "직접 부담 시 총비용"), "<b>" + esc(money(r.absorbTotal)) + "</b>"]);
      if (r.maxLoading !== null && r.eligible) {
        kv.push([L("Break-even premium rise", "손익분기 할증률"), (r.maxLoading < 0 ? L("already behind", "이미 불리") : r.maxLoading + "%")]);
      }
      $("#verdictKv").innerHTML = kv.map(function (row) {
        return "<dt>" + esc(row[0]) + "</dt><dd>" + row[1] + "</dd>";
      }).join("");

      var reasons = r.reasons.map(function (x) { return state.lang === "ko" ? x.ko : x.en; });
      if (r.eligible && r.diff !== 0) {
        reasons.unshift(L(
          "Break-even damage is " + money(r.breakEven) + ": below it, paying yourself is cheaper; above it, claiming is.",
          "손익분기 손해액은 " + money(r.breakEven) + "입니다. 그 아래면 직접 부담이, 그 위면 청구가 쌉니다."
        ));
      }
      if (!reasons.length) {
        reasons.push(L("The figures for loading and step-back come from published ranges; type your insurer's numbers for the closest answer.", "할증과 할인 감소 기본값은 공개된 범위입니다. 보험사가 알려 준 숫자를 넣으면 더 가깝습니다."));
      }
      $("#reasonList").innerHTML = reasons.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");
    }

    renderRebuild(r);
    renderPack(r, input);
    renderDeadlines(r);
    save();
  }

  /* ---------- rebuild table ---------- */

  function renderRebuild(r) {
    if (!r || r.loss <= 0 || !r.ladder.length) {
      $("#rebuildMeta").textContent = "";
      $("#rebuildBody").innerHTML = "";
      $("#rebuildSum").innerHTML = "";
      return;
    }
    var t = C.typeById(r.type);
    var meta = L(
      "Base premium " + money(r.basePremium) + " · discount " + r.ncdDiscount + "% now, " + (r.ncdStillSteps ? C.ncdDiscount(r.ncdAfterClaim) + "% after a claim" : "unchanged") + " · loading " + r.effectiveLoadingPct + "% for " + r.effectiveLoadingYears + " yr · " + r.horizon + " years",
      "기본 보험료 " + money(r.basePremium) + " · 지금 할인 " + r.ncdDiscount + "%, 청구 후 " + (r.ncdStillSteps ? C.ncdDiscount(r.ncdAfterClaim) + "%" : "변동 없음") + " · 할증 " + r.effectiveLoadingPct + "% × " + r.effectiveLoadingYears + "년 · " + r.horizon + "년"
    );
    $("#rebuildMeta").textContent = meta;
    $("#rebuildBody").innerHTML = r.ladder.map(function (row) {
      return '<tr><td class="year">' + esc(L("Year ", "해 ") + row.year) +
        '</td><td class="num">' + esc(money(row.noClaimPremium)) +
        '</td><td class="num claimP">' + esc(money(row.claimPremium)) +
        '</td><td class="num extra">+' + esc(money(row.extra)) + "</td></tr>";
    }).join("");
    var chips = [
      [L("loading", "할증"), money(r.totalLoading)],
      [L("lost discount", "할인 감소"), money(r.totalNcd)],
      [L("total extra", "총 추가"), money(r.totalExtra)],
      [L("break-even", "손익분기"), money(r.breakEven)]
    ];
    void t;
    $("#rebuildSum").innerHTML = chips.map(function (c) {
      return '<span class="sumChip"><b>' + esc(c[0]) + "</b>" + esc(c[1]) + "</span>";
    }).join("");
  }

  /* ---------- pack: evidence, questions, letter ---------- */

  function renderPack(r, input) {
    if (!r) return;
    var t = C.typeById(r.type);
    // evidence
    $("#evidenceNote").textContent = L(
      "Checklist for " + t.en.toLowerCase() + " claims. Check an item when you have it; ticks stay on this device.",
      t.ko + " 보험 청구용 체크리스트입니다. 준비한 항목을 체크하세요. 체크 표시는 이 기기에만 남습니다."
    );
    var items = C.evidence(r.type);
    $("#evidenceList").innerHTML = items.map(function (it) {
      var key = r.type + ":" + it.no;
      var checked = state.checks && state.checks[key] ? " checked" : "";
      return '<li><label><input type="checkbox" data-check="' + esc(key) + '"' + checked + ' /><span><b>' +
        (it.no < 10 ? "0" : "") + it.no + '</b>' + esc(L(it.en, it.ko)) + "</span></label></li>";
    }).join("");
    $$("#evidenceList input[data-check]").forEach(function (box) {
      box.addEventListener("change", function () {
        state.checks[box.getAttribute("data-check")] = box.checked;
        save();
      });
    });
    // questions
    $("#questionList").innerHTML = C.adjusterQuestions().map(function (q) {
      return "<li>" + esc(L(q.en, q.ko)) + "</li>";
    }).join("");
    // letter
    var d = state.details || {};
    var details = {
      name: d.name, insurer: d.insurer, policyNumber: d.policyNumber,
      incidentDate: d.incidentDate || C.todayISO(), incidentTime: d.incidentTime,
      incidentLocation: d.incidentLocation, description: d.description,
      otherParty: d.otherParty, policeRef: d.policeRef, notifyDays: d.notifyDays
    };
    $("#letterSubject").textContent = C.letterSubject(details, r, state.lang);
    var box = $("#letterOut");
    if (!state.letterDirty && (document.activeElement !== box || !box.value)) {
      box.value = C.letter(details, r, state.lang);
    }
    $("#letterNote").textContent = L(
      "Built from the desk: dates, loss, payout, excess and the decision. Edit it before you send it; nothing is saved to the letter from this page.",
      "데스크의 날짜, 손해, 지급액, 자기부담금, 결정으로 만들었습니다. 보내기 전에 고쳐 쓰세요. 편지 내용은 이 페이지 밖으로 전송되지 않습니다."
    );
  }

  /* ---------- dates ---------- */

  function deadlineDates(r) {
    var d = state.details || {};
    var base = d.incidentDate || C.todayISO();
    if (C.isoToUTC(base) === null) base = C.todayISO();
    var win = parseInt(d.notifyDays, 10);
    if (!isFinite(win) || win < 1) win = 30;
    return {
      notify: C.addDays(base, win),
      chase: C.addDays(base, Math.min(14, win)),
      decision: C.addDays(base, Math.min(30, Math.max(win, 30)))
    };
  }

  function renderDeadlines(r) {
    var dd = deadlineDates(r);
    var rows = [
      [L("report by", "통지 마감"), dd.notify],
      [L("follow up", "후속 확인"), dd.chase],
      [L("written decision", "결정서 확인"), dd.decision]
    ];
    $("#deadlineRow").innerHTML = rows.map(function (x) {
      return '<span class="deadlineChip"><b>' + esc(x[0]) + "</b>" + esc(longDate(x[1])) + "</span>";
    }).join("");
  }

  /* ---------- print sheet ---------- */

  function populateSheet() {
    var r = current || C.assess(buildInput());
    var t = C.typeById(r.type);
    var label = TIER_LABEL[r.verdict] || TIER_LABEL["no-cover"];
    $("#sheetTitle").textContent = L("Excess: the claim sheet", "Excess: 청구 시트");
    $("#sheetMeta").textContent = L(
      t.en + " policy · " + r.currency + " · prepared " + longDate(C.todayISO()) + " · excess " + money(r.excess) + " · premium " + money(r.annualPremium) + " a year",
      t.ko + " 보험 · " + r.currency + " · " + longDate(C.todayISO()) + " 작성 · 자기부담금 " + money(r.excess) + " · 연 보험료 " + money(r.annualPremium)
    );
    $("#sheetLead").innerHTML =
      '<div><span>' + esc(L("Verdict", "판정")) + "</span><b>" + esc(L(label[0], label[1])) + "</b></div>" +
      '<div><span>' + esc(L("Break-even damage", "손익분기 손해액")) + "</span><b>" + esc(money(r.breakEven)) + "</b></div>" +
      '<div><span>' + esc(L("Total if you claim", "청구 시 총비용")) + "</span><b>" + esc(money(r.claimTotal)) + "</b></div>";
    $("#sheetLossHead").textContent = L("Loss schedule", "손해 내역");
    $("#sheetLadderHead").textContent = L("The rebuild, year by year", "재건 표, 해마다");
    $("#sheetReasonsHead").textContent = L("What decides it", "판단 근거");
    $("#sheetDatesHead").textContent = L("Dates", "날짜");
    $("#sheetLetterHead").textContent = L("Letter subject", "통지서 제목");
    $("#sheetLoss").innerHTML =
      "<thead><tr><th>" + esc(L("item", "항목")) + '</th><th class="num">' + esc(L("cost", "금액")) + "</th></tr></thead><tbody>" +
      r.items.map(function (it) {
        return "<tr><td>" + esc(it.label) + (it.covered ? "" : " *") + '</td><td class="num">' + esc(money(it.cost)) + "</td></tr>";
      }).join("") +
      '<tr><td><b>' + esc(L("total loss", "총 손해")) + '</b></td><td class="num"><b>' + esc(money(r.loss)) + "</b></td></tr>" +
      '<tr><td>' + esc(L("excess", "자기부담금")) + '</td><td class="num">' + esc(money(r.excess)) + "</td></tr>" +
      '<tr><td>' + esc(L("payout if claimed", "청구 시 지급액")) + '</td><td class="num">' + esc(money(r.payout)) + "</td></tr></tbody>";
    $("#sheetLadder").innerHTML =
      "<thead><tr><th>" + esc(L("year", "해")) + '</th><th class="num">' + esc(L("no claim", "청구 안 함")) + '</th><th class="num">' + esc(L("claim", "청구함")) + '</th><th class="num">' + esc(L("extra", "차이")) + "</th></tr></thead><tbody>" +
      r.ladder.map(function (row) {
        return '<tr><td>' + row.year + '</td><td class="num">' + esc(money(row.noClaimPremium)) + '</td><td class="num">' + esc(money(row.claimPremium)) + '</td><td class="num">+' + esc(money(row.extra)) + "</td></tr>";
      }).join("") +
      '<tr><td><b>' + esc(L("total extra", "총 추가")) + '</b></td><td></td><td></td><td class="num"><b>' + esc(money(r.totalExtra)) + "</b></td></tr></tbody>";
    var reasons = r.reasons.map(function (x) { return esc(state.lang === "ko" ? x.ko : x.en); });
    if (!reasons.length) reasons.push(esc(L("Type the figures from your policy schedule for the closest answer.", "보험 증권의 숫자를 넣으면 더 가깝습니다.")));
    $("#sheetReasons").innerHTML = reasons.map(function (x) { return "<li>" + x + "</li>"; }).join("");
    var dd = deadlineDates(r);
    $("#sheetDates").textContent = L("report by ", "통지 마감 ") + longDate(dd.notify) + " · " + L("follow up ", "후속 확인 ") + longDate(dd.chase) + " · " + L("written decision ", "결정서 확인 ") + longDate(dd.decision);
    var d = state.details || {};
    $("#sheetSubject").textContent = C.letterSubject({
      policyNumber: d.policyNumber, incidentDate: d.incidentDate || C.todayISO()
    }, r, state.lang);
    $("#sheetFoot").textContent = L(
      "Excess is a decision aid, not a quote or advice. Figures are scenarios on the numbers entered; your policy wording and the insurer decide what is paid.",
      "Excess는 결정을 돕는 도구이며 견적이나 자문이 아닙니다. 숫자는 입력값으로 만든 시나리오이고, 지급은 약관과 보험사가 정합니다."
    );
    $("#sheetWarn").textContent = L(
      "Report the incident even if you do not claim. * item is not covered.",
      "청구하지 않아도 사고를 통지하세요. * 표시는 보상 제외 항목입니다."
    );
  }

  function printSheet() {
    populateSheet();
    if (typeof window.print === "function") window.print();
  }

  /* ---------- claim log ---------- */

  function verdictLabel(v) {
    var l = TIER_LABEL[v] || TIER_LABEL["no-cover"];
    return L(l[0], l[1]);
  }

  function renderLog() {
    var host = $("#logList");
    host.innerHTML = "";
    var log = state.log || [];
    $("#logEmpty").hidden = log.length > 0;
    log.forEach(function (entry, i) {
      var li = document.createElement("li");
      li.className = "logRow";
      var t = C.typeById(entry.type);
      var loss = C.fmtMoney(entry.loss, entry.currency);
      var be = C.fmtMoney(entry.breakEven, entry.currency);
      li.innerHTML =
        '<div class="who">' + esc(L(t.en, t.ko)) + " · " + esc(longDate(entry.at)) + "<span>" + esc(L("loss ", "손해 ") + loss + " · " + L("break-even ", "손익분기 ") + be) + "</span></div>" +
        '<span class="score">' + esc(C.fmtMoney(entry.diff, entry.currency).replace("-", "")) + "</span>" +
        '<span class="tier" data-tier="' + esc(tierFor(entry.verdict)) + '">' + esc(verdictLabel(entry.verdict)) + "</span>" +
        '<button type="button" class="btn btn--small" data-open="' + i + '">' + esc(L("Open", "열기")) + "</button>" +
        '<button type="button" class="logDel" data-del="' + i + '" aria-label="Remove">×</button>';
      $("[data-open]", li).addEventListener("click", function () { openLogEntry(i); });
      $("[data-del]", li).addEventListener("click", function () {
        state.log.splice(i, 1);
        renderLog(); save();
      });
      host.appendChild(li);
    });
  }

  function saveLog() {
    var r = current || C.assess(buildInput());
    if (r.loss <= 0) return;
    var entry = {
      id: "c" + Date.now(),
      at: C.todayISO(),
      type: r.type, currency: r.currency,
      loss: r.loss, breakEven: r.breakEven, diff: r.diff, verdict: r.verdict,
      input: buildInput()
    };
    state.log = state.log || [];
    state.log.unshift(entry);
    if (state.log.length > 30) state.log.length = 30;
    renderLog(); save();
    flash($("#saveBtn"), L("Saved", "저장됨"));
  }

  function openLogEntry(i) {
    var entry = state.log[i];
    if (!entry || !entry.input) return;
    var inp = entry.input;
    state.type = inp.type; state.currency = inp.currency;
    state.items = (inp.items || []).map(function (it) { return { label: it.label, cost: String(it.cost), covered: it.covered !== false }; });
    state.excess = String(inp.excess);
    state.premium = String(inp.premium);
    state.premiumPeriod = inp.premiumPeriod || "year";
    state.ncd = inp.ncd !== false;
    state.ncdYears = String(inp.ncdYears);
    state.ncdStepBack = String(inp.ncdStepBack);
    state.ncdProtected = !!inp.ncdProtected;
    state.atFault = inp.atFault !== false;
    state.loadingPct = String(inp.loadingPct);
    state.loadingYears = String(inp.loadingYears);
    state.horizon = String(inp.horizon);
    state.injury = !!inp.injury; state.thirdParty = !!inp.thirdParty;
    state.totalLoss = !!inp.totalLoss; state.comprehensive = !!inp.comprehensive;
    state.example = null;
    state.letterDirty = false;
    writeForm(); render();
    document.getElementById("desk").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------- downloads and clipboard ---------- */

  function flash(btn, text) {
    if (!btn) return;
    if (!btn.getAttribute("data-label")) btn.setAttribute("data-label", btn.innerHTML);
    btn.textContent = text;
    setTimeout(function () {
      btn.innerHTML = btn.getAttribute("data-label");
    }, 1500);
  }

  function download(name, text, type) {
    try {
      var blob = new Blob([text], { type: type });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
    } catch (e) { /* download may be blocked */ }
  }

  function copyLetter(btn) {
    var box = $("#letterOut");
    if (!box) return;
    var text = box.value;
    var done = function () { flash(btn, L("Copied", "복사됨")); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () {
        box.select(); document.execCommand("copy"); done();
      });
    } else {
      box.select();
      try { document.execCommand("copy"); } catch (e) {}
      done();
    }
  }

  function downloadIcs() {
    var r = current || C.assess(buildInput());
    var d = state.details || {};
    var text = C.ics(r, d, { lang: state.lang });
    download("excess-dates.ics", text, "text/calendar");
  }

  function downloadCsv() {
    var r = current || C.assess(buildInput());
    download("excess-loss-schedule.csv", C.csv(r, state.lang), "text/csv");
  }

  /* ---------- events ---------- */

  function bind() {
    $$("[data-lang]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var next = btn.getAttribute("data-lang") === "ko" ? "ko" : "en";
        if (next === state.lang) return;
        state.lang = next;
        applyLang();
        renderTypeGrid();
        if (state.example) loadExample(state.example);
        else { writeForm(); render(); }
        renderLog(); save();
      });
    });

    $$("[data-type]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyType(btn.getAttribute("data-type"), true);
      });
    });

    $$("[data-example]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        loadExample(btn.getAttribute("data-example"));
      });
    });

    FIELDS.forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", function () {
        readForm(); state.example = null; state.letterDirty = false;
        writeForm(); render();
      });
      el.addEventListener("change", function () {
        readForm(); state.example = null; state.letterDirty = false;
        writeForm(); render();
      });
    });

    ["ncd", "ncdProtected", "atFault", "flagInjury", "flagThirdParty", "flagTotalLoss", "flagComprehensive"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () {
        readForm(); state.example = null; state.letterDirty = false;
        writeForm(); render();
      });
    });

    ["dName", "dInsurer", "dPolicy", "dDate", "dTime", "dNotifyDays", "dLocation", "dDescription", "dOther", "dRef"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", function () {
        readForm(); state.letterDirty = false;
        render();
      });
    });

    $("#addItem").addEventListener("click", function () {
      state.items.push({ label: "", cost: "", covered: true });
      state.letterDirty = false;
      writeForm(); render(); save();
      var rows = $$(".rowEdit .rowLabel");
      if (rows.length) rows[rows.length - 1].focus();
    });

    $("#clearBtn").addEventListener("click", function () {
      var lang = state.lang, log = state.log, checks = state.checks;
      state = blankState();
      state.lang = lang; state.log = log || []; state.checks = checks || {};
      state.items = [{ label: "", cost: "", covered: true }];
      writeForm(); render(); renderLog(); save();
    });

    $("#printBtn").addEventListener("click", printSheet);

    $("#saveBtn").addEventListener("click", saveLog);
    $("#copyLetterBtn").addEventListener("click", function () { copyLetter(this); });
    $("#copyLetterBtn2").addEventListener("click", function () { copyLetter(this); });
    $("#regenBtn").addEventListener("click", function () {
      state.letterDirty = false;
      render();
      flash(this, L("Rebuilt", "다시 만듦"));
    });
    $("#icsBtn").addEventListener("click", downloadIcs);
    $("#csvBtn").addEventListener("click", downloadCsv);

    $("#letterOut").addEventListener("input", function () {
      state.letterDirty = true;
    });
  }

  /* ---------- boot ---------- */

  function boot() {
    var restored = load();
    if (!restored) {
      state = blankState();
      state.lang = "en";
    }
    writeForm();
    applyLang();
    renderTypeGrid();
    if (!restored || (state.items || []).length === 0) {
      loadExample("dent");
    } else {
      render();
    }
    renderLog();
    bind();
    applyLang();
    renderTypeGrid();
    writeForm();
    render();
    renderLog();
    if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    }
  }

  window.ExcessApp = {
    state: function () { return state; },
    current: function () { return current; },
    buildInput: buildInput,
    render: render,
    renderPrint: populateSheet,
    loadExample: loadExample,
    applyType: applyType
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
