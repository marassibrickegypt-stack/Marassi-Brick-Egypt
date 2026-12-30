import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiAssistantWidget } from './components/AiAssistantWidget';
import { BottomHud } from './components/BottomHud';
import { ClientLogosBanner } from './components/ClientLogosBanner';
import { FloatingWhatsAppButton } from './components/FloatingWhatsAppButton';
import { MobileDrawer } from './components/MobileDrawer';
import { TopBar } from './components/TopBar';
import { VerticalNavRail } from './components/VerticalNavRail';
import { AboutSection } from './components/sections/AboutSection';
import { CalculatorSection } from './components/sections/CalculatorSection';
import { CatalogSection } from './components/sections/CatalogSection';
import { ContactsSection } from './components/sections/ContactsSection';
import { HeroSection } from './components/sections/HeroSection';
import { ProjectsSection } from './components/sections/ProjectsSection';
import { QualitySection } from './components/sections/QualitySection';
import { SECTIONS } from './data/marassiData';
import { OFFICIAL_CATALOG_PRODUCTS, resolveProductSlug } from './data/officialCatalog2026';
import { applyClientSeoTags } from './lib/clientSeo';
import {
  parseBreadcrumbs,
  parseHreflangList,
} from './lib/seoIntelligence';
import { extractMappedSiteData } from './lib/siteDataMapper';
import { parseSocialAndQrConfig } from './lib/socialAndQr';
import { trackTelemetryEvent } from './lib/tracker';
import type {
  Language,
  PublicSiteDataPayload,
  PublicTheme,
  QuoteDraft,
  SectionId,
} from './types/marassi';

const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard').then((m) => ({
    default: m.AdminDashboard,
  }))
);

const ProductDetailPage = lazy(() =>
  import('./components/ProductDetailPage').then((m) => ({
    default: m.ProductDetailPage,
  }))
);

const AboutPage = lazy(() =>
  import('./components/AboutPage').then((m) => ({
    default: m.AboutPage,
  }))
);

const SeoShowcasePage = lazy(() =>
  import('./components/SeoShowcasePage').then((m) => ({
    default: m.SeoShowcasePage,
  }))
);

function parseProductSlugFromPath(pathname: string): string | null {
  if (!pathname.startsWith('/products/')) return null;
  const slug = pathname.slice('/products/'.length).replace(/\/+$/, '');
  return slug ? resolveProductSlug(decodeURIComponent(slug)) : null;
}

function parseProjectSlugFromPath(pathname: string): string | null {
  if (!pathname.startsWith('/projects/')) return null;
  const slug = pathname.slice('/projects/'.length).replace(/\/+$/, '');
  return slug ? decodeURIComponent(slug) : null;
}

function parseArticleSlugFromPath(pathname: string): string | null {
  if (!pathname.startsWith('/articles/')) return null;
  const slug = pathname.slice('/articles/'.length).replace(/\/+$/, '');
  return slug ? decodeURIComponent(slug) : null;
}

function isAboutPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === '/about' || clean === '/links' || clean === '/connect';
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')
  );
  const [isAboutRoute, setIsAboutRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' && isAboutPath(window.location.pathname)
  );
  const [activeProductSlug, setActiveProductSlug] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseProductSlugFromPath(window.location.pathname) : null
  );
  const [activeProjectSlug, setActiveProjectSlug] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseProjectSlugFromPath(window.location.pathname) : null
  );
  const [activeArticleSlug, setActiveArticleSlug] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseArticleSlugFromPath(window.location.pathname) : null
  );
  const [language, setLanguage] = useState<Language>('ar');
  const [theme, setTheme] = useState<PublicTheme>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('marassi_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    }
    return 'dark';
  });
  const [activeSection, setActiveSection] = useState<SectionId>('hero');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [siteData, setSiteData] = useState<PublicSiteDataPayload | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string>(
    OFFICIAL_CATALOG_PRODUCTS[0]?.slug || 'solid-brick-12'
  );
  const [quoteDraft, setQuoteDraft] = useState<QuoteDraft | null>(null);

  const slideEnterTimeRef = useRef<number>(Date.now());
  const lastSlideIdxRef = useRef<number>(1);
  const pageViewSentRef = useRef<boolean>(false);
  const userToggledLangRef = useRef<boolean>(false);
  const lastFetchedAtRef = useRef<number>(0);

  const fetchSiteData = useCallback(async (broadcastUpdate = false) => {
    try {
      const res = await fetch(`/api/public/site-data?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      });
      if (res.ok) {
        const data: PublicSiteDataPayload = await res.json();
        lastFetchedAtRef.current = Date.now();
        setSiteData(data);
        if (
          !userToggledLangRef.current &&
          (data.config?.defaultLanguage === 'en' || data.config?.defaultLanguage === 'ar')
        ) {
          setLanguage(data.config.defaultLanguage);
        }
        if (data.products.length > 0) {
          setSelectedProductId((prev) =>
            data.products.some((p) => p.slug === prev) ? prev : data.products[0].slug
          );
        }
        if (broadcastUpdate && typeof window !== 'undefined') {
          try {
            if ('BroadcastChannel' in window) {
              const ch = new BroadcastChannel('marassi_site_sync');
              ch.postMessage({ type: 'updated', at: Date.now() });
              ch.close();
            }
            window.localStorage.setItem('marassi_site_sync_at', String(Date.now()));
          } catch {
            // ignore storage/channel errors
          }
        }
      }
    } catch {
      // Uses static fallbacks gracefully if network unavailable
    }
  }, []);

  const refreshAndBroadcastSiteData = useCallback(async () => {
    await fetchSiteData(true);
  }, [fetchSiteData]);

  useEffect(() => {
    fetchSiteData();
  }, [fetchSiteData]);

  // Cross-tab & window-focus live database synchronization for public routes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleSyncSignal = () => {
      fetchSiteData(false);
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' && !isAdminRoute) {
        if (Date.now() - lastFetchedAtRef.current > 3000) {
          fetchSiteData(false);
        }
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'marassi_site_sync_at') {
        handleSyncSignal();
      }
    };

    let bc: BroadcastChannel | null = null;
    try {
      if ('BroadcastChannel' in window) {
        bc = new BroadcastChannel('marassi_site_sync');
        bc.onmessage = handleSyncSignal;
      }
    } catch {
      bc = null;
    }

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('storage', handleStorage);

    return () => {
      bc?.close();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('storage', handleStorage);
    };
  }, [fetchSiteData, isAdminRoute]);

  // Browser back/forward sync for /admin, /about, /products/:slug, /projects/:slug, /articles/:slug, and /
  useEffect(() => {
    const onPopState = () => {
      const p = window.location.pathname;
      setIsAdminRoute(p.startsWith('/admin'));
      setIsAboutRoute(isAboutPath(p));
      setActiveProductSlug(parseProductSlugFromPath(p));
      setActiveProjectSlug(parseProjectSlugFromPath(p));
      setActiveArticleSlug(parseArticleSlugFromPath(p));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync HTML dir/lang across both public site and Admin OS
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  // Sync HTML data-theme attribute & save preference
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem('marassi_theme', theme);
    } catch {
      // ignore storage quota error
    }
  }, [theme]);

  // Apply live SEO settings (<title>, <meta>, Canonical, OG, Twitter, hreflang, JSON-LD) on home route
  useEffect(() => {
    if (
      isAdminRoute ||
      isAboutRoute ||
      activeProductSlug ||
      activeProjectSlug ||
      activeArticleSlug ||
      !siteData?.seo ||
      siteData.seo.length === 0
    ) {
      return;
    }
    const rootSeo =
      siteData.seo.find((s) => s.routePath === '/') ?? siteData.seo[0];
    if (!rootSeo) return;

    const combinedKeywords = [
      rootSeo.focusKeywords || '',
      rootSeo.secondaryKeywords || '',
    ]
      .join(',')
      .split(/[,،]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ');

    applyClientSeoTags({
      title: rootSeo.metaTitle,
      description: rootSeo.metaDescription,
      keywords: combinedKeywords || undefined,
      canonicalUrl: rootSeo.canonicalUrl,
      ogType: rootSeo.ogType || 'website',
      ogTitle: rootSeo.ogTitle || rootSeo.metaTitle,
      ogDescription: rootSeo.ogDescription || rootSeo.metaDescription,
      ogImageUrl: rootSeo.ogImageUrl || '/images/hero-brick-factory.jpg',
      ogImageAlt: rootSeo.imageAltText || rootSeo.metaTitle,
      ogLocale: language === 'ar' ? 'ar_EG' : 'en_US',
      twitterCard: rootSeo.twitterCard || 'summary_large_image',
      twitterTitle: rootSeo.twitterTitle || rootSeo.ogTitle || rootSeo.metaTitle,
      twitterDescription:
        rootSeo.twitterDescription || rootSeo.ogDescription || rootSeo.metaDescription,
      twitterImageUrl: rootSeo.twitterImageUrl || rootSeo.ogImageUrl || '/images/hero-brick-factory.jpg',
      robots: rootSeo.noindex ? 'noindex, nofollow' : 'index, follow',
      schemaJsonLd: rootSeo.schemaJsonLd,
      breadcrumbs: parseBreadcrumbs(rootSeo.breadcrumbsJson),
      hreflangTags: parseHreflangList(rootSeo.hreflangJson),
    });
  }, [
    siteData,
    isAdminRoute,
    isAboutRoute,
    activeProductSlug,
    activeProjectSlug,
    activeArticleSlug,
    language,
  ]);

  // First-party initial page_view telemetry on public site
  useEffect(() => {
    if (isAdminRoute || pageViewSentRef.current) return;
    pageViewSentRef.current = true;
    trackTelemetryEvent('page_view', { slideIndex: 1, durationMs: 0 });
  }, [isAdminRoute]);

  // Track active slide + dwell duration when scrolling public home sections
  useEffect(() => {
    if (
      isAdminRoute ||
      isAboutRoute ||
      activeProductSlug ||
      activeProjectSlug ||
      activeArticleSlug
    ) {
      return;
    }
    const sections = Array.from(
      document.querySelectorAll<HTMLElement>('section[data-section]')
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('data-section') as SectionId | null;
            if (!id) continue;
            setActiveSection(id);

            const idx = SECTIONS.findIndex((s) => s.id === id) + 1;
            if (idx > 0 && idx !== lastSlideIdxRef.current) {
              const now = Date.now();
              const dwellMs = now - slideEnterTimeRef.current;
              trackTelemetryEvent('slide_view', {
                slideIndex: lastSlideIdxRef.current,
                durationMs: dwellMs,
              });
              lastSlideIdxRef.current = idx;
              slideEnterTimeRef.current = now;
            }
          }
        }
      },
      { threshold: 0.45 }
    );

    sections.forEach((sec) => observer.observe(sec));
    return () => observer.disconnect();
  }, [isAdminRoute, isAboutRoute, activeProductSlug, activeProjectSlug, activeArticleSlug]);

  const navigateToSection = useCallback((id: SectionId) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const openAdminPortal = useCallback(() => {
    window.history.pushState({}, '', '/admin');
    setIsAdminRoute(true);
    setIsAboutRoute(false);
    setActiveProductSlug(null);
    setActiveProjectSlug(null);
    setActiveArticleSlug(null);
    window.scrollTo({ top: 0 });
  }, []);

  const openLiveSite = useCallback(
    (targetSection?: SectionId) => {
      window.history.pushState({}, '', '/');
      setIsAdminRoute(false);
      setIsAboutRoute(false);
      setActiveProductSlug(null);
      setActiveProjectSlug(null);
      setActiveArticleSlug(null);
      fetchSiteData();
      if (targetSection) {
        setTimeout(() => navigateToSection(targetSection), 60);
      } else {
        window.scrollTo({ top: 0 });
      }
    },
    [fetchSiteData, navigateToSection]
  );

  const openAboutPage = useCallback(() => {
    window.history.pushState({}, '', '/about');
    setIsAdminRoute(false);
    setActiveProductSlug(null);
    setActiveProjectSlug(null);
    setActiveArticleSlug(null);
    setIsAboutRoute(true);
    window.scrollTo({ top: 0 });
    trackTelemetryEvent('page_view', { slideIndex: 2, durationMs: 0 });
  }, []);

  const openProductPage = useCallback((slug: string, dbId?: number) => {
    setSelectedProductId(slug);
    setIsAboutRoute(false);
    setActiveProjectSlug(null);
    setActiveArticleSlug(null);
    setActiveProductSlug(slug);
    window.history.pushState({}, '', `/products/${encodeURIComponent(slug)}`);
    window.scrollTo({ top: 0 });
    trackTelemetryEvent('product_inspect', {
      slideIndex: 3,
      productId: dbId ?? null,
    });
  }, []);

  const openShowcaseRoute = useCallback(
    (rawRoute: string) => {
      const clean = rawRoute.trim() || '/';
      if (clean === '/') {
        openLiveSite();
        return;
      }
      if (clean.startsWith('/#')) {
        openLiveSite(clean.slice(2) as SectionId);
        return;
      }
      if (isAboutPath(clean)) {
        openAboutPage();
        return;
      }
      const prodSlug = parseProductSlugFromPath(clean);
      if (prodSlug) {
        openProductPage(prodSlug);
        return;
      }
      const projSlug = parseProjectSlugFromPath(clean);
      if (projSlug) {
        setIsAdminRoute(false);
        setIsAboutRoute(false);
        setActiveProductSlug(null);
        setActiveArticleSlug(null);
        setActiveProjectSlug(projSlug);
        window.history.pushState({}, '', `/projects/${encodeURIComponent(projSlug)}`);
        window.scrollTo({ top: 0 });
        trackTelemetryEvent('page_view', { slideIndex: 5, durationMs: 0 });
        return;
      }
      const artSlug = parseArticleSlugFromPath(clean);
      if (artSlug) {
        setIsAdminRoute(false);
        setIsAboutRoute(false);
        setActiveProductSlug(null);
        setActiveProjectSlug(null);
        setActiveArticleSlug(artSlug);
        window.history.pushState({}, '', `/articles/${encodeURIComponent(artSlug)}`);
        window.scrollTo({ top: 0 });
        trackTelemetryEvent('page_view', { slideIndex: 2, durationMs: 0 });
        return;
      }
      openLiveSite();
    },
    [openAboutPage, openLiveSite, openProductPage]
  );

  const toggleLanguage = useCallback(() => {
    userToggledLangRef.current = true;
    setLanguage((prev) => (prev === 'ar' ? 'en' : 'ar'));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const mapped = useMemo(() => extractMappedSiteData(siteData), [siteData]);
  const socialAndQr = useMemo(() => parseSocialAndQrConfig(mapped.config), [mapped.config]);
  const primaryPhoneVisible =
    socialAndQr.channels.phone.visible &&
    socialAndQr.channels.phone.url.trim() !== '';

  const handleSelectProduct = useCallback((slug: string, dbId?: number) => {
    setSelectedProductId(slug);
    trackTelemetryEvent('product_inspect', {
      slideIndex: 3,
      productId: dbId ?? null,
    });
  }, []);

  const handleCalculateForProduct = useCallback(
    (productId: string) => {
      setSelectedProductId(productId);
      if (activeProductSlug || isAboutRoute) {
        openLiveSite('calculator');
      } else {
        navigateToSection('calculator');
      }
    },
    [activeProductSlug, isAboutRoute, navigateToSection, openLiveSite]
  );

  const handleAttachQuote = useCallback(
    (draft: QuoteDraft) => {
      setQuoteDraft(draft);
      trackTelemetryEvent('calculator_used', {
        slideIndex: 4,
        productId: draft.dbProductId ?? null,
        durationMs: Date.now() - slideEnterTimeRef.current,
      });
      if (activeProductSlug || isAboutRoute) {
        openLiveSite('contacts');
      } else {
        navigateToSection('contacts');
      }
    },
    [activeProductSlug, isAboutRoute, navigateToSection, openLiveSite]
  );

  if (isAdminRoute) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#121212]" />}>
        <AdminDashboard
          language={language}
          onToggleLanguage={toggleLanguage}
          siteData={siteData}
          onRefreshPublicSiteData={refreshAndBroadcastSiteData}
          onViewLiveSite={() => openLiveSite()}
        />
      </Suspense>
    );
  }

  if (isAboutRoute) {
    return (
      <Suspense
        fallback={
          <div
            className={`min-h-screen ${
              theme === 'light' ? 'bg-white' : 'bg-[#121212]'
            }`}
          />
        }
      >
        <AboutPage
          language={language}
          theme={theme}
          section={mapped.sectionsBySlide['02']}
          config={mapped.config}
          seo={siteData?.seo}
          isLoadingConfig={siteData === null}
          onToggleLanguage={toggleLanguage}
          onToggleTheme={toggleTheme}
          onBackHome={(sec) => openLiveSite(sec)}
          onOpenAdmin={openAdminPortal}
        />
        <FloatingWhatsAppButton
          language={language}
          theme={theme}
          config={mapped.config}
          hasBottomHud={false}
        />
        <AiAssistantWidget
          language={language}
          theme={theme}
          products={mapped.products}
          hasBottomHud={false}
          currentRoute="/about"
          onNavigateSection={(sec) => openLiveSite(sec)}
          onOpenProduct={openProductPage}
          onOpenAbout={openAboutPage}
          onCalculateForProduct={handleCalculateForProduct}
          onAttachQuote={handleAttachQuote}
        />
      </Suspense>
    );
  }

  if (activeProductSlug) {
    return (
      <Suspense
        fallback={
          <div
            className={`min-h-screen ${
              theme === 'light' ? 'bg-white' : 'bg-[#121212]'
            }`}
          />
        }
      >
        <ProductDetailPage
          language={language}
          theme={theme}
          products={mapped.products}
          productSlug={activeProductSlug}
          config={mapped.config}
          seo={siteData?.seo}
          onToggleLanguage={toggleLanguage}
          onToggleTheme={toggleTheme}
          onBackHome={(sec) => openLiveSite(sec)}
          onOpenProduct={openProductPage}
          onOpenRoute={openShowcaseRoute}
          onCalculateForProduct={handleCalculateForProduct}
          onAttachQuote={handleAttachQuote}
        />
        <FloatingWhatsAppButton
          language={language}
          theme={theme}
          config={mapped.config}
          hasBottomHud={false}
        />
        <AiAssistantWidget
          language={language}
          theme={theme}
          products={mapped.products}
          hasBottomHud={false}
          currentRoute={`/products/${activeProductSlug}`}
          onNavigateSection={(sec) => openLiveSite(sec)}
          onOpenProduct={openProductPage}
          onOpenAbout={openAboutPage}
          onCalculateForProduct={handleCalculateForProduct}
          onAttachQuote={handleAttachQuote}
        />
      </Suspense>
    );
  }

  if (activeProjectSlug || activeArticleSlug) {
    const mode = activeProjectSlug ? 'project' : 'article';
    const slug = activeProjectSlug || activeArticleSlug || '';
    return (
      <Suspense
        fallback={
          <div
            className={`min-h-screen ${
              theme === 'light' ? 'bg-white' : 'bg-[#121212]'
            }`}
          />
        }
      >
        <SeoShowcasePage
          mode={mode}
          slug={slug}
          language={language}
          theme={theme}
          projects={mapped.projects}
          seo={siteData?.seo}
          config={mapped.config}
          onToggleLanguage={toggleLanguage}
          onToggleTheme={toggleTheme}
          onBackHome={(sec) => openLiveSite(sec)}
          onOpenRoute={openShowcaseRoute}
        />
        <FloatingWhatsAppButton
          language={language}
          theme={theme}
          config={mapped.config}
          hasBottomHud={false}
        />
        <AiAssistantWidget
          language={language}
          theme={theme}
          products={mapped.products}
          hasBottomHud={false}
          currentRoute={`/${mode === 'project' ? 'projects' : 'articles'}/${slug}`}
          onNavigateSection={(sec) => openLiveSite(sec)}
          onOpenProduct={openProductPage}
          onOpenAbout={openAboutPage}
          onCalculateForProduct={handleCalculateForProduct}
          onAttachQuote={handleAttachQuote}
        />
      </Suspense>
    );
  }

  const isLight = theme === 'light';

  return (
    <div
      className={`min-h-screen relative selection:bg-[#E02E3D] selection:text-white transition-colors duration-200 ${
        isLight ? 'bg-white text-slate-900' : 'bg-[#121212] text-white'
      }`}
    >
      <TopBar
        language={language}
        theme={theme}
        activeSection={activeSection}
        phoneDisplay={primaryPhoneVisible ? socialAndQr.channels.phone.url : undefined}
        hidePhone={!primaryPhoneVisible}
        logoUrl={mapped.config?.logoUrl}
        onToggleLanguage={toggleLanguage}
        onToggleTheme={toggleTheme}
        onNavigate={navigateToSection}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />

      <VerticalNavRail
        language={language}
        theme={theme}
        activeSection={activeSection}
        onNavigate={navigateToSection}
      />

      {mobileMenuOpen && (
        <MobileDrawer
          open={mobileMenuOpen}
          language={language}
          theme={theme}
          activeSection={activeSection}
          phoneDisplay={primaryPhoneVisible ? socialAndQr.channels.phone.url : undefined}
          hidePhone={!primaryPhoneVisible}
          onClose={() => setMobileMenuOpen(false)}
          onNavigate={navigateToSection}
          onOpenAbout={openAboutPage}
          onToggleLanguage={toggleLanguage}
          onToggleTheme={toggleTheme}
        />
      )}

      <main>
        <HeroSection
          language={language}
          theme={theme}
          section={mapped.sectionsBySlide['01']}
          seo={siteData?.seo?.find((s) => s.routePath === '/')}
          onNavigate={navigateToSection}
          onCtaClick={() =>
            trackTelemetryEvent('cta_click', { slideIndex: 1 })
          }
        />
        <ClientLogosBanner
          language={language}
          theme={theme}
          config={mapped.config}
        />
        <AboutSection
          language={language}
          theme={theme}
          section={mapped.sectionsBySlide['02']}
          config={mapped.config}
          onNavigate={navigateToSection}
          onOpenAbout={openAboutPage}
        />
        <CatalogSection
          language={language}
          theme={theme}
          products={mapped.products}
          section={mapped.sectionsBySlide['03']}
          onOpenProduct={openProductPage}
          onNavigate={navigateToSection}
        />
        <CalculatorSection
          language={language}
          theme={theme}
          products={mapped.products}
          section={mapped.sectionsBySlide['04']}
          selectedProductId={selectedProductId}
          onSelectProduct={handleSelectProduct}
          onAttachQuote={handleAttachQuote}
        />
        <ProjectsSection
          language={language}
          theme={theme}
          projects={mapped.projects}
          section={mapped.sectionsBySlide['05']}
          onOpenProject={(slug) =>
            openShowcaseRoute(`/projects/${encodeURIComponent(slug)}`)
          }
        />
        <QualitySection
          language={language}
          theme={theme}
          products={mapped.products}
          licenses={mapped.licenses}
          section={mapped.sectionsBySlide['06']}
          onInspectProduct={openProductPage}
        />
        <ContactsSection
          language={language}
          theme={theme}
          config={mapped.config}
          section={mapped.sectionsBySlide['07']}
          quoteDraft={quoteDraft}
          onClearQuoteDraft={() => setQuoteDraft(null)}
          onOpenAbout={openAboutPage}
        />
      </main>

      <FloatingWhatsAppButton
        language={language}
        theme={theme}
        config={mapped.config}
        hasBottomHud={true}
      />

      <AiAssistantWidget
        language={language}
        theme={theme}
        products={mapped.products}
        hasBottomHud={true}
        currentRoute="/"
        onNavigateSection={navigateToSection}
        onOpenProduct={openProductPage}
        onOpenAbout={openAboutPage}
        onCalculateForProduct={handleCalculateForProduct}
        onAttachQuote={handleAttachQuote}
      />

      <BottomHud
        language={language}
        theme={theme}
        activeSection={activeSection}
        config={mapped.config}
        onNavigate={navigateToSection}
        onOpenAbout={openAboutPage}
        onOpenAdmin={openAdminPortal}
      />
    </div>
  );
}
