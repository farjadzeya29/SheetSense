import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { generateSampleRawDataset } from '../data/sampleDataset';
import {
  IMPROVED_CLEANING_CONFIG,
  RAW_CLEANING_CONFIG,
  applyDashboardFilters,
  buildPivotTable,
  computeDaxMetrics,
  fuzzyNormalizeCity,
  generatePbidsPayload,
  generatePowerQueryMScript,
  parsePastedSpreadsheetText,
  parseWorkbookArrayBuffer,
  extractSheetRowsWithMeta,
  processExcelDataset,
  profileRawDataset,
} from './dataCleaner';
import { evaluateExcelFormula } from './excelFormulas';
import { SQL_QUERY_PRESETS, buildSqlDatabase, executeSqlQuery } from './sqlEngine';
import {
  analyzeOutliers,
  buildMonthlyForecast,
  npCorrcoefMatrix,
  npMean,
  npMedian,
  npPercentile,
  npPolyfitLinear,
  npStd,
} from './numpyEngine';

const rawRows = generateSampleRawDataset();
const rawProcessed = processExcelDataset(rawRows, RAW_CLEANING_CONFIG);
const cleanProcessed = processExcelDataset(rawRows, IMPROVED_CLEANING_CONFIG);

test('SheetSense Profiler scores messy raw workbook and flags all defect types', () => {
  const profile = profileRawDataset(rawRows);
  assert.equal(profile.rowCount, 122);
  assert.equal(profile.duplicateRows, 4);
  assert.equal(profile.junkRows, 2);
  assert.equal(profile.errorCells, 3);
  assert.ok(profile.overallScore > 40 && profile.overallScore < 95);
  assert.equal(profile.columns.length, 14);
});

test('Auto-Clean Engine fixes fuzzy city typos, Excel errors, junk rows, contacts, and PII masking', () => {
  assert.equal(fuzzyNormalizeCity('Dehli'), 'Delhi');
  assert.equal(fuzzyNormalizeCity('Mumbay '), 'Mumbai');
  assert.equal(fuzzyNormalizeCity('DELHI'), 'Delhi');

  assert.ok(rawProcessed.audit.totalIssuesDetected >= 40);
  assert.equal(cleanProcessed.audit.remainingIssues, 0);
  assert.equal(cleanProcessed.audit.dataHealthPct, 100);
  assert.equal(cleanProcessed.rows.length, 116, 'Expected 4 duplicates + 2 junk/subtotal rows removed');
  assert.ok(cleanProcessed.changeLog.length >= 40);

  // Verify PII data masking
  const masked = processExcelDataset(rawRows, { ...IMPROVED_CLEANING_CONFIG, maskSensitiveData: true });
  assert.ok(masked.rows[0].CustomerEmail.includes('***@'));
  assert.ok(masked.rows[0].Phone.startsWith('***-***-'));
  assert.ok(masked.rows[0].SalesRep.includes('***'));
});

test('Clipboard TSV parser, Power Query M-script, and .pbids generator produce valid outputs', () => {
  const tsv = 'OrderID\tRegion\tQuantity\tUnitPrice\nORD-1\tEMEA\t5\t$1,000';
  const { rows: parsed, meta } = parsePastedSpreadsheetText(tsv);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].OrderID, 'ORD-1');
  assert.equal(meta.originalHeaders.length, 4);

  const mScript = generatePowerQueryMScript(IMPROVED_CLEANING_CONFIG, 'Test.xlsx');
  assert.ok(mScript.includes('Table.Distinct'));
  assert.ok(mScript.includes('AddedGrossProfit'));

  const pbids = JSON.parse(generatePbidsPayload('Sales.xlsx'));
  assert.equal(pbids.version, '0.1');
  assert.ok(pbids.connections[0].details.address.path.endsWith('_PowerBI_Ready.xlsx'));
});

