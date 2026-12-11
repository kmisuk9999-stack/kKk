/* Redline — the comparison itself.
 *
 * Three layers:
 *   1. align   — which paragraph of the old document is which of the new one
 *   2. segment — inside a changed paragraph, exactly which characters moved
 *   3. numbers — which amounts, dates and article numbers changed value
 *
 * The alignment is an LCS (Hirschberg, linear space) over block texts, then a
 * small order-preserving DP inside each gap that pairs a deletion with an
 * insertion when the two blocks look like the same paragraph edited.
 */

/* ---------------------------------------------------------------- LCS */

function rowForward(a, aS, aE, b, bS, bE) {
  const m = bE - bS;
  let prev = new Int32Array(m + 1);
  let cur = new Int32Array(m + 1);
  for (let i = aS; i < aE; i++) {
    const ai = a[i];
    cur[0] = 0;
    for (let j = 1; j <= m; j++) {
      cur[j] = ai === b[bS + j - 1] ? prev[j - 1] + 1 : (prev[j] >= cur[j - 1] ? prev[j] : cur[j - 1]);
    }
    const t = prev; prev = cur; cur = t;
  }
  return prev;
}

function rowBackward(a, aS, aE, b, bS, bE) {
  const m = bE - bS;
  let prev = new Int32Array(m + 1);
  let cur = new Int32Array(m + 1);
  for (let i = aE - 1; i >= aS; i--) {
    const ai = a[i];
    cur[0] = 0;
    for (let j = 1; j <= m; j++) {
      cur[j] = ai === b[bE - j] ? prev[j - 1] + 1 : (prev[j] >= cur[j - 1] ? prev[j] : cur[j - 1]);
    }
    const t = prev; prev = cur; cur = t;
  }
  return prev;
}

/** Matched index pairs, in order. */
function lcs(a, b) {
  const pairs = [];
  const walk = (aS, aE, bS, bE) => {
    // common prefix / suffix, cheap and it removes most of the work
    while (aS < aE && bS < bE && a[aS] === b[bS]) { pairs.push([aS++, bS++]); }
    let tail = 0;
    while (aE > aS && bE > bS && a[aE - 1] === b[bE - 1]) { aE--; bE--; tail++; }
    if (aS < aE && bS < bE) {
      if (aE - aS === 1 || bE - bS === 1) {
        // one rows/columns: find any match
        let found = false;
        for (let i = aS; i < aE && !found; i++) {
          for (let j = bS; j < bE; j++) {
            if (a[i] === b[j]) { pairs.push([i, j]); found = true; break; }
          }
        }
      } else if ((aE - aS) * (bE - bS) > 6_000_000) {
        // pathologically large: treat the middle as replaced
      } else {
        const mid = (aS + aE) >> 1;
        const fwd = rowForward(a, aS, mid, b, bS, bE);
        const bwd = rowBackward(a, mid, aE, b, bS, bE);
        const m = bE - bS;
        let best = -1, bestK = 0;
        for (let k = 0; k <= m; k++) {
          const v = fwd[k] + bwd[m - k];
          if (v > best) { best = v; bestK = k; }
        }
        walk(aS, mid, bS, bS + bestK);
        walk(mid, aE, bS + bestK, bE);
      }
    }
    for (let i = 0; i < tail; i++) pairs.push([aE + i, bE + i]);
  };
  walk(0, a.length, 0, b.length);
  return pairs;
}

/* ---------------------------------------------------------------- similarity */

const bigrams = (s) => {
  const out = new Map();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
};

export function similarity(x, y) {
  if (x === y) return 1;
  if (!x || !y) return 0;
  const A = bigrams(x), B = bigrams(y);
  let hit = 0, ta = 0, tb = 0;
  for (const [g, n] of A) { ta += n; const m = B.get(g); if (m) hit += Math.min(n, m); }
  for (const [, n] of B) tb += n;
  if (!ta || !tb) return 0;
  const dice = (2 * hit) / (ta + tb);
  const containment = hit / Math.min(ta, tb); // a short paragraph that grew keeps its text
  return Math.max(dice, containment * 0.88);
}

/* ---------------------------------------------------------------- align */

