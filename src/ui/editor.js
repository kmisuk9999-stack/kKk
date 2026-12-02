/**
 * SQL editor: transparent textarea over a highlighted layer, plus a small
 * autocomplete for tables, columns, functions and keywords.
 */

const KEYWORDS = [
  'SELECT', 'DISTINCT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET',
  'JOIN', 'LEFT JOIN', 'INNER JOIN', 'ON', 'AS', 'AND', 'OR', 'NOT', 'NULL', 'IS', 'IN', 'LIKE',
  'BETWEEN', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'ASC', 'DESC', 'TRUE', 'FALSE',
];

const FUNCTIONS = [
  'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'MEDIAN', 'GROUP_CONCAT',
  'ROUND', 'ABS', 'FLOOR', 'CEIL', 'LOWER', 'UPPER', 'LENGTH', 'TRIM', 'SUBSTR', 'REPLACE',
  'COALESCE', 'NULLIF', 'CONCAT', 'GREATEST', 'LEAST', 'YEAR', 'MONTH', 'DAY',
];

const FUNCTION_SET = new Set(FUNCTIONS);

function escapeHtml(s) {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

export function highlightSql(sql) {
  // A single pass over the source so strings and comments always win.
  const pattern = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^']|'')*'?)("(?:[^"]|"")*"?)|(\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|([(),.;*=<>+\-/%|]+)/gi;
  let out = '';
  let last = 0;
  let m;
  while ((m = pattern.exec(sql))) {
    if (m.index > last) out += escapeHtml(sql.slice(last, m.index));
    const [text, comment, str, ident2, num, word] = m;
    if (comment) out += `<span class="tok-comment">${escapeHtml(comment)}</span>`;
    else if (str) out += `<span class="tok-string">${escapeHtml(str)}</span>`;
    else if (ident2) out += `<span class="tok-ident">${escapeHtml(ident2)}</span>`;
    else if (num) out += `<span class="tok-number">${escapeHtml(num)}</span>`;
    else if (word) {
      const upper = word.toUpperCase();
      if (FUNCTION_SET.has(upper)) out += `<span class="tok-fn">${escapeHtml(word)}</span>`;
      else if (KEYWORDS.includes(upper)) out += `<span class="tok-keyword">${escapeHtml(word)}</span>`;
      else out += escapeHtml(word);
    } else out += escapeHtml(text);
    last = m.index + text.length;
  }
  out += escapeHtml(sql.slice(last));
  return out + '\n';
}

export class SqlEditor {
  constructor(root, options = {}) {
    this.root = root;
    this.options = options;
    this.root.classList.add('editor');
    this.root.innerHTML = `
      <pre class="editor-highlight" aria-hidden="true"><code></code></pre>
      <textarea class="editor-input" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="SQL query"></textarea>
      <div class="editor-autocomplete" hidden></div>
    `;
    this.pre = this.root.querySelector('.editor-highlight');
    this.code = this.root.querySelector('code');
    this.textarea = this.root.querySelector('.editor-input');
    this.popup = this.root.querySelector('.editor-autocomplete');
    this.suggestionIndex = 0;
    this.suggestions = [];

    this.textarea.addEventListener('input', () => {
      this._render();
      this._updateSuggestions();
      if (this.options.onInput) this.options.onInput(this.getValue());
    });
    this.textarea.addEventListener('scroll', () => this._syncScroll());
    this.textarea.addEventListener('keydown', (event) => this._onKeyDown(event));
    this.textarea.addEventListener('blur', () => setTimeout(() => this._closePopup(), 120));
    this.textarea.addEventListener('click', () => this._closePopup());
  }

  getValue() {
    return this.textarea.value;
  }

  setValue(sql) {
    this.textarea.value = sql;
    this._render();
    this._closePopup();
  }

  focus() {
    this.textarea.focus();
  }

