import fs from 'node:fs';
import path from 'node:path';
import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  deliveryRates,
  licenses,
  mediaAssets,
  products,
  projects,
  seoKeywords,
  seoSettings,
  siteConfig,
  siteSections,
} from './schema.ts';

const BASELINE_TIMESTAMP = new Date('2026-01-01T00:00:00.000Z');

export const BASELINE_SITE_SECTIONS_SEED: Array<typeof siteSections.$inferInsert> = [
  {
    slideNumber: '01',
    slug: 'hero',
    eyebrowText: 'Your Trusted Building Partner',
    eyebrowTextAr: 'شريكك الموثوق في البناء',
    headline: 'Brick by Brick… Building Trust',
    headlineAr: 'طوبة فوق طوبة… بنبني الثقة',
    subheadline:
      'Marassi offers high-quality automated cement bricks, manufactured with the latest technology to ensure durability and precision in every project.',
    subheadlineAr:
      'مراسي تقدم لك طوب إسمنتي آلي عالي الجودة، مصنّع بأحدث التقنيات لضمان المتانة والدقة في كل مشروع.',
    accentNote:
      'Automated Cement Bricks (25 × 12 × 6 cm) · Large stock ready for delivery across all governorates',
    accentNoteAr:
      'طوب إسمنتي آلي (25 × 12 × 6 سم) · مخزون ضخم جاهز للتسليم لجميع أنحاء الجمهورية',
    ctaText: 'Explore Products',
    ctaTextAr: 'استكشف المنتجات',
    ctaTarget: '#catalog',
    mediaUrl: '/videos/hero-factory.mp4',
    isActive: true,
  },
  {
    slideNumber: '02',
    slug: 'about',
    eyebrowText: 'Get to Know Us',
    eyebrowTextAr: 'تعرف علينا',
    headline: 'Your Trusted Partner in Automated Cement Bricks',
    headlineAr: 'شريكك الموثوق في صناعة الطوب الإسمنتي الآلي',
    subheadline:
      'Marassi is a leading company in automated cement brick manufacturing. With over 10 years of experience and 3 automated production lines, we have become the trusted partner for contractors and developers across the country.',
    subheadlineAr:
      'شركة مراسي هي إحدى الشركات الرائدة في صناعة الطوب الإسمنتي الآلي. مع خبرة تمتد لأكثر من 10 سنين و3 خطوط إنتاج أوتوماتيكية، أصبحنا الشريك الموثوق للمقاولين والمطورين في مختلف أنحاء الجمهورية.',
    accentNote: '+10 years experience · 3 automated production lines · +99 projects completed',
    accentNoteAr: 'خبرة +10 سنين · 3 خطوط إنتاج أوتوماتيكية · +99 مشروعاً منجزاً',
    ctaText: 'Calculate quantity',
    ctaTextAr: 'احسب احتياج مشروعك',
    ctaTarget: '#calculator',
    mediaUrl: '/videos/about-plant.mp4',
    isActive: true,
  },
  {
    slideNumber: '03',
    slug: 'catalog',
    eyebrowText: 'What We Offer',
    eyebrowTextAr: 'ما نقدمه',
    headline: 'Automated Cement Bricks & Concrete Lines',
    headlineAr: 'الطوب الإسمنتي الآلي وخطوط المنتجات',
    subheadline:
      'We offer automated cement bricks manufactured with the latest automatic machines (25 × 12 × 6 cm), backed by a large ready-to-deliver inventory and full concrete product lines.',
    subheadlineAr:
      'نقدم لكم الطوب الإسمنتي الآلي المصنّع بأحدث الماكينات الأوتوماتيكية (25 × 12 × 6 سم) مع مخزون ضخم جاهز للتسليم الفوري ومجموعة متكاملة من المنتجات الأسمنتية.',
    accentNote:
      'Precise dimensions · High compression resistance · Standards compliant · Consistent quality',
    accentNoteAr:
      'أبعاد دقيقة ومتناسقة · مقاومة عالية للضغط · مطابق للمواصفات · جودة ثابتة',
    ctaText: 'Request a Quote',
    ctaTextAr: 'اطلب عرض سعر',
    ctaTarget: '#contacts',
    mediaUrl: '/videos/catalog-products.mp4',
    isActive: true,
  },
  {
    slideNumber: '04',
    slug: 'calculator',
    eyebrowText: 'Quantity Estimator',
    eyebrowTextAr: 'أداة الحساب الهندسي',
    headline: 'Calculate project brick & paver quantities',
    headlineAr: 'احسب احتياج مشروعك بدقة',
    subheadline:
      'Select a Marassi Brick specification and enter your wall or paving area to compute exact units, pallets, and estimated tonnage.',
    subheadlineAr:
      'اختر نوع الطوب أو الإنترلوك وأدخل المساحة أو أبعاد الحائط لحساب إجمالي الوحدات وعدد الباليتات والوزن التقديري فوراً.',
    accentNote: 'Includes configurable 3%, 5%, and 10% site wastage factors',
    accentNoteAr: 'تشمل حساب نسب الهالك الموقعية (3% أو 5% أو 10%)',
    ctaText: 'Request Quote for Quantity',
    ctaTextAr: 'إرسال الكمية لطلب عرض سعر',
    ctaTarget: '#contacts',
    mediaUrl: '/videos/calculator-pavers.mp4',
    isActive: true,
  },
  {
    slideNumber: '05',
    slug: 'projects',
    eyebrowText: 'Where We Serve',
    eyebrowTextAr: 'أين نخدم',
    headline: 'Applications & Delivered Projects',
    headlineAr: 'مجالات التطبيق والمشاريع المنجزة',
    subheadline:
      'Our products serve residential villas and complexes, commercial centers, industrial warehouses, and major real estate and government developments across Egypt.',
    subheadlineAr:
      'منتجاتنا تخدم المشاريع السكنية والتجارية والمستودعات والمخازن اللوجستية والمشاريع القومية والعقارية الكبرى في مختلف أنحاء الجمهورية.',
    accentNote: '+99 projects completed · Residential · Commercial · Warehouses · Major Developments',
    accentNoteAr: '+99 مشروعاً منجزاً · مشاريع سكنية · تجارية · مستودعات · مشاريع كبرى',
    ctaText: 'View quality standards',
    ctaTextAr: 'مراجعة معايير الجودة',
    ctaTarget: '#quality',
    mediaUrl: '/videos/projects-coastal.mp4',
    isActive: true,
  },
  {
    slideNumber: '06',
    slug: 'quality',
    eyebrowText: 'Quality & Delivery Logistics',
    eyebrowTextAr: 'الجودة والتوصيل واللوجستيات',
    headline: 'Consistent Quality & Modern Mercedes Transport Fleet',
    headlineAr: 'جودة ثابتة وأسطول نقل حديث لجميع المحافظات',
    subheadline:
      'Every brick is made from the finest materials for high compression resistance and consistent dimensions, supported by Mercedes trucks equipped for safe, on-time loading and nationwide delivery.',
    subheadlineAr:
      'منتجات مصنعة من أجود الخامات بمقاومة عالية للضغط وأبعاد متناسقة، مدعومة بأسطول شاحنات مرسيدس مجهزة للتحميل والتفريغ الآمن والالتزام التام بالمواعيد في جميع المحافظات.',
    accentNote: 'Full governorate coverage · On-time delivery · Safe loading & unloading',
    accentNoteAr: 'تغطية شاملة للمحافظات · التزام بالمواعيد · تحميل وتفريغ آمن',
    ctaText: 'Contact engineering sales',
    ctaTextAr: 'تواصل مع المبيعات الهندسية',
    ctaTarget: '#contacts',
    mediaUrl: '/videos/quality-lab.mp4',
    isActive: true,
  },
  {
    slideNumber: '07',
    slug: 'contacts',
    eyebrowText: 'We Are Here to Help',
    eyebrowTextAr: 'نحن هنا لخدمتك',
    headline: 'Contact Us',
    headlineAr: 'تواصل معنا',
    subheadline:
      'We are happy to hear from you for inquiries, technical specs, and price quotes — Industrial Area, El Saff City.',
    subheadlineAr:
      'نسعد بتواصلكم معنا للاستفسارات وطلب عروض الأسعار — المنطقة الصناعية، مدينة الصف.',
    accentNote: 'Direct WhatsApp & phone support · +20 100 670 6626 / +20 112 200 0839',
    accentNoteAr: 'تواصل مباشر عبر الهاتف والواتساب · 01006706626 / 01122000839',
    ctaText: 'Submit inquiry',
    ctaTextAr: 'إرسال الطلب',
    ctaTarget: '#contacts',
    mediaUrl: '/videos/contacts-dispatch.mp4',
    isActive: true,
  },
];

