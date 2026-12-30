import type {
  Language,
  ProductItem,
  ProjectItem,
  QualityStandard,
  SectionId,
} from '../types/marassi';

const heroBrickFactoryImg = '/images/hero-brick-factory.jpg';
const solidCementBricksImg = '/images/solid-cement-bricks.jpg';
const hollowConcreteBlocksImg = '/images/hollow-concrete-blocks.jpg';
const interlockPaversImg = '/images/interlock-pavers.jpg';
const concreteCurbstonesImg = '/images/concrete-curbstones.jpg';

export const BRAND_LOGO_URL = '/images/brand-logo.webp';

export const HERO_IMAGE = heroBrickFactoryImg;

export const SECTIONS: Array<{ id: SectionId; indexLabel: string; label: { ar: string; en: string } }> = [
  { id: 'hero', indexLabel: '01', label: { ar: 'الرئيسية', en: 'Overview' } },
  { id: 'about', indexLabel: '02', label: { ar: 'عن المصنع', en: 'About company' } },
  { id: 'catalog', indexLabel: '03', label: { ar: 'المنتجات', en: 'Products' } },
  { id: 'calculator', indexLabel: '04', label: { ar: 'حاسبة الكميات', en: 'Calculator' } },
  { id: 'projects', indexLabel: '05', label: { ar: 'المشاريع', en: 'Projects' } },
  { id: 'quality', indexLabel: '06', label: { ar: 'الجودة والمواصفات', en: 'Quality & Specs' } },
  { id: 'contacts', indexLabel: '07', label: { ar: 'تواصل معنا', en: 'Contacts' } },
];

