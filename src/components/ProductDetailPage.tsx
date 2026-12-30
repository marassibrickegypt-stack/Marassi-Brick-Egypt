import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Layers,
  Phone,
  RotateCcw,
} from 'lucide-react';
import { UI_COPY } from '../data/marassiData';
import { applyClientSeoTags } from '../lib/clientSeo';
import {
  parseBreadcrumbs,
  parseHreflangList,
  parseInternalLinks,
} from '../lib/seoIntelligence';
import type {
  DbSeoSetting,
  DbSiteConfig,
  Language,
  ProductCategory,
  ProductItem,
  PublicTheme,
  QuoteDraft,
  SectionId,
} from '../types/marassi';
import { ResponsiveImage } from './ResponsiveImage';
import { TopBar } from './TopBar';

interface ProductDetailPageProps {
  language: Language;
  theme: PublicTheme;
  products: ProductItem[];
  productSlug: string;
  config?: DbSiteConfig | null;
  seo?: DbSeoSetting[];
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onBackHome: (targetSection?: SectionId) => void;
  onOpenProduct: (slug: string, dbId?: number) => void;
  onOpenRoute?: (routePath: string) => void;
  onCalculateForProduct: (slug: string) => void;
  onAttachQuote: (draft: QuoteDraft) => void;
}

const CATEGORY_LABELS: Record<ProductCategory, { ar: string; en: string }> = {
  brick: { ar: 'الطوب الأسمنتي المصمت', en: 'Solid Cement Bricks' },
  block: { ar: 'البلوك الأسمنتي المفرغ والعازل', en: 'Hollow & Thermal Blocks' },
  interlock: { ar: 'بلاط الإنترلوك', en: 'Interlock Pavers' },
  curbstone: { ar: 'بلدورات الطرق والحدائق', en: 'Concrete Curbstones' },
};

