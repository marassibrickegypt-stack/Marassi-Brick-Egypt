import type { ProductCategory, ProductItem } from '../types/marassi';

export const OFFICIAL_CATALOG_2026_PDF_URL =
  '/assets/aistudio/Marassi-Catalog-2026-LOW_5daf488b.pdf';

export interface OfficialCatalogSeedItem {
  catalogNumber: string;
  slug: string;
  name: string;
  nameAr: string;
  shortName: string;
  shortNameAr: string;
  category: 'Solid Brick' | 'Hollow Block' | 'Interlock Paver' | 'Curbstone';
  productCategory: ProductCategory;
  dimensionsMm: string;
  dimensionsCm: string;
  compressiveStrengthMpa: number;
  strengthLabel: string;
  weightKg: number;
  weightLabel: string;
  piecesPerSqm: number;
  unitsPerPallet: number;
  pricePerUnit: number;
  pricePerThousand: number;
  unitType: 'per_1000' | 'per_sqm' | 'per_piece';
  cadSvgConfig: string;
  imageUrl: string;
  description: string;
  descriptionAr: string;
  applications: string;
  applicationsAr: string;
  technicalSpecs: string;
  seoTitle: string;
  seoDescription: string;
  stockStatus: 'In Stock' | 'Made to Order' | 'Low Stock';
  sortOrder: number;
  isFeatured: boolean;
}

export const LEGACY_PRODUCT_SLUG_MAP: Record<string, string> = {
  'solid-standard': 'solid-brick-12',
  'solid-heavy': 'solid-brick-11',
  'solid-double': 'solid-brick-10',
  'hollow-20': 'block-20',
  'hollow-12': 'block-12',
  'thermal-block': 'block-25',
  'interlock-i-6': 'interlock-i-shape',
  'interlock-uni-8': 'interlock-i-shape',
  'interlock-holland': 'interlock-rectangle',
  'curbstone-road': 'curbstone-medium',
};

export function resolveProductSlug(slug: string): string {
  const clean = decodeURIComponent(String(slug || '').trim()).toLowerCase();
  return LEGACY_PRODUCT_SLUG_MAP[clean] || String(slug || '').trim();
}

export const LEGACY_PRODUCT_SLUGS = new Set(Object.keys(LEGACY_PRODUCT_SLUG_MAP));

export const OFFICIAL_CATALOG_APPROVALS: Array<{
  id: string;
  code: string;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
}> = [
  {
    id: 'iso-9001',
    code: 'ISO 9001:2015',
    titleAr: 'شهادة ISO 9001:2015',
    titleEn: 'ISO 9001:2015 Certified',
    detailAr: 'نظام إدارة الجودة · OSS Middle East · نطاق تصنيع الطوب الإسمنتي',
    detailEn: 'Quality Management System · OSS Middle East · Cement Brick Manufacturing',
  },
  {
    id: 'es-1292',
    code: 'ES1292/91',
    titleAr: 'الهيئة المصرية العامة للمواصفات والجودة',
    titleEn: 'Egyptian Organization for Standardization',
    detailAr: 'مطابقة المنتجات للمواصفات القياسية المصرية ES1292/91',
    detailEn: 'Full compliance with Egyptian Standard Specifications ES1292/91',
  },
  {
    id: 'hbrc',
    code: 'HBRC',
    titleAr: 'المركز القومي لبحوث الإسكان والبناء (HBRC)',
    titleEn: 'Housing & Building National Research Center',
    detailAr: 'اختبارات مقاومة الضغط وامتصاص المياه على منتجات البلوك والطوب',
    detailEn: 'Verified compression & water absorption lab tests on bricks and blocks',
  },
  {
    id: 'consultant-gcs',
    code: 'GCS Lab',
    titleAr: 'اختبارات استشاريين معتمدين',
    titleEn: 'Approved Consultant Lab Testing',
    detailAr: 'اختبارات امتصاص ومقاومة لمشاريع كبرى (Consultant Group – GCS)',
    detailEn: 'Major-project compression & absorption testing (Consultant Group – GCS)',
  },
  {
    id: 'paver-curb-standards',
    code: 'BS / ASTM',
    titleAr: 'مواصفات الإنترلوك والبردورات العالمية',
    titleEn: 'International Paver & Curb Standards',
    detailAr: 'BS 6717-1993 · ASTM C936 · BS EN 1340-2003 · ASTM C93',
    detailEn: 'BS 6717-1993 · ASTM C936 · BS EN 1340-2003 · ASTM C93',
  },
];

