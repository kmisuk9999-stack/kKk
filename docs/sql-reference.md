# SQL reference

Sieve runs a read-only SQL dialect over tables loaded from your files. Table and column names are
case-insensitive. Quote a name with `"double quotes"`, `` `backticks` `` or `[brackets]` when it
contains spaces or matches a keyword.

```sql
SELECT region, COUNT(*) AS orders
FROM orders
WHERE order_date >= '2025-07-01' AND status = 'completed'
GROUP BY region
ORDER BY orders DESC
LIMIT 5;
```

## Clauses

| Clause | Notes |
| --- | --- |
| `SELECT [DISTINCT]` | Expressions, aliases (`AS`), `*`, `table.*` |
| `FROM` | A loaded table, optional alias (`orders o`) |
| `[INNER] JOIN … ON` | Also `LEFT JOIN`; comma-separated tables act as a cross join |
| `WHERE` | Any boolean expression; aggregates are rejected here |
| `GROUP BY` | Columns, expressions, or **select aliases** |
| `HAVING` | Filters groups; may use aggregates and aliases |
| `ORDER BY … [ASC\|DESC]` | Column names, aliases, expressions, or `1`-based positions |
| `LIMIT n [OFFSET m]` | Also `LIMIT m, n` |
| `-- comment`, `/* comment */` | Both are ignored |

## Expressions

- Arithmetic `+ - * / %`, string concatenation `||`
- Comparison `= != <> < <= > >=`
- `AND`, `OR`, `NOT`, parentheses
- `IS [NOT] NULL`, `[NOT] BETWEEN a AND b`, `[NOT] IN (…)`, `[NOT] LIKE 'pat%'` (`%` any run, `_` any
  character, case-insensitive, `\` escapes)
- `CASE [expr] WHEN … THEN … [ELSE …] END`

`NULL` propagates through arithmetic and comparisons the way it does in most SQL engines: a
comparison with `NULL` is unknown, and `WHERE` treats unknown as false.

## Aggregates

`COUNT(*)`, `COUNT(x)`, `COUNT(DISTINCT x)`, `SUM`, `AVG`, `MIN`, `MAX`, `MEDIAN`,
`GROUP_CONCAT(x [, separator])`.

Aggregates without `GROUP BY` collapse the whole result to one row. `HAVING COUNT(*) > 1` works,
and so does `ORDER BY COUNT(*) DESC`.

## Scalar functions

| Function | Example | Result |
| --- | --- | --- |
| `LOWER`, `UPPER` | `UPPER(team)` | `CORE` |
| `LENGTH` / `LEN` | `LENGTH(name)` | `3` |
| `TRIM`, `LTRIM`, `RTRIM` | `TRIM(city)` | trimmed text |
| `SUBSTR(text, start[, len])` | `SUBSTR(order_date, 1, 7)` | `2025-07` |
| `REPLACE(text, from, to)` | `REPLACE(sku, '-', '')` | `A1` |
| `ROUND(x[, digits])` | `ROUND(price, 2)` | `1290.5` |
| `ABS`, `FLOOR`, `CEIL` | `FLOOR(qty / 10)` | integer |
| `COALESCE(a, b, …)`, `IFNULL` | `COALESCE(note, '—')` | first non-null |
| `NULLIF(a, b)` | `NULLIF(discount, 0)` | null when equal |
| `CONCAT(a, b, …)` | `CONCAT(first, ' ', last)` | text |
| `GREATEST`, `LEAST` | `GREATEST(a, b)` | larger/smaller |
| `YEAR`, `MONTH`, `DAY` | `YEAR(order_date)` | `2025` |

Dates are kept as ISO strings, so `order_date >= '2025-07-01'` and `ORDER BY order_date` both work
without casting.

## Types

Inference happens once per column at load time, from up to 5,000 sampled values:

| Type | Detected when | Stored as |
| --- | --- | --- |
| `number` | every non-empty value parses as a number (thousands separators and a leading `$ € £ ¥ ₩ ₹` are accepted) | JS number |
| `date` | every value matches `YYYY-MM-DD` (optionally with a time) | ISO string |
| `boolean` | every value is `true`/`false` | boolean |
| `text` | anything else, including IDs with leading zeros | string |
| `empty` | no non-empty values | null |

`NULL`, `null`, `\N` and empty cells become `NULL`. Other placeholder tokens (`NA`, `-`, `N/A`)
are kept as text so no data is invented.

## Errors

Syntax errors carry the character position and the UI shows a caret under the offending token:

```
Unknown column "revenue" (reference)
SELECT revenue FROM orders
       ^
```

Common reference errors name the table, list the tables you have loaded, or point out an ambiguous
column in a join.
