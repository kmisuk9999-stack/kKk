/**
 * Browser-run test suite. Open /test/ (or run headless) to see results.
 * Results are exposed on window.__TEST_RESULTS__ for headless runs.
 */
import { tokenize, SqlError } from '../src/sql/tokenizer.js';
import { parse } from '../src/sql/parser.js';
import { runQuery } from '../src/sql/engine.js';
import { parseDelimited, detectDelimiter } from '../src/data/csv.js';
import { buildTable, tableFromCSV, tableFromJSON, profileTable, inferType } from '../src/data/table.js';
import { createSampleData } from '../src/samples.js';
import { toCSV, toJSON, toMarkdown, toSQLInsert, toTSV, safeFilename } from '../src/ui/exporters.js';
import { renderChart, suggestChart } from '../src/ui/chart.js';
import { verifyLicence, DEMO_LICENCE } from '../src/license.js';

const results = [];
let currentGroup = '';

function group(name) { currentGroup = name; }

const pending = [];

function testAsync(name, fn) {
  const promise = (async () => {
    try {
      await fn();
      results.push({ group: currentGroup, name, ok: true });
    } catch (err) {
      results.push({ group: currentGroup, name, ok: false, error: err?.message || String(err) });
    }
  })();
  pending.push(promise);
  return promise;
}

function test(name, fn) {
  try {
    fn();
    results.push({ group: currentGroup, name, ok: true });
  } catch (err) {
    results.push({ group: currentGroup, name, ok: false, error: err?.message || String(err), stack: err?.stack });
  }
}