export const OFFICIAL_CATALOG_PRODUCTS: OfficialCatalogSeedItem[] = [
  // ── 01–03: Solid Bricks ─────────────────────────────────────────────────
  {
    catalogNumber: '01 / 16',
    slug: 'solid-brick-12',
    name: 'Solid Brick 12 (6 × 12 × 25 cm)',
    nameAr: 'طوب مصمت ١٢ (6×12×25 سم)',
    shortName: 'Solid Brick 12',
    shortNameAr: 'طوب مصمت ١٢',
    category: 'Solid Brick',
    productCategory: 'brick',
    dimensionsMm: '60 × 120 × 250 mm',
    dimensionsCm: '6*12*25 cm',
    compressiveStrengthMpa: 15.7,
    strengthLabel: '145–175 kg/cm²',
    weightKg: 3.6,
    weightLabel: '3.6 kg',
    piecesPerSqm: 66.6,
    unitsPerPallet: 1000,
    pricePerUnit: 2.15,
    pricePerThousand: 2150,
    unitType: 'per_1000',
    cadSvgConfig: 'solid-6-12-25',
    imageUrl: '/images/catalog/solid-brick-12.jpg',
    description:
      'Compact dimensions paired with a heavy 3.6 kg solid body allow walls to support high structural loads. Its 145–175 kg/cm² compressive strength delivers dependable load-bearing stability, while water absorption below 5% keeps moisture from weakening the wall over time.',
    descriptionAr:
      'المقاس الصغير مع الوزن العالي بيخلّي الحيطة تشيل أحمال كبيرة، والمقاومة (145–175 kg/cm²) بتديها ثبات في الحوائط الحاملة، وامتصاصه أقل من 5% بيخلي المية ما تأثرش على قوته مع الوقت.',
    applications:
      'Load-bearing walls and heavy-duty partitions · Ground floors and foundations exposed to moisture',
    applicationsAr:
      'بيتستخدم في الحوائط الحاملة والقواطيع اللي عليها أحمال، وفي أي حيطة عايزينها تقيلة ومتينة، وبيتستعمل كمان في القواعد والأدوار الأرضية اللي بتيجي عليها رطوبة.',
    technicalSpecs:
      'Catalog No: 01 / 16 | Sizes: 6*12*25 cm | Avg Density: 2000 kg/m³ | Strength: (145-175) kg/cm² | Absorption 24h: Less than 5% | Weight: 3.6 kg | Units / m²: 66.6 | Fire Resistance: 2 Hours | Standard: ES1292/91',
    seoTitle: 'طوب مصمت 12 (6×12×25 سم) | كتالوج شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'طوب أسمنتي مصمت 12 مقاس 6×12×25 سم بكثافة 2000 كجم/م³ ومقاومة ضغط 145-175 كجم/سم² ومقاومة حريق ساعتين مطابق لمواصفة ES1292/91.',
    stockStatus: 'In Stock',
    sortOrder: 1,
    isFeatured: true,
  },
  {
    catalogNumber: '02 / 16',
    slug: 'solid-brick-11',
    name: 'Solid Brick 11 (5 × 11 × 24 cm)',
    nameAr: 'طوب مصمت ١١ (5×11×24 سم)',
    shortName: 'Solid Brick 11',
    shortNameAr: 'طوب مصمت ١١',
    category: 'Solid Brick',
    productCategory: 'brick',
    dimensionsMm: '50 × 110 × 240 mm',
    dimensionsCm: '5*11*24 cm',
    compressiveStrengthMpa: 15.7,
    strengthLabel: '145–175 kg/cm²',
    weightKg: 2.7,
    weightLabel: '2.7 kg',
    piecesPerSqm: 67,
    unitsPerPallet: 1000,
    pricePerUnit: 1.95,
    pricePerThousand: 1950,
    unitType: 'per_1000',
    cadSvgConfig: 'solid-5-11-24',
    imageUrl: '/images/catalog/solid-brick-11.jpg',
    description:
      'The 11 cm wall thickness saves usable floor space without sacrificing strength, reaching 145–175 kg/cm² compressive resistance. Its high 2045 kg/m³ density provides solid acoustic dampening and dependable anchoring.',
    descriptionAr:
      'سماكته 11 سم بتوفر في مساحة الدور مع مقاومة عالية بتوصل 145–175 kg/cm²، وكثافته 2045 kg/m³ بتدّي الحيطة صوت مسدود وإحساس بالمتانة.',
    applications:
      'Partitions requiring slimmer wall thickness without losing strength · Finished walls carrying cabinets and wall shelving',
    applicationsAr:
      'بيتستخدم في القواطيع والحوائط اللي محتاجة تقليل سمك من غير ما تخسر المتانة، وينفع في الحوائط اللي بتتشطب وبيتحمل عليها دواليب وأرفف.',
    technicalSpecs:
      'Catalog No: 02 / 16 | Sizes: 5*11*24 cm | Avg Density: 2045 kg/m³ | Strength: 145-175 kg/cm² | Weight: 2.7 kg',
    seoTitle: 'طوب مصمت 11 (5×11×24 سم) | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'طوب مصمت 11 مقاس 5×11×24 سم بكثافة 2045 كجم/م³ ومقاومة 145-175 كجم/سم² لتقليل سماكة الحوائط مع متانة فائقة.',
    stockStatus: 'In Stock',
    sortOrder: 2,
    isFeatured: false,
  },
  {
    catalogNumber: '03 / 16',
    slug: 'solid-brick-10',
    name: 'Solid Brick 10 (6 × 10 × 20 cm)',
    nameAr: 'طوب مصمت ١٠ (6×10×20 سم)',
    shortName: 'Solid Brick 10',
    shortNameAr: 'طوب مصمت ١٠',
    category: 'Solid Brick',
    productCategory: 'brick',
    dimensionsMm: '60 × 100 × 200 mm',
    dimensionsCm: '6*10*20 cm',
    compressiveStrengthMpa: 15.7,
    strengthLabel: '145–175 kg/cm²',
    weightKg: 2.5,
    weightLabel: '2.5 kg',
    piecesPerSqm: 71,
    unitsPerPallet: 1200,
    pricePerUnit: 1.85,
    pricePerThousand: 1850,
    unitType: 'per_1000',
    cadSvgConfig: 'solid-6-10-20',
    imageUrl: '/images/catalog/solid-brick-10.jpg',
    description:
      'Each brick weighs 2.5 kg while achieving 145–175 kg/cm² strength, delivering strong walls at a thinner profile. Low moisture uptake helps protect interior paint and plaster finishes over time.',
    descriptionAr:
      'الطوبة الواحدة وزنها 2.5 kg وتشيل مقاومة 145–175 kg/cm²، فبيدي حيطة قوية بسمك أقل، وامتصاصه للمية قليل، وده بيحافظ على شكل الدهان والتشطيب.',
    applications:
      'Interior partitions, bathrooms, and kitchens · Slim structural walls supporting wall-mounted tanks and water heaters',
    applicationsAr:
      'بيتستخدم في القواطيع الداخلية والحمامات والمطابخ اللي محتاجة حيطة متينة ورفيعة، ويتم عليه تعليق الأحمال الخفيفة زي الخزائن والسخانات.',
    technicalSpecs:
      'Catalog No: 03 / 16 | Sizes: 6*10*20 cm | Avg Density: 2000 kg/m³ | Strength: 145-175 kg/cm² | Weight: 2.5 kg',
    seoTitle: 'طوب مصمت 10 (6×10×20 سم) | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'طوب مصمت 10 مقاس 6×10×20 سم بوزن 2.5 كجم ومقاومة 145-175 كجم/سم² مثالي للقواطيع والحمامات والمطابخ.',
    stockStatus: 'In Stock',
    sortOrder: 3,
    isFeatured: false,
  },

  // ── 04–10: Concrete Blocks (Standard, Solid Block & Hollow Blocks) ──────
  {
    catalogNumber: '04 / 16',
    slug: 'block-25',
    name: 'Block 25 (25 × 20 × 40 cm)',
    nameAr: 'بلوك ٢٥ (25×20×40 سم)',
    shortName: 'Block 25',
    shortNameAr: 'بلوك ٢٥',
    category: 'Hollow Block',
    productCategory: 'block',
    dimensionsMm: '250 × 200 × 400 mm',
    dimensionsCm: '25*20*40 cm',
    compressiveStrengthMpa: 4.1,
    strengthLabel: '42 kg/cm²',
    weightKg: 24,
    weightLabel: '24 kg',
    piecesPerSqm: 12.5,
    unitsPerPallet: 90,
    pricePerUnit: 13.5,
    pricePerThousand: 13500,
    unitType: 'per_1000',
    cadSvgConfig: 'block-25-20-40',
    imageUrl: '/images/catalog/block-25.jpg',
    description:
      'Each 24 kg unit achieves 42 kg/cm² strength on net area, carrying heavy wall loads with fewer courses. With 12.5 units per m², it significantly cuts masonry time and mortar consumption.',
    descriptionAr:
      'البلوكة وزنها 24 kg ومقاومتها 42 kg/cm² على المساحة الصافية، فبتشيل أحمال كبيرة بوحدات أقل، وعدد الوحدات 12.5 في المتر المربع بيقلل الوقت والمونة في البناء.',
    applications:
      'Heavy-load structural walls for large buildings · Perimeter boundary walls and fast-track construction projects',
    applicationsAr:
      'بيتستخدم في الحوائط الحاملة للمباني الكبيرة والهياكل اللي عليها أحمال عالية، وبيدخل في الأسوار والمشاريع اللي بتتبني بسرعة.',
    technicalSpecs:
      'Catalog No: 04 / 16 | Sizes: 25*20*40 cm | Shell Thickness: 35 mm | Avg Density: 1200 kg/m³ | Strength: 42 kg/cm² | Absorption 24h: Less than 5% | Weight: 24 kg | Units / m²: 12.5 | Fire Resistance: 2 Hours | Standard: ES1292/91',
    seoTitle: 'بلوك 25 خرساني (25×20×40 سم) | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'بلوك أسمنتي 25 مقاس 25×20×40 سم بسمك جدار 35 مم ووزن 24 كجم ومقاومة 42 كجم/سم² للحوائط الحاملة والأسوار.',
    stockStatus: 'In Stock',
    sortOrder: 4,
    isFeatured: true,
  },
  {
    catalogNumber: '05 / 16',
    slug: 'block-20',
    name: 'Block 20 (20 × 20 × 40 cm)',
    nameAr: 'بلوك ٢٠ (20×20×40 سم)',
    shortName: 'Block 20',
    shortNameAr: 'بلوك ٢٠',
    category: 'Hollow Block',
    productCategory: 'block',
    dimensionsMm: '200 × 200 × 400 mm',
    dimensionsCm: '20*20*40 cm',
    compressiveStrengthMpa: 4.1,
    strengthLabel: '42 kg/cm²',
    weightKg: 18.5,
    weightLabel: '17 / 20 kg',
    piecesPerSqm: 12.5,
    unitsPerPallet: 120,
    pricePerUnit: 11.5,
    pricePerThousand: 11500,
    unitType: 'per_1000',
    cadSvgConfig: 'block-20-20-40',
    imageUrl: '/images/catalog/block-20.jpg',
    description:
      'Rated at 42 kg/cm² on net area for reliable load-bearing and exterior envelope performance, while its optimized weight reduces dead load on beams and foundations.',
    descriptionAr:
      'مقاومته 42 kg/cm² على المساحة الصافية بتخليه يشيل أحمال الحوائط الحاملة بأمان، ووزنه الأخف بيقلل الحمل على الأساسات والكمرات.',
    applications:
      'Load-bearing walls and exterior building envelopes · Residential and administrative buildings requiring 20 cm wall thickness',
    applicationsAr:
      'بيتستخدم في الحوائط الحاملة والقواطيع الخارجية في نفس الوقت، وينفع في المباني السكنية والإدارية اللي بتطلب حيطة متينة بسمك 20 سم.',
    technicalSpecs:
      'Catalog No: 05 / 16 | Sizes: 20*20*40 cm | Shell Thickness: 32 mm | Avg Density: 1060 / 1250 kg/m³ | Strength: 42 kg/cm² | Absorption 24h: Less than 5% | Weight: 17 / 20 kg | Units / m²: 12.5 | Fire Resistance: 2 Hours | Standard: ES1292/91',
    seoTitle: 'بلوك 20 خرساني (20×20×40 سم) | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'بلوك أسمنتي 20 مقاس 20×20×40 سم بسمك جدار 32 مم ومقاومة 42 كجم/سم² للحوائط الخارجية والحاملة.',
    stockStatus: 'In Stock',
    sortOrder: 5,
    isFeatured: true,
  },
  {
    catalogNumber: '06 / 16',
    slug: 'block-12',
    name: 'Block 12 (12 × 20 × 40 cm)',
    nameAr: 'بلوك ١٢ (12×20×40 سم)',
    shortName: 'Block 12',
    shortNameAr: 'بلوك ١٢',
    category: 'Hollow Block',
    productCategory: 'block',
    dimensionsMm: '120 × 200 × 400 mm',
    dimensionsCm: '12*20*40 cm',
    compressiveStrengthMpa: 4.1,
    strengthLabel: '42 kg/cm²',
    weightKg: 12.8,
    weightLabel: '12.8 kg',
    piecesPerSqm: 12.5,
    unitsPerPallet: 180,
    pricePerUnit: 8.2,
    pricePerThousand: 8200,
    unitType: 'per_1000',
    cadSvgConfig: 'block-12-20-40',
    imageUrl: '/images/catalog/block-12.jpg',
    description:
      'Its slim 12 cm thickness maximizes net interior floor area while maintaining 42 kg/cm² strength. At 12.8 kg per block, site handling and laying are noticeably faster.',
    descriptionAr:
      'سمكه 12 سم بيدي مساحة أكبر جوه الشقة مع مقاومة 42 kg/cm²، والبلوكة وزنها 12.8 kg، فالنقل والبناء بيبقى أسهل وأسرع.',
    applications:
      'Interior room and apartment partitions · Waterproofed bathroom and kitchen walls',
    applicationsAr:
      'بيتستخدم في القواطيع الداخلية بين الشقق والغرف، وبيدخل في حوائط دورات المياه والمطابخ بعد العزل.',
    technicalSpecs:
      'Catalog No: 06 / 16 | Sizes: 12*20*40 cm | Shell Thickness: 25 mm | Avg Density: 1333 kg/m³ | Strength: 42 kg/cm² | Absorption 24h: Less than 5% | Weight: 12.8 kg | Units / m²: 12.5 | Fire Resistance: 2 Hours | Standard: ES1292/91',
    seoTitle: 'بلوك 12 خرساني (12×20×40 سم) | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'بلوك أسمنتي قواطيع 12 مقاس 12×20×40 سم بوزن 12.8 كجم ومقاومة 42 كجم/سم² للقواطيع الداخلية والحمامات.',
    stockStatus: 'In Stock',
    sortOrder: 6,
    isFeatured: false,
  },
  {
    catalogNumber: '07 / 16',
    slug: 'block-10',
    name: 'Block 10 (10 × 20 × 40 cm)',
    nameAr: 'بلوك ١٠ (10×20×40 سم)',
    shortName: 'Block 10',
    shortNameAr: 'بلوك ١٠',
    category: 'Hollow Block',
    productCategory: 'block',
    dimensionsMm: '100 × 200 × 400 mm',
    dimensionsCm: '10*20*40 cm',
    compressiveStrengthMpa: 4.1,
    strengthLabel: '42 kg/cm²',
    weightKg: 10.25,
    weightLabel: '9.5 / 11 kg',
    piecesPerSqm: 12.5,
    unitsPerPallet: 200,
    pricePerUnit: 7.4,
    pricePerThousand: 7400,
    unitType: 'per_1000',
    cadSvgConfig: 'block-10-20-40',
    imageUrl: '/images/catalog/block-10.jpg',
    description:
      'At just 10 cm thick, it expands usable interior space on every floor. Weighing 9.5–11 kg per unit, crews can carry and build rapidly without heavy crane hoisting.',
    descriptionAr:
      'سمكه 10 سم بس، فبيدي مساحة داخلية أكثر في كل دور، والبلوكة وزنها 9.5 – 11 kg، يعني شيل وبناء سريع من غير ونش.',
    applications:
      'Lightweight non-load-bearing partitions · Fast commercial fit-out for offices and retail shops',
    applicationsAr:
      'بيتستخدم في القواطيع الخفيفة اللي مش عليها أحمال كبيرة، وينفع في تقسيم المكاتب والمحلات بسرعة.',
    technicalSpecs:
      'Catalog No: 07 / 16 | Sizes: 10*20*40 cm | Shell Thickness: 23 mm | Avg Density: 1180 / 1375 kg/m³ | Strength: 42 kg/cm² | Absorption 24h: Less than 5% | Weight: 9.5 / 11 kg | Units / m²: 12.5 | Fire Resistance: 2 Hours | Standard: ES1292/91',
    seoTitle: 'بلوك 10 خرساني (10×20×40 سم) | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'بلوك أسمنتي 10 مقاس 10×20×40 سم بوزن 9.5-11 كجم ومقاومة 42 كجم/سم² للقواطيع الخفيفة وتقسيم المكاتب.',
    stockStatus: 'In Stock',
    sortOrder: 7,
    isFeatured: false,
  },
  {
    catalogNumber: '08 / 16',
    slug: 'solid-block',
    name: 'Solid Block (40 × 20 × 20 cm)',
    nameAr: 'بلوك مصمت (40×20×20 سم)',
    shortName: 'Solid Block',
    shortNameAr: 'بلوك مصمت',
    category: 'Hollow Block',
    productCategory: 'block',
    dimensionsMm: '400 × 200 × 200 mm',
    dimensionsCm: '40*20*20 cm',
    compressiveStrengthMpa: 15.7,
    strengthLabel: '145–175 kg/cm²',
    weightKg: 33,
    weightLabel: '33 kg',
    piecesPerSqm: 12.5,
    unitsPerPallet: 80,
    pricePerUnit: 16.5,
    pricePerThousand: 16500,
    unitType: 'per_1000',
    cadSvgConfig: 'solid-block-40-20-20',
    imageUrl: '/images/catalog/solid-block.jpg',
    description:
      'A dense 33 kg solid block rated at 2090 kg/m³ average density and 145–175 kg/cm² strength, creating heavy-mass, high-stability walls capable of bearing significantly larger structural loads.',
    descriptionAr:
      'البلوكة وزنها 33 kg وكثافتها 2090 kg/m³، فبيدي حيطة تقيلة وثابتة، ومقاومته (145–175) kg/cm² بتخليه يتحمل أحمال أكبر من البلوك العادي.',
    applications:
      'Heavy-load structural walls and retaining boundaries · Foundations and walls exposed to abrasion or dampness',
    applicationsAr:
      'بيتستخدم في الحوائط الحاملة والأسوار والمساحات اللي عليها أحمال تقيلة، وينفع في القواعد والحوائط اللي بتتعرض لرطوبة أو احتكاك.',
    technicalSpecs:
      'Catalog No: 08 / 16 | Sizes: 40*20*20 cm | Avg Density: 2090 kg/m³ | Strength: (145-175) kg/cm² | Absorption 24h: Less than 5% | Weight: 33 kg | Units / m²: 12.5 (Catalog Ref: 83.3) | Fire Resistance: 2 Hours | Standard: ES1292/91',
    seoTitle: 'بلوك مصمت 40×20×20 سم | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'بلوك أسمنتي مصمت مقاس 40×20×20 سم بوزن 33 كجم وكثافة 2090 كجم/م³ ومقاومة 145-175 كجم/سم² للحوائط الحاملة والأسوار.',
    stockStatus: 'In Stock',
    sortOrder: 8,
    isFeatured: true,
  },
  {
    catalogNumber: '09 / 16',
    slug: 'hollow-block-10-12-20',
    name: 'Hollow Block 10×12×20 cm',
    nameAr: 'بلوك مفرغ (10×12×20 سم)',
    shortName: 'Hollow 10×12×20',
    shortNameAr: 'مفرغ ١٠×١٢×٢٠',
    category: 'Hollow Block',
    productCategory: 'block',
    dimensionsMm: '100 × 120 × 200 mm',
    dimensionsCm: '10*12*20 cm',
    compressiveStrengthMpa: 4.1,
    strengthLabel: '42 kg/cm²',
    weightKg: 3.1,
    weightLabel: '3.1 kg',
    piecesPerSqm: 41.65,
    unitsPerPallet: 800,
    pricePerUnit: 2.9,
    pricePerThousand: 2900,
    unitType: 'per_1000',
    cadSvgConfig: 'hollow-10-12-20',
    imageUrl: '/images/catalog/hollow-block-10-12-20.jpg',
    description:
      'Internal hollow cavities lower dead weight on slabs and foundations while delivering better thermal and acoustic insulation than solid bricks of identical wall thickness.',
    descriptionAr:
      'تجاويفه بتقلل الوزن، فالحيطة بتبقى أخف على الأساسات، وبيدي عزل حراري وصوتي أحسن من الطوب المصمت مع نفس سمك الحيطة.',
    applications:
      'Lightweight interior partitions and renovation works · Plastered and partially clad internal walls',
    applicationsAr:
      'بيتستخدم في القواطيع الداخلية الخفيفة وأعمال الترميم، وينفع في الحوائط اللي بيتشطب عليها أو يتغطى جزء منها.',
    technicalSpecs:
      'Catalog No: 09 / 16 | Sizes: 10*12*20 cm | Shell Thickness: Outer 23 mm / Inner 25 mm | Avg Density: 1.29 t/m³ | Strength: 42 kg/cm² | Absorption 24h: Less than 5% | Weight: 3.1 kg | Units / m²: 41.65 | Fire Resistance: 2 Hours | Standard: ES1292/91',
    seoTitle: 'بلوك مفرغ 10×12×20 سم | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'بلوك مفرغ 10×12×20 سم بوزن 3.1 كجم ومعدل 41.65 وحدة/م² لعزل حراري وصوتي وتخفيف الحمل على الأساسات.',
    stockStatus: 'In Stock',
    sortOrder: 9,
    isFeatured: false,
  },
  {
    catalogNumber: '10 / 16',
    slug: 'hollow-block-12-12-25',
    name: 'Hollow Block 12×12×25 cm',
    nameAr: 'بلوك مفرغ (12×12×25 سم)',
    shortName: 'Hollow 12×12×25',
    shortNameAr: 'مفرغ ١٢×١٢×٢٥',
    category: 'Hollow Block',
    productCategory: 'block',
    dimensionsMm: '120 × 120 × 250 mm',
    dimensionsCm: '12*12*25 cm',
    compressiveStrengthMpa: 4.1,
    strengthLabel: '42 kg/cm²',
    weightKg: 4.65,
    weightLabel: '5 / 4.3 kg',
    piecesPerSqm: 33.32,
    unitsPerPallet: 650,
    pricePerUnit: 3.8,
    pricePerThousand: 3800,
    unitType: 'per_1000',
    cadSvgConfig: 'hollow-12-12-25',
    imageUrl: '/images/catalog/hollow-block-12-12-25.jpg',
    description:
      'Generous cores allow concealed MEP pipes and electrical conduits without excessive chasing, saving site labor. Lightweight 4.3–5 kg handling combined with 42 kg/cm² strength builds practical walls fast.',
    descriptionAr:
      'تجاويفه بتسمح بتمرير المواسير من غير تكسير، وده بيوفر وقت وشغل، ووزنه خفيف ومقاومته 42 kg/cm² فبيدي حيطة عملية وسريعة في البناء.',
    applications:
      'Interior apartment and office partitioning · Utility walls concealing plumbing and electrical conduits',
    applicationsAr:
      'بيتستخدم في القواطيع الداخلية وأعمال التقسيم في الشقق والمكاتب، وبيدخل في الحوائط اللي بيتعمل فيها مواسير وكهربا جوه البلوك.',
    technicalSpecs:
      'Catalog No: 10 / 16 | Sizes: 12*12*25 cm | Shell Thickness: Outer 26 / Inner 28 / 25 mm | Avg Density: 1.39 / 1.2 t/m³ | Strength: 42 kg/cm² | Absorption 24h: Less than 5% | Weight: 5 / 4.3 kg | Units / m²: 33.32 | Fire Resistance: 2 Hours | Standard: ES1292/91',
    seoTitle: 'بلوك مفرغ 12×12×25 سم | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'بلوك مفرغ 12×12×25 سم بوزن 4.3-5 كجم ومقاومة 42 كجم/سم² لتسهيل تمديدات الكهرباء والمواسير في القواطيع.',
    stockStatus: 'In Stock',
    sortOrder: 10,
    isFeatured: false,
  },

  // ── 11–13: Interlock Pavers ─────────────────────────────────────────────
  {
    catalogNumber: '11 / 16',
    slug: 'interlock-i-shape',
    name: 'Interlock I Shape (6 / 8 cm)',
    nameAr: 'إنترلوك حرف I (سُمك 6 / 8 سم)',
    shortName: 'Interlock I Shape',
    shortNameAr: 'إنترلوك حرف I',
    category: 'Interlock Paver',
    productCategory: 'interlock',
    dimensionsMm: '165 × 200 × 60/80 mm',
    dimensionsCm: '16.5*20 cm (6/8 cm)',
    compressiveStrengthMpa: 24.5,
    strengthLabel: '250 kg/cm²',
    weightKg: 3.75,
    weightLabel: '135 / 175 kg/m²',
    piecesPerSqm: 36,
    unitsPerPallet: 432,
    pricePerUnit: 4.9,
    pricePerThousand: 175,
    unitType: 'per_sqm',
    cadSvgConfig: 'interlock-i-shape',
    imageUrl: '/images/catalog/interlock-i-shape.jpg',
    description:
      'The I-profile physically interlocks adjacent units to distribute wheel loads uniformly across the bedding course without shifting. Offered in 6 cm and 8 cm thicknesses for heavy-load durability and fast installation.',
    descriptionAr:
      'شكل حرف I بيتشابك مع بعضه، فيوزّع الحمل على الأرض وما بيفكش، وسمكه 6 / 8 سم بيدي تحمّل للأحمال العالية مع تركيب سهل.',
    applications:
      'Driveways, garages, and vehicular roads · Compound walkways and pedestrian promenades',
    applicationsAr:
      'بيتستخدم في المداخل والجراجات والطرق اللي عليها عربيات، وينفع في الممرات والمشايات في الكومباوندات.',
    technicalSpecs:
      'Catalog No: 11 / 16 | Sizes: 16.5*20 cm | Thickness: 6 / 8 cm | Strength: 250 kg/cm² | Absorption 24h: Less than 5% | Area Weight: 135 / 175 kg/m² | Units / m²: 36 | Stone Size Ref: 280 mm | Colors: Multi-color available | Standard: BS 6717-1993 / ASTM C936',
    seoTitle: 'إنترلوك حرف I سُمك 6 و 8 سم | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'بلاط إنترلوك حرف I مقاس 16.5×20 سم بسمك 6 و 8 سم ومقاومة 250 كجم/سم² مطابق لمواصفة BS 6717-1993 و ASTM C936 للطرق والجراجات.',
    stockStatus: 'In Stock',
    sortOrder: 11,
    isFeatured: true,
  },
  {
    catalogNumber: '12 / 16',
    slug: 'interlock-rectangle',
    name: 'Interlock Rectangle (10 × 20 cm)',
    nameAr: 'إنترلوك مستطيل (10×20 سم)',
    shortName: 'Interlock Rectangle',
    shortNameAr: 'إنترلوك مستطيل',
    category: 'Interlock Paver',
    productCategory: 'interlock',
    dimensionsMm: '100 × 200 × 60/80 mm',
    dimensionsCm: '10*20 cm (6/8 cm)',
    compressiveStrengthMpa: 24.5,
    strengthLabel: '250 kg/cm²',
    weightKg: 2.7,
    weightLabel: '135 / 175 kg/m²',
    piecesPerSqm: 50,
    unitsPerPallet: 500,
    pricePerUnit: 3.5,
    pricePerThousand: 175,
    unitType: 'per_sqm',
    cadSvgConfig: 'interlock-rectangle',
    imageUrl: '/images/catalog/interlock-rectangle.jpg',
    description:
      'Clean rectangular geometry ensures structured, effortless laying patterns in any space. At 50 units per m², paving speed increases and overall bedding cost drops.',
    descriptionAr:
      'شكله المستطيل بيدي رصّة منظمة وسهلة في أي مساحة، والوحدات 50 في المتر المربع بتخلي التركيب أسرع وتكلفة الفرش أقل.',
    applications:
      'Courtyards, pedestrian walkways, and sidewalks · Geometric patterned landscapes and decorative borders',
    applicationsAr:
      'بيتستخدم في الأفنية والمشايات والأرصفة اللي مش عليها عربيات، وينفع في تشطيب المساحات اللي بيتعمل فيها رسومات ونقشات.',
    technicalSpecs:
      'Catalog No: 12 / 16 | Sizes: 10*20 cm | Thickness: 6 / 8 cm | Strength: 250 kg/cm² | Absorption 24h: Less than 5% | Area Weight: 135 / 175 kg/m² | Units / m²: 50 | Stone Area: 200 mm | Colors: Multi-color available | Standard: BS 6717-1993 / ASTM C936',
    seoTitle: 'إنترلوك مستطيل 10×20 سم | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'إنترلوك مستطيل مقاس 10×20 سم بسمك 6 و 8 سم (50 وحدة/م²) ومقاومة 250 كجم/سم² متاح بألوان متعددة للمشايات والأرصفة.',
    stockStatus: 'In Stock',
    sortOrder: 12,
    isFeatured: false,
  },
  {
    catalogNumber: '13 / 16',
    slug: 'interlock-hexa',
    name: 'Interlock Hexa (23 × 20 cm)',
    nameAr: 'إنترلوك سداسي (23×20 سم)',
    shortName: 'Interlock Hexa',
    shortNameAr: 'إنترلوك سداسي',
    category: 'Interlock Paver',
    productCategory: 'interlock',
    dimensionsMm: '230 × 200 × 60/80 mm',
    dimensionsCm: '23*20 cm (6/8 cm)',
    compressiveStrengthMpa: 24.5,
    strengthLabel: '250 kg/cm²',
    weightKg: 4.65,
    weightLabel: '135 / 175 kg/m²',
    piecesPerSqm: 29,
    unitsPerPallet: 348,
    pricePerUnit: 6.2,
    pricePerThousand: 180,
    unitType: 'per_sqm',
    cadSvgConfig: 'interlock-hexa',
    imageUrl: '/images/catalog/interlock-hexa.jpg',
    description:
      'Hexagonal geometry fills curved paths and circular plazas smoothly with minimal cutting waste. Covering 1 m² in just 29 interlocking pieces yields seamless architectural alignment at speed.',
    descriptionAr:
      'الشكل السداسي بيملا المساحات المنحنية من غير قطع كتير، و29 وحدة في المتر المربع بتدي شكل متكامل بسرعة في التركيب.',
    applications:
      'Gardens, decorative paths, and landscape plazas · Curved villa entrances and resort walkways',
    applicationsAr:
      'بيتستخدم في الجناين والممرات والمساحات اللي بيتعمل فيها شكل جمالي، وينفع في مداخل الفيلات والمساحات اللي فيها خطوط منحنية.',
    technicalSpecs:
      'Catalog No: 13 / 16 | Sizes: 23*20 cm | Thickness: 6 / 8 cm | Strength: 250 kg/cm² | Absorption 24h: Less than 5% | Area Weight: 135 / 175 kg/m² | Units / m²: 29 | Stone Area: 346 mm | Colors: Multi-color available | Standard: BS 6717-1993 / ASTM C936',
    seoTitle: 'إنترلوك سداسي 23×20 سم | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'بلاط إنترلوك سداسي مقاس 23×20 سم بسمك 6 و 8 سم ومقاومة 250 كجم/سم² (29 وحدة/م²) لتنسيق الحدائق ومداخل الفيلات.',
    stockStatus: 'In Stock',
    sortOrder: 13,
    isFeatured: false,
  },

  // ── 14–16: Concrete Curbstones ──────────────────────────────────────────
  {
    catalogNumber: '14 / 16',
    slug: 'curbstone-small',
    name: 'Small Curbs / Garden (50 × 10 × 30 cm)',
    nameAr: 'بردورة رصيف صغيرة (جناين)',
    shortName: 'Small Curbs',
    shortNameAr: 'بردورة صغيرة (جناين)',
    category: 'Curbstone',
    productCategory: 'curbstone',
    dimensionsMm: '500 × 100 × 300 mm',
    dimensionsCm: '50*10*30 cm',
    compressiveStrengthMpa: 0,
    strengthLabel: 'BS EN 1340-2003 / ASTM C93',
    weightKg: 20,
    weightLabel: '20 kg',
    piecesPerSqm: 2,
    unitsPerPallet: 48,
    pricePerUnit: 42,
    pricePerThousand: 42000,
    unitType: 'per_piece',
    cadSvgConfig: 'curbstone-small-50',
    imageUrl: '/images/catalog/curbstone-small.jpg',
    description:
      'At 20 kg per unit and 2 units per linear meter, garden curbstones install swiftly in straight runs and protect paver edges against lateral shifting and chipping over time.',
    descriptionAr:
      'وزنها 20 kg ووحدتين في المتر الطولي، فالتركيب بيبقى سريع ومستقيم، وبتحمي حواف الرصف من التفتيت مع الوقت.',
    applications:
      'Garden borders, footpaths, and landscape walkways · Separation edging between planting beds and paved interlock',
    applicationsAr:
      'بتتستخدم في تحديد حواف الجناين والمشايات والممرات، وبتتحط بين الزراعة والرصف لحفظ الحدود.',
    technicalSpecs:
      'Catalog No: 14 / 16 | Sizes: 50*10*30 cm | Unit Length: 50 cm | Weight: 20 kg | Units / m.l: 2 | Standard: BS EN 1340-2003 / ASTM C93',
    seoTitle: 'بردورة رصيف صغيرة (جناين) 50×10×30 سم | شركة مراسي',
    seoDescription:
      'بردورة رصيف صغيرة للحدائق والمشايات مقاس 50×10×30 سم بوزن 20 كجم (وحدتين/م.ط) مطابقة لمواصفة BS EN 1340-2003 و ASTM C93.',
    stockStatus: 'In Stock',
    sortOrder: 14,
    isFeatured: false,
  },
  {
    catalogNumber: '15 / 16',
    slug: 'curbstone-medium',
    name: 'Medium Curbs (50 × 30 × 15/12 cm)',
    nameAr: 'بردورة رصيف متوسطة (50×30×15/12 سم)',
    shortName: 'Medium Curbs',
    shortNameAr: 'بردورة رصيف متوسطة',
    category: 'Curbstone',
    productCategory: 'curbstone',
    dimensionsMm: '500 × 300 × 150/120 mm',
    dimensionsCm: '50*30*15/12 cm',
    compressiveStrengthMpa: 0,
    strengthLabel: 'BS EN 1340-2003 / ASTM C93',
    weightKg: 45,
    weightLabel: '45 kg',
    piecesPerSqm: 2,
    unitsPerPallet: 32,
    pricePerUnit: 68,
    pricePerThousand: 68000,
    unitType: 'per_piece',
    cadSvgConfig: 'curbstone-medium-50',
    imageUrl: '/images/catalog/curbstone-medium.jpg',
    description:
      'Heavy 45 kg mass holds firmly under vehicular traffic vibration while its tapered profile accurately defines finished sidewalk elevation levels.',
    descriptionAr:
      'وزنها 45 kg بيديها ثبات في مكانها مع حركة العربيات، وشكلها المتدرّج بيحدد منسوب الرصف بدقة.',
    applications:
      'Sidewalks, traffic medians, and main compound entrances · Grade separation between vehicle lanes and pedestrian zones',
    applicationsAr:
      'بتتستخدم في الأرصفة والجزر والمداخل الرئيسية للكومباوندات، وبتفصل بين الطريق ومنطقة المشاة أو الجراج.',
    technicalSpecs:
      'Catalog No: 15 / 16 | Sizes: 50*30*15/12 cm | Unit Length: 50 cm | Weight: 45 kg | Units / m.l: 2 | Standard: BS EN 1340-2003 / ASTM C93',
    seoTitle: 'بردورة رصيف متوسطة 50×30×15/12 سم | شركة مراسي',
    seoDescription:
      'بردورة رصيف متوسطة مقاس 50×30×15/12 سم بوزن 45 كجم مطابقة لمواصفة BS EN 1340-2003 للأرصفة والجزر ومداخل الكومباوندات.',
    stockStatus: 'In Stock',
    sortOrder: 15,
    isFeatured: true,
  },
  {
    catalogNumber: '16 / 16',
    slug: 'curbstone-large',
    name: 'Large Curbs / Heavy (50 × 30 × 30/25 cm)',
    nameAr: 'بردورة رصيف كبيرة (عجالي)',
    shortName: 'Large Curbs',
    shortNameAr: 'بردورة كبيرة (عجالي)',
    category: 'Curbstone',
    productCategory: 'curbstone',
    dimensionsMm: '500 × 300 × 300/250 mm',
    dimensionsCm: '50*30*30/25 cm',
    compressiveStrengthMpa: 0,
    strengthLabel: 'BS EN 1340-2003 / ASTM C93',
    weightKg: 95,
    weightLabel: '95 kg',
    piecesPerSqm: 2,
    unitsPerPallet: 18,
    pricePerUnit: 115,
    pricePerThousand: 115000,
    unitType: 'per_piece',
    cadSvgConfig: 'curbstone-large-50',
    imageUrl: '/images/catalog/curbstone-large.jpg',
    description:
      'Engineered at 95 kg per block to resist heavy highway loads and wheel abrasion. Its heavy-duty splayed profile locks pavement edges firmly against horizontal slip.',
    descriptionAr:
      'وزنها 95 kg بيديها مقاومة للأحمال والاحتكاك في الطرق الكبيرة، وشكلها العجالي بيمسك الرصف ويمنع زحلقه.',
    applications:
      'Major highways and heavy-duty vehicle entrances · Heavy truck loading aprons and high-impact road kerbs',
    applicationsAr:
      'بتتستخدم في الطرق الرئيسية والمداخل اللي عليها أحمال تقيلة، وبتتحط في الأرصفة اللي بتستحمل احتكاك ومناطق تحميل.',
    technicalSpecs:
      'Catalog No: 16 / 16 | Sizes: 50*30*30/25 cm | Unit Length: 50 cm | Weight: 95 kg | Units / m.l: 2 | Standard: BS EN 1340-2003 / ASTM C93',
    seoTitle: 'بردورة رصيف كبيرة عجالي 50×30×30/25 سم | شركة مراسي',
    seoDescription:
      'بردورة رصيف كبيرة عجالي مقاس 50×30×30/25 سم بوزن 95 كجم للطرق الرئيسية ومناطق التحميل مطابقة لـ BS EN 1340-2003.',
    stockStatus: 'In Stock',
    sortOrder: 16,
    isFeatured: false,
  },
];

