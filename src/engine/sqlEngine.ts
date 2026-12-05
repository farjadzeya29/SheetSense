import { PRODUCT_CATALOG, REGION_DIMENSIONS } from '../data/sampleDataset';
import type { CleanSalesRow, RawSalesRow, SqlQueryResult } from '../types/analytics';

type RowObj = Record<string, string | number | null>;

interface ParsedSelectCol {
  raw: string;
  alias: string;
  expr: string;
  isAggregate: boolean;
  aggFn?: 'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX';
  aggArg?: string;
  windowSpec?: {
    fn: 'RANK' | 'ROW_NUMBER' | 'SUM';
    arg?: string;
    partitionBy?: string;
    orderBy: string;
    orderDir: 'ASC' | 'DESC';
  };
}

function getFieldCaseInsensitive(row: RowObj, colName: string): string | number | null {
  const clean = colName.includes('.') ? colName.split('.').pop()!.trim() : colName.trim();
  if (clean in row) return row[clean];
  const lower = clean.toLowerCase();
  for (const k of Object.keys(row)) {
    if (k.toLowerCase() === lower) return row[k];
  }
  return null;
}

function parseValueLiteral(token: string): string | number | null {
  const t = token.trim();
  if (/^null$/i.test(t)) return null;
  if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) {
    return t.slice(1, -1);
  }
  const n = Number(t);
  return Number.isFinite(n) && t !== '' ? n : t;
}