function blockSim(a, b) {
  if (a.kind === 'cell' && b.kind === 'cell' && a.label === b.label) return 1;
  if (a.kind !== b.kind) return 0;
  return similarity(a.text, b.text);
}

/** Order-preserving pairing inside a gap, maximising total similarity. */
function pairGap(aBlocks, bBlocks, threshold) {
  const n = aBlocks.length, m = bBlocks.length;
  if (!n || !m) return [];
  const acc = [];
  for (let i = 0; i < n; i++) {
    acc.push(new Float32Array(m));
    for (let j = 0; j < m; j++) {
      const s = blockSim(aBlocks[i], bBlocks[j]);
      acc[i][j] = s >= threshold ? s : 0;
    }
  }
  const score = [];
  for (let i = 0; i <= n; i++) score.push(new Float32Array(m + 1));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      let best = Math.max(score[i - 1][j], score[i][j - 1]);
      const s = acc[i - 1][j - 1];
      if (s && score[i - 1][j - 1] + s > best) best = score[i - 1][j - 1] + s;
      score[i][j] = best;
    }
  }
  const pairs = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    const s = acc[i - 1][j - 1];
    if (s && Math.abs(score[i][j] - (score[i - 1][j - 1] + s)) < 1e-6) {
      pairs.push([i - 1, j - 1]);
      i--; j--;
    } else if (score[i - 1][j] >= score[i][j - 1]) i--;
    else j--;
  }
  return pairs.reverse();
}

/**
 * ops: [{ type: 'eq' | 'mod' | 'add' | 'del', ai, bi }]
 * ai / bi are indices into the old / new block arrays (-1 when absent).
 */
export function align(aBlocks, bBlocks) {
  const ak = aBlocks.map((b) => b.text);
  const bk = bBlocks.map((b) => b.text);
  const matches = lcs(ak, bk);
  const ops = [];
  let ai = 0, bi = 0;
  const flush = (aEnd, bEnd) => {
    const ga = [], gb = [];
    for (let i = ai; i < aEnd; i++) ga.push(aBlocks[i]);
    for (let j = bi; j < bEnd; j++) gb.push(bBlocks[j]);
    if (!ga.length && !gb.length) return;
    if (!ga.length) { gb.forEach((_, j) => ops.push({ type: 'add', ai: -1, bi: bi + j })); return; }
    if (!gb.length) { ga.forEach((_, i) => ops.push({ type: 'del', ai: ai + i, bi: -1 })); return; }
    const pairs = pairGap(ga, gb, 0.42);
    let p = 0, q = 0;
    for (const [gi, gj] of pairs) {
      while (p < gi) ops.push({ type: 'del', ai: ai + p++, bi: -1 });
      while (q < gj) ops.push({ type: 'add', ai: -1, bi: bi + q++ });
      ops.push({ type: 'mod', ai: ai + p, bi: bi + q });
      p++; q++;
    }
    while (p < ga.length) ops.push({ type: 'del', ai: ai + p++, bi: -1 });
    while (q < gb.length) ops.push({ type: 'add', ai: -1, bi: bi + q++ });
  };
  for (const [i, j] of matches) {
    flush(i, j);
    ops.push({ type: 'eq', ai: i, bi: j });
    ai = i + 1;
    bi = j + 1;
  }
  flush(aBlocks.length, bBlocks.length);
  return ops;
}

/* ---------------------------------------------------------------- diff core */