export const PRODUCTS: ProductItem[] = [
  {
    id: 'solid-standard',
    category: 'brick',
    name: {
      ar: 'الطوب الإسمنتي الآلي (25 × 12 × 6 سم)',
      en: 'Automated Cement Bricks (25 × 12 × 6 cm)',
    },
    shortName: {
      ar: 'الطوب الإسمنتي الآلي 25×12×6',
      en: 'Automated Brick 25×12×6',
    },
    dimensionsCm: '25 × 12 × 6 cm',
    priceLabel: {
      ar: '',
      en: '',
    },
    unitPriceEgp: 0,
    priceUnit: 'per_1000',
    unitsPerSqm: 56,
    unitsPerPallet: 1000,
    weightKg: 3.1,
    strengthMpa: 12,
    image: solidCementBricksImg,
    description: {
      ar: 'نقدم لكم الطوب الإسمنتي الآلي المصنّع بأحدث الماكينات الأوتوماتيكية، والذي يتميز بالدقة العالية في الأبعاد والمتانة الفائقة والمقاومة العالية للضغط، مع مخزون ضخم جاهز للتسليم في أسرع وقت.',
      en: 'Automated cement bricks manufactured with the latest automatic machines, featuring high precision dimensions, superior durability, high compression resistance, and consistent quality with large stock ready for delivery.',
    },
    applications: {
      ar: 'المشاريع السكنية · المشاريع التجارية · المستودعات والمخازن · المشاريع الكبرى',
      en: 'Residential Projects · Commercial Projects · Warehouses & Storage · Major Projects',
    },
    technicalSpecs:
      'Main Size: 25 × 12 × 6 cm (250 × 120 × 60 mm) | Precise & consistent dimensions | High compression resistance | Standards compliant & consistent quality | Large stock ready for delivery',
    stockStatus: 'In Stock',
  },
  {
    id: 'solid-heavy',
    category: 'brick',
    name: {
      ar: 'طوب أسمنتي مصمت فائق الإجهاد',
      en: 'Heavy-Duty Solid Brick (18 MPa)',
    },
    shortName: {
      ar: 'طوب مصمت فائق الإجهاد',
      en: 'Heavy Solid 18 MPa',
    },
    dimensionsCm: '25 × 12 × 6 cm',
    priceLabel: {
      ar: '',
      en: '',
    },
    unitPriceEgp: 0,
    priceUnit: 'per_1000',
    unitsPerSqm: 56,
    unitsPerPallet: 1000,
    weightKg: 3.4,
    strengthMpa: 18,
    image: solidCementBricksImg,
    description: {
      ar: 'تركيبة خرسانية مدعمة بركام البازلت والجرانيت لتحمل الأحمال الإنشائية القصوى ومقاومة الأملاح والرطوبة الساحلية.',
      en: 'Basalt-reinforced concrete mix formulated for extreme structural loads and superior coastal salt-resistance.',
    },
    applications: {
      ar: 'الأبراج السكنية · المنشآت الصناعية · غرف التفتيش',
      en: 'High-Rise Cores · Industrial Plants · Infrastructure',
    },
  },
  {
    id: 'solid-double',
    category: 'brick',
    name: {
      ar: 'طوب أسمنتي مصمت دوبل',
      en: 'Double-Height Solid Brick',
    },
    shortName: {
      ar: 'طوب مصمت دوبل 12 سم',
      en: 'Double Solid 25×12×12',
    },
    dimensionsCm: '25 × 12 × 12 cm',
    priceLabel: {
      ar: '',
      en: '',
    },
    unitPriceEgp: 0,
    priceUnit: 'per_1000',
    unitsPerSqm: 28,
    unitsPerPallet: 500,
    weightKg: 6.1,
    strengthMpa: 15,
    image: solidCementBricksImg,
    description: {
      ar: 'يوفر حتى 35% من استهلاك المونة وساعات البناء في الموقع مع ثبات هندسي ومقاسات دقيقة بالليزر.',
      en: 'Cuts mortar consumption and masonry labor time by up to 35% while maintaining laser-accurate dimensional tolerances.',
    },
    applications: {
      ar: 'الأسوار الخارجية · المباني السريعة · البدرومات',
      en: 'Perimeter Walls · Rapid Masonry · Basements',
    },
  },
  {
    id: 'hollow-20',
    category: 'block',
    name: {
      ar: 'بلوك أسمنتي مفرغ إنشائي 20 سم',
      en: 'Structural Hollow Block 20 cm',
    },
    shortName: {
      ar: 'بلوك مفرغ 40×20×20',
      en: 'Hollow Block 40×20×20',
    },
    dimensionsCm: '40 × 20 × 20 cm',
    priceLabel: {
      ar: '',
      en: '',
    },
    unitPriceEgp: 0,
    priceUnit: 'per_1000',
    unitsPerSqm: 12.5,
    unitsPerPallet: 120,
    weightKg: 17.5,
    strengthMpa: 7.5,
    image: hollowConcreteBlocksImg,
    description: {
      ar: 'بلوك خرساني مفرغ بثلاث فتحات للعزل الحراري وتقليل الأحمال الميتة على الهياكل الخرسانية.',
      en: 'Three-core structural hollow concrete block optimizing thermal insulation while reducing dead structural loads.',
    },
    applications: {
      ar: 'الواجهات الخارجية · الأسوار · المنشآت التجارية',
      en: 'Exterior Envelopes · Commercial Shells · Boundary Walls',
    },
  },
  {
    id: 'hollow-12',
    category: 'block',
    name: {
      ar: 'بلوك أسمنتي مفرغ قواطيع 12 سم',
      en: 'Partition Hollow Block 12 cm',
    },
    shortName: {
      ar: 'بلوك قواطيع 40×12×20',
      en: 'Partition Block 40×12×20',
    },
    dimensionsCm: '40 × 12 × 20 cm',
    priceLabel: {
      ar: '',
      en: '',
    },
    unitPriceEgp: 0,
    priceUnit: 'per_1000',
    unitsPerSqm: 12.5,
    unitsPerPallet: 180,
    weightKg: 11.2,
    strengthMpa: 6.0,
    image: hollowConcreteBlocksImg,
    description: {
      ar: 'خيار اقتصادي فائق الدقة للقواطيع الداخلية بسطح ناعم يقلل سماكة المحارة والتشطيبات.',
      en: 'Precision-molded interior partition block with uniform face texture that minimizes plaster thickness.',
    },
    applications: {
      ar: 'القواطيع الداخلية · الفنادق · الوحدات الإدارية',
      en: 'Interior Partitions · Hospitality · Office Towers',
    },
  },
  {
    id: 'thermal-block',
    category: 'block',
    name: {
      ar: 'بلوك خرساني عازل للحرارة والصوت',
      en: 'Insulated Thermal Concrete Block',
    },
    shortName: {
      ar: 'بلوك عازل حراري 20 سم',
      en: 'Thermal Block 40×20×20',
    },
    dimensionsCm: '40 × 20 × 20 cm',
    priceLabel: {
      ar: '',
      en: '',
    },
    unitPriceEgp: 0,
    priceUnit: 'per_1000',
    unitsPerSqm: 12.5,
    unitsPerPallet: 120,
    weightKg: 15.0,
    strengthMpa: 7.0,
    image: hollowConcreteBlocksImg,
    description: {
      ar: 'مزود بحشو فوم عازل مدمج يخفض انتقال الحرارة بنسبة تتجاوز 45% في القرى السياحية بالساحل الشمالي.',
      en: 'Integrated high-density insulation core reducing thermal transfer by over 45% in coastal resort developments.',
    },
    applications: {
      ar: 'الفيلات الساحلية · المباني الخضراء · المنتجعات',
      en: 'Coastal Villas · Green Buildings · Resort Suites',
    },
  },
  {
    id: 'interlock-i-6',
    category: 'interlock',
    name: {
      ar: 'إنترلوك حرف I سُمك 6 سم',
      en: 'I-Shape Interlock Paver 6 cm',
    },
    shortName: {
      ar: 'إنترلوك I سُمك 6 سم',
      en: 'I-Shape Interlock 6cm',
    },
    dimensionsCm: '20 × 16.5 × 6 cm',
    priceLabel: {
      ar: '',
      en: '',
    },
    unitPriceEgp: 0,
    priceUnit: 'per_sqm',
    unitsPerSqm: 35,
    unitsPerPallet: 420,
    weightKg: 3.6,
    strengthMpa: 40,
    image: interlockPaversImg,
    description: {
      ar: 'بلاط إنترلوك متداخل مقاوم للاحتكاك بألوان رمادي وأحمر طوبي وأسود ثابتة بالأكاسيد الألمانية.',
      en: 'High-abrasion interlocking pavers pigmented with UV-stable German iron oxides in charcoal, crimson, and natural grey.',
    },
    applications: {
      ar: 'المشايات · الساحات · مواقف السيارات الخفيفة',
      en: 'Walkways · Plazas · Light Vehicle Parking',
    },
  },
  {
    id: 'interlock-uni-8',
    category: 'interlock',
    name: {
      ar: 'إنترلوك يوني للخدمة الشاقة 8 سم',
      en: 'Uni-Paver Heavy Duty 8 cm',
    },
    shortName: {
      ar: 'إنترلوك يوني 8 سم',
      en: 'Uni-Paver Heavy 8cm',
    },
    dimensionsCm: '22.5 × 11.25 × 8 cm',
    priceLabel: {
      ar: '',
      en: '',
    },
    unitPriceEgp: 0,
    priceUnit: 'per_sqm',
    unitsPerSqm: 40,
    unitsPerPallet: 360,
    weightKg: 4.5,
    strengthMpa: 45,
    image: interlockPaversImg,
    description: {
      ar: 'مصمم خصيصاً لأحمال الشاحنات الثقيلة، الساحات اللوجستية، ومحاور الطرق الرئيسية بإجهاد كسر 45 ميجاباسكال.',
      en: 'Engineered for heavy axle loads, container yards, and logistics corridors with 45 MPa compressive strength.',
    },
    applications: {
      ar: 'المناطق اللوجستية · الموانئ · طرق الشاحنات',
      en: 'Logistics Yards · Ports · Heavy Truck Roads',
    },
  },
  {
    id: 'interlock-holland',
    category: 'interlock',
    name: {
      ar: 'إنترلوك هولاند مستطيل معماري',
      en: 'Holland Architectural Paver',
    },
    shortName: {
      ar: 'إنترلوك هولاند 6 سم',
      en: 'Holland Paver 20×10×6',
    },
    dimensionsCm: '20 × 10 × 6 cm',
    priceLabel: {
      ar: '',
      en: '',
    },
    unitPriceEgp: 0,
    priceUnit: 'per_sqm',
    unitsPerSqm: 50,
    unitsPerPallet: 500,
    weightKg: 2.7,
    strengthMpa: 38,
    image: interlockPaversImg,
    description: {
      ar: 'تصميم أوروبي كلاسيكي يسمح بتركيب أنماط هندسية متنوعة (عظم السمكة / شبكي) للمنتجعات والفيلات.',
      en: 'Classic rectangular architectural paver enabling herringbone and basketweave patterns for luxury resorts and villas.',
    },
    applications: {
      ar: 'القرى السياحية · الممرات الفندقية · الحدائق',
      en: 'Coastal Resorts · Hotel Promenades · Landscapes',
    },
  },
  {
    id: 'curbstone-road',
    category: 'curbstone',
    name: {
      ar: 'بلدورات طرق وحدائق خرسانية مسبقة الصب',
      en: 'Precast Highway & Garden Curbstones',
    },
    shortName: {
      ar: 'بلدورات طرق 50×30×15',
      en: 'Curbstone 50×30×15',
    },
    dimensionsCm: '50 × 30 × 15 cm',
    priceLabel: {
      ar: '',
      en: '',
    },
    unitPriceEgp: 0,
    priceUnit: 'per_piece',
    unitsPerSqm: 2,
    unitsPerPallet: 32,
    weightKg: 48.0,
    strengthMpa: 32,
    image: concreteCurbstonesImg,
    description: {
      ar: 'بلدورات طرق وحدائق بحواف مشطوفة بدقة عالية لمقاومة الصدمات وتحديد الأرصفة والجزر الوسطى.',
      en: 'Precision-chamfered concrete kerbs designed for impact resistance along highways, medians, and landscaped walkways.',
    },
    applications: {
      ar: 'الطرق الرئيسية · الأرصفة · الجزر الوسطى',
      en: 'Highways · Sidewalk Borders · Road Medians',
    },
  },
];

