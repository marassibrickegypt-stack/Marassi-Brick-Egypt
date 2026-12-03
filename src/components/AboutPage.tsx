import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  MapPin,
  Navigation,
  QrCode,
  Shield,
} from 'lucide-react';
import {
  CONTACT_DETAILS,
  MANUFACTURING_PILLARS,
  UI_COPY,
} from '../data/marassiData';
import { trackConversionEvent } from '../lib/analyticsEvents';
import { applyClientSeoTags } from '../lib/clientSeo';
import {
  parseBreadcrumbs,
  parseHreflangList,
} from '../lib/seoIntelligence';
import {
  CHANNEL_META_LIST,
  getAboutPageUrl,
  normalizeExternalUrl,
  parseSocialAndQrConfig,
  resolveChannelHref,
} from '../lib/socialAndQr';
import type {
  DbSeoSetting,
  DbSiteConfig,
  DbSiteSection,
  Language,
  PublicTheme,
  SectionId,
} from '../types/marassi';
import { ChannelIcon } from './ChannelIcon';
import { MobileDrawer } from './MobileDrawer';
import { QrCodeCard } from './QrCodeCard';
import { TopBar } from './TopBar';

interface AboutPageProps {
  language: Language;
  theme: PublicTheme;
  section?: DbSiteSection;
  config?: DbSiteConfig | null;
  seo?: DbSeoSetting[];
  isLoadingConfig?: boolean;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onBackHome: (targetSection?: SectionId) => void;
  onOpenAdmin: () => void;
}

