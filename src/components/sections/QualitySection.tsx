import { UI_COPY } from '../../data/marassiData';
import { parseTechnicalSpecs } from '../../data/officialCatalog2026';
import { Reveal } from '../Reveal';
import { SectionBackgroundMedia } from '../SectionBackgroundMedia';
import type {
  DbSiteSection,
  Language,
  ProductItem,
  PublicTheme,
  QualityStandard,
} from '../../types/marassi';

interface QualitySectionProps {
  language: Language;
  theme: PublicTheme;
  products: ProductItem[];
  licenses: QualityStandard[];
  section?: DbSiteSection;
  onInspectProduct: (productId: string, dbId?: number) => void;
}

export function QualitySection({
  language,
  theme,
  products,
  licenses,
  section,
  onInspectProduct,
}: QualitySectionProps) {
  const copy = UI_COPY[language];
  const isLight = theme === 'light';

  const tag =
    language === 'ar'
      ? section?.eyebrowTextAr || copy.qualityTag
      : section?.eyebrowText || copy.qualityTag;
  const title =
    language === 'ar'
      ? section?.headlineAr || copy.qualityTitle
      : section?.headline || copy.qualityTitle;
  const subtitle =
    language === 'ar'
      ? section?.subheadlineAr || copy.qualitySubtitle
      : section?.subheadline || copy.qualitySubtitle;

  if (section && section.isActive === false) return null;

  return (
    <section
      id="quality"
      data-section="quality"
      className={`relative min-h-screen w-full border-t flex items-center py-24 px-5 sm:px-8 lg:px-12 overflow-hidden ${
        isLight
          ? 'bg-white border-slate-200'
          : 'bg-[#161616] border-white/10'
      }`}
    >
      <SectionBackgroundMedia
        mediaUrl={section?.mediaUrl}
        sources={{ mp4: '/videos/quality-lab.mp4' }}
        posterUrl="/images/quality-compression-lab.jpg"
        theme={theme}
        language={language}
        surfaceTone="base"
        overlayIntensity="medium"
      />
      <div className="relative z-10 max-w-[1440px] w-full mx-auto lg:pe-28 space-y-10">
        <Reveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center gap-3">
              <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
              <span
                className={`text-xs font-medium ${
                  isLight ? 'text-slate-600' : 'text-white/60'
                }`}
              >
                {tag}
              </span>
            </div>
            <h2
              className={`text-3xl sm:text-4xl font-bold text-balance ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              {title}
            </h2>
          </div>
          <p
            className={`lg:col-span-5 text-xs sm:text-sm leading-relaxed ${
              isLight ? 'text-slate-600' : 'text-white/60'
            }`}
          >
            {subtitle}
          </p>
          </div>
        </Reveal>

        <Reveal delayMs={80}>
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px border ${
              isLight ? 'bg-slate-200 border-slate-200' : 'bg-white/10 border-white/10'
            }`}
          >
          {licenses.map((std) => (
            <div
              key={std.id}
              className={`p-6 flex flex-col justify-between gap-5 ${
                isLight ? 'bg-[#F6F7F9]' : 'bg-[#121212]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-mono-num text-xs ${
                    isLight ? 'text-slate-500' : 'text-white/45'
                  }`}
                >
                  {std.code}
                </span>
                <span className="font-mono-num text-xs font-semibold text-[#E02E3D]">
                  {std.metric}
                </span>
              </div>
              <div className="space-y-2">
                <h3
                  className={`text-base font-semibold ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {std.title[language]}
                </h3>
                <p
                  className={`text-xs leading-relaxed ${
                    isLight ? 'text-slate-600' : 'text-white/60'
                  }`}
                >
                  {std.description[language]}
                </p>
              </div>
            </div>
          ))}
          </div>
        </Reveal>

        <Reveal delayMs={140}>
          <div
            className={`border overflow-x-auto ${
              isLight
                ? 'bg-white border-slate-200'
                : 'bg-[#121212] border-white/10'
            }`}
          >
          <table className="w-full text-start border-collapse min-w-[640px]">
            <thead>
              <tr
                className={`border-b text-[11px] font-medium ${
                  isLight
                    ? 'border-slate-200 text-slate-500 bg-[#F6F7F9]'
                    : 'border-white/10 text-white/50'
                }`}
              >
                <th className="py-3.5 px-4 text-start">{copy.qualitySpecCode}</th>
                <th className="py-3.5 px-4 text-start">{copy.qualitySpecProduct}</th>
                <th className="py-3.5 px-4 text-start">{copy.qualitySpecDims}</th>
                <th className="py-3.5 px-4 text-start">{copy.qualitySpecStrength}</th>
                <th className="py-3.5 px-4 text-start">{copy.qualitySpecPallet}</th>
              </tr>
            </thead>
            <tbody
              className={`divide-y text-xs sm:text-sm ${
                isLight ? 'divide-slate-100' : 'divide-white/5'
              }`}
            >
              {products.map((item) => {
                const parsed = parseTechnicalSpecs(item.technicalSpecs);
                const strengthSpec = parsed.pairs.find((p) => p.key === 'strength')?.value;
                const standardSpec = parsed.pairs.find((p) => p.key === 'standard')?.value;
                const strengthDisplay =
                  strengthSpec ||
                  (item.strengthMpa > 0
                    ? `${item.strengthMpa} MPa`
                    : standardSpec || '—');
                return (
                <tr
                  key={item.id}
                  onClick={() => onInspectProduct(item.id, item.dbId)}
                  className={`transition-colors cursor-pointer ${
                    isLight ? 'hover:bg-slate-50' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <td
                    className={`py-3 px-4 font-medium ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {item.name[language]}
                  </td>
                  <td
                    dir="ltr"
                    className={`py-3 px-4 font-mono-num ${
                      isLight ? 'text-slate-700' : 'text-white/75'
                    }`}
                  >
                    {item.dimensionsCm}
                  </td>
                  <td dir="ltr" className="py-3 px-4 font-mono-num text-[#E02E3D] font-medium">
                    {strengthDisplay}
                  </td>
                  <td
                    className={`py-3 px-4 font-mono-num ${
                      isLight ? 'text-slate-700' : 'text-white/75'
                    }`}
                  >
                    {item.priceUnit === 'per_piece'
                      ? `${item.unitsPerSqm} / ${language === 'ar' ? 'م.ط' : 'm.l'}`
                      : item.unitsPerSqm}
                  </td>
                  <td
                    className={`py-3 px-4 font-mono-num ${
                      isLight ? 'text-slate-700' : 'text-white/75'
                    }`}
                  >
                    {item.unitsPerPallet.toLocaleString()}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