function evaluateCondition(row: RowObj, cond: string): boolean {
  const trimmed = cond.trim().replace(/^\((.*)\)$/, '$1').trim();

  // Split top-level OR first
  const orParts = splitLogical(trimmed, 'OR');
  if (orParts.length > 1) {
    return orParts.some((p) => evaluateCondition(row, p));
  }

  // Split top-level AND
  const andParts = splitLogical(trimmed, 'AND');
  if (andParts.length > 1) {
    return andParts.every((p) => evaluateCondition(row, p));
  }

  // IS NOT NULL / IS NULL
  const isNotNull = /^([a-zA-Z0-9_.]+)\s+IS\s+NOT\s+NULL$/i.exec(trimmed);
  if (isNotNull) {
    const v = getFieldCaseInsensitive(row, isNotNull[1]);
    return v !== null && v !== undefined && String(v).trim() !== '';
  }
  const isNull = /^([a-zA-Z0-9_.]+)\s+IS\s+NULL$/i.exec(trimmed);
  if (isNull) {
    const v = getFieldCaseInsensitive(row, isNull[1]);
    return v === null || v === undefined || String(v).trim() === '';
  }

  // IN (...)
  const inMatch = /^([a-zA-Z0-9_.]+)\s+IN\s*\(([^)]+)\)$/i.exec(trimmed);
  if (inMatch) {
    const lhs = getFieldCaseInsensitive(row, inMatch[1]);
    const list = inMatch[2].split(',').map((item) => parseValueLiteral(item));
    return list.some((item) => String(lhs).toLowerCase() === String(item).toLowerCase());
  }

  // LIKE
  const likeMatch = /^([a-zA-Z0-9_.]+)\s+LIKE\s+(['"])(.*)\2$/i.exec(trimmed);
  if (likeMatch) {
    const lhs = String(getFieldCaseInsensitive(row, likeMatch[1]) ?? '');
    const pattern = likeMatch[3].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
    return new RegExp(`^${pattern}$`, 'i').test(lhs);
  }

  // Comparison operators: >=, <=, <>, !=, =, >, <
  const cmpMatch = /^(.+?)\s*(>=|<=|<>|!=|=|>|<)\s*(.+)$/.exec(trimmed);
  if (cmpMatch) {
    const lhsExpr = cmpMatch[1].trim();
    const op = cmpMatch[2];
    const rhsVal = parseValueLiteral(cmpMatch[3]);
    const lhsVal = lhsExpr in row || /^[a-zA-Z_][a-zA-Z0-9_.]*$/.test(lhsExpr)
      ? getFieldCaseInsensitive(row, lhsExpr)
      : evaluateSimpleExpr(row, lhsExpr);

    const lNum = Number(lhsVal);
    const rNum = Number(rhsVal);
    const bothNum =
      lhsVal !== null &&
      rhsVal !== null &&
      lhsVal !== '' &&
      rhsVal !== '' &&
      Number.isFinite(lNum) &&
      Number.isFinite(rNum);

    switch (op) {
      case '=':
        return bothNum ? lNum === rNum : String(lhsVal ?? '').toLowerCase() === String(rhsVal ?? '').toLowerCase();
      case '!=':
      case '<>':
        return bothNum ? lNum !== rNum : String(lhsVal ?? '').toLowerCase() !== String(rhsVal ?? '').toLowerCase();
      case '>':
        return bothNum ? lNum > rNum : String(lhsVal ?? '') > String(rhsVal ?? '');
      case '<':
        return bothNum ? lNum < rNum : String(lhsVal ?? '') < String(rhsVal ?? '');
      case '>=':
        return bothNum ? lNum >= rNum : String(lhsVal ?? '') >= String(rhsVal ?? '');
      case '<=':
        return bothNum ? lNum <= rNum : String(lhsVal ?? '') <= String(rhsVal ?? '');
    }
  }

  throw new Error(`Could not parse WHERE/HAVING condition: "${trimmed}"`);
}

function splitLogical(str: string, keyword: 'AND' | 'OR'): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let current = '';
  const regex = new RegExp(`^\\s+${keyword}\\s+`, 'i');

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (depth === 0) {
        const slice = str.slice(i);
        const m = regex.exec(slice);
        if (m) {
          parts.push(current.trim());
          current = '';
          i += m[0].length - 1;
          continue;
        }
      }
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function splitTopLevelCommas(str: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let cur = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (ch === ',' && depth === 0) {
        out.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function evaluateSimpleExpr(row: RowObj, expr: string): string | number | null {
  const t = expr.trim();
  // ROUND(expr, digits)
  const roundMatch = /^ROUND\((.+),\s*(\d+)\)$/i.exec(t);
  if (roundMatch) {
    const inner = Number(evaluateSimpleExpr(row, roundMatch[1]));
    const d = Number(roundMatch[2]);
    return Number.isFinite(inner) ? Number(inner.toFixed(d)) : null;
  }

  // Arithmetic binary ops
  for (const ops of [['+', '-'], ['*', '/']]) {
    let depth = 0;
    for (let i = t.length - 1; i >= 1; i--) {
      const ch = t[i];
      if (ch === ')') depth++;
      else if (ch === '(') depth--;
      else if (depth === 0 && ops.includes(ch)) {
        const l = Number(evaluateSimpleExpr(row, t.slice(0, i)));
        const r = Number(evaluateSimpleExpr(row, t.slice(i + 1)));
        if (ch === '+') return l + r;
        if (ch === '-') return l - r;
        if (ch === '*') return l * r;
        if (ch === '/') return r === 0 ? 0 : l / r;
      }
    }
  }

  if (t.startsWith('(') && t.endsWith(')')) {
    return evaluateSimpleExpr(row, t.slice(1, -1));
  }

  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) {
    return t.slice(1, -1);
  }
  return getFieldCaseInsensitive(row, t);
}

function computeAggOnGroup(group: RowObj[], fn: 'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX', arg: string): number {
  const cleanArg = arg.trim();
  if (fn === 'COUNT') {
    if (cleanArg === '*') return group.length;
    if (/^DISTINCT\s+/i.test(cleanArg)) {
      const col = cleanArg.replace(/^DISTINCT\s+/i, '').trim();
      return new Set(group.map((r) => getFieldCaseInsensitive(r, col)).filter((v) => v !== null && v !== '')).size;
    }
    return group.filter((r) => {
      const v = getFieldCaseInsensitive(r, cleanArg);
      return v !== null && v !== undefined && String(v).trim() !== '';
    }).length;
  }

  const nums = group
    .map((r) => Number(evaluateSimpleExpr(r, cleanArg)))
    .filter((n) => Number.isFinite(n));
  if (nums.length === 0) return 0;

  switch (fn) {
    case 'SUM':
      return Number(nums.reduce((a, b) => a + b, 0).toFixed(2));
    case 'AVG':
      return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2));
    case 'MIN':
      return Number(Math.min(...nums).toFixed(2));
    case 'MAX':
      return Number(Math.max(...nums).toFixed(2));
  }
}

