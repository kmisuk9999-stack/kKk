/**
 * The workbench: tables, queries, results, charts, profiles, exports.
 * All state lives in this tab; the only persistence is localStorage settings.
 */
import { createSampleData } from './samples.js';
import { tableFromCSV, tableFromJSON, profileTable, normalizeTableName } from './data/table.js';
import { runQuery, compareValues } from './sql/engine.js';
import { SqlEditor, prettifySql } from './ui/editor.js';
import { ResultGrid } from './ui/grid.js';
import { renderChart, suggestChart, svgToPngBlob } from './ui/chart.js';
import { FORMATS, serialize, downloadText, downloadBlob, copyText, safeFilename } from './ui/exporters.js';
import { formatCount, formatDuration, formatCell, compactNumber } from './ui/format.js';
import { settings, saveQuery, pushHistory, LIMITS } from './store.js';
import { verifyLicence, verifyGumroadLicence, looksLikeGumroadKey, formatLicenceSummary, DEMO_LICENCE, GUMROAD_MONTHLY_URL, GUMROAD_LIFETIME_URL } from './license.js';

const LS_ROW_SOFT_LIMIT = LIMITS.proRows;

export class App {
  constructor() {
    this.state = {
      tables: [],
      activeTable: null,
      pro: false,
      result: { columns: [], rows: [] },
      viewRows: [],
      sort: null,
      chartSpec: null,
      chartType: 'bar',
      tab: 'results',
      lastSql: '',
      profileTableName: null,
      licencedUntil: '',
      sampleLoaded: false,
    };
    this.el = {};
    this._bindElements();
    this._initEditor();
    this._initGrid();
    this._bindEvents();
    this._renderSidebar();
    this._renderPlan();
    this._loadLicence();
    this._updateEmptyState();
    this._populateExamples([]);
  }

  /* ------------------------------------------------------------ elements */
  _bindElements() {
    const ids = [
      'app', 'landing', 'table-tabs', 'add-data', 'add-data-2', 'plan-pill', 'shortcuts-btn',
      'schema-list', 'saved-list', 'history-list', 'clear-history', 'load-sample', 'load-sample-2',
      'example-select', 'format-btn', 'save-query-btn', 'share-btn', 'run-btn', 'error-bar', 'grid', 'grid-empty',
      'chart-controls', 'chart-stage', 'profile-grid', 'status-bar', 'empty-state', 'pick-file',
      'file-input', 'export-workspace', 'import-workspace', 'tab-results', 'tab-chart', 'tab-profile',
      'result-actions',
    ];
    for (const id of ids) this.el[id.replace(/[-_]([a-z0-9])/g, (_, c) => c.toUpperCase())] = document.getElementById(id);
    this.el.tabs = [...document.querySelectorAll('.tab')];
    this.el.tabBodies = { results: this.el.tabResults, chart: this.el.tabChart, profile: this.el.tabProfile };
  }

  _initEditor() {
    this.editor = new SqlEditor(document.getElementById('editor'), {
      onRun: () => this.run(),
      onInput: () => { this._hideError(); },
      getSchema: () => ({ tables: this.state.tables }),
    });
    this.editor.setValue(`-- Load a file to begin, or press "Load sample data".\nSELECT * FROM orders LIMIT 50;`);
  }

  _initGrid() {
    this.grid = new ResultGrid(this.el.grid, {
      onSort: (idx) => this._sortBy(idx),
      onSelect: (row, col) => this._showCell(row, col),
      onOpenRow: (row) => this._openRow(row),
    });
  }

  _bindEvents() {
    this.el.runBtn.addEventListener('click', () => this.run());
    this.el.formatBtn.addEventListener('click', () => {
      this.editor.setValue(prettifySql(this.editor.getValue()));
      this.editor.focus();
    });
    this.el.saveQueryBtn.addEventListener('click', () => this._saveCurrentQuery());
    this.el.shareBtn.addEventListener('click', () => this.shareQuery());
    this.el.addData.addEventListener('click', () => this.el.fileInput.click());
    this.el.addData2.addEventListener('click', () => this.el.fileInput.click());
    this.el.pickFile.addEventListener('click', () => this.el.fileInput.click());
    this.el.fileInput.addEventListener('change', () => {
      if (this.el.fileInput.files?.length) this.loadFiles([...this.el.fileInput.files]);
      this.el.fileInput.value = '';
    });
    this.el.loadSample.addEventListener('click', () => this.loadSample());
    this.el.loadSample2.addEventListener('click', () => this.loadSample());
    this.el.clearHistory.addEventListener('click', () => {
      settings.clearHistory();
      this._renderHistory();
      this.toast('History cleared');
    });
    this.el.planPill.addEventListener('click', () => this.openUpgrade());
    this.el.shortcutsBtn.addEventListener('click', () => this.openShortcuts());
    this.el.exportWorkspace.addEventListener('click', () => this._exportWorkspace());
    this.el.importWorkspace.addEventListener('click', () => this._importWorkspace());
    this.el.exampleSelect.addEventListener('change', () => {
      const item = this._examples.find((x) => x.name === this.el.exampleSelect.value);
      if (item) {
        this.editor.setValue(item.sql);
        this.state.chartSpec = item.chart ? { ...item.chart } : null;
        this.run();
      }
      this.el.exampleSelect.value = '';
    });
    for (const tab of this.el.tabs) {
      tab.addEventListener('click', () => this.setTab(tab.dataset.tab));
    }
    window.addEventListener('keydown', (event) => this._globalKeydown(event));
    this._bindDragAndDrop();
    this._bindPaste();
  }