export function seedItemToProductItem(item: OfficialCatalogSeedItem, idx: number): ProductItem {
  return {
    id: item.slug,
    dbId: idx + 1,
    category: item.productCategory,
    rawCategory: item.category,
    catalogNumber: item.catalogNumber,
    name: { ar: item.nameAr, en: item.name },
    shortName: { ar: item.shortNameAr, en: item.shortName },
    dimensionsCm: item.dimensionsCm,
    priceLabel: { ar: '', en: '' },
    unitPriceEgp: 0,
    pricePerThousand: 0,
    priceUnit: item.unitType,
    unitsPerSqm: item.piecesPerSqm,
    unitsPerPallet: item.unitsPerPallet,
    weightKg: item.weightKg,
    strengthMpa: item.compressiveStrengthMpa,
    image: item.imageUrl,
    description: { ar: item.descriptionAr, en: item.description },
    applications: { ar: item.applicationsAr, en: item.applications },
    technicalSpecs: item.technicalSpecs,
    seoTitle: item.seoTitle,
    seoDescription: item.seoDescription,
    stockStatus: item.stockStatus,
    isFeatured: item.isFeatured,
    isPublished: true,
  };
}

const SPEC_KEY_MAP: Record<string, { ar: string; en: string; ltr?: boolean }> = {
  'catalog no': { ar: 'رقم الكتالوج', en: 'Catalog No.', ltr: true },
  sizes: { ar: 'المقاسات', en: 'Sizes', ltr: true },
  size: { ar: 'المقاس', en: 'Size', ltr: true },
  thickness: { ar: 'سمك الوحدة', en: 'Unit Thickness', ltr: true },
  'shell thickness': { ar: 'سمك جدار الوحدة', en: 'Shell Thickness', ltr: false },
  'avg density': { ar: 'متوسط الكثافة', en: 'Avg Density', ltr: true },
  strength: { ar: 'مقاومة الضغط', en: 'Compressive Strength', ltr: true },
  'absorption 24h': { ar: 'نسبة الامتصاص (24 ساعة)', en: 'Absorption 24h', ltr: false },
  weight: { ar: 'الوزن', en: 'Unit Weight', ltr: true },
  'area weight': { ar: 'الوزن لكل م²', en: 'Weight / m²', ltr: true },
  'units / m²': { ar: 'عدد الوحدات / م²', en: 'Units / m²', ltr: true },
  'units / m.l': { ar: 'عدد الوحدات / م.ط', en: 'Units / Linear Meter', ltr: true },
  'unit length': { ar: 'طول الوحدة', en: 'Unit Length', ltr: true },
  'stone area': { ar: 'مساحة الحجر', en: 'Stone Area', ltr: true },
  'stone size ref': { ar: 'مساحة الحجر', en: 'Stone Size Ref', ltr: true },
  'fire resistance': { ar: 'معامل مقاومة الحريق', en: 'Fire Resistance', ltr: true },
  colors: { ar: 'الألوان المتاحة', en: 'Available Colors', ltr: false },
  standard: { ar: 'المواصفة القياسية', en: 'Standard Specification', ltr: true },
};

export interface ParsedSpecPair {
  key: string;
  labelAr: string;
  labelEn: string;
  value: string;
  ltr: boolean;
}

export function parseTechnicalSpecs(raw?: string): {
  pairs: ParsedSpecPair[];
  notes: string[];
} {
  const pairs: ParsedSpecPair[] = [];
  const notes: string[] = [];
  if (!raw) return { pairs, notes };

  const tokens = raw
    .split(/\r?\n|\|/)
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    const colonIdx = token.indexOf(':');
    if (colonIdx > 0 && colonIdx < 32) {
      const rawKey = token.slice(0, colonIdx).trim();
      const value = token.slice(colonIdx + 1).trim();
      const meta = SPEC_KEY_MAP[rawKey.toLowerCase()];
      if (meta && value) {
        pairs.push({
          key: rawKey.toLowerCase(),
          labelAr: meta.ar,
          labelEn: meta.en,
          value,
          ltr: meta.ltr ?? false,
        });
        continue;
      }
    }
    notes.push(token);
  }

  return { pairs, notes };
}