function parseSelectColumn(rawCol: string): ParsedSelectCol {
  const asMatch = /^(.*)\s+AS\s+([a-zA-Z_][a-zA-Z0-9_]*)$/i.exec(rawCol.trim());
  const expr = (asMatch ? asMatch[1] : rawCol).trim();
  const alias = asMatch ? asMatch[2] : expr.includes('.') ? expr.split('.').pop()! : expr;

  // Window function: RANK() OVER (...), ROW_NUMBER() OVER (...), SUM(col) OVER (...)
  const winMatch = /^(RANK|ROW_NUMBER|SUM)\(([^)]*)\)\s+OVER\s*\(([^)]+)\)$/i.exec(expr);
  if (winMatch) {
    const fn = winMatch[1].toUpperCase() as 'RANK' | 'ROW_NUMBER' | 'SUM';
    const arg = winMatch[2].trim();
    const overClause = winMatch[3].trim();
    const partMatch = /PARTITION\s+BY\s+([a-zA-Z0-9_.]+)/i.exec(overClause);
    const ordMatch = /ORDER\s+BY\s+([a-zA-Z0-9_.]+)(?:\s+(ASC|DESC))?/i.exec(overClause);
    return {
      raw: rawCol,
      alias,
      expr,
      isAggregate: false,
      windowSpec: {
        fn,
        arg: arg || undefined,
        partitionBy: partMatch ? partMatch[1] : undefined,
        orderBy: ordMatch ? ordMatch[1] : 'NetRevenue',
        orderDir: (ordMatch?.[2]?.toUpperCase() as 'ASC' | 'DESC') ?? 'ASC',
      },
    };
  }

  // Standard Aggregate: SUM(col), AVG(col), COUNT(*), ROUND(AVG(col), 2), etc.
  const aggMatch = /^(SUM|AVG|COUNT|MIN|MAX)\(([^)]+)\)$/i.exec(expr);
  if (aggMatch) {
    return {
      raw: rawCol,
      alias,
      expr,
      isAggregate: true,
      aggFn: aggMatch[1].toUpperCase() as 'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX',
      aggArg: aggMatch[2].trim(),
    };
  }

  // Composite expression containing aggregates e.g. ROUND((SUM(GrossProfit) / SUM(NetRevenue)) * 100, 1)
  if (/\b(SUM|AVG|COUNT|MIN|MAX)\s*\(/i.test(expr)) {
    return {
      raw: rawCol,
      alias,
      expr,
      isAggregate: true,
    };
  }

  return {
    raw: rawCol,
    alias,
    expr,
    isAggregate: false,
  };
}

function evaluateGroupCompositeExpr(group: RowObj[], expr: string): number {
  // Replace every AGG(arg) occurrence inside expr with its evaluated numeric value
  const replaced = expr.replace(/\b(SUM|AVG|COUNT|MIN|MAX)\(([^)]+)\)/gi, (_, fn: string, arg: string) => {
    const val = computeAggOnGroup(group, fn.toUpperCase() as 'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX', arg);
    return String(val);
  });
  const val = evaluateSimpleExpr({}, replaced);
  return Number(val) || 0;
}

export interface SqlDatabase {
  sales_clean: RowObj[];
  sales_raw: RowObj[];
  products: RowObj[];
  regions: RowObj[];
}