export const BASELINE_SITE_CONFIG_SEED: typeof siteConfig.$inferInsert = {
  key: 'main',
  phoneDisplay: '+20 100 670 6626',
  whatsappNumber: '+201006706626',
  email: 'marassibrickegypt@gmail.com',
  addressEn: 'Industrial Area, El Saff City',
  addressAr: 'المنطقة الصناعية، مدينة الصف',
  yearsExperience: '+10',
  projectsCount: '+99',
  clientsCount: '+99',
  dailyCapacity: '3',
  whyChooseUsEn:
    'Our Vision: To be the leading reference in cement building materials manufacturing in the region|Our Mission: Providing high-quality cement products at competitive prices with excellent service|Our Values: Quality, reliability, commitment, and genuine partnership with our clients',
  whyChooseUsAr:
    'رؤيتنا: أن نكون المرجع الأول في صناعة مواد البناء الإسمنتية في المنطقة|رسالتنا: تقديم منتجات إسمنتية عالية الجودة بأسعار تنافسية مع خدمة متميزة|قيمنا: الجودة، الموثوقية، الالتزام، والشراكة الحقيقية مع عملائنا',
  socialLinksJson: JSON.stringify({
    facebook: 'https://www.facebook.com/profile.php?id=61583890972279',
    instagram: 'https://www.instagram.com/marassibrick/',
    linkedin: '',
    secondaryPhone: '+20 112 200 0839',
    secondaryWhatsapp: '201122000839',
  }),
  footerTextEn:
    '© Marassi Cement Brick Co. Brick by Brick… Building Trust. All rights reserved.',
  footerTextAr:
    '© شركة مراسي للطوب الإسمنتي. طوبة فوق طوبة… بنبني الثقة. جميع الحقوق محفوظة.',
  logoUrl: '/assets/aistudio/579221155_822958743939159_5183128984658417474_n_8c0ea655.jpg',
  defaultLanguage: 'ar',
  defaultSeoTitle: 'مراسي | طوب إسمنتي آلي عالي الجودة — Marassi Brick',
  defaultSeoDescription:
    'شركة مراسي للطوب الإسمنتي الآلي - شريكك الموثوق في البناء. طوب إسمنتي عالي الجودة بأبعاد دقيقة ومتانة فائقة من المنطقة الصناعية بمدينة الصف لجميع المحافظات.',
};

