import { ArrowLeft, ArrowRight } from 'lucide-react';
import { UI_COPY } from '../../data/marassiData';
import { Reveal } from '../Reveal';
import { SectionBackgroundMedia } from '../SectionBackgroundMedia';
import type {
  DbSeoSetting,
  DbSiteSection,
  Language,
  PublicTheme,
  SectionId,
} from '../../types/marassi';

interface HeroSectionProps {
  language: Language;
  theme: PublicTheme;
  section?: DbSiteSection;
  seo?: DbSeoSetting;
  onNavigate: (id: SectionId) => void;
  onCtaClick?: () => void;
}

export function HeroSection({
  language,
  theme,
  section,
  seo,
  onNavigate,
  onCtaClick,
}: HeroSectionProps) {
  const copy = UI_COPY[language];
  const isLight = theme === 'light';
  const ArrowIcon = language === 'ar' ? ArrowLeft : ArrowRight;

  const rawEyebrow =
    language === 'ar'
      ? section?.eyebrowTextAr || copy.heroKickerTop
      : section?.eyebrowText || copy.heroKickerTop;
  const eyebrow = /(\bEGP\b|ج\.م|2,150)/i.test(rawEyebrow)
    ? copy.heroKickerTop
    : rawEyebrow;

  const subKicker =
    language === 'ar'
      ? section?.subheadlineAr || copy.heroKickerSub
      : section?.subheadline || copy.heroKickerSub;

  const seoH1 = seo?.h1Heading?.trim() || '';
  const canUseSeoH1 =
    Boolean(seoH1) &&
    ((language === 'ar' && /[\u0600-\u06FF]/.test(seoH1)) ||
      (language === 'en' && !/[\u0600-\u06FF]/.test(seoH1)));

  const headline = canUseSeoH1
    ? seoH1
    : language === 'ar'
      ? section?.headlineAr || copy.heroTitle
      : section?.headline || copy.heroTitle;

  const accentNote =
    language === 'ar'
      ? section?.accentNoteAr || copy.heroDiscountNote
      : section?.accentNote || copy.heroDiscountNote;

  const ctaText =
    language === 'ar'
      ? section?.ctaTextAr || copy.heroCta
      : section?.ctaText || copy.heroCta;

  return (
    <section
      id="hero"
      data-section="hero"
      className="relative min-h-screen w-full overflow-hidden industrial-backdrop flex items-center pt-24 pb-20 px-5 sm:px-8 lg:px-12"
    >
      {/* Full-Screen Cinematic Industrial Production Video */}
      <SectionBackgroundMedia
        mediaUrl={section?.mediaUrl}
        sources={{ mp4: '/videos/hero-factory.mp4' }}
        posterUrl="/images/hero-brick-factory.jpg"
        theme={theme}
        language={language}
        variant="hero-fullscreen"
        priority="eager"
        overlayIntensity="subtle"
      />

      {/* Signature Crimson Architectural Accent Panel */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 bottom-0 bg-[#E02E3D] ${
          isLight
            ? 'start-[68%] lg:start-[64%] w-[26%] sm:w-[20%] lg:w-[18%] opacity-75 mix-blend-multiply'
            : 'start-[54%] lg:start-[52%] w-[36%] sm:w-[26%] lg:w-[24%] opacity-55 mix-blend-screen'
        }`}
      />

      {/* Foreground Content Grid */}
      <div className="relative z-10 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
        {/* Start Metadata Column */}
        <Reveal immediate className="lg:col-span-2 flex flex-col gap-4 self-start lg:pt-8">
          <p
            className={`text-xs sm:text-sm font-medium ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {eyebrow}
          </p>
          <span className="w-4 h-[2px] bg-[#E02E3D]" aria-hidden="true" />
          <p
            className={`text-xs leading-relaxed whitespace-pre-line max-w-[190px] ${
              isLight ? 'text-slate-600' : 'text-white/60'
            }`}
          >
            {subKicker}
          </p>
        </Reveal>

        {/* Center-Start Dominant Headline & CTA */}
        <Reveal immediate className="lg:col-span-6 space-y-8">
          <h1
            className={`text-[clamp(2.25rem,4.4vw,4rem)] font-bold leading-[1.12] tracking-tight text-balance max-w-2xl ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {headline}
          </h1>

          {/* Sub-callout with delicate 2px vertical crimson line */}
          <div className="flex items-stretch gap-4 max-w-md">
            <span className="w-[2px] shrink-0 bg-[#E02E3D]" aria-hidden="true" />
            <p
              className={`text-xs sm:text-sm leading-relaxed ${
                isLight ? 'text-slate-700' : 'text-white/75'
              }`}
            >
              {accentNote}
            </p>
          </div>

          {/* Signature Circular Arrow CTA */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                onCtaClick?.();
                onNavigate('catalog');
              }}
              className={`group inline-flex items-center gap-4 text-sm font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E02E3D] py-1 ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              <span className="transition-opacity group-hover:opacity-80">
                {ctaText}
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#E02E3D]" aria-hidden="true" />
              <span
                className={`w-11 h-11 rounded-full border group-hover:border-[#E02E3D] group-hover:bg-[#E02E3D] flex items-center justify-center transition-all duration-200 ${
                  isLight
                    ? 'border-slate-300 text-slate-900 group-hover:text-white'
                    : 'border-white/25 text-white'
                }`}
              >
                <ArrowIcon
                  className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