/** Hirschberg LCS over two arrays; calls emit(op, aStart, aEnd, bStart, bEnd). */
function lcsWalk(a, b, aS, aE, bS, bE, onEq, onDel, onIns) {
  while (aS < aE && bS < bE && a[aS] === b[bS]) { onEq(aS++, bS++); }
  let tail = 0;
  while (aE > aS && bE > bS && a[aE - 1] === b[bE - 1]) { aE--; bE--; tail++; }
  const delta = (s, e) => e - s;
  if (delta(aS, aE) && delta(bS, bE)) {
    if (delta(aS, aE) === 1 || delta(bS, bE) === 1) {
      // one side is a single token: find the token anywhere on the other side
      let bi = -1, ai = -1;
      if (delta(aS, aE) === 1) {
        for (let i = bS; i < bE; i++) if (b[i] === a[aS]) { bi = i; break; }
      } else {
        for (let i = aS; i < aE; i++) if (a[i] === b[bS]) { ai = i; break; }
      }
      if (bi >= 0) { onIns(bS, bi); onEq(aS, bi); onIns(bi + 1, bE); }
      else if (ai >= 0) { onDel(aS, ai); onEq(ai, bS); onDel(ai + 1, aE); }
      else { onDel(aS, aE); onIns(bS, bE); }
    } else if (delta(aS, aE) * delta(bS, bE) > 6_000_000) {
      onDel(aS, aE); onIns(bS, bE);
    } else {
      const mid = (aS + aE) >> 1;
      const fwd = rowForward(a, aS, mid, b, bS, bE);
      const bwd = rowBackward(a, mid, aE, b, bS, bE);
      const m = delta(bS, bE);
      let best = -1, bestK = 0;
      for (let k = 0; k <= m; k++) {
        const v = fwd[k] + bwd[m - k];
        if (v > best) { best = v; bestK = k; }
      }
      lcsWalk(a, b, aS, mid, bS, bS + bestK, onEq, onDel, onIns);
      lcsWalk(a, b, mid, aE, bS + bestK, bE, onEq, onDel, onIns);
    }
  } else {
    if (delta(aS, aE)) onDel(aS, aE);
    if (delta(bS, bE)) onIns(bS, bE);
  }
  for (let i = 0; i < tail; i++) onEq(aE + i, bE + i);
}

/* ---------------------------------------------------------------- text diff */

/** Words with the spaces between them kept as tokens of their own. */
export function tokenize(text) {
  const parts = String(text).match(/\s+|\S+/g) || [];
  return parts;
}

const tokSim = (x, y) => {
  const a = x.trim(), b = y.trim();
  if (a === b) return 1;
  if (!a || !b) return 0;
  if (a.length === 1 && b.length === 1) return 0;
  const A = bigrams(a), B = bigrams(b);
  let hit = 0, ta = 0, tb = 0;
  for (const [g, n] of A) { ta += n; const m = B.get(g); if (m) hit += Math.min(n, m); }
  for (const [, n] of B) tb += n;
  if (!ta || !tb) return 0;
  return Math.max((2 * hit) / (ta + tb), (hit / Math.min(ta, tb)) * 0.86);
};

/** Character-level ops inside one replaced word. */
function charOps(x, y) {
  const a = [...x], b = [...y];
  const ops = [];
  const push = (op, text) => { if (text) ops.push({ op, text }); };
  lcsWalk(
    a, b, 0, a.length, 0, b.length,
    (i) => push('eq', a[i]),
    (s, e) => push('del', a.slice(s, e).join('')),
    (s, e) => push('ins', b.slice(s, e).join('')),
  );
  return ops;
}

function pairTokenGap(dels, inss) {
  const n = dels.length, m = inss.length;
  const pairs = [];
  if (!n || !m) return pairs;
  const score = [];
  for (let i = 0; i <= n; i++) score.push(new Float32Array(m + 1));
  const sim = [];
  for (let i = 0; i < n; i++) {
    sim.push(new Float32Array(m));
    for (let j = 0; j < m; j++) {
      const s = tokSim(dels[i], inss[j]);
      sim[i][j] = s >= 0.55 ? s : 0;
    }
  }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      let best = Math.max(score[i - 1][j], score[i][j - 1]);
      const s = sim[i - 1][j - 1];
      if (s && score[i - 1][j - 1] + s > best) best = score[i - 1][j - 1] + s;
      score[i][j] = best;
    }
  }
  let i = n, j = m;
  while (i > 0 && j > 0) {
    const s = sim[i - 1][j - 1];
    if (s && Math.abs(score[i][j] - (score[i - 1][j - 1] + s)) < 1e-6) { pairs.push([i - 1, j - 1]); i--; j--; }
    else if (score[i - 1][j] >= score[i][j - 1]) i--;
    else j--;
  }
  return pairs.reverse();
}

/**
 * The whole comparison of two texts:
 *   old / new  — [{ t, chg }] runs for display
 *   hunks      — changed stretches with a little context, for the number report
 */
