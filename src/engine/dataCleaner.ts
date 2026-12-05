import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  CleanSalesRow,
  CleaningConfig,
  CleaningLogEntry,
  ColumnProfile,
  DashboardFilters,
  DataAuditReport,
  DatasetProfileReport,
  DaxMetrics,
  ImportedSheetMeta,
  IssueSummary,
  IssueType,
  PivotAgg,
  PivotDimension,
  PivotMetric,
  PivotResult,
  RawSalesRow,
  RowFlag,
} from '../types/analytics';

export const RAW_CLEANING_CONFIG: CleaningConfig = {
  trimAndStandardize: false,
  standardizeDates: false,
  parseNumericStrings: false,
  removeDuplicates: false,
  imputeMissingValues: false,
  fixNegativeQuantities: false,
  capPriceOutliers: false,
  removeJunkRows: false,
  fixExcelErrors: false,
  normalizeContacts: false,
  maskSensitiveData: false,
  missingStrategy: 'median',
};

export const IMPROVED_CLEANING_CONFIG: CleaningConfig = {
  trimAndStandardize: true,
  standardizeDates: true,
  parseNumericStrings: true,
  removeDuplicates: true,
  imputeMissingValues: true,
  fixNegativeQuantities: true,
  capPriceOutliers: true,
  removeJunkRows: true,
  fixExcelErrors: true,
  normalizeContacts: true,
  maskSensitiveData: false,
  missingStrategy: 'median',
};

const CANONICAL_REGIONS: Record<string, string> = {
  'north america': 'North America',
  na: 'North America',
  emea: 'EMEA',
  apac: 'APAC',
  latam: 'LATAM',
};

const CANONICAL_CATEGORIES: Record<string, string> = {
  'enterprise software': 'Enterprise Software',
  'cloud hardware': 'Cloud Hardware',
  'analytics modules': 'Analytics Modules',
  'data infrastructure': 'Data Infrastructure',
  'advisory services': 'Advisory Services',
};

const CANONICAL_CHANNELS: Record<string, string> = {
  'direct enterprise': 'Direct Enterprise',
  'partner reseller': 'Partner Reseller',
  'digital self-serve': 'Digital Self-Serve',
};

const CANONICAL_CITIES = [
  'New York',
  'San Francisco',
  'Toronto',
  'London',
  'Berlin',
  'Dubai',
  'Delhi',
  'Mumbai',
  'Singapore',
  'Sao Paulo',
  'Mexico City',
];

const EXCEL_ERROR_TOKENS = new Set(['#N/A', '#DIV/0!', '#REF!', '#VALUE!', '#NAME?', '#NUM!', '#NULL!']);

