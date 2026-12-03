import type { DbCustomer, DbLeadQuote, DbProduct } from '../types/marassi';

export const QUOTE_SHEET_HEADERS = [
  'ID',
  'Customer Name',
  'Company',
  'Phone / Contact',
  'Email',
  'Project Location',
  'Product / Type',
  'Estimated Quantity',
  'Estimated Total (EGP)',
  'Status',
  'Assigned To',
  'Notes',
  'Created Date',
] as const;

export const PRODUCT_SHEET_HEADERS = [
  'ID',
  'Slug',
  'Name (EN)',
  'Name (AR)',
  'Category',
  'Dimensions (mm)',
  'Compressive Strength (MPa)',
  'Weight (kg)',
  'Pieces / m²',
  'Price Per Unit (EGP)',
  'Price Per 1,000 (EGP)',
  'Unit Type',
  'Stock Status',
  'Published',
] as const;

export const CUSTOMER_SHEET_HEADERS = [
  'ID',
  'Name',
  'Company',
  'Phone',
  'Email',
  'Location',
  'Total Quotes',
  'Notes',
  'Last Contacted',
] as const;

export function quotesToSheetRows(quotes: DbLeadQuote[]): (string | number | boolean)[][] {
  return [
    [...QUOTE_SHEET_HEADERS],
    ...quotes.map((q) => [
      q.id,
      q.customerName || '',
      q.companyName || '',
      q.phoneOrEmail || '',
      q.email || '',
      q.projectLocation || '',
      q.productName || q.projectType || '',
      Number(q.estimatedQuantity || 0),
      Number(q.estimatedTotalPrice || 0),
      q.status || 'New',
      q.assignedToName || 'Unassigned',
      q.notes || '',
      q.createdAt || '',
    ]),
  ];
}

export function productsToSheetRows(products: DbProduct[]): (string | number | boolean)[][] {
  return [
    [...PRODUCT_SHEET_HEADERS],
    ...products.map((p) => [
      p.id,
      p.slug || '',
      p.name || '',
      p.nameAr || '',
      p.category || 'Solid Brick',
      p.dimensionsMm || '',
      Number(p.compressiveStrengthMpa || 0),
      Number(p.weightKg || 0),
      Number(p.piecesPerSqm || 0),
      Number(p.pricePerUnit || 0),
      Number(p.pricePerThousand || 0),
      p.unitType || 'per_1000',
      p.stockStatus || 'In Stock',
      p.isPublished !== false ? 'Yes' : 'No',
    ]),
  ];
}

