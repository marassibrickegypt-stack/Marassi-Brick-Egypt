import { useState } from 'react';
import { ArrowLeft, ArrowRight, FileText } from 'lucide-react';
import { UI_COPY } from '../../data/marassiData';
import {
  OFFICIAL_CATALOG_2026_PDF_URL,
  parseTechnicalSpecs,
} from '../../data/officialCatalog2026';
import { ResponsiveImage } from '../ResponsiveImage';
import { Reveal } from '../Reveal';
import { SectionBackgroundMedia } from '../SectionBackgroundMedia';
import type {
  DbSiteSection,
  Language,
  ProductCategory,
  ProductItem,
  PublicTheme,
  SectionId,
} from '../../types/marassi';

interface CatalogSectionProps {
  language: Language;
  theme: PublicTheme;
  products: ProductItem[];
  section?: DbSiteSection;
  onOpenProduct: (slug: string, dbId?: number) => void;
  onNavigate: (id: SectionId) => void;
}

type CategoryFilter = 'all' | ProductCategory;

const CATEGORY_TABS: Array<{
  id: CategoryFilter;
  label: { ar: string; en: string };
}> = [
  { id: 'all', label: { ar: 'جميع المنتجات', en: 'All Products' } },
  { id: 'brick', label: { ar: 'طوب مصمت', en: 'Solid Bricks' } },
  { id: 'block', label: { ar: 'بلوك خرساني', en: 'Concrete Blocks' } },
  { id: 'interlock', label: { ar: 'بلاط إنترلوك', en: 'Interlock Pavers' } },
  { id: 'curbstone', label: { ar: 'بردورات رصيف', en: 'Curbstones' } },
];

const CATEGORY_SHORT_LABEL: Record<ProductCategory, { ar: string; en: string }> = {
  brick: { ar: 'طوب مصمت', en: 'Solid Brick' },
  block: { ar: 'بلوك خرساني', en: 'Concrete Block' },
  interlock: { ar: 'إنترلوك', en: 'Interlock Paver' },
  curbstone: { ar: 'بردورة رصيف', en: 'Curbstone' },
};

function getPrimaryMetric(product: ProductItem, language: Language): {
  label: string;
  value: string;
} {
  const parsed = parseTechnicalSpecs(product.technicalSpecs);
  const strengthPair = parsed.pairs.find((p) => p.key === 'strength');
  if (strengthPair) {
    return {
      label: language === 'ar' ? 'المقاومة' : 'Strength',
      value: strengthPair.value,
    };
  }
  if (product.strengthMpa > 0) {
    return {
      label: language === 'ar' ? 'إجهاد الكسر' : 'Strength',
      value: `${product.strengthMpa} MPa`,
    };
  }
  const weightPair = parsed.pairs.find((p) => p.key === 'weight');
  return {
    label: language === 'ar' ? 'الوزن' : 'Weight',
    value: weightPair?.value || `${product.weightKg} kg`,
  };
}