  _globalKeydown(event) {
    const meta = event.metaKey || event.ctrlKey;
    if (meta && event.key === 'Enter') {
      event.preventDefault();
      this.run();
      return;
    }
    if (meta && event.key.toLowerCase() === 's') {
      event.preventDefault();
      this._saveCurrentQuery();
      return;
    }
    if (meta && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.editor.focus();
      return;
    }
    if (meta && event.key.toLowerCase() === 'c' && document.activeElement?.classList?.contains('grid')) {
      const value = this.grid.selectedValue();
      if (value !== null) {
        copyText(formatCell(value)).then(() => this.toast('Cell copied'));
      }
    }
  }

  _bindDragAndDrop() {
    let depth = 0;
    const show = (on) => {
      const card = this.el.emptyState.querySelector('.drop-card');
      if (card) card.classList.toggle('dragover', on);
      if (on) this.el.emptyState.hidden = false;
    };
    window.addEventListener('dragenter', (event) => {
      if (!event.dataTransfer?.types?.includes('Files')) return;
      depth++;
      show(true);
    });
    window.addEventListener('dragleave', () => {
      depth = Math.max(0, depth - 1);
      if (!depth) show(false);
      this._updateEmptyState();
    });
    window.addEventListener('dragover', (event) => {
      if (event.dataTransfer?.types?.includes('Files')) event.preventDefault();
    });
    window.addEventListener('drop', (event) => {
      if (!event.dataTransfer?.files?.length) return;
      event.preventDefault();
      depth = 0;
      show(false);
      this.loadFiles([...event.dataTransfer.files]);
      this._updateEmptyState();
    });
  }

  _bindPaste() {
    window.addEventListener('paste', (event) => {
      const target = event.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const text = event.clipboardData?.getData('text/plain') || '';
      if (text.split('\n').length < 2) return;
      const delimiter = [',', '\t'].find((d) => text.split('\n')[0].includes(d));
      if (!delimiter) return;
      event.preventDefault();
      this.loadText(text, `pasted_${this.state.tables.length + 1}.csv`);
    });
  }

  /* -------------------------------------------------------------- loading */
  async loadFiles(files) {
    for (const file of files) {
      if (file.size > 120 * 1024 * 1024) {
        this.toast(`${file.name} is larger than 120 MB — that is more than a browser tab can hold.`, 'bad');
        continue;
      }
      try {
        const text = await file.text();
        this.loadText(text, file.name, file.size);
      } catch (err) {
        this.toast(`Could not read ${file.name}: ${err.message}`, 'bad');
      }
    }
  }

