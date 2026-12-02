/**
 * Sieve — SQL parser (recursive descent)
 * Grammar subset:
 *   SELECT [DISTINCT] <select list> FROM <table> [alias]
 *     [ [INNER|LEFT] JOIN <table> [alias] ON <expr> ]*
 *     [ WHERE <expr> ] [ GROUP BY <expr>[, ...] ] [ HAVING <expr> ]
 *     [ ORDER BY <expr> [ASC|DESC][, ...] ] [ LIMIT n [OFFSET m] | LIMIT m, n ]
 */
import { SqlError, tokenize } from './tokenizer.js';

const CLAUSE = new Set([
  'SELECT', 'DISTINCT', 'AS', 'FROM', 'WHERE', 'GROUP', 'BY', 'HAVING', 'ORDER',
  'LIMIT', 'OFFSET', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'OUTER', 'FULL', 'CROSS',
  'ON', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE', 'BETWEEN', 'ASC', 'DESC',
  'TRUE', 'FALSE', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'NULLS', 'FIRST', 'LAST',
  'ALL', 'UNION', 'EXCEPT', 'INTERSECT', 'WITH', 'USING',
]);

const COMPARISON = new Set(['=', '!=', '<>', '<', '<=', '>', '>=']);

class Parser {
  constructor(input) {
    this.input = input;
    this.tokens = tokenize(input);
    this.pos = 0;
  }

  get token() {
    return this.tokens[this.pos];
  }

