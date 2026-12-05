import type { CleanSalesRow } from '../types/analytics';

export const EXCEL_COLUMNS: { letter: string; key: keyof CleanSalesRow; label: string; numeric: boolean }[] = [
  { letter: 'A', key: 'OrderID', label: 'OrderID', numeric: false },
  { letter: 'B', key: 'OrderDate', label: 'OrderDate', numeric: false },
  { letter: 'C', key: 'Region', label: 'Region', numeric: false },
  { letter: 'D', key: 'Category', label: 'Category', numeric: false },
  { letter: 'E', key: 'Product', label: 'Product', numeric: false },
  { letter: 'F', key: 'Channel', label: 'Channel', numeric: false },
  { letter: 'G', key: 'Quantity', label: 'Quantity', numeric: true },
  { letter: 'H', key: 'UnitPrice', label: 'UnitPrice', numeric: true },
  { letter: 'I', key: 'UnitCost', label: 'UnitCost', numeric: true },
  { letter: 'J', key: 'DiscountPct', label: 'DiscountPct', numeric: true },
  { letter: 'K', key: 'NetRevenue', label: 'NetRevenue', numeric: true },
  { letter: 'L', key: 'GrossProfit', label: 'GrossProfit', numeric: true },
  { letter: 'M', key: 'MarginPct', label: 'MarginPct', numeric: true },
];

export interface FormulaEvalResult {
  value: number | string;
  formatted: string;
  error?: string;
}

const LETTER_TO_KEY = new Map<string, keyof CleanSalesRow>(
  EXCEL_COLUMNS.map((c) => [c.letter, c.key])
);

const NAME_TO_KEY = new Map<string, keyof CleanSalesRow>(
  EXCEL_COLUMNS.map((c) => [c.key.toLowerCase(), c.key])
);

function getCellValue(rows: CleanSalesRow[], colKey: keyof CleanSalesRow, excelRowNumber: number): string | number {
  // Excel row 1 is header; data begins at row 2 -> rows[0]
  const idx = excelRowNumber - 2;
  if (idx < 0 || idx >= rows.length) return 0;
  const val = rows[idx][colKey];
  if (typeof val === 'number' || typeof val === 'string') return val;
  return 0;
}

function resolveRangeValues(rows: CleanSalesRow[], expr: string): (string | number)[] {
  const trimmed = expr.trim();

  // Named column shorthand e.g., NetRevenue or Region
  const namedKey = NAME_TO_KEY.get(trimmed.toLowerCase());
  if (namedKey) {
    return rows.map((r) => {
      const v = r[namedKey];
      return typeof v === 'number' || typeof v === 'string' ? v : 0;
    });
  }

  // Whole column range e.g. K:K
  const fullColMatch = /^([A-M]):([A-M])$/i.exec(trimmed);
  if (fullColMatch) {
    const key = LETTER_TO_KEY.get(fullColMatch[1].toUpperCase());
    if (!key) return [];
    return rows.map((r) => {
      const v = r[key];
      return typeof v === 'number' || typeof v === 'string' ? v : 0;
    });
  }

  // Explicit range e.g. K2:K25
  const rangeMatch = /^([A-M])(\d+):([A-M])(\d+)$/i.exec(trimmed);
  if (rangeMatch) {
    const startCol = rangeMatch[1].toUpperCase();
    const startRow = Math.max(2, Number(rangeMatch[2]));
    const endCol = rangeMatch[3].toUpperCase();
    const endRow = Math.min(rows.length + 1, Number(rangeMatch[4]));
    const startColIdx = EXCEL_COLUMNS.findIndex((c) => c.letter === startCol);
    const endColIdx = EXCEL_COLUMNS.findIndex((c) => c.letter === endCol);
    if (startColIdx === -1 || endColIdx === -1) return [];

    const out: (string | number)[] = [];
    for (let r = startRow; r <= endRow; r++) {
      for (let c = Math.min(startColIdx, endColIdx); c <= Math.max(startColIdx, endColIdx); c++) {
        out.push(getCellValue(rows, EXCEL_COLUMNS[c].key, r));
      }
    }
    return out;
  }

  // Single cell e.g. K2
  const singleMatch = /^([A-M])(\d+)$/i.exec(trimmed);
  if (singleMatch) {
    const key = LETTER_TO_KEY.get(singleMatch[1].toUpperCase());
    if (!key) return [];
    return [getCellValue(rows, key, Number(singleMatch[2]))];
  }

  return [];
}