export const MANUFACTURING_PILLARS: Array<{
  num: string;
  title: { ar: string; en: string };
  detail: { ar: string; en: string };
}> = [
  {
    num: '01',
    title: {
      ar: 'التصنيع الآلي',
      en: 'Automated Manufacturing',
    },
    detail: {
      ar: '3 خطوط إنتاج أوتوماتيكية متطورة تضمن جودة ثابتة وإنتاجية عالية وتلبية الطلبات الكبيرة.',
      en: '3 advanced automated production lines ensure consistent quality, high productivity, and reliable fulfillment.',
    },
  },
  {
    num: '02',
    title: {
      ar: 'الجودة والمتانة',
      en: 'Quality & Durability',
    },
    detail: {
      ar: 'منتجات مصنعة من أجود الخامات لضمان أعلى درجات المتانة والصلابة ومقاومة الضغط.',
      en: 'Products made from the finest materials to ensure the highest levels of durability, strength, and compression resistance.',
    },
  },
  {
    num: '03',
    title: {
      ar: 'دقة الأبعاد',
      en: 'Dimensional Precision',
    },
    detail: {
      ar: 'أبعاد متناسقة في كل طوبة تسهّل عملية البناء وتوفر الوقت والجهد وتقلل الفاقد.',
      en: 'Consistent dimensions in every brick simplify construction, save time and effort, and reduce mortar waste.',
    },
  },
  {
    num: '04',
    title: {
      ar: 'أسطول مرسيدس للتوصيل',
      en: 'Modern Mercedes Fleet Logistics',
    },
    detail: {
      ar: 'شاحنات مرسيدس مجهزة للتوصيل السريع والآمن لجميع المحافظات مع الالتزام التام بالمواعيد.',
      en: 'Mercedes trucks equipped for safe, on-time loading and fast delivery across all governorates.',
    },
  },
];