  insertAtCursor(text) {
    const { selectionStart, selectionEnd } = this.textarea;
    const value = this.textarea.value;
    this.textarea.value = value.slice(0, selectionStart) + text + value.slice(selectionEnd);
    this.textarea.selectionStart = this.textarea.selectionEnd = selectionStart + text.length;
    this.textarea.focus();
    this._render();
    if (this.options.onInput) this.options.onInput(this.getValue());
  }

  _render() {
    this.code.innerHTML = highlightSql(this.textarea.value);
    this._syncScroll();
  }

  _syncScroll() {
    this.pre.scrollTop = this.textarea.scrollTop;
    this.pre.scrollLeft = this.textarea.scrollLeft;
  }

  _onKeyDown(event) {
    if (!this.popup.hidden && this.suggestions.length) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.suggestionIndex = (this.suggestionIndex + 1) % this.suggestions.length;
        this._paintSuggestions();
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        this.suggestionIndex = (this.suggestionIndex - 1 + this.suggestions.length) % this.suggestions.length;
        this._paintSuggestions();
        return;
      }
      if (event.key === 'Tab' || (event.key === 'Enter' && !event.metaKey && !event.ctrlKey)) {
        event.preventDefault();
        this._acceptSuggestion(this.suggestions[this.suggestionIndex]);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        this._closePopup();
        return;
      }
    }
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      if (this.options.onRun) this.options.onRun();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      this.insertAtCursor('  ');
    }
  }

  _currentWord() {
    const value = this.textarea.value;
    const pos = this.textarea.selectionStart;
    let start = pos;
    while (start > 0 && /[A-Za-z0-9_.]/.test(value[start - 1])) start--;
    return { word: value.slice(start, pos), start, end: pos };
  }

  _updateSuggestions() {
    if (!this.options.getSchema) return;
    const { word, start, end } = this._currentWord();
    if (!word || word.length < 1) { this._closePopup(); return; }
    const before = this.textarea.value.slice(0, start);
    const afterFrom = /(?:from|join)\s+[\w.]*$/i.test(before);
    const dot = word.includes('.');
    const schema = this.options.getSchema();
    const pool = [];

    if (dot) {
      const [tableName, prefix] = word.split('.');
      const table = schema.tables.find((t) => t.name.toLowerCase() === tableName.toLowerCase());
      if (table) {
        for (const col of table.columns) {
          if (col.name.toLowerCase().startsWith(prefix.toLowerCase())) pool.push({ text: `${table.name}.${col.name}`, kind: 'column', hint: col.type });
        }
      }
    } else if (afterFrom) {
      for (const t of schema.tables) {
        if (t.name.toLowerCase().startsWith(word.toLowerCase())) pool.push({ text: t.name, kind: 'table', hint: `${t.columns.length} columns` });
      }
    } else {
      for (const t of schema.tables) {
        if (t.name.toLowerCase().startsWith(word.toLowerCase())) pool.push({ text: t.name, kind: 'table', hint: 'table' });
        for (const col of t.columns) {
          if (col.name.toLowerCase().startsWith(word.toLowerCase())) pool.push({ text: col.name, kind: 'column', hint: `${t.name} · ${col.type}` });
        }
      }
      for (const fn of FUNCTIONS) {
        if (fn.toLowerCase().startsWith(word.toLowerCase())) pool.push({ text: `${fn}(`, kind: 'function', hint: 'function' });
      }
      for (const kw of KEYWORDS) {
        if (kw.toLowerCase().startsWith(word.toLowerCase())) pool.push({ text: kw, kind: 'keyword', hint: 'keyword' });
      }
    }

    const seen = new Set();
    this.suggestions = pool.filter((s) => {
      const key = s.kind + ':' + s.text;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 9);

    if (!this.suggestions.length) { this._closePopup(); return; }
    this.suggestionIndex = 0;
    this.pendingRange = { start, end };
    this.popup.hidden = false;
    this._paintSuggestions();
    this._positionPopup();
  }

  _paintSuggestions() {
    this.popup.innerHTML = this.suggestions
      .map((s, i) => `<div class="ac-item ${i === this.suggestionIndex ? 'is-active' : ''}" data-idx="${i}">
        <span class="ac-kind ac-${s.kind}">${s.kind === 'table' ? '▤' : s.kind === 'column' ? '#' : s.kind === 'function' ? 'ƒ' : 'K'}</span>
        <span class="ac-text">${escapeHtml(s.text)}</span>
        <span class="ac-hint">${escapeHtml(s.hint || '')}</span>
      </div>`)
      .join('');
    this.popup.querySelectorAll('.ac-item').forEach((el) => {
      el.addEventListener('mousedown', (event) => {
        event.preventDefault();
        this._acceptSuggestion(this.suggestions[Number(el.dataset.idx)]);
      });
    });
  }

  _acceptSuggestion(suggestion) {
    if (!suggestion || !this.pendingRange) return;
    const { start, end } = this.pendingRange;
    const value = this.textarea.value;
    this.textarea.value = value.slice(0, start) + suggestion.text + value.slice(end);
    this.textarea.selectionStart = this.textarea.selectionEnd = start + suggestion.text.length;
    this._closePopup();
    this._render();
    this.textarea.focus();
    if (this.options.onInput) this.options.onInput(this.getValue());
  }

  _positionPopup() {
    const coords = this._caretCoords();
    const rect = this.root.getBoundingClientRect();
    const left = Math.min(coords.left, rect.width - 300);
    this.popup.style.left = `${Math.max(8, left)}px`;
    this.popup.style.top = `${coords.top + 22}px`;
  }

  _closePopup() {
    this.popup.hidden = true;
    this.suggestions = [];
  }

  _caretCoords() {
    const textarea = this.textarea;
    const style = getComputedStyle(textarea);
    const mirror = document.createElement('div');
    const props = ['boxSizing', 'width', 'height', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'fontFamily', 'fontSize',
      'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform', 'wordSpacing'];
    mirror.style.position = 'absolute';
    mirror.style.visibility = 'hidden';
    mirror.style.whiteSpace = 'pre-wrap';
    mirror.style.wordWrap = 'break-word';
    for (const p of props) mirror.style[p] = style[p];
    mirror.textContent = textarea.value.slice(0, textarea.selectionStart);
    const marker = document.createElement('span');
    marker.textContent = '\u200b';
    mirror.appendChild(marker);
    this.root.appendChild(mirror);
    const left = marker.offsetLeft - textarea.scrollLeft;
    const top = marker.offsetTop - textarea.scrollTop;
    mirror.remove();
    return { left, top };
  }
}