export function CatalogSection({
  language,
  theme,
  products,
  section,
  onOpenProduct,
  onNavigate,
}: CatalogSectionProps) {
  const copy = UI_COPY[language];
  const isLight = theme === 'light';
  const ArrowIcon = language === 'ar' ? ArrowLeft : ArrowRight;
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');

  if ((section && section.isActive === false) || products.length === 0) return null;

  const eyebrow =
    language === 'ar'
      ? `كتالوج مراسي الرسمي 2026 · ${products.length} منتجاً معتمداً`
      : `Official 2026 Product Catalog · ${products.length} Certified Products`;
  const headline =
    language === 'ar'
      ? section?.headlineAr || 'الطوب الإسمنتي الآلي وخطوط المنتجات'
      : section?.headline || 'Automated Cement Bricks & Concrete Lines';
  const subheadline =
    language === 'ar'
      ? section?.subheadlineAr ||
        'استعرض جميع مقاسات الطوب المصمت والبلوك والإنترلوك والبردورات وفق المواصفات القياسية المصرية والعالمية'
      : section?.subheadline ||
        'Browse all certified sizes of solid bricks, concrete blocks, interlock pavers, and precast curbstones';

  const filteredProducts =
    activeCategory === 'all'
      ? products
      : products.filter((item) => item.category === activeCategory);

  return (
    <section
      id="catalog"
      data-section="catalog"
      className={`relative min-h-screen w-full border-t py-24 px-5 sm:px-8 lg:px-12 overflow-hidden ${
        isLight
          ? 'bg-[#F6F7F9] border-slate-200'
          : 'bg-[#141414] border-white/10'
      }`}
    >
      <SectionBackgroundMedia
        mediaUrl={section?.mediaUrl}
        sources={{ mp4: '/videos/catalog-products.mp4' }}
        posterUrl="/images/solid-cement-bricks.jpg"
        theme={theme}
        language={language}
        surfaceTone="alt"
        overlayIntensity="heavy"
      />

      <div className="relative z-10 max-w-[1440px] w-full mx-auto lg:pe-28 space-y-10">
        {/* Clean Editorial Header */}
        <Reveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-3">
              <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
              <span
                className={`text-xs font-medium ${
                  isLight ? 'text-slate-600' : 'text-white/65'
                }`}
              >
                {eyebrow}
              </span>
            </div>
            <h2
              className={`text-3xl sm:text-4xl font-bold text-balance ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              {headline}
            </h2>
          </div>

          <div className="flex flex-col sm:items-end gap-3.5 max-w-lg">
            <p
              className={`text-xs sm:text-sm leading-relaxed ${
                isLight ? 'text-slate-600' : 'text-white/65'
              }`}
            >
              {subheadline}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <a
                href={OFFICIAL_CATALOG_2026_PDF_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border transition-colors ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-800 hover:border-[#E02E3D] hover:text-[#E02E3D]'
                    : 'bg-[#181818] border-white/15 text-white hover:border-[#E02E3D] hover:text-[#E02E3D]'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
                <span>
                  {language === 'ar'
                    ? 'تحميل الكتالوج الرسمي 2026 (PDF)'
                    : 'Official 2026 Catalog (PDF)'}
                </span>
              </a>

              <button
                type="button"
                onClick={() => onNavigate('calculator')}
                className="text-xs font-medium text-[#E02E3D] hover:underline cursor-pointer"
              >
                {copy.catalogCalculateBtn}
              </button>
            </div>
          </div>
        </Reveal>

        {/* Segmented Category Filter Strip (Sharp Flat Tabs, Zero Pills) */}
        <div
          className={`flex flex-wrap items-center gap-1.5 pb-4 border-b ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
          role="tablist"
          aria-label={language === 'ar' ? 'تصنيف المنتجات' : 'Product Categories'}
        >
          {CATEGORY_TABS.map((tab) => {
            const count =
              tab.id === 'all'
                ? products.length
                : products.filter((p) => p.category === tab.id).length;
            if (tab.id !== 'all' && count === 0) return null;
            const isSelected = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveCategory(tab.id)}
                className={`px-4 py-2.5 text-xs font-medium border transition-colors cursor-pointer flex items-center gap-2 ${
                  isSelected
                    ? 'bg-[#E02E3D] border-[#E02E3D] text-white'
                    : isLight
                      ? 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                      : 'bg-[#181818] border-white/10 text-white/70 hover:text-white hover:border-white/30'
                }`}
              >
                <span>{tab.label[language]}</span>
                <span
                  className={`font-mono-num text-[11px] ${
                    isSelected
                      ? 'text-white/90'
                      : isLight
                        ? 'text-slate-400'
                        : 'text-white/45'
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Complete 16-Product Studio Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredProducts.map((product, idx) => {
            const metric = getPrimaryMetric(product, language);
            const catalogLabel =
              product.catalogNumber ||
              `${String(idx + 1).padStart(2, '0')} / ${String(products.length).padStart(2, '0')}`;

            return (
              <Reveal key={product.id} delayMs={Math.min(idx * 35, 240)} className="flex">
                <button
                  type="button"
                  onClick={() => onOpenProduct(product.id, product.dbId)}
                  className={`group w-full text-start border overflow-hidden flex flex-col justify-between transition-all duration-200 cursor-pointer hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E02E3D] ${
                    isLight
                      ? 'bg-white border-slate-200 hover:border-[#E02E3D] shadow-2xs hover:shadow-md'
                      : 'bg-[#181818] border-white/10 hover:border-[#E02E3D]'
                  }`}
                >
                  {/* Studio Product Image (Uniform 4:3 Framing) */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#111111]">
                    <ResponsiveImage
                      src={product.image}
                      alt={product.name[language]}
                      width={720}
                      height={540}
                      sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, (max-width: 1279px) 33vw, 25vw"
                      priority={idx < 4 ? 'eager' : 'lazy'}
                      className="w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#181818]/70 via-transparent to-transparent pointer-events-none" />
                  </div>

                  {/* Clean Metadata Block (Identical Field Order, Zero Pill Spam, Zero Prices) */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4 w-full">
                    <div className="space-y-2">
                      <div
                        className={`text-[11px] font-mono-num uppercase tracking-wide flex items-center justify-between gap-2 ${
                          isLight ? 'text-slate-500' : 'text-white/50'
                        }`}
                      >
                        <span className="text-[#E02E3D] font-semibold" dir="ltr">
                          {catalogLabel}
                        </span>
                        <span>{CATEGORY_SHORT_LABEL[product.category][language]}</span>
                      </div>

                      <h3
                        className={`text-base font-bold leading-snug group-hover:text-[#E02E3D] transition-colors ${
                          isLight ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        {product.shortName[language]}
                      </h3>

                      <p
                        className={`text-xs leading-relaxed line-clamp-2 ${
                          isLight ? 'text-slate-600' : 'text-white/60'
                        }`}
                      >
                        {product.description[language]}
                      </p>
                    </div>

                    <div className="space-y-3 pt-1">
                      <div
                        className={`grid grid-cols-2 gap-3 pt-3 border-t text-xs ${
                          isLight ? 'border-slate-100' : 'border-white/10'
                        }`}
                      >
                        <div>
                          <div
                            className={`text-[10px] ${
                              isLight ? 'text-slate-500' : 'text-white/45'
                            }`}
                          >
                            {copy.catalogDimensions}
                          </div>
                          <div
                            dir="ltr"
                            className={`font-mono-num font-semibold mt-0.5 truncate ${
                              isLight ? 'text-slate-900' : 'text-white'
                            }`}
                          >
                            {product.dimensionsCm}
                          </div>
                        </div>

                        <div>
                          <div
                            className={`text-[10px] ${
                              isLight ? 'text-slate-500' : 'text-white/45'
                            }`}
                          >
                            {metric.label}
                          </div>
                          <div
                            dir="ltr"
                            className="font-mono-num font-semibold text-[#E02E3D] mt-0.5 truncate"
                          >
                            {metric.value}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`pt-3 border-t flex items-center justify-between text-xs font-medium ${
                          isLight
                            ? 'border-slate-100 text-slate-900'
                            : 'border-white/10 text-white/90'
                        }`}
                      >
                        <span>
                          {language === 'ar' ? 'عرض المواصفات الفنية' : 'View Full Specs'}
                        </span>
                        <ArrowIcon
                          className="w-4 h-4 text-[#E02E3D] transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                  </div>
                </button>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