export const APPLICATION_SECTORS: Array<{
  id: string;
  title: { ar: string; en: string };
  detail: { ar: string; en: string };
}> = [
  {
    id: 'residential',
    title: { ar: 'المشاريع السكنية', en: 'Residential Projects' },
    detail: {
      ar: 'فلل، عمائر سكنية، مجمعات سكنية',
      en: 'Villas, residential buildings, housing complexes',
    },
  },
  {
    id: 'commercial',
    title: { ar: 'المشاريع التجارية', en: 'Commercial Projects' },
    detail: {
      ar: 'مراكز تجارية، مكاتب، محلات',
      en: 'Shopping centers, offices, stores',
    },
  },
  {
    id: 'warehouses',
    title: { ar: 'المستودعات والمخازن', en: 'Warehouses & Storage' },
    detail: {
      ar: 'مستودعات صناعية، مخازن لوجستية',
      en: 'Industrial warehouses, logistics storage',
    },
  },
  {
    id: 'major',
    title: { ar: 'المشاريع الكبرى', en: 'Major Projects' },
    detail: {
      ar: 'مشاريع حكومية، تطوير عقاري',
      en: 'Government projects, real estate development',
    },
  },
];

export const PROJECTS: ProjectItem[] = [
  {
    id: 'north-coast-promenade',
    title: {
      ar: 'ممشى وطرق منتجعات الساحل الشمالي',
      en: 'North Coast Resort Promenades',
    },
    location: {
      ar: 'سيدي عبد الرحمن · الساحل الشمالي',
      en: 'Sidi Abdel Rahman · North Coast',
    },
    year: '2025',
    metricValue: '42,000',
    metricUnit: { ar: 'م² إنترلوك وبلدورات', en: 'm² Interlock & Kerbs' },
    productUsed: {
      ar: 'إنترلوك هولاند + بلدورات طرق',
      en: 'Holland Pavers + Highway Curbstones',
    },
    summary: {
      ar: 'توريد متكامل لأرصفة ومشايات الشاطئ بخلطات مقاومة للملوحة والبرودة الساحلية.',
      en: 'Full supply of salt-resistant colored pavers and chamfered kerbs for coastal beachfront avenues.',
    },
    image: interlockPaversImg,
  },
  {
    id: 'alamein-towers',
    title: {
      ar: 'أبراج ومجمعات العلمين الجديدة',
      en: 'New Alamein Residential District',
    },
    location: {
      ar: 'العلمين الجديدة · مرسى مطروح',
      en: 'New Alamein · Matrouh',
    },
    year: '2025',
    metricValue: '1.8M',
    metricUnit: { ar: 'طوبة مصمتة وبلوك عازل', en: 'Solid Bricks & Thermal Blocks' },
    productUsed: {
      ar: 'طوب مصمت 18 MPa + بلوك عازل 20',
      en: 'Heavy Solid 18 MPa + Thermal Block 20',
    },
    summary: {
      ar: 'التزام تام بجدول توريد يومي بمعدل 45 ألف وحدة يومياً دون تأخير طوال مدة المشروع.',
      en: 'Continuous 45,000-unit daily dispatch meeting strict high-rise masonry schedules.',
    },
    image: hollowConcreteBlocksImg,
  },
  {
    id: 'logistics-hub',
    title: {
      ar: 'ساحات التحميل بالمنطقة الصناعية',
      en: 'Borg El Arab Logistics Hub',
    },
    location: {
      ar: 'برج العرب الجديدة · الإسكندرية',
      en: 'New Borg El Arab · Alexandria',
    },
    year: '2024',
    metricValue: '65,000',
    metricUnit: { ar: 'م² إنترلوك يوني 8 سم', en: 'm² Heavy Uni-Paver 8cm' },
    productUsed: {
      ar: 'إنترلوك يوني 8 سم (45 MPa)',
      en: 'Uni-Paver 8cm (45 MPa)',
    },
    summary: {
      ar: 'رصف ساحات التريلات والرافعات الثقيلة ببلاط إنترلوك فائق الإجهاد مقاوم للزيوت والأحمال.',
      en: 'Heavy-axle container and forklift yard paving built to withstand 45 MPa continuous loads.',
    },
    image: concreteCurbstonesImg,
  },
];