export function compareTexts(oldText, newText) {
  const ta = tokenize(oldText);
  const tb = tokenize(newText);
  const oldSegs = [], newSegs = [];
  const emit = (side, text, chg) => {
    if (!text) return;
    const arr = side === 'old' ? oldSegs : newSegs;
    const last = arr[arr.length - 1];
    if (last && last.chg === chg) last.t += text;
    else arr.push({ t: text, chg });
  };

  const gap = (aStart, aEnd, bStart, bEnd) => {
    if (aStart >= aEnd && bStart >= bEnd) return;
    const dels = [], inss = [];
    for (let i = aStart; i < aEnd; i++) dels.push(ta[i]);
    for (let j = bStart; j < bEnd; j++) inss.push(tb[j]);
    const pairs = pairTokenGap(dels, inss);
    let di = 0, ii = 0;
    for (const [pi, pj] of pairs) {
      while (di < pi) emit('old', dels[di++], true);
      while (ii < pj) emit('new', inss[ii++], true);
      const dt = dels[di], it = inss[ii];
      const ops = charOps(dt, it);
      if (ops.some((o) => o.op !== 'eq')) {
        for (const o of ops) {
          if (o.op === 'eq') { emit('old', o.text, false); emit('new', o.text, false); }
          else if (o.op === 'del') emit('old', o.text, true);
          else emit('new', o.text, true);
        }
      } else {
        emit('old', dt, false);
        emit('new', it, false);
      }
      di++; ii++;
    }
    while (di < dels.length) emit('old', dels[di++], true);
    while (ii < inss.length) emit('new', inss[ii++], true);
  };

  let ai = 0, bi = 0;
  lcsWalk(
    ta, tb, 0, ta.length, 0, tb.length,
    (i, j) => {
      gap(ai, i, bi, j);
      emit('old', ta[i], false);
      emit('new', tb[j], false);
      ai = i + 1; bi = j + 1;
    },
    () => {},
    () => {},
  );
  gap(ai, ta.length, bi, tb.length);
  return { old: oldSegs, new: newSegs };
}

/** Backwards-compatible name used by the page. */
export function segments(oldText, newText) {
  return compareTexts(oldText, newText);
}

/* ---------------------------------------------------------------- numbers */

const NUM = /(?<![\d.\-/])\d{4}\s*[.\-/년]\s*\d{1,2}(?:\s*[.\-/월]\s*\d{1,2})?\s*일?(?!\d)|(?:제\s?\d+\s?[조항호목])|(?:(?:USD|KRW|EUR|GBP)\s?\d[\d,]*(?:\.\d+)?)|(?<![\d,])\d[\d,]*(?:\.\d+)?\s*(?:%|퍼센트|percent|원|만원|억원|천원|백만원|개월|년|월|일|명|분|시간|초|주|개|건|회|차|배|점|층|세|살|㎡|㎢|kg|km|L|ℓ|GB|MB|TB|톤|호|쪽|면|months?|days?|years?|weeks?|hours?|minutes?|times|people)(?![\w])|(?:[$₩€]\s?\d[\d,]*(?:\.\d+)?)/g;

export function numKind(token) {
  if (/^제\s?\d+\s?[조항호목]$/.test(token)) return 'article';
  if (/^\d{4}\s*[.\-/년]/.test(token)) return 'date';
  if (/원|[$₩€]|^(?:USD|KRW|EUR|GBP)\s/.test(token)) return 'money';
  if (/%|percent/.test(token)) return 'rate';
  return 'count';
}

function excerpt(text, token) {
  if (!token) return '';
  const at = text.indexOf(token);
  if (at < 0) return text.slice(0, 44);
  const from = Math.max(0, at - 18);
  const to = Math.min(text.length, at + token.length + 18);
  return (from > 0 ? '…' : '') + text.slice(from, at) + '⟦' + token + '⟧' + text.slice(at + token.length, to) + (to < text.length ? '…' : '');
}

export function numbersIn(text) {
  const out = [];
  NUM.lastIndex = 0;
  let m;
  while ((m = NUM.exec(text))) out.push(m[0].replace(/\s+/g, ' ').trim());
  return out;
}

