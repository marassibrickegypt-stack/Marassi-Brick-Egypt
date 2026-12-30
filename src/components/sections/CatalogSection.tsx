import { ArrowLeft, ArrowRight } from 'lucide-react';
import { UI_COPY } from '../../data/marassiData';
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

const MAIN_PRODUCT_GROUPS: Array<{
  category: ProductCategory;
  num: string;
  title: { ar: string; en: string };
  subtitle: { ar: string; en: string };
}> = [
  {
    category: 'brick',
    num: '01',
    title: { ar: 'الطوب الأسمنتي المصمت', en: 'Solid Cement Bricks' },
    subtitle: {
      ar: 'كثافة هيدروليكية عالية للحوائط الحاملة والأساسات',
      en: 'High-density hydraulic bricks for structural masonry',
    },
  },
  {
    category: 'block',
    num: '02',
    title: { ar: 'البلوك المفرغ والعازل', en: 'Hollow & Thermal Blocks' },
    subtitle: {
      ar: 'خيارات إنشائية وقواطيع وعزل حراري للمباني الحديثة',
      en: 'Structural, partition, and thermal insulated blocks',
    },
  },
  {
    category: 'interlock',
    num: '03',
    title: { ar: 'بلاط الإنترلوك', en: 'Interlock Pavers' },
    subtitle: {
      ar: 'مقاسات 6 و 8 سم للخدمة الشاقة والممشى بألوان ثابتة',
      en: 'Heavy-duty 6cm & 8cm interlocking coastal pavers',
    },
  },
  {
    category: 'curbstone',
    num: '04',
    title: { ar: 'البلدورات الخرسانية', en: 'Concrete Curbstones' },
    subtitle: {
      ar: 'بلدورات طرق وحدائق مسبقة الصب بحواف مشطوفة دقيقة',
      en: 'Precision precast kerbs for highways and landscapes',
    },
  },
];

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

  if ((section && section.isActive === false) || products.length === 0) return null;

  const headline =
    language === 'ar'
      ? section?.headlineAr || 'خطوط المنتجات الرئيسية'
      : section?.headline || 'Main Product Lines';
  const subheadline =
    language === 'ar'
      ? section?.subheadlineAr ||
        'اضغط على أي منتج لعرض المقاسات والإجهاد والمواصفات الهندسية الكاملة'
      : section?.subheadline ||
        'Select any product line to view full dimensions, strength grades, and technical sheets';

  const visibleGroups = MAIN_PRODUCT_GROUPS.map((group) => {
    const items = products.filter((p) => p.category === group.category);
    const featured = items.find((p) => p.isFeatured) ?? items[0];
    return {
      ...group,
      items,
      primaryProduct: featured,
    };
  }).filter((g) => g.items.length > 0 && g.primaryProduct);

  return (
    <section
      id="catalog"
      data-section="catalog"
      className={`relative min-h-screen w-full border-t flex items-center py-24 px-5 sm:px-8 lg:px-12 overflow-hidden ${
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
        overlayIntensity="medium"
      />

      <div className="relative z-10 max-w-[1440px] w-full mx-auto lg:pe-28 space-y-12">
        {/* Clean Section Header */}
        <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-3">
              <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
              <span
                className={`text-xs font-medium ${
                  isLight ? 'text-slate-600' : 'text-white/60'
                }`}
              >
                {language === 'ar' ? 'كتالوج مراسي بريك' : 'Marassi Brick Catalog'}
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

          <div className="flex flex-col sm:items-end gap-3 max-w-md">
            <p
              className={`text-xs sm:text-sm leading-relaxed ${
                isLight ? 'text-slate-600' : 'text-white/60'
              }`}
            >
              {subheadline}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('calculator')}
              className="self-start sm:self-end text-xs font-medium text-[#E02E3D] hover:underline cursor-pointer"
            >
              {copy.catalogCalculateBtn}
            </button>
          </div>
        </Reveal>

        {/* Minimal Main Product Categories Grid (Uncluttered, Zero Prices) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {visibleGroups.map((group, idx) => {
            const lead = group.primaryProduct!;
            return (
              <Reveal key={group.category} delayMs={idx * 75} className="flex">
              <button
                type="button"
                onClick={() => onOpenProduct(lead.id, lead.dbId)}
                className={`group w-full text-start border overflow-hidden flex flex-col justify-between transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E02E3D] ${
                  isLight
                    ? 'bg-white border-slate-200 hover:border-[#E02E3D] shadow-2xs'
                    : 'bg-[#181818] border-white/10 hover:border-[#E02E3D]'
                }`}
              >
                <div
                  className={`relative aspect-[4/3] w-full overflow-hidden ${
                    isLight ? 'bg-slate-100' : 'bg-[#121212]'
                  }`}
                >
                  <ResponsiveImage
                    src={lead.image}
                    alt={group.title[language]}
                    width={880}
                    height={660}
                    sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 25vw"
                    priority="lazy"
                    className="w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
                  />
                  <div
                    className={`absolute inset-0 ${
                      isLight
                        ? 'bg-gradient-to-t from-white/50 via-transparent to-transparent'
                        : 'bg-gradient-to-t from-[#181818]/75 via-transparent to-transparent'
                    }`}
                  />
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between gap-5 w-full">
                  <div className="space-y-2.5">
                    <div
                      className={`text-xs font-mono-num ${
                        isLight ? 'text-slate-500' : 'text-white/50'
                      }`}
                    >
                      <span className="text-[#E02E3D] font-semibold">{group.num}</span>
                      <span className="mx-2" aria-hidden="true">
                        ·
                      </span>
                      <span>
                        {language === 'ar'
                          ? `${group.items.length} مقاسات متوفرة`
                          : `${group.items.length} ${group.items.length === 1 ? 'Grade' : 'Grades'}`}
                      </span>
                    </div>

                    <h3
                      className={`text-lg font-bold leading-snug group-hover:text-[#E02E3D] transition-colors ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {group.title[language]}
                    </h3>

                    <p
                      className={`text-xs leading-relaxed ${
                        isLight ? 'text-slate-600' : 'text-white/60'
                      }`}
                    >
                      {group.subtitle[language]}
                    </p>
                  </div>

                  <div
                    className={`pt-4 border-t flex items-center justify-between text-xs font-medium ${
                      isLight
                        ? 'border-slate-100 text-slate-900'
                        : 'border-white/10 text-white/90'
                    }`}
                  >
                    <span>
                      {language === 'ar'
                        ? 'عرض المواصفات والمقاسات'
                        : 'View Specs & Grades'}
                    </span>
                    <ArrowIcon
                      className="w-4 h-4 text-[#E02E3D] transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
                      aria-hidden="true"
                    />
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