  loadText(text, filename, size) {
    const limit = (this.state.pro ? LIMITS.proRows : LIMITS.freeRows);
    const looksJSON = /\.(json|ndjson|jsonl)$/i.test(filename) || /^\s*[[{]/.test(text.slice(0, 200));
    let table;
    try {
      table = looksJSON
        ? tableFromJSON(text, filename)
        : tableFromCSV(text, filename, { maxRows: limit + 2 });
    } catch (err) {
      this.toast(`Could not parse ${filename}: ${err.message}`, 'bad');
      return;
    }

    let truncated = false;
    if (table.rows.length > limit) {
      truncated = true;
      table.rows = table.rows.slice(0, limit);
    }
    if (size) table.meta.bytes = size;

    let name = normalizeTableName(table.name);
    let n = 2;
    while (this.state.tables.some((t) => t.name === name)) name = `${normalizeTableName(table.name)}_${n++}`;
    table.name = name;

    this.state.tables.push(table);
    this.state.activeTable = table;
    this._renderSidebar();
    this._updateEmptyState();
    this._renderTableTabs();

    const warnings = (table.meta.warnings || []).filter((w) => !/^Only the first .* rows were loaded/.test(w));
    if (truncated) {
      warnings.unshift(`Only the first ${formatCount(limit)} rows were loaded — the rest of ${filename} was skipped${this.state.pro ? '' : ' (Free limit: 50,000 rows per file)'}.`);
    }
    this.toast(`${table.name}: ${formatCount(table.rows.length)} rows × ${table.columns.length} columns${warnings.length ? ' · see status bar' : ''}`, warnings.length ? 'warn' : 'good');
    this.state.notice = warnings.join(' ');
    table.meta.rowCount = table.rows.length;
    this._renderStatus();

    const query = `SELECT *\nFROM ${table.name}\nLIMIT 50;`;
    this.editor.setValue(query);
    this.state.chartSpec = null;
    this.run();
    if (!this.state.pro && truncated) {
      this.toast('Hit the Free row limit — click “Free” in the top bar to unlock 500,000 rows.', 'warn');
    }
    return table;
  }

  loadSample() {
    const hasSample = this.state.tables.some((t) => t.name === 'orders');
    if (hasSample) {
      this.toast('Sample data is already loaded');
      return;
    }
    const sample = createSampleData();
    for (const table of sample.tables) {
      let name = table.name;
      let n = 2;
      while (this.state.tables.some((t) => t.name === name)) name = `${table.name}_${n++}`;
      table.name = name;
      this.state.tables.push(table);
    }
    this.state.activeTable = this.state.tables[0];
    this.state.sampleLoaded = true;
    this._examples = sample.queries.map((q, i) => ({ ...q, tables: ['orders', 'customers'], auto: false }));
    this._populateExamples(this._examples);
    this._renderSidebar();
    this._renderTableTabs();
    this._updateEmptyState();
    this.editor.setValue(sample.queries[0].sql);
    this.state.chartSpec = sample.queries[0].chart || null;
    this.run();
    this.toast('Sample data loaded — 6,000 orders, 900 customers', 'good');
  }

  /* ----------------------------------------------------------------- run */
  run() {
    if (this.editor) this.editor._closePopup();
    const sql = this.editor.getValue().trim();
    if (!sql) return;
    if (!this.state.tables.length) {
      this._updateEmptyState();
      this.toast('Load a CSV or JSON file first — or try the sample data.', 'warn');
      return;
    }
    const started = performance.now();
    try {
      const result = runQuery(sql, this.state.tables);
      const elapsed = performance.now() - started;
      this.state.result = result;
      this.state.viewRows = result.rows;
      this.state.sort = null;
      this.state.lastSql = sql;
      this._hideError();
      this.grid.setData(result.columns, result.rows, { sort: null });
      this.el.gridEmpty.hidden = result.rows.length !== 0;
      this.el.grid.style.display = result.rows.length ? '' : 'none';
      this._renderStatus(elapsed);
      this._renderResultActions();

      const auto = suggestChart(result.columns, result.rows);
      if (!this.state.chartSpec || !this._specFits(this.state.chartSpec, result.columns)) {
        this.state.chartSpec = auto;
      }
      this.state.chartSpec = this._resolveSpec(this.state.chartSpec || auto, result.columns);
      if (this.state.tab === 'chart') this._renderChart();
      if (this.state.tab === 'profile') this._renderProfile();

      pushHistory(sql);
      this._renderHistory();
    } catch (err) {
      this._showError(err, sql);
    }
  }

  _specFits(spec, columns) {
    if (!spec) return false;
    const resolve = (value) => {
      if (typeof value === 'number') return value;
      return columns.findIndex((c) => c.name.toLowerCase() === String(value).toLowerCase());
    };
    const x = resolve(spec.x);
    const y = resolve(spec.y);
    return x >= 0 && y >= 0 && x < columns.length && y < columns.length && columns[y].type === 'number';
  }

  /** Chart specs may name columns ("revenue") or index them (2). Normalise to indexes. */
  _resolveSpec(spec, columns) {
    if (!columns.length) return spec;
    const resolve = (value, fallback) => {
      if (typeof value === 'number' && value >= 0 && value < columns.length) return value;
      if (typeof value === 'string') {
        const i = columns.findIndex((c) => c.name.toLowerCase() === value.toLowerCase());
        if (i >= 0) return i;
      }
      return fallback;
    };
    const numeric = columns.findIndex((c) => c.type === 'number');
    const x = resolve(spec?.x, 0);
    const y = resolve(spec?.y, numeric >= 0 ? numeric : Math.min(1, columns.length - 1));
    const title = spec?.title || `${columns[y]?.name ?? ''} by ${columns[x]?.name ?? ''}`;
    return { ...(spec || {}), type: spec?.type || 'bar', x, y, title };
  }

  _showError(err, sql) {
    const bar = this.el.errorBar;
    bar.hidden = false;
    const position = typeof err.position === 'number' ? err.position : null;
    const message = err.message || String(err);
    let caret = '';
    if (position !== null) {
      const before = sql.slice(0, position);
      const line = before.split('\n').length;
      const lineStart = before.lastIndexOf('\n') + 1;
      const col = position - lineStart;
      const text = sql.split('\n')[line - 1] || '';
      caret = `\n${text}\n${' '.repeat(Math.max(0, col))}^`;
    }
    const kind = err.kind && err.kind !== 'syntax' ? ` (${err.kind})` : '';
    bar.innerHTML = `<span aria-hidden="true">✕</span><div><div>${escapeHtml(message)}${kind}</div>${caret ? `<pre class="pos">${escapeHtml(caret)}</pre>` : ''}</div>`;
    bar.scrollIntoView({ block: 'nearest' });
    this._renderStatus();
  }

  _hideError() { this.el.errorBar.hidden = true; }

  setTab(tab) {
    this.state.tab = tab;
    for (const button of this.el.tabs) {
      const active = button.dataset.tab === tab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    }
    for (const [key, body] of Object.entries(this.el.tabBodies)) body.hidden = key !== tab;
    this._renderResultActions();
    this._renderStatus();
    if (tab === 'chart') this._renderChart();
    if (tab === 'profile') this._renderProfile();
  }

  /* --------------------------------------------------------------- render */
  _renderStatus(elapsed) {
    if (this.state.tab === 'profile') {
      const table = this.state.tables.find((t) => t.name === (this.state.profileTableName || this.state.activeTable?.name)) || this.state.tables[0];
      if (table) {
        this.el.statusBar.innerHTML = `<span class="mono">${formatCount(table.rows.length)}</span> rows <span class="dot-sep">·</span> <span class="mono">${table.columns.length}</span> columns<span class="dot-sep">·</span><span>profiled from <span class="mono">${table.name}</span></span><span class="spacer"></span><span>${this.state.pro ? 'Pro' : 'Free'} plan</span>`;
        return;
      }
    }
    const result = this.state.result;
    const parts = [];
    if (result.columns.length) {
      parts.push(`<span class="mono">${formatCount(result.rows.length)}</span> rows`);
      parts.push(`<span class="dot-sep">·</span><span class="mono">${result.columns.length}</span> columns`);
      const ms = elapsed ?? result.elapsedMs;
      if (ms !== undefined) parts.push(`<span class="dot-sep">·</span><span class="ok">${formatDuration(ms)}</span>`);
    } else {
      parts.push('Ready');
    }
    if (this.state.notice) {
      parts.push(`<span class="dot-sep">·</span><span class="warn">${escapeHtml(this.state.notice)}</span>`);
    }
    const right = this.state.pro
      ? 'Pro · up to 500,000 rows per file'
      : 'Free · 50,000 rows per file';
    this.el.statusBar.innerHTML = `${parts.join(' ')}<span class="spacer"></span><span>${escapeHtml(right)}</span>`;
  }

  _renderResultActions() {
    const host = this.el.resultActions;
    host.innerHTML = '';
    if (this.state.tab === 'profile') {
      const select = document.createElement('select');
      select.className = 'select-sm';
      for (const table of this.state.tables) {
        const option = document.createElement('option');
        option.value = table.name;
        option.textContent = table.name;
        option.selected = table.name === (this.state.profileTableName || this.state.activeTable?.name);
        select.appendChild(option);
      }
      select.addEventListener('change', () => {
        this.state.profileTableName = select.value;
        this._renderProfile();
      });
      host.appendChild(select);
      return;
    }
    if (this.state.tab === 'chart') {
      const svgBtn = button('SVG', () => this._exportChart('svg'));
      const pngBtn = button(this.state.pro ? 'PNG 2×' : 'PNG', () => this._exportChart('png'));
      host.append(svgBtn, pngBtn);
      return;
    }
    const copyBtn = button('Copy', () => this._copyResult());
    const exportBtn = button('Export', () => this.openExport());
    exportBtn.classList.add('btn-primary');
    host.append(copyBtn, exportBtn);
  }

  _renderTableTabs() {
    const host = this.el.tableTabs;
    host.innerHTML = '';
    for (const table of this.state.tables) {
      const tab = document.createElement('div');
      tab.className = `table-tab${this.state.activeTable?.name === table.name ? ' is-active' : ''}`;
      tab.setAttribute('role', 'tab');
      const name = document.createElement('span');
      name.textContent = table.name;
      const rows = document.createElement('span');
      rows.className = 'rows';
      rows.textContent = formatCount(table.rows.length);
      const close = document.createElement('button');
      close.className = 'x';
      close.type = 'button';
      close.title = `Close ${table.name}`;
      close.textContent = '×';
      close.addEventListener('click', (event) => {
        event.stopPropagation();
        this._closeTable(table);
      });
      tab.append(name, rows, close);
      tab.addEventListener('click', () => {
        this.state.activeTable = table;
        this._renderTableTabs();
        this._renderSidebar();
        this.editor.insertAtCursor(table.name);
        this.editor.focus();
        if (this.state.tab === 'profile') this._renderProfile();
      });
      host.appendChild(tab);
    }
  }

  _closeTable(table) {
    this.state.tables = this.state.tables.filter((t) => t !== table);
    if (this.state.activeTable === table) this.state.activeTable = this.state.tables[0] || null;
    this._renderTableTabs();
    this._renderSidebar();
    this._updateEmptyState();
    if (!this.state.tables.length) {
      this.state.result = { columns: [], rows: [] };
      this.grid.setData([], []);
      this._renderStatus();
      this._renderResultActions();
    }
  }

  _renderSidebar() {
    const host = this.el.schemaList;
    host.innerHTML = '';
    if (!this.state.tables.length) {
      host.innerHTML = '<p class="list-empty">No tables yet</p>';
    }
    for (const table of this.state.tables) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `schema-table${this.state.activeTable?.name === table.name ? ' is-active' : ''}`;
      row.innerHTML = `<span class="tname">${escapeHtml(table.name)}</span><span class="trows">${compactNumber(table.rows.length)}×${table.columns.length}</span>`;
      row.title = `${table.name} — ${formatCount(table.rows.length)} rows`;
      row.addEventListener('click', () => {
        this.state.activeTable = table;
        this._renderSidebar();
        this._renderTableTabs();
        this.editor.insertAtCursor(table.name);
        this.editor.focus();
        if (this.state.tab === 'profile') this._renderProfile();
      });
      host.appendChild(row);

      if (this.state.activeTable?.name === table.name) {
        const cols = document.createElement('div');
        cols.className = 'schema-cols';
        for (const col of table.columns) {
          const colBtn = document.createElement('button');
          colBtn.type = 'button';
          colBtn.className = 'schema-col';
          colBtn.innerHTML = `<span>${escapeHtml(col.name)}</span><span class="ctype">${col.type}</span>`;
          colBtn.title = `Insert ${col.name}`;
          colBtn.addEventListener('click', () => {
            this.editor.insertAtCursor(col.name);
            this.editor.focus();
          });
          cols.appendChild(colBtn);
        }
        host.appendChild(cols);
      }
    }
    this._renderSaved();
    this._renderHistory();
  }

  _renderSaved() {
    const host = this.el.savedList;
    host.innerHTML = '';
    const list = settings.savedQueries;
    if (!list.length) {
      host.innerHTML = '<p class="list-empty">Save a query with ⌘S</p>';
      return;
    }
    for (const item of list) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'list-item';
      row.innerHTML = `<span>${escapeHtml(item.name)}</span>`;
      row.title = item.sql;
      row.addEventListener('click', () => {
        this.editor.setValue(item.sql);
        this.run();
      });
      host.appendChild(row);
    }
  }

