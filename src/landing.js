/** Landing page: runs one real query against the sample data for the hero card. */
import { createSampleData } from './samples.js';
import { runQuery } from './sql/engine.js';
import { highlightSql } from './ui/editor.js';
import { compactNumber, formatCount } from './ui/format.js';

const HERO_SQL = `SELECT region,
       COUNT(*) AS orders,
       ROUND(SUM(units * unit_price * (1 - discount)), 0) AS revenue
FROM orders
WHERE order_date >= '2025-07-01'
  AND status = 'completed'
GROUP BY region
ORDER BY revenue DESC`;

export function initLanding({ onSample }) {
  const sqlEl = document.getElementById('hero-sql');
  const resultEl = document.getElementById('hero-result');
  const metaEl = document.getElementById('hero-meta');
  if (!sqlEl || !resultEl) return;

  sqlEl.innerHTML = highlightSql(HERO_SQL);

  const sampleButton = document.getElementById('hero-sample');
  if (sampleButton) sampleButton.addEventListener('click', () => onSample && onSample());

  // Draw the demo from real data, computed right here.
  try {
    const sample = createSampleData();
    const started = performance.now();
    const result = runQuery(HERO_SQL, sample.tables);
    const elapsed = performance.now() - started;
    const rows = result.rows;
    const max = Math.max(...rows.map((r) => r[2]), 1);
    const body = rows.slice(0, 5).map((row) => `
      <tr>
        <td>${escapeHtml(row[0])}</td>
        <td class="num">${formatCount(row[1])}</td>
        <td class="num">$${compactNumber(row[2])}</td>
        <td style="width:38%"><span class="bar-cell"><span class="bar" style="width:${Math.max(4, (row[2] / max) * 100)}%"></span></span></td>
      </tr>`).join('');
    resultEl.innerHTML = `
      <table>
        <thead><tr><th>region</th><th style="text-align:right">orders</th><th style="text-align:right">revenue</th><th></th></tr></thead>
        <tbody>${body}</tbody>
      </table>`;
    metaEl.innerHTML = `<span>${formatCount(result.rows.length)} rows</span><span>·</span><span>${Math.max(1, Math.round(elapsed))} ms</span><span class="spacer"></span><span>6,000-row sample · in this tab</span>`;
  } catch (err) {
    resultEl.innerHTML = `<p style="color:var(--muted);font-size:12px">Demo query unavailable: ${escapeHtml(err.message)}</p>`;
  }
}

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