function splitTopLevelArgs(argStr: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let inQuotes = false;
  let current = '';

  for (let i = 0; i < argStr.length; i++) {
    const ch = argStr[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (!inQuotes && ch === '(') {
      depth++;
      current += ch;
    } else if (!inQuotes && ch === ')') {
      depth--;
      current += ch;
    } else if (!inQuotes && depth === 0 && ch === ',') {
      args.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim() !== '') args.push(current.trim());
  return args;
}

function stripQuotes(s: string): string {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  return t;
}

function matchesCriteria(value: string | number, criteriaRaw: string): boolean {
  const criteria = stripQuotes(criteriaRaw);
  const opMatch = /^(>=|<=|<>|!=|>|<|=)(.*)$/.exec(criteria);
  if (opMatch) {
    const [, op, rhsStr] = opMatch;
    const rhsNum = Number(rhsStr);
    const valNum = Number(value);
    const bothNumeric = !Number.isNaN(rhsNum) && !Number.isNaN(valNum) && rhsStr.trim() !== '';
    switch (op) {
      case '>': return bothNumeric ? valNum > rhsNum : String(value) > rhsStr;
      case '<': return bothNumeric ? valNum < rhsNum : String(value) < rhsStr;
      case '>=': return bothNumeric ? valNum >= rhsNum : String(value) >= rhsStr;
      case '<=': return bothNumeric ? valNum <= rhsNum : String(value) <= rhsStr;
      case '<>':
      case '!=': return String(value).toLowerCase() !== rhsStr.toLowerCase();
      case '=': return String(value).toLowerCase() === rhsStr.toLowerCase();
    }
  }
  return String(value).toLowerCase() === criteria.toLowerCase();
}

function toNums(vals: (string | number)[]): number[] {
  return vals.map((v) => Number(v)).filter((n) => Number.isFinite(n));
}

function evalNode(expr: string, rows: CleanSalesRow[]): number | string {
  const trimmed = expr.trim();
  if (!trimmed) return '';

  // Quoted string literal
  if (/^"[^"]*"$/.test(trimmed)) {
    return trimmed.slice(1, -1);
  }

  // Plain numeric literal
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return Number(trimmed);
  }

  // Function call NAME(args...)
  const fnMatch = /^([A-Z0-9_.]+)\((.*)\)$/i.exec(trimmed);
  if (fnMatch) {
    const fn = fnMatch[1].toUpperCase();
    const args = splitTopLevelArgs(fnMatch[2]);

    switch (fn) {
      case 'SUM': {
        const nums = args.flatMap((a) => {
          const range = resolveRangeValues(rows, a);
          return range.length > 0 ? toNums(range) : [Number(evalNode(a, rows))];
        });
        return nums.reduce((acc, n) => acc + (Number.isFinite(n) ? n : 0), 0);
      }
      case 'AVERAGE': {
        const nums = args.flatMap((a) => {
          const range = resolveRangeValues(rows, a);
          return range.length > 0 ? toNums(range) : [Number(evalNode(a, rows))];
        }).filter(Number.isFinite);
        return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
      }
      case 'COUNT': {
        const vals = args.flatMap((a) => resolveRangeValues(rows, a));
        return vals.filter((v) => typeof v === 'number' && Number.isFinite(v)).length;
      }
      case 'COUNTA': {
        const vals = args.flatMap((a) => resolveRangeValues(rows, a));
        return vals.filter((v) => String(v).trim() !== '').length;
      }
      case 'MIN': {
        const nums = args.flatMap((a) => toNums(resolveRangeValues(rows, a)));
        return nums.length ? Math.min(...nums) : 0;
      }
      case 'MAX': {
        const nums = args.flatMap((a) => toNums(resolveRangeValues(rows, a)));
        return nums.length ? Math.max(...nums) : 0;
      }
      case 'MEDIAN': {
        const nums = args.flatMap((a) => toNums(resolveRangeValues(rows, a))).sort((a, b) => a - b);
        if (!nums.length) return 0;
        const mid = Math.floor(nums.length / 2);
        return nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
      }
      case 'STDEV.S':
      case 'STDEV': {
        const nums = args.flatMap((a) => toNums(resolveRangeValues(rows, a)));
        if (nums.length < 2) return 0;
        const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
        const variance = nums.reduce((acc, n) => acc + (n - mean) ** 2, 0) / (nums.length - 1);
        return Math.sqrt(variance);
      }
      case 'ROUND': {
        const val = Number(evalNode(args[0] ?? '0', rows));
        const digits = Number(evalNode(args[1] ?? '0', rows));
        const factor = 10 ** digits;
        return Math.round(val * factor) / factor;
      }
      case 'ABS': {
        return Math.abs(Number(evalNode(args[0] ?? '0', rows)));
      }
      case 'TRIM': {
        return String(evalNode(args[0] ?? '', rows)).trim().replace(/\s+/g, ' ');
      }
      case 'PROPER': {
        return String(evalNode(args[0] ?? '', rows))
          .trim()
          .split(/\s+/)
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
          .join(' ');
      }
      case 'COUNTIF': {
        if (args.length < 2) throw new Error('COUNTIF requires (range, criteria)');
        const range = resolveRangeValues(rows, args[0]);
        return range.filter((v) => matchesCriteria(v, args[1])).length;
      }
      case 'SUMIF': {
        if (args.length < 2) throw new Error('SUMIF requires (criteria_range, criteria, [sum_range])');
        const critRange = resolveRangeValues(rows, args[0]);
        const sumRange = args[2] ? resolveRangeValues(rows, args[2]) : critRange;
        let total = 0;
        for (let i = 0; i < critRange.length; i++) {
          if (matchesCriteria(critRange[i], args[1])) {
            total += Number(sumRange[i]) || 0;
          }
        }
        return total;
      }
      case 'SUMIFS': {
        if (args.length < 3 || args.length % 2 === 0) {
          throw new Error('SUMIFS requires (sum_range, criteria_range1, criteria1, ...)');
        }
        const sumRange = resolveRangeValues(rows, args[0]);
        const pairs: { range: (string | number)[]; crit: string }[] = [];
        for (let i = 1; i < args.length; i += 2) {
          pairs.push({ range: resolveRangeValues(rows, args[i]), crit: args[i + 1] });
        }
        let total = 0;
        for (let idx = 0; idx < sumRange.length; idx++) {
          const allMatch = pairs.every((p) => matchesCriteria(p.range[idx] ?? '', p.crit));
          if (allMatch) total += Number(sumRange[idx]) || 0;
        }
        return total;
      }
      case 'COUNTIFS': {
        if (args.length < 2 || args.length % 2 !== 0) {
          throw new Error('COUNTIFS requires pairs of (criteria_range, criteria)');
        }
        const pairs: { range: (string | number)[]; crit: string }[] = [];
        for (let i = 0; i < args.length; i += 2) {
          pairs.push({ range: resolveRangeValues(rows, args[i]), crit: args[i + 1] });
        }
        const len = pairs[0]?.range.length ?? 0;
        let count = 0;
        for (let idx = 0; idx < len; idx++) {
          if (pairs.every((p) => matchesCriteria(p.range[idx] ?? '', p.crit))) count++;
        }
        return count;
      }
      case 'AVERAGEIF': {
        if (args.length < 2) throw new Error('AVERAGEIF requires (criteria_range, criteria, [avg_range])');
        const critRange = resolveRangeValues(rows, args[0]);
        const avgRange = args[2] ? resolveRangeValues(rows, args[2]) : critRange;
        let total = 0;
        let count = 0;
        for (let i = 0; i < critRange.length; i++) {
          if (matchesCriteria(critRange[i], args[1])) {
            total += Number(avgRange[i]) || 0;
            count++;
          }
        }
        return count > 0 ? total / count : 0;
      }
      case 'XLOOKUP': {
        if (args.length < 3) throw new Error('XLOOKUP requires (lookup_value, lookup_array, return_array, [if_not_found])');
        const lookupVal = String(evalNode(args[0], rows)).toLowerCase();
        const lookupArr = resolveRangeValues(rows, args[1]);
        const returnArr = resolveRangeValues(rows, args[2]);
        const notFound = args[3] ? evalNode(args[3], rows) : '#N/A';
        const idx = lookupArr.findIndex((v) => String(v).toLowerCase() === lookupVal);
        return idx >= 0 ? (returnArr[idx] ?? notFound) : notFound;
      }
      case 'VLOOKUP': {
        if (args.length < 3) throw new Error('VLOOKUP requires (lookup_value, table_range, col_index)');
        const lookupVal = String(evalNode(args[0], rows)).toLowerCase();
        const rangeMatch = /^([A-M])(\d+):([A-M])(\d+)$/i.exec(args[1].trim());
        if (!rangeMatch) throw new Error('VLOOKUP table_range must be like A2:M120');
        const startColIdx = EXCEL_COLUMNS.findIndex((c) => c.letter === rangeMatch[1].toUpperCase());
        const startRow = Math.max(2, Number(rangeMatch[2]));
        const endRow = Math.min(rows.length + 1, Number(rangeMatch[4]));
        const colOffset = Number(evalNode(args[2], rows)) - 1;
        const targetCol = EXCEL_COLUMNS[startColIdx + colOffset];
        const keyCol = EXCEL_COLUMNS[startColIdx];
        if (!keyCol || !targetCol) throw new Error('#REF! Column index out of range');

        for (let r = startRow; r <= endRow; r++) {
          const candidate = String(getCellValue(rows, keyCol.key, r)).toLowerCase();
          if (candidate === lookupVal) {
            return getCellValue(rows, targetCol.key, r);
          }
        }
        return '#N/A';
      }
      case 'MATCH': {
        if (args.length < 2) throw new Error('MATCH requires (lookup_value, lookup_array)');
        const lookupVal = String(evalNode(args[0], rows)).toLowerCase();
        const arr = resolveRangeValues(rows, args[1]);
        const idx = arr.findIndex((v) => String(v).toLowerCase() === lookupVal);
        return idx >= 0 ? idx + 1 : '#N/A';
      }
      case 'INDEX': {
        if (args.length < 2) throw new Error('INDEX requires (array, row_num)');
        const arr = resolveRangeValues(rows, args[0]);
        const rowNum = Number(evalNode(args[1], rows));
        if (!Number.isFinite(rowNum) || rowNum < 1 || rowNum > arr.length) return '#REF!';
        return arr[rowNum - 1];
      }
      case 'IF': {
        if (args.length < 3) throw new Error('IF requires (condition, value_if_true, value_if_false)');
        const condMatch = /^(.+?)(>=|<=|<>|!=|=|>|<)(.+)$/.exec(args[0]);
        let truthy = false;
        if (condMatch) {
          const lhs = evalNode(condMatch[1], rows);
          const rhs = evalNode(condMatch[3], rows);
          const op = condMatch[2];
          const lNum = Number(lhs);
          const rNum = Number(rhs);
          const numeric = Number.isFinite(lNum) && Number.isFinite(rNum) && lhs !== '' && rhs !== '';
          if (op === '>') truthy = numeric ? lNum > rNum : String(lhs) > String(rhs);
          else if (op === '<') truthy = numeric ? lNum < rNum : String(lhs) < String(rhs);
          else if (op === '>=') truthy = numeric ? lNum >= rNum : String(lhs) >= String(rhs);
          else if (op === '<=') truthy = numeric ? lNum <= rNum : String(lhs) <= String(rhs);
          else if (op === '=' ) truthy = String(lhs).toLowerCase() === String(rhs).toLowerCase();
          else truthy = String(lhs).toLowerCase() !== String(rhs).toLowerCase();
        } else {
          truthy = Boolean(evalNode(args[0], rows));
        }
        return truthy ? evalNode(args[1], rows) : evalNode(args[2], rows);
      }
      case 'IFERROR': {
        try {
          const val = evalNode(args[0] ?? '', rows);
          if (typeof val === 'string' && val.startsWith('#')) {
            return evalNode(args[1] ?? '0', rows);
          }
          return val;
        } catch {
          return evalNode(args[1] ?? '0', rows);
        }
      }
      default:
        throw new Error(`Unsupported Excel function: ${fn}`);
    }
  }

  // Single cell reference e.g. K2
  const singleMatch = /^([A-M])(\d+)$/i.exec(trimmed);
  if (singleMatch) {
    const key = LETTER_TO_KEY.get(singleMatch[1].toUpperCase());
    if (key) return getCellValue(rows, key, Number(singleMatch[2]));
  }

  // Basic binary arithmetic outside parentheses (+, -, *, /)
  for (const ops of [['+', '-'], ['*', '/']]) {
    let depth = 0;
    let inQuotes = false;
    for (let i = trimmed.length - 1; i >= 1; i--) {
      const ch = trimmed[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === ')') depth++;
      else if (!inQuotes && ch === '(') depth--;
      else if (!inQuotes && depth === 0 && ops.includes(ch)) {
        const left = Number(evalNode(trimmed.slice(0, i), rows));
        const right = Number(evalNode(trimmed.slice(i + 1), rows));
        if (ch === '+') return left + right;
        if (ch === '-') return left - right;
        if (ch === '*') return left * right;
        if (ch === '/') return right === 0 ? '#DIV/0!' : left / right;
      }
    }
  }

  // Unwrap outer parentheses
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    return evalNode(trimmed.slice(1, -1), rows);
  }

  throw new Error(`Invalid formula syntax near "${trimmed}"`);
}

