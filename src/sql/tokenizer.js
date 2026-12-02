/**
 * Sieve — SQL tokenizer
 * Zero dependencies. Supports the subset documented in README.md.
 */

const NUM_START = /[0-9]/;
const ID_START = /[A-Za-z_\u00A0-\uFFFF]/;
const ID_PART = /[A-Za-z0-9_$\u00A0-\uFFFF]/;

export class SqlError extends Error {
  constructor(message, position = 0, kind = 'syntax') {
    super(message);
    this.name = 'SqlError';
    this.position = position;
    this.kind = kind;
  }
}

/**
 * @param {string} input
 * @returns {Array<{type: string, value: any, text: string, start: number, end: number}>}
 */
export function tokenize(input) {
  const tokens = [];
  let i = 0;
  const n = input.length;

  const push = (type, value, start, end) => {
    tokens.push({ type, value, text: input.slice(start, end), start, end });
  };

  while (i < n) {
    const ch = input[i];

    // whitespace
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }

    // line comment
    if (ch === '-' && input[i + 1] === '-') {
      while (i < n && input[i] !== '\n') i++;
      continue;
    }

    // block comment
    if (ch === '/' && input[i + 1] === '*') {
      const close = input.indexOf('*/', i + 2);
      if (close === -1) throw new SqlError('Unterminated block comment', i);
      i = close + 2;
      continue;
    }

    // string literal
    if (ch === "'") {
      const start = i;
      i++;
      let value = '';
      let closed = false;
      while (i < n) {
        if (input[i] === "'") {
          if (input[i + 1] === "'") {
            value += "'";
            i += 2;
            continue;
          }
          i++;
          closed = true;
          break;
        }
        if (input[i] === '\\' && input[i + 1] === "'") {
          value += "'";
          i += 2;
          continue;
        }
        value += input[i];
        i++;
      }
      if (!closed) throw new SqlError('Unterminated string literal', start);
      push('string', value, start, i);
      continue;
    }

    // quoted identifier
    if (ch === '"' || ch === '`' || ch === '[') {
      const start = i;
      const closer = ch === '[' ? ']' : ch;
      i++;
      let value = '';
      let closed = false;
      while (i < n) {
        if (input[i] === closer) {
          if (closer !== ']' && input[i + 1] === closer) {
            value += closer;
            i += 2;
            continue;
          }
          i++;
          closed = true;
          break;
        }
        value += input[i];
        i++;
      }
      if (!closed) throw new SqlError('Unterminated quoted identifier', start);
      tokens.push({ type: 'ident', value, quoted: true, text: input.slice(start, i), start, end: i });
      continue;
    }

    // number
    if (NUM_START.test(ch) || (ch === '.' && NUM_START.test(input[i + 1] || ''))) {
      const start = i;
      while (i < n && /[0-9]/.test(input[i])) i++;
      if (input[i] === '.') {
        i++;
        while (i < n && /[0-9]/.test(input[i])) i++;
      }
      if (input[i] === 'e' || input[i] === 'E') {
        const save = i;
        i++;
        if (input[i] === '+' || input[i] === '-') i++;
        if (/[0-9]/.test(input[i] || '')) {
          while (i < n && /[0-9]/.test(input[i])) i++;
        } else {
          i = save;
        }
      }
      const text = input.slice(start, i);
      push('number', Number(text), start, i);
      continue;
    }

    // identifier / keyword
    if (ID_START.test(ch)) {
      const start = i;
      i++;
      while (i < n && ID_PART.test(input[i])) i++;
      const text = input.slice(start, i);
      tokens.push({
        type: 'ident',
        value: text,
        quoted: false,
        keyword: text.toUpperCase(),
        text,
        start,
        end: i,
      });
      continue;
    }

    // multi-char operators
    const two = input.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '<>' || two === '!=' || two === '||' || two === '==') {
      push('op', two === '==' ? '=' : two, i, i + 2);
      i += 2;
      continue;
    }

    if ('=<>+-*/%,().;'.includes(ch)) {
      const type = '(),;.'.includes(ch) ? 'punct' : 'op';
      push(type, ch, i, i + 1);
      i++;
      continue;
    }

    throw new SqlError(`Unexpected character "${ch}"`, i);
  }

  const pos = input.length;
  tokens.push({ type: 'eof', value: null, text: '', start: pos, end: pos });
  return tokens;
}