export const QUALITY_STANDARDS: QualityStandard[] = [
  {
    id: 'ecp-203',
    code: 'ECP 203',
    title: {
      ar: 'مطابقة الكود المصري للخرسانة',
      en: 'Egyptian Code of Practice',
    },
    metric: '100% Tested',
    description: {
      ar: 'فحص دوري لكل تشغيلة إنتاجية للتحقق من الإجهاد الميكانيكي واستقرار الأبعاد.',
      en: 'Batch-by-batch lab testing verifying compressive load and dimensional accuracy.',
    },
  },
  {
    id: 'compression',
    code: 'ASTM C90',
    title: {
      ar: 'اختبار مقاومة الضغط الهيدروليكي',
      en: 'Compressive Strength Range',
    },
    metric: '12 – 45 MPa',
    description: {
      ar: 'من 12 ميجاباسكال للطوب الإنشائي وحتى 45 ميجاباسكال للإنترلوك الصناعي الثقيل.',
      en: 'Ranging from 12 MPa structural masonry bricks up to 45 MPa industrial heavy pavers.',
    },
  },
  {
    id: 'absorption',
    code: 'ISO 9001',
    title: {
      ar: 'انخفاض امتصاص الرطوبة والأملاح',
      en: 'Low Water Absorption',
    },
    metric: '< 6.0%',
    description: {
      ar: 'كثافة خرسانية فائقة تمنع التملح والتشقق في المناطق الساحلية الرطبة.',
      en: 'Dense concrete matrix engineered to resist efflorescence and coastal salt scaling.',
    },
  },
  {
    id: 'tolerance',
    code: 'EN 1338',
    title: {
      ar: 'دقة الأبعاد الهندسية بالليزر',
      en: 'Dimensional Precision',
    },
    metric: '± 1.5 mm',
    description: {
      ar: 'قوالب ألمانية مقواة تضمن استقامة المداميك وتقليل استهلاك المونة الأسمنتية.',
      en: 'Hardened steel molds ensuring crisp edges, plumb courses, and lower mortar waste.',
    },
  },
];

