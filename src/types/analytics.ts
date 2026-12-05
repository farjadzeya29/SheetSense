export type WorkspaceView =
  | 'upload'
  | 'profile'
  | 'clean'
  | 'excel'
  | 'dashboard'
  | 'powerbi'
  | 'sql'
  | 'numpy';

export type AppLanguage = 'en' | 'hi';
export type ThemeMode = 'dark' | 'light';
export type MissingStrategy = 'median' | 'mean' | 'zero' | 'ffill';

export interface RawSalesRow {
  rowIndex: number;
  OrderID: string;
  OrderDate: string;
  Region: string;
  City?: string;
  Category: string;
  Product: string;
  Channel: string;
  SalesRep: string;
  CustomerEmail?: string;
  Phone?: string;
  Quantity: number | string | null;
  UnitPrice: number | string | null;
  UnitCost: number | string | null;
  DiscountPct: number | string | null;
}

export interface CleanSalesRow {
  rowIndex: number;
  OrderID: string;
  OrderDate: string; // ISO YYYY-MM-DD
  MonthKey: string;  // YYYY-MM
  Quarter: string;   // Q1..Q4
  Region: string;
  City: string;
  Category: string;
  Product: string;
  Channel: string;
  SalesRep: string;
  CustomerEmail: string;
  Phone: string;
  Quantity: number;
  UnitPrice: number;
  UnitCost: number;
  DiscountPct: number; // 0 to 0.50
  GrossRevenue: number;
  NetRevenue: number;
  COGS: number;
  GrossProfit: number;
  MarginPct: number;
  flags: RowFlag[];
}

export type IssueType =
  | 'duplicate'
  | 'missing_value'
  | 'casing_whitespace'
  | 'date_format'
  | 'currency_string'
  | 'negative_quantity'
  | 'price_outlier'
  | 'excel_error'
  | 'junk_row'
  | 'contact_format';

export interface RowFlag {
  field: string;
  type: IssueType;
  originalValue: string;
  cleanedValue: string;
  resolved: boolean;
}

export interface CleaningLogEntry {
  rowIndex: number;
  orderId: string;
  field: string;
  rule: string;
  before: string;
  after: string;
}

export interface CleaningConfig {
  trimAndStandardize: boolean;
  standardizeDates: boolean;
  parseNumericStrings: boolean;
  removeDuplicates: boolean;
  imputeMissingValues: boolean;
  fixNegativeQuantities: boolean;
  capPriceOutliers: boolean;
  removeJunkRows: boolean;
  fixExcelErrors: boolean;
  normalizeContacts: boolean;
  maskSensitiveData: boolean;
  missingStrategy: MissingStrategy;
}

export interface CleaningRecipe {
  id: string;
  name: string;
  createdAt: string;
  config: CleaningConfig;
}

export interface IssueSummary {
  type: IssueType;
  label: string;
  excelFormula: string;
  description: string;
  detectedCount: number;
  resolvedCount: number;
  configKey: keyof CleaningConfig;
}

export interface DataAuditReport {
  rawRowCount: number;
  outputRowCount: number;
  totalIssuesDetected: number;
  totalIssuesResolved: number;
  remainingIssues: number;
  dataHealthPct: number;
  rawHealthPct: number;
  revenueDelta: number;
  issuesByType: IssueSummary[];
}

export interface ColumnProfile {
  name: string;
  inferredType: 'string' | 'number' | 'date' | 'mixed' | 'email' | 'phone';
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  duplicateCount: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  topValue: string;
  flags: string[];
}

export interface DatasetProfileReport {
  overallScore: number;
  completenessScore: number;
  uniquenessScore: number;
  formatScore: number;
  anomalyScore: number;
  rowCount: number;
  columnCount: number;
  duplicateRows: number;
  junkRows: number;
  errorCells: number;
  columns: ColumnProfile[];
}

export interface DashboardFilters {
  region: string;
  category: string;
  channel: string;
  quarter: string;
}

export interface DaxMetrics {
  totalNetRevenue: number;
  totalGrossRevenue: number;
  totalCogs: number;
  totalGrossProfit: number;
  grossMarginPct: number;
  orderCount: number;
  totalUnits: number;
  avgOrderValue: number;
  avgDiscountPct: number;
  momGrowthPct: number | null;
  topRegion: string;
  topCategory: string;
}

export type PivotAgg = 'SUM' | 'AVERAGE' | 'COUNT' | 'MAX';
export type PivotDimension = 'Region' | 'Category' | 'Channel' | 'Quarter' | 'SalesRep';
export type PivotMetric = 'NetRevenue' | 'GrossProfit' | 'GrossRevenue' | 'Quantity' | 'MarginPct';

export interface PivotResult {
  rowKeys: string[];
  colKeys: string[];
  cells: Record<string, Record<string, number>>;
  rowTotals: Record<string, number>;
  colTotals: Record<string, number>;
  grandTotal: number;
}

export interface SqlQueryResult {
  columns: string[];
  rows: Record<string, string | number | null>[];
  rowCount: number;
  executionMs: number;
  error?: string;
}

export interface ProductDimRow {
  Product: string;
  Category: string;
  ListPrice: number;
  StandardCost: number;
  TargetMarginPct: number;
}

export interface RegionDimRow {
  Region: string;
  TerritoryLead: string;
  AnnualQuota: number;
  CurrencyZone: string;
}

export interface ImportedSheetMeta {
  originalHeaders: string[];
  detectedHeaderRow: number;
  columnMapping: Record<string, string>;
  previewRows: Record<string, string>[];
}