test('Real-world messy Excel workbook parser skips banner rows, unmerges cells, converts serial dates, and maps custom columns', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Quarterly Sales Report 2025', '', '', '', '', ''],
    ['', '', '', '', '', ''],
    ['Invoice No', 'Purchase Date', 'State', 'Item Name', 'Qty', 'Total Sales'],
    ['INV-101', new Date('2025-02-14T00:00:00Z'), 'California', 'Laptop Pro', 2, '$2,500.00'],
    ['INV-102', 45710, 'Texas', 'Monitor 4K', 1, 450],
  ]);
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }];
  XLSX.utils.book_append_sheet(wb, ws, 'Q1_Sales');

  const ws2 = XLSX.utils.aoa_to_sheet([
    ['Employee', 'Department', 'Monthly Salary'],
    ['Aarav Sharma', 'Engineering', 12000],
    ['Meera Nair', 'Design', 9500],
  ]);
  XLSX.utils.book_append_sheet(wb, ws2, 'HR_Payroll');

  const u8 = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const imported = parseWorkbookArrayBuffer(u8);

  assert.deepEqual(imported.sheetNames, ['Q1_Sales', 'HR_Payroll']);
  assert.equal(imported.sheetsMeta.Q1_Sales.detectedHeaderRow, 3);
  assert.equal(imported.sheetsData.Q1_Sales.length, 2);
  assert.equal(imported.sheetsData.Q1_Sales[0].OrderID, 'INV-101');
  assert.equal(imported.sheetsData.Q1_Sales[0].Region, 'California');
  assert.equal(imported.sheetsData.Q1_Sales[0].Product, 'Laptop Pro');
  assert.equal(imported.sheetsData.Q1_Sales[0].OrderDate, '2025-02-14');
  assert.match(imported.sheetsData.Q1_Sales[1].OrderDate, /^\d{4}-\d{2}-\d{2}$/);

  const cleanedHr = processExcelDataset(imported.sheetsData.HR_Payroll, IMPROVED_CLEANING_CONFIG);
  assert.equal(cleanedHr.rows.length, 2);
  assert.equal(cleanedHr.rows[0].Category, 'Engineering');
  assert.equal(cleanedHr.rows[0].NetRevenue, 12000);
});