export const CONTACT_DETAILS = {
  phoneDisplay: '+20 100 670 6626',
  phoneHref: 'tel:+201006706626',
  secondaryPhoneDisplay: '+20 112 200 0839',
  secondaryPhoneHref: 'tel:+201122000839',
  whatsappNumber: '+201006706626',
  email: 'marassibrickegypt@gmail.com',
  address: {
    ar: 'المنطقة الصناعية، مدينة الصف',
    en: 'Industrial Area, El Saff City',
  },
  facebookUrl: 'https://www.facebook.com/profile.php?id=61583890972279',
  instagramUrl: 'https://www.instagram.com/marassibrick/',
};

export const UI_COPY: Record<
  Language,
  {
    navLinks: Array<{ id: SectionId; label: string }>;
    heroKickerTop: string;
    heroKickerSub: string;
    heroTitle: string;
    heroDiscountNote: string;
    heroCta: string;
    nextSlide: string;
    backToTop: string;
    aboutTag: string;
    aboutTitle: string;
    aboutBody: string;
    aboutKpis: Array<{ value: string; label: string }>;
    catalogToggleShow: string;
    catalogToggleHide: string;
    catalogStartingFrom: string;
    catalogDimensions: string;
    catalogStrength: string;
    catalogUnitsSqm: string;
    catalogPalletSize: string;
    catalogGetInTouch: string;
    catalogCalculateBtn: string;
    calcBgBigTop: string;
    calcBgBigSide: string;
    calcTag: string;
    calcTitle: string;
    calcSubtitle: string;
    calcProductLabel: string;
    calcModeArea: string;
    calcModeWall: string;
    calcAreaLabel: string;
    calcWallLength: string;
    calcWallHeight: string;
    calcWastageLabel: string;
    calcOutUnits: string;
    calcOutPallets: string;
    calcOutWeight: string;
    calcOutBudget: string;
    calcAttachQuote: string;
    calcReset: string;
    projectsTag: string;
    projectsTitle: string;
    projectsSubtitle: string;
    qualityTag: string;
    qualityTitle: string;
    qualitySubtitle: string;
    qualitySpecCode: string;
    qualitySpecProduct: string;
    qualitySpecDims: string;
    qualitySpecStrength: string;
    qualitySpecPallet: string;
    contactsKicker: string;
    contactsTitle: string;
    addressLabel: string;
    phoneLabel: string;
    emailLabel: string;
    formTitle: string;
    stepOf: string;
    namePlaceholder: string;
    nameLabel: string;
    phonePlaceholder: string;
    emailPlaceholder: string;
    notesPlaceholder: string;
    nextStepBtn: string;
    prevStepBtn: string;
    submitBtn: string;
    attachedQuoteBanner: string;
    clearQuoteDraft: string;
    successTitle: string;
    successBody: string;
    sendAnother: string;
    validationName: string;
    validationContact: string;
    socialFacebook: string;
    socialInstagram: string;
  }