export function AboutPage({
  language,
  theme,
  section,
  config,
  seo,
  isLoadingConfig = false,
  onToggleLanguage,
  onToggleTheme,
  onBackHome,
  onOpenAdmin,
}: AboutPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const copy = UI_COPY[language];
  const isLight = theme === 'light';
  const BackArrow = language === 'ar' ? ArrowRight : ArrowLeft;
  const ForwardArrow = language === 'ar' ? ArrowLeft : ArrowRight;

  const socialAndQr = parseSocialAndQrConfig(config);
  const { channels, customChannels, qr } = socialAndQr;

  const aboutSeo = seo?.find((s) => s.routePath === '/about');
  const rootSeo = seo?.find((s) => s.routePath === '/');

  useEffect(() => {
    const defaultTitle =
      language === 'ar'
        ? 'من نحن وروابط التواصل والموقع | شركة مراسي للطوب الإسمنتي الآلي'
        : 'About Us, Contacts, Socials & Location | Marassi Cement Brick Co.';
    const title = aboutSeo?.metaTitle || defaultTitle;
    const desc =
      aboutSeo?.metaDescription ||
      (language === 'ar'
        ? 'صفحة مراسي الموحدة: تعرف علينا وتواصل مباشرة عبر الواتساب والهاتف ومنصات السوشيال ميديا وموقع الشركة والمصنع على خرائط جوجل.'
        : 'Marassi Brick unified hub: learn about our automated factory, reach WhatsApp and phone sales, social media platforms, and Google Maps directions.');

    const combinedKw = [
      aboutSeo?.focusKeywords || '',
      aboutSeo?.secondaryKeywords || '',
    ]
      .join(',')
      .split(/[,،]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ');

    applyClientSeoTags({
      title,
      description: desc,
      keywords: combinedKw || undefined,
      canonicalUrl:
        aboutSeo?.canonicalUrl?.trim() ||
        (typeof window !== 'undefined' ? `${window.location.origin}/about` : ''),
      ogType: aboutSeo?.ogType || 'website',
      ogTitle: aboutSeo?.ogTitle || title,
      ogDescription: aboutSeo?.ogDescription || desc,
      ogImageUrl: aboutSeo?.ogImageUrl || '/images/about-curing-plant.jpg',
      ogImageAlt: aboutSeo?.imageAltText || title,
      ogLocale: language === 'ar' ? 'ar_EG' : 'en_US',
      twitterCard: aboutSeo?.twitterCard || 'summary_large_image',
      twitterTitle: aboutSeo?.twitterTitle || aboutSeo?.ogTitle || title,
      twitterDescription:
        aboutSeo?.twitterDescription || aboutSeo?.ogDescription || desc,
      twitterImageUrl:
        aboutSeo?.twitterImageUrl || aboutSeo?.ogImageUrl || '/images/about-curing-plant.jpg',
      robots: aboutSeo?.noindex ? 'noindex, nofollow' : 'index, follow',
      schemaJsonLd: aboutSeo?.schemaJsonLd || rootSeo?.schemaJsonLd || '',
      breadcrumbs: parseBreadcrumbs(aboutSeo?.breadcrumbsJson),
      hreflangTags: parseHreflangList(aboutSeo?.hreflangJson),
    });
  }, [aboutSeo, rootSeo, language]);

  const tag =
    language === 'ar'
      ? section?.eyebrowTextAr || copy.aboutTag
      : section?.eyebrowText || copy.aboutTag;
  const headline =
    language === 'ar'
      ? section?.headlineAr || copy.aboutTitle
      : section?.headline || copy.aboutTitle;
  const body =
    language === 'ar'
      ? section?.subheadlineAr || copy.aboutBody
      : section?.subheadline || copy.aboutBody;
  const addressDisplay =
    language === 'ar'
      ? config?.addressAr || CONTACT_DETAILS.address.ar
      : config?.addressEn || CONTACT_DETAILS.address.en;
  const footerText =
    language === 'ar' ? config?.footerTextAr : config?.footerTextEn;

  const visionPoints = (
    (language === 'ar' ? config?.whyChooseUsAr : config?.whyChooseUsEn) || ''
  )
    .split('|')
    .map((pt) => pt.trim())
    .filter(Boolean);

  const kpis = [
    {
      value: config?.dailyCapacity || '3',
      label: language === 'ar' ? 'خطوط إنتاج أوتوماتيكية' : 'Automated Production Lines',
    },
    {
      value: config?.projectsCount || '+99',
      label: language === 'ar' ? 'مشروعاً منجزاً' : 'Projects Completed',
    },
    {
      value: config?.yearsExperience || '+10',
      label: language === 'ar' ? 'سنوات من الخبرة' : 'Years Experience',
    },
    {
      value: config?.clientsCount || '+99',
      label: language === 'ar' ? 'شريكاً وعميلاً' : 'Trusted Partners',
    },
  ];

  const visibleDirectChannels = CHANNEL_META_LIST.filter(
    (m) =>
      m.category === 'direct' &&
      channels[m.id]?.visible &&
      channels[m.id]?.url.trim() !== ''
  );

  const visibleLocationChannels = CHANNEL_META_LIST.filter(
    (m) =>
      m.category === 'location' &&
      channels[m.id]?.visible &&
      channels[m.id]?.url.trim() !== ''
  );

  const visibleSocialChannels = CHANNEL_META_LIST.filter(
    (m) =>
      m.category === 'social' &&
      channels[m.id]?.visible &&
      channels[m.id]?.url.trim() !== ''
  );

  const visibleCustomChannels = customChannels.filter(
    (c) => c.visible && c.url.trim() !== ''
  );

  const hasAnyVisibleChannel =
    visibleDirectChannels.length > 0 ||
    visibleLocationChannels.length > 0 ||
    visibleSocialChannels.length > 0 ||
    visibleCustomChannels.length > 0;

  const showSingleQrCard = qr.enabled && qr.showAboutQr;
  const aboutPageUrl = getAboutPageUrl(qr);
  const primaryPhoneVisible =
    channels.phone.visible && channels.phone.url.trim() !== '';

  return (
    <div
      className={`min-h-screen transition-colors duration-200 selection:bg-[#E02E3D] selection:text-white ${
        isLight ? 'bg-white text-slate-900' : 'bg-[#121212] text-white'
      }`}
    >
      <TopBar
        language={language}
        theme={theme}
        activeSection="about"
        phoneDisplay={primaryPhoneVisible ? channels.phone.url : undefined}
        hidePhone={!primaryPhoneVisible}
        logoUrl={config?.logoUrl}
        onToggleLanguage={onToggleLanguage}
        onToggleTheme={onToggleTheme}
        onNavigate={(sec) => onBackHome(sec)}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />

      {mobileMenuOpen && (
        <MobileDrawer
          open={mobileMenuOpen}
          language={language}
          theme={theme}
          activeSection="about"
          phoneDisplay={primaryPhoneVisible ? channels.phone.url : undefined}
          hidePhone={!primaryPhoneVisible}
          onClose={() => setMobileMenuOpen(false)}
          onNavigate={(sec) => onBackHome(sec)}
          onOpenAbout={() => setMobileMenuOpen(false)}
          onToggleLanguage={onToggleLanguage}
          onToggleTheme={onToggleTheme}
        />
      )}

      <main className="pt-24 sm:pt-28 pb-20 px-5 sm:px-8 lg:px-12 max-w-[1440px] mx-auto space-y-14">
        {/* Top Breadcrumb & Navigation */}
        <div
          className={`flex flex-wrap items-center justify-between gap-4 pb-6 border-b ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onBackHome()}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                isLight
                  ? 'border-slate-300 hover:border-[#E02E3D] text-slate-800 bg-white'
                  : 'border-white/15 hover:border-[#E02E3D] text-white bg-[#161616]'
              }`}
            >
              <BackArrow className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
              <span>{language === 'ar' ? 'الرئيسية' : 'Home'}</span>
            </button>
            <nav
              aria-label="Breadcrumb"
              className={`flex items-center gap-2 text-xs ${
                isLight ? 'text-slate-500' : 'text-white/50'
              }`}
            >
              <span>{language === 'ar' ? 'شركة مراسي' : 'Marassi Brick'}</span>
              <span>/</span>
              <span
                className={
                  isLight ? 'text-slate-900 font-medium' : 'text-white font-medium'
                }
              >
                {language === 'ar'
                  ? 'من نحن وروابط التواصل والموقع'
                  : 'About, Contacts & Location'}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {showSingleQrCard && (
              <a
                href="#unified-qr"
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border transition-colors ${
                  isLight
                    ? 'border-slate-300 hover:border-[#E02E3D] text-slate-800'
                    : 'border-white/15 hover:border-[#E02E3D] text-white/90'
                }`}
              >
                <QrCode className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
                <span>{language === 'ar' ? 'كود QR الصفحة' : 'Page QR'}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => onBackHome('contacts')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#E02E3D] hover:bg-[#c82231] text-white transition-colors cursor-pointer"
            >
              <span>{copy.catalogGetInTouch}</span>
              <ForwardArrow className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* SECTION 1: UNIFIED CHANNELS, GOOGLE MAPS & SOCIAL MEDIA LANDING HUB */}
        <section id="contact-hub" className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2.5 max-w-2xl">
              <div className="flex items-center gap-3">
                <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
                <span
                  className={`text-xs font-medium tracking-wide ${
                    isLight ? 'text-slate-600' : 'text-white/60'
                  }`}
                >
                  {language === 'ar'
                    ? 'مركز الروابط والتواصل الموحد'
                    : 'MARASSI OFFICIAL LINKS & DIRECTIONS HUB'}
                </span>
              </div>
              <h1
                className={`text-3xl sm:text-4xl lg:text-[40px] font-bold leading-tight text-balance ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {language === 'ar' && aboutSeo?.h1Heading?.trim()
                  ? aboutSeo.h1Heading.trim()
                  : language === 'ar'
                    ? 'جميع وسائل التواصل، السوشيال ميديا، وموقع المصنع'
                    : 'All Direct Contacts, Social Platforms & Factory Location'}
              </h1>
              <p
                className={`text-sm sm:text-base leading-relaxed ${
                  isLight ? 'text-slate-600' : 'text-white/70'
                }`}
              >
                {language === 'ar'
                  ? 'شركة مراسي للطوب الإسمنتي الآلي — اختر وسيلة التواصل المناسبة معك أو افتح موقع الشركة والمصنع مباشرة على خرائط جوجل.'
                  : 'Marassi Automated Cement Bricks — connect with our sales desk directly, follow our official accounts, or open Google Maps directions.'}
              </p>
            </div>
          </div>

          {!hasAnyVisibleChannel ? (
            <div
              className={`p-8 border text-center text-sm ${
                isLight
                  ? 'bg-[#F6F7F9] border-slate-200 text-slate-600'
                  : 'bg-[#161616] border-white/10 text-white/60'
              }`}
            >
              {language === 'ar'
                ? 'لا توجد قنوات تواصل ظاهرة حالياً من لوحة التحكم.'
                : 'No communication channels are currently visible from Admin OS.'}
            </div>
          ) : (
            <div className="space-y-8">
              {/* 1A: Google Maps — Company & Factory Locations */}
              {visibleLocationChannels.length > 0 && (
                <div className="space-y-3">
                  <h2
                    className={`text-xs font-semibold uppercase tracking-wider flex items-center gap-2 ${
                      isLight ? 'text-slate-500' : 'text-white/50'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
                    <span>
                      {language === 'ar'
                        ? 'موقع الشركة والمصنع على خرائط جوجل'
                        : 'Company & Factory Google Maps Location'}
                    </span>
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                    {visibleLocationChannels.map((meta) => {
                      const ch = channels[meta.id];
                      const href = resolveChannelHref(meta.id, ch.url, language);
                      return (
                        <a
                          key={meta.id}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className={`group p-5 sm:p-6 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                            isLight
                              ? 'bg-[#F6F7F9] border-slate-200 hover:border-[#E02E3D]'
                              : 'bg-[#161616] border-white/15 hover:border-[#E02E3D]'
                          }`}
                        >
                          <div className="flex items-start gap-4 min-w-0">
                            <div
                              className="w-12 h-12 shrink-0 flex items-center justify-center text-white"
                              style={{ backgroundColor: meta.brandColor }}
                            >
                              <ChannelIcon id={meta.id} className="w-6 h-6" />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div
                                className={`text-sm sm:text-base font-bold ${
                                  isLight ? 'text-slate-900' : 'text-white'
                                }`}
                              >
                                {language === 'ar' ? meta.labelAr : meta.labelEn}
                              </div>
                              <p
                                className={`text-xs leading-relaxed ${
                                  isLight ? 'text-slate-600' : 'text-white/65'
                                }`}
                              >
                                {ch.handle?.trim() || addressDisplay}
                              </p>
                            </div>
                          </div>

                          <span className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#E02E3D] text-white shrink-0 self-start sm:self-center">
                            <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {language === 'ar'
                                ? 'افتح على خرائط جوجل'
                                : 'Open Google Maps'}
                            </span>
                          </span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 1B: Direct WhatsApp, Hotline & Email */}
              {visibleDirectChannels.length > 0 && (
                <div className="space-y-3">
                  <h2
                    className={`text-xs font-semibold uppercase tracking-wider ${
                      isLight ? 'text-slate-500' : 'text-white/50'
                    }`}
                  >
                    {language === 'ar'
                      ? 'الواتساب والاتصال المباشر'
                      : 'WhatsApp & Direct Sales Desks'}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
                    {visibleDirectChannels.map((meta) => {
                      const ch = channels[meta.id];
                      const href = resolveChannelHref(meta.id, ch.url, language, true);
                      const isWhatsapp =
                        meta.id === 'whatsapp' || meta.id === 'secondaryWhatsapp';
                      const displayVal = ch.handle?.trim() || ch.url;

                      return (
                        <a
                          key={meta.id}
                          href={href}
                          target={isWhatsapp ? '_blank' : undefined}
                          rel={isWhatsapp ? 'noreferrer' : undefined}
                          onClick={() => {
                            if (isWhatsapp) {
                              trackConversionEvent('whatsapp_click', {
                                location: 'about_page',
                                channel: meta.id,
                              });
                            } else if (
                              meta.id === 'phone' ||
                              meta.id === 'secondaryPhone'
                            ) {
                              trackConversionEvent('phone_click', {
                                location: 'about_page',
                                channel: meta.id,
                              });
                            }
                          }}
                          className={`group p-5 border flex items-center justify-between gap-4 transition-colors ${
                            isLight
                              ? 'bg-white border-slate-200 hover:border-[#E02E3D]'
                              : 'bg-[#161616] border-white/10 hover:border-[#E02E3D]'
                          }`}
                        >
                          <div className="flex items-center gap-4 min-w-0">
                            <div
                              className="w-11 h-11 shrink-0 flex items-center justify-center text-white"
                              style={{ backgroundColor: meta.brandColor }}
                            >
                              <ChannelIcon id={meta.id} className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div
                                className={`text-xs sm:text-sm font-bold ${
                                  isLight ? 'text-slate-900' : 'text-white'
                                }`}
                              >
                                {language === 'ar' ? meta.labelAr : meta.labelEn}
                              </div>
                              <div
                                dir="ltr"
                                className={`text-xs font-mono-num truncate ${
                                  isLight ? 'text-slate-600' : 'text-white/65'
                                }`}
                              >
                                {displayVal}
                              </div>
                            </div>
                          </div>
                          <ExternalLink
                            className={`w-4 h-4 shrink-0 transition-transform ${
                              isLight
                                ? 'text-slate-400 group-hover:text-[#E02E3D]'
                                : 'text-white/40 group-hover:text-white'
                            }`}
                            aria-hidden="true"
                          />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 1C: Social Media Platforms & Custom Links */}
              {(visibleSocialChannels.length > 0 || visibleCustomChannels.length > 0) && (
                <div className="space-y-3">
                  <h2
                    className={`text-xs font-semibold uppercase tracking-wider ${
                      isLight ? 'text-slate-500' : 'text-white/50'
                    }`}
                  >
                    {language === 'ar'
                      ? 'منصات السوشيال ميديا والموقع الرسمي'
                      : 'Social Media Platforms & Website'}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
                    {visibleSocialChannels.map((meta) => {
                      const ch = channels[meta.id];
                      const href = resolveChannelHref(meta.id, ch.url, language);
                      return (
                        <a
                          key={meta.id}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className={`group p-5 border flex flex-col justify-between gap-4 transition-colors ${
                            isLight
                              ? 'bg-white border-slate-200 hover:border-[#E02E3D]'
                              : 'bg-[#161616] border-white/10 hover:border-[#E02E3D]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div
                                className="w-11 h-11 shrink-0 flex items-center justify-center text-white"
                                style={{ backgroundColor: meta.brandColor }}
                              >
                                <ChannelIcon id={meta.id} className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <div
                                  className={`text-sm font-bold ${
                                    isLight ? 'text-slate-900' : 'text-white'
                                  }`}
                                >
                                  {language === 'ar' ? meta.labelAr : meta.labelEn}
                                </div>
                                {ch.handle && (
                                  <div
                                    dir="ltr"
                                    className={`text-xs truncate ${
                                      isLight ? 'text-slate-500' : 'text-white/55'
                                    }`}
                                  >
                                    {ch.handle}
                                  </div>
                                )}
                              </div>
                            </div>
                            <ExternalLink
                              className={`w-4 h-4 shrink-0 ${
                                isLight
                                  ? 'text-slate-400 group-hover:text-[#E02E3D]'
                                  : 'text-white/40 group-hover:text-white'
                              }`}
                              aria-hidden="true"
                            />
                          </div>

                          <div
                            dir="ltr"
                            className={`text-[11px] font-mono truncate pt-3 border-t ${
                              isLight
                                ? 'border-slate-100 text-slate-500'
                                : 'border-white/10 text-white/50'
                            }`}
                          >
                            {href}
                          </div>
                        </a>
                      );
                    })}

                    {visibleCustomChannels.map((custom) => {
                      const href = normalizeExternalUrl(custom.url);
                      const title =
                        language === 'ar'
                          ? custom.nameAr || custom.nameEn
                          : custom.nameEn || custom.nameAr;
                      return (
                        <a
                          key={custom.id}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className={`group p-5 border flex flex-col justify-between gap-4 transition-colors ${
                            isLight
                              ? 'bg-white border-slate-200 hover:border-[#E02E3D]'
                              : 'bg-[#161616] border-white/10 hover:border-[#E02E3D]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className="w-11 h-11 shrink-0 flex items-center justify-center text-white bg-[#E02E3D]">
                                <ChannelIcon id="custom" className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <div
                                  className={`text-sm font-bold ${
                                    isLight ? 'text-slate-900' : 'text-white'
                                  }`}
                                >
                                  {title}
                                </div>
                                {custom.handle && (
                                  <div
                                    dir="ltr"
                                    className={`text-xs truncate ${
                                      isLight ? 'text-slate-500' : 'text-white/55'
                                    }`}
                                  >
                                    {custom.handle}
                                  </div>
                                )}
                              </div>
                            </div>
                            <ExternalLink
                              className={`w-4 h-4 shrink-0 ${
                                isLight
                                  ? 'text-slate-400 group-hover:text-[#E02E3D]'
                                  : 'text-white/40 group-hover:text-white'
                              }`}
                              aria-hidden="true"
                            />
                          </div>

                          <div
                            dir="ltr"
                            className={`text-[11px] font-mono truncate pt-3 border-t ${
                              isLight
                                ? 'border-slate-100 text-slate-500'
                                : 'border-white/10 text-white/50'
                            }`}
                          >
                            {href}
                          </div>
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* SECTION 2: COMPANY PROFILE, VISION & MANUFACTURING PILLARS + SINGLE QR */}
        <section
          className={`pt-12 border-t grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          <div className="lg:col-span-7 space-y-8">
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
                className={`text-2xl sm:text-3xl font-bold leading-tight text-balance ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {headline}
              </h2>
              <p
                className={`text-sm sm:text-base leading-relaxed ${
                  isLight ? 'text-slate-600' : 'text-white/70'
                }`}
              >
                {body}
              </p>

              <div
                className={`inline-flex items-center gap-2.5 pt-1 text-xs sm:text-sm ${
                  isLight ? 'text-slate-700' : 'text-white/75'
                }`}
              >
                <MapPin className="w-4 h-4 text-[#E02E3D] shrink-0" aria-hidden="true" />
                <span>{addressDisplay}</span>
              </div>
            </div>

            {/* Quantified Stats Strip */}
            <div
              className={`grid grid-cols-2 sm:grid-cols-4 gap-px border ${
                isLight ? 'bg-slate-200 border-slate-200' : 'bg-white/10 border-white/10'
              }`}
            >
              {kpis.map((kpi) => (
                <div
                  key={kpi.label}
                  className={`p-4 sm:p-5 space-y-1 ${
                    isLight ? 'bg-[#F6F7F9]' : 'bg-[#161616]'
                  }`}
                >
                  <div
                    dir="ltr"
                    className={`text-2xl font-bold font-mono-num ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {kpi.value}
                  </div>
                  <div
                    className={`text-xs leading-snug ${
                      isLight ? 'text-slate-600' : 'text-white/55'
                    }`}
                  >
                    {kpi.label}
                  </div>
                </div>
              ))}
            </div>

            {/* Vision, Mission, Values */}
            {visionPoints.length > 0 && (
              <div className="space-y-3">
                <h3
                  className={`text-sm font-bold ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {language === 'ar'
                    ? 'رؤيتنا ورسالتنا وقيمنا'
                    : 'Our Vision, Mission & Values'}
                </h3>
                <div className="space-y-2.5">
                  {visionPoints.map((pt, idx) => (
                    <div
                      key={pt}
                      className={`p-4 border flex items-start gap-3 ${
                        isLight
                          ? 'bg-white border-slate-200 text-slate-700'
                          : 'bg-[#161616] border-white/10 text-white/80'
                      }`}
                    >
                      <span className="font-mono-num text-xs font-bold text-[#E02E3D] mt-0.5 shrink-0">
                        0{idx + 1}.
                      </span>
                      <span className="text-xs sm:text-sm leading-relaxed">{pt}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4 Pillars */}
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-px border ${
                isLight ? 'bg-slate-200 border-slate-200' : 'bg-white/10 border-white/10'
              }`}
            >
              {MANUFACTURING_PILLARS.map((pillar) => (
                <div
                  key={pillar.num}
                  className={`p-5 flex flex-col justify-between gap-3 ${
                    isLight ? 'bg-white' : 'bg-[#161616]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-xs font-bold text-[#E02E3D]">
                      {pillar.num}.
                    </span>
                    <span
                      className={`w-6 h-px ${isLight ? 'bg-slate-300' : 'bg-white/15'}`}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="space-y-1">
                    <h4
                      className={`text-sm font-bold ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {pillar.title[language]}
                    </h4>
                    <p
                      className={`text-xs leading-relaxed ${
                        isLight ? 'text-slate-600' : 'text-white/60'
                      }`}
                    >
                      {pillar.detail[language]}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Facility Visual + Single Unified QR Card */}
          <div className="lg:col-span-5 space-y-6">
            <div
              className={`relative aspect-[16/9] overflow-hidden border ${
                isLight ? 'border-slate-200 bg-slate-100' : 'border-white/10 bg-[#161616]'
              }`}
            >
              <img
                src="/images/about-curing-plant.jpg"
                alt={
                  aboutSeo?.imageAltText?.trim() ||
                  (language === 'ar'
                    ? 'مصنع مراسي للطوب الإسمنتي الآلي - مدينة الصف'
                    : 'Marassi Automated Cement Brick Plant - El Saff City')
                }
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              <div className="absolute bottom-4 inset-x-5 flex flex-wrap items-end justify-between gap-3 text-white">
                <div className="space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-white/75">
                    {language === 'ar'
                      ? 'مصنع مراسي بالمنطقة الصناعية بالصف'
                      : 'Marassi Industrial Facility · El Saff'}
                  </div>
                  <div className="text-sm sm:text-base font-bold">
                    {language === 'ar'
                      ? 'طوبة فوق طوبة… بنبني الثقة'
                      : 'Brick by Brick… Building Trust'}
                  </div>
                </div>
                <span className="font-mono-num text-xs px-2.5 py-1 bg-[#E02E3D] text-white">
                  25 × 12 × 6 cm
                </span>
              </div>
            </div>

            {showSingleQrCard && (
              <div id="unified-qr" className="space-y-3">
                <div className="space-y-1">
                  <h3
                    className={`text-sm font-bold ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {language === 'ar' ? qr.sectionTitleAr : qr.sectionTitleEn}
                  </h3>
                  <p
                    className={`text-xs leading-relaxed ${
                      isLight ? 'text-slate-600' : 'text-white/60'
                    }`}
                  >
                    {language === 'ar' ? qr.sectionSubtitleAr : qr.sectionSubtitleEn}
                  </p>
                </div>

                <QrCodeCard
                  featured
                  loading={isLoadingConfig}
                  title={
                    language === 'ar'
                      ? 'كود QR الموحد — مراسي'
                      : 'Marassi Unified Landing QR'
                  }
                  subtitle={language === 'ar' ? qr.aboutLabelAr : qr.aboutLabelEn}
                  url={aboutPageUrl}
                  href={aboutPageUrl}
                  accentColor="#E02E3D"
                  foregroundColor={qr.foregroundColor}
                  filenameSlug="marassi-unified-landing"
                  language={language}
                  theme={theme}
                />
              </div>
            )}
          </div>
        </section>

        {/* Quiet Footer */}
        <footer
          className={`pt-8 border-t flex flex-wrap items-center justify-between gap-4 text-xs ${
            isLight
              ? 'border-slate-200 text-slate-500'
              : 'border-white/10 text-white/45'
          }`}
        >
          <span>{footerText}</span>
          <button
            type="button"
            onClick={onOpenAdmin}
            className={`inline-flex items-center gap-1.5 font-mono hover:text-[#E02E3D] transition-colors cursor-pointer ${
              isLight ? 'text-slate-700' : 'text-white/70'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
            <span>Admin OS</span>
          </button>
        </footer>
      </main>
    </div>
  );
}