/** Conservative pretty-printer: one clause per line, select list indented. */
export function prettifySql(sql) {
  let text = String(sql).trim();
  if (!text) return text;
  text = text.replace(/\s+/g, ' ');
  const keywords = ['FROM', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT', 'OFFSET', 'LEFT JOIN', 'INNER JOIN', 'JOIN'];
  text = text.replace(new RegExp(`\\s+(${keywords.join('|').replace(/ /g, '\\s+')})\\s+`, 'gi'), (m, kw) => `\n${kw.toUpperCase().replace(/\s+/g, ' ')} `);
  // indent select list on commas at depth 0
  const lines = text.split('\n');
  const out = [];
  for (const line of lines) {
    if (/^SELECT /i.test(line)) {
      const body = line.replace(/^SELECT\s+/i, '');
      const parts = splitTopLevel(body);
      out.push('SELECT ' + parts.map((p, i) => (i === 0 ? p : '       ' + p)).join(',\n'));
    } else {
      out.push(line);
    }
  }
  return out.join('\n').replace(/\s+$/gm, '');
}

function splitTopLevel(text) {
  const parts = [];
  let depth = 0;
  let current = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "'") inString = !inString;
    if (!inString) {
      if (c === '(') depth++;
      if (c === ')') depth--;
      if (c === ',' && depth === 0) { parts.push(current.trim()); current = ''; continue; }
    }
    current += c;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

export { KEYWORDS, FUNCTIONS };