function pairTokens(oldToks, newToks) {
  const n = oldToks.length, m = newToks.length;
  if (!n && !m) return [];
  if (!n) return newToks.map((t) => ({ kind: 'add', after: t }));
  if (!m) return oldToks.map((t) => ({ kind: 'del', before: t }));
  const dp = [];
  for (let i = 0; i <= n; i++) dp.push(new Int32Array(m + 1));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] = oldToks[i - 1] === newToks[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  const match = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (oldToks[i - 1] === newToks[j - 1]) { match.push([i - 1, j - 1]); i--; j--; }
    else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }
  match.reverse();
  const out = [];
  let p = 0, q = 0;
  const flush = (pEnd, qEnd) => {
    const R = oldToks.slice(p, pEnd), N = newToks.slice(q, qEnd);
    const k = Math.min(R.length, N.length);
    for (let x = 0; x < k; x++) out.push({ kind: 'mod', before: R[x], after: N[x] });
    for (let x = k; x < R.length; x++) out.push({ kind: 'del', before: R[x] });
    for (let x = k; x < N.length; x++) out.push({ kind: 'add', after: N[x] });
  };
  for (const [mi, mj] of match) {
    flush(mi, mj);
    p = mi + 1; q = mj + 1;
  }
  flush(n, m);
  return out;
}

/* ---------------------------------------------------------------- changes */

export function buildChanges(aDoc, bDoc) {
  const ops = align(aDoc.blocks, bDoc.blocks);
  const changes = [];
  let id = 0;
  for (const op of ops) {
    if (op.type === 'eq') continue;
    if (op.type === 'mod' && aDoc.blocks[op.ai].text === bDoc.blocks[op.bi].text) {
      // the same text paired with itself (a repeated cell or clause): not a change
      op.type = 'eq';
      continue;
    }
    const oldB = op.ai >= 0 ? aDoc.blocks[op.ai] : null;
    const newB = op.bi >= 0 ? bDoc.blocks[op.bi] : null;
    const oldText = oldB ? oldB.text : '';
    const newText = newB ? newB.text : '';
    const segs = compareTexts(oldText, newText);
    if (!segs.old.some((x) => x.chg) && !segs.new.some((x) => x.chg)) {
      op.type = 'eq';
      continue;
    }
    const nums = pairTokens(numbersIn(oldText), numbersIn(newText))
      .filter((n) => n.kind !== 'mod' || n.before !== n.after)
      .map((n) => Object.assign(n, {
        ctxOld: excerpt(oldText, n.before),
        ctxNew: excerpt(newText, n.after),
        unit: numKind(n.after || n.before),
      }));
    const change = {
      id: 'c' + (id++),
      type: op.type,
      ai: op.ai,
      bi: op.bi,
      old: oldB,
      new: newB,
      oldText,
      newText,
      segsOld: segs.old,
      segsNew: segs.new,
      nums,
      label: (newB && newB.label) || (oldB && oldB.label) || '',
    };
    op.change = change;
    changes.push(change);
  }
  return { ops, changes };
}

/* ---------------------------------------------------------------- summary */

export function summarise(changes) {
  const s = { mod: 0, add: 0, del: 0, numbers: 0, tables: 0, chars: 0 };
  for (const c of changes) {
    s[c.type]++;
    s.numbers += c.nums.filter((n) => n.unit !== 'article').length;
    if (c.label) s.tables++;
    s.chars += Math.abs(c.newText.length - c.oldText.length);
  }
  return s;
}

/* ---------------------------------------------------------------- final text */

export function finalBlocks(ops, aDoc, bDoc, accepted) {
  // accepted.get(id) === false means the reader rejected that change.
  const out = [];
  const push = (b) => { if (b) out.push({ kind: b.kind, label: b.label, text: b.text }); };
  for (const op of ops) {
    if (op.type === 'eq') { push(bDoc.blocks[op.bi]); continue; }
    const c = op.change;
    const take = accepted.get(c.id) !== false;
    if (take) {
      if (c.type !== 'del') push(c.new);
    } else if (c.type !== 'add') {
      push(c.old);
    }
  }
  return out;
}

/**
 * The old/new text of one change as runs, in the order the page shows them:
 * removed runs underlined (and struck, by default), added runs underlined.
 */
export function markedRuns(segs) {
  const runs = [];
  for (const s of segs) {
    const last = runs[runs.length - 1];
    if (last && last.chg === s.chg) last.t += s.t;
    else runs.push({ t: s.t, chg: s.chg });
  }
  return runs;
}