test('Handles sparse A1:XFD1048576 Excel sheets, HTML-saved-as-XLS tables, repeated customer IDs, and 2-row sheets', () => {
  // 1. Sparse sheet with extreme Excel !ref formatting range (common in styled Excel templates)
  const sparseWs = XLSX.utils.aoa_to_sheet([
    ['Customer ID', 'Item', 'Amount'],
    ['CUST-01', 'Widget A', 150],
    ['CUST-01', 'Widget B', 250],
    ['CUST-01', 'Widget C', 350],
  ]);
  sparseWs['!ref'] = 'A1:XFD1048576';
  const sparseExtracted = extractSheetRowsWithMeta(sparseWs);
  assert.ok(sparseExtracted);
  assert.equal(sparseExtracted.rows.length, 3);
  const cleanedSparse = processExcelDataset(sparseExtracted.rows, IMPROVED_CLEANING_CONFIG);
  assert.equal(
    cleanedSparse.rows.length,
    3,
    'Repeated Customer ID must not be mapped to unique OrderID and wipe out rows'
  );

  // 2. HTML table saved as .xls (common in Tally, SAP, ERP & bank exports)
  const htmlXls = `<html><body><table>
    <tr><th>Txn Date</th><th>City</th><th>Product</th><th>Qty</th><th>Amount</th></tr>
    <tr><td>2025-03-01</td><td>Mumbai</td><td>ERP License</td><td>2</td><td>$1,200</td></tr>
    <tr><td>2025-03-02</td><td>Delhi</td><td>Support Pack</td><td>1</td><td>$400</td></tr>
  </table></body></html>`;
  const htmlBuf = new TextEncoder().encode(htmlXls).buffer;
  const htmlImported = parseWorkbookArrayBuffer(htmlBuf);
  assert.ok(htmlImported.sheetNames.length >= 1);
  const firstHtmlSheet = htmlImported.sheetsData[htmlImported.sheetNames[0]];
  assert.equal(firstHtmlSheet.length, 2);
  assert.equal(firstHtmlSheet[0].Product, 'ERP License');

  // 3. Minimal 2-row sheet where row 1 has extra text (header must stay on row 0)
  const miniWb = XLSX.utils.book_new();
  const miniWs = XLSX.utils.aoa_to_sheet([
    ['Name', 'Score'],
    ['Alice Johnson', '98 points'],
  ]);
  XLSX.utils.book_append_sheet(miniWb, miniWs, 'Mini');
  const miniBuf = XLSX.write(miniWb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const miniImported = parseWorkbookArrayBuffer(miniBuf);
  assert.equal(miniImported.sheetsMeta.Mini.detectedHeaderRow, 1);
  assert.equal(miniImported.sheetsData.Mini.length, 1);
});

test('Power BI DAX metrics and Pivot Table calculate exact aggregations', () => {
  const allMetrics = computeDaxMetrics(cleanProcessed.rows);
  assert.equal(allMetrics.orderCount, 116);
  assert.ok(allMetrics.totalNetRevenue > 0);
  assert.ok(allMetrics.grossMarginPct > 30 && allMetrics.grossMarginPct < 80);

  const naRows = applyDashboardFilters(cleanProcessed.rows, {
    region: 'North America',
    category: 'ALL',
    channel: 'ALL',
    quarter: 'ALL',
  });
  assert.ok(naRows.length > 0 && naRows.length < cleanProcessed.rows.length);

  const pivot = buildPivotTable(cleanProcessed.rows, 'Region', 'Quarter', 'NetRevenue', 'SUM');
  assert.deepEqual(pivot.colKeys, ['Q1', 'Q2', 'Q3', 'Q4']);
  assert.equal(Math.round(pivot.grandTotal), Math.round(allMetrics.totalNetRevenue));
});

test('Advanced Excel Formula Evaluator supports SUM, SUMIFS, XLOOKUP, INDEX/MATCH, COUNTIFS', () => {
  const sumRes = evaluateExcelFormula('=SUM(NetRevenue)', cleanProcessed.rows);
  assert.equal(sumRes.error, undefined);
  const metrics = computeDaxMetrics(cleanProcessed.rows);
  assert.equal(Math.round(Number(sumRes.value)), Math.round(metrics.totalNetRevenue));

  const xlookupRes = evaluateExcelFormula('=XLOOKUP("ORD-1001", OrderID, Region, "Missing")', cleanProcessed.rows);
  assert.equal(xlookupRes.value, cleanProcessed.rows[0].Region);

  const badFormula = evaluateExcelFormula('=NO_SUCH_FN(A1:A5)', cleanProcessed.rows);
  assert.ok(badFormula.error);
});

test('SQL Engine executes all curated presets including JOIN, GROUP BY, HAVING, and Window Functions', () => {
  const db = buildSqlDatabase(cleanProcessed.rows, rawRows);

  for (const preset of SQL_QUERY_PRESETS) {
    const res = executeSqlQuery(preset.query, db);
    assert.equal(res.error, undefined, `Preset "${preset.id}" failed: ${res.error}`);
    assert.ok(res.rowCount > 0, `Preset "${preset.id}" returned 0 rows`);
  }

  const regional = executeSqlQuery(SQL_QUERY_PRESETS[0].query, db);
  assert.equal(regional.rowCount, 4);

  const duplicates = executeSqlQuery(SQL_QUERY_PRESETS[4].query, db);
  assert.equal(duplicates.rowCount, 4);
});

test('Python NumPy Engine computes accurate mean, std, percentiles, correlation, OLS regression & forecast', () => {
  const sample = [10, 20, 30, 40, 50];
  assert.equal(npMean(sample), 30);
  assert.equal(npMedian(sample), 30);
  assert.equal(npPercentile(sample, 25), 20);
  assert.equal(Number(npStd(sample, 0).toFixed(4)), 14.1421);

  const line = npPolyfitLinear([0, 1, 2, 3], [5, 7, 9, 11]);
  assert.equal(line.slope, 2);
  assert.equal(line.intercept, 5);
  assert.equal(line.rSquared, 1);

  const corr = npCorrcoefMatrix(cleanProcessed.rows, [
    { key: 'NetRevenue', label: 'NetRevenue' },
    { key: 'GrossProfit', label: 'GrossProfit' },
  ]);
  assert.ok(corr.matrix[0][1] > 0.7);

  const outliers = analyzeOutliers(rawProcessed.rows, 'UnitPrice', 2.5);
  assert.ok(outliers.outlierCount >= 3);

  const forecast = buildMonthlyForecast(cleanProcessed.rows, 6, 1.0);
  assert.equal(forecast.series.length, 18);
  assert.ok(forecast.projectedTotal > 0);
});
