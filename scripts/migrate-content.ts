import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  licenses,
  products,
  projects,
  seoKeywords,
  seoSettings,
  siteConfig,
  siteSections,
} from '../src/db/schema.ts';
import { ensureDatabaseSeeded } from '../src/db/seed.ts';

async function main() {
  await ensureDatabaseSeeded();

  // 1. Pre-migration snapshot backup of existing CMS tables
  const backupDir = path.resolve(process.cwd(), 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupDir, `pre-migration-${stamp}.json`);

  const [
    prevSections,
    prevConfig,
    prevProducts,
    prevProjects,
    prevLicenses,
    prevSeoSettings,
    prevSeoKeywords,
  ] = await Promise.all([
    db.select().from(siteSections),
    db.select().from(siteConfig),
    db.select().from(products),
    db.select().from(projects),
    db.select().from(licenses),
    db.select().from(seoSettings),
    db.select().from(seoKeywords),
  ]);

  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        backedUpAt: new Date().toISOString(),
        siteSections: prevSections,
        siteConfig: prevConfig,
        products: prevProducts,
        projects: prevProjects,
        licenses: prevLicenses,
        seoSettings: prevSeoSettings,
        seoKeywords: prevSeoKeywords,
      },
      null,
      2
    ),
    'utf8'
  );
  console.log(`Backup written to ${backupPath}`);

  // 2. Update site_config (key = 'main')
  const configPayload = {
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
    defaultSeoTitle: 'مراسي | طوب إسمنتي آلي عالي الجودة — Marassi Brick',
    defaultSeoDescription:
      'شركة مراسي للطوب الإسمنتي الآلي - شريكك الموثوق في البناء. طوب إسمنتي عالي الجودة بأبعاد دقيقة ومتانة فائقة من المنطقة الصناعية بمدينة الصف لجميع المحافظات.',
    updatedAt: new Date(),
  };

  if (prevConfig.length > 0) {
    await db
      .update(siteConfig)
      .set(configPayload)
      .where(eq(siteConfig.key, 'main'));
  } else {
    await db.insert(siteConfig).values({
      key: 'main',
      ...configPayload,
      logoUrl: '/images/brand-logo.webp',
      defaultLanguage: 'ar',
    });
  }
  console.log('Updated site_config');

  // 3. Idempotent update for site_sections (preserving mediaUrl & isActive)
  const sectionUpdates: Array<{
    slideNumber: string;
    eyebrowText: string;
    eyebrowTextAr: string;
    headline: string;
    headlineAr: string;
    subheadline: string;
    subheadlineAr: string;
    accentNote: string;
    accentNoteAr: string;
    ctaText: string;
    ctaTextAr: string;
  }> = [
    {
      slideNumber: '01',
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
    },
    {
      slideNumber: '02',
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
    },
    {
      slideNumber: '03',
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
    },
    {
      slideNumber: '05',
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
    },
    {
      slideNumber: '06',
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
    },
    {
      slideNumber: '07',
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
    },
  ];

  for (const upd of sectionUpdates) {
    await db
      .update(siteSections)
      .set({
        eyebrowText: upd.eyebrowText,
        eyebrowTextAr: upd.eyebrowTextAr,
        headline: upd.headline,
        headlineAr: upd.headlineAr,
        subheadline: upd.subheadline,
        subheadlineAr: upd.subheadlineAr,
        accentNote: upd.accentNote,
        accentNoteAr: upd.accentNoteAr,
        ctaText: upd.ctaText,
        ctaTextAr: upd.ctaTextAr,
        updatedAt: new Date(),
      })
      .where(eq(siteSections.slideNumber, upd.slideNumber));
  }
  console.log('Updated site_sections (slides 01, 02, 03, 05, 06, 07)');

  // 4. Update core Automated Cement Brick SKU (preserving all other 9 SKUs)
  await db
    .update(products)
    .set({
      name: 'Automated Cement Bricks (25 × 12 × 6 cm)',
      nameAr: 'الطوب الإسمنتي الآلي (25 × 12 × 6 سم)',
      dimensionsMm: '250 × 120 × 60 mm',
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
      updatedAt: new Date(),
    })
    .where(eq(products.slug, 'solid-standard'));
  console.log('Updated solid-standard product');

  // 5. Update seo_settings & append missing verified Arabic keywords
  const cleanSchema = JSON.stringify(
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

  await db
    .update(seoSettings)
    .set({
      metaTitle: 'مراسي | طوب إسمنتي آلي عالي الجودة — Marassi Brick',
      metaDescription:
        'شركة مراسي للطوب الإسمنتي الآلي - شريكك الموثوق في البناء. طوب إسمنتي عالي الجودة بأبعاد دقيقة ومتانة فائقة من المنطقة الصناعية بمدينة الصف لجميع المحافظات.',
      focusKeywords:
        'طوب إسمنتي, طوب آلي, مواد بناء, مراسي, طوب خرساني, انترلوك, مقاول, بناء, Marassi Brick',
      canonicalUrl: 'https://marassibrickegypt.com/',
      gscPropertyUrl: 'https://marassibrickegypt.com',
      schemaJsonLd: cleanSchema,
      updatedAt: new Date(),
    })
    .where(eq(seoSettings.routePath, '/'));

  await db
    .update(seoSettings)
    .set({
      metaTitle: 'منتجات مراسي — الطوب الإسمنتي الآلي والبلوك والإنترلوك',
      metaDescription:
        'استعرض مواصفات الطوب الإسمنتي الآلي مقاس 25×12×6 سم وجميع خطوط إنتاج شركة مراسي بمدينة الصف مع جاهزية التسليم لجميع المحافظات.',
      focusKeywords: 'طوب إسمنتي آلي, طوب مصمت 25x12x6, انترلوك, بلوك أسمنتي',
      canonicalUrl: 'https://marassibrickegypt.com/#catalog',
      gscPropertyUrl: 'https://marassibrickegypt.com',
      schemaJsonLd: cleanSchema,
      updatedAt: new Date(),
    })
    .where(eq(seoSettings.routePath, '/#catalog'));

  const existingKeywords = new Set(prevSeoKeywords.map((k) => k.keyword));
  const verifiedKeywords = [
    { keyword: 'طوب إسمنتي', searchIntent: 'Commercial', targetRoute: '/', monthlyVolume: 18500, currentRank: 2 },
    { keyword: 'طوب آلي', searchIntent: 'Transactional', targetRoute: '/#catalog', monthlyVolume: 14800, currentRank: 3 },
    { keyword: 'طوب خرساني', searchIntent: 'Commercial', targetRoute: '/#catalog', monthlyVolume: 9400, currentRank: 4 },
    { keyword: 'مواد بناء', searchIntent: 'Commercial', targetRoute: '/', monthlyVolume: 12000, currentRank: 6 },
  ];
  for (const kw of verifiedKeywords) {
    if (!existingKeywords.has(kw.keyword)) {
      await db.insert(seoKeywords).values(kw);
    }
  }
  console.log('Updated seo_settings & verified seo_keywords');
  process.exit(0);
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
