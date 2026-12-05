import type { ProductDimRow, RawSalesRow, RegionDimRow } from '../types/analytics';

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PRODUCT_CATALOG: ProductDimRow[] = [
  { Product: 'Meridian Core ERP', Category: 'Enterprise Software', ListPrice: 1450, StandardCost: 420, TargetMarginPct: 71.0 },
  { Product: 'LedgerSync Pro', Category: 'Enterprise Software', ListPrice: 980, StandardCost: 310, TargetMarginPct: 68.4 },
  { Product: 'EdgeCompute Rack X4', Category: 'Cloud Hardware', ListPrice: 2850, StandardCost: 1620, TargetMarginPct: 43.2 },
  { Product: 'NVMe Storage Node', Category: 'Cloud Hardware', ListPrice: 1920, StandardCost: 1140, TargetMarginPct: 40.6 },
  { Product: 'ForecastIQ Pack', Category: 'Analytics Modules', ListPrice: 760, StandardCost: 195, TargetMarginPct: 74.3 },
  { Product: 'BI Connector Suite', Category: 'Analytics Modules', ListPrice: 540, StandardCost: 140, TargetMarginPct: 74.1 },
  { Product: 'Pipeline Warehouse', Category: 'Data Infrastructure', ListPrice: 1680, StandardCost: 690, TargetMarginPct: 58.9 },
  { Product: 'StreamBus Gateway', Category: 'Data Infrastructure', ListPrice: 1120, StandardCost: 490, TargetMarginPct: 56.3 },
  { Product: 'BI Migration Sprint', Category: 'Advisory Services', ListPrice: 2400, StandardCost: 1250, TargetMarginPct: 47.9 },
  { Product: 'Data Governance Audit', Category: 'Advisory Services', ListPrice: 1750, StandardCost: 840, TargetMarginPct: 52.0 },
];

export const REGION_DIMENSIONS: RegionDimRow[] = [
  { Region: 'North America', TerritoryLead: 'Hannah Brooks', AnnualQuota: 620000, CurrencyZone: 'USD' },
  { Region: 'EMEA', TerritoryLead: 'Lukas Lindner', AnnualQuota: 480000, CurrencyZone: 'EUR' },
  { Region: 'APAC', TerritoryLead: 'Kenji Sato', AnnualQuota: 390000, CurrencyZone: 'JPY/INR' },
  { Region: 'LATAM', TerritoryLead: 'Camila Morales', AnnualQuota: 220000, CurrencyZone: 'BRL/MXN' },
];

const CHANNELS = ['Direct Enterprise', 'Partner Reseller', 'Digital Self-Serve'];
const REPS_BY_REGION: Record<string, string[]> = {
  'North America': ['Hannah Brooks', 'Devon Carter', 'Maya Patel'],
  EMEA: ['Lukas Lindner', 'Sophie Laurent', 'Nadia Al-Mansoor'],
  APAC: ['Kenji Sato', 'Priya Nair', 'Liam Chen'],
  LATAM: ['Camila Morales', 'Mateo Silva'],
};

const CITIES_BY_REGION: Record<string, string[]> = {
  'North America': ['New York', 'San Francisco', 'Toronto'],
  EMEA: ['London', 'Berlin', 'Dubai'],
  APAC: ['Delhi', 'Mumbai', 'Singapore'],
  LATAM: ['Sao Paulo', 'Mexico City'],
};

const REGION_WEIGHTS = [
  { name: 'North America', weight: 0.36 },
  { name: 'EMEA', weight: 0.28 },
  { name: 'APAC', weight: 0.23 },
  { name: 'LATAM', weight: 0.13 },
];

function pickWeightedRegion(r: number): string {
  let acc = 0;
  for (const item of REGION_WEIGHTS) {
    acc += item.weight;
    if (r <= acc) return item.name;
  }
  return 'North America';
}

/**
 * Generates a realistic 122-row messy enterprise workbook containing real-world
 * Excel flaws: casing/whitespace, fuzzy city typos ("Dehli", "Mumbay"), mixed date formats,
 * currency strings, missing values, negative quantities, 10x price outliers, Excel error cells
 * (#N/A, #DIV/0!), malformed emails/phones, junk subtotal/blank rows, and duplicate Order IDs.
 */