export function evaluateExcelFormula(formulaInput: string, rows: CleanSalesRow[]): FormulaEvalResult {
  const raw = formulaInput.trim();
  if (!raw) {
    return { value: '', formatted: '—', error: 'Enter a formula starting with = (e.g., =SUM(K2:K117))' };
  }
  const expression = raw.startsWith('=') ? raw.slice(1).trim() : raw;
  try {
    const result = evalNode(expression, rows);
    if (typeof result === 'number') {
      const formatted = Number.isInteger(result)
        ? result.toLocaleString('en-US')
        : result.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return { value: Number(result.toFixed(4)), formatted };
    }
    return { value: result, formatted: String(result) };
  } catch (err) {
    return {
      value: '#ERROR!',
      formatted: '#ERROR!',
      error: err instanceof Error ? err.message : 'Formula evaluation failed',
    };
  }
}

export interface FormulaPreset {
  id: string;
  label: string;
  category: string;
  formula: string;
  explanation: string;
}

export const EXCEL_FORMULA_PRESETS: FormulaPreset[] = [
  {
    id: 'sumifs-na-software',
    label: 'Multi-Criteria Revenue (SUMIFS)',
    category: 'Aggregation',
    formula: '=SUMIFS(NetRevenue, Region, "North America", Category, "Enterprise Software")',
    explanation: 'Sums NetRevenue where Region is North America AND Category is Enterprise Software.',
  },
  {
    id: 'xlookup-order',
    label: 'Order Lookup (XLOOKUP)',
    category: 'Lookup',
    formula: '=XLOOKUP("ORD-1015", OrderID, NetRevenue, "Not Found")',
    explanation: 'Modern replacement for VLOOKUP locating ORD-1015 and returning its NetRevenue.',
  },
  {
    id: 'index-match',
    label: 'Dynamic Product Margin (INDEX/MATCH)',
    category: 'Lookup',
    formula: '=INDEX(MarginPct, MATCH("ORD-1025", OrderID))',
    explanation: 'Combines INDEX and MATCH to retrieve the exact gross margin % for ORD-1025.',
  },
  {
    id: 'countifs-high-value',
    label: 'High-Value Deal Count (COUNTIFS)',
    category: 'Conditional',
    formula: '=COUNTIFS(NetRevenue, ">20000", MarginPct, ">=50")',
    explanation: 'Counts orders exceeding $20,000 NetRevenue with Gross Margin of at least 50%.',
  },
  {
    id: 'margin-ratio',
    label: 'Weighted Gross Margin % (SUM Ratio)',
    category: 'Finance',
    formula: '=ROUND((SUM(GrossProfit) / SUM(NetRevenue)) * 100, 2)',
    explanation: 'Computes true revenue-weighted gross margin across all rows (avoiding average-of-averages error).',
  },
  {
    id: 'stdev-rev',
    label: 'Order Revenue Volatility (STDEV.S)',
    category: 'Statistics',
    formula: '=ROUND(STDEV.S(NetRevenue), 2)',
    explanation: 'Calculates sample standard deviation across order NetRevenue values.',
  },
];