export function buildSqlDatabase(cleanRows: CleanSalesRow[], rawRows: RawSalesRow[]): SqlDatabase {
  return {
    sales_clean: cleanRows.map((r) => ({
      OrderID: r.OrderID,
      OrderDate: r.OrderDate,
      MonthKey: r.MonthKey,
      Quarter: r.Quarter,
      Region: r.Region,
      Category: r.Category,
      Product: r.Product,
      Channel: r.Channel,
      SalesRep: r.SalesRep,
      Quantity: r.Quantity,
      UnitPrice: r.UnitPrice,
      UnitCost: r.UnitCost,
      DiscountPct: r.DiscountPct,
      GrossRevenue: r.GrossRevenue,
      NetRevenue: r.NetRevenue,
      COGS: r.COGS,
      GrossProfit: r.GrossProfit,
      MarginPct: r.MarginPct,
    })),
    sales_raw: rawRows.map((r) => ({
      RowIndex: r.rowIndex,
      OrderID: r.OrderID,
      OrderDate: r.OrderDate,
      Region: r.Region,
      Category: r.Category,
      Product: r.Product,
      Channel: r.Channel,
      SalesRep: r.SalesRep,
      Quantity: r.Quantity === null ? null : r.Quantity,
      UnitPrice: r.UnitPrice === null ? null : r.UnitPrice,
      UnitCost: r.UnitCost === null ? null : r.UnitCost,
      DiscountPct: r.DiscountPct === null ? null : r.DiscountPct,
    })),
    products: PRODUCT_CATALOG.map((p) => ({ ...p })),
    regions: REGION_DIMENSIONS.map((reg) => ({ ...reg })),
  };
}

/**
 * Executes an analytical SQL query directly in-browser against the live workbook tables.
 */