export function generateSampleRawDataset(): RawSalesRow[] {
  const rng = createRng(20250419);
  const rows: RawSalesRow[] = [];

  for (let i = 0; i < 116; i++) {
    const monthIdx = Math.min(11, Math.floor((i / 116) * 12));
    const month = monthIdx + 1;
    const day = Math.floor(rng() * 26) + 1;

    const region = pickWeightedRegion(rng());
    const productItem = PRODUCT_CATALOG[Math.floor(rng() * PRODUCT_CATALOG.length)];
    const channel = CHANNELS[Math.floor(rng() * CHANNELS.length)];
    const reps = REPS_BY_REGION[region];
    const salesRep = reps[Math.floor(rng() * reps.length)];
    const cities = CITIES_BY_REGION[region];
    const city = cities[Math.floor(rng() * cities.length)];

    const seasonalLift = 1 + monthIdx * 0.032 + (monthIdx >= 9 ? 0.14 : 0);
    const baseQty = Math.max(2, Math.round((3 + rng() * 14) * seasonalLift));
    const priceJitter = 0.94 + rng() * 0.12;
    const unitPrice = Math.round(productItem.ListPrice * priceJitter);
    const unitCost = Math.round(productItem.StandardCost * (0.96 + rng() * 0.08));
    const discountPct = Number((Math.floor(rng() * 5) * 0.03 + (channel === 'Partner Reseller' ? 0.05 : 0)).toFixed(2));

    const isoDate = `2025-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const orderId = `ORD-${String(1001 + i)}`;
    const emailSlug = salesRep.toLowerCase().replace(/[^a-z]+/g, '.');
    const phoneSuffix = String(1000 + ((i * 73) % 8999));

    rows.push({
      rowIndex: i + 1,
      OrderID: orderId,
      OrderDate: isoDate,
      Region: region,
      City: city,
      Category: productItem.Category,
      Product: productItem.Product,
      Channel: channel,
      SalesRep: salesRep,
      CustomerEmail: `${emailSlug}@enterprise.io`,
      Phone: `+1-415-555-${phoneSuffix}`,
      Quantity: baseQty,
      UnitPrice: unitPrice,
      UnitCost: unitCost,
      DiscountPct: discountPct,
    });
  }

  // 1. Casing, whitespace & fuzzy city typos (9 rows)
  rows[3].Region = '  north america ';
  rows[11].Region = 'emea  ';
  rows[19].Category = '  enterprise software';
  rows[28].Region = 'apac ';
  rows[42].Channel = ' direct enterprise ';
  rows[67].Region = '  LATAM  ';
  rows[89].Category = 'CLOUD HARDWARE ';
  rows[7].City = 'Dehli';
  rows[33].City = 'Mumbay ';
  rows[71].City = 'DELHI';

  // 2. Non-ISO mixed Excel date formats (6 rows)
  rows[5].OrderDate = '01/18/2025';
  rows[17].OrderDate = '14-Feb-2025';
  rows[34].OrderDate = '04/22/2025';
  rows[58].OrderDate = '19-Jul-2025';
  rows[79].OrderDate = '09/11/2025';
  rows[103].OrderDate = '07-Nov-2025';

  // 3. Currency strings stored as text in Excel (5 rows)
  rows[8].UnitPrice = `$${Number(rows[8].UnitPrice).toLocaleString('en-US')}.00`;
  rows[24].UnitPrice = `$${Number(rows[24].UnitPrice).toLocaleString('en-US')}`;
  rows[51].UnitCost = `$${Number(rows[51].UnitCost).toLocaleString('en-US')}.00`;
  rows[74].UnitPrice = `$${Number(rows[74].UnitPrice).toLocaleString('en-US')}.00`;
  rows[96].UnitCost = `$${Number(rows[96].UnitCost).toLocaleString('en-US')}`;

  // 4. Missing / blank values (5 rows)
  rows[14].UnitCost = null;
  rows[39].DiscountPct = '';
  rows[63].UnitCost = '';
  rows[84].DiscountPct = null;
  rows[108].UnitCost = null;

  // 5. Excel error cells (#N/A, #DIV/0!) (3 rows)
  rows[26].UnitCost = '#N/A';
  rows[69].DiscountPct = '#DIV/0!';
  rows[105].UnitCost = '#REF!';

  // 6. Malformed email / phone formatting (4 rows)
  rows[10].CustomerEmail = '  HANNAH.BROOKS @ENTERPRISE.IO ';
  rows[44].Phone = '(415) 555.0842';
  rows[80].CustomerEmail = 'KENJI.SATO@ENTERPRISE.IO';
  rows[94].Phone = '4155553920';

  // 7. Negative quantity typos (3 rows)
  rows[21].Quantity = -6;
  rows[61].Quantity = -9;
  rows[99].Quantity = -4;

  // 8. Extreme unit price data-entry outliers (extra zero typo, 3 rows)
  rows[16].UnitPrice = Math.max(18500, Number(rows[16].UnitPrice) * 10);
  rows[54].UnitPrice = Math.max(21400, Number(rows[54].UnitPrice) * 10);
  rows[92].UnitPrice = Math.max(19800, Number(rows[92].UnitPrice) * 10);

  // 9. Duplicate Order IDs appended (4 rows)
  const dupIndices = [6, 31, 68, 101];
  dupIndices.forEach((srcIdx, offset) => {
    const src = rows[srcIdx];
    rows.push({
      ...src,
      rowIndex: 117 + offset,
    });
  });

  // 10. Junk / Subtotal & Blank rows (2 rows -> 122 total raw rows)
  rows.push({
    rowIndex: 121,
    OrderID: 'SUBTOTAL',
    OrderDate: '',
    Region: 'All Regions',
    City: '',
    Category: '',
    Product: '',
    Channel: '',
    SalesRep: '',
    CustomerEmail: '',
    Phone: '',
    Quantity: 1390,
    UnitPrice: 0,
    UnitCost: 0,
    DiscountPct: 0,
  });
  rows.push({
    rowIndex: 122,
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
  });

  return rows;
}

export const SAMPLE_DATASET_NAME = 'GlobalRetail_2025_Raw.xlsx';