const MONTH_MAP: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function toTitleCase(input: string): string {
  return input
    .trim()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

export function normalizeTextField(value: string, lookup: Record<string, string>): string {
  const trimmed = String(value ?? '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim().replace(/\s+/g, ' ');
  const key = trimmed.toLowerCase();
  if (lookup[key]) return lookup[key];
  return toTitleCase(trimmed);
}

export function fuzzyNormalizeCity(rawCity: string | undefined): string {
  const cleaned = String(rawCity ?? '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Unassigned';
  const lower = cleaned.toLowerCase();
  // Exact or close Levenshtein match (e.g. "Dehli" -> "Delhi", "Mumbay" -> "Mumbai")
  let best = cleaned;
  let bestDist = Infinity;
  for (const canonical of CANONICAL_CITIES) {
    const dist = levenshtein(lower, canonical.toLowerCase());
    if (dist < bestDist) {
      bestDist = dist;
      best = canonical;
    }
  }
  if (bestDist <= 2) return best;
  return toTitleCase(cleaned);
}

export function isExcelErrorValue(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  return EXCEL_ERROR_TOKENS.has(val.trim().toUpperCase());
}

export function isJunkOrBlankRow(row: RawSalesRow): boolean {
  const id = String(row.OrderID ?? '').trim().toUpperCase();
  const isSubtotal = id === 'SUBTOTAL' || id === 'TOTAL' || id === 'GRAND TOTAL';
  const isBlank =
    id === '' &&
    String(row.Product ?? '').trim() === '' &&
    String(row.Region ?? '').trim() === '';
  return isSubtotal || isBlank;
}

export function normalizeEmail(raw: string | undefined): string {
  const s = String(raw ?? '').trim().replace(/\s+/g, '').toLowerCase();
  return s;
}

export function normalizePhone(raw: string | undefined): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `+1-${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1-${digits.slice(1, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  return String(raw ?? '').trim();
}

export function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const local = parts[0];
  return `${local.slice(0, 2)}***@${parts[1]}`;
}

export function maskPhone(phone: string): string {
  if (phone.length < 4) return '***';
  return `***-***-${phone.slice(-4)}`;
}

export function maskPersonName(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => (part.length > 1 ? `${part[0]}***` : part))
    .join(' ');
}

export function isIsoDate(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

export function parseToIsoDate(raw: string): string {
  const s = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (slashMatch) {
    const [, mm, dd, yyyy] = slashMatch;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }

  const dashMonMatch = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(s);
  if (dashMonMatch) {
    const [, dd, mon, yyyy] = dashMonMatch;
    const mm = MONTH_MAP[mon.toLowerCase()] ?? '01';
    return `${yyyy}-${mm}-${dd.padStart(2, '0')}`;
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const yyyy = parsed.getUTCFullYear();
    const mm = String(parsed.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(parsed.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  return '2025-01-01';
}

export function isCurrencyOrNumericString(val: number | string | null | undefined): boolean {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (trimmed === '' || isExcelErrorValue(trimmed)) return false;
  return /[$€£₹,]/.test(trimmed);
}

export function parseLooseNumber(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const trimmed = val.trim();
  if (trimmed === '' || isExcelErrorValue(trimmed)) return null;
  const cleaned = trimmed.replace(/[$€£₹,\s%]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function computeMean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function getQuarterFromMonth(monthKey: string): string {
  const m = Number(monthKey.split('-')[1] || 1);
  if (m <= 3) return 'Q1';
  if (m <= 6) return 'Q2';
  if (m <= 9) return 'Q3';
  return 'Q4';
}

export interface ProcessDatasetResult {
  rows: CleanSalesRow[];
  audit: DataAuditReport;
  duplicateRowIndices: number[];
  changeLog: CleaningLogEntry[];
}

/**
 * Full SheetSense Data Audit & Auto-Clean Engine.
 * Supports fuzzy typo correction, Excel error cell repair, junk/subtotal row removal,
 * configurable missing-value strategies, contact normalization, and PII masking.
 */
export function processExcelDataset(
  rawRows: RawSalesRow[],
  config: CleaningConfig
): ProcessDatasetResult {
  const costsByCategory: Record<string, number[]> = {};
  const pricesByCategory: Record<string, number[]> = {};
  const discountsAll: number[] = [];

  for (const row of rawRows) {
    if (isJunkOrBlankRow(row)) continue;
    const cat = normalizeTextField(row.Category, CANONICAL_CATEGORIES);
    const cost = parseLooseNumber(row.UnitCost);
    const price = parseLooseNumber(row.UnitPrice);
    const disc = parseLooseNumber(row.DiscountPct);

    if (cost !== null && cost > 0) {
      if (!costsByCategory[cat]) costsByCategory[cat] = [];
      costsByCategory[cat].push(cost);
    }
    if (price !== null && price > 0) {
      if (!pricesByCategory[cat]) pricesByCategory[cat] = [];
      pricesByCategory[cat].push(price);
    }
    if (disc !== null && disc >= 0 && disc <= 0.6) {
      discountsAll.push(disc);
    }
  }

  const statCostByCategory: Record<string, number> = {};
  const medianPriceByCategory: Record<string, number> = {};
  const upperPriceBoundByCategory: Record<string, number> = {};

  for (const cat of Object.keys(costsByCategory)) {
    statCostByCategory[cat] = Math.round(
      config.missingStrategy === 'mean'
        ? computeMean(costsByCategory[cat])
        : computeMedian(costsByCategory[cat])
    );
  }
  for (const cat of Object.keys(pricesByCategory)) {
    const sorted = [...pricesByCategory[cat]].sort((a, b) => a - b);
    const med = computeMedian(sorted);
    medianPriceByCategory[cat] = Math.round(med);
    const q1 = sorted[Math.floor(sorted.length * 0.25)] ?? med;
    const q3 = sorted[Math.floor(sorted.length * 0.75)] ?? med;
    const iqr = Math.max(q3 - q1, med * 0.25);
    upperPriceBoundByCategory[cat] = Math.min(q3 + 2.5 * iqr, med * 3.5);
  }

  const globalStatCost = Math.round(computeMedian(Object.values(statCostByCategory))) || 500;
  const globalStatDiscount =
    Number(
      (config.missingStrategy === 'mean'
        ? computeMean(discountsAll)
        : computeMedian(discountsAll)
      ).toFixed(2)
    ) || 0.06;

  const detected: Record<IssueType, number> = {
    junk_row: 0,
    casing_whitespace: 0,
    date_format: 0,
    currency_string: 0,
    missing_value: 0,
    excel_error: 0,
    contact_format: 0,
    negative_quantity: 0,
    price_outlier: 0,
    duplicate: 0,
  };
  const resolved: Record<IssueType, number> = {
    junk_row: 0,
    casing_whitespace: 0,
    date_format: 0,
    currency_string: 0,
    missing_value: 0,
    excel_error: 0,
    contact_format: 0,
    negative_quantity: 0,
    price_outlier: 0,
    duplicate: 0,
  };

  const seenOrderIds = new Set<string>();
  const duplicateRowIndices: number[] = [];
  const changeLog: CleaningLogEntry[] = [];
  const outputRows: CleanSalesRow[] = [];

  let rawTotalNetRevenue = 0;
  let cleanTotalNetRevenue = 0;
  let lastValidCost = globalStatCost;
  let lastValidDiscount = globalStatDiscount;

  for (const raw of rawRows) {
    const flags: RowFlag[] = [];
    const normalizedId = String(raw.OrderID ?? '').trim();

    // 0. Junk / Blank / Subtotal Rows
    if (isJunkOrBlankRow(raw)) {
      detected.junk_row += 1;
      if (config.removeJunkRows) {
        resolved.junk_row += 1;
        changeLog.push({
          rowIndex: raw.rowIndex,
          orderId: normalizedId || '(blank)',
          field: 'Row',
          rule: 'Remove junk/subtotal row',
          before: normalizedId || 'Empty row',
          after: 'Removed',
        });
        continue;
      } else {
        flags.push({
          field: 'OrderID',
          type: 'junk_row',
          originalValue: normalizedId || '(blank)',
          cleanedValue: 'Drop junk row',
          resolved: false,
        });
      }
    }

    const rawQtyNum = typeof raw.Quantity === 'number' ? raw.Quantity : Number(raw.Quantity) || 0;
    const rawPriceNum = typeof raw.UnitPrice === 'number' ? raw.UnitPrice : Number(raw.UnitPrice) || 0;
    const rawDiscNum = typeof raw.DiscountPct === 'number' ? raw.DiscountPct : Number(raw.DiscountPct) || 0;
    rawTotalNetRevenue += rawQtyNum * rawPriceNum * (1 - rawDiscNum);

    // Duplicate Order ID check
    const isDuplicate = normalizedId !== '' && seenOrderIds.has(normalizedId);
    if (normalizedId !== '') seenOrderIds.add(normalizedId);

    if (isDuplicate) {
      detected.duplicate += 1;
      duplicateRowIndices.push(raw.rowIndex);
      if (config.removeDuplicates) {
        resolved.duplicate += 1;
        changeLog.push({
          rowIndex: raw.rowIndex,
          orderId: normalizedId,
          field: 'OrderID',
          rule: 'Deduplicate OrderID',
          before: normalizedId,
          after: 'Removed duplicate',
        });
        continue;
      } else {
        flags.push({
          field: 'OrderID',
          type: 'duplicate',
          originalValue: normalizedId,
          cleanedValue: 'Drop duplicate',
          resolved: false,
        });
      }
    }

    // 1. Text Standardization + Fuzzy City Typo Repair
    const rawRegionStr = String(raw.Region ?? '');
    const rawCategoryStr = String(raw.Category ?? '');
    const rawChannelStr = String(raw.Channel ?? '');
    const rawCityStr = String(raw.City ?? 'General');
    const rawOrderDateStr = String(raw.OrderDate ?? '');

    const normRegion = normalizeTextField(rawRegionStr, CANONICAL_REGIONS);
    const normCategory = normalizeTextField(rawCategoryStr, CANONICAL_CATEGORIES);
    const normChannel = normalizeTextField(rawChannelStr, CANONICAL_CHANNELS);
    const normCity = fuzzyNormalizeCity(rawCityStr);

    let region = rawRegionStr;
    if (rawRegionStr !== normRegion && rawRegionStr.trim() !== '') {
      detected.casing_whitespace += 1;
      if (config.trimAndStandardize) {
        region = normRegion;
        resolved.casing_whitespace += 1;
        flags.push({ field: 'Region', type: 'casing_whitespace', originalValue: rawRegionStr, cleanedValue: normRegion, resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'Region', rule: 'Trim & Proper Case', before: rawRegionStr, after: normRegion });
      } else {
        flags.push({ field: 'Region', type: 'casing_whitespace', originalValue: rawRegionStr, cleanedValue: normRegion, resolved: false });
      }
    }

    let city = rawCityStr;
    if (rawCityStr !== normCity && rawCityStr.trim() !== '') {
      detected.casing_whitespace += 1;
      if (config.trimAndStandardize) {
        city = normCity;
        resolved.casing_whitespace += 1;
        flags.push({ field: 'City', type: 'casing_whitespace', originalValue: rawCityStr, cleanedValue: normCity, resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'City', rule: 'Fuzzy Typo Fix', before: rawCityStr, after: normCity });
      } else {
        flags.push({ field: 'City', type: 'casing_whitespace', originalValue: rawCityStr, cleanedValue: normCity, resolved: false });
      }
    }

    let category = rawCategoryStr;
    if (rawCategoryStr !== normCategory && rawCategoryStr.trim() !== '') {
      detected.casing_whitespace += 1;
      if (config.trimAndStandardize) {
        category = normCategory;
        resolved.casing_whitespace += 1;
        flags.push({ field: 'Category', type: 'casing_whitespace', originalValue: rawCategoryStr, cleanedValue: normCategory, resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'Category', rule: 'Trim & Standardize', before: rawCategoryStr, after: normCategory });
      } else {
        flags.push({ field: 'Category', type: 'casing_whitespace', originalValue: rawCategoryStr, cleanedValue: normCategory, resolved: false });
      }
    }

    let channel = rawChannelStr;
    if (rawChannelStr !== normChannel && rawChannelStr.trim() !== '') {
      detected.casing_whitespace += 1;
      if (config.trimAndStandardize) {
        channel = normChannel;
        resolved.casing_whitespace += 1;
        flags.push({ field: 'Channel', type: 'casing_whitespace', originalValue: rawChannelStr, cleanedValue: normChannel, resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'Channel', rule: 'Trim & Standardize', before: rawChannelStr, after: normChannel });
      } else {
        flags.push({ field: 'Channel', type: 'casing_whitespace', originalValue: rawChannelStr, cleanedValue: normChannel, resolved: false });
      }
    }

    // 2. Date Standardization
    const isoDate = parseToIsoDate(rawOrderDateStr);
    let orderDate = rawOrderDateStr;
    if (rawOrderDateStr && !isIsoDate(rawOrderDateStr)) {
      detected.date_format += 1;
      if (config.standardizeDates) {
        orderDate = isoDate;
        resolved.date_format += 1;
        flags.push({ field: 'OrderDate', type: 'date_format', originalValue: rawOrderDateStr, cleanedValue: isoDate, resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'OrderDate', rule: 'ISO Date Standard', before: rawOrderDateStr, after: isoDate });
      } else {
        flags.push({ field: 'OrderDate', type: 'date_format', originalValue: rawOrderDateStr, cleanedValue: isoDate, resolved: false });
      }
    }
    const monthKey = isoDate.slice(0, 7);
    const quarter = getQuarterFromMonth(monthKey);

    // 3. Contact (Email & Phone) Normalization
    const rawEmail = raw.CustomerEmail ?? '';
    const normEmail = normalizeEmail(rawEmail);
    let email = rawEmail;
    if (rawEmail && rawEmail !== normEmail) {
      detected.contact_format += 1;
      if (config.normalizeContacts) {
        email = normEmail;
        resolved.contact_format += 1;
        flags.push({ field: 'CustomerEmail', type: 'contact_format', originalValue: rawEmail, cleanedValue: normEmail, resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'CustomerEmail', rule: 'Normalize Email', before: rawEmail, after: normEmail });
      } else {
        flags.push({ field: 'CustomerEmail', type: 'contact_format', originalValue: rawEmail, cleanedValue: normEmail, resolved: false });
      }
    }

    const rawPhone = raw.Phone ?? '';
    const normPhone = normalizePhone(rawPhone);
    let phone = rawPhone;
    if (rawPhone && rawPhone !== normPhone) {
      detected.contact_format += 1;
      if (config.normalizeContacts) {
        phone = normPhone;
        resolved.contact_format += 1;
        flags.push({ field: 'Phone', type: 'contact_format', originalValue: rawPhone, cleanedValue: normPhone, resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'Phone', rule: 'Normalize Phone', before: rawPhone, after: normPhone });
      } else {
        flags.push({ field: 'Phone', type: 'contact_format', originalValue: rawPhone, cleanedValue: normPhone, resolved: false });
      }
    }

    // 4. Currency Strings, Excel Error Tokens & Missing Imputation
    let unitPrice: number;
    if (isCurrencyOrNumericString(raw.UnitPrice)) {
      detected.currency_string += 1;
      const parsed = parseLooseNumber(raw.UnitPrice) ?? 0;
      if (config.parseNumericStrings) {
        unitPrice = parsed;
        resolved.currency_string += 1;
        flags.push({ field: 'UnitPrice', type: 'currency_string', originalValue: String(raw.UnitPrice), cleanedValue: String(parsed), resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'UnitPrice', rule: 'Parse Currency Text', before: String(raw.UnitPrice), after: String(parsed) });
      } else {
        unitPrice = 0;
        flags.push({ field: 'UnitPrice', type: 'currency_string', originalValue: String(raw.UnitPrice), cleanedValue: String(parsed), resolved: false });
      }
    } else {
      unitPrice = parseLooseNumber(raw.UnitPrice) ?? 0;
    }

    const imputeCost = () => {
      if (config.missingStrategy === 'zero') return 0;
      if (config.missingStrategy === 'ffill') return lastValidCost;
      return statCostByCategory[normCategory] ?? globalStatCost;
    };
    const imputeDiscount = () => {
      if (config.missingStrategy === 'zero') return 0;
      if (config.missingStrategy === 'ffill') return lastValidDiscount;
      return globalStatDiscount;
    };

    let unitCost: number;
    const rawCostMissing = raw.UnitCost === null || raw.UnitCost === undefined || String(raw.UnitCost).trim() === '';
    if (isExcelErrorValue(raw.UnitCost)) {
      detected.excel_error += 1;
      const repaired = imputeCost();
      if (config.fixExcelErrors) {
        unitCost = repaired;
        resolved.excel_error += 1;
        flags.push({ field: 'UnitCost', type: 'excel_error', originalValue: String(raw.UnitCost), cleanedValue: String(repaired), resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'UnitCost', rule: 'Repair Excel Error', before: String(raw.UnitCost), after: String(repaired) });
      } else {
        unitCost = 0;
        flags.push({ field: 'UnitCost', type: 'excel_error', originalValue: String(raw.UnitCost), cleanedValue: String(repaired), resolved: false });
      }
    } else if (isCurrencyOrNumericString(raw.UnitCost)) {
      detected.currency_string += 1;
      const parsed = parseLooseNumber(raw.UnitCost) ?? 0;
      if (config.parseNumericStrings) {
        unitCost = parsed;
        resolved.currency_string += 1;
        flags.push({ field: 'UnitCost', type: 'currency_string', originalValue: String(raw.UnitCost), cleanedValue: String(parsed), resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'UnitCost', rule: 'Parse Currency Text', before: String(raw.UnitCost), after: String(parsed) });
      } else {
        unitCost = 0;
        flags.push({ field: 'UnitCost', type: 'currency_string', originalValue: String(raw.UnitCost), cleanedValue: String(parsed), resolved: false });
      }
    } else if (rawCostMissing) {
      detected.missing_value += 1;
      const imputed = imputeCost();
      if (config.imputeMissingValues) {
        unitCost = imputed;
        resolved.missing_value += 1;
        flags.push({ field: 'UnitCost', type: 'missing_value', originalValue: '(blank)', cleanedValue: String(imputed), resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'UnitCost', rule: `Impute (${config.missingStrategy})`, before: '(blank)', after: String(imputed) });
      } else {
        unitCost = 0;
        flags.push({ field: 'UnitCost', type: 'missing_value', originalValue: '(blank)', cleanedValue: String(imputed), resolved: false });
      }
    } else {
      unitCost = parseLooseNumber(raw.UnitCost) ?? 0;
      if (unitCost > 0) lastValidCost = unitCost;
    }

    let discountPct: number;
    const rawDiscMissing = raw.DiscountPct === null || raw.DiscountPct === undefined || String(raw.DiscountPct).trim() === '';
    if (isExcelErrorValue(raw.DiscountPct)) {
      detected.excel_error += 1;
      const repaired = imputeDiscount();
      if (config.fixExcelErrors) {
        discountPct = repaired;
        resolved.excel_error += 1;
        flags.push({ field: 'DiscountPct', type: 'excel_error', originalValue: String(raw.DiscountPct), cleanedValue: String(repaired), resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'DiscountPct', rule: 'Repair Excel Error', before: String(raw.DiscountPct), after: String(repaired) });
      } else {
        discountPct = 0;
        flags.push({ field: 'DiscountPct', type: 'excel_error', originalValue: String(raw.DiscountPct), cleanedValue: String(repaired), resolved: false });
      }
    } else if (rawDiscMissing) {
      detected.missing_value += 1;
      const imputed = imputeDiscount();
      if (config.imputeMissingValues) {
        discountPct = imputed;
        resolved.missing_value += 1;
        flags.push({ field: 'DiscountPct', type: 'missing_value', originalValue: '(blank)', cleanedValue: String(imputed), resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'DiscountPct', rule: `Impute (${config.missingStrategy})`, before: '(blank)', after: String(imputed) });
      } else {
        discountPct = 0;
        flags.push({ field: 'DiscountPct', type: 'missing_value', originalValue: '(blank)', cleanedValue: String(imputed), resolved: false });
      }
    } else {
      const parsedDisc = parseLooseNumber(raw.DiscountPct) ?? 0;
      discountPct = parsedDisc > 1 ? Number((parsedDisc / 100).toFixed(4)) : parsedDisc;
      lastValidDiscount = discountPct;
    }

    // 5. Negative Quantity Fix
    let quantity = parseLooseNumber(raw.Quantity) ?? 0;
    if (quantity < 0) {
      detected.negative_quantity += 1;
      const fixedQty = Math.abs(quantity);
      if (config.fixNegativeQuantities) {
        quantity = fixedQty;
        resolved.negative_quantity += 1;
        flags.push({ field: 'Quantity', type: 'negative_quantity', originalValue: String(raw.Quantity), cleanedValue: String(fixedQty), resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'Quantity', rule: 'Fix Negative Qty', before: String(raw.Quantity), after: String(fixedQty) });
      } else {
        flags.push({ field: 'Quantity', type: 'negative_quantity', originalValue: String(raw.Quantity), cleanedValue: String(fixedQty), resolved: false });
      }
    }

    // 6. Unit Price Outlier Capping
    const upperBound = upperPriceBoundByCategory[normCategory] ?? Infinity;
    const categoryMedianPrice = medianPriceByCategory[normCategory] ?? unitPrice;
    if (unitPrice > upperBound && upperBound > 0) {
      detected.price_outlier += 1;
      const correctedPrice = unitPrice >= categoryMedianPrice * 7 ? Math.round(unitPrice / 10) : categoryMedianPrice;
      if (config.capPriceOutliers) {
        flags.push({ field: 'UnitPrice', type: 'price_outlier', originalValue: String(unitPrice), cleanedValue: String(correctedPrice), resolved: true });
        changeLog.push({ rowIndex: raw.rowIndex, orderId: normalizedId, field: 'UnitPrice', rule: 'IQR Outlier Cap', before: String(unitPrice), after: String(correctedPrice) });
        unitPrice = correctedPrice;
        resolved.price_outlier += 1;
      } else {
        flags.push({ field: 'UnitPrice', type: 'price_outlier', originalValue: String(unitPrice), cleanedValue: String(correctedPrice), resolved: false });
      }
    }

    const grossRevenue = Number((quantity * unitPrice).toFixed(2));
    const netRevenue = Number((grossRevenue * (1 - discountPct)).toFixed(2));
    const cogs = Number((quantity * unitCost).toFixed(2));
    const grossProfit = Number((netRevenue - cogs).toFixed(2));
    const marginPct = netRevenue !== 0 ? Number(((grossProfit / netRevenue) * 100).toFixed(1)) : 0;

    cleanTotalNetRevenue += netRevenue;

    const repClean = String(raw.SalesRep ?? '').trim();
    outputRows.push({
      rowIndex: raw.rowIndex,
      OrderID: normalizedId,
      OrderDate: orderDate,
      MonthKey: monthKey,
      Quarter: quarter,
      Region: region,
      City: city,
      Category: category,
      Product: String(raw.Product ?? '').trim(),
      Channel: channel,
      SalesRep: config.maskSensitiveData ? maskPersonName(repClean) : repClean,
      CustomerEmail: config.maskSensitiveData ? maskEmail(email) : email,
      Phone: config.maskSensitiveData ? maskPhone(phone) : phone,
      Quantity: quantity,
      UnitPrice: unitPrice,
      UnitCost: unitCost,
      DiscountPct: discountPct,
      GrossRevenue: grossRevenue,
      NetRevenue: netRevenue,
      COGS: cogs,
      GrossProfit: grossProfit,
      MarginPct: marginPct,
      flags,
    });
  }

  const issuesByType: IssueSummary[] = [
    {
      type: 'junk_row',
      label: 'Blank & subtotal junk rows',
      excelFormula: '=FILTER(A2:M123, (A2:A123<>"")*(A2:A123<>"SUBTOTAL"))',
      description: 'Removes empty trailing rows and embedded SUBTOTAL summary lines that double-count revenue.',
      detectedCount: detected.junk_row,
      resolvedCount: resolved.junk_row,
      configKey: 'removeJunkRows',
    },
    {
      type: 'casing_whitespace',
      label: 'Casing, whitespace & fuzzy typos',
      excelFormula: '=PROPER(TRIM(C2))',
      description: 'Standardizes Region/Category/Channel labels and fixes fuzzy city typos (Dehli → Delhi, Mumbay → Mumbai).',
      detectedCount: detected.casing_whitespace,
      resolvedCount: resolved.casing_whitespace,
      configKey: 'trimAndStandardize',
    },
    {
      type: 'date_format',
      label: 'Mixed date formats',
      excelFormula: '=TEXT(DATEVALUE(B2),"yyyy-mm-dd")',
      description: 'Converts US slash and text-month dates into strict ISO YYYY-MM-DD for accurate time intelligence.',
      detectedCount: detected.date_format,
      resolvedCount: resolved.date_format,
      configKey: 'standardizeDates',
    },
    {
      type: 'currency_string',
      label: 'Currency stored as text',
      excelFormula: '=NUMBERVALUE(SUBSTITUTE(H2,"$",""))',
      description: 'Coerces text-formatted "$1,240.00" cells into numeric floats so SUM() never silently ignores them.',
      detectedCount: detected.currency_string,
      resolvedCount: resolved.currency_string,
      configKey: 'parseNumericStrings',
    },
    {
      type: 'excel_error',
      label: 'Excel formula errors (#N/A, #DIV/0!)',
      excelFormula: '=IFERROR(I2, MEDIAN(I:I))',
      description: 'Replaces broken #N/A, #REF!, and #DIV/0! error tokens with validated category statistics.',
      detectedCount: detected.excel_error,
      resolvedCount: resolved.excel_error,
      configKey: 'fixExcelErrors',
    },
    {
      type: 'missing_value',
      label: 'Missing costs & discounts',
      excelFormula: '=IF(ISBLANK(I2),MEDIAN(IF(D:D=D2,I:I)),I2)',
      description: `Imputes blank UnitCost and DiscountPct cells using ${config.missingStrategy} strategy to protect margins.`,
      detectedCount: detected.missing_value,
      resolvedCount: resolved.missing_value,
      configKey: 'imputeMissingValues',
    },
    {
      type: 'contact_format',
      label: 'Email & phone format normalization',
      excelFormula: '=LOWER(SUBSTITUTE(TRIM(Email)," ",""))',
      description: 'Cleans uppercase/spaced email addresses and standardizes phone numbers to +1-XXX-XXX-XXXX.',
      detectedCount: detected.contact_format,
      resolvedCount: resolved.contact_format,
      configKey: 'normalizeContacts',
    },
    {
      type: 'negative_quantity',
      label: 'Negative quantity entries',
      excelFormula: '=ABS(G2)',
      description: 'Corrects negative unit entry typos that depress order volume and revenue.',
      detectedCount: detected.negative_quantity,
      resolvedCount: resolved.negative_quantity,
      configKey: 'fixNegativeQuantities',
    },
    {
      type: 'price_outlier',
      label: 'Unit price outliers (IQR / 3σ)',
      excelFormula: '=IF(H2>Q3+2.5*IQR, H2/10, H2)',
      description: 'Detects extra-zero price typos via IQR bounds and caps distorted revenue spikes.',
      detectedCount: detected.price_outlier,
      resolvedCount: resolved.price_outlier,
      configKey: 'capPriceOutliers',
    },
    {
      type: 'duplicate',
      label: 'Duplicate Order IDs',
      excelFormula: '=UNIQUE(A2:M123)',
      description: 'Removes duplicated order records inflating order count, revenue, and rep quotas.',
      detectedCount: detected.duplicate,
      resolvedCount: resolved.duplicate,
      configKey: 'removeDuplicates',
    },
  ];

  const totalIssuesDetected = Object.values(detected).reduce((a, b) => a + b, 0);
  const totalIssuesResolved = Object.values(resolved).reduce((a, b) => a + b, 0);
  const remainingIssues = Math.max(0, totalIssuesDetected - totalIssuesResolved);

  const totalCells = Math.max(1, rawRows.length * 12);
  const rawHealthPct = Number((((totalCells - totalIssuesDetected) / totalCells) * 100).toFixed(1));
  const dataHealthPct = Number((((totalCells - remainingIssues) / totalCells) * 100).toFixed(1));

  return {
    rows: outputRows,
    duplicateRowIndices,
    changeLog,
    audit: {
      rawRowCount: rawRows.length,
      outputRowCount: outputRows.length,
      totalIssuesDetected,
      totalIssuesResolved,
      remainingIssues,
      dataHealthPct,
      rawHealthPct,
      revenueDelta: Number((cleanTotalNetRevenue - rawTotalNetRevenue).toFixed(2)),
      issuesByType,
    },
  };
}

/**
 * Generates a full pre-cleaning Data Profiling Report (0-100 health score + per-column stats).
 */
export function profileRawDataset(rawRows: RawSalesRow[]): DatasetProfileReport {
  const colNames: (keyof RawSalesRow)[] = [
    'OrderID', 'OrderDate', 'Region', 'City', 'Category', 'Product',
    'Channel', 'SalesRep', 'CustomerEmail', 'Phone', 'Quantity', 'UnitPrice', 'UnitCost', 'DiscountPct',
  ];

  const totalRows = Math.max(1, rawRows.length);
  const junkRows = rawRows.filter(isJunkOrBlankRow).length;

  const seenIds = new Set<string>();
  let duplicateRows = 0;
  for (const r of rawRows) {
    const id = String(r.OrderID ?? '').trim();
    if (!id || isJunkOrBlankRow(r)) continue;
    if (seenIds.has(id)) duplicateRows++;
    else seenIds.add(id);
  }

  let totalMissingCells = 0;
  let totalFormatErrors = 0;
  let totalErrorCells = 0;

  const columns: ColumnProfile[] = colNames.map((col) => {
    const vals = rawRows.map((r) => r[col]);
    let missingCount = 0;
    let errorCount = 0;
    let numericCount = 0;
    let currencyTextCount = 0;
    let nonIsoDateCount = 0;
    let whitespaceOrCaseCount = 0;
    let negativeCount = 0;
    const nums: number[] = [];
    const freq = new Map<string, number>();

    for (const v of vals) {
      if (v === null || v === undefined || String(v).trim() === '') {
        missingCount++;
        continue;
      }
      const str = String(v);
      freq.set(str, (freq.get(str) ?? 0) + 1);

      if (isExcelErrorValue(str)) {
        errorCount++;
        continue;
      }
      if (col === 'OrderDate' && !isIsoDate(str)) {
        nonIsoDateCount++;
      }
      if (typeof v === 'string' && (v !== v.trim() || /\s{2,}/.test(v))) {
        whitespaceOrCaseCount++;
      }
      if (isCurrencyOrNumericString(v)) {
        currencyTextCount++;
      }
      const parsed = parseLooseNumber(v);
      if (parsed !== null && ['Quantity', 'UnitPrice', 'UnitCost', 'DiscountPct'].includes(col)) {
        numericCount++;
        nums.push(parsed);
        if (parsed < 0) negativeCount++;
      }
    }

    totalMissingCells += missingCount;
    totalErrorCells += errorCount;
    totalFormatErrors += currencyTextCount + nonIsoDateCount + whitespaceOrCaseCount + negativeCount;

    const uniqueCount = freq.size;
    const nonEmptyCount = rawRows.length - missingCount;
    const duplicateCount = Math.max(0, nonEmptyCount - uniqueCount);
    const topValue = Array.from(freq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—';

    let inferredType: ColumnProfile['inferredType'] = 'string';
    if (col === 'OrderDate') inferredType = nonIsoDateCount > 0 ? 'mixed' : 'date';
    else if (col === 'CustomerEmail') inferredType = 'email';
    else if (col === 'Phone') inferredType = 'phone';
    else if (['Quantity', 'UnitPrice', 'UnitCost', 'DiscountPct'].includes(col)) {
      inferredType = currencyTextCount > 0 || errorCount > 0 ? 'mixed' : 'number';
    }

    const flags: string[] = [];
    if (missingCount > 0) flags.push(`${missingCount} missing`);
    if (errorCount > 0) flags.push(`${errorCount} Excel errors`);
    if (currencyTextCount > 0) flags.push(`${currencyTextCount} text currency`);
    if (nonIsoDateCount > 0) flags.push(`${nonIsoDateCount} mixed dates`);
    if (whitespaceOrCaseCount > 0) flags.push(`${whitespaceOrCaseCount} whitespace`);
    if (negativeCount > 0) flags.push(`${negativeCount} negative`);
    if (col === 'OrderID' && duplicateRows > 0) flags.push(`${duplicateRows} duplicate IDs`);

    return {
      name: col,
      inferredType,
      missingCount,
      missingPct: Number(((missingCount / totalRows) * 100).toFixed(1)),
      uniqueCount,
      duplicateCount,
      min: nums.length > 0 ? Number(Math.min(...nums).toFixed(2)) : null,
      max: nums.length > 0 ? Number(Math.max(...nums).toFixed(2)) : null,
      mean: nums.length > 0 ? Number(computeMean(nums).toFixed(2)) : null,
      topValue: topValue.length > 26 ? `${topValue.slice(0, 24)}…` : topValue,
      flags,
    };
  });

  const totalCells = totalRows * colNames.length;
  const completenessScore = Math.max(0, Math.round(100 - (totalMissingCells / totalCells) * 400));
  const uniquenessScore = Math.max(0, Math.round(100 - ((duplicateRows + junkRows) / totalRows) * 300));
  const formatScore = Math.max(0, Math.round(100 - (totalFormatErrors / totalRows) * 140));
  const totalNegativeCount = columns.reduce(
    (sum, col) => sum + (col.flags.some((f) => f.includes('negative')) ? 1 : 0),
    0
  );
  const anomalyScore = Math.max(
    0,
    Math.round(100 - ((totalErrorCells + totalNegativeCount) / totalRows) * 200)
  );
  const overallScore = Math.round(
    completenessScore * 0.28 + uniquenessScore * 0.24 + formatScore * 0.26 + anomalyScore * 0.22
  );

  return {
    overallScore,
    completenessScore,
    uniquenessScore,
    formatScore,
    anomalyScore,
    rowCount: rawRows.length,
    columnCount: colNames.length,
    duplicateRows,
    junkRows,
    errorCells: totalErrorCells,
    columns,
  };
}

export function applyDashboardFilters(rows: CleanSalesRow[], filters: DashboardFilters): CleanSalesRow[] {
  return rows.filter((r) => {
    if (filters.region !== 'ALL' && r.Region !== filters.region) return false;
    if (filters.category !== 'ALL' && r.Category !== filters.category) return false;
    if (filters.channel !== 'ALL' && r.Channel !== filters.channel) return false;
    if (filters.quarter !== 'ALL' && r.Quarter !== filters.quarter) return false;
    return true;
  });
}

export function computeDaxMetrics(rows: CleanSalesRow[]): DaxMetrics {
  if (rows.length === 0) {
    return {
      totalNetRevenue: 0, totalGrossRevenue: 0, totalCogs: 0, totalGrossProfit: 0,
      grossMarginPct: 0, orderCount: 0, totalUnits: 0, avgOrderValue: 0,
      avgDiscountPct: 0, momGrowthPct: null, topRegion: '—', topCategory: '—',
    };
  }

  let totalNetRevenue = 0;
  let totalGrossRevenue = 0;
  let totalCogs = 0;
  let totalGrossProfit = 0;
  let totalUnits = 0;
  let totalDiscountSum = 0;

  const revByMonth: Record<string, number> = {};
  const revByRegion: Record<string, number> = {};
  const revByCategory: Record<string, number> = {};

  for (const r of rows) {
    totalNetRevenue += r.NetRevenue;
    totalGrossRevenue += r.GrossRevenue;
    totalCogs += r.COGS;
    totalGrossProfit += r.GrossProfit;
    totalUnits += r.Quantity;
    totalDiscountSum += r.DiscountPct;

    revByMonth[r.MonthKey] = (revByMonth[r.MonthKey] ?? 0) + r.NetRevenue;
    revByRegion[r.Region] = (revByRegion[r.Region] ?? 0) + r.NetRevenue;
    revByCategory[r.Category] = (revByCategory[r.Category] ?? 0) + r.NetRevenue;
  }

  const sortedMonths = Object.keys(revByMonth).sort();
  let momGrowthPct: number | null = null;
  if (sortedMonths.length >= 2) {
    const last = revByMonth[sortedMonths[sortedMonths.length - 1]];
    const prev = revByMonth[sortedMonths[sortedMonths.length - 2]];
    if (prev !== 0) {
      momGrowthPct = Number((((last - prev) / Math.abs(prev)) * 100).toFixed(1));
    }
  }

  const topRegion = Object.entries(revByRegion).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—';
  const topCategory = Object.entries(revByCategory).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—';

  return {
    totalNetRevenue: Number(totalNetRevenue.toFixed(2)),
    totalGrossRevenue: Number(totalGrossRevenue.toFixed(2)),
    totalCogs: Number(totalCogs.toFixed(2)),
    totalGrossProfit: Number(totalGrossProfit.toFixed(2)),
    grossMarginPct: totalNetRevenue !== 0 ? Number(((totalGrossProfit / totalNetRevenue) * 100).toFixed(1)) : 0,
    orderCount: rows.length,
    totalUnits,
    avgOrderValue: Number((totalNetRevenue / rows.length).toFixed(2)),
    avgDiscountPct: Number(((totalDiscountSum / rows.length) * 100).toFixed(1)),
    momGrowthPct,
    topRegion,
    topCategory,
  };
}

export function buildPivotTable(
  rows: CleanSalesRow[],
  rowDim: PivotDimension,
  colDim: PivotDimension,
  metric: PivotMetric,
  agg: PivotAgg
): PivotResult {
  const rowSet = new Set<string>();
  const colSet = new Set<string>();
  const buckets: Record<string, Record<string, number[]>> = {};

  for (const r of rows) {
    const rk = String(r[rowDim]);
    const ck = String(r[colDim]);
    rowSet.add(rk);
    colSet.add(ck);
    if (!buckets[rk]) buckets[rk] = {};
    if (!buckets[rk][ck]) buckets[rk][ck] = [];
    buckets[rk][ck].push(r[metric]);
  }

  const rowKeys = Array.from(rowSet).sort();
  const colKeys = Array.from(colSet).sort();

  const reduceVals = (vals: number[]): number => {
    if (vals.length === 0) return 0;
    switch (agg) {
      case 'SUM': return Number(vals.reduce((a, b) => a + b, 0).toFixed(2));
      case 'AVERAGE': return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
      case 'COUNT': return vals.length;
      case 'MAX': return Number(Math.max(...vals).toFixed(2));
    }
  };

  const cells: Record<string, Record<string, number>> = {};
  const rowTotals: Record<string, number> = {};
  const colTotals: Record<string, number> = {};
  const allVals: number[] = [];

  for (const rk of rowKeys) {
    cells[rk] = {};
    const rVals: number[] = [];
    for (const ck of colKeys) {
      const vals = buckets[rk]?.[ck] ?? [];
      cells[rk][ck] = reduceVals(vals);
      rVals.push(...vals);
      allVals.push(...vals);
    }
    rowTotals[rk] = reduceVals(rVals);
  }

  for (const ck of colKeys) {
    const cVals: number[] = [];
    for (const rk of rowKeys) {
      cVals.push(...(buckets[rk]?.[ck] ?? []));
    }
    colTotals[ck] = reduceVals(cVals);
  }

  return { rowKeys, colKeys, cells, rowTotals, colTotals, grandTotal: reduceVals(allVals) };
}

function formatExcelCellDate(val: unknown): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const yyyy = val.getUTCFullYear();
    const mm = String(val.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(val.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  if (typeof val === 'number' && val >= 20000 && val <= 80000) {
    const parsed = XLSX.SSF?.parse_date_code?.(val);
    if (parsed && parsed.y >= 1950 && parsed.y <= 2100) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
    const utcMs = Math.round((val - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    }
  }
  return String(val ?? '').trim();
}

function normalizeHeaderKey(header: string): string {
  return String(header ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

const FIELD_SYNONYMS: Record<string, string[]> = {
  OrderID: ['orderid', 'orderno', 'ordernumber', 'invoiceno', 'invoiceid', 'invoice', 'transactionid', 'txnid', 'receiptno', 'billno', 'recordid', 'empid', 'employeeid', 'customerid', 'id', 'sno', 'srno', 'code'],
  OrderDate: ['orderdate', 'purchasedate', 'invoicedate', 'salesdate', 'txndate', 'transactiondate', 'shipdate', 'hiredate', 'date', 'createdat', 'timestamp', 'period', 'month', 'orderdt'],
  Region: ['region', 'territory', 'state', 'country', 'zone', 'market', 'area', 'province', 'division', 'continent', 'geo'],
  City: ['city', 'location', 'town', 'branch', 'office', 'store', 'outlet', 'hub', 'district', 'place'],
  Category: ['category', 'productcategory', 'department', 'dept', 'segment', 'productline', 'group', 'type', 'class', 'vertical', 'brand', 'subcategory'],
  Product: ['product', 'productname', 'item', 'itemname', 'sku', 'skuname', 'description', 'service', 'title', 'model', 'plan', 'article', 'course'],
  Channel: ['channel', 'saleschannel', 'source', 'distribution', 'platform', 'medium', 'mode', 'paymentmode', 'orderchannel', 'status'],
  SalesRep: ['salesrep', 'rep', 'salesperson', 'owner', 'accountexec', 'manager', 'agent', 'employee', 'employeename', 'staff', 'customer', 'customername', 'client', 'buyer', 'name'],
  CustomerEmail: ['customeremail', 'email', 'emailid', 'emailaddress', 'contactemail', 'mail'],
  Phone: ['phone', 'phonenumber', 'mobile', 'mobileno', 'telephone', 'tel', 'contact', 'contactno'],
  Quantity: ['quantity', 'qty', 'quantitysold', 'units', 'unitssold', 'count', 'volume', 'pieces', 'pcs', 'nos', 'items'],
  UnitPrice: ['unitprice', 'sellingprice', 'price', 'rate', 'mrp', 'totalsales', 'netsales', 'salesamount', 'sales', 'revenue', 'netrevenue', 'totalrevenue', 'amount', 'totalamount', 'total', 'value', 'salary', 'income', 'budget', 'fee', 'turnover', 'gmv', 'billamount', 'profit'],
  UnitCost: ['unitcost', 'costprice', 'cost', 'cogs', 'expense', 'expenses', 'purchaseprice', 'buyingprice', 'cp'],
  DiscountPct: ['discountpct', 'discountpercent', 'discount', 'disc', 'rebate', 'markdown', 'tax', 'taxpct'],
};

const TOTAL_AMOUNT_HEADER_HINTS = new Set([
  'totalsales', 'netsales', 'salesamount', 'sales', 'revenue', 'netrevenue',
  'totalrevenue', 'amount', 'totalamount', 'total', 'billamount', 'gmv', 'turnover',
]);

function looksLikeDateValue(val: unknown): boolean {
  if (val instanceof Date && !Number.isNaN(val.getTime())) return true;
  if (typeof val === 'string') {
    const s = val.trim();
    if (/^\d{4}-\d{1,2}-\d{1,2}/.test(s) || /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(s) || /^\d{1,2}-[A-Za-z]{3}-\d{4}$/.test(s)) {
      return true;
    }
  }
  return false;
}

function detectColumnMapping(
  headers: string[],
  rows: Record<string, unknown>[]
): { mapping: Record<string, string>; priceIsTotalAmount: boolean } {
  const mapping: Record<string, string> = {};
  const usedHeaders = new Set<string>();
  const sampleRows = rows.slice(0, 40);

  const normalizedHeaders = headers.map((h) => ({ raw: h, norm: normalizeHeaderKey(h) }));

  const isColumnMostlyUnique = (headerName: string): boolean => {
    const vals = sampleRows
      .map((r) => String(r[headerName] ?? '').trim())
      .filter((s) => s.length > 0);
    if (vals.length <= 2) return true;
    const uniq = new Set(vals).size;
    return uniq / vals.length >= 0.5;
  };

  // Pass 1: Exact synonym match
  for (const [field, synonyms] of Object.entries(FIELD_SYNONYMS)) {
    for (const syn of synonyms) {
      const hit = normalizedHeaders.find(
        (h) =>
          !usedHeaders.has(h.raw) &&
          h.norm === syn &&
          (field !== 'OrderID' || isColumnMostlyUnique(h.raw))
      );
      if (hit) {
        mapping[field] = hit.raw;
        usedHeaders.add(hit.raw);
        break;
      }
    }
  }

  // Classify each header by its sampled cell types to prevent false substring collisions (e.g. "Monthly Salary" -> OrderDate)
  const colKind: Record<string, 'date' | 'number' | 'text'> = {};
  for (const h of headers) {
    const nonEmpty = sampleRows
      .map((r) => r[h])
      .filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
    if (nonEmpty.length === 0) {
      colKind[h] = 'text';
      continue;
    }
    const dateHits = nonEmpty.filter(looksLikeDateValue).length;
    if (dateHits / nonEmpty.length >= 0.5) {
      colKind[h] = 'date';
      continue;
    }
    const numHits = nonEmpty.filter((v) => parseLooseNumber(v as string | number) !== null).length;
    colKind[h] = numHits / nonEmpty.length >= 0.65 ? 'number' : 'text';
  }

  const NUMERIC_FIELDS = new Set(['Quantity', 'UnitPrice', 'UnitCost', 'DiscountPct']);

  // Pass 2: Content-aware partial substring match for descriptive headers like "Total Sales ($)", "Monthly Salary", "Customer City"
  for (const [field, synonyms] of Object.entries(FIELD_SYNONYMS)) {
    if (mapping[field]) continue;
    for (const syn of synonyms) {
      if (syn.length < 3) continue;
      const hit = normalizedHeaders.find((h) => {
        if (usedHeaders.has(h.raw) || h.norm.length < 3) return false;
        if (field === 'OrderID' && !isColumnMostlyUnique(h.raw)) return false;
        if (!(h.norm.includes(syn) || syn.includes(h.norm))) return false;
        const kind = colKind[h.raw];
        if (field === 'OrderDate' && kind === 'number') {
          // Only allow numeric Excel serial dates if the header explicitly ends with or contains "date"
          return h.norm.includes('date');
        }
        if (NUMERIC_FIELDS.has(field) && kind === 'text') return false;
        if (!NUMERIC_FIELDS.has(field) && field !== 'OrderID' && field !== 'Phone' && kind === 'number') return false;
        return true;
      });
      if (hit) {
        mapping[field] = hit.raw;
        usedHeaders.add(hit.raw);
        break;
      }
    }
  }

  // Pass 3: Value-based auto-inference for any arbitrary spreadsheet schema
  const unusedHeaders = headers.filter((h) => !usedHeaders.has(h));
  const numericCols = unusedHeaders.filter((h) => colKind[h] === 'number');
  const textCols = unusedHeaders.filter((h) => colKind[h] === 'text');
  const dateCol = unusedHeaders.find((h) => colKind[h] === 'date') ?? null;

  if (!mapping.OrderDate && dateCol) {
    mapping.OrderDate = dateCol;
    usedHeaders.add(dateCol);
  }
  if (!mapping.UnitPrice && numericCols.length > 0) {
    mapping.UnitPrice = numericCols.shift()!;
    usedHeaders.add(mapping.UnitPrice);
  }
  if (!mapping.UnitCost && numericCols.length > 0) {
    mapping.UnitCost = numericCols.shift()!;
    usedHeaders.add(mapping.UnitCost);
  }
  if (!mapping.Quantity && numericCols.length > 0) {
    mapping.Quantity = numericCols.shift()!;
    usedHeaders.add(mapping.Quantity);
  }

  // Assign leftover text columns to categorical dimensions so user's real labels appear in charts & slicers
  const catTargets = ['Product', 'Category', 'Region', 'City', 'Channel', 'SalesRep'];
  for (const target of catTargets) {
    if (!mapping[target] && textCols.length > 0) {
      mapping[target] = textCols.shift()!;
      usedHeaders.add(mapping[target]);
    }
  }

  const priceNorm = mapping.UnitPrice ? normalizeHeaderKey(mapping.UnitPrice) : '';
  const priceIsTotalAmount =
    TOTAL_AMOUNT_HEADER_HINTS.has(priceNorm) ||
    /total|amount|revenue|sales/.test(priceNorm);

  return { mapping, priceIsTotalAmount };
}

function mapJsonToRawRowsWithMeta(
  json: Record<string, unknown>[],
  headers: string[],
  detectedHeaderRow = 1
): { rows: RawSalesRow[]; meta: ImportedSheetMeta } {
  const effectiveHeaders =
    headers.length > 0
      ? headers
      : Array.from(new Set(json.flatMap((r) => Object.keys(r))));

  const { mapping, priceIsTotalAmount } = detectColumnMapping(effectiveHeaders, json);

  const previewRows = json.slice(0, 10).map((r) => {
    const out: Record<string, string> = {};
    for (const h of effectiveHeaders) {
      const val = r[h];
      out[h] = val instanceof Date ? formatExcelCellDate(val) : String(val ?? '');
    }
    return out;
  });

  const rows: RawSalesRow[] = json.map((row, idx) => {
    const get = (field: string): unknown => (mapping[field] ? row[mapping[field]] : undefined);

    const rawId = get('OrderID');
    const rawDate = get('OrderDate');
    const rawRegion = get('Region');
    const rawCity = get('City');
    const rawCategory = get('Category');
    const rawProduct = get('Product');
    const rawChannel = get('Channel');
    const rawRep = get('SalesRep');
    const rawEmail = get('CustomerEmail');
    const rawPhone = get('Phone');
    const rawQty = get('Quantity');
    const rawPrice = get('UnitPrice');
    const rawCost = get('UnitCost');
    const rawDiscount = get('DiscountPct');

    // Check if the entire source row is blank (preserve it so the cleaner can count/drop junk rows cleanly)
    const allCellsBlank = effectiveHeaders.every((h) => {
      const v = row[h];
      return v === null || v === undefined || String(v).trim() === '';
    });

    if (allCellsBlank) {
      return {
        rowIndex: idx + 1,
        OrderID: '',
        OrderDate: '',
        Region: '',
        City: '',
        Category: '',
        Product: '',
        Channel: '',
        SalesRep: '',
        CustomerEmail: '',
        Phone: '',
        Quantity: null,
        UnitPrice: null,
        UnitCost: null,
        DiscountPct: null,
      };
    }

    const orderId =
      rawId !== undefined && String(rawId).trim() !== ''
        ? String(rawId)
        : `ROW-${1001 + idx}`;

    const orderDate =
      rawDate !== undefined && String(rawDate).trim() !== ''
        ? formatExcelCellDate(rawDate)
        : '2025-01-15';

    const region =
      rawRegion !== undefined && String(rawRegion).trim() !== ''
        ? String(rawRegion)
        : 'General';
    const city =
      rawCity !== undefined && String(rawCity).trim() !== ''
        ? String(rawCity)
        : region;
    const category =
      rawCategory !== undefined && String(rawCategory).trim() !== ''
        ? String(rawCategory)
        : 'General';
    const product =
      rawProduct !== undefined && String(rawProduct).trim() !== ''
        ? String(rawProduct)
        : `Item ${idx + 1}`;
    const channel =
      rawChannel !== undefined && String(rawChannel).trim() !== ''
        ? String(rawChannel)
        : 'Direct';
    const salesRep =
      rawRep !== undefined && String(rawRep).trim() !== ''
        ? String(rawRep)
        : 'Unassigned';
    const email =
      rawEmail !== undefined && String(rawEmail).trim() !== ''
        ? String(rawEmail)
        : '';
    const phone =
      rawPhone !== undefined && String(rawPhone).trim() !== ''
        ? String(rawPhone)
        : '';

    const qtyVal: number | string =
      rawQty === undefined || rawQty === null || String(rawQty).trim() === ''
        ? 1
        : (rawQty as number | string);

    let priceVal: number | string =
      rawPrice === undefined || rawPrice === null || String(rawPrice).trim() === ''
        ? 0
        : (rawPrice as number | string);

    // If user's sheet has both Quantity and a Total Sales/Amount column, convert to unit price so Quantity * UnitPrice = exact Total
    if (priceIsTotalAmount && mapping.Quantity) {
      const numQty = parseLooseNumber(qtyVal);
      const numTot = parseLooseNumber(priceVal);
      if (numQty && Math.abs(numQty) > 1 && numTot !== null && !isCurrencyOrNumericString(priceVal)) {
        priceVal = Number((numTot / Math.abs(numQty)).toFixed(4));
      }
    }

    const costVal: number | string | null =
      rawCost === undefined || rawCost === null || String(rawCost).trim() === ''
        ? null
        : (rawCost as number | string);

    const discVal: number | string | null =
      rawDiscount === undefined || rawDiscount === null || String(rawDiscount).trim() === ''
        ? 0
        : (rawDiscount as number | string);

    return {
      rowIndex: idx + 1,
      OrderID: orderId,
      OrderDate: orderDate,
      Region: region,
      City: city,
      Category: category,
      Product: product,
      Channel: channel,
      SalesRep: salesRep,
      CustomerEmail: email,
      Phone: phone,
      Quantity: qtyVal,
      UnitPrice: priceVal,
      UnitCost: costVal,
      DiscountPct: discVal,
    };
  });

  return {
    rows,
    meta: {
      originalHeaders: effectiveHeaders,
      detectedHeaderRow,
      columnMapping: mapping,
      previewRows,
    },
  };
}

function clampWorksheetToPopulatedRange(ws: XLSX.WorkSheet): XLSX.Range | null {
  let minR = Infinity;
  let maxR = -1;
  let minC = Infinity;
  let maxC = -1;

  for (const key of Object.keys(ws)) {
    if (key.startsWith('!')) continue;
    const cell = ws[key];
    if (!cell || cell.v === undefined || cell.v === null || String(cell.v).trim() === '') continue;
    const addr = XLSX.utils.decode_cell(key);
    if (addr.r < minR) minR = addr.r;
    if (addr.r > maxR) maxR = addr.r;
    if (addr.c < minC) minC = addr.c;
    if (addr.c > maxC) maxC = addr.c;
  }

  if (maxR < 0 || maxC < 0) return null;

  // Cap extreme formatted sheets safely (max 25,000 rows, max 120 columns) so browser never runs out of memory
  const clamped: XLSX.Range = {
    s: { r: minR, c: minC },
    e: { r: Math.min(maxR, minR + 25000), c: Math.min(maxC, minC + 120) },
  };
  ws['!ref'] = XLSX.utils.encode_range(clamped);
  return clamped;
}

function unmergeWorksheet(ws: XLSX.WorkSheet, bounds: XLSX.Range): void {
  const merges = ws['!merges'];
  if (!Array.isArray(merges) || merges.length === 0) return;
  try {
    for (const range of merges) {
      const startR = Math.max(range.s.r, bounds.s.r);
      const endR = Math.min(range.e.r, bounds.e.r);
      const startC = Math.max(range.s.c, bounds.s.c);
      const endC = Math.min(range.e.c, bounds.e.c);
      if (startR > endR || startC > endC) continue;
      // Avoid exploding full-row/full-column decorative merges (> 500 cells)
      if ((endR - startR + 1) * (endC - startC + 1) > 500) continue;

      const startRef = XLSX.utils.encode_cell(range.s);
      const startCell = ws[startRef];
      if (!startCell) continue;
      for (let r = startR; r <= endR; r++) {
        for (let c = startC; c <= endC; c++) {
          if (r === range.s.r && c === range.s.c) continue;
          const ref = XLSX.utils.encode_cell({ r, c });
          if (!ws[ref]) {
            ws[ref] = { ...startCell };
          }
        }
      }
    }
  } catch {
    // Skip malformed merge ranges gracefully
  }
}

function detectHeaderRowIndex(aoa: unknown[][]): number {
  if (aoa.length <= 1) return 0;
  // Never pick the final row as header — always keep at least 1 data row below it
  const scanLimit = Math.min(aoa.length - 1, 15);
  let bestIdx = 0;
  let bestScore = -Infinity;

  for (let i = 0; i < scanLimit; i++) {
    const row = aoa[i] ?? [];
    const nonEmpty = row
      .map((cell) => String(cell ?? '').trim())
      .filter((s) => s.length > 0);
    if (nonEmpty.length === 0) continue;

    const uniqueNonEmpty = new Set(nonEmpty.map((s) => s.toLowerCase())).size;
    const stringOnlyCount = row.filter(
      (cell) => typeof cell === 'string' && cell.trim().length > 0 && parseLooseNumber(cell) === null
    ).length;

    let keywordBonus = 0;
    for (const cell of nonEmpty) {
      const norm = normalizeHeaderKey(cell);
      for (const syns of Object.values(FIELD_SYNONYMS)) {
        if (syns.includes(norm)) {
          keywordBonus += 3.5;
          break;
        }
      }
    }

    // Penalize single-cell banner/title rows (e.g. "Quarterly Sales Report 2025")
    const bannerPenalty = uniqueNonEmpty <= 1 ? -14 : 0;
    // Prefer earlier rows slightly so a later data row with an extra comment cell never beats row 0
    const positionPenalty = i * 0.75;
    const score = uniqueNonEmpty * 2 + stringOnlyCount * 1.5 + keywordBonus + bannerPenalty - positionPenalty;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

export function extractSheetRowsWithMeta(
  ws: XLSX.WorkSheet
): { rows: RawSalesRow[]; meta: ImportedSheetMeta } | null {
  const bounds = clampWorksheetToPopulatedRange(ws);
  if (!bounds) return null;

  unmergeWorksheet(ws, bounds);

  const spanRows = bounds.e.r - bounds.s.r;
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    raw: true,
    defval: '',
    blankrows: spanRows <= 5000,
  });

  if (aoa.length === 0) return null;

  // Handle single-row sheets cleanly by auto-generating column names
  if (aoa.length === 1) {
    const onlyRow = aoa[0] ?? [];
    const headers = onlyRow.map((_, idx) => `Column_${idx + 1}`);
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      obj[h] = onlyRow[idx] ?? '';
    });
    return mapJsonToRawRowsWithMeta([obj], headers, 1);
  }

  const headerIdx = detectHeaderRowIndex(aoa);
  const rawHeaderRow = aoa[headerIdx] ?? [];
  const maxCols = Math.max(
    rawHeaderRow.length,
    ...aoa.slice(headerIdx + 1, headerIdx + 25).map((r) => (Array.isArray(r) ? r.length : 0))
  );

  const seenNames = new Map<string, number>();
  const headers: string[] = Array.from({ length: maxCols }, (_, colIdx) => {
    const base = String(rawHeaderRow[colIdx] ?? '').trim() || `Column_${colIdx + 1}`;
    const count = seenNames.get(base) ?? 0;
    seenNames.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });

  const dataRowsAoa = aoa.slice(headerIdx + 1);
  if (dataRowsAoa.length === 0) return null;

  const jsonRows: Record<string, unknown>[] = dataRowsAoa.map((rowArr) => {
    const obj: Record<string, unknown> = {};
    headers.forEach((h, cIdx) => {
      obj[h] = rowArr[cIdx] ?? '';
    });
    return obj;
  });

  return mapJsonToRawRowsWithMeta(jsonRows, headers, bounds.s.r + headerIdx + 1);
}

function parseDelimitedTextToWorkbook(
  rawText: string,
  sheetTitle = 'Sheet1'
): {
  sheetNames: string[];
  sheetsData: Record<string, RawSalesRow[]>;
  sheetsMeta: Record<string, ImportedSheetMeta>;
} {
  const cleanedText = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleanedText) {
    throw new Error('The file is empty.');
  }
  const parsed = Papa.parse<string[]>(cleanedText, {
    header: false,
    skipEmptyLines: true,
    dynamicTyping: false,
  });
  const aoa = (parsed.data ?? []).filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));
  if (aoa.length === 0) {
    throw new Error('Could not detect any readable rows in this file.');
  }

  if (aoa.length === 1) {
    const headers = aoa[0].map((_, i) => `Column_${i + 1}`);
    const obj: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      obj[h] = aoa[0][i] ?? '';
    });
    const { rows, meta } = mapJsonToRawRowsWithMeta([obj], headers, 1);
    return {
      sheetNames: [sheetTitle],
      sheetsData: { [sheetTitle]: rows },
      sheetsMeta: { [sheetTitle]: meta },
    };
  }

  const headerIdx = detectHeaderRowIndex(aoa);
  const maxCols = Math.max(
    (aoa[headerIdx] ?? []).length,
    ...aoa.slice(headerIdx + 1, headerIdx + 25).map((r) => r.length)
  );
  const seenNames = new Map<string, number>();
  const headers = Array.from({ length: maxCols }, (_, i) => {
    const base = String(aoa[headerIdx]?.[i] ?? '').trim() || `Column_${i + 1}`;
    const count = seenNames.get(base) ?? 0;
    seenNames.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });

  const jsonRows = aoa.slice(headerIdx + 1).map((r) => {
    const obj: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      obj[h] = r[i] ?? '';
    });
    return obj;
  });

  const { rows, meta } = mapJsonToRawRowsWithMeta(jsonRows, headers, headerIdx + 1);
  return {
    sheetNames: [sheetTitle],
    sheetsData: { [sheetTitle]: rows },
    sheetsMeta: { [sheetTitle]: meta },
  };
}

export function parseWorkbookArrayBuffer(
  buffer: ArrayBuffer
): {
  sheetNames: string[];
  sheetsData: Record<string, RawSalesRow[]>;
  sheetsMeta: Record<string, ImportedSheetMeta>;
} {
  const bytes = new Uint8Array(buffer);
  let workbook: XLSX.WorkBook | null = null;

  try {
    workbook = XLSX.read(bytes, {
      type: 'array',
      cellDates: true,
      cellNF: false,
      cellText: false,
    });
  } catch {
    workbook = null;
  }

  if (workbook && workbook.SheetNames && workbook.SheetNames.length > 0) {
    const sheetsData: Record<string, RawSalesRow[]> = {};
    const sheetsMeta: Record<string, ImportedSheetMeta> = {};

    for (const name of workbook.SheetNames) {
      const ws = workbook.Sheets[name];
      if (!ws) continue;
      const extracted = extractSheetRowsWithMeta(ws);
      if (extracted && extracted.rows.length > 0) {
        sheetsData[name] = extracted.rows;
        sheetsMeta[name] = extracted.meta;
      }
    }

    const nonEmptyNames = Object.keys(sheetsData);
    if (nonEmptyNames.length > 0) {
      return { sheetNames: nonEmptyNames, sheetsData, sheetsMeta };
    }
  }

  // Fallback for HTML-table-saved-as-.xls, XML, or plain CSV/TSV saved with an Excel extension
  try {
    const decodedText = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    if (/<table[\s>]/i.test(decodedText) || /<tr[\s>]/i.test(decodedText)) {
      const htmlWb = XLSX.read(decodedText, { type: 'string', cellDates: true });
      const sheetsData: Record<string, RawSalesRow[]> = {};
      const sheetsMeta: Record<string, ImportedSheetMeta> = {};
      for (const name of htmlWb.SheetNames) {
        const ws = htmlWb.Sheets[name];
        if (!ws) continue;
        const extracted = extractSheetRowsWithMeta(ws);
        if (extracted && extracted.rows.length > 0) {
          sheetsData[name] = extracted.rows;
          sheetsMeta[name] = extracted.meta;
        }
      }
      const names = Object.keys(sheetsData);
      if (names.length > 0) {
        return { sheetNames: names, sheetsData, sheetsMeta };
      }
    }

    // Try plain delimited text fallback if it looks printable
    const sample = decodedText.slice(0, 400);
    const printableRatio =
      sample.length > 0
        ? sample.replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\uFFFF]/g, '').length / sample.length
        : 0;
    if (printableRatio > 0.85 && (sample.includes(',') || sample.includes('\t') || sample.includes(';'))) {
      return parseDelimitedTextToWorkbook(decodedText, 'Sheet1');
    }
  } catch {
    // Fall through to descriptive error
  }

  throw new Error(
    'Could not read rows from this file. If it is password-protected or corrupted, re-save it as standard .xlsx or .csv and try again.'
  );
}

function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error('Failed to read file bytes from disk.'));
    reader.readAsArrayBuffer(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read text file from disk.'));
    reader.readAsText(file);
  });
}

export async function parseUploadedWorkbookWithSheets(
  file: File
): Promise<{
  sheetNames: string[];
  sheetsData: Record<string, RawSalesRow[]>;
  sheetsMeta: Record<string, ImportedSheetMeta>;
}> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const text = await readFileAsText(file);
    return parseDelimitedTextToWorkbook(text, 'Sheet1');
  }

  const buffer = await readFileAsArrayBuffer(file);
  if (buffer.byteLength === 0) {
    throw new Error('The selected file is empty (0 bytes).');
  }
  return parseWorkbookArrayBuffer(buffer);
}

export function parsePastedSpreadsheetText(text: string): {
  rows: RawSalesRow[];
  meta: ImportedSheetMeta;
} {
  const trimmed = text.replace(/^\uFEFF/, '').trim();
  if (!trimmed) throw new Error('Paste CSV or tab-separated spreadsheet rows first.');
  const { sheetsData, sheetsMeta } = parseDelimitedTextToWorkbook(trimmed, 'Clipboard_Data');
  return {
    rows: sheetsData.Clipboard_Data,
    meta: sheetsMeta.Clipboard_Data,
  };
}

export function generatePowerQueryMScript(config: CleaningConfig, datasetName: string): string {
  const steps: string[] = [
    `let`,
    `    Source = Excel.Workbook(File.Contents("${datasetName}"), null, true),`,
    `    RawSheet = Source{0}[Data],`,
    `    PromotedHeaders = Table.PromoteHeaders(RawSheet, [PromoteAllScalars=true])`,
  ];
  let prev = 'PromotedHeaders';

  if (config.removeJunkRows) {
    steps.push(`    RemovedJunkRows = Table.SelectRows(${prev}, each [OrderID] <> null and [OrderID] <> "" and Text.Upper([OrderID]) <> "SUBTOTAL")`);
    prev = 'RemovedJunkRows';
  }
  if (config.trimAndStandardize) {
    steps.push(`    TrimmedText = Table.TransformColumns(${prev}, {{"Region", each Text.Proper(Text.Trim(_)), type text}, {"Category", each Text.Proper(Text.Trim(_)), type text}, {"City", each Text.Proper(Text.Trim(_)), type text}})`);
    prev = 'TrimmedText';
  }
  if (config.standardizeDates) {
    steps.push(`    ParsedIsoDates = Table.TransformColumnTypes(${prev}, {{"OrderDate", type date}})`);
    prev = 'ParsedIsoDates';
  }
  if (config.parseNumericStrings) {
    steps.push(`    ParsedCurrency = Table.TransformColumns(${prev}, {{"UnitPrice", each Number.From(Text.Remove(Text.From(_), {"$", ","})), type number}, {"UnitCost", each Number.From(Text.Remove(Text.From(_), {"$", ","})), type number}})`);
    prev = 'ParsedCurrency';
  }
  if (config.fixExcelErrors) {
    steps.push(`    ReplacedErrors = Table.ReplaceErrorValues(${prev}, {{"UnitCost", null}, {"DiscountPct", 0}})`);
    prev = 'ReplacedErrors';
  }
  if (config.removeDuplicates) {
    steps.push(`    Deduplicated = Table.Distinct(${prev}, {"OrderID"})`);
    prev = 'Deduplicated';
  }
  if (config.fixNegativeQuantities) {
    steps.push(`    FixedNegQty = Table.TransformColumns(${prev}, {{"Quantity", each Number.Abs(_), Int64.Type}})`);
    prev = 'FixedNegQty';
  }
  steps.push(`    AddedNetRevenue = Table.AddColumn(${prev}, "NetRevenue", each [Quantity] * [UnitPrice] * (1 - [DiscountPct]), Currency.Type)`);
  steps.push(`    AddedGrossProfit = Table.AddColumn(AddedNetRevenue, "GrossProfit", each [NetRevenue] - ([Quantity] * [UnitCost]), Currency.Type)`);
  steps.push(`in`);
  steps.push(`    AddedGrossProfit`);
  return steps.join(',\n').replace(',\nin,\n', '\nin\n').replace('let,\n', 'let\n');
}

export function generatePbidsPayload(datasetName: string): string {
  const cleanFileName = `${datasetName.replace(/\.(xlsx|xls|csv|tsv|ods)$/i, '')}_PowerBI_Ready.xlsx`;
  return JSON.stringify(
    {
      version: '0.1',
      connections: [
        {
          details: {
            protocol: 'file',
            address: {
              path: `./${cleanFileName}`,
            },
          },
          options: {},
          mode: null,
        },
      ],
    },
    null,
    2
  );
}

export function exportCleanCsv(rows: CleanSalesRow[], fileNameBase = 'SheetSense_Clean'): void {
  const csv = Papa.unparse(
    rows.map((r) => ({
      OrderID: r.OrderID,
      OrderDate: r.OrderDate,
      Quarter: r.Quarter,
      Region: r.Region,
      City: r.City,
      Category: r.Category,
      Product: r.Product,
      Channel: r.Channel,
      SalesRep: r.SalesRep,
      CustomerEmail: r.CustomerEmail,
      Phone: r.Phone,
      Quantity: r.Quantity,
      UnitPrice: r.UnitPrice,
      UnitCost: r.UnitCost,
      DiscountPct: r.DiscountPct,
      GrossRevenue: r.GrossRevenue,
      NetRevenue: r.NetRevenue,
      COGS: r.COGS,
      GrossProfit: r.GrossProfit,
      MarginPct: r.MarginPct,
    }))
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileNameBase.replace(/\.(xlsx|csv)$/i, '')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportPbidsFile(datasetName: string): void {
  const payload = generatePbidsPayload(datasetName);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${datasetName.replace(/\.(xlsx|xls|csv|tsv|ods)$/i, '')}.pbids`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportImprovedExcelWorkbook(
  rows: CleanSalesRow[],
  audit: DataAuditReport,
  fileNameBase = 'SheetSense_Clean_Workbook',
  changeLog: CleaningLogEntry[] = []
): void {
  const wb = XLSX.utils.book_new();

  const cleanSheetData = rows.map((r) => ({
    OrderID: r.OrderID,
    OrderDate: r.OrderDate,
    Quarter: r.Quarter,
    Region: r.Region,
    City: r.City,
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
  }));
  const wsClean = XLSX.utils.json_to_sheet(cleanSheetData);
  const lastRow = rows.length + 1;
  for (let i = 2; i <= lastRow; i++) {
    wsClean[`N${i}`] = { t: 'n', f: `J${i}*K${i}`, v: rows[i - 2].GrossRevenue };
    wsClean[`O${i}`] = { t: 'n', f: `N${i}*(1-M${i})`, v: rows[i - 2].NetRevenue };
    wsClean[`P${i}`] = { t: 'n', f: `J${i}*L${i}`, v: rows[i - 2].COGS };
    wsClean[`Q${i}`] = { t: 'n', f: `O${i}-P${i}`, v: rows[i - 2].GrossProfit };
    wsClean[`R${i}`] = { t: 'n', f: `IF(O${i}=0,0,ROUND((Q${i}/O${i})*100,1))`, v: rows[i - 2].MarginPct };
  }
  XLSX.utils.book_append_sheet(wb, wsClean, 'Data');

  // Sheet 2: Dedicated Issues worksheet listing every issue detected & fixed
  const issuesRows =
    changeLog.length > 0
      ? changeLog.map((entry) => ({
          RowNumber: entry.rowIndex,
          Column: entry.field,
          IssueAndFix: entry.rule,
          OriginalValue: entry.before || '(blank)',
          CleanedValue: entry.after,
        }))
      : audit.issuesByType.map((item) => ({
          RowNumber: '-',
          Column: item.label,
          IssueAndFix: `${item.resolvedCount} of ${item.detectedCount} resolved`,
          OriginalValue: `${item.detectedCount} detected`,
          CleanedValue: item.excelFormula,
        }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(issuesRows), 'Issues');

  const metrics = computeDaxMetrics(rows);
  const kpiAoA: (string | number | { t: string; f: string; v: number })[][] = [
    ['SheetSense — Executive KPI Summary', '', ''],
    ['Metric', 'Value', 'Live Excel Formula'],
    ['Total Net Revenue', { t: 'n', f: `SUM(Data!O2:O${lastRow})`, v: metrics.totalNetRevenue }, `=SUM(Data!O2:O${lastRow})`],
    ['Total Gross Profit', { t: 'n', f: `SUM(Data!Q2:Q${lastRow})`, v: metrics.totalGrossProfit }, `=SUM(Data!Q2:Q${lastRow})`],
    ['Gross Margin %', { t: 'n', f: `ROUND((B4/B3)*100,1)`, v: metrics.grossMarginPct }, '=ROUND((B4/B3)*100,1)'],
    ['Total Orders', { t: 'n', f: `COUNTA(Data!A2:A${lastRow})`, v: metrics.orderCount }, `=COUNTA(Data!A2:A${lastRow})`],
    ['Average Order Value', { t: 'n', f: `AVERAGE(Data!O2:O${lastRow})`, v: metrics.avgOrderValue }, `=AVERAGE(Data!O2:O${lastRow})`],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(kpiAoA), 'Executive_KPIs');

  // Power BI Dim_Date table
  const uniqueDates = Array.from(new Set(rows.map((r) => r.OrderDate))).sort();
  const dimDate = uniqueDates.map((d) => ({
    Date: d,
    Year: Number(d.slice(0, 4)),
    MonthNum: Number(d.slice(5, 7)),
    MonthKey: d.slice(0, 7),
    Quarter: getQuarterFromMonth(d.slice(0, 7)),
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dimDate), 'Dim_Date');

  const auditData = audit.issuesByType.map((item) => ({
    Rule: item.label,
    Detected: item.detectedCount,
    Resolved: item.resolvedCount,
    Remaining: item.detectedCount - item.resolvedCount,
    ExcelFormulaEquivalent: item.excelFormula,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(auditData), 'Audit_Summary');

  XLSX.writeFile(wb, `${fileNameBase.replace(/\.xlsx$/i, '')}.xlsx`);
}