export const BASELINE_PRODUCTS_SEED: Array<typeof products.$inferInsert> = [
  {
    slug: 'solid-standard',
    name: 'Automated Cement Bricks (25 × 12 × 6 cm)',
    nameAr: 'الطوب الإسمنتي الآلي (25 × 12 × 6 سم)',
    category: 'Solid Brick',
    dimensionsMm: '250 × 120 × 60 mm',
    compressiveStrengthMpa: 12,
    weightKg: 3.1,
    piecesPerSqm: 56,
    pricePerUnit: 2.15,
    pricePerThousand: 2150,
    unitType: 'per_1000',
    cadSvgConfig: 'solid-250-120-60',
    imageUrl: '/images/solid-cement-bricks.jpg',
    description:
      'We offer automated cement bricks manufactured with the latest automatic machines, featuring high precision dimensions, superior durability, high compression resistance, and large stock ready for delivery.',
    descriptionAr:
      'نقدم لكم الطوب الإسمنتي الآلي المصنّع بأحدث الماكينات الأوتوماتيكية، والذي يتميز بالدقة العالية في الأبعاد والمتانة الفائقة والمقاومة العالية للضغط، مع مخزون ضخم جاهز للتسليم في أسرع وقت.',
    applications:
      'Residential Projects · Commercial Projects · Warehouses & Storage · Major Projects',
    applicationsAr:
      'المشاريع السكنية · المشاريع التجارية · المستودعات والمخازن · المشاريع الكبرى',
    technicalSpecs:
      'Main Size: 25 × 12 × 6 cm (250 × 120 × 60 mm) | Precise & consistent dimensions | High compression resistance | Standards compliant & consistent quality | Large stock ready for delivery',
    seoTitle: 'الطوب الإسمنتي الآلي 25×12×6 سم | شركة مراسي للطوب الإسمنتي',
    seoDescription:
      'طوب إسمنتي آلي مقاس 25×12×6 سم مصنّع بأحدث الماكينات الأوتوماتيكية من شركة مراسي بمدينة الصف مع مخزون ضخم جاهز للتسليم.',
    stockStatus: 'In Stock',
    sortOrder: 1,
    isFeatured: true,
    isPublished: true,
  },
  {
    slug: 'solid-heavy',
    name: 'Heavy-Duty Solid Brick (18 MPa)',
    nameAr: 'طوب أسمنتي مصمت فائق الإجهاد',
    category: 'Solid Brick',
    dimensionsMm: '250 × 120 × 60 mm',
    compressiveStrengthMpa: 18,
    weightKg: 3.4,
    piecesPerSqm: 56,
    pricePerUnit: 2.65,
    pricePerThousand: 2650,
    unitType: 'per_1000',
    cadSvgConfig: 'solid-heavy-18mpa',
    imageUrl: '/images/solid-cement-bricks.jpg',
    description:
      'Basalt-reinforced concrete mix formulated for extreme structural loads and superior coastal salt-resistance.',
    descriptionAr:
      'تركيبة خرسانية مدعمة بركام البازلت والجرانيت لتحمل الأحمال الإنشائية القصوى ومقاومة الأملاح والرطوبة الساحلية.',
    applications: 'High-Rise Cores · Industrial Plants · Infrastructure',
    applicationsAr: 'الأبراج السكنية · المنشآت الصناعية · غرف التفتيش',
    stockStatus: 'In Stock',
    sortOrder: 2,
    isFeatured: true,
    isPublished: true,
  },
  {
    slug: 'solid-double',
    name: 'Double-Height Solid Brick',
    nameAr: 'طوب أسمنتي مصمت دوبل',
    category: 'Solid Brick',
    dimensionsMm: '250 × 120 × 120 mm',
    compressiveStrengthMpa: 15,
    weightKg: 6.1,
    piecesPerSqm: 28,
    pricePerUnit: 4.1,
    pricePerThousand: 4100,
    unitType: 'per_1000',
    cadSvgConfig: 'solid-double-120',
    imageUrl: '/images/solid-cement-bricks.jpg',
    description:
      'Cuts mortar consumption and masonry labor time by up to 35% while maintaining laser-accurate dimensional tolerances.',
    descriptionAr:
      'يوفر حتى 35% من استهلاك المونة وساعات البناء في الموقع مع ثبات هندسي ومقاسات دقيقة بالليزر.',
    applications: 'Perimeter Walls · Rapid Masonry · Basements',
    applicationsAr: 'الأسوار الخارجية · المباني السريعة · البدرومات',
    stockStatus: 'In Stock',
    sortOrder: 3,
    isFeatured: false,
    isPublished: true,
  },
  {
    slug: 'hollow-20',
    name: 'Structural Hollow Block 20 cm',
    nameAr: 'بلوك أسمنتي مفرغ إنشائي 20 سم',
    category: 'Hollow Block',
    dimensionsMm: '400 × 200 × 200 mm',
    compressiveStrengthMpa: 7.5,
    weightKg: 17.5,
    piecesPerSqm: 12.5,
    pricePerUnit: 11.5,
    pricePerThousand: 11500,
    unitType: 'per_1000',
    cadSvgConfig: 'hollow-3core-200',
    imageUrl: '/images/hollow-concrete-blocks.jpg',
    description:
      'Three-core structural hollow concrete block optimizing thermal insulation while reducing dead structural loads.',
    descriptionAr:
      'بلوك خرساني مفرغ بثلاث فتحات للعزل الحراري وتقليل الأحمال الميتة على الهياكل الخرسانية.',
    applications: 'Exterior Envelopes · Commercial Shells · Boundary Walls',
    applicationsAr: 'الواجهات الخارجية · الأسوار · المنشآت التجارية',
    stockStatus: 'In Stock',
    sortOrder: 4,
    isFeatured: true,
    isPublished: true,
  },
  {
    slug: 'hollow-12',
    name: 'Partition Hollow Block 12 cm',
    nameAr: 'بلوك أسمنتي مفرغ قواطيع 12 سم',
    category: 'Hollow Block',
    dimensionsMm: '400 × 120 × 200 mm',
    compressiveStrengthMpa: 6.0,
    weightKg: 11.2,
    piecesPerSqm: 12.5,
    pricePerUnit: 8.2,
    pricePerThousand: 8200,
    unitType: 'per_1000',
    cadSvgConfig: 'hollow-2core-120',
    imageUrl: '/images/hollow-concrete-blocks.jpg',
    description:
      'Precision-molded interior partition block with uniform face texture that minimizes plaster thickness.',
    descriptionAr:
      'خيار اقتصادي فائق الدقة للقواطيع الداخلية بسطح ناعم يقلل سماكة المحارة والتشطيبات.',
    applications: 'Interior Partitions · Hospitality · Office Towers',
    applicationsAr: 'القواطيع الداخلية · الفنادق · الوحدات الإدارية',
    stockStatus: 'In Stock',
    sortOrder: 5,
    isFeatured: false,
    isPublished: true,
  },
  {
    slug: 'thermal-block',
    name: 'Insulated Thermal Concrete Block',
    nameAr: 'بلوك خرساني عازل للحرارة والصوت',
    category: 'Hollow Block',
    dimensionsMm: '400 × 200 × 200 mm',
    compressiveStrengthMpa: 7.0,
    weightKg: 15.0,
    piecesPerSqm: 12.5,
    pricePerUnit: 14.8,
    pricePerThousand: 14800,
    unitType: 'per_1000',
    cadSvgConfig: 'thermal-foam-200',
    imageUrl: '/images/hollow-concrete-blocks.jpg',
    description:
      'Integrated high-density insulation core reducing thermal transfer by over 45% in coastal resort developments.',
    descriptionAr:
      'مزود بحشو فوم عازل مدمج يخفض انتقال الحرارة بنسبة تتجاوز 45% في القرى السياحية بالساحل الشمالي.',
    applications: 'Coastal Villas · Green Buildings · Resort Suites',
    applicationsAr: 'الفيلات الساحلية · المباني الخضراء · المنتجعات',
    stockStatus: 'Made to Order',
    sortOrder: 6,
    isFeatured: false,
    isPublished: true,
  },
  {
    slug: 'interlock-i-6',
    name: 'I-Shape Interlock Paver 6 cm',
    nameAr: 'إنترلوك حرف I سُمك 6 سم',
    category: 'Interlock Paver',
    dimensionsMm: '200 × 165 × 60 mm',
    compressiveStrengthMpa: 40,
    weightKg: 3.6,
    piecesPerSqm: 35,
    pricePerUnit: 4.71,
    pricePerThousand: 165,
    unitType: 'per_sqm',
    cadSvgConfig: 'interlock-i-60',
    imageUrl: '/images/interlock-pavers.jpg',
    description:
      'High-abrasion interlocking pavers pigmented with UV-stable German iron oxides in charcoal, crimson, and natural grey.',
    descriptionAr:
      'بلاط إنترلوك متداخل مقاوم للاحتكاك بألوان رمادي وأحمر طوبي وأسود ثابتة بالأكاسيد الألمانية.',
    applications: 'Walkways · Plazas · Light Vehicle Parking',
    applicationsAr: 'المشايات · الساحات · مواقف السيارات الخفيفة',
    stockStatus: 'In Stock',
    sortOrder: 7,
    isFeatured: true,
    isPublished: true,
  },
  {
    slug: 'interlock-uni-8',
    name: 'Uni-Paver Heavy Duty 8 cm',
    nameAr: 'إنترلوك يوني للخدمة الشاقة 8 سم',
    category: 'Interlock Paver',
    dimensionsMm: '225 × 112.5 × 80 mm',
    compressiveStrengthMpa: 45,
    weightKg: 4.5,
    piecesPerSqm: 40,
    pricePerUnit: 5.38,
    pricePerThousand: 215,
    unitType: 'per_sqm',
    cadSvgConfig: 'interlock-uni-80',
    imageUrl: '/images/interlock-pavers.jpg',
    description:
      'Engineered for heavy axle loads, container yards, and logistics corridors with 45 MPa compressive strength.',
    descriptionAr:
      'مصمم خصيصاً لأحمال الشاحنات الثقيلة، الساحات اللوجستية، ومحاور الطرق الرئيسية بإجهاد كسر 45 ميجاباسكال.',
    applications: 'Logistics Yards · Ports · Heavy Truck Roads',
    applicationsAr: 'المناطق اللوجستية · الموانئ · طرق الشاحنات',
    stockStatus: 'In Stock',
    sortOrder: 8,
    isFeatured: true,
    isPublished: true,
  },
  {
    slug: 'interlock-holland',
    name: 'Holland Architectural Paver',
    nameAr: 'إنترلوك هولاند مستطيل معماري',
    category: 'Interlock Paver',
    dimensionsMm: '200 × 100 × 60 mm',
    compressiveStrengthMpa: 38,
    weightKg: 2.7,
    piecesPerSqm: 50,
    pricePerUnit: 3.5,
    pricePerThousand: 175,
    unitType: 'per_sqm',
    cadSvgConfig: 'interlock-holland-60',
    imageUrl: '/images/interlock-pavers.jpg',
    description:
      'Classic rectangular architectural paver enabling herringbone and basketweave patterns for luxury resorts and villas.',
    descriptionAr:
      'تصميم أوروبي كلاسيكي يسمح بتركيب أنماط هندسية متنوعة (عظم السمكة / شبكي) للمنتجعات والفيلات.',
    applications: 'Coastal Resorts · Hotel Promenades · Landscapes',
    applicationsAr: 'القرى السياحية · الممرات الفندقية · الحدائق',
    stockStatus: 'In Stock',
    sortOrder: 9,
    isFeatured: false,
    isPublished: true,
  },
  {
    slug: 'curbstone-road',
    name: 'Precast Highway & Garden Curbstones',
    nameAr: 'بلدورات طرق وحدائق خرسانية مسبقة الصب',
    category: 'Curbstone',
    dimensionsMm: '500 × 300 × 150 mm',
    compressiveStrengthMpa: 32,
    weightKg: 48.0,
    piecesPerSqm: 2,
    pricePerUnit: 68,
    pricePerThousand: 68000,
    unitType: 'per_piece',
    cadSvgConfig: 'curbstone-500-300',
    imageUrl: '/images/concrete-curbstones.jpg',
    description:
      'Precision-chamfered concrete kerbs designed for impact resistance along highways, medians, and landscaped walkways.',
    descriptionAr:
      'بلدورات طرق وحدائق بحواف مشطوفة بدقة عالية لمقاومة الصدمات وتحديد الأرصفة والجزر الوسطى.',
    applications: 'Highways · Sidewalk Borders · Road Medians',
    applicationsAr: 'الطرق الرئيسية · الأرصفة · الجزر الوسطى',
    stockStatus: 'In Stock',
    sortOrder: 10,
    isFeatured: false,
    isPublished: true,
  },
];

export const BASELINE_PROJECTS_SEED: Array<typeof projects.$inferInsert> = [
  {
    title: 'North Coast Resort Promenades',
    titleAr: 'ممشى وطرق منتجعات الساحل الشمالي',
    clientName: 'North Coast Coastal Development Group',
    location: 'Sidi Abdel Rahman · North Coast',
    locationAr: 'سيدي عبد الرحمن · الساحل الشمالي',
    areaSqm: 42000,
    bricksSupplied: '42,000 m² Interlock & Kerbs',
    completionDate: '2025',
    coverImageUrl: '/images/interlock-pavers.jpg',
    description:
      'Full supply of salt-resistant colored pavers and chamfered kerbs for coastal beachfront avenues.',
    descriptionAr:
      'توريد متكامل لأرصفة ومشايات الشاطئ بخلطات مقاومة للملوحة والبرودة الساحلية.',
    isPublished: true,
    sortOrder: 1,
  },
  {
    title: 'New Alamein Residential District',
    titleAr: 'أبراج ومجمعات العلمين الجديدة',
    clientName: 'Alamein Urban Consortium',
    location: 'New Alamein · Matrouh',
    locationAr: 'العلمين الجديدة · مرسى مطروح',
    areaSqm: 85000,
    bricksSupplied: '1.8M Solid Bricks & Thermal Blocks',
    completionDate: '2025',
    coverImageUrl: '/images/hollow-concrete-blocks.jpg',
    description:
      'Continuous 45,000-unit daily dispatch meeting strict high-rise masonry schedules.',
    descriptionAr:
      'التزام تام بجدول توريد يومي بمعدل 45 ألف وحدة يومياً دون تأخير طوال مدة المشروع.',
    isPublished: true,
    sortOrder: 2,
  },
  {
    title: 'Borg El Arab Logistics Hub',
    titleAr: 'ساحات التحميل بالمنطقة الصناعية',
    clientName: 'Delta Heavy Logistics',
    location: 'New Borg El Arab · Alexandria',
    locationAr: 'برج العرب الجديدة · الإسكندرية',
    areaSqm: 65000,
    bricksSupplied: '65,000 m² Heavy Uni-Paver 8cm',
    completionDate: '2024',
    coverImageUrl: '/images/concrete-curbstones.jpg',
    description:
      'Heavy-axle container and forklift yard paving built to withstand 45 MPa continuous loads.',
    descriptionAr:
      'رصف ساحات التريلات والرافعات الثقيلة ببلاط إنترلوك فائق الإجهاد مقاوم للزيوت والأحمال.',
    isPublished: true,
    sortOrder: 3,
  },
];