  peek(offset = 1) {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  next() {
    return this.tokens[this.pos++];
  }

  isKeyword(word) {
    const t = this.token;
    return t.type === 'ident' && !t.quoted && t.keyword === word;
  }

  matchKeyword(word) {
    if (this.isKeyword(word)) {
      this.pos++;
      return true;
    }
    return false;
  }

  expectKeyword(word) {
    if (!this.matchKeyword(word)) this.fail(`Expected ${word}`);
    return true;
  }

  isPunct(ch) {
    return this.token.type === 'punct' && this.token.value === ch;
  }

  isOp(ch) {
    return this.token.type === 'op' && this.token.value === ch;
  }

  matchPunct(ch) {
    if (this.isPunct(ch)) {
      this.pos++;
      return true;
    }
    return false;
  }

  expectPunct(ch) {
    if (!this.matchPunct(ch)) this.fail(`Expected "${ch}"`);
  }

  fail(message) {
    const t = this.token;
    throw new SqlError(message + (t.type === 'eof' ? ' near end of query' : ` near "${t.text}"`), t.start);
  }

  /** Semicolon-terminated or end of input */
  atEnd() {
    return this.token.type === 'eof' || this.isPunct(';');
  }

  parseStatement() {
    if (this.matchKeyword('WITH')) this.fail('WITH / CTEs are not supported — use a subquery-free query or a view');
    if (!this.isKeyword('SELECT')) {
      const t = this.token;
      if (t.type === 'ident' && ['INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP', 'ALTER'].includes(t.keyword)) {
        throw new SqlError(`${t.keyword} is not available: Sieve queries data in your browser and never writes to it`, t.start, 'unsupported');
      }
      this.fail('A query must start with SELECT');
    }
    const statement = this.parseSelect();
    this.matchPunct(';');
    if (this.token.type !== 'eof') this.fail('Unexpected input after the query');
    return statement;
  }

  parseSelect() {
    this.expectKeyword('SELECT');
    const distinct = this.matchKeyword('DISTINCT');
    if (!distinct && this.matchKeyword('ALL')) { /* ALL is the default */ }

    const columns = [];
    do {
      if (this.isOp('*')) {
        this.next();
        columns.push({ expr: { type: 'star', table: null }, alias: null });
        continue;
      }
      // table.*
      if (
        this.token.type === 'ident' &&
        this.peek().type === 'punct' && this.peek().value === '.' &&
        this.peek(2).type === 'op' && this.peek(2).value === '*'
      ) {
        const table = this.next().value;
        this.next();
        this.next();
        columns.push({ expr: { type: 'star', table }, alias: null });
        continue;
      }
      const expr = this.parseExpression();
      let alias = null;
      if (this.matchKeyword('AS')) {
        alias = this.parseIdentifier('column alias');
      } else if (this.isAliasCandidate()) {
        alias = this.next().value;
      }
      columns.push({ expr, alias });
    } while (this.matchPunct(','));

    const from = this.matchKeyword('FROM') ? this.parseFrom() : null;

    let where = null;
    let groupBy = [];
    let having = null;
    let orderBy = [];
    let limit = null;
    let offset = 0;

    if (this.matchKeyword('WHERE')) where = this.parseExpression();
    if (this.matchKeyword('GROUP')) {
      this.expectKeyword('BY');
      groupBy = this.parseExpressionList();
    }
    if (this.matchKeyword('HAVING')) having = this.parseExpression();

    if (this.isKeyword('ORDER')) {
      this.next();
      this.expectKeyword('BY');
      do {
        const expr = this.parseExpression();
        let dir = 'asc';
        if (this.matchKeyword('DESC')) dir = 'desc';
        else this.matchKeyword('ASC');
        if (this.matchKeyword('NULLS')) {
          if (!this.matchKeyword('FIRST')) this.expectKeyword('LAST');
        }
        orderBy.push({ expr, dir });
      } while (this.matchPunct(','));
    }

    if (this.matchKeyword('LIMIT')) {
      const first = this.parseLimitValue();
      if (this.matchPunct(',')) {
        // LIMIT offset, count
        offset = first;
        limit = this.parseLimitValue();
      } else {
        limit = first;
        if (this.matchKeyword('OFFSET')) offset = this.parseLimitValue();
      }
    } else if (this.matchKeyword('OFFSET')) {
      offset = this.parseLimitValue();
      if (this.matchKeyword('LIMIT')) limit = this.parseLimitValue();
    }

    return { type: 'select', distinct, columns, from, where, groupBy, having, orderBy, limit, offset };
  }

  parseLimitValue() {
    const t = this.token;
    if (t.type !== 'number' || !Number.isInteger(t.value) || t.value < 0) {
      this.fail('LIMIT / OFFSET must be a non-negative integer');
    }
    this.next();
    return t.value;
  }

  parseExpressionList() {
    const list = [];
    do {
      list.push(this.parseExpression());
    } while (this.matchPunct(','));
    return list;
  }

  isAliasCandidate() {
    const t = this.token;
    if (t.type !== 'ident') return false;
    if (t.quoted) return true;
    return !CLAUSE.has(t.keyword);
  }

  parseIdentifier(what = 'identifier') {
    const t = this.token;
    if (t.type !== 'ident') this.fail(`Expected ${what}`);
    this.next();
    return t.value;
  }

  parseFrom() {
    let left = this.parseTableRef();
    // comma joins behave as cross joins
    while (true) {
      if (this.matchPunct(',')) {
        const right = this.parseTableRef();
        left = { type: 'join', kind: 'inner', left, right, on: { type: 'literal', value: true } };
        continue;
      }
      let kind = null;
      if (this.isKeyword('JOIN')) {
        this.next();
        kind = 'inner';
      } else if (this.isKeyword('INNER')) {
        this.next();
        this.expectKeyword('JOIN');
        kind = 'inner';
      } else if (this.isKeyword('LEFT')) {
        this.next();
        this.matchKeyword('OUTER');
        this.expectKeyword('JOIN');
        kind = 'left';
      } else if (this.isKeyword('RIGHT') || this.isKeyword('FULL')) {
        this.fail(`${this.token.keyword} JOIN is not supported — swap the tables and use a LEFT JOIN`);
      } else if (this.isKeyword('CROSS')) {
        this.next();
        this.expectKeyword('JOIN');
        kind = 'inner';
      }
      if (!kind) break;
      const right = this.parseTableRef();
      let on = null;
      if (this.matchKeyword('ON')) on = this.parseExpression();
      else if (this.matchKeyword('USING')) {
        const cols = [];
        this.expectPunct('(');
        do { cols.push(this.parseIdentifier('column name')); } while (this.matchPunct(','));
        this.expectPunct(')');
        on = cols
          .map((c) => ({
            type: 'binary',
            op: '=',
            left: { type: 'column', table: left.alias || left.name, name: c },
            right: { type: 'column', table: right.alias || right.name, name: c },
          }))
          .reduce((acc, e) => (acc ? { type: 'logical', op: 'and', left: acc, right: e } : e), null);
      }
      if (!on && kind !== 'inner') this.fail('A LEFT JOIN needs an ON clause');
      left = { type: 'join', kind, left, right, on: on || { type: 'literal', value: true } };
    }
    return left;
  }

  parseTableRef() {
    const name = this.parseIdentifier('table name');
    let alias = null;
    if (this.matchKeyword('AS')) alias = this.parseIdentifier('table alias');
    else if (this.isAliasCandidate() && !this.isKeyword('JOIN') && !this.isKeyword('ON')) alias = this.next().value;
    return { type: 'table', name, alias };
  }

  // ---- expressions -------------------------------------------------------

  parseExpression() {
    return this.parseOr();
  }

  parseOr() {
    let left = this.parseAnd();
    while (this.matchKeyword('OR')) {
      left = { type: 'logical', op: 'or', left, right: this.parseAnd() };
    }
    return left;
  }

  parseAnd() {
    let left = this.parseNot();
    while (this.matchKeyword('AND')) {
      left = { type: 'logical', op: 'and', left, right: this.parseNot() };
    }
    return left;
  }

  parseNot() {
    if (this.matchKeyword('NOT')) {
      return { type: 'unary', op: 'not', arg: this.parseNot() };
    }
    return this.parseComparison();
  }

  parseComparison() {
    let left = this.parseAdditive();

    // IS [NOT] NULL
    if (this.isKeyword('IS')) {
      this.next();
      const not = this.matchKeyword('NOT');
      if (this.matchKeyword('NULL')) return { type: 'isnull', arg: left, not };
      if (this.matchKeyword('TRUE') || this.matchKeyword('FALSE')) {
        const value = this.tokens[this.pos - 1].keyword === 'TRUE';
        return { type: 'binary', op: '=', left, right: { type: 'literal', value } };
      }
      this.fail('Expected NULL after IS');
    }

    // [NOT] BETWEEN / IN / LIKE
    let not = false;
    if (this.isKeyword('NOT') && ['BETWEEN', 'IN', 'LIKE'].includes(this.peek().keyword)) {
      this.next();
      not = true;
    }
    if (this.matchKeyword('BETWEEN')) {
      const low = this.parseAdditive();
      this.expectKeyword('AND');
      const high = this.parseAdditive();
      return { type: 'between', arg: left, low, high, not };
    }
    if (this.matchKeyword('IN')) {
      this.expectPunct('(');
      const list = [];
      if (!this.isPunct(')')) {
        do { list.push(this.parseExpression()); } while (this.matchPunct(','));
      }
      this.expectPunct(')');
      return { type: 'in', arg: left, list, not };
    }
    if (this.matchKeyword('LIKE')) {
      return { type: 'like', arg: left, pattern: this.parseAdditive(), not };
    }

    if (this.token.type === 'op' && COMPARISON.has(this.token.value)) {
      const op = this.next().value === '<>' ? '!=' : this.tokens[this.pos - 1].value;
      const right = this.parseAdditive();
      return { type: 'binary', op, left, right };
    }
    return left;
  }

  parseAdditive() {
    let left = this.parseMultiplicative();
    while (this.token.type === 'op' && (this.token.value === '+' || this.token.value === '-' || this.token.value === '||')) {
      const op = this.next().value;
      left = { type: 'binary', op, left, right: this.parseMultiplicative() };
    }
    return left;
  }

  parseMultiplicative() {
    let left = this.parseUnary();
    while (this.token.type === 'op' && ['*', '/', '%'].includes(this.token.value)) {
      const op = this.next().value;
      left = { type: 'binary', op, left, right: this.parseUnary() };
    }
    return left;
  }

  parseUnary() {
    if (this.isOp('-')) {
      this.next();
      return { type: 'unary', op: '-', arg: this.parseUnary() };
    }
    if (this.isOp('+')) {
      this.next();
      return this.parseUnary();
    }
    return this.parsePrimary();
  }

  parsePrimary() {
    const t = this.token;

    if (t.type === 'number') {
      this.next();
      return { type: 'literal', value: t.value };
    }
    if (t.type === 'string') {
      this.next();
      return { type: 'literal', value: t.value };
    }
    if (this.matchPunct('(')) {
      const inner = this.parseExpression();
      this.expectPunct(')');
      return inner;
    }

    if (t.type === 'ident' && !t.quoted) {
      if (t.keyword === 'NULL') { this.next(); return { type: 'literal', value: null }; }
      if (t.keyword === 'TRUE') { this.next(); return { type: 'literal', value: true }; }
      if (t.keyword === 'FALSE') { this.next(); return { type: 'literal', value: false }; }
      if (t.keyword === 'CASE') return this.parseCase();
      // CASE ... END handled above
    }

    if (t.type === 'ident' && !t.quoted && CLAUSE.has(t.keyword) && !(this.peek().type === 'punct' && this.peek().value === '(')) {
      this.fail(`Expected a value, column, or function — "${t.text}" is a reserved word (quote it to use it as a column name)`);
    }

    if (t.type === 'ident') {
      const nameToken = this.next();
      // function call
      if (this.isPunct('(')) {
        this.next();
        const fn = { type: 'func', name: nameToken.value.toLowerCase(), args: [], distinct: false, star: false };
        if (this.isOp('*')) {
          this.next();
          fn.star = true;
        } else if (!this.isPunct(')')) {
          if (this.matchKeyword('DISTINCT')) fn.distinct = true;
          do { fn.args.push(this.parseExpression()); } while (this.matchPunct(','));
        }
        this.expectPunct(')');
        return fn;
      }
      // qualified column
      if (this.isPunct('.')) {
        this.next();
        const col = this.parseIdentifier('column name');
        return { type: 'column', table: nameToken.value, name: col };
      }
      return { type: 'column', table: null, name: nameToken.value };
    }

    if (this.isOp('*')) {
      this.next();
      return { type: 'star', table: null };
    }

    this.fail('Expected a value, column, or function');
  }

  parseCase() {
    this.expectKeyword('CASE');
    const base = this.isKeyword('WHEN') ? null : this.parseExpression();
    const whens = [];
    while (this.matchKeyword('WHEN')) {
      const test = base
        ? { type: 'binary', op: '=', left: base, right: this.parseExpression() }
        : this.parseExpression();
      this.expectKeyword('THEN');
      whens.push({ test, result: this.parseExpression() });
    }
    let elseExpr = null;
    if (this.matchKeyword('ELSE')) elseExpr = this.parseExpression();
    this.expectKeyword('END');
    return { type: 'case', whens, else: elseExpr, base };
  }
}

export function parse(sql) {
  const parser = new Parser(sql);
  return parser.parseStatement();
}

export { SqlError };
