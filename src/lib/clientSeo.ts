import type { SeoBreadcrumbItem, SeoHreflangItem } from '../types/marassi';

export interface ClientSeoMetaInput {
  title: string;
  description: string;
  keywords?: string;
  canonicalUrl?: string;
  ogType?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImageUrl?: string;
  ogImageAlt?: string;
  ogUrl?: string;
  ogLocale?: string;
  twitterCard?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImageUrl?: string;
  robots?: string;
  schemaJsonLd?: string;
  breadcrumbs?: SeoBreadcrumbItem[];
  hreflangTags?: SeoHreflangItem[];
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined' || !content) return;
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function setCanonicalLink(href: string) {
  if (typeof document === 'undefined' || !href) return;
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.appendChild(el);
  }
  el.href = href;
}

function setHreflangLinks(tags: SeoHreflangItem[] | undefined) {
  if (typeof document === 'undefined') return;
  const existing = document.querySelectorAll('link[rel="alternate"][hreflang]');
  existing.forEach((node) => node.remove());
  if (!tags || tags.length === 0) return;

  for (const tag of tags) {
    if (!tag.lang || !tag.url) continue;
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.hreflang = tag.lang;
    link.href = tag.url;
    document.head.appendChild(link);
  }
}

function toAbsUrl(pathOrUrl: string, origin: string): string {
  const clean = (pathOrUrl || '').trim();
  if (!clean) return `${origin}/images/hero-brick-factory.jpg`;
  if (/^https?:\/\//i.test(clean)) return clean;
  return `${origin}${clean.startsWith('/') ? '' : '/'}${clean}`;
}

export function applyClientSeoTags(input: ClientSeoMetaInput) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const origin = window.location.origin;

  if (input.title) {
    document.title = input.title;
  }

  const canonical =
    input.canonicalUrl?.trim() || `${origin}${window.location.pathname || '/'}`;
  const ogUrl = input.ogUrl?.trim() || canonical;
  const ogImage = toAbsUrl(input.ogImageUrl || '/images/hero-brick-factory.jpg', origin);
  const twitterImage = toAbsUrl(
    input.twitterImageUrl || input.ogImageUrl || '/images/hero-brick-factory.jpg',
    origin
  );

  setMetaTag('name', 'description', input.description);
  if (input.keywords) {
    setMetaTag('name', 'keywords', input.keywords);
  }
  setMetaTag('name', 'robots', input.robots || 'index, follow');
  setMetaTag('property', 'og:type', input.ogType || 'website');
  setMetaTag('property', 'og:title', input.ogTitle || input.title);
  setMetaTag('property', 'og:description', input.ogDescription || input.description);
  setMetaTag('property', 'og:url', ogUrl);
  setMetaTag('property', 'og:image', ogImage);
  if (input.ogImageAlt) {
    setMetaTag('property', 'og:image:alt', input.ogImageAlt);
  }
  if (input.ogLocale) {
    setMetaTag('property', 'og:locale', input.ogLocale);
  }
  setMetaTag('name', 'twitter:card', input.twitterCard || 'summary_large_image');
  setMetaTag('name', 'twitter:title', input.twitterTitle || input.ogTitle || input.title);
  setMetaTag(
    'name',
    'twitter:description',
    input.twitterDescription || input.ogDescription || input.description
  );
  setMetaTag('name', 'twitter:image', twitterImage);
  setCanonicalLink(canonical);
  setHreflangLinks(input.hreflangTags);

  let effectiveSchema = (input.schemaJsonLd || '').trim();
  if (input.breadcrumbs && input.breadcrumbs.length > 0 && !effectiveSchema.includes('BreadcrumbList')) {
    const bcGraph = {
      '@type': 'BreadcrumbList',
      itemListElement: input.breadcrumbs.map((b, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: b.name,
        item: toAbsUrl(b.url, origin),
      })),
    };
    if (!effectiveSchema) {
      effectiveSchema = JSON.stringify({ '@context': 'https://schema.org', ...bcGraph }, null, 2);
    } else {
      try {
        const parsed = JSON.parse(effectiveSchema) as Record<string, unknown>;
        if (Array.isArray(parsed['@graph'])) {
          effectiveSchema = JSON.stringify(
            { ...parsed, '@graph': [...parsed['@graph'], bcGraph] },
            null,
            2
          );
        } else {
          const clean = { ...parsed };
          delete clean['@context'];
          effectiveSchema = JSON.stringify(
            {
              '@context': parsed['@context'] || 'https://schema.org',
              '@graph': [clean, bcGraph],
            },
            null,
            2
          );
        }
      } catch {
        // leave base schema untouched
      }
    }
  }

  if (effectiveSchema) {
    let ldScript = document.getElementById('marassi-jsonld') as HTMLScriptElement | null;
    if (!ldScript) {
      ldScript = document.createElement('script');
      ldScript.id = 'marassi-jsonld';
      ldScript.type = 'application/ld+json';
      document.head.appendChild(ldScript);
    }
    ldScript.textContent = effectiveSchema;
  }
}