export const BASELINE_LICENSES_SEED: Array<typeof licenses.$inferInsert> = [
  {
    title: 'Egyptian Code of Practice Compliance',
    titleAr: 'مطابقة الكود المصري للخرسانة',
    issuingAuthority: 'HBRC · Housing & Building National Research Center',
    certificateNumber: 'ECP-203-2025-884',
    issueDate: '2025-01-15',
    expiryDate: '2027-01-15',
    documentUrl: '#ecp-203',
    metricBadge: 'ECP 203 · 100% Tested',
    description:
      'Batch-by-batch lab testing verifying compressive load and dimensional accuracy.',
    descriptionAr:
      'فحص دوري لكل تشغيلة إنتاجية للتحقق من الإجهاد الميكانيكي واستقرار الأبعاد.',
  },
  {
    title: 'Compressive Strength Range Certification',
    titleAr: 'اختبار مقاومة الضغط الهيدروليكي',
    issuingAuthority: 'ASTM International / SGS Testing',
    certificateNumber: 'ASTM-C90-MR-412',
    issueDate: '2025-03-01',
    expiryDate: '2027-03-01',
    documentUrl: '#astm-c90',
    metricBadge: 'ASTM C90 · 12–45 MPa',
    description:
      'Ranging from 12 MPa structural masonry bricks up to 45 MPa industrial heavy pavers.',
    descriptionAr:
      'من 12 ميجاباسكال للطوب الإنشائي وحتى 45 ميجاباسكال للإنترلوك الصناعي الثقيل.',
  },
  {
    title: 'Quality Management System ISO 9001',
    titleAr: 'شهادة إدارة الجودة والأملاح الساحلية',
    issuingAuthority: 'TÜV Rheinland Industrial Cert',
    certificateNumber: 'ISO-9001-EG-9921',
    issueDate: '2024-11-10',
    expiryDate: '2027-11-10',
    documentUrl: '#iso-9001',
    metricBadge: 'ISO 9001 · < 6.0% Abs',
    description:
      'Dense concrete matrix engineered to resist efflorescence and coastal salt scaling.',
    descriptionAr:
      'كثافة خرسانية فائقة تمنع التملح والتشقق في المناطق الساحلية الرطبة.',
  },
  {
    title: 'European Paving Precision EN 1338',
    titleAr: 'دقة الأبعاد الهندسية بالليزر',
    issuingAuthority: 'EuroCert Concrete Materials',
    certificateNumber: 'EN-1338-2025-190',
    issueDate: '2025-02-01',
    expiryDate: '2028-02-01',
    documentUrl: '#en-1338',
    metricBadge: 'EN 1338 · ± 1.5 mm',
    description:
      'Hardened steel molds ensuring crisp edges, plumb courses, and lower mortar waste.',
    descriptionAr:
      'قوالب ألمانية مقواة تضمن استقامة المداميك وتقليل استهلاك المونة الأسمنتية.',
  },
];

const DEFAULT_BUSINESS_SCHEMA_JSON = JSON.stringify(
  {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: 'Marassi Brick — شركة مراسي للطوب الإسمنتي الآلي',
    url: 'https://marassibrickegypt.com/',
    description:
      'Leading automated manufacturer of hydraulic cement bricks (25 × 12 × 6 cm), hollow concrete blocks, interlock pavers, and precast curbstones in Egypt.',
    email: 'marassibrickegypt@gmail.com',
    telephone: '+201006706626',
    sameAs: [
      'https://www.facebook.com/profile.php?id=61583890972279',
      'https://www.instagram.com/marassibrick/',
    ],
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Industrial Area, El Saff City',
      addressLocality: 'El Saff',
      addressRegion: 'Giza',
      addressCountry: 'EG',
    },
  },
  null,
  2
);

export const BASELINE_SEO_SETTINGS_SEED: Array<typeof seoSettings.$inferInsert> = [
  {
    routePath: '/',
    entityType: 'page',
    entitySlug: 'home',
    metaTitle: 'مراسي | طوب إسمنتي آلي عالي الجودة — Marassi Brick',
    metaDescription:
      'شركة مراسي للطوب الإسمنتي الآلي - شريكك الموثوق في البناء. طوب إسمنتي عالي الجودة بأبعاد دقيقة ومتانة فائقة من المنطقة الصناعية بمدينة الصف لجميع المحافظات.',
    focusKeywords:
      'مصنع طوب إسمنتي, طوب إسمنتي آلي, طوب خرساني, Marassi Brick',
    secondaryKeywords: 'توريد طوب إسمنتي, مصنع طوب في الصف, طوب مقاس 25x12x6',
    ogTitle: 'مراسي | مصنع طوب إسمنتي آلي عالي الجودة — Marassi Brick',
    ogDescription:
      'توريد طوب إسمنتي آلي وبلوك خرساني وإنترلوك من مصنع مراسي بمدينة الصف لجميع محافظات مصر.',
    ogType: 'website',
    ogImageUrl: '/images/hero-brick-factory.jpg',
    twitterCard: 'summary_large_image',
    twitterTitle: 'مراسي | مصنع طوب إسمنتي آلي عالي الجودة',
    twitterDescription:
      'طوب إسمنتي آلي عالي الجودة بأبعاد دقيقة ومقاومة ضغط معتمدة من مصنع مراسي.',
    twitterImageUrl: '/images/hero-brick-factory.jpg',
    imageAltText: 'مصنع شركة مراسي للطوب الإسمنتي الآلي بمدينة الصف',
    h1Heading: 'طوبة فوق طوبة… بنبني الثقة — مصنع مراسي للطوب الإسمنتي الآلي',
    h2HeadingsJson: JSON.stringify([
      'شريكك الموثوق في صناعة الطوب الإسمنتي الآلي',
      'الطوب الإسمنتي الآلي وخطوط المنتجات',
      'جودة ثابتة وأسطول نقل حديث لجميع المحافظات',
    ]),
    internalLinksJson: JSON.stringify([
      { anchor: 'من نحن وموقع المصنع', url: '/about' },
      { anchor: 'الطوب الإسمنتي الآلي 25×12×6', url: '/products/solid-standard' },
      { anchor: 'البلوك المفرغ الإنشائي 20 سم', url: '/products/hollow-20' },
    ]),
    breadcrumbsJson: JSON.stringify([
      { name: 'الرئيسية', url: 'https://marassibrickegypt.com/' },
    ]),
    hreflangJson: JSON.stringify([
      { lang: 'ar-EG', url: 'https://marassibrickegypt.com/' },
      { lang: 'en', url: 'https://marassibrickegypt.com/' },
      { lang: 'x-default', url: 'https://marassibrickegypt.com/' },
    ]),
    canonicalUrl: 'https://marassibrickegypt.com/',
    schemaJsonLd: DEFAULT_BUSINESS_SCHEMA_JSON,
    robotsTxt: `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: https://marassibrickegypt.com/sitemap.xml`,
    ga4MeasurementId: '',
    gscPropertyUrl: 'https://marassibrickegypt.com',
    noindex: false,
    status: 'published',
  },
  {
    routePath: '/#catalog',
    entityType: 'page',
    entitySlug: 'catalog',
    metaTitle: 'منتجات مراسي — الطوب الإسمنتي الآلي والبلوك والإنترلوك',
    metaDescription:
      'استعرض مواصفات الطوب الإسمنتي الآلي مقاس 25×12×6 سم وجميع خطوط إنتاج شركة مراسي بمدينة الصف مع جاهزية التسليم لجميع المحافظات.',
    focusKeywords: 'طوب مصمت 25x12x6, انترلوك, بلوك أسمنتي',
    secondaryKeywords: 'مقاسات الطوب الإسمنتي, كتالوج مراسي',
    ogImageUrl: '/images/solid-cement-bricks.jpg',
    imageAltText: 'كتالوج منتجات مراسي من الطوب الإسمنتي الآلي والإنترلوك',
    h1Heading: 'كتالوج الطوب الإسمنتي الآلي والبلوك والإنترلوك',
    canonicalUrl: 'https://marassibrickegypt.com/#catalog',
    schemaJsonLd: DEFAULT_BUSINESS_SCHEMA_JSON,
    robotsTxt: '',
    ga4MeasurementId: '',
    gscPropertyUrl: 'https://marassibrickegypt.com',
    noindex: false,
    status: 'published',
  },
  {
    routePath: '/about',
    entityType: 'page',
    entitySlug: 'about',
    metaTitle: 'من نحن ومنصات التواصل والـ QR | شركة مراسي للطوب الإسمنتي الآلي',
    metaDescription:
      'تعرف على شركة مراسي للطوب الإسمنتي الآلي بالمنطقة الصناعية بمدينة الصف، وتواصل مباشرة عبر الواتساب ومنصات السوشيال ميديا أو امسح أكواد QR.',
    focusKeywords: 'من نحن مراسي, مصنع طوب في الصف, تواصل مراسي',
    secondaryKeywords: 'المنطقة الصناعية بالصف, واتساب مراسي للطوب',
    ogTitle: 'من نحن وتواصل مع مصنع مراسي بالصف',
    ogDescription:
      'بيانات التواصل المباشر وموقع مصنع شركة مراسي للطوب الإسمنتي الآلي على خرائط جوجل.',
    ogType: 'website',
    ogImageUrl: '/images/about-curing-plant.jpg',
    twitterCard: 'summary_large_image',
    twitterTitle: 'من نحن وروابط التواصل | شركة مراسي للطوب الإسمنتي الآلي',
    twitterDescription:
      'تواصل مباشرة مع مصنع شركة مراسي بالمنطقة الصناعية بمدينة الصف.',
    twitterImageUrl: '/images/about-curing-plant.jpg',
    imageAltText: 'مصنع مراسي للطوب الإسمنتي الآلي - المنطقة الصناعية بمدينة الصف',
    h1Heading: 'جميع وسائل التواصل، السوشيال ميديا، وموقع المصنع',
    h2HeadingsJson: JSON.stringify([
      'موقع الشركة والمصنع على خرائط جوجل',
      'الواتساب والاتصال المباشر',
      'شريكك الموثوق في صناعة الطوب الإسمنتي الآلي',
    ]),
    internalLinksJson: JSON.stringify([
      { anchor: 'العودة إلى الرئيسية', url: '/' },
      { anchor: 'مواصفات الطوب الآلي 25×12×6', url: '/products/solid-standard' },
    ]),
    breadcrumbsJson: JSON.stringify([
      { name: 'الرئيسية', url: 'https://marassibrickegypt.com/' },
      { name: 'من نحن والتواصل', url: 'https://marassibrickegypt.com/about' },
    ]),
    hreflangJson: JSON.stringify([
      { lang: 'ar-EG', url: 'https://marassibrickegypt.com/about' },
      { lang: 'en', url: 'https://marassibrickegypt.com/about' },
    ]),
    canonicalUrl: 'https://marassibrickegypt.com/about',
    schemaJsonLd: DEFAULT_BUSINESS_SCHEMA_JSON,
    robotsTxt: '',
    ga4MeasurementId: '',
    gscPropertyUrl: 'https://marassibrickegypt.com',
    noindex: false,
    status: 'published',
  },
];