export function ProductDetailPage({
  language,
  theme,
  products,
  productSlug,
  config,
  seo,
  onToggleLanguage,
  onToggleTheme,
  onBackHome,
  onOpenProduct,
  onOpenRoute,
  onCalculateForProduct,
  onAttachQuote,
}: ProductDetailPageProps) {
  const copy = UI_COPY[language];
  const isLight = theme === 'light';

  const product =
    products.find((p) => p.id === productSlug) ?? products[0];

  const [mode, setMode] = useState<'area' | 'wall'>('area');
  const [areaInput, setAreaInput] = useState('250');
  const [wallLength, setWallLength] = useState('25');
  const [wallHeight, setWallHeight] = useState('3');
  const [wastagePercent, setWastagePercent] = useState(5);

  useEffect(() => {
    if (!product) return;
    const routeSeo = seo?.find((s) => s.routePath === `/products/${product.id}`);
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const canonicalUrl =
      routeSeo?.canonicalUrl?.trim() ||
      (origin ? `${origin}/products/${encodeURIComponent(product.id)}` : '');
    const title =
      routeSeo?.metaTitle?.trim() ||
      product.seoTitle ||
      `${product.name[language]} | Marassi Brick`;
    const description =
      routeSeo?.metaDescription?.trim() ||
      product.seoDescription ||
      product.description[language];
    const ogImageUrl = routeSeo?.ogImageUrl?.trim() || product.image;
    const schemaJsonLd =
      routeSeo?.schemaJsonLd?.trim() ||
      JSON.stringify(
        {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'Product',
              name: product.name[language],
              description,
              image: ogImageUrl.startsWith('http') ? ogImageUrl : `${origin}${ogImageUrl}`,
              sku: product.id,
              brand: { '@type': 'Brand', name: 'Marassi Brick' },
              url: canonicalUrl,
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                {
                  '@type': 'ListItem',
                  position: 1,
                  name: language === 'ar' ? 'الرئيسية' : 'Home',
                  item: `${origin}/`,
                },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: product.name[language],
                  item: canonicalUrl,
                },
              ],
            },
          ],
        },
        null,
        2
      );

    const combinedKw = [
      routeSeo?.focusKeywords || '',
      routeSeo?.secondaryKeywords || '',
    ]
      .join(',')
      .split(/[,،]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ');

    applyClientSeoTags({
      title,
      description,
      keywords: combinedKw || undefined,
      canonicalUrl,
      ogType: routeSeo?.ogType || 'product',
      ogTitle: routeSeo?.ogTitle || title,
      ogDescription: routeSeo?.ogDescription || description,
      ogImageUrl,
      ogImageAlt: routeSeo?.imageAltText || product.name[language],
      ogLocale: language === 'ar' ? 'ar_EG' : 'en_US',
      twitterCard: routeSeo?.twitterCard || 'summary_large_image',
      twitterTitle: routeSeo?.twitterTitle || routeSeo?.ogTitle || title,
      twitterDescription:
        routeSeo?.twitterDescription || routeSeo?.ogDescription || description,
      twitterImageUrl: routeSeo?.twitterImageUrl || ogImageUrl,
      robots: routeSeo?.noindex ? 'noindex, nofollow' : 'index, follow',
      schemaJsonLd,
      breadcrumbs: parseBreadcrumbs(routeSeo?.breadcrumbsJson),
      hreflangTags: (() => {
        const parsed = parseHreflangList(routeSeo?.hreflangJson);
        if (parsed.length > 0) return parsed;
        return canonicalUrl
          ? [
              { lang: 'ar-EG', url: canonicalUrl },
              { lang: 'en', url: canonicalUrl },
              { lang: 'x-default', url: canonicalUrl },
            ]
          : [];
      })(),
    });
  }, [product, seo, language]);

  const routeSeo = product
    ? seo?.find((s) => s.routePath === `/products/${product.id}`)
    : undefined;
  const configuredInternalLinks = parseInternalLinks(routeSeo?.internalLinksJson);

  if (!product) {
    return (
      <div
        className={`min-h-screen flex flex-col items-center justify-center p-6 ${
          isLight ? 'bg-white text-slate-900' : 'bg-[#121212] text-white'
        }`}
      >
        <p className="text-sm mb-4">
          {language === 'ar' ? 'المنتج غير متوفر.' : 'Product not found.'}
        </p>
        <button
          type="button"
          onClick={() => onBackHome('catalog')}
          className="px-5 py-2.5 text-xs font-medium bg-[#E02E3D] text-white cursor-pointer"
        >
          {language === 'ar' ? 'العودة للرئيسية' : 'Back to Home'}
        </button>
      </div>
    );
  }

  const categoryProducts = products.filter((p) => p.category === product.category);
  const availableCategories = (
    ['brick', 'block', 'interlock', 'curbstone'] as ProductCategory[]
  ).filter((cat) => products.some((p) => p.category === cat));

  const rawArea =
    mode === 'area'
      ? Math.max(0, Number(areaInput) || 0)
      : Math.max(0, (Number(wallLength) || 0) * (Number(wallHeight) || 0));
  const multiplier = 1 + wastagePercent / 100;
  const totalUnits = Math.ceil(rawArea * product.unitsPerSqm * multiplier);
  const totalPallets =
    totalUnits > 0 ? Math.ceil(totalUnits / product.unitsPerPallet) : 0;
  const totalTons = Number(((totalUnits * product.weightKg) / 1000).toFixed(1));

  const BackArrow = language === 'ar' ? ArrowRight : ArrowLeft;
  const ForwardArrow = language === 'ar' ? ArrowLeft : ArrowRight;

  const extraTechLines = (product.technicalSpecs || '')
    .split(/\r?\n|\|/)
    .map((line) => line.trim())
    .filter(Boolean);

  const specRows = [
    {
      label: copy.catalogDimensions,
      value: product.dimensionsCm,
      ltr: true,
    },
    {
      label: copy.catalogStrength,
      value: `${product.strengthMpa} MPa`,
      ltr: true,
    },
    {
      label: language === 'ar' ? 'وزن الوحدة التقريبي' : 'Unit Weight',
      value: `${product.weightKg} kg`,
      ltr: true,
    },
    {
      label: copy.catalogUnitsSqm,
      value: `${product.unitsPerSqm}`,
      ltr: true,
    },
    {
      label: copy.catalogPalletSize,
      value: product.unitsPerPallet.toLocaleString(),
      ltr: true,
    },
    {
      label: language === 'ar' ? 'خط الإنتاج' : 'Product Line',
      value: CATEGORY_LABELS[product.category][language],
      ltr: false,
    },
    {
      label: language === 'ar' ? 'الاستخدامات المعتمدة' : 'Applications',
      value: product.applications[language],
      ltr: false,
    },
    {
      label: language === 'ar' ? 'حالة التوريد' : 'Availability',
      value:
        product.stockStatus ||
        (language === 'ar' ? 'متاح للتوريد المباشر' : 'In Stock — Direct Dispatch'),
      ltr: false,
    },
  ];

  const handleAttachProductQuote = () => {
    if (rawArea <= 0) return;
    onAttachQuote({
      productId: product.id,
      dbProductId: product.dbId,
      productName: product.name[language],
      areaSqm: Number(rawArea.toFixed(1)),
      wastagePercent,
      totalUnits,
      totalPallets,
      totalTons,
      estimatedEgp: 0,
    });
  };

  return (
    <div
      className={`min-h-screen transition-colors duration-200 ${
        isLight
          ? 'bg-white text-slate-900 selection:bg-[#E02E3D] selection:text-white'
          : 'bg-[#121212] text-white selection:bg-[#E02E3D] selection:text-white'
      }`}
    >
      <TopBar
        language={language}
        theme={theme}
        activeSection="catalog"
        phoneDisplay={config?.phoneDisplay}
        logoUrl={config?.logoUrl}
        onToggleLanguage={onToggleLanguage}
        onToggleTheme={onToggleTheme}
        onNavigate={(sec) => onBackHome(sec)}
        onOpenMobileMenu={() => onBackHome('catalog')}
      />

      <main className="pt-28 pb-24 px-5 sm:px-8 lg:px-12 max-w-[1440px] mx-auto space-y-16">
        {/* Top Navigation & Category Switcher */}
        <div
          className={`flex flex-wrap items-center justify-between gap-4 pb-6 border-b ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => onBackHome('catalog')}
              className={`inline-flex items-center gap-2 font-medium transition-colors cursor-pointer ${
                isLight
                  ? 'text-slate-700 hover:text-[#E02E3D]'
                  : 'text-white/75 hover:text-[#E02E3D]'
              }`}
            >
              <BackArrow className="w-4 h-4" aria-hidden="true" />
              <span>
                {language === 'ar' ? 'العودة لخطوط المنتجات' : 'Back to Products'}
              </span>
            </button>
            <span className={isLight ? 'text-slate-300' : 'text-white/25'}>/</span>
            <span className={isLight ? 'text-slate-500' : 'text-white/55'}>
              {CATEGORY_LABELS[product.category][language]}
            </span>
            <span className={isLight ? 'text-slate-300' : 'text-white/25'}>/</span>
            <span className="font-semibold text-[#E02E3D]">
              {product.name[language]}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {availableCategories.map((cat) => {
              const isActiveCat = cat === product.category;
              const firstInCat = products.find((p) => p.category === cat);
              if (!firstInCat) return null;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onOpenProduct(firstInCat.id, firstInCat.dbId)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    isActiveCat
                      ? 'bg-[#E02E3D] text-white'
                      : isLight
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-[#1a1a1a] text-white/65 hover:text-white border border-white/10'
                  }`}
                >
                  {CATEGORY_LABELS[cat][language]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Variant Switcher within the Same Category */}
        {categoryProducts.length > 1 && (
          <div className="space-y-2.5">
            <div
              className={`text-xs font-medium flex items-center gap-2 ${
                isLight ? 'text-slate-500' : 'text-white/55'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
              <span>
                {language === 'ar'
                  ? 'المقاسات والأنواع المتوفرة في هذا القسم'
                  : 'Available Sizes & Grades in this Category'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {categoryProducts.map((variant) => {
                const selected = variant.id === product.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => onOpenProduct(variant.id, variant.dbId)}
                    className={`px-4 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#E02E3D] bg-[#E02E3D]/10 text-[#E02E3D] font-semibold'
                        : isLight
                          ? 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                          : 'border-white/15 bg-[#161616] text-white/75 hover:border-white/40'
                    }`}
                  >
                    {variant.shortName[language]}
                    <span
                      dir="ltr"
                      className={`ms-2 font-mono-num text-[11px] ${
                        selected
                          ? 'text-[#E02E3D]'
                          : isLight
                            ? 'text-slate-400'
                            : 'text-white/40'
                      }`}
                    >
                      ({variant.strengthMpa} MPa)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Split Product Showcase */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6">
            <div
              className={`aspect-[4/3] overflow-hidden border ${
                isLight
                  ? 'bg-slate-100 border-slate-200'
                  : 'bg-[#161616] border-white/10'
              }`}
            >
              <ResponsiveImage
                src={product.image}
                alt={routeSeo?.imageAltText?.trim() || product.name[language]}
                width={880}
                height={660}
                sizes="(max-width: 1023px) 100vw, 50vw"
                priority="eager"
                fetchPriority="high"
                className="w-full h-full object-cover object-center"
              />
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
                <span
                  className={`text-xs font-medium ${
                    isLight ? 'text-slate-500' : 'text-white/60'
                  }`}
                >
                  {CATEGORY_LABELS[product.category][language]}
                  {product.stockStatus ? ` · ${product.stockStatus}` : ''}
                </span>
              </div>

              <h1
                className={`text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight text-balance ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {language === 'ar' && routeSeo?.h1Heading?.trim()
                  ? routeSeo.h1Heading.trim()
                  : product.name[language]}
              </h1>

              <p
                className={`text-sm sm:text-base leading-relaxed max-w-xl ${
                  isLight ? 'text-slate-600' : 'text-white/70'
                }`}
              >
                {product.description[language]}
              </p>
            </div>

            {/* Key Engineering Highlights (Zero Prices) */}
            <div
              className={`grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-y ${
                isLight ? 'border-slate-200' : 'border-white/10'
              }`}
            >
              <div>
                <div
                  className={`text-[11px] ${
                    isLight ? 'text-slate-500' : 'text-white/50'
                  }`}
                >
                  {copy.catalogDimensions}
                </div>
                <div
                  dir="ltr"
                  className={`text-sm font-mono-num font-semibold mt-1 ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {product.dimensionsCm}
                </div>
              </div>
              <div>
                <div
                  className={`text-[11px] ${
                    isLight ? 'text-slate-500' : 'text-white/50'
                  }`}
                >
                  {copy.catalogStrength}
                </div>
                <div
                  dir="ltr"
                  className="text-sm font-mono-num font-semibold text-[#E02E3D] mt-1"
                >
                  {product.strengthMpa} MPa
                </div>
              </div>
              <div>
                <div
                  className={`text-[11px] ${
                    isLight ? 'text-slate-500' : 'text-white/50'
                  }`}
                >
                  {copy.catalogUnitsSqm}
                </div>
                <div
                  className={`text-sm font-mono-num font-semibold mt-1 ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {product.unitsPerSqm}
                </div>
              </div>
              <div>
                <div
                  className={`text-[11px] ${
                    isLight ? 'text-slate-500' : 'text-white/50'
                  }`}
                >
                  {copy.catalogPalletSize}
                </div>
                <div
                  className={`text-sm font-mono-num font-semibold mt-1 ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {product.unitsPerPallet.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div
                className={`text-xs font-medium ${
                  isLight ? 'text-slate-500' : 'text-white/50'
                }`}
              >
                {language === 'ar' ? 'مجالات الاستخدام' : 'Recommended Applications'}
              </div>
              <div className="flex items-center gap-2 text-xs sm:text-sm font-medium">
                <CheckCircle2
                  className="w-4 h-4 text-[#E02E3D] shrink-0"
                  aria-hidden="true"
                />
                <span>{product.applications[language]}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onBackHome('contacts')}
                className="inline-flex items-center gap-2.5 px-6 py-3 text-xs sm:text-sm font-medium bg-[#E02E3D] hover:bg-[#c82231] text-white transition-colors cursor-pointer"
              >
                <Phone className="w-4 h-4" aria-hidden="true" />
                <span>{copy.catalogGetInTouch}</span>
              </button>

              <button
                type="button"
                onClick={() => onCalculateForProduct(product.id)}
                className={`inline-flex items-center gap-2.5 px-5 py-3 text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                  isLight
                    ? 'border-slate-300 text-slate-800 hover:border-slate-900'
                    : 'border-white/20 text-white hover:border-white'
                }`}
              >
                <Calculator className="w-4 h-4 text-[#E02E3D]" aria-hidden="true" />
                <span>{copy.catalogCalculateBtn}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Detailed Specifications + Inline Product Estimator */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Technical Specifications Table */}
          <div className="lg:col-span-6 space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
              <h2
                className={`text-xl sm:text-2xl font-bold ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {language === 'ar'
                  ? 'بطاقة المواصفات الفنية الكاملة'
                  : 'Full Technical Specifications'}
              </h2>
            </div>

            <div
              className={`border divide-y ${
                isLight
                  ? 'bg-[#F8F9FA] border-slate-200 divide-slate-200'
                  : 'bg-[#161616] border-white/10 divide-white/10'
              }`}
            >
              {specRows.map((row) => (
                <div
                  key={row.label}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 text-xs sm:text-sm"
                >
                  <span className={isLight ? 'text-slate-600' : 'text-white/60'}>
                    {row.label}
                  </span>
                  <span
                    dir={row.ltr ? 'ltr' : undefined}
                    className={`font-medium text-end ${
                      row.ltr ? 'font-mono-num' : ''
                    } ${isLight ? 'text-slate-900' : 'text-white'}`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>

            {extraTechLines.length > 0 && (
              <div
                className={`p-5 border space-y-2 ${
                  isLight
                    ? 'bg-white border-slate-200'
                    : 'bg-[#161616] border-white/10'
                }`}
              >
                <div
                  className={`text-xs font-semibold ${
                    isLight ? 'text-slate-700' : 'text-white/80'
                  }`}
                >
                  {language === 'ar'
                    ? 'اشتراطات وملاحظات المختبر'
                    : 'Laboratory & Compliance Notes'}
                </div>
                <ul
                  className={`space-y-1.5 text-xs ${
                    isLight ? 'text-slate-600' : 'text-white/65'
                  }`}
                >
                  {extraTechLines.map((line) => (
                    <li key={line}>• {line}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Product-Specific Quantity Estimator (Zero Price Output) */}
          <div className="lg:col-span-6 space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
              <h2
                className={`text-xl sm:text-2xl font-bold ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {language === 'ar'
                  ? `احسب كمية ${product.shortName.ar}`
                  : `Estimate ${product.shortName.en} Quantity`}
              </h2>
            </div>

            <div
              className={`border p-6 space-y-6 ${
                isLight
                  ? 'bg-[#F8F9FA] border-slate-200'
                  : 'bg-[#161616] border-white/10'
              }`}
            >
              <div
                className={`grid grid-cols-2 gap-2 p-1 border ${
                  isLight
                    ? 'bg-white border-slate-200'
                    : 'bg-[#121212] border-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setMode('area')}
                  className={`py-2 px-3 text-xs font-medium transition-colors cursor-pointer ${
                    mode === 'area'
                      ? 'bg-[#E02E3D] text-white'
                      : isLight
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-white/65 hover:text-white'
                  }`}
                >
                  {copy.calcModeArea}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('wall')}
                  className={`py-2 px-3 text-xs font-medium transition-colors cursor-pointer ${
                    mode === 'wall'
                      ? 'bg-[#E02E3D] text-white'
                      : isLight
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-white/65 hover:text-white'
                  }`}
                >
                  {copy.calcModeWall}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {mode === 'area' ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="detail-calc-area"
                      className={`block text-xs font-medium ${
                        isLight ? 'text-slate-700' : 'text-white/70'
                      }`}
                    >
                      {copy.calcAreaLabel}
                    </label>
                    <input
                      id="detail-calc-area"
                      type="number"
                      min="1"
                      step="1"
                      value={areaInput}
                      onChange={(e) => setAreaInput(e.target.value)}
                      className={`w-full border focus:border-[#E02E3D] font-mono-num text-base px-4 py-2.5 outline-none ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-[#121212] border-white/15 text-white'
                      }`}
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="detail-calc-len"
                        className={`block text-xs font-medium ${
                          isLight ? 'text-slate-700' : 'text-white/70'
                        }`}
                      >
                        {copy.calcWallLength}
                      </label>
                      <input
                        id="detail-calc-len"
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={wallLength}
                        onChange={(e) => setWallLength(e.target.value)}
                        className={`w-full border focus:border-[#E02E3D] font-mono-num text-base px-3 py-2.5 outline-none ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-900'
                            : 'bg-[#121212] border-white/15 text-white'
                        }`}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="detail-calc-ht"
                        className={`block text-xs font-medium ${
                          isLight ? 'text-slate-700' : 'text-white/70'
                        }`}
                      >
                        {copy.calcWallHeight}
                      </label>
                      <input
                        id="detail-calc-ht"
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={wallHeight}
                        onChange={(e) => setWallHeight(e.target.value)}
                        className={`w-full border focus:border-[#E02E3D] font-mono-num text-base px-3 py-2.5 outline-none ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-900'
                            : 'bg-[#121212] border-white/15 text-white'
                        }`}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <span
                    className={`block text-xs font-medium ${
                      isLight ? 'text-slate-700' : 'text-white/70'
                    }`}
                  >
                    {copy.calcWastageLabel}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[3, 5, 10].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setWastagePercent(pct)}
                        className={`py-2.5 font-mono-num text-xs font-medium border transition-colors cursor-pointer ${
                          wastagePercent === pct
                            ? 'border-[#E02E3D] bg-[#E02E3D]/15 text-[#E02E3D]'
                            : isLight
                              ? 'border-slate-300 bg-white text-slate-600 hover:text-slate-900'
                              : 'border-white/15 bg-[#121212] text-white/60 hover:text-white'
                        }`}
                      >
                        +{pct}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div
                className={`grid grid-cols-3 gap-4 pt-5 border-t ${
                  isLight ? 'border-slate-200' : 'border-white/10'
                }`}
              >
                <div>
                  <div
                    className={`text-[11px] ${
                      isLight ? 'text-slate-500' : 'text-white/50'
                    }`}
                  >
                    {copy.calcOutUnits}
                  </div>
                  <div
                    className={`text-xl sm:text-2xl font-bold font-mono-num mt-1 ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {totalUnits.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div
                    className={`text-[11px] ${
                      isLight ? 'text-slate-500' : 'text-white/50'
                    }`}
                  >
                    {copy.calcOutPallets}
                  </div>
                  <div
                    className={`text-xl sm:text-2xl font-bold font-mono-num mt-1 ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {totalPallets.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div
                    className={`text-[11px] ${
                      isLight ? 'text-slate-500' : 'text-white/50'
                    }`}
                  >
                    {copy.calcOutWeight}
                  </div>
                  <div className="text-xl sm:text-2xl font-bold font-mono-num text-[#E02E3D] mt-1">
                    {totalTons.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <button
                  type="button"
                  onClick={handleAttachProductQuote}
                  disabled={rawArea <= 0}
                  className="inline-flex items-center gap-2.5 px-5 py-3 text-xs sm:text-sm font-medium bg-[#E02E3D] hover:bg-[#c82231] disabled:opacity-40 text-white transition-colors cursor-pointer"
                >
                  <span>{copy.calcAttachQuote}</span>
                  <ForwardArrow className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('area');
                    setAreaInput('250');
                    setWallLength('25');
                    setWallHeight('3');
                    setWastagePercent(5);
                  }}
                  className={`inline-flex items-center gap-1.5 text-xs transition-colors cursor-pointer ${
                    isLight
                      ? 'text-slate-500 hover:text-slate-900'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copy.calcReset}</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {configuredInternalLinks.length > 0 && (
          <section
            className={`pt-8 border-t space-y-3 ${
              isLight ? 'border-slate-200' : 'border-white/10'
            }`}
          >
            <h2
              className={`text-sm font-bold ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              {language === 'ar' ? 'روابط ومواصفات ذات صلة' : 'Related Links & Resources'}
            </h2>
            <nav aria-label="Related Links" className="flex flex-wrap gap-2.5">
              {configuredInternalLinks.map((lnk, idx) => (
                <a
                  key={`${lnk.url}-${idx}`}
                  href={lnk.url}
                  onClick={(e) => {
                    if (lnk.url.startsWith('/') && onOpenRoute) {
                      e.preventDefault();
                      onOpenRoute(lnk.url);
                    }
                  }}
                  className={`px-4 py-2 text-xs font-medium border transition-colors ${
                    isLight
                      ? 'bg-white border-slate-200 hover:border-[#E02E3D] text-slate-800'
                      : 'bg-[#161616] border-white/15 hover:border-[#E02E3D] text-white'
                  }`}
                >
                  {lnk.anchor}
                </a>
              ))}
            </nav>
          </section>
        )}
      </main>
    </div>
  );
}