  _renderHistory() {
    const host = this.el.historyList;
    host.innerHTML = '';
    const list = settings.history.slice(0, 8);
    if (!list.length) {
      host.innerHTML = '<p class="list-empty">Queries you run show up here</p>';
      return;
    }
    for (const item of list) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'list-item';
      const flat = item.sql.replace(/\s+/g, ' ').slice(0, 46);
      row.innerHTML = `<span class="mono">${escapeHtml(flat)}</span>`;
      row.title = item.sql;
      row.addEventListener('click', () => {
        this.editor.setValue(item.sql);
        this.run();
      });
      host.appendChild(row);
    }
  }

  /* ---------------------------------------------------------------- chart */
  _renderChart() {
    const host = this.el.chartStage;
    const controls = this.el.chartControls;
    const result = this.state.result;
    controls.innerHTML = '';
    if (!result.columns.length) {
      host.innerHTML = '<p class="chart-empty">Run a query first — the chart is drawn from the current result.</p>';
      return;
    }
    let spec = this.state.chartSpec;
    if (!spec) spec = suggestChart(result.columns, result.rows) || { type: 'bar', x: 0, y: 0 };
    spec = this._resolveSpec(spec, result.columns);
    this.state.chartSpec = spec;

    const seg = document.createElement('div');
    seg.className = 'seg';
    for (const type of ['bar', 'line', 'area', 'scatter', 'donut']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = type;
      b.classList.toggle('is-active', spec.type === type);
      b.addEventListener('click', () => {
        this.state.chartSpec = { ...this.state.chartSpec, type };
        this._renderChart();
      });
      seg.appendChild(b);
    }
    controls.appendChild(seg);

    controls.appendChild(selectControl('X axis', result.columns, spec.x, (value) => {
      this.state.chartSpec = { ...this.state.chartSpec, x: value };
      this._renderChart();
    }));
    controls.appendChild(selectControl('Y axis', result.columns, spec.y, (value) => {
      this.state.chartSpec = { ...this.state.chartSpec, y: value };
      this._renderChart();
    }, true));

    const auto = document.createElement('button');
    auto.className = 'btn btn-ghost btn-xs';
    auto.textContent = 'Auto';
    auto.addEventListener('click', () => {
      this.state.chartSpec = suggestChart(result.columns, result.rows);
      this._renderChart();
    });
    controls.appendChild(auto);

    const rendered = (() => {
      try {
        return renderChart(result, this.state.chartSpec, {
          width: Math.max(520, Math.min(1240, host.clientWidth - 32 || 900)),
          height: 420,
          theme: chartTheme(),
        });
      } catch (err) {
        return { svg: '', empty: true, reason: `Could not draw this chart: ${err.message}` };
      }
    })();
    if (rendered.empty) {
      host.innerHTML = `<p class="chart-empty">${escapeHtml(rendered.reason || 'Not enough numeric data to draw this chart. Pick a numeric column for Y.')}</p>`;
      this._currentSvg = '';
      return;
    }
    this._currentSvg = rendered.svg;
    host.innerHTML = rendered.svg;
  }

  async _exportChart(format) {
    if (!this._currentSvg) {
      this._renderChart();
      if (!this._currentSvg) { this.toast('Nothing to export yet', 'warn'); return; }
    }
    const base = safeFilename(`sieve-${this.state.chartSpec?.type || 'chart'}-${new Date().toISOString().slice(0, 10)}`);
    if (format === 'svg') {
      downloadText(`${base}.svg`, this._currentSvg, 'image/svg+xml');
      this.toast('SVG downloaded');
      return;
    }
    const scale = this.state.pro ? 2 : 1;
    try {
      const blob = await svgToPngBlob(this._currentSvg, scale);
      downloadBlob(`${base}${scale > 1 ? '@2x' : ''}.png`, blob);
      this.toast(`PNG downloaded${scale > 1 ? ' at 2×' : ''}`);
    } catch (err) {
      this.toast(`PNG export failed: ${err.message}`, 'bad');
    }
  }

  /* -------------------------------------------------------------- profile */
  _renderProfile() {
    const host = this.el.profileGrid;
    const name = this.state.profileTableName || this.state.activeTable?.name;
    const table = this.state.tables.find((t) => t.name === name) || this.state.tables[0];
    this._renderResultActions();
    if (!table) {
      host.innerHTML = '<p class="profile-empty">Load a table to see its columns profiled.</p>';
      return;
    }
    this.state.profileTableName = table.name;
    const profile = profileTable(table);
    host.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'profile-note';
    head.style.gridColumn = '1 / -1';
    head.innerHTML = `<span class="mono">${escapeHtml(table.name)}</span> · ${formatCount(profile.rowCount)} rows · ${table.columns.length} columns${profile.sampled < profile.rowCount ? ` · profiled first ${formatCount(profile.sampled)}` : ''}`;
    head.style.color = 'var(--muted)';
    head.style.fontSize = '12px';
    host.appendChild(head);

    for (const col of profile.columns) {
      const card = document.createElement('article');
      card.className = 'profile-card';
      const fill = profile.sampled ? ((profile.sampled - col.nulls) / profile.sampled) * 100 : 0;
      const top = col.top.map((t) => {
        const pct = col.nulls !== undefined && profile.sampled ? (t.count / profile.sampled) * 100 : 0;
        return `<div class="top-value"><span class="tv-label"><span class="tv-bar" style="width:${Math.max(2, Math.min(100, pct))}%"></span><span>${escapeHtml(truncate(t.value, 30))}</span></span><span class="tv-count">${formatCount(t.count)}</span></div>`;
      }).join('');
      card.innerHTML = `
        <header><h4>${escapeHtml(col.name)}</h4><span class="ptype">${col.type}</span></header>
        <div class="pfill">${fill.toFixed(1)}% filled · ${formatCount(col.distinct)} distinct${col.nulls ? ` · ${formatCount(col.nulls)} null` : ''}</div>
        <div class="profile-stats">
          <div>min<b>${col.min === null ? '—' : escapeHtml(truncate(formatCell(col.min), 14))}</b></div>
          <div>max<b>${col.max === null ? '—' : escapeHtml(truncate(formatCell(col.max), 14))}</b></div>
          <div>${col.mean !== null ? 'mean' : 'nulls'}<b>${col.mean !== null ? compactNumber(col.mean) : formatCount(col.nulls)}</b></div>
        </div>
        <div class="top-values">${top}</div>
      `;
      host.appendChild(card);
    }
  }

  /* ------------------------------------------------------------- exports */
  _copyResult() {
    const result = this.state.result;
    if (!result.rows.length) { this.toast('Nothing to copy', 'warn'); return; }
    copyText(serialize('tsv', result.columns, result.rows)).then((ok) => {
      this.toast(ok ? `Copied ${formatCount(result.rows.length)} rows as TSV` : 'Copy failed — your browser blocked it', ok ? 'good' : 'bad');
    });
  }

  openExport() {
    const result = this.state.result;
    if (!result.columns.length) { this.toast('Run a query first', 'warn'); return; }
    const body = document.createElement('div');
    body.className = 'export-list';
    body.innerHTML = `<p>${formatCount(result.rows.length)} rows × ${result.columns.length} columns. Everything is generated in this tab.</p>`;
    const grid = document.createElement('div');
    grid.style.display = 'grid';
    grid.style.gap = '6px';
    for (const format of FORMATS) {
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.gap = '6px';
      const dl = document.createElement('button');
      dl.className = 'btn btn-ghost btn-sm';
      dl.style.flex = '1';
      dl.style.justifyContent = 'space-between';
      dl.innerHTML = `<span>${format.label}</span><span style="color:var(--dim);font-family:var(--mono)">.${format.ext}</span>`;
      dl.addEventListener('click', () => {
        const text = serialize(format.id, result.columns, result.rows, { tableName: this.state.activeTable?.name });
        downloadText(`${safeFilename(this.state.activeTable?.name || 'result')}-${new Date().toISOString().slice(0, 10)}.${format.ext}`, text, format.mime);
        this.toast(`${format.label} downloaded`, 'good');
      });
      const copy = document.createElement('button');
      copy.className = 'btn btn-ghost btn-sm';
      copy.textContent = 'Copy';
      copy.addEventListener('click', () => {
        const text = serialize(format.id, result.columns, result.rows, { tableName: this.state.activeTable?.name });
        copyText(text).then((ok) => this.toast(ok ? `Copied as ${format.label}` : 'Copy blocked by the browser', ok ? 'good' : 'bad'));
      });
      row.append(dl, copy);
      grid.appendChild(row);
    }
    body.appendChild(grid);

    if (this.state.pro && this.state.tables.length) {
      const batch = document.createElement('button');
      batch.className = 'btn btn-ghost btn-sm';
      batch.textContent = `Batch CSV: all ${this.state.tables.length} tables`;
      batch.style.marginTop = '4px';
      batch.addEventListener('click', () => this._batchExport());
      body.appendChild(batch);
    } else if (!this.state.pro) {
      const pro = document.createElement('button');
      pro.className = 'btn btn-ghost btn-sm';
      pro.textContent = 'Pro: batch export every table';
      pro.addEventListener('click', () => this.openUpgrade('Batch export'));
      body.appendChild(pro);
    }

    this.openModal({
      title: 'Export results',
      body,
      footer: [buttonEl('Close', 'btn btn-ghost', () => this.closeModal())],
    });
  }

  _batchExport() {
    const stamp = new Date().toISOString().slice(0, 10);
    this.state.tables.forEach((table, index) => {
      const columns = table.columns;
      const rows = table.rows.map((row) => columns.map((c) => row[c.name] ?? null));
      setTimeout(() => {
        downloadText(`${safeFilename(table.name)}-${stamp}.csv`, serialize('csv', columns, rows), 'text/csv');
      }, index * 250);
    });
    this.toast(`Downloading ${this.state.tables.length} CSV files`, 'good');
  }

  _exportWorkspace() {
    if (!this.state.pro) { this.openUpgrade('Workspace backup'); return; }
    const payload = {
      app: 'sieve',
      version: 1,
      exportedAt: new Date().toISOString(),
      savedQueries: settings.savedQueries,
      history: settings.history.slice(0, 20),
    };
    downloadText(`sieve-workspace-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json');
    this.toast('Workspace saved (queries only — your data never leaves the tab)', 'good');
  }

  _importWorkspace() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!Array.isArray(data.savedQueries)) throw new Error('No saved queries in this file');
        settings.savedQueries = data.savedQueries;
        if (Array.isArray(data.history)) settings.history = data.history;
        this._renderSaved();
        this._renderHistory();
        this.toast(`Restored ${data.savedQueries.length} saved queries`, 'good');
      } catch (err) {
        this.toast(`Could not restore: ${err.message}`, 'bad');
      }
    });
    input.click();
  }

  /* -------------------------------------------------------------- saving */
  _saveCurrentQuery() {
    const sql = this.editor.getValue().trim();
    if (!sql) return;
    if (!this.state.pro && settings.savedQueries.length >= LIMITS.freeSavedQueries) {
      this.openUpgrade('Unlimited saved queries');
      return;
    }
    const body = document.createElement('div');
    body.innerHTML = `<div class="field"><label for="q-name">Name</label><input id="q-name" value="${escapeHtml(this._suggestName(sql))}" maxlength="60" /></div>`;
    const input = body.querySelector('input');
    this.openModal({
      title: 'Save query',
      body,
      footer: [
        buttonEl('Cancel', 'btn btn-ghost', () => this.closeModal()),
        buttonEl('Save', 'btn btn-primary', () => {
          const name = input.value.trim() || 'Untitled query';
          saveQuery(name, sql);
          this._renderSaved();
          this.closeModal();
          this.toast(`Saved "${name}"`, 'good');
        }),
      ],
    });
    setTimeout(() => { input.focus(); input.select(); }, 30);
  }

  _suggestName(sql) {
    const match = sql.match(/--\s*(.+)/);
    if (match) return match[1].trim().slice(0, 50);
    const from = sql.match(/FROM\s+([\w."`]+)/i);
    return from ? `${from[1]} query` : `Query ${settings.savedQueries.length + 1}`;
  }

  /* ------------------------------------------------------------- licence */
  /** A Gumroad key (XXXX-XXXX-XXXX-XXXX) is checked with Gumroad once; an SV1 key verifies offline. */
  async _verifyToken(token) {
    const trimmed = String(token || '').trim();
    if (looksLikeGumroadKey(trimmed)) return verifyGumroadLicence(trimmed);
    return verifyLicence(trimmed);
  }

  async _loadLicence() {
    const token = settings.licence;
    if (!token) return;
    if (looksLikeGumroadKey(token)) {
      // Checked with Gumroad when it was applied — trust it on this device without another request.
      const info = settings.licenceInfo || { sub: 'Gumroad customer', plan: 'gumroad' };
      this.state.pro = true;
      this.state.licencedUntil = formatLicenceSummary(info);
      this._renderPlan();
      this._renderStatus();
      return;
    }
    const result = await verifyLicence(token);
    if (result.ok) {
      this.state.pro = true;
      this.state.licencedUntil = formatLicenceSummary(result.payload);
      this._renderPlan();
      this._renderStatus();
    } else {
      this.toast(`Saved licence is not valid: ${result.reason}`, 'bad');
      settings.licence = '';
    }
  }

  _renderPlan() {
    const pill = this.el.planPill;
    pill.textContent = this.state.pro ? 'Pro' : 'Free';
    pill.classList.toggle('is-pro', this.state.pro);
    pill.title = this.state.pro ? `Pro licence — ${this.state.licencedUntil}` : 'Free plan — about Pro';
  }

  openUpgrade(feature) {
    const body = document.createElement('div');
    body.innerHTML = `
      <p>${feature ? `<b>${escapeHtml(feature)}</b> is part of Pro. ` : ''}Sieve is free for everyday files. Pro lifts the row limit to 500,000 rows and adds 2× PNG chart export, batch CSV export of every table and workspace backup.</p>
      <div class="licence-state" id="licence-state">${this.state.pro ? `Pro active — ${escapeHtml(this.state.licencedUntil)}` : 'Free plan — up to 50,000 rows per file'}</div>
      <p style="font-size:13px"><b>$6 a month</b>, cancel any time, or <b>$49 once</b> for a lifetime licence. Checkout is run by Gumroad — your card details never touch this site.</p>
      <div class="upgrade-buy">
        <a class="btn btn-primary btn-sm" id="buy-monthly" href="${GUMROAD_MONTHLY_URL}?wanted=true" target="_blank" rel="noopener">Subscribe — $6/month</a>
        <a class="btn btn-ghost btn-sm" id="buy-lifetime" href="${GUMROAD_LIFETIME_URL}?wanted=true" target="_blank" rel="noopener">Buy once — $49</a>
      </div>
      <p style="font-size:12px">After payment, Gumroad emails a receipt with your licence key (a Gumroad key, or an SV1.… key). Paste it below and press <b>Apply key</b> — the key is checked once and remembered in this browser. Nothing about your files is sent.</p>
      <div class="field">
        <label for="licence-input">Licence key</label>
        <textarea id="licence-input" placeholder="SV1.… or your Gumroad licence key" spellcheck="false">${escapeHtml(settings.licence || '')}</textarea>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-ghost btn-sm" id="try-demo">Use the demo licence</button>
        <button class="btn btn-ghost btn-sm" id="remove-licence">Remove licence</button>
      </div>
    `;
    const modal = this.openModal({
      title: 'Sieve Pro',
      body,
      footer: [
        buttonEl('Close', 'btn btn-ghost', () => this.closeModal()),
        buttonEl('Apply key', 'btn btn-primary', async () => {
          const input = body.querySelector('#licence-input');
          const stateEl = body.querySelector('#licence-state');
          const token = input.value.trim();
          if (looksLikeGumroadKey(token)) {
            stateEl.className = 'licence-state';
            stateEl.textContent = 'Checking the key with Gumroad…';
          }
          const result = await this._verifyToken(token);
          if (result.ok) {
            settings.licence = token;
            settings.licenceInfo = looksLikeGumroadKey(token) ? result.payload : null;
            this.state.pro = true;
            this.state.licencedUntil = formatLicenceSummary(result.payload);
            this._renderPlan();
            this._renderStatus();
            stateEl.className = 'licence-state ok';
            stateEl.textContent = `Pro activated — ${this.state.licencedUntil}`;
            this.toast('Pro activated', 'good');
          } else {
            stateEl.className = 'licence-state bad';
            stateEl.textContent = result.reason;
          }
        }),
      ],
    });
    body.querySelector('#try-demo').addEventListener('click', async () => {
      const result = await verifyLicence(DEMO_LICENCE);
      if (result.ok) {
        body.querySelector('#licence-input').value = DEMO_LICENCE;
        settings.licence = DEMO_LICENCE;
        settings.licenceInfo = null;
        this.state.pro = true;
        this.state.licencedUntil = formatLicenceSummary(result.payload);
        this._renderPlan();
        this._renderStatus();
        const stateEl = body.querySelector('#licence-state');
        stateEl.className = 'licence-state ok';
        stateEl.textContent = `Demo Pro activated — ${this.state.licencedUntil}`;
        this.toast('Demo Pro activated', 'good');
      } else {
        this.toast(result.reason, 'bad');
      }
    });
    body.querySelector('#remove-licence').addEventListener('click', () => {
      settings.licence = '';
      settings.licenceInfo = null;
      this.state.pro = false;
      this.state.licencedUntil = '';
      this._renderPlan();
      this._renderStatus();
      body.querySelector('#licence-state').className = 'licence-state';
      body.querySelector('#licence-state').textContent = 'Free plan — up to 50,000 rows per file';
      this.toast('Licence removed');
    });
    modal.querySelector('#licence-input')?.focus();
  }

  openShortcuts() {
    const body = document.createElement('div');
    body.className = 'shortcut-list';
    body.innerHTML = `
      <div><kbd>⌘ / Ctrl ↵</kbd><span>Run the query</span></div>
      <div><kbd>⌘ / Ctrl S</kbd><span>Save the query</span></div>
      <div><kbd>⌘ / Ctrl K</kbd><span>Focus the editor</span></div>
      <div><kbd>Tab</kbd><span>Accept an autocomplete suggestion</span></div>
      <div><kbd>Esc</kbd><span>Dismiss suggestions</span></div>
      <div><kbd>↑ ↓ ← →</kbd><span>Move around the result grid</span></div>
      <div><kbd>⌘ / Ctrl C</kbd><span>Copy the selected cell</span></div>
      <div><kbd>Drop</kbd><span>Load a CSV or JSON file anywhere</span></div>
    `;
    this.openModal({ title: 'Keyboard shortcuts', body, footer: [buttonEl('Close', 'btn btn-ghost', () => this.closeModal())] });
  }

  /* --------------------------------------------------------------- modal */
  openModal({ title, body, footer }) {
    this.closeModal();
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', title);
    const head = document.createElement('div');
    head.className = 'modal-head';
    head.innerHTML = `<h2>${escapeHtml(title)}</h2>`;
    const close = document.createElement('button');
    close.className = 'icon-btn';
    close.textContent = '✕';
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => this.closeModal());
    head.appendChild(close);
    const bodyEl = document.createElement('div');
    bodyEl.className = 'modal-body';
    bodyEl.append(body);
    const foot = document.createElement('div');
    foot.className = 'modal-foot';
    (footer || []).forEach((b) => foot.appendChild(b));
    modal.append(head, bodyEl);
    if ((footer || []).length) modal.appendChild(foot);
    backdrop.appendChild(modal);
    backdrop.addEventListener('mousedown', (event) => { if (event.target === backdrop) this.closeModal(); });
    document.getElementById('modal-root').appendChild(backdrop);
    this._modal = backdrop;
    this._keyHandler = (event) => { if (event.key === 'Escape') this.closeModal(); };
    window.addEventListener('keydown', this._keyHandler);
    return modal;
  }

  closeModal() {
    if (this._modal) {
      this._modal.remove();
      this._modal = null;
    }
    if (this._keyHandler) {
      window.removeEventListener('keydown', this._keyHandler);
      this._keyHandler = null;
    }
  }

  /* --------------------------------------------------------------- misc */
  _updateEmptyState() {
    this.el.emptyState.hidden = this.state.tables.length > 0;
  }

  _populateExamples(examples) {
    this._examples = examples;
    const select = this.el.exampleSelect;
    select.innerHTML = '<option value="">Examples…</option>';
    for (const item of examples) {
      const option = document.createElement('option');
      option.value = item.name;
      option.textContent = item.name;
      select.appendChild(option);
    }
  }

  _sortBy(idx) {
    const current = this.state.sort;
    const dir = current && current.col === idx && current.dir === 'asc' ? 'desc' : 'asc';
    this.state.sort = { col: idx, dir };
    const rows = this.state.viewRows.slice();
    const typeAware = (a, b) => compareValues(a[idx], b[idx]);
    rows.sort((a, b) => {
      const an = a[idx] === null || a[idx] === undefined;
      const bn = b[idx] === null || b[idx] === undefined;
      if (an && bn) return 0;
      if (an) return 1;
      if (bn) return -1;
      const c = typeAware(a, b) ?? 0;
      return dir === 'asc' ? c : -c;
    });
    this.state.viewRows = rows;
    this.grid.setData(this.state.result.columns, rows, { sort: this.state.sort });
    this.el.gridEmpty.hidden = rows.length !== 0;
  }

  _showCell() {
    // The cell tooltip carries the full value; the status bar stays on totals.
  }

  _openRow() {
    /* reserved for a future row inspector */
  }

  _showUpsellBanner(table) {
    this.toast(`${formatCount(table.rows.length)} rows loaded. Pro lifts the limit to 500,000.`, 'warn');
  }

  /* Deep link: #/app?sample=1&sql=<query>&tab=chart — the SQL rides in the URL. */
  shareQuery() {
    const sql = this.editor.getValue().trim();
    const params = new URLSearchParams();
    if (this.state.sampleLoaded) params.set('sample', '1');
    if (sql) params.set('sql', sql);
    if (this.state.tab && this.state.tab !== 'results') params.set('tab', this.state.tab);
    const query = params.toString();
    const url = `${location.origin}${location.pathname}#/app${query ? `?${query}` : ''}`;
    const title = 'Sieve — SQL for the files on your desk';
    const text = this.state.sampleLoaded
      ? 'Run this SQL on 6,000 sample rows in Sieve — nothing leaves the browser.'
      : 'Open this SQL in Sieve — your files stay in your browser.';
    if (navigator.share) {
      navigator.share({ title, text, url }).then(() => {}).catch((err) => {
        if (err && err.name === 'AbortError') return;
        this._shareCopy(url);
      });
      return;
    }
    this._shareCopy(url);
  }

  _shareCopy(url) {
    const done = () => this.toast('Link copied — the query travels in the URL', 'good');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(done, () => { this._fallbackCopy(url); done(); });
    } else {
      this._fallbackCopy(url);
      done();
    }
  }

  _fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  toast(message, kind = '') {
    const host = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = message;
    host.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'opacity .25s, transform .25s';
      setTimeout(() => el.remove(), 300);
    }, kind === 'bad' ? 6000 : 3600);
  }
}