export function getBaselinePublicSiteData(): {
  sections: Array<typeof siteSections.$inferSelect>;
  products: Array<typeof products.$inferSelect>;
  projects: Array<typeof projects.$inferSelect>;
  licenses: Array<typeof licenses.$inferSelect>;
  seo: Array<typeof seoSettings.$inferSelect>;
  config: typeof siteConfig.$inferSelect;
} {
  return {
    sections: BASELINE_SITE_SECTIONS_SEED.map((s, idx) => ({
      id: idx + 1,
      slideNumber: s.slideNumber,
      slug: s.slug,
      eyebrowText: s.eyebrowText,
      eyebrowTextAr: s.eyebrowTextAr,
      headline: s.headline,
      headlineAr: s.headlineAr,
      subheadline: s.subheadline,
      subheadlineAr: s.subheadlineAr,
      accentNote: s.accentNote ?? '',
      accentNoteAr: s.accentNoteAr ?? '',
      ctaText: s.ctaText ?? '',
      ctaTextAr: s.ctaTextAr ?? '',
      ctaTarget: s.ctaTarget ?? '#catalog',
      mediaUrl: s.mediaUrl ?? '',
      isActive: s.isActive ?? true,
      updatedAt: BASELINE_TIMESTAMP,
    })),
    products: BASELINE_PRODUCTS_SEED.map((p, idx) => ({
      id: idx + 1,
      slug: p.slug,
      name: p.name,
      nameAr: p.nameAr,
      category: p.category,
      dimensionsMm: p.dimensionsMm,
      compressiveStrengthMpa: p.compressiveStrengthMpa,
      weightKg: p.weightKg,
      piecesPerSqm: p.piecesPerSqm,
      pricePerUnit: 0,
      pricePerThousand: 0,
      unitType: p.unitType ?? 'per_1000',
      cadSvgConfig: p.cadSvgConfig ?? '',
      imageUrl: p.imageUrl,
      description: p.description ?? '',
      descriptionAr: p.descriptionAr ?? '',
      applications: p.applications ?? '',
      applicationsAr: p.applicationsAr ?? '',
      technicalSpecs: p.technicalSpecs ?? '',
      seoTitle: p.seoTitle ?? '',
      seoDescription: p.seoDescription ?? '',
      stockStatus: p.stockStatus ?? 'In Stock',
      sortOrder: p.sortOrder ?? idx + 1,
      isFeatured: p.isFeatured ?? false,
      isPublished: p.isPublished ?? true,
      updatedAt: BASELINE_TIMESTAMP,
    })),
    projects: BASELINE_PROJECTS_SEED.map((pr, idx) => ({
      id: idx + 1,
      title: pr.title,
      titleAr: pr.titleAr,
      clientName: pr.clientName,
      location: pr.location,
      locationAr: pr.locationAr,
      areaSqm: pr.areaSqm ?? 0,
      bricksSupplied: pr.bricksSupplied,
      completionDate: pr.completionDate,
      coverImageUrl: pr.coverImageUrl,
      galleryImages: pr.galleryImages ?? '[]',
      description: pr.description,
      descriptionAr: pr.descriptionAr,
      isPublished: pr.isPublished ?? true,
      sortOrder: pr.sortOrder ?? idx + 1,
      createdAt: BASELINE_TIMESTAMP,
    })),
    licenses: BASELINE_LICENSES_SEED.map((lic, idx) => ({
      id: idx + 1,
      title: lic.title,
      titleAr: lic.titleAr,
      issuingAuthority: lic.issuingAuthority,
      certificateNumber: lic.certificateNumber,
      issueDate: lic.issueDate,
      expiryDate: lic.expiryDate,
      documentUrl: lic.documentUrl ?? '',
      metricBadge: lic.metricBadge ?? '',
      description: lic.description ?? '',
      descriptionAr: lic.descriptionAr ?? '',
      createdAt: BASELINE_TIMESTAMP,
    })),
    seo: BASELINE_SEO_SETTINGS_SEED.map((item, idx) => ({
      id: idx + 1,
      routePath: item.routePath,
      entityType: item.entityType ?? 'page',
      entitySlug: item.entitySlug ?? '',
      metaTitle: item.metaTitle,
      metaDescription: item.metaDescription,
      focusKeywords: item.focusKeywords ?? '',
      secondaryKeywords: item.secondaryKeywords ?? '',
      ogTitle: item.ogTitle ?? '',
      ogDescription: item.ogDescription ?? '',
      ogType: item.ogType ?? 'website',
      ogImageUrl: item.ogImageUrl ?? '',
      twitterCard: item.twitterCard ?? 'summary_large_image',
      twitterTitle: item.twitterTitle ?? '',
      twitterDescription: item.twitterDescription ?? '',
      twitterImageUrl: item.twitterImageUrl ?? '',
      imageAltText: item.imageAltText ?? '',
      h1Heading: item.h1Heading ?? '',
      h2HeadingsJson: item.h2HeadingsJson ?? '[]',
      internalLinksJson: item.internalLinksJson ?? '[]',
      breadcrumbsJson: item.breadcrumbsJson ?? '[]',
      hreflangJson: item.hreflangJson ?? '[]',
      canonicalUrl: item.canonicalUrl ?? '',
      schemaJsonLd: item.schemaJsonLd ?? '',
      robotsTxt: item.robotsTxt ?? '',
      ga4MeasurementId: item.ga4MeasurementId ?? '',
      gscPropertyUrl: item.gscPropertyUrl ?? '',
      noindex: item.noindex ?? false,
      status: item.status ?? 'published',
      draftPayloadJson: null,
      previousPublishedJson: null,
      revisionHistoryJson: '[]',
      publishedAt: BASELINE_TIMESTAMP,
      publishedBy: 'system',
      updatedAt: BASELINE_TIMESTAMP,
    })),
    config: {
      id: 1,
      key: BASELINE_SITE_CONFIG_SEED.key,
      phoneDisplay: BASELINE_SITE_CONFIG_SEED.phoneDisplay,
      whatsappNumber: BASELINE_SITE_CONFIG_SEED.whatsappNumber ?? '+201006706626',
      email: BASELINE_SITE_CONFIG_SEED.email,
      addressEn: BASELINE_SITE_CONFIG_SEED.addressEn,
      addressAr: BASELINE_SITE_CONFIG_SEED.addressAr,
      yearsExperience: BASELINE_SITE_CONFIG_SEED.yearsExperience,
      projectsCount: BASELINE_SITE_CONFIG_SEED.projectsCount,
      clientsCount: BASELINE_SITE_CONFIG_SEED.clientsCount,
      dailyCapacity: BASELINE_SITE_CONFIG_SEED.dailyCapacity,
      whyChooseUsEn: BASELINE_SITE_CONFIG_SEED.whyChooseUsEn ?? '',
      whyChooseUsAr: BASELINE_SITE_CONFIG_SEED.whyChooseUsAr ?? '',
      socialLinksJson: BASELINE_SITE_CONFIG_SEED.socialLinksJson ?? '{}',
      footerTextEn: BASELINE_SITE_CONFIG_SEED.footerTextEn ?? '',
      footerTextAr: BASELINE_SITE_CONFIG_SEED.footerTextAr ?? '',
      logoUrl:
        BASELINE_SITE_CONFIG_SEED.logoUrl ??
        '/assets/aistudio/579221155_822958743939159_5183128984658417474_n_8c0ea655.jpg',
      defaultLanguage: BASELINE_SITE_CONFIG_SEED.defaultLanguage ?? 'ar',
      defaultSeoTitle: BASELINE_SITE_CONFIG_SEED.defaultSeoTitle ?? '',
      defaultSeoDescription: BASELINE_SITE_CONFIG_SEED.defaultSeoDescription ?? '',
      updatedAt: BASELINE_TIMESTAMP,
    },
  };
}