export function customersToSheetRows(customers: DbCustomer[]): (string | number | boolean)[][] {
  return [
    [...CUSTOMER_SHEET_HEADERS],
    ...customers.map((c) => [
      c.id,
      c.name || '',
      c.companyName || '',
      c.phone || '',
      c.email || '',
      c.location || '',
      Number(c.quoteCount || 0),
      c.notes || '',
      c.lastQuoteAt || c.createdAt || '',
    ]),
  ];
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function toNumberOr(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const cleaned = val.replace(/[^0-9.-]+/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

export interface ParsedSheetProductRow {
  existingProductId?: number;
  slug: string;
  name: string;
  nameAr: string;
  category: string;
  dimensionsMm: string;
  compressiveStrengthMpa: number;
  weightKg: number;
  piecesPerSqm: number;
  pricePerUnit: number;
  pricePerThousand: number;
  unitType: string;
  stockStatus: string;
  isPublished: boolean;
}

export function parseProductImportRows(
  values: string[][],
  existingProducts: DbProduct[]
): ParsedSheetProductRow[] {
  if (values.length < 2) return [];
  const headers = values[0].map(normalizeHeader);

  const findCol = (...candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const idxId = findCol('id');
  const idxSlug = findCol('slug');
  const idxNameEn = findCol('nameen', 'productname', 'name');
  const idxNameAr = findCol('namear', 'arabicname');
  const idxCat = findCol('category', 'cat');
  const idxDim = findCol('dimensionsmm', 'dimensions', 'size');
  const idxMpa = findCol('compressivestrengthmpa', 'strengthmpa', 'strength', 'mpa');
  const idxWeight = findCol('weightkg', 'weight');
  const idxPieces = findCol('piecesm', 'piecespersqm', 'pieces');
  const idxUnitPrice = findCol('priceperunit', 'unitprice');
  const idxThousandPrice = findCol('priceper1000', 'priceperthousand', 'thousandprice');
  const idxUnitType = findCol('unittype');
  const idxStock = findCol('stockstatus', 'stock');
  const idxPublished = findCol('published', 'ispublished');

  if (idxNameEn === -1 && idxSlug === -1) return [];

  const parsed: ParsedSheetProductRow[] = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (!row || row.every((c) => !String(c || '').trim())) continue;

    const rawId = idxId >= 0 ? Number(row[idxId]) : NaN;
    const rawSlug = idxSlug >= 0 ? String(row[idxSlug] || '').trim() : '';
    const rawName = idxNameEn >= 0 ? String(row[idxNameEn] || '').trim() : '';

    const matched = existingProducts.find(
      (p) =>
        (Number.isFinite(rawId) && rawId > 0 && p.id === rawId) ||
        (rawSlug && p.slug.toLowerCase() === rawSlug.toLowerCase()) ||
        (rawName && p.name.toLowerCase() === rawName.toLowerCase())
    );

    const name = rawName || matched?.name || '';
    if (!name) continue;

    const slug =
      rawSlug ||
      matched?.slug ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') ||
      `product-${Date.now()}-${r}`;

    const pubVal =
      idxPublished >= 0 ? String(row[idxPublished] || '').trim().toLowerCase() : '';
    const isPublished =
      pubVal === 'no' || pubVal === 'false' || pubVal === '0'
        ? false
        : pubVal === 'yes' || pubVal === 'true' || pubVal === '1'
          ? true
          : matched?.isPublished ?? true;

    parsed.push({
      existingProductId: matched?.id,
      slug,
      name,
      nameAr: (idxNameAr >= 0 ? row[idxNameAr]?.trim() : '') || matched?.nameAr || name,
      category:
        (idxCat >= 0 ? row[idxCat]?.trim() : '') || matched?.category || 'Solid Brick',
      dimensionsMm:
        (idxDim >= 0 ? row[idxDim]?.trim() : '') ||
        matched?.dimensionsMm ||
        '250 × 120 × 60 mm',
      compressiveStrengthMpa: toNumberOr(
        idxMpa >= 0 ? row[idxMpa] : undefined,
        matched?.compressiveStrengthMpa ?? 12
      ),
      weightKg: toNumberOr(
        idxWeight >= 0 ? row[idxWeight] : undefined,
        matched?.weightKg ?? 3.1
      ),
      piecesPerSqm: toNumberOr(
        idxPieces >= 0 ? row[idxPieces] : undefined,
        matched?.piecesPerSqm ?? 56
      ),
      pricePerUnit: toNumberOr(
        idxUnitPrice >= 0 ? row[idxUnitPrice] : undefined,
        matched?.pricePerUnit ?? 0
      ),
      pricePerThousand: toNumberOr(
        idxThousandPrice >= 0 ? row[idxThousandPrice] : undefined,
        matched?.pricePerThousand ?? 0
      ),
      unitType:
        (idxUnitType >= 0 ? row[idxUnitType]?.trim() : '') ||
        matched?.unitType ||
        'per_1000',
      stockStatus:
        (idxStock >= 0 ? row[idxStock]?.trim() : '') ||
        matched?.stockStatus ||
        'In Stock',
      isPublished,
    });
  }
  return parsed;
}

export interface ParsedSheetCustomerRow {
  name: string;
  companyName: string;
  phone: string;
  email: string;
  location: string;
  notes: string;
}

export function parseCustomerImportRows(values: string[][]): ParsedSheetCustomerRow[] {
  if (values.length < 2) return [];
  const headers = values[0].map(normalizeHeader);
  const findCol = (...candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const idxName = findCol('customername', 'fullname', 'name');
  const idxCompany = findCol('company', 'companyname', 'organization');
  const idxPhone = findCol('phone', 'mobile', 'tel', 'contact');
  const idxEmail = findCol('email', 'mail');
  const idxLocation = findCol('location', 'address', 'city', 'site');
  const idxNotes = findCol('notes', 'note', 'comments');

  if (idxName === -1) return [];

  const rows: ParsedSheetCustomerRow[] = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (!row || row.every((c) => !String(c || '').trim())) continue;
    const name = String(row[idxName] || '').trim();
    if (!name) continue;
    rows.push({
      name,
      companyName: idxCompany >= 0 ? String(row[idxCompany] || '').trim() : '',
      phone: idxPhone >= 0 ? String(row[idxPhone] || '').trim() : '',
      email: idxEmail >= 0 ? String(row[idxEmail] || '').trim() : '',
      location: idxLocation >= 0 ? String(row[idxLocation] || '').trim() : '',
      notes: idxNotes >= 0 ? String(row[idxNotes] || '').trim() : '',
    });
  }
  return rows;
}