/* ---------------------------------------------------------------- helpers */
function button(label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn btn-ghost btn-sm';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function buttonEl(label, className, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function selectControl(labelText, columns, selected, onChange, numericOnly = false) {
  const label = document.createElement('label');
  label.textContent = labelText;
  const select = document.createElement('select');
  select.className = 'select-sm';
  columns.forEach((col, idx) => {
    if (numericOnly && col.type !== 'number') return;
    const option = document.createElement('option');
    option.value = String(idx);
    option.textContent = col.name;
    option.selected = idx === selected;
    select.appendChild(option);
  });
  select.addEventListener('change', () => onChange(Number(select.value)));
  label.appendChild(select);
  return label;
}

function chartTheme() {
  const styles = getComputedStyle(document.documentElement);
  const read = (name, fallback) => (styles.getPropertyValue(name) || fallback).trim();
  return {
    text: read('--text', '#e9edf4'),
    muted: read('--muted', '#98a3b6'),
    grid: document.documentElement.dataset.theme === 'light' ? 'rgba(15,23,42,.08)' : 'rgba(255,255,255,.08)',
    axis: document.documentElement.dataset.theme === 'light' ? 'rgba(15,23,42,.2)' : 'rgba(255,255,255,.2)',
  };
}

function truncate(text, max = 40) {
  const s = String(text ?? '');
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
