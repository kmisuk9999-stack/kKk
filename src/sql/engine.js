/**
 * Sieve — in-browser SQL engine.
 * Works on plain {name, columns:[{name,type}], rows:[{...}]} tables.
 */
import { SqlError } from './tokenizer.js';
import { parse } from './parser.js';

const AGGREGATES = new Set(['count', 'sum', 'avg', 'mean', 'min', 'max', 'group_concat', 'string_agg', 'median']);
const AGG_LABEL = { mean: 'avg', string_agg: 'group_concat' };

/* ------------------------------------------------------------------ values */

export function isNumeric(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function numeric(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'string') {
    const n = Number(value.replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function compareValues(a, b) {
  if (a === null || a === undefined || b === null || b === undefined) return null;
  if (typeof a === 'number' && typeof b === 'number') return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === 'boolean' && typeof b === 'boolean') return a === b ? 0 : a ? 1 : -1;
  // mixed numeric / numeric-looking string
  if (typeof a === 'number' || typeof b === 'number') {
    const na = numeric(a);
    const nb = numeric(b);
    if (na !== null && nb !== null) return na < nb ? -1 : na > nb ? 1 : 0;
  }
  const sa = String(a);
  const sb = String(b);
  if (sa === sb) return 0;
  return sa < sb ? -1 : 1;
}

function truthy(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const s = String(value).toLowerCase();
  return !(s === '' || s === 'false' || s === '0');
}

function likeToRegExp(pattern) {
  let out = '^';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\' && i + 1 < pattern.length) {
      out += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    } else if (c === '%') out += '[\\s\\S]*';
    else if (c === '_') out += '[\\s\\S]';
    else out += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(out + '$', 'i');
}

/* ---------------------------------------------------------------- compiling */

class Source {
  constructor(alias, table) {
    this.alias = alias;
    this.table = table;
    this.columns = new Map(); // lower -> actual name
    for (const col of table.columns) this.columns.set(col.name.toLowerCase(), col.name);
  }
}

function keyFor(source, column) {
  return `${source.alias}.${column}`;
}

class Compiler {
  constructor(sources) {
    this.sources = sources;
    this.inGroup = false;
  }

  resolveColumn(expr) {
    const name = expr.name.toLowerCase();
    if (expr.table) {
      const src = this.sources.find((s) => s.alias.toLowerCase() === expr.table.toLowerCase());
      if (!src) throw new SqlError(`Unknown table or alias "${expr.table}" in column reference`, 0, 'reference');
      const actual = src.columns.get(name);
      if (!actual) throw new SqlError(`Unknown column "${expr.name}" on ${src.alias}`, 0, 'reference');
      return { key: keyFor(src, actual), label: actual, source: src };
    }
    const matches = [];
    for (const src of this.sources) {
      const actual = src.columns.get(name);
      if (actual) matches.push({ key: keyFor(src, actual), label: actual, source: src });
    }
    if (matches.length === 0) throw new SqlError(`Unknown column "${expr.name}"`, 0, 'reference');
    if (matches.length > 1) {
      const where = matches.map((m) => m.source.alias).join(', ');
      throw new SqlError(`Column "${expr.name}" is ambiguous (${where}) — qualify it as alias.${expr.name}`, 0, 'reference');
    }
    return matches[0];
  }

  compile(node) {
    switch (node.type) {
      case 'literal': {
        const v = node.value;
        return () => v;
      }
      case 'column': {
        const { key } = this.resolveColumn(node);
        return (row) => (row == null ? null : row[key] ?? null);
      }
      case 'star':
        throw new SqlError('"*" is only allowed in the select list or COUNT(*)', 0);
      case 'unary': {
        const arg = this.compile(node.arg);
        if (node.op === 'not') return (row, g) => !truthy(arg(row, g));
        return (row, g) => {
          const v = numeric(arg(row, g));
          return v === null ? null : -v;
        };
      }
      case 'logical': {
        const left = this.compile(node.left);
        const right = this.compile(node.right);
        if (node.op === 'and') return (row, g) => truthy(left(row, g)) && truthy(right(row, g));
        return (row, g) => truthy(left(row, g)) || truthy(right(row, g));
      }
      case 'binary': return this.compileBinary(node);
      case 'isnull': {
        const arg = this.compile(node.arg);
        const not = node.not;
        return (row, g) => {
          const v = arg(row, g);
          const isNull = v === null || v === undefined;
          return not ? !isNull : isNull;
        };
      }
      case 'between': {
        const arg = this.compile(node.arg);
        const low = this.compile(node.low);
        const high = this.compile(node.high);
        const not = node.not;
        return (row, g) => {
          const v = arg(row, g);
          const c1 = compareValues(v, low(row, g));
          const c2 = compareValues(v, high(row, g));
          const inside = c1 !== null && c2 !== null && c1 >= 0 && c2 <= 0;
          return not ? !inside : inside;
        };
      }
      case 'in': {
        const arg = this.compile(node.arg);
        const list = node.list.map((e) => this.compile(e));
        const not = node.not;
        return (row, g) => {
          const v = arg(row, g);
          if (v === null || v === undefined) return false;
          let found = false;
          for (const fn of list) {
            const other = fn(row, g);
            if (other === null || other === undefined) continue;
            if (compareValues(v, other) === 0) { found = true; break; }
          }
          return not ? !found : found;
        };
      }
      case 'like': {
        const arg = this.compile(node.arg);
        const pat = this.compile(node.pattern);
        const not = node.not;
        let cachedPattern = null;
        let cachedRe = null;
        return (row, g) => {
          const v = arg(row, g);
          const p = pat(row, g);
          if (v === null || v === undefined || p === null || p === undefined) return false;
          const ps = String(p);
          if (ps !== cachedPattern) { cachedPattern = ps; cachedRe = likeToRegExp(ps); }
          const hit = cachedRe.test(String(v));
          return not ? !hit : hit;
        };
      }
      case 'case': return this.compileCase(node);
      case 'func': return this.compileFunc(node);
      default:
        throw new SqlError(`Unsupported expression (${node.type})`, 0, 'unsupported');
    }
  }

  compileBinary(node) {
    const left = this.compile(node.left);
    const right = this.compile(node.right);
    switch (node.op) {
      case 'and': return null;
      case '=': return (row, g) => {
        const a = left(row, g); const b = right(row, g);
        if (a === null || a === undefined || b === null || b === undefined) return null;
        return compareValues(a, b) === 0;
      };
      case '!=': return (row, g) => {
        const a = left(row, g); const b = right(row, g);
        if (a === null || a === undefined || b === null || b === undefined) return null;
        return compareValues(a, b) !== 0;
      };
      case '<': case '<=': case '>': case '>=': return (row, g) => {
        const c = compareValues(left(row, g), right(row, g));
        if (c === null) return null;
        if (node.op === '<') return c < 0;
        if (node.op === '<=') return c <= 0;
        if (node.op === '>') return c > 0;
        return c >= 0;
      };
      case '+': return (row, g) => {
        const a = numeric(left(row, g)); const b = numeric(right(row, g));
        return a === null || b === null ? null : a + b;
      };
      case '-': return (row, g) => {
        const a = numeric(left(row, g)); const b = numeric(right(row, g));
        return a === null || b === null ? null : a - b;
      };
      case '*': return (row, g) => {
        const a = numeric(left(row, g)); const b = numeric(right(row, g));
        return a === null || b === null ? null : a * b;
      };
      case '/': return (row, g) => {
        const a = numeric(left(row, g)); const b = numeric(right(row, g));
        return a === null || b === null || b === 0 ? null : a / b;
      };
      case '%': return (row, g) => {
        const a = numeric(left(row, g)); const b = numeric(right(row, g));
        return a === null || b === null || b === 0 ? null : a % b;
      };
      case '||': return (row, g) => {
        const a = left(row, g); const b = right(row, g);
        if (a === null || a === undefined || b === null || b === undefined) return null;
        return String(a) + String(b);
      };
      default:
        throw new SqlError(`Unsupported operator "${node.op}"`, 0, 'unsupported');
    }
  }

  compileCase(node) {
    const base = node.base ? this.compile(node.base) : null;
    const branches = node.whens.map((w) => ({ test: this.compile(w.test), result: this.compile(w.result) }));
    const elseFn = node.else ? this.compile(node.else) : () => null;
    return (row, g) => {
      for (const br of branches) {
        const v = br.test(row, g);
        if (node.base ? compareValues(base(row, g), v) === 0 && base(row, g) !== null : truthy(v)) {
          return br.result(row, g);
        }
      }
      return elseFn(row, g);
    };
  }

  compileFunc(node) {
    const name = node.name;
    if (AGGREGATES.has(name)) return this.compileAggregate(node);
    const args = node.args.map((a) => this.compile(a));
    const unary = (fn) => (row, g) => fn(args[0] ? args[0](row, g) : null);
    switch (name) {
      case 'lower': return unary((v) => (v == null ? null : String(v).toLowerCase()));
      case 'upper': return unary((v) => (v == null ? null : String(v).toUpperCase()));
      case 'length': case 'len': return unary((v) => (v == null ? null : String(v).length));
      case 'trim': return unary((v) => (v == null ? null : String(v).trim()));
      case 'ltrim': return unary((v) => (v == null ? null : String(v).replace(/^\s+/, '')));
      case 'rtrim': return unary((v) => (v == null ? null : String(v).replace(/\s+$/, '')));
      case 'abs': return unary((v) => { const n = numeric(v); return n === null ? null : Math.abs(n); });
      case 'floor': return unary((v) => { const n = numeric(v); return n === null ? null : Math.floor(n); });
      case 'ceil': case 'ceiling': return unary((v) => { const n = numeric(v); return n === null ? null : Math.ceil(n); });
      case 'round': return (row, g) => {
        const v = numeric(args[0](row, g));
        if (v === null) return null;
        const digits = args[1] ? numeric(args[1](row, g)) : 0;
        const d = Math.max(0, Math.min(10, digits ?? 0));
        const f = 10 ** d;
        return Math.round((v + Number.EPSILON) * f) / f;
      };
      case 'coalesce': case 'ifnull': return (row, g) => {
        for (const fn of args) {
          const v = fn(row, g);
          if (v !== null && v !== undefined) return v;
        }
        return null;
      };
      case 'nullif': return (row, g) => {
        const a = args[0](row, g); const b = args[1] ? args[1](row, g) : null;
        return compareValues(a, b) === 0 ? null : a;
      };
      case 'concat': return (row, g) => {
        let out = '';
        for (const fn of args) {
          const v = fn(row, g);
          if (v !== null && v !== undefined) out += String(v);
        }
        return out;
      };
      case 'greatest': return (row, g) => reduceValues(args, row, g, (a, b) => (compareValues(a, b) >= 0 ? a : b));
      case 'least': return (row, g) => reduceValues(args, row, g, (a, b) => (compareValues(a, b) <= 0 ? a : b));
      case 'substr': case 'substring': return (row, g) => {
        const v = args[0](row, g);
        if (v === null) return null;
        const s = String(v);
        const start = Math.max(1, numeric(args[1] ? args[1](row, g) : 1) ?? 1);
        const len = args[2] ? numeric(args[2](row, g)) : null;
        return len === null ? s.slice(start - 1) : s.slice(start - 1, start - 1 + Math.max(0, len));
      };
      case 'replace': return (row, g) => {
        const v = args[0](row, g);
        if (v === null) return null;
        const from = args[1] ? String(args[1](row, g) ?? '') : '';
        const to = args[2] ? String(args[2](row, g) ?? '') : '';
        return from === '' ? String(v) : String(v).split(from).join(to);
      };
      case 'year': case 'month': case 'day': return (row, g) => {
        const v = args[0](row, g);
        if (v === null) return null;
        const d = new Date(String(v));
        if (Number.isNaN(d.getTime())) return null;
        if (name === 'year') return d.getUTCFullYear();
        if (name === 'month') return d.getUTCMonth() + 1;
        return d.getUTCDate();
      };
      default:
        throw new SqlError(`Unknown function "${node.name}()"`, 0, 'reference');
    }
  }

  compileAggregate(node) {
    const name = node.name;
    const args = node.args.map((a) => this.compile(a));
    if (!this.inGroup) {
      throw new SqlError(`Aggregate ${name.toUpperCase()}() is not allowed here — add GROUP BY or use it in the select list`, 0, 'aggregate');
    }
    if (name === 'count' && node.star) {
      return (row, group) => group.rows.length;
    }
    return (row, group) => {
      let list = group.rows.map((r) => (args[0] ? args[0](r, group) : null));
      list = list.filter((v) => v !== null && v !== undefined);
      if (node.distinct) {
        const seen = new Set();
        list = list.filter((v) => {
          const k = typeof v + ':' + String(v);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      }
      switch (name) {
        case 'count': return list.length;
        case 'sum': return list.reduce((acc, v) => acc + (numeric(v) ?? 0), 0);
        case 'avg': case 'mean': {
          if (!list.length) return null;
          const total = list.reduce((acc, v) => acc + (numeric(v) ?? 0), 0);
          return total / list.length;
        }
        case 'min': return list.reduce((acc, v) => (acc === null || compareValues(v, acc) < 0 ? v : acc), null);
        case 'max': return list.reduce((acc, v) => (acc === null || compareValues(v, acc) > 0 ? v : acc), null);
        case 'group_concat': case 'string_agg': {
          const sep = args[1] ? String(args[1](group.rows[0], group) ?? ',') : ',';
          return list.map(String).join(sep);
        }
        case 'median': {
          if (!list.length) return null;
          const nums = list.map(numeric).filter((v) => v !== null).sort((a, b) => a - b);
          if (!nums.length) return null;
          const mid = Math.floor(nums.length / 2);
          return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
        }
        default: return null;
      }
    };
  }
}

function reduceValues(args, row, group, pick) {
  let acc = null;
  for (const fn of args) {
    const v = fn(row, group);
    if (v === null || v === undefined) continue;
    acc = acc === null ? v : pick(acc, v);
  }
  return acc;
}

/* -------------------------------------------------------------- expression */

export function exprLabel(node) {
  switch (node.type) {
    case 'literal': return typeof node.value === 'string' ? `'${node.value}'` : String(node.value);
    case 'column': return node.table ? `${node.table}.${node.name}` : node.name;
    case 'star': return '*';
    case 'unary': return node.op === 'not' ? `NOT ${exprLabel(node.arg)}` : `-${exprLabel(node.arg)}`;
    case 'logical': return `${exprLabel(node.left)} ${node.op.toUpperCase()} ${exprLabel(node.right)}`;
    case 'binary': return `${exprLabel(node.left)} ${node.op} ${exprLabel(node.right)}`;
    case 'isnull': return `${exprLabel(node.arg)} IS ${node.not ? 'NOT ' : ''}NULL`;
    case 'between': return `${exprLabel(node.arg)} ${node.not ? 'NOT ' : ''}BETWEEN ${exprLabel(node.low)} AND ${exprLabel(node.high)}`;
    case 'in': return `${exprLabel(node.arg)} ${node.not ? 'NOT ' : ''}IN (${node.list.map(exprLabel).join(', ')})`;
    case 'like': return `${exprLabel(node.arg)} ${node.not ? 'NOT ' : ''}LIKE ${exprLabel(node.pattern)}`;
    case 'case': return 'CASE';
    case 'func': {
      const inner = node.star ? '*' : node.args.map(exprLabel).join(', ');
      return `${node.name}(${node.distinct ? 'DISTINCT ' : ''}${inner})`;
    }
    default: return 'expr';
  }
}

/* -------------------------------------------------------------------- plan */

function findSource(from) {
  if (!from) return [];
  if (from.type === 'table') return [from];
  return [...findSource(from.left), ...findSource(from.right)];
}

function collectAggregates(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (node.type === 'func' && AGGREGATES.has(node.name)) out.push(node);
  for (const key of Object.keys(node)) {
    const value = node[key];
    if (Array.isArray(value)) value.forEach((v) => collectAggregates(v, out));
    else if (value && typeof value === 'object') collectAggregates(value, out);
  }
  return out;
}

function analyze(fromExpr, tables) {
  const refs = findSource(fromExpr);
  const sources = [];
  const used = new Set();
  for (const ref of refs) {
    const table = resolveTable(tables, ref.name);
    let alias = ref.alias || ref.name;
    while (used.has(alias.toLowerCase())) alias = `${alias}_1`;
    used.add(alias.toLowerCase());
    sources.push(new Source(alias, table));
  }
  return sources;
}

function resolveTable(tables, name) {
  const found = tables.find((t) => t.name.toLowerCase() === String(name).toLowerCase());
  if (!found) {
    const available = tables.map((t) => t.name).join(', ') || 'none';
    throw new SqlError(`Unknown table "${name}" (loaded: ${available})`, 0, 'reference');
  }
  return found;
}

/** Rows are objects keyed by "alias.column". */
function scan(fromExpr, sources, tables) {
  if (!fromExpr) return [{}];
  if (fromExpr.type === 'table') {
    const src = sources.find((s) => s.alias.toLowerCase() === (fromExpr.alias || fromExpr.name).toLowerCase());
    const table = src ? src.table : resolveTable(tables, fromExpr.name);
    const alias = fromExpr.alias || fromExpr.name;
    return table.rows.map((row) => {
      const out = Object.create(null);
      for (const col of table.columns) out[`${alias}.${col.name}`] = row[col.name] ?? null;
      return out;
    });
  }
  const leftRows = scan(fromExpr.left, sources, tables);
  const rightRows = scan(fromExpr.right, sources, tables);
  const leftAliases = new Set(findSource(fromExpr.left).map((r) => (r.alias || r.name).toLowerCase()));
  const compiler = new Compiler(sources);
  const on = fromExpr.on ? compiler.compile(fromExpr.on) : () => true;

  const merge = (l, r) => {
    const out = Object.create(null);
    for (const k in l) out[k] = l[k];
    for (const k in r) out[k] = r[k];
    return out;
  };

  const equi = equiJoinKeys(fromExpr.on, leftAliases);
  if (equi) {
    const { leftExpr, rightExpr } = equi;
    const leftKey = new Compiler(sources).compile(leftExpr);
    const rightKey = new Compiler(sources).compile(rightExpr);
    const index = new Map();
    for (const r of rightRows) {
      const k = rightKey(r);
      if (k === null || k === undefined) continue;
      const key = String(k);
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(r);
    }
    const out = [];
    for (const l of leftRows) {
      const k = leftKey(l);
      const bucket = k === null || k === undefined ? null : index.get(String(k));
      if (bucket) {
        for (const r of bucket) {
          const row = merge(l, r);
          if (on(row)) out.push(row);
        }
      } else if (fromExpr.kind === 'left') {
        out.push(merge(l, emptyLike(null, sources, findSource(fromExpr.right))));
      }
    }
    return out;
  }

  const out = [];
  for (const l of leftRows) {
    let matched = false;
    for (const r of rightRows) {
      const row = merge(l, r);
      if (on(row)) { out.push(row); matched = true; }
    }
    if (!matched && fromExpr.kind === 'left') out.push(merge(l, emptyLike(rightRows[0], sources, findSource(fromExpr.right))));
  }
  return out;
}

function emptyLike(sample, sources, refs) {
  const out = Object.create(null);
  for (const ref of refs) {
    const alias = ref.alias || ref.name;
    const src = sources.find((s) => s.alias.toLowerCase() === alias.toLowerCase());
    if (!src) continue;
    for (const col of src.table.columns) out[`${alias}.${col.name}`] = null;
  }
  return out;
}

function equiJoinKeys(on, leftAliases) {
  if (!on || on.type !== 'binary' || on.op !== '=') return null;
  const sides = [on.left, on.right];
  const isLeftCol = (e) => e && e.type === 'column' && e.table && leftAliases.has(e.table.toLowerCase());
  const isRightCol = (e) => e && e.type === 'column' && e.table && !leftAliases.has(e.table.toLowerCase());
  if (isLeftCol(sides[0]) && isRightCol(sides[1])) return { leftExpr: sides[0], rightExpr: sides[1] };
  if (isLeftCol(sides[1]) && isRightCol(sides[0])) return { leftExpr: sides[1], rightExpr: sides[0] };
  return null;
}

function typeOf(value) {
  if (value === null || value === undefined) return 'empty';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  return 'string';
}

function mixType(current, next) {
  if (next === 'empty') return current;
  if (current === 'empty') return next;
  if (current === next) return current;
  if ((current === 'number' && next === 'string') || (current === 'string' && next === 'number')) return 'mixed';
  return 'mixed';
}

/* ------------------------------------------------------------------ execute */

/**
 * @param {string} sql
 * @param {Array<{name:string, columns:Array<{name:string,type:string}>, rows:Array<Object>}>} tables
 * @param {{rowLimit?: number}} [options]
 */
export function runQuery(sql, tables, options = {}) {
  const started = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const ast = typeof sql === 'string' ? parse(sql) : sql;

  const sources = analyze(ast.from, tables);
  const compiler = new Compiler(sources);

  const aggregateNodes = collectAggregates({ columns: ast.columns, having: ast.having, orderBy: ast.orderBy });
  const grouped = ast.groupBy.length > 0 || aggregateNodes.length > 0;
  const groupCompiler = new Compiler(sources);
  groupCompiler.inGroup = true;
  const itemCompiler = grouped ? groupCompiler : compiler;

  // select list expansion + labels
  const selectItems = [];
  for (const item of ast.columns) {
    if (item.expr.type === 'star') {
      const targets = item.expr.table
        ? sources.filter((s) => s.alias.toLowerCase() === item.expr.table.toLowerCase())
        : sources;
      if (item.expr.table && !targets.length) {
        throw new SqlError(`Unknown table or alias "${item.expr.table}" in ${item.expr.table}.*`, 0, 'reference');
      }
      if (!sources.length) throw new SqlError('SELECT * needs a FROM clause', 0, 'reference');
      const usedNames = new Set(selectItems.map((i) => i.name.toLowerCase()));
      for (const src of targets) {
        for (const col of src.table.columns) {
          let name = col.name;
          if (usedNames.has(name.toLowerCase())) name = `${src.alias}.${col.name}`;
          let unique = name;
          let n = 2;
          while (usedNames.has(unique.toLowerCase())) unique = `${name} (${n++})`;
          usedNames.add(unique.toLowerCase());
          selectItems.push({ kind: 'source', name: unique, key: keyFor(src, col.name), sourceType: col.type });
        }
      }
      continue;
    }
    const fn = itemCompiler.compile(item.expr);
    const preferred = item.alias || (item.expr.type === 'column' ? item.expr.name : exprLabel(item.expr));
    selectItems.push({ kind: 'expr', name: preferred, fn, node: item.expr });
  }

  // Keep result headers unique (a join can bring two "id" columns).
  {
    const seen = new Set();
    for (const item of selectItems) {
      let name = item.name;
      if (seen.has(name.toLowerCase())) {
        if (item.node) name = exprLabel(item.node);
        let n = 2;
        const base = name;
        while (seen.has(name.toLowerCase())) name = `${base} (${n++})`;
      }
      seen.add(name.toLowerCase());
      item.name = name;
    }
  }

  const whereFn = ast.where ? compiler.compile(ast.where) : null;

  // SELECT aliases can be reused in GROUP BY / HAVING (as in SQLite and MySQL).
  const aliasNodes = new Map();
  for (const item of selectItems) {
    if (item.node) aliasNodes.set(item.name.toLowerCase(), item.node);
  }
  const hasSourceColumn = (name) => sources.some((s) => s.columns.has(name.toLowerCase()));
  const substituteAliases = (node) => {
    if (!node || typeof node !== 'object') return node;
    if (node.type === 'column' && !node.table && aliasNodes.has(node.name.toLowerCase()) && !hasSourceColumn(node.name)) {
      return aliasNodes.get(node.name.toLowerCase());
    }
    if (Array.isArray(node)) return node.map(substituteAliases);
    const out = {};
    for (const key of Object.keys(node)) out[key] = substituteAliases(node[key]);
    return out;
  };
  const groupFns = ast.groupBy.map((e) => groupCompiler.compile(substituteAliases(e)));
  const havingNode = ast.having ? substituteAliases(ast.having) : null;
  let rows = scan(ast.from, sources, tables);
  if (whereFn) rows = rows.filter((r) => truthy(whereFn(r, null)));

  const outColumns = selectItems.map((i) => ({ name: i.name, type: i.sourceType || 'empty' }));
  let outRows = [];

  if (grouped) {
    const groups = new Map();
    const single = [];
    if (ast.groupBy.length === 0) {
      single.push(rows);
    } else {
      const keys = [];
      for (const row of rows) {
        const key = groupFns.map((fn) => {
          const v = fn(row, null);
          return v === null || v === undefined ? '\u0000null' : typeof v + ':' + String(v);
        }).join('\u0001');
        let bucket = groups.get(key);
        if (!bucket) { bucket = []; groups.set(key, bucket); keys.push(key); }
        bucket.push(row);
      }
      for (const key of keys) single.push(groups.get(key));
    }
    const havingFn = havingNode ? groupCompiler.compile(havingNode) : null;
    const outObjects = [];
    for (const groupRows of single) {
      const group = { rows: groupRows, cache: new Map() };
      const values = selectItems.map((item) => (item.fn ? item.fn(groupRows[0] ?? {}, group) : null));
      const obj = Object.create(null);
      selectItems.forEach((item, idx) => { obj[item.name] = values[idx]; });
      if (havingFn && !truthy(havingFn(groupRows[0] ?? {}, group))) continue;
      outObjects.push({ values, obj, src: groupRows[0] ?? null, group });
    }
    outRows = project(outObjects, outColumns, selectItems, ast, sources, groupCompiler);
  } else {
    const outObjects = [];
    for (const row of rows) {
      const values = selectItems.map((item) => {
        const v = item.kind === 'source' ? row[item.key] ?? null : item.fn(row, null);
        return v === undefined ? null : v;
      });
      const obj = Object.create(null);
      selectItems.forEach((item, idx) => { obj[item.name] = values[idx]; });
      outObjects.push({ values, obj, src: row });
    }
    outRows = project(outObjects, outColumns, selectItems, ast, sources, null);
  }

  const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started;
  return {
    columns: outColumns,
    rows: outRows,
    rowCount: outRows.length,
    elapsedMs: elapsed,
    sql,
  };
}

function project(objects, outColumns, selectItems, ast, sources, groupCompiler) {
  // ORDER BY
  if (ast.orderBy.length) {
    const orderPlan = ast.orderBy.map((o) => {
      let getter;
      if (o.expr.type === 'literal' && typeof o.expr.value === 'number') {
        const idx = Math.floor(o.expr.value) - 1;
        getter = (entry) => entry.values[idx];
      } else if (o.expr.type === 'column') {
        const name = o.expr.name;
        const match = outColumns.find((c) => c.name.toLowerCase() === name.toLowerCase());
        if (match) {
          const idx = outColumns.indexOf(match);
          getter = (entry) => entry.values[idx];
        } else {
          const compiler = new Compiler(sources);
          const fn = compiler.compile(o.expr);
          getter = (entry) => (entry.src ? fn(entry.src, null) : null);
        }
      } else if (o.expr.type === 'func' && AGGREGATES.has(o.expr.name) && groupCompiler) {
        const fn = groupCompiler.compile(o.expr);
        getter = (entry) => (entry.group ? fn(entry.src ?? {}, entry.group) : null);
      } else {
        const compiler = new Compiler(sources);
        const fn = compiler.compile(o.expr);
        getter = (entry) => (entry.src ? fn(entry.src, null) : null);
      }
      return { getter, dir: o.dir };
    });

    objects = objects.slice().sort((a, b) => {
      for (const plan of orderPlan) {
        if (!plan.getter) continue;
        const va = plan.getter(a);
        const vb = plan.getter(b);
        const an = va === null || va === undefined;
        const bn = vb === null || vb === undefined;
        if (an && bn) continue;
        // nulls last on ASC, first on DESC (SQLite default)
        if (an) return plan.dir === 'asc' ? 1 : -1;
        if (bn) return plan.dir === 'asc' ? -1 : 1;
        const c = compareValues(va, vb);
        if (c === null || c === 0) continue;
        return plan.dir === 'asc' ? c : -c;
      }
      return 0;
    });
  }

  if (ast.distinct) {
    const seen = new Set();
    objects = objects.filter((entry) => {
      const key = entry.values.map((v) => (v === null || v === undefined ? '\u0000' : typeof v + ':' + String(v))).join('\u0001');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  const offset = Math.max(0, ast.offset || 0);
  const limit = ast.limit === null || ast.limit === undefined ? Infinity : Math.max(0, ast.limit);
  objects = objects.slice(offset, offset + limit);

  // column type refinement from actual values
  const types = outColumns.map((c) => c.type || 'empty');
  for (const entry of objects) {
    entry.values.forEach((v, i) => { types[i] = mixType(types[i] === 'empty' ? 'empty' : types[i], typeOf(v)); });
  }
  outColumns.forEach((c, i) => { c.type = types[i] === 'empty' ? 'empty' : types[i]; });

  return objects.map((entry) => entry.values);
}

export const _internal = { analyze, scan, Compiler, likeToRegExp, typeOf };
