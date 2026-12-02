/**
 * Virtualized result grid: renders only the visible window, so 100k-row
 * results scroll smoothly without a framework.
 */
import { formatCell } from './format.js';

const ROW_HEIGHT = 30;
const OVERSCAN = 8;
const MIN_COL = 88;
const MAX_COL = 340;

let measureCtx = null;
function measureText(text, font = '12px ui-monospace, SFMono-Regular, Menlo, monospace') {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

function computeWidths(columns, rows) {
  const sample = rows.slice(0, 120);
  return columns.map((col, idx) => {
    let width = measureText(col.name, '600 12px ui-sans-serif, -apple-system, Segoe UI, sans-serif') + 44;
    for (const row of sample) {
      const text = formatCell(row[idx], col.type);
      const w = measureText(text.length > 40 ? text.slice(0, 40) : text) + 28;
      if (w > width) width = w;
    }
    if (col.type === 'number') width = Math.max(width, 96);
    return Math.round(Math.min(MAX_COL, Math.max(MIN_COL, width)));
  });
}

export class ResultGrid {
  constructor(root, options = {}) {
    this.root = root;
    this.options = options;
    this.columns = [];
    this.rows = [];
    this.widths = [];
    this.selected = { row: -1, col: -1 };
    this.sort = null;
    this.windowStart = -1;
    this.windowEnd = -1;
    this.rowHeight = ROW_HEIGHT;
    this._build();
    this._onScroll = () => this._renderWindow();
    this.scrollEl.addEventListener('scroll', this._onScroll, { passive: true });
    this.root.addEventListener('keydown', (event) => this._onKeyDown(event));
    window.addEventListener('resize', () => this._renderWindow(true));
  }

  _build() {
    this.root.innerHTML = '';
    this.root.classList.add('grid');
    this.root.tabIndex = 0;
    this.scrollEl = document.createElement('div');
    this.scrollEl.className = 'grid-scroll';
    this.inner = document.createElement('div');
    this.inner.className = 'grid-inner';
    this.head = document.createElement('div');
    this.head.className = 'grid-head';
    this.head.setAttribute('role', 'row');
    this.viewport = document.createElement('div');
    this.viewport.className = 'grid-viewport';
    this.rowsLayer = document.createElement('div');
    this.rowsLayer.className = 'grid-rows';
    this.viewport.appendChild(this.rowsLayer);
    this.inner.appendChild(this.head);
    this.inner.appendChild(this.viewport);
    this.scrollEl.appendChild(this.inner);
    this.root.appendChild(this.scrollEl);
  }

  setData(columns, rows, options = {}) {
    this.columns = columns || [];
    this.rows = rows || [];
    this.widths = computeWidths(this.columns, this.rows);
    this.selected = { row: this.rows.length ? 0 : -1, col: this.columns.length ? 0 : -1 };
    this.sort = options.sort || null;
    this._fitWidths();
    this._renderHead();
    const totalWidth = this.widths.reduce((a, b) => a + b, 136);
    this.inner.style.width = `${totalWidth}px`;
    this.head.style.gridTemplateColumns = this._template();
    this.viewport.style.height = `${Math.max(this.rows.length * this.rowHeight, 1)}px`;
    this.scrollEl.scrollTop = 0;
    this.windowStart = -1;
    this._renderWindow();
  }

  _template() {
    return `56px ${this.widths.map((w) => `${w}px`).join(' ')}`;
  }

  /** Grow the columns so short results still fill the panel. */
  _fitWidths() {
    if (!this.widths.length) return;
    const available = (this.scrollEl?.clientWidth || 900) - 56;
    const total = this.widths.reduce((a, b) => a + b, 0);
    if (total >= available) return;
    const extra = available - total;
    const capFor = (type) => {
      if (type === 'number') return 170;
      if (type === 'date') return 180;
      if (type === 'boolean') return 110;
      if (type === 'empty') return 110;
      return MAX_COL + 120;
    };
    const capacity = this.widths.map((w, i) => Math.max(0, capFor(this.columns[i]?.type) - w));
    const capacitySum = capacity.reduce((a, b) => a + b, 0);
    if (!capacitySum) return;
    this.widths = this.widths.map((w, i) => Math.round(w + (extra * capacity[i]) / capacitySum));
    const diff = available - this.widths.reduce((a, b) => a + b, 0);
    this.widths[this.widths.length - 1] += diff;
  }

  _renderHead() {
    this.head.innerHTML = '';
    const corner = document.createElement('div');
    corner.className = 'grid-cell grid-head-cell grid-corner';
    corner.textContent = '#';
    this.head.appendChild(corner);

    this.columns.forEach((col, idx) => {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'grid-cell grid-head-cell';
      cell.dataset.col = String(idx);
      cell.title = `${col.name} · ${col.type}`;
      const label = document.createElement('span');
      label.className = 'head-label';
      label.textContent = col.name;
      cell.appendChild(label);
      const kind = document.createElement('span');
      kind.className = `head-type type-${col.type}`;
      kind.textContent = typeGlyph(col.type);
      cell.appendChild(kind);
      if (this.sort && this.sort.col === idx) {
        const arrow = document.createElement('span');
        arrow.className = 'head-sort';
        arrow.textContent = this.sort.dir === 'desc' ? '↓' : '↑';
        cell.appendChild(arrow);
        cell.classList.add('is-sorted');
      }
      cell.addEventListener('click', () => {
        if (this.options.onSort) this.options.onSort(idx);
      });
      this.head.appendChild(cell);
    });
  }

  _renderWindow(force = false) {
    const scrollTop = this.scrollEl.scrollTop;
    const height = this.scrollEl.clientHeight || 420;
    const start = Math.max(0, Math.floor(scrollTop / this.rowHeight) - OVERSCAN);
    const visible = Math.ceil(height / this.rowHeight) + OVERSCAN * 2;
    const end = Math.min(this.rows.length, start + visible);
    if (!force && start === this.windowStart && end === this.windowEnd) return;
    this.windowStart = start;
    this.windowEnd = end;

    const frag = document.createDocumentFragment();
    for (let i = start; i < end; i++) {
      frag.appendChild(this._renderRow(i));
    }
    this.rowsLayer.style.transform = `translateY(${start * this.rowHeight}px)`;
    this.rowsLayer.replaceChildren(frag);
  }

  _renderRow(index) {
    const row = this.rows[index];
    const el = document.createElement('div');
    el.className = 'grid-row';
    el.style.gridTemplateColumns = this._template();
    el.dataset.row = String(index);
    if (index % 2 === 1) el.classList.add('odd');
    if (this.selected.row === index) el.classList.add('is-active-row');

    const num = document.createElement('div');
    num.className = 'grid-cell grid-rownum';
    num.textContent = String(index + 1);
    el.appendChild(num);

    for (let c = 0; c < this.columns.length; c++) {
      const col = this.columns[c];
      const value = row[c];
      const cell = document.createElement('div');
      cell.className = 'grid-cell';
      cell.dataset.col = String(c);
      if (col.type === 'number') cell.classList.add('num');
      if (value === null || value === undefined) cell.classList.add('null');
      else if (col.type === 'date') cell.classList.add('date');
      if (this.selected.row === index && this.selected.col === c) cell.classList.add('is-selected');
      cell.textContent = value === null || value === undefined ? '∅' : formatCell(value, col.type);
      cell.title = value === null || value === undefined ? 'NULL' : String(value);
      el.appendChild(cell);
    }

    el.addEventListener('click', (event) => {
      const target = event.target.closest('.grid-cell');
      const col = target && target.dataset.col !== undefined ? Number(target.dataset.col) : -1;
      this.select(index, col);
      this.root.focus({ preventScroll: true });
      if (this.options.onSelect) this.options.onSelect(index, col);
    });
    el.addEventListener('dblclick', () => {
      if (this.options.onOpenRow) this.options.onOpenRow(index);
    });
    return el;
  }

  select(row, col) {
    if (row === this.selected.row && col === this.selected.col) return;
    this.selected = { row, col };
    const prev = this.rowsLayer.querySelector('.is-selected');
    if (prev) prev.classList.remove('is-selected');
    const prevRow = this.rowsLayer.querySelector('.is-active-row');
    if (prevRow) prevRow.classList.remove('is-active-row');
    const rowEl = this.rowsLayer.querySelector(`[data-row="${row}"]`);
    if (rowEl) {
      rowEl.classList.add('is-active-row');
      const cell = rowEl.querySelector(`[data-col="${col}"]`);
      if (cell) cell.classList.add('is-selected');
    }
    this._scrollIntoView(row, col);
  }

  _scrollIntoView(row, col) {
    const scrollTop = this.scrollEl.scrollTop;
    const height = this.scrollEl.clientHeight;
    const top = row * this.rowHeight;
    if (top < scrollTop) this.scrollEl.scrollTop = top;
    else if (top + this.rowHeight > scrollTop + height) this.scrollEl.scrollTop = top + this.rowHeight - height;
    if (col >= 0 && this.widths[col]) {
      const left = 56 + this.widths.slice(0, col).reduce((a, b) => a + b, 0);
      const right = left + this.widths[col];
      const viewLeft = this.scrollEl.scrollLeft + 56;
      const viewRight = this.scrollEl.scrollLeft + this.scrollEl.clientWidth;
      if (left < viewLeft) this.scrollEl.scrollLeft = Math.max(0, left - 56);
      else if (right > viewRight) this.scrollEl.scrollLeft = right - this.scrollEl.clientWidth;
    }
    this._renderWindow(true);
  }

  selectedValue() {
    const { row, col } = this.selected;
    if (row < 0 || col < 0) return null;
    return this.rows[row] ? this.rows[row][col] : null;
  }

  _onKeyDown(event) {
    const { row, col } = this.selected;
    if (!this.rows.length) return;
    let nextRow = row;
    let nextCol = col;
    switch (event.key) {
      case 'ArrowDown': nextRow = Math.min(this.rows.length - 1, row + 1); break;
      case 'ArrowUp': nextRow = Math.max(0, row - 1); break;
      case 'ArrowRight': nextCol = Math.min(this.columns.length - 1, col + 1); break;
      case 'ArrowLeft': nextCol = Math.max(0, col - 1); break;
      case 'PageDown': nextRow = Math.min(this.rows.length - 1, row + 20); break;
      case 'PageUp': nextRow = Math.max(0, row - 20); break;
      case 'Home': nextRow = 0; break;
      case 'End': nextRow = this.rows.length - 1; break;
      default: return;
    }
    event.preventDefault();
    this.select(nextRow, nextCol);
    if (this.options.onSelect) this.options.onSelect(nextRow, nextCol);
  }
}

function typeGlyph(type) {
  switch (type) {
    case 'number': return '#';
    case 'date': return '◷';
    case 'boolean': return '✓';
    case 'empty': return '·';
    default: return 'T';
  }
}