export function executeSqlQuery(query: string, db: SqlDatabase): SqlQueryResult {
  const t0 = performance.now();
  try {
    // Strip single-line SQL comments and normalize whitespace
    const cleaned = query
      .replace(/--[^\n]*/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .trim()
      .replace(/;+$/, '')
      .trim();

    if (!cleaned) {
      throw new Error('SQL query is empty. Write a SELECT statement to query the dataset.');
    }

    const kwLookahead = '(?!(?:WHERE|GROUP|HAVING|ORDER|LIMIT|INNER|LEFT|RIGHT|FULL|JOIN|ON|UNION)\\b)';
    const selectRegex = new RegExp(
      `^SELECT\\s+(DISTINCT\\s+)?([\\s\\S]+?)\\s+FROM\\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\\s+(?:AS\\s+)?(${kwLookahead}[a-zA-Z_][a-zA-Z0-9_]*))?([\\s\\S]*)$`,
      'i'
    );
    const selectMatch = selectRegex.exec(cleaned);
    if (!selectMatch) {
      throw new Error('Only SELECT ... FROM <table_name> queries are supported.');
    }

    const isDistinct = Boolean(selectMatch[1]);
    const selectClause = selectMatch[2].trim();
    const baseTableName = selectMatch[3].toLowerCase();
    const rest = selectMatch[5].trim();

    const tableMap: Record<string, RowObj[]> = {
      sales_clean: db.sales_clean,
      sales_raw: db.sales_raw,
      products: db.products,
      regions: db.regions,
    };

    if (!tableMap[baseTableName]) {
      throw new Error(
        `Unknown table "${selectMatch[3]}". Available tables: sales_clean, sales_raw, products, regions.`
      );
    }

    let workingRows: RowObj[] = tableMap[baseTableName].map((r) => ({ ...r }));

    // Parse optional JOIN clause (INNER JOIN / LEFT JOIN / JOIN)
    let remaining = rest;
    const joinRegex = new RegExp(
      `^(INNER\\s+JOIN|LEFT\\s+JOIN|JOIN)\\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\\s+(?:AS\\s+)?(${kwLookahead}[a-zA-Z_][a-zA-Z0-9_]*))?\\s+ON\\s+([a-zA-Z0-9_.]+)\\s*=\\s*([a-zA-Z0-9_.]+)`,
      'i'
    );
    while (true) {
      const jm = joinRegex.exec(remaining.trim());
      if (!jm) break;
      const joinType = jm[1].toUpperCase();
      const rightTableName = jm[2].toLowerCase();
      const leftKey = jm[4];
      const rightKey = jm[5];

      const rightTable = tableMap[rightTableName];
      if (!rightTable) {
        throw new Error(`Unknown joined table "${jm[2]}".`);
      }

      const joined: RowObj[] = [];
      for (const lRow of workingRows) {
        const lVal = getFieldCaseInsensitive(lRow, leftKey);
        const matches = rightTable.filter((rRow) => {
          const rVal = getFieldCaseInsensitive(rRow, rightKey);
          return String(lVal ?? '').toLowerCase() === String(rVal ?? '').toLowerCase();
        });
        if (matches.length > 0) {
          for (const m of matches) {
            joined.push({ ...m, ...lRow });
          }
        } else if (joinType.startsWith('LEFT')) {
          joined.push({ ...lRow });
        }
      }
      workingRows = joined;
      remaining = remaining.trim().slice(jm[0].length).trim();
    }

    // Extract clauses: WHERE, GROUP BY, HAVING, ORDER BY, LIMIT
    const extractClause = (src: string, keyword: string, nextKeywords: string[]): { value: string | null; rest: string } => {
      const nextPattern = nextKeywords.length ? `(?=\\s+(?:${nextKeywords.join('|')})\\b|$)` : '$';
      const re = new RegExp(`^${keyword}\\s+([\\s\\S]+?)${nextPattern}`, 'i');
      const m = re.exec(src.trim());
      if (!m) return { value: null, rest: src.trim() };
      return { value: m[1].trim(), rest: src.trim().slice(m[0].length).trim() };
    };

    const whereEx = extractClause(remaining, 'WHERE', ['GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT']);
    remaining = whereEx.rest;
    const groupEx = extractClause(remaining, 'GROUP\\s+BY', ['HAVING', 'ORDER BY', 'LIMIT']);
    remaining = groupEx.rest;
    const havingEx = extractClause(remaining, 'HAVING', ['ORDER BY', 'LIMIT']);
    remaining = havingEx.rest;
    const orderEx = extractClause(remaining, 'ORDER\\s+BY', ['LIMIT']);
    remaining = orderEx.rest;
    const limitEx = extractClause(remaining, 'LIMIT', []);

    // 1. WHERE filter
    if (whereEx.value) {
      workingRows = workingRows.filter((row) => evaluateCondition(row, whereEx.value!));
    }

    // Parse SELECT columns
    const rawCols = splitTopLevelCommas(selectClause);
    const parsedCols = rawCols.map(parseSelectColumn);
    const hasAggregate = parsedCols.some((c) => c.isAggregate) || Boolean(groupEx.value);
    const hasWindow = parsedCols.some((c) => Boolean(c.windowSpec));

    let resultRows: RowObj[] = [];
    let outputColumns: string[] = [];

    if (hasAggregate) {
      // Group rows
      const groupCols = groupEx.value ? splitTopLevelCommas(groupEx.value) : [];
      const groups = new Map<string, RowObj[]>();

      if (groupCols.length === 0) {
        groups.set('__ALL__', workingRows);
      } else {
        for (const r of workingRows) {
          const key = groupCols.map((gc) => String(getFieldCaseInsensitive(r, gc) ?? 'NULL')).join('|||');
          const arr = groups.get(key);
          if (arr) arr.push(r);
          else groups.set(key, [r]);
        }
      }

      outputColumns = parsedCols.map((c) => c.alias);
      for (const [, groupRows] of groups) {
        if (groupRows.length === 0 && groupCols.length > 0) continue;
        const outRow: RowObj = {};
        const sample = groupRows[0] ?? {};

        for (const col of parsedCols) {
          if (col.windowSpec) {
            outRow[col.alias] = null; // Filled in window pass
          } else if (col.isAggregate) {
            if (col.aggFn && col.aggArg) {
              outRow[col.alias] = computeAggOnGroup(groupRows, col.aggFn, col.aggArg);
            } else {
              outRow[col.alias] = Number(evaluateGroupCompositeExpr(groupRows, col.expr).toFixed(2));
            }
          } else {
            outRow[col.alias] = evaluateSimpleExpr(sample, col.expr);
          }
        }

        // Evaluate HAVING if present
        if (havingEx.value) {
          const havingReplaced = havingEx.value.replace(
            /\b(SUM|AVG|COUNT|MIN|MAX)\(([^)]+)\)/gi,
            (_, fn: string, arg: string) =>
              String(computeAggOnGroup(groupRows, fn.toUpperCase() as 'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX', arg))
          );
          if (!evaluateCondition(outRow, havingReplaced)) {
            continue;
          }
        }

        resultRows.push(outRow);
      }
    } else if (selectClause === '*') {
      outputColumns = workingRows.length > 0 ? Object.keys(workingRows[0]) : Object.keys(tableMap[baseTableName][0] ?? {});
      resultRows = workingRows;
    } else {
      outputColumns = parsedCols.map((c) => c.alias);
      resultRows = workingRows.map((r) => {
        const outRow: RowObj = {};
        for (const col of parsedCols) {
          if (col.windowSpec) {
            outRow[col.alias] = null;
          } else {
            outRow[col.alias] = evaluateSimpleExpr(r, col.expr);
          }
        }
        return outRow;
      });
    }

    // Window function pass (works on both grouped and non-grouped result sets)
    if (hasWindow) {
      for (const col of parsedCols) {
        if (!col.windowSpec) continue;
        const { fn, arg, partitionBy, orderBy, orderDir } = col.windowSpec;
        const partitions = new Map<string, RowObj[]>();

        for (const r of resultRows) {
          const pKey = partitionBy ? String(getFieldCaseInsensitive(r, partitionBy) ?? 'ALL') : '__ALL__';
          const list = partitions.get(pKey);
          if (list) list.push(r);
          else partitions.set(pKey, [r]);
        }

        for (const [, pRows] of partitions) {
          pRows.sort((a, b) => {
            const va = getFieldCaseInsensitive(a, orderBy);
            const vb = getFieldCaseInsensitive(b, orderBy);
            const na = Number(va);
            const nb = Number(vb);
            const cmp = Number.isFinite(na) && Number.isFinite(nb)
              ? na - nb
              : String(va ?? '').localeCompare(String(vb ?? ''));
            return orderDir === 'DESC' ? -cmp : cmp;
          });

          let running = 0;
          pRows.forEach((row, idx) => {
            if (fn === 'ROW_NUMBER') {
              row[col.alias] = idx + 1;
            } else if (fn === 'RANK') {
              if (idx === 0) {
                row[col.alias] = 1;
              } else {
                const prevVal = getFieldCaseInsensitive(pRows[idx - 1], orderBy);
                const curVal = getFieldCaseInsensitive(row, orderBy);
                row[col.alias] = prevVal === curVal ? pRows[idx - 1][col.alias] : idx + 1;
              }
            } else if (fn === 'SUM' && arg) {
              running += Number(getFieldCaseInsensitive(row, arg)) || 0;
              row[col.alias] = Number(running.toFixed(2));
            }
          });
        }
      }
    }

    // DISTINCT
    if (isDistinct) {
      const seen = new Set<string>();
      resultRows = resultRows.filter((r) => {
        const sig = JSON.stringify(outputColumns.map((c) => r[c]));
        if (seen.has(sig)) return false;
        seen.add(sig);
        return true;
      });
    }

    // ORDER BY
    if (orderEx.value) {
      const orderSpecs = splitTopLevelCommas(orderEx.value).map((spec) => {
        const parts = spec.trim().split(/\s+/);
        return {
          col: parts[0],
          dir: (parts[1]?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC') as 'ASC' | 'DESC',
        };
      });

      resultRows.sort((a, b) => {
        for (const spec of orderSpecs) {
          const va = getFieldCaseInsensitive(a, spec.col);
          const vb = getFieldCaseInsensitive(b, spec.col);
          const na = Number(va);
          const nb = Number(vb);
          const cmp =
            va !== null && vb !== null && Number.isFinite(na) && Number.isFinite(nb)
              ? na - nb
              : String(va ?? '').localeCompare(String(vb ?? ''));
          if (cmp !== 0) return spec.dir === 'DESC' ? -cmp : cmp;
        }
        return 0;
      });
    }

    // LIMIT
    if (limitEx.value) {
      const lim = Number(limitEx.value);
      if (Number.isFinite(lim) && lim >= 0) {
        resultRows = resultRows.slice(0, lim);
      }
    }

    const executionMs = Number((performance.now() - t0).toFixed(2));
    return {
      columns: outputColumns,
      rows: resultRows,
      rowCount: resultRows.length,
      executionMs,
    };
  } catch (err) {
    return {
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs: Number((performance.now() - t0).toFixed(2)),
      error: err instanceof Error ? err.message : 'SQL execution failed',
    };
  }
}

export interface SqlPreset {
  id: string;
  title: string;
  topic: string;
  query: string;
}

export const SQL_QUERY_PRESETS: SqlPreset[] = [
  {
    id: 'regional-summary',
    title: 'Regional Revenue & Margin Rollup',
    topic: 'GROUP BY · Aggregation',
    query: `SELECT
  Region,
  COUNT(*) AS Orders,
  SUM(Quantity) AS TotalUnits,
  SUM(NetRevenue) AS TotalRevenue,
  SUM(GrossProfit) AS TotalProfit,
  ROUND((SUM(GrossProfit) / SUM(NetRevenue)) * 100, 1) AS GrossMarginPct
FROM sales_clean
GROUP BY Region
ORDER BY TotalRevenue DESC`,
  },
  {
    id: 'monthly-running-total',
    title: 'Monthly Revenue & Cumulative YTD',
    topic: 'Window Function · SUM() OVER',
    query: `SELECT
  MonthKey,
  COUNT(*) AS Orders,
  SUM(NetRevenue) AS MonthlyRevenue,
  SUM(MonthlyRevenue) OVER (ORDER BY MonthKey ASC) AS CumulativeYTD
FROM sales_clean
GROUP BY MonthKey
ORDER BY MonthKey ASC`,
  },
  {
    id: 'region-category-rank',
    title: 'Top Categories Ranked by Region',
    topic: 'Window Function · RANK() OVER',
    query: `SELECT
  Region,
  Category,
  SUM(NetRevenue) AS CategoryRevenue,
  RANK() OVER (PARTITION BY Region ORDER BY CategoryRevenue DESC) AS RegionRank
FROM sales_clean
GROUP BY Region, Category
ORDER BY Region ASC, RegionRank ASC`,
  },
  {
    id: 'product-join-audit',
    title: 'Product Target Margin vs Actual',
    topic: 'INNER JOIN · products',
    query: `SELECT
  s.Product,
  p.Category,
  p.TargetMarginPct,
  COUNT(*) AS Orders,
  ROUND(AVG(s.MarginPct), 1) AS ActualAvgMargin,
  SUM(s.NetRevenue) AS TotalRevenue
FROM sales_clean s
INNER JOIN products p ON s.Product = p.Product
GROUP BY Product, Category, TargetMarginPct
ORDER BY TotalRevenue DESC`,
  },
  {
    id: 'raw-duplicate-audit',
    title: 'Detect Duplicate Order IDs in Raw Excel',
    topic: 'Data Quality · HAVING',
    query: `SELECT
  OrderID,
  COUNT(*) AS Occurrences,
  Region,
  Product
FROM sales_raw
GROUP BY OrderID, Region, Product
HAVING COUNT(*) > 1
ORDER BY Occurrences DESC`,
  },
  {
    id: 'quota-attainment',
    title: 'Territory Quota Attainment',
    topic: 'INNER JOIN · regions',
    query: `SELECT
  r.Region,
  r.TerritoryLead,
  r.AnnualQuota,
  SUM(s.NetRevenue) AS ActualRevenue,
  ROUND((SUM(s.NetRevenue) / r.AnnualQuota) * 100, 1) AS QuotaPct
FROM sales_clean s
INNER JOIN regions r ON s.Region = r.Region
GROUP BY Region, TerritoryLead, AnnualQuota
ORDER BY QuotaPct DESC`,
  },
];