export const BASELINE_MEDIA_ASSETS_SEED = [
  {
    filename: 'hero-brick-factory.jpg',
    folder: 'Banners',
    mimeType: 'image/jpeg',
    url: '/images/hero-brick-factory.jpg',
  },
  {
    filename: 'solid-cement-bricks.jpg',
    folder: 'Products',
    mimeType: 'image/jpeg',
    url: '/images/solid-cement-bricks.jpg',
  },
  {
    filename: 'hollow-concrete-blocks.jpg',
    folder: 'Products',
    mimeType: 'image/jpeg',
    url: '/images/hollow-concrete-blocks.jpg',
  },
  {
    filename: 'interlock-pavers.jpg',
    folder: 'Projects',
    mimeType: 'image/jpeg',
    url: '/images/interlock-pavers.jpg',
  },
  {
    filename: 'concrete-curbstones.jpg',
    folder: 'Products',
    mimeType: 'image/jpeg',
    url: '/images/concrete-curbstones.jpg',
  },
  {
    filename: 'marassi-brand-logo.jpg',
    folder: 'Brand',
    mimeType: 'image/jpeg',
    url: '/assets/aistudio/579221155_822958743939159_5183128984658417474_n_8c0ea655.jpg',
  },
];

function resolveLocalAssetSize(relPath: string): number {
  try {
    const full = path.resolve(process.cwd(), 'public', relPath.replace(/^\//, ''));
    return fs.existsSync(full) ? fs.statSync(full).size : 0;
  } catch {
    return 0;
  }
}

export function getBaselineAdminProducts(): Array<typeof products.$inferSelect> {
  return BASELINE_PRODUCTS_SEED.map((p, idx) => ({
    id: idx + 1,
    slug: p.slug,
    name: p.name,
    nameAr: p.nameAr,
    category: p.category,
    dimensionsMm: p.dimensionsMm,
    compressiveStrengthMpa: p.compressiveStrengthMpa,
    weightKg: p.weightKg,
    piecesPerSqm: p.piecesPerSqm,
    pricePerUnit: p.pricePerUnit ?? 0,
    pricePerThousand: p.pricePerThousand ?? 0,
    unitType: p.unitType ?? 'per_1000',
    cadSvgConfig: p.cadSvgConfig ?? '',
    imageUrl: p.imageUrl,
    description: p.description ?? '',
    descriptionAr: p.descriptionAr ?? '',
    applications: p.applications ?? '',
    applicationsAr: p.applicationsAr ?? '',
    technicalSpecs: p.technicalSpecs ?? '',
    seoTitle: p.seoTitle ?? '',
    seoDescription: p.seoDescription ?? '',
    stockStatus: p.stockStatus ?? 'In Stock',
    sortOrder: p.sortOrder ?? idx + 1,
    isFeatured: p.isFeatured ?? false,
    isPublished: p.isPublished ?? true,
    updatedAt: BASELINE_TIMESTAMP,
  }));
}

export function getBaselineMediaAssets(): Array<
  Omit<typeof mediaAssets.$inferSelect, 'dataBase64'> & { usedIn: string[] }
> {
  const baseline = getBaselinePublicSiteData();
  return BASELINE_MEDIA_ASSETS_SEED.map((item, idx) => {
    const usedIn: string[] = [];
    for (const p of baseline.products) {
      if (p.isPublished && p.imageUrl === item.url) {
        usedIn.push(`Product: ${p.name}`);
      }
    }
    for (const pr of baseline.projects) {
      if (
        pr.isPublished &&
        (pr.coverImageUrl === item.url || pr.galleryImages.includes(item.url))
      ) {
        usedIn.push(`Project: ${pr.title}`);
      }
    }
    for (const s of baseline.sections) {
      if (s.isActive && s.mediaUrl === item.url) {
        usedIn.push(`Section: Slide ${s.slideNumber}`);
      }
    }
    if (baseline.config.logoUrl === item.url) {
      usedIn.push('Settings: Brand Logo');
    }
    return {
      id: idx + 1,
      filename: item.filename,
      folder: item.folder,
      mimeType: item.mimeType,
      sizeBytes: resolveLocalAssetSize(item.url),
      url: item.url,
      uploadedBy: 'system@marassibrick.com',
      createdAt: BASELINE_TIMESTAMP,
      usedIn,
    };
  });
}

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeedInternal().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

export async function runSeedForce(): Promise<void> {
  await runSeedInternal();
}

async function runSeedInternal(): Promise<void> {
  const [{ value: sectionCount }] = await db
    .select({ value: count() })
    .from(siteSections);

  if (sectionCount === 0) {
    await db.insert(siteSections).values(BASELINE_SITE_SECTIONS_SEED);
  }

  const [{ value: configCount }] = await db.select({ value: count() }).from(siteConfig);
  if (configCount === 0) {
    await db.insert(siteConfig).values(BASELINE_SITE_CONFIG_SEED);
  }

  const [{ value: productCount }] = await db.select({ value: count() }).from(products);
  if (productCount === 0) {
    await db.insert(products).values(BASELINE_PRODUCTS_SEED);
  }

  const [{ value: projectCount }] = await db.select({ value: count() }).from(projects);
  if (projectCount === 0) {
    await db.insert(projects).values(BASELINE_PROJECTS_SEED);
  }

  const [{ value: licenseCount }] = await db.select({ value: count() }).from(licenses);
  if (licenseCount === 0) {
    await db.insert(licenses).values(BASELINE_LICENSES_SEED);
  }

  const [{ value: seoCount }] = await db.select({ value: count() }).from(seoSettings);
  if (seoCount === 0) {
    await db.insert(seoSettings).values(BASELINE_SEO_SETTINGS_SEED);
  }

  await ensureMarassiStrategyKeywords();

  const [{ value: mediaCount }] = await db.select({ value: count() }).from(mediaAssets);
  if (mediaCount === 0) {
    await db.insert(mediaAssets).values(
      BASELINE_MEDIA_ASSETS_SEED.map((item) => ({
        filename: item.filename,
        folder: item.folder,
        mimeType: item.mimeType,
        sizeBytes: resolveLocalAssetSize(item.url),
        url: item.url,
        dataBase64: '',
        uploadedBy: 'system@marassibrick.com',
      }))
    );
  }

  await ensureDeliveryRatesSeeded();
}

export const BASELINE_DELIVERY_RATES_SEED: Array<typeof deliveryRates.$inferInsert> = [
  {
    zoneNameAr: 'مدينة الصف والجيزة الجنوبية (نطاق المصنع)',
    zoneNameEn: 'El Saff & South Giza (Factory Zone)',
    governorateAr: 'الجيزة',
    governorateEn: 'Giza',
    vehicleTypeAr: 'سيارة جامبو / نقل متوسط',
    vehicleTypeEn: 'Jumbo / Medium Truck',
    pricingMode: 'per_trip',
    rateEgp: 2200,
    unloadingFeeEgp: 350,
    maxUnitsPerTrip: 6000,
    maxTonsPerTrip: 18,
    estimatedTimeAr: 'نفس اليوم (2 – 4 ساعات)',
    estimatedTimeEn: 'Same day (2 – 4 hours)',
    notes: 'توريد مباشر من مصنع مراسي بالمنطقة الصناعية بالصف',
    sortOrder: 1,
    isActive: true,
  },
  {
    zoneNameAr: 'القاهرة الجديدة والعاصمة الإدارية والتجمع',
    zoneNameEn: 'New Cairo, New Capital & 5th Settlement',
    governorateAr: 'القاهرة',
    governorateEn: 'Cairo',
    vehicleTypeAr: 'شاحنة مرسيدس / تريلا ونش',
    vehicleTypeEn: 'Mercedes Heavy Truck / Crane',
    pricingMode: 'per_trip',
    rateEgp: 3800,
    unloadingFeeEgp: 500,
    maxUnitsPerTrip: 12000,
    maxTonsPerTrip: 32,
    estimatedTimeAr: 'نفس اليوم (3 – 5 ساعات)',
    estimatedTimeEn: 'Same day (3 – 5 hours)',
    notes: 'مجهز للكمبوندات والمواقع الكبرى بالتنسيق مع الأمن',
    sortOrder: 2,
    isActive: true,
  },
  {
    zoneNameAr: '6 أكتوبر والشيخ زايد وحدائق أكتوبر',
    zoneNameEn: '6th of October & Sheikh Zayed',
    governorateAr: 'الجيزة',
    governorateEn: 'Giza',
    vehicleTypeAr: 'شاحنة مرسيدس / تريلا',
    vehicleTypeEn: 'Mercedes Heavy Truck',
    pricingMode: 'per_trip',
    rateEgp: 4200,
    unloadingFeeEgp: 500,
    maxUnitsPerTrip: 12000,
    maxTonsPerTrip: 32,
    estimatedTimeAr: 'نفس اليوم / 24 ساعة',
    estimatedTimeEn: 'Same day / 24h',
    notes: 'يشمل محور الضبعة والطريق الدائري الإقليمي',
    sortOrder: 3,
    isActive: true,
  },
  {
    zoneNameAr: 'السويس والعين السخنة والعاشر من رمضان',
    zoneNameEn: 'Suez, Ain Sokhna & 10th of Ramadan',
    governorateAr: 'السويس / الشرقية',
    governorateEn: 'Suez / Sharqia',
    vehicleTypeAr: 'تريلا نقل ثقيل مرسيدس',
    vehicleTypeEn: 'Mercedes Heavy Trailer',
    pricingMode: 'per_trip',
    rateEgp: 5400,
    unloadingFeeEgp: 600,
    maxUnitsPerTrip: 14000,
    maxTonsPerTrip: 36,
    estimatedTimeAr: 'خلال 24 ساعة',
    estimatedTimeEn: 'Within 24 hours',
    notes: 'تغطية المنطقة الاقتصادية والمشروعات الصناعية والمنتجعات',
    sortOrder: 4,
    isActive: true,
  },
  {
    zoneNameAr: 'الإسكندرية وبرج العرب الجديدة',
    zoneNameEn: 'Alexandria & New Borg El Arab',
    governorateAr: 'الإسكندرية',
    governorateEn: 'Alexandria',
    vehicleTypeAr: 'تريلا مرسيدس خطوط طويلة',
    vehicleTypeEn: 'Long-Haul Mercedes Trailer',
    pricingMode: 'per_trip',
    rateEgp: 7800,
    unloadingFeeEgp: 700,
    maxUnitsPerTrip: 15000,
    maxTonsPerTrip: 38,
    estimatedTimeAr: '24 – 36 ساعة',
    estimatedTimeEn: '24 – 36 hours',
    notes: 'رحلات منتظمة للمناطق اللوجستية والسكنية بالإسكندرية',
    sortOrder: 5,
    isActive: true,
  },
  {
    zoneNameAr: 'الساحل الشمالي والعلمين الجديدة',
    zoneNameEn: 'North Coast & New Alamein',
    governorateAr: 'مطروح',
    governorateEn: 'Matrouh',
    vehicleTypeAr: 'تريلا مرسيدس مجهزة ونش',
    vehicleTypeEn: 'Crane-Equipped Mercedes Trailer',
    pricingMode: 'per_trip',
    rateEgp: 9200,
    unloadingFeeEgp: 800,
    maxUnitsPerTrip: 15000,
    maxTonsPerTrip: 38,
    estimatedTimeAr: '24 – 48 ساعة',
    estimatedTimeEn: '24 – 48 hours',
    notes: 'توريد منتظم لمنتجعات سيدي عبد الرحمن ورأس الحكمة والعلمين',
    sortOrder: 6,
    isActive: true,
  },
  {
    zoneNameAr: 'محافظات الدلتا (المنصورة - طنطا - بنها)',
    zoneNameEn: 'Delta Governorates (Mansoura, Tanta, Banha)',
    governorateAr: 'الدلتا',
    governorateEn: 'Delta Region',
    vehicleTypeAr: 'شاحنة مرسيدس مزدوجة',
    vehicleTypeEn: 'Mercedes Double-Axle Truck',
    pricingMode: 'per_1000',
    rateEgp: 620,
    unloadingFeeEgp: 450,
    maxUnitsPerTrip: 12000,
    maxTonsPerTrip: 32,
    estimatedTimeAr: '24 ساعة',
    estimatedTimeEn: '24 hours',
    notes: 'تسعير مرن لكل 1000 طوبة حسب الكمية المحملة',
    sortOrder: 7,
    isActive: true,
  },
  {
    zoneNameAr: 'بني سويف والفيوم والمنيا (شمال الصعيد)',
    zoneNameEn: 'Beni Suef, Fayoum & Minya (North Upper Egypt)',
    governorateAr: 'شمال الصعيد',
    governorateEn: 'Upper Egypt',
    vehicleTypeAr: 'شاحنة مرسيدس / تريلا',
    vehicleTypeEn: 'Mercedes Heavy Truck',
    pricingMode: 'per_trip',
    rateEgp: 4800,
    unloadingFeeEgp: 500,
    maxUnitsPerTrip: 13000,
    maxTonsPerTrip: 34,
    estimatedTimeAr: 'نفس اليوم / 24 ساعة',
    estimatedTimeEn: 'Same day / 24h',
    notes: 'ربط مباشر عبر الطريق الصحراوي الشرقي من الصف',
    sortOrder: 8,
    isActive: true,
  },
];

export function getBaselineDeliveryRates(): Array<typeof deliveryRates.$inferSelect> {
  return BASELINE_DELIVERY_RATES_SEED.map((r, idx) => ({
    id: idx + 1,
    zoneNameAr: r.zoneNameAr,
    zoneNameEn: r.zoneNameEn,
    governorateAr: r.governorateAr ?? '',
    governorateEn: r.governorateEn ?? '',
    vehicleTypeAr: r.vehicleTypeAr ?? 'شاحنة مرسيدس / تريلا',
    vehicleTypeEn: r.vehicleTypeEn ?? 'Mercedes Heavy Truck',
    pricingMode: r.pricingMode ?? 'per_trip',
    rateEgp: r.rateEgp ?? 0,
    unloadingFeeEgp: r.unloadingFeeEgp ?? 0,
    maxUnitsPerTrip: r.maxUnitsPerTrip ?? 10000,
    maxTonsPerTrip: r.maxTonsPerTrip ?? 30,
    estimatedTimeAr: r.estimatedTimeAr ?? 'نفس اليوم / 24 ساعة',
    estimatedTimeEn: r.estimatedTimeEn ?? 'Same day / 24h',
    notes: r.notes ?? '',
    sortOrder: r.sortOrder ?? idx + 1,
    isActive: r.isActive ?? true,
    updatedAt: BASELINE_TIMESTAMP,
  }));
}

export async function ensureDeliveryRatesSeeded(): Promise<void> {
  const [{ value: rateCount }] = await db
    .select({ value: count() })
    .from(deliveryRates);

  if (rateCount > 0) return;

  await db.insert(deliveryRates).values(BASELINE_DELIVERY_RATES_SEED);
}

export const MARASSI_STRATEGY_KEYWORDS: Array<{
  keyword: string;
  language: 'ar' | 'en';
  country: string;
  city: string;
  searchIntent: string;
  keywordCluster: string;
  isPrimary: boolean;
  secondaryKeywords: string;
  targetRoute: string;
}> = [
  // Arabic Strategy Keywords (8) — zero fabricated search volume or difficulty
  {
    keyword: 'مصنع طوب إسمنتي',
    language: 'ar',
    country: 'EG',
    city: 'الصف / الجيزة',
    searchIntent: 'Commercial',
    keywordCluster: 'المصنع والتصنيع المحلي',
    isPrimary: true,
    secondaryKeywords: 'مصانع الطوب الأسمنتي في مصر, شركة مراسي للطوب',
    targetRoute: '/',
  },
  {
    keyword: 'طوب إسمنتي آلي',
    language: 'ar',
    country: 'EG',
    city: 'القاهرة الكبرى',
    searchIntent: 'Commercial',
    keywordCluster: 'المنتجات الأساسية',
    isPrimary: true,
    secondaryKeywords: 'طوب أسمنتي مصمت 25×12×6, طوب آلي متناسق',
    targetRoute: '/products/solid-standard',
  },
  {
    keyword: 'طوب خرساني',
    language: 'ar',
    country: 'EG',
    city: 'الجيزة',
    searchIntent: 'Commercial',
    keywordCluster: 'البلوك والمنتجات الخرسانية',
    isPrimary: true,
    secondaryKeywords: 'بلوك خرساني مفرغ 20 سم, بلوك إنشائي',
    targetRoute: '/products/hollow-20',
  },
  {
    keyword: 'أسعار الطوب الإسمنتي',
    language: 'ar',
    country: 'EG',
    city: 'القاهرة والجيزة',
    searchIntent: 'Transactional',
    keywordCluster: 'عروض الأسعار والتوريد',
    isPrimary: true,
    secondaryKeywords: 'سعر ألف طوبة أسمنتي, طلب عرض سعر طوب',
    targetRoute: '/#catalog',
  },
  {
    keyword: 'توريد طوب إسمنتي',
    language: 'ar',
    country: 'EG',
    city: 'جميع المحافظات',
    searchIntent: 'Transactional',
    keywordCluster: 'عروض الأسعار والتوريد',
    isPrimary: true,
    secondaryKeywords: 'توريد طوب للمشاريع, نقل طوب بالونش',
    targetRoute: '/#calculator',
  },
  {
    keyword: 'مقاسات الطوب الإسمنتي',
    language: 'ar',
    country: 'EG',
    city: '',
    searchIntent: 'Informational',
    keywordCluster: 'المواصفات الفنية والقياسية',
    isPrimary: true,
    secondaryKeywords: 'طوب أسمنتي دوبل 25×12×12, أبعاد الطوب الآلي',
    targetRoute: '/products/solid-double',
  },
  {
    keyword: 'مصنع طوب في الصف',
    language: 'ar',
    country: 'EG',
    city: 'مدينة الصف',
    searchIntent: 'Local',
    keywordCluster: 'المصنع والتصنيع المحلي',
    isPrimary: true,
    secondaryKeywords: 'المنطقة الصناعية بالصف, مصنع مراسي بالصف',
    targetRoute: '/about',
  },
  {
    keyword: 'مقاومة ضغط الطوب الإسمنتي',
    language: 'ar',
    country: 'EG',
    city: '',
    searchIntent: 'Informational',
    keywordCluster: 'المواصفات الفنية والقياسية',
    isPrimary: true,
    secondaryKeywords: 'طوب إجهاد 18 ميجاباسكال, اختبار كسر الطوب',
    targetRoute: '/products/solid-heavy',
  },
  // English Strategy Keywords (5) — zero fabricated search volume or difficulty
  {
    keyword: 'Cement Blocks Manufacturer Egypt',
    language: 'en',
    country: 'EG',
    city: 'El Saff / Giza',
    searchIntent: 'Commercial',
    keywordCluster: 'Factory & B2B Export',
    isPrimary: true,
    secondaryKeywords: 'Automated cement brick plant Egypt, Marassi Brick',
    targetRoute: '/',
  },
  {
    keyword: 'Concrete Blocks Supplier Egypt',
    language: 'en',
    country: 'EG',
    city: 'Cairo & Alexandria',
    searchIntent: 'Commercial',
    keywordCluster: 'Core Concrete Products',
    isPrimary: true,
    secondaryKeywords: 'Hollow concrete block 20cm supplier, masonry blocks Egypt',
    targetRoute: '/products/hollow-20',
  },
  {
    keyword: 'Concrete Block Factory Egypt',
    language: 'en',
    country: 'EG',
    city: 'El Saff Industrial Zone',
    searchIntent: 'Local',
    keywordCluster: 'Factory & B2B Export',
    isPrimary: true,
    secondaryKeywords: 'El Saff cement factory, automated brick lines Egypt',
    targetRoute: '/about',
  },
  {
    keyword: 'Cement Blocks Supplier',
    language: 'en',
    country: 'EG',
    city: 'New Capital & North Coast',
    searchIntent: 'Transactional',
    keywordCluster: 'Supply & Logistics',
    isPrimary: true,
    secondaryKeywords: 'Bulk cement bricks delivery, solid cement bricks 25x12x6',
    targetRoute: '/products/solid-standard',
  },
  {
    keyword: 'Concrete Blocks Specifications',
    language: 'en',
    country: 'EG',
    city: '',
    searchIntent: 'Informational',
    keywordCluster: 'Technical Specifications',
    isPrimary: true,
    secondaryKeywords: 'Masonry compressive strength MPa, ECP 203 cement brick specs',
    targetRoute: '/products/solid-heavy',
  },
];

export async function ensureMarassiStrategyKeywords(): Promise<number> {
  const existing = await db.select().from(seoKeywords);
  const existingLower = new Set(
    existing.map((row) => row.keyword.trim().toLowerCase())
  );
  const missing = MARASSI_STRATEGY_KEYWORDS.filter(
    (item) => !existingLower.has(item.keyword.trim().toLowerCase())
  );
  if (missing.length === 0) return 0;

  await db.insert(seoKeywords).values(
    missing.map((item) => ({
      keyword: item.keyword,
      language: item.language,
      country: item.country,
      city: item.city,
      searchIntent: item.searchIntent,
      keywordCluster: item.keywordCluster,
      isPrimary: item.isPrimary,
      secondaryKeywords: item.secondaryKeywords,
      targetRoute: item.targetRoute,
      monthlyVolume: 0,
      keywordDifficulty: null,
      currentRank: 0,
      previousRank: 0,
      clicks: 0,
      impressions: 0,
      ctr: 0,
      dataSource: 'Marassi Strategy',
      positionHistoryJson: '[]',
    }))
  );
  return missing.length;
}

export function getBaselineSeoKeywords(): Array<typeof seoKeywords.$inferSelect> {
  return MARASSI_STRATEGY_KEYWORDS.map((item, idx) => ({
    id: idx + 1,
    keyword: item.keyword,
    language: item.language,
    country: item.country,
    city: item.city,
    searchIntent: item.searchIntent,
    keywordCluster: item.keywordCluster,
    isPrimary: item.isPrimary,
    secondaryKeywords: item.secondaryKeywords,
    targetRoute: item.targetRoute,
    monthlyVolume: 0,
    keywordDifficulty: null,
    currentRank: 0,
    previousRank: 0,
    clicks: 0,
    impressions: 0,
    ctr: 0,
    dataSource: 'Marassi Strategy',
    positionHistoryJson: '[]',
    lastSyncedAt: null,
    updatedAt: BASELINE_TIMESTAMP,
    createdAt: BASELINE_TIMESTAMP,
  }));
}

