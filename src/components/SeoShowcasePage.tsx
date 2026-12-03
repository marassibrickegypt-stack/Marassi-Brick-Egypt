import { useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  ExternalLink,
  FileText,
  Layers,
  MapPin,
  Phone,
} from 'lucide-react';
import { applyClientSeoTags } from '../lib/clientSeo';
import {
  parseBreadcrumbs,
  parseH2List,
  parseHreflangList,
  parseInternalLinks,
  toProjectSlug,
} from '../lib/seoIntelligence';
import type {
  DbSeoSetting,
  DbSiteConfig,
  Language,
  ProjectItem,
  PublicTheme,
  SectionId,
} from '../types/marassi';
import { ResponsiveImage } from './ResponsiveImage';
import { TopBar } from './TopBar';

interface SeoShowcasePageProps {
  mode: 'project' | 'article';
  slug: string;
  language: Language;
  theme: PublicTheme;
  projects: ProjectItem[];
  seo?: DbSeoSetting[];
  config?: DbSiteConfig | null;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onBackHome: (targetSection?: SectionId) => void;
  onOpenRoute: (routePath: string) => void;
}

export function SeoShowcasePage({
  mode,
  slug,
  language,
  theme,
  projects,
  seo,
  config,
  onToggleLanguage,
  onToggleTheme,
  onBackHome,
  onOpenRoute,
}: SeoShowcasePageProps) {
  const isLight = theme === 'light';
  const BackArrow = language === 'ar' ? ArrowRight : ArrowLeft;
  const ForwardArrow = language === 'ar' ? ArrowLeft : ArrowRight;

  const routePath = `/${mode === 'project' ? 'projects' : 'articles'}/${slug}`;
  const routeSeo = seo?.find((s) => s.routePath === routePath);

  const project =
    mode === 'project'
      ? projects.find((p) => {
          const derived = toProjectSlug({ id: p.dbId || 0, title: p.title.en || p.title.ar });
          return derived === slug || p.id === slug;
        }) ?? null
      : null;

  const h2Headings = parseH2List(routeSeo?.h2HeadingsJson);
  const internalLinks = parseInternalLinks(routeSeo?.internalLinksJson);
  const configuredBreadcrumbs = parseBreadcrumbs(routeSeo?.breadcrumbsJson);
  const hreflangTags = parseHreflangList(routeSeo?.hreflangJson);

  const displayTitle =
    routeSeo?.h1Heading?.trim() ||
    (project ? project.title[language] : routeSeo?.metaTitle?.trim() || slug);
  const displayDesc =
    routeSeo?.metaDescription?.trim() ||
    (project ? project.summary[language] : '');
  const displayImage =
    routeSeo?.ogImageUrl?.trim() ||
    project?.image ||
    '/images/projects-coastal-site.jpg';
  const displayAlt =
    routeSeo?.imageAltText?.trim() ||
    displayTitle;

  const fallbackBreadcrumbs = [
    { name: language === 'ar' ? 'الرئيسية' : 'Home', url: '/' },
    {
      name:
        mode === 'project'
          ? language === 'ar'
            ? 'المشاريع'
            : 'Projects'
          : language === 'ar'
            ? 'المقالات والأدلة'
            : 'Articles & Guides',
      url: mode === 'project' ? '/#projects' : '/',
    },
    { name: displayTitle, url: routePath },
  ];
  const breadcrumbs =
    configuredBreadcrumbs.length > 0 ? configuredBreadcrumbs : fallbackBreadcrumbs;

  useEffect(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const canonicalUrl =
      routeSeo?.canonicalUrl?.trim() || `${origin}${routePath}`;
    const title =
      routeSeo?.metaTitle?.trim() ||
      (project
        ? `${project.title[language]} | Marassi Brick`
        : `${slug} | Marassi Brick`);
    const description =
      routeSeo?.metaDescription?.trim() ||
      (project
        ? project.summary[language]
        : 'مواصفات وأدلة تصنيع الطوب الإسمنتي الآلي والبلوك الخرساني من شركة مراسي.');

    const combinedKw = [routeSeo?.focusKeywords || '', routeSeo?.secondaryKeywords || '']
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
      ogType: routeSeo?.ogType || 'article',
      ogTitle: routeSeo?.ogTitle || title,
      ogDescription: routeSeo?.ogDescription || description,
      ogImageUrl: displayImage,
      ogImageAlt: displayAlt,
      ogLocale: language === 'ar' ? 'ar_EG' : 'en_US',
      twitterCard: routeSeo?.twitterCard || 'summary_large_image',
      twitterTitle: routeSeo?.twitterTitle || routeSeo?.ogTitle || title,
      twitterDescription:
        routeSeo?.twitterDescription || routeSeo?.ogDescription || description,
      twitterImageUrl: routeSeo?.twitterImageUrl || displayImage,
      robots: routeSeo?.noindex ? 'noindex, nofollow' : 'index, follow',
      schemaJsonLd: routeSeo?.schemaJsonLd || '',
      breadcrumbs,
      hreflangTags:
        hreflangTags.length > 0
          ? hreflangTags
          : canonicalUrl
            ? [
                { lang: 'ar-EG', url: canonicalUrl },
                { lang: 'en', url: canonicalUrl },
                { lang: 'x-default', url: canonicalUrl },
              ]
            : [],
    });
  }, [routeSeo, project, slug, routePath, language, displayImage, displayAlt, breadcrumbs, hreflangTags]);

  if (!project && !routeSeo) {
    return (
      <div
        className={`min-h-screen flex flex-col items-center justify-center p-6 ${
          isLight ? 'bg-white text-slate-900' : 'bg-[#121212] text-white'
        }`}
      >
        <p className="text-sm mb-4">
          {language === 'ar'
            ? 'الصفحة غير متوفرة حالياً.'
            : 'Requested showcase page could not be found.'}
        </p>
        <button
          type="button"
          onClick={() => onBackHome(mode === 'project' ? 'projects' : undefined)}
          className="px-5 py-2.5 text-xs font-medium bg-[#E02E3D] text-white cursor-pointer"
        >
          {language === 'ar' ? 'العودة للرئيسية' : 'Back to Home'}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen transition-colors duration-200 ${
        isLight ? 'bg-white text-slate-900' : 'bg-[#121212] text-white'
      }`}
    >
      <TopBar
        language={language}
        theme={theme}
        activeSection={mode === 'project' ? 'projects' : 'about'}
        phoneDisplay={config?.phoneDisplay}
        logoUrl={config?.logoUrl}
        onToggleLanguage={onToggleLanguage}
        onToggleTheme={onToggleTheme}
        onNavigate={(sec) => onBackHome(sec)}
        onOpenMobileMenu={() => onBackHome(mode === 'project' ? 'projects' : undefined)}
      />

      <main className="pt-28 pb-24 px-5 sm:px-8 lg:px-12 max-w-[1280px] mx-auto space-y-12">
        {/* Top Breadcrumbs */}
        <div
          className={`flex flex-wrap items-center justify-between gap-4 pb-6 border-b ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => onBackHome(mode === 'project' ? 'projects' : undefined)}
              className={`inline-flex items-center gap-2 font-medium transition-colors cursor-pointer ${
                isLight
                  ? 'text-slate-700 hover:text-[#E02E3D]'
                  : 'text-white/75 hover:text-[#E02E3D]'
              }`}
            >
              <BackArrow className="w-4 h-4" aria-hidden="true" />
              <span>
                {mode === 'project'
                  ? language === 'ar'
                    ? 'العودة للمشاريع'
                    : 'Back to Projects'
                  : language === 'ar'
                    ? 'العودة للرئيسية'
                    : 'Back to Home'}
              </span>
            </button>
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2">
              {breadcrumbs.map((crumb, idx) => (
                <span key={`${crumb.name}-${idx}`} className="flex items-center gap-2">
                  <span className={isLight ? 'text-slate-300' : 'text-white/25'}>/</span>
                  {idx < breadcrumbs.length - 1 ? (
                    <a
                      href={crumb.url}
                      onClick={(e) => {
                        if (crumb.url.startsWith('/#')) {
                          e.preventDefault();
                          onBackHome('projects');
                        } else if (crumb.url === '/') {
                          e.preventDefault();
                          onBackHome();
                        } else if (crumb.url.startsWith('/')) {
                          e.preventDefault();
                          onOpenRoute(crumb.url);
                        }
                      }}
                      className={
                        isLight
                          ? 'text-slate-500 hover:text-slate-900'
                          : 'text-white/55 hover:text-white'
                      }
                    >
                      {crumb.name}
                    </a>
                  ) : (
                    <span className="font-semibold text-[#E02E3D]">{crumb.name}</span>
                  )}
                </span>
              ))}
            </nav>
          </div>
        </div>

        {/* Hero Split / Header */}
        <article className="space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="flex items-center gap-3">
                <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
                <span
                  className={`text-xs font-medium inline-flex items-center gap-1.5 ${
                    isLight ? 'text-slate-500' : 'text-white/60'
                  }`}
                >
                  {mode === 'project' ? (
                    <Building2 className="w-3.5 h-3.5 text-[#E02E3D]" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-[#E02E3D]" />
                  )}
                  <span>
                    {mode === 'project'
                      ? language === 'ar'
                        ? 'ملف مشروع توريد معتمد'
                        : 'Verified Project Case Study'
                      : language === 'ar'
                        ? 'دليل فني وهندسي'
                        : 'Engineering Technical Guide'}
                  </span>
                </span>
              </div>

              <h1
                className={`text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight text-balance ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {displayTitle}
              </h1>

              {displayDesc && (
                <p
                  className={`text-sm sm:text-base leading-relaxed ${
                    isLight ? 'text-slate-600' : 'text-white/70'
                  }`}
                >
                  {displayDesc}
                </p>
              )}

              {project && (
                <div
                  className={`grid grid-cols-2 sm:grid-cols-3 gap-4 py-4 border-y ${
                    isLight ? 'border-slate-200' : 'border-white/10'
                  }`}
                >
                  <div>
                    <div
                      className={`text-[11px] flex items-center gap-1 ${
                        isLight ? 'text-slate-500' : 'text-white/50'
                      }`}
                    >
                      <MapPin className="w-3 h-3 text-[#E02E3D]" />
                      <span>{language === 'ar' ? 'الموقع' : 'Location'}</span>
                    </div>
                    <div className="text-xs sm:text-sm font-semibold mt-1">
                      {project.location[language]}
                    </div>
                  </div>
                  <div>
                    <div
                      className={`text-[11px] flex items-center gap-1 ${
                        isLight ? 'text-slate-500' : 'text-white/50'
                      }`}
                    >
                      <Calendar className="w-3 h-3 text-[#E02E3D]" />
                      <span>{language === 'ar' ? 'سنة التنفيذ' : 'Completion'}</span>
                    </div>
                    <div className="text-xs sm:text-sm font-mono-num font-semibold mt-1">
                      {project.year}
                    </div>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <div
                      className={`text-[11px] flex items-center gap-1 ${
                        isLight ? 'text-slate-500' : 'text-white/50'
                      }`}
                    >
                      <Layers className="w-3 h-3 text-[#E02E3D]" />
                      <span>{project.metricUnit[language]}</span>
                    </div>
                    <div className="text-xs sm:text-sm font-mono-num font-bold text-[#E02E3D] mt-1">
                      {project.metricValue}
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onBackHome('contacts')}
                  className="inline-flex items-center gap-2.5 px-6 py-3 text-xs sm:text-sm font-medium bg-[#E02E3D] hover:bg-[#c82231] text-white transition-colors cursor-pointer"
                >
                  <Phone className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {language === 'ar'
                      ? 'اطلب توريد وعرض سعر هندسي'
                      : 'Request Direct Factory Supply Quote'}
                  </span>
                  <ForwardArrow className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div
                className={`aspect-[16/10] overflow-hidden border ${
                  isLight
                    ? 'bg-slate-100 border-slate-200'
                    : 'bg-[#161616] border-white/10'
                }`}
              >
                <ResponsiveImage
                  src={displayImage}
                  alt={displayAlt}
                  width={960}
                  height={600}
                  sizes="(max-width: 1023px) 100vw, 50vw"
                  priority="eager"
                  fetchPriority="high"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>
          </div>

          {/* Configured H2 Sections */}
          {h2Headings.length > 0 && (
            <section
              className={`p-6 sm:p-8 border space-y-5 ${
                isLight
                  ? 'bg-[#F8F9FA] border-slate-200'
                  : 'bg-[#161616] border-white/10'
              }`}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {h2Headings.map((heading, idx) => (
                  <div
                    key={`${heading}-${idx}`}
                    className={`p-5 border space-y-2 ${
                      isLight
                        ? 'bg-white border-slate-200'
                        : 'bg-[#121212] border-white/10'
                    }`}
                  >
                    <span className="font-mono-num text-xs font-bold text-[#E02E3D]">
                      0{idx + 1}.
                    </span>
                    <h2
                      className={`text-base sm:text-lg font-bold ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {heading}
                    </h2>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Configured Internal Links */}
          {internalLinks.length > 0 && (
            <section className="space-y-4">
              <h2
                className={`text-base font-bold ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {language === 'ar'
                  ? 'روابط ومواصفات ذات صلة'
                  : 'Related Specifications & Resources'}
              </h2>
              <nav
                aria-label="Related Links"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
              >
                {internalLinks.map((link, idx) => (
                  <a
                    key={`${link.url}-${idx}`}
                    href={link.url}
                    onClick={(e) => {
                      if (link.url.startsWith('/')) {
                        e.preventDefault();
                        onOpenRoute(link.url);
                      }
                    }}
                    className={`p-4 border flex items-center justify-between gap-3 text-xs sm:text-sm font-medium transition-colors ${
                      isLight
                        ? 'bg-white border-slate-200 hover:border-[#E02E3D] text-slate-800'
                        : 'bg-[#161616] border-white/10 hover:border-[#E02E3D] text-white'
                    }`}
                  >
                    <span>{link.anchor}</span>
                    <ExternalLink className="w-4 h-4 text-[#E02E3D] shrink-0" />
                  </a>
                ))}
              </nav>
            </section>
          )}
        </article>
      </main>
    </div>
  );
}