> = {
  ar: {
    navLinks: [
      { id: 'about', label: 'من نحن' },
      { id: 'catalog', label: 'منتجاتنا' },
      { id: 'calculator', label: 'حاسبة الكميات' },
      { id: 'projects', label: 'مجالات التطبيق' },
      { id: 'contacts', label: 'تواصل معنا' },
    ],
    heroKickerTop: 'شريكك الموثوق في البناء',
    heroKickerSub: 'مراسي للطوب الإسمنتي الآلي\nالمنطقة الصناعية، مدينة الصف',
    heroTitle: 'طوبة فوق طوبة… بنبني الثقة',
    heroDiscountNote:
      'مراسي تقدم لك طوب إسمنتي آلي عالي الجودة، مصنّع بأحدث التقنيات لضمان المتانة والدقة في كل مشروع.',
    heroCta: 'استكشف المنتجات',
    nextSlide: 'التالي',
    backToTop: 'للأعلى',
    aboutTag: 'تعرف علينا',
    aboutTitle: 'شريكك الموثوق في صناعة الطوب الإسمنتي الآلي',
    aboutBody:
      'شركة مراسي هي إحدى الشركات الرائدة في صناعة الطوب الإسمنتي الآلي. مع خبرة تمتد لأكثر من 10 سنين، أصبحنا الشريك الموثوق للمقاولين والمطورين في مختلف أنحاء الجمهورية.',
    aboutKpis: [
      { value: '3', label: 'خطوط إنتاج' },
      { value: '+99', label: 'مشروع تم إنجازه' },
      { value: '+10', label: 'سنين خبرة' },
    ],
    catalogToggleShow: 'عرض جميع المنتجات',
    catalogToggleHide: 'إخفاء القائمة',
    catalogStartingFrom: 'اطلب عرض سعر',
    catalogDimensions: 'الأبعاد الهندسية',
    catalogStrength: 'إجهاد الكسر',
    catalogUnitsSqm: 'وحدة / م²',
    catalogPalletSize: 'وحدة / باليتة',
    catalogGetInTouch: 'اطلب عرض سعر',
    catalogCalculateBtn: 'احسب الكمية لهذا المنتج',
    calcBgBigTop: 'حاسبة',
    calcBgBigSide: 'الكميات',
    calcTag: 'أداة الحساب الهندسي',
    calcTitle: 'احسب احتياج مشروعك بدقة',
    calcSubtitle:
      'اختر نوع الطوب أو الإنترلوك وأدخل المساحة أو أبعاد الحائط لحساب إجمالي الوحدات وعدد الباليتات والوزن التقديري فوراً.',
    calcProductLabel: 'نوع المنتج الأسمنتي',
    calcModeArea: 'المساحة بالمتر المربع (م²)',
    calcModeWall: 'أبعاد الحائط (طول × ارتفاع)',
    calcAreaLabel: 'المساحة المطلوبة (م²)',
    calcWallLength: 'طول الحائط (متر)',
    calcWallHeight: 'ارتفاع الحائط (متر)',
    calcWastageLabel: 'نسبة الهالك المسموحة',
    calcOutUnits: 'إجمالي الوحدات المطلوبة',
    calcOutPallets: 'عدد الباليتات',
    calcOutWeight: 'الوزن التقديري (طن)',
    calcOutBudget: 'التكلفة التقديرية',
    calcAttachQuote: 'إرسال الكمية لطلب عرض سعر',
    calcReset: 'إعادة ضبط',
    projectsTag: 'أين نخدم',
    projectsTitle: 'مجالات التطبيق والمشاريع المنجزة',
    projectsSubtitle:
      'منتجاتنا تخدم مختلف أنواع المشاريع الإنشائية: المشاريع السكنية والتجارية والمستودعات والمشاريع الكبرى.',
    qualityTag: 'الجودة والتوصيل واللوجستيات',
    qualityTitle: 'جودة ثابتة وأسطول نقل حديث لجميع المحافظات',
    qualitySubtitle:
      'منتجات مصنعة من أجود الخامات بمقاومة عالية للضغط وأبعاد متناسقة، مدعومة بأسطول شاحنات مرسيدس مجهزة للتوصيل السريع والآمن.',
    qualitySpecCode: 'المنتج',
    qualitySpecProduct: 'الأبعاد',
    qualitySpecDims: 'إجهاد الضغط',
    qualitySpecStrength: 'وحدة / م²',
    qualitySpecPallet: 'باليتة',
    contactsKicker: 'نحن هنا لخدمتك',
    contactsTitle: 'تواصل معنا',
    addressLabel: 'موقعنا',
    phoneLabel: 'الهاتف والواتساب',
    emailLabel: 'البريد الإلكتروني',
    formTitle: 'اطلب عرض سعر',
    stepOf: 'خطوة',
    namePlaceholder: 'أدخل اسمك أو اسم الشركة',
    nameLabel: 'الاسم الكامل / الشركة',
    phonePlaceholder: 'رقم الجوال (مثال: 01006706626)',
    emailPlaceholder: 'البريد الإلكتروني',
    notesPlaceholder: 'أضف تفاصيل المشروع أو موقع التوريد (اختياري)',
    nextStepBtn: 'الخطوة التالية',
    prevStepBtn: 'السابق',
    submitBtn: 'إرسال الطلب',
    attachedQuoteBanner: 'مرفق ملخص حاسبة الكميات',
    clearQuoteDraft: 'إلغاء الإرفاق',
    successTitle: 'تم استلام طلبك بنجاح',
    successBody: 'نسعد بتواصلكم معنا — سيتواصل معك فريق مبيعات شركة مراسي خلال ساعات قليلة لتأكيد الأسعار وموعد التوريد.',
    sendAnother: 'إرسال طلب جديد',
    validationName: 'يرجى إدخال الاسم أو اسم الشركة للمتابعة.',
    validationContact: 'يرجى إدخال رقم هاتف صحيح وبريد إلكتروني سليم.',
    socialFacebook: 'فيسبوك',
    socialInstagram: 'إنستغرام',
  },
  en: {
    navLinks: [
      { id: 'about', label: 'About' },
      { id: 'catalog', label: 'Products' },
      { id: 'calculator', label: 'Calculator' },
      { id: 'projects', label: 'Applications' },
      { id: 'contacts', label: 'Contact Us' },
    ],
    heroKickerTop: 'Your Trusted Building Partner',
    heroKickerSub: 'Marassi Automated Cement Bricks\nIndustrial Area, El Saff City',
    heroTitle: 'Brick by Brick… Building Trust',
    heroDiscountNote:
      'Marassi offers high-quality automated cement bricks, manufactured with the latest technology to ensure durability and precision in every project.',
    heroCta: 'Explore Products',
    nextSlide: 'Next',
    backToTop: 'Top',
    aboutTag: 'Get to Know Us',
    aboutTitle: 'Your Trusted Partner in Automated Cement Bricks',
    aboutBody:
      'Marassi is a leading company in automated cement brick manufacturing. With over 10 years of experience, we have become the trusted partner for contractors and developers across the country.',
    aboutKpis: [
      { value: '3', label: 'Production Lines' },
      { value: '+99', label: 'Projects Completed' },
      { value: '+10', label: 'Years Experience' },
    ],
    catalogToggleShow: 'Show all products',
    catalogToggleHide: 'Hide list',
    catalogStartingFrom: 'Request Quote',
    catalogDimensions: 'Dimensions',
    catalogStrength: 'Compressive',
    catalogUnitsSqm: 'Units / m²',
    catalogPalletSize: 'Units / Pallet',
    catalogGetInTouch: 'Request a Quote',
    catalogCalculateBtn: 'Calculate quantity',
    calcBgBigTop: 'All',
    calcBgBigSide: 'Products',
    calcTag: 'Quantity Estimator',
    calcTitle: 'Calculate project brick & paver quantities',
    calcSubtitle:
      'Select a Marassi Brick specification and enter your wall or paving area to compute exact units, pallets, and estimated tonnage.',
    calcProductLabel: 'Concrete Product SKU',
    calcModeArea: 'Total Area (m²)',
    calcModeWall: 'Wall Dimensions (L × H)',
    calcAreaLabel: 'Project Area (m²)',
    calcWallLength: 'Wall Length (m)',
    calcWallHeight: 'Wall Height (m)',
    calcWastageLabel: 'Site Wastage Allowance',
    calcOutUnits: 'Total Units Required',
    calcOutPallets: 'Factory Pallets',
    calcOutWeight: 'Estimated Weight (Tons)',
    calcOutBudget: 'Estimated Budget',
    calcAttachQuote: 'Request Quote for Quantity',
    calcReset: 'Reset',
    projectsTag: 'Where We Serve',
    projectsTitle: 'Applications & Delivered Projects',
    projectsSubtitle:
      'Our products serve various types of construction projects across residential, commercial, industrial storage, and major developments.',
    qualityTag: 'Quality & Delivery Logistics',
    qualityTitle: 'Consistent Quality & Modern Mercedes Transport Fleet',
    qualitySubtitle:
      'Made from the finest materials for high compression resistance and consistent dimensions, supported by Mercedes trucks for safe, on-time delivery nationwide.',
    qualitySpecCode: 'Product',
    qualitySpecProduct: 'Dimensions',
    qualitySpecDims: 'Strength',
    qualitySpecStrength: 'Units / m²',
    qualitySpecPallet: 'Pallet',
    contactsKicker: 'We Are Here to Help',
    contactsTitle: 'Contact Us',
    addressLabel: 'Our Location',
    phoneLabel: 'Phone & WhatsApp',
    emailLabel: 'Email',
    formTitle: 'Request a Quote',
    stepOf: 'Step',
    namePlaceholder: 'Enter your name or company',
    nameLabel: 'Full Name / Company',
    phonePlaceholder: 'Phone number (e.g. +20 100 670 6626)',
    emailPlaceholder: 'E-mail address',
    notesPlaceholder: 'Delivery site, schedule, or custom requirements (optional)',
    nextStepBtn: 'Next step',
    prevStepBtn: 'Back',
    submitBtn: 'Submit inquiry',
    attachedQuoteBanner: 'Attached Quantity Estimate',
    clearQuoteDraft: 'Remove',
    successTitle: 'Inquiry received',
    successBody:
      'We are happy to hear from you — our Marassi Cement Brick team will reach out within a few hours with your quotation.',
    sendAnother: 'Send another inquiry',
    validationName: 'Please enter your name or company name to continue.',
    validationContact: 'Please provide a valid phone number and email address.',
    socialFacebook: 'Facebook',
    socialInstagram: 'Instagram',
  },
};