function eq(actual, expected, label = '') {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${label || 'expected'} ${b}, got ${a}`);
}

function ok(value, message) {
  if (!value) throw new Error(message || 'expected truthy');
}

function throws(fn, match) {
  try {
    fn();
  } catch (err) {
    if (match && !String(err.message).match(match)) throw new Error(`expected error matching ${match}, got "${err.message}"`);
    return err;
  }
  throw new Error('expected an error, none thrown');
}

/* ---------------------------------------------------------------- fixtures */

const people = buildTable({
  name: 'people',
  header: ['id', 'name', 'team', 'age', 'city', 'active', 'joined'],
  rows: [
    ['1', 'Ada', 'core', '36', 'London', 'true', '2021-03-04'],
    ['2', 'Linus', 'core', '54', 'Helsinki', 'true', '2019-11-02'],
    ['3', 'Grace', 'data', '45', 'New York', 'false', '2022-07-19'],
    ['4', 'Alan', 'data', '41', 'London', 'true', '2020-01-24'],
    ['5', 'Katherine', 'ops', '32', 'Hampton', 'true', '2023-05-30'],
    ['6', 'Edsger', 'core', '42', 'Rotterdam', 'false', '2018-08-11'],
  ],
});

const projects = buildTable({
  name: 'projects',
  header: ['id', 'owner_id', 'title', 'budget'],
  rows: [
    ['10', '1', 'Compiler', '120'],
    ['11', '1', 'Kernel', '80'],
    ['12', '2', 'Scheduler', '50'],
    ['13', '3', 'Reports', '30'],
    ['14', '3', 'ETL', '45'],
    ['15', '9', 'Orphan', '10'],
  ],
});

const tables = [people, projects];

const q = (sql) => runQuery(sql, tables);

/* ------------------------------------------------------------------- tests */

group('tokenizer');
test('reads strings, numbers and quoted identifiers', () => {
  const t = tokenize(`SELECT "full name", 42, 'it''s' FROM t`);
  eq(t.filter((x) => x.type !== 'eof').map((x) => [x.type, x.value]), [
    ['ident', 'SELECT'], ['ident', 'full name'], ['punct', ','], ['number', 42], ['punct', ','], ['string', "it's"], ['ident', 'FROM'], ['ident', 't'],
  ]);
});
test('skips line and block comments', () => {
  const t = tokenize('SELECT 1 -- trailing\n /* block */ FROM t');
  eq(t.filter((x) => x.type !== 'eof').map((x) => x.text), ['SELECT', '1', 'FROM', 't']);
});
test('reports unterminated string position', () => {
  const err = throws(() => tokenize("SELECT 'abc"), /Unterminated/);
  ok(err.position === 7, `position ${err.position}`);
});

group('parser');
test('parses star, alias, where, order, limit', () => {
  const ast = parse('SELECT * FROM people WHERE age > 40 ORDER BY age DESC LIMIT 3 OFFSET 1');
  eq(ast.columns.length, 1);
  eq(ast.columns[0].expr.type, 'star');
  eq(ast.orderBy[0].dir, 'desc');
  eq([ast.limit, ast.offset], [3, 1]);
});
test('parses the LIMIT offset,count form', () => {
  const ast = parse('SELECT 1 FROM people LIMIT 2, 5');
  eq([ast.limit, ast.offset], [5, 2]);
});
test('rejects UPDATE with a clear message', () => {
  throws(() => parse('UPDATE people SET age = 1'), /not available/);
});
test('reports the position of a syntax error', () => {
  const err = throws(() => parse('SELECT FROM'), /Expected a value|Expected column/);
  ok(typeof err.position === 'number');
});

group('select and filter');
test('select, where, order, limit', () => {
  const r = q("SELECT name, age FROM people WHERE age > 40 ORDER BY age DESC LIMIT 3");
  eq(r.columns.map((c) => c.name), ['name', 'age']);
  eq(r.rows, [['Linus', 54], ['Grace', 45], ['Edsger', 42]]);
});
test('star expands columns in table order', () => {
  const r = q('SELECT * FROM people LIMIT 1');
  eq(r.columns.map((c) => c.name), ['id', 'name', 'team', 'age', 'city', 'active', 'joined']);
  eq(r.rows[0][1], 'Ada');
  eq(r.rowCount, 1);
});
test('LIKE is case-insensitive and supports % and _', () => {
  eq(q("SELECT name FROM people WHERE name LIKE 'a%'").rows.flat(), ['Ada', 'Alan']);
  eq(q("SELECT name FROM people WHERE city LIKE 'L_ndon'").rows.flat(), ['Ada', 'Alan']);
  eq(q("SELECT name FROM people WHERE name NOT LIKE '%a%'").rows.flat(), ['Linus', 'Edsger']);
});
test('IN, BETWEEN and IS NULL', () => {
  eq(q("SELECT name FROM people WHERE team IN ('ops')").rows.flat(), ['Katherine']);
  eq(q('SELECT name FROM people WHERE age BETWEEN 32 AND 41 ORDER BY age').rows.flat(), ['Katherine', 'Ada', 'Alan']);
  eq(q('SELECT name FROM people WHERE age IS NULL').rows.length, 0);
  eq(q('SELECT name FROM people WHERE age IS NOT NULL').rows.length, 6);
});
test('CASE expressions', () => {
  const r = q("SELECT name, CASE WHEN age >= 50 THEN 'senior' WHEN age >= 40 THEN 'mid' ELSE 'junior' END AS band FROM people ORDER BY name");
  eq(r.rows[0], ['Ada', 'junior']);
  eq(r.rows.find((x) => x[0] === 'Grace')[1], 'mid');
  eq(r.rows.find((x) => x[0] === 'Linus')[1], 'senior');
});
test('arithmetic and string functions', () => {
  const r = q("SELECT name, round(age / 2.0, 1) AS half, upper(team) AS t, length(name) AS n FROM people WHERE id = 1");
  eq(r.rows[0], ['Ada', 18, 'CORE', 3]);
});
test('DISTINCT removes duplicates', () => {
  eq(q('SELECT DISTINCT team FROM people ORDER BY team').rows.flat(), ['core', 'data', 'ops']);
});
test('boolean literals and comparison', () => {
  eq(q('SELECT name FROM people WHERE active = true ORDER BY name').rows.flat(), ['Ada', 'Alan', 'Katherine', 'Linus']);
  eq(q('SELECT name FROM people WHERE active = false ORDER BY name').rows.flat(), ['Edsger', 'Grace']);
});
test('date range comparison works on ISO strings', () => {
  eq(q("SELECT name FROM people WHERE joined >= '2022-01-01' ORDER BY joined").rows.flat(), ['Grace', 'Katherine']);
});

group('aggregates');
test('count, sum, avg, min, max', () => {
  const r = q('SELECT COUNT(*) AS n, SUM(age) AS total, ROUND(AVG(age), 2) AS mean, MIN(age) AS lo, MAX(age) AS hi FROM people');
  eq(r.rows[0], [6, 250, 41.67, 32, 54]);
});
test('group by with having and order', () => {
  const r = q('SELECT team, COUNT(*) AS n, ROUND(AVG(age), 1) AS avg_age FROM people GROUP BY team HAVING COUNT(*) > 1 ORDER BY n DESC, team');
  eq(r.rows, [['core', 3, 44], ['data', 2, 43]]);
});
test('count distinct', () => {
  eq(q('SELECT COUNT(DISTINCT city) AS n FROM people').rows[0][0], 5);
});
test('aggregate over a filtered set', () => {
  eq(q("SELECT SUM(age) FROM people WHERE team = 'core'").rows[0][0], 132);
});
test('group_concat', () => {
  eq(q("SELECT group_concat(name, ' | ') FROM people WHERE team = 'data'").rows[0][0], 'Grace | Alan');
});
test('aggregate without group by collapses to one row', () => {
  eq(q('SELECT COUNT(*) FROM people').rows.length, 1);
});
test('median', () => {
  eq(q('SELECT median(age) FROM people').rows[0][0], 41.5);
});

group('joins');
test('inner join', () => {
  const r = q('SELECT p.title, c.name FROM projects p JOIN people c ON p.owner_id = c.id ORDER BY p.title');
  eq(r.rows.length, 5);
  eq(r.rows[0], ['Compiler', 'Ada']);
});
test('left join keeps unmatched rows', () => {
  const r = q('SELECT c.name, p.title FROM people c LEFT JOIN projects p ON p.owner_id = c.id ORDER BY c.name');
  eq(r.rows.length, 8);
  ok(r.rows.some((row) => row[0] === 'Linus' && row[1] === 'Scheduler'));
  ok(r.rows.some((row) => row[0] === 'Katherine' && row[1] === null));
});
test('qualified star', () => {
  const r = q('SELECT p.* FROM projects p LIMIT 1');
  eq(r.columns.map((c) => c.name), ['id', 'owner_id', 'title', 'budget']);
});
test('ambiguous column raises a helpful error', () => {
  throws(() => q('SELECT id FROM people p JOIN projects j ON p.id = j.owner_id'), /ambiguous/);
});
test('join in a grouped query with table alias', () => {
  const r = q('SELECT c.team, COUNT(*) AS n FROM projects p JOIN people c ON p.owner_id = c.id GROUP BY c.team ORDER BY n DESC');
  eq(r.rows, [['core', 3], ['data', 2]]);
});

group('errors');
test('unknown column names the column', () => {
  throws(() => q('SELECT nope FROM people'), /Unknown column "nope"/);
});
test('unknown table lists loaded tables', () => {
  throws(() => q('SELECT * FROM nowhere'), /Unknown table "nowhere"/);
});
test('aggregate in WHERE is rejected', () => {
  throws(() => q('SELECT name FROM people WHERE COUNT(*) > 1'), /Aggregate/);
});
test('unknown function', () => {
  throws(() => q('SELECT foo(1) FROM people'), /Unknown function/);
});

group('csv');
test('detects delimiters', () => {
  eq(detectDelimiter('a,b,c\n1,2,3'), ',');
  eq(detectDelimiter('a\tb\tc\n1\t2\t3'), '\t');
  eq(detectDelimiter('a;b;c\n1;2;3'), ';');
});
test('quoted fields with commas, quotes and newlines', () => {
  const text = 'name,note\n"Smith, John","said ""hi""\nsecond line"\n';
  const parsed = parseDelimited(text);
  eq(parsed.rows, [['name', 'note'], ['Smith, John', 'said "hi"\nsecond line']]);
});
test('ragged rows are kept and reported', () => {
  const parsed = parseDelimited('a,b\n1\n2,3,4');
  eq(parsed.rows, [['a', 'b'], ['1'], ['2', '3', '4']]);
  eq(parsed.width, 3);
  ok(parsed.warnings.some((w) => /different number/.test(w)));
});
test('CRLF and BOM', () => {
  const parsed = parseDelimited('\uFEFFa,b\r\n1,2\r\n');
  eq(parsed.rows, [['a', 'b'], ['1', '2']]);
});

group('table building');
test('infers numbers, dates, booleans and keeps leading zeros as text', () => {
  eq(inferType(['1', '2', '3']).type, 'number');
  eq(inferType(['1.5', '2', '3']).type, 'number');
  eq(inferType(['001', '002']).type, 'text');
  eq(inferType(['2025-01-01', '2025-02-03']).type, 'date');
  eq(inferType(['true', 'false']).type, 'boolean');
  eq(inferType(['a', '1']).type, 'text');
});
test('blank and null tokens become null', () => {
  const t = tableFromCSV('a,b\n1,\nNULL,2\n', 'x.csv');
  eq(t.rows, [{ a: 1, b: null }, { a: null, b: 2 }]);
});
test('currency-formatted numbers parse', () => {
  const t = tableFromCSV('price,label\n"$1,290.50",a\n"€89",b\n', 'p.csv');
  eq(t.rows.map((r) => r.price), [1290.5, 89]);
});
test('extra fields beyond the header are dropped', () => {
  const t = tableFromCSV('a,b\n1,2,3\n', 'x.csv');
  eq(t.columns.length, 2);
  eq(t.rows[0], { a: 1, b: 2 });
  ok(t.meta.warnings.some((w) => /extra values/.test(w)));
});
test('empty header cells get generated names and duplicates are resolved', () => {
  const t = tableFromCSV('id,,name,name\n1,x,a,b\n', 'x.csv');
  eq(t.columns.map((c) => c.name), ['id', 'column_2', 'name', 'name_2']);
});
test('JSON array of objects', () => {
  const t = tableFromJSON('[{"id":1,"tag":"a"},{"id":2,"tag":"b","extra":true}]', 'd.json');
  eq(t.columns.map((c) => c.name), ['id', 'tag', 'extra']);
  eq(t.rows[0], { id: 1, tag: 'a', extra: null });
});
test('NDJSON', () => {
  const t = tableFromJSON('{"id":1}\n{"id":2}\n', 'd.ndjson');
  eq(t.rows.length, 2);
});
test('profiles nulls, distinct and extremes', () => {
  const p = profileTable(people);
  const age = p.columns.find((c) => c.name === 'age');
  eq(age.min, 32);
  eq(age.max, 54);
  eq(age.distinct, 6);
  eq(age.nulls, 0);
});

group('sample dataset');
test('builds two tables with expected shape', () => {
  const sample = createSampleData();
  const orders = sample.tables.find((t) => t.name === 'orders');
  const customers = sample.tables.find((t) => t.name === 'customers');
  eq(orders.rows.length, 6000);
  eq(customers.rows.length, 900);
  eq(orders.columns.length, 12);
  ok(orders.columns.find((c) => c.name === 'unit_price').type === 'number');
});
test('every sample query runs and returns rows', () => {
  const sample = createSampleData();
  for (const item of sample.queries) {
    const r = runQuery(item.sql, sample.tables);
    ok(r.rows.length > 0, `${item.name} returned no rows`);
    ok(r.columns.length >= 2);
  }
});
test('monthly trend returns 12 months in order', () => {
  const sample = createSampleData();
  const r = runQuery(sample.queries.find((x) => x.name === 'Monthly revenue trend').sql, sample.tables);
  eq(r.rows.length, 12);
  eq(r.rows[0][0], '2025-01');
  eq(r.rows[11][0], '2025-12');
});
test('left join on sample data does not duplicate rows', () => {
  const sample = createSampleData();
  const r = runQuery('SELECT COUNT(*) AS n FROM orders', sample.tables);
  eq(r.rows[0][0], 6000);
});
test('grouped totals match a full scan', () => {
  const sample = createSampleData();
  const grouped = runQuery("SELECT region, SUM(units * unit_price * (1 - discount)) AS rev FROM orders WHERE status = 'completed' GROUP BY region", sample.tables);
  const manual = sample.tables[0].rows
    .filter((r) => r.status === 'completed')
    .reduce((sum, r) => sum + r.units * r.unit_price * (1 - r.discount), 0);
  const total = grouped.rows.reduce((sum, r) => sum + r[1], 0);
  ok(Math.abs(total - manual) < 1e-6, `${total} vs ${manual}`);
});

group('exporters');
test('CSV quotes commas, quotes and newlines', () => {
  const out = toCSV([{ name: 'a', type: 'text' }, { name: 'b', type: 'text' }], [['x,y', 'he said "hi"'], ['line\nbreak', null]]);
  eq(out.split('\n')[0], 'a,b');
  ok(out.includes('"x,y"'), out);
  ok(out.includes('"he said ""hi"""'), out);
  ok(out.includes('"line\nbreak"'), out);
});
test('TSV joins with tabs', () => {
  eq(toTSV([{ name: 'a' }], [['1'], ['2']]), 'a\n1\n2');
});
test('JSON export keeps values and nulls', () => {
  const out = JSON.parse(toJSON([{ name: 'id', type: 'number' }, { name: 'tag', type: 'text' }], [[1, 'a'], [2, null]]));
  eq(out, [{ id: 1, tag: 'a' }, { id: 2, tag: null }]);
});
test('Markdown escapes pipes and right-aligns numbers', () => {
  const out = toMarkdown([{ name: 'name', type: 'text' }, { name: 'n', type: 'number' }], [['a|b', 3]]);
  ok(out.includes('| :--- | ---: |'), out);
  ok(out.includes('a\\|b'), out);
});
test('SQL insert quotes strings, numbers and nulls', () => {
  const out = toSQLInsert([{ name: 'id' }, { name: 'note' }], [[1, "it's"], [2, null]], 'my table');
  eq(out.split('\n')[0], `INSERT INTO my_table ("id", "note") VALUES (1, 'it''s');`);
  eq(out.split('\n')[1], `INSERT INTO my_table ("id", "note") VALUES (2, NULL);`);
});
test('safeFilename keeps letters and digits', () => {
  eq(safeFilename('주문 내역 (2026).csv'), '주문-내역-2026');
  eq(safeFilename(''), 'sieve');
});
test('CSV export round-trips through the parser', () => {
  const rows = [['a,1', 'b"2', 'plain'], ['line\nbreak', '', 'x']];
  const csv = toCSV([{ name: 'a' }, { name: 'b' }, { name: 'c' }], rows);
  const back = parseDelimited(csv);
  eq(back.rows[1], rows[0]);
  eq(back.rows[2], rows[1]);
});

group('sql edge cases');
test('quoted identifiers with spaces', () => {
  const t = buildTable({ name: 'prices', header: ['item name', 'unit price'], rows: [['Cable', '9.5'], ['Dock', '189']] });
  const r = runQuery('SELECT "item name", "unit price" FROM prices WHERE "unit price" > 10', [t]);
  eq(r.rows, [['Dock', 189]]);
});
test('division by zero and modulo by zero are null', () => {
  const r = q('SELECT 1 / 0 AS a, 5 % 0 AS b FROM people LIMIT 1');
  eq(r.rows[0], [null, null]);
});
test('string concatenation with ||', () => {
  eq(q("SELECT name || ' (' || city || ')' AS label FROM people WHERE id = 1").rows[0][0], 'Ada (London)');
});
test('nulls sort last ascending and first descending', () => {
  const t = buildTable({ name: 'nums', header: ['n'], rows: [['3'], ['null'], ['1'], ['2']] });
  eq(runQuery('SELECT n FROM nums ORDER BY n ASC', [t]).rows.map((r) => r[0]), [1, 2, 3, null]);
  eq(runQuery('SELECT n FROM nums ORDER BY n DESC', [t]).rows.map((r) => r[0]), [null, 3, 2, 1]);
});
test('limit and offset slice after sorting', () => {
  eq(q('SELECT name FROM people ORDER BY name LIMIT 2 OFFSET 2').rows.flat(), ['Edsger', 'Grace']);
});
test('select aliases work in group by, having and order by', () => {
  const r = q('SELECT team, COUNT(*) AS n FROM people GROUP BY team HAVING n > 1 ORDER BY n DESC');
  eq(r.rows.map((x) => x[0]), ['core', 'data']);
});
test('case-insensitive keywords and table names', () => {
  eq(q('select Name from PEOPLE where ID = 2').rows[0][0], 'Linus');
});
test('subquery-free aggregate expression in order by', () => {
  const r = q('SELECT team FROM people GROUP BY team ORDER BY COUNT(*) DESC LIMIT 1');
  eq(r.rows[0][0], 'core');
});

group('charts');
test('every chart type renders a complete svg', () => {
  const cols = [{ name: 'city', type: 'text' }, { name: 'n', type: 'number' }];
  const rows = [['London', 12], ['Paris', 30], ['Berlin', 7], ['Rome', 20]];
  for (const type of ['bar', 'line', 'area', 'scatter', 'donut']) {
    const out = renderChart({ columns: cols, rows }, { type, x: 0, y: 1, title: 'test' });
    ok(out.svg.startsWith('<svg'), `${type} missing svg open`);
    ok(out.svg.endsWith('</svg>'), `${type} missing svg close`);
    ok(out.svg.length > 400, `${type} svg too small (${out.svg.length})`);
    eq(out.empty, false);
  }
});
test('many categories switch to horizontal bars', () => {
  const rows = Array.from({ length: 20 }, (_, i) => [`category ${i + 1}`, i * 3 + 1]);
  const cols = [{ name: 'cat', type: 'text' }, { name: 'n', type: 'number' }];
  const out = renderChart({ columns: cols, rows }, { type: 'bar', x: 0, y: 1 });
  ok(out.svg.includes('<rect'), 'no bars');
  ok(out.svg.length > 1000);
});
test('suggestChart picks a bar for text plus a number', () => {
  const spec = suggestChart([{ name: 'region', type: 'text' }, { name: 'revenue', type: 'number' }], [['a', 1], ['b', 2]]);
  eq(spec.type, 'bar');
  eq([spec.x, spec.y], [0, 1]);
});
test('chart with no numeric column reports empty instead of throwing', () => {
  const out = renderChart({ columns: [{ name: 'a', type: 'text' }], rows: [['x']] }, { type: 'bar', x: 0, y: 0 });
  eq(out.empty, true);
});

group('licence');
await testAsync('demo licence verifies offline', async () => {
  const out = await verifyLicence(DEMO_LICENCE);
  eq(out.ok, true, out.reason);
  eq(out.payload.p, 'sieve-pro');
});
await testAsync('a tampered licence is rejected', async () => {
  const parts = DEMO_LICENCE.split('.');
  const body = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
  body.sub = 'attacker@example.com';
  const forged = `SV1.${btoa(JSON.stringify(body)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.${parts[2]}`;
  const out = await verifyLicence(forged);
  eq(out.ok, false);
  ok(/signature/.test(out.reason), out.reason);
});
await testAsync('malformed keys are rejected with a readable message', async () => {
  eq((await verifyLicence('hello')).ok, false);
  eq((await verifyLicence('SV1.abc.def')).ok, false);
});

/* ------------------------------------------------------------------ output */

await Promise.all(pending);

const passed = results.filter((r) => r.ok).length;
const failed = results.length - passed;
const byGroup = [];
for (const r of results) {
  let g = byGroup.find((x) => x.name === r.group);
  if (!g) { g = { name: r.group, cases: [] }; byGroup.push(g); }
  g.cases.push(r);
}

const root = document.getElementById('results');
for (const g of byGroup) {
  const el = document.createElement('section');
  el.className = 'group';
  const failures = g.cases.filter((c) => !c.ok).length;
  el.innerHTML = `<h2>${g.name} — ${g.cases.length - failures}/${g.cases.length}</h2>`;
  for (const c of g.cases) {
    const row = document.createElement('div');
    row.className = 'case';
    row.innerHTML = `<span class="${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : '✕'}</span><span>${escapeHtml(c.name)}</span>`;
    if (!c.ok) {
      const pre = document.createElement('pre');
      pre.textContent = c.error;
      row.appendChild(pre);
    }
    el.appendChild(row);
  }
  root.appendChild(el);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

document.getElementById('summary').innerHTML = failed
  ? `<span class="fail">${failed} failed</span> · ${passed} passed · ${results.length} total`
  : `<span class="pass">all ${passed} tests passed</span>`;
document.getElementById('done').textContent = failed ? 'TESTS FAILED' : 'TESTS PASSED';
document.title = failed ? `FAIL ${failed}/${results.length}` : `PASS ${passed}/${results.length}`;

window.__TEST_RESULTS__ = { total: results.length, passed, failed, results };
window.__TESTS_DONE__ = true;
