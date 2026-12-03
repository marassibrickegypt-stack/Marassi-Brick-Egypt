import { QrCode } from 'lucide-react';
import { MANUFACTURING_PILLARS, UI_COPY } from '../../data/marassiData';
import { Reveal } from '../Reveal';
import { SectionBackgroundMedia } from '../SectionBackgroundMedia';
import type {
  DbSiteConfig,
  DbSiteSection,
  Language,
  PublicTheme,
  SectionId,
} from '../../types/marassi';

interface AboutSectionProps {
  language: Language;
  theme: PublicTheme;
  section?: DbSiteSection;
  config?: DbSiteConfig | null;
  onNavigate: (id: SectionId) => void;
  onOpenAbout: () => void;
}

export function AboutSection({
  language,
  theme,
  section,
  config,
  onNavigate,
  onOpenAbout,
}: AboutSectionProps) {
  const copy = UI_COPY[language];
  const isLight = theme === 'light';

  const tag =
    language === 'ar'
      ? section?.eyebrowTextAr || copy.aboutTag
      : section?.eyebrowText || copy.aboutTag;

  const title =
    language === 'ar'
      ? section?.headlineAr || copy.aboutTitle
      : section?.headline || copy.aboutTitle;

  const body =
    language === 'ar'
      ? section?.subheadlineAr || copy.aboutBody
      : section?.subheadline || copy.aboutBody;

  const kpis = [
    {
      value: config?.dailyCapacity || copy.aboutKpis[0].value,
      label: copy.aboutKpis[0].label,
    },
    {
      value: config?.projectsCount || copy.aboutKpis[1].value,
      label: copy.aboutKpis[1].label,
    },
    {
      value: config?.yearsExperience || copy.aboutKpis[2].value,
      label: copy.aboutKpis[2].label,
    },
  ];

  if (section && section.isActive === false) return null;

  return (
    <section
      id="about"
      data-section="about"
      className={`relative min-h-screen w-full industrial-backdrop border-t flex items-center py-24 px-5 sm:px-8 lg:px-12 overflow-hidden ${
        isLight ? 'border-slate-200' : 'border-white/10'
      }`}
    >
      <SectionBackgroundMedia
        mediaUrl={section?.mediaUrl}
        sources={{ mp4: '/videos/about-plant.mp4' }}
        posterUrl="/images/about-curing-plant.jpg"
        theme={theme}
        language={language}
        surfaceTone="base"
        overlayIntensity="subtle"
      />
      <div className="relative z-10 max-w-[1440px] w-full mx-auto lg:pe-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-start">
          {/* Narrative & KPIs */}
          <Reveal className="lg:col-span-5 space-y-8">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
                <span
                  className={`text-xs font-medium tracking-wide ${
                    isLight ? 'text-slate-600' : 'text-white/60'
                  }`}
                >
                  {tag}
                </span>
              </div>
              <h2
                className={`text-3xl sm:text-4xl font-bold leading-tight text-balance ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {title}
              </h2>
              <p
                className={`text-sm sm:text-base leading-relaxed max-w-xl ${
                  isLight ? 'text-slate-600' : 'text-white/65'
                }`}
              >
                {body}
              </p>
            </div>

            {/* Quantified Manufacturing KPIs */}
            <div
              className={`grid grid-cols-3 gap-4 pt-6 border-t ${
                isLight ? 'border-slate-200' : 'border-white/10'
              }`}
            >
              {kpis.map((kpi) => (
                <div key={kpi.label} className="space-y-1">
                  <div
                    className={`text-xl sm:text-2xl font-bold font-mono-num ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {kpi.value}
                  </div>
                  <div
                    className={`text-xs leading-snug ${
                      isLight ? 'text-slate-500' : 'text-white/50'
                    }`}
                  >
                    {kpi.label}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('calculator')}
                className="px-5 py-2.5 text-xs sm:text-sm font-medium bg-[#E02E3D] hover:bg-[#c82231] text-white transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E02E3D]"
              >
                {language === 'ar'
                  ? section?.ctaTextAr || copy.catalogCalculateBtn
                  : section?.ctaText || copy.catalogCalculateBtn}
              </button>
              <button
                type="button"
                onClick={onOpenAbout}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E02E3D] ${
                  isLight
                    ? 'border-slate-300 hover:border-[#E02E3D] text-slate-800 bg-white/90'
                    : 'border-white/20 hover:border-[#E02E3D] text-white/90 hover:text-white bg-[#161616]/80'
                }`}
              >
                <QrCode className="w-4 h-4 text-[#E02E3D]" aria-hidden="true" />
                <span>
                  {language === 'ar'
                    ? 'من نحن وجميع الروابط والموقع والـ QR'
                    : 'About, Contacts, Maps & QR Hub'}
                </span>
              </button>
            </div>

            {(language === 'ar' ? config?.whyChooseUsAr : config?.whyChooseUsEn) && (
              <div
                className={`pt-4 border-t space-y-2 ${
                  isLight ? 'border-slate-200' : 'border-white/10'
                }`}
              >
                {(language === 'ar' ? config?.whyChooseUsAr : config?.whyChooseUsEn)!
                  .split('|')
                  .map((pt) => pt.trim())
                  .filter(Boolean)
                  .map((pt) => (
                    <div
                      key={pt}
                      className={`flex items-center gap-2 text-xs ${
                        isLight ? 'text-slate-700' : 'text-white/75'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 bg-[#E02E3D] shrink-0" />
                      <span>{pt}</span>
                    </div>
                  ))}
              </div>
            )}
          </Reveal>

          {/* 4 Numbered Manufacturing Pillars */}
          <Reveal
            delayMs={120}
            className={`lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-px border ${
              isLight ? 'bg-slate-200 border-slate-200' : 'bg-white/10 border-white/10'
            }`}
          >
            {MANUFACTURING_PILLARS.map((pillar) => (
              <div
                key={pillar.num}
                className={`p-6 sm:p-8 flex flex-col justify-between gap-6 transition-colors ${
                  isLight
                    ? 'bg-white hover:bg-[#F6F7F9]'
                    : 'bg-[#161616] hover:bg-[#1b1b1b]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-sm font-semibold text-[#E02E3D]">
                    {pillar.num}.
                  </span>
                  <span
                    className={`w-6 h-px ${isLight ? 'bg-slate-300' : 'bg-white/15'}`}
                    aria-hidden="true"
                  />
                </div>
                <div className="space-y-2.5">
                  <h3
                    className={`text-lg font-semibold ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {pillar.title[language]}
                  </h3>
                  <p
                    className={`text-xs sm:text-sm leading-relaxed ${
                      isLight ? 'text-slate-600' : 'text-white/60'
                    }`}
                  >
                    {pillar.detail[language]}
                  </p>
                </div>
              </div>
            ))}
          </Reveal>
        </div>
      </div>
    </section>
  );
}
