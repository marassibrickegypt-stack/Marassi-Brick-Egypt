import { useMemo, useState, type CSSProperties } from 'react';
import { parseClientLogosBannerConfig } from '../lib/clientLogos';
import { normalizeExternalUrl } from '../lib/socialAndQr';
import type {
  ClientLogoItem,
  DbSiteConfig,
  Language,
  PublicTheme,
} from '../types/marassi';

interface ClientLogosBannerProps {
  language: Language;
  theme: PublicTheme;
  config?: DbSiteConfig | null;
}

export function ClientLogosBanner({
  language,
  theme,
  config,
}: ClientLogosBannerProps) {
  const isLight = theme === 'light';
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});

  const bannerConfig = useMemo(
    () => parseClientLogosBannerConfig(config),
    [config]
  );

  const visibleLogos = useMemo(
    () =>
      bannerConfig.logos
        .filter((logo) => logo.visible && logo.imageUrl.trim() !== '')
        .sort((a, b) => a.order - b.order),
    [bannerConfig.logos]
  );

  // Repeat base items if very few logos exist so a single half-track cleanly exceeds 1440px viewports
  const halfTrackLogos = useMemo(() => {
    if (visibleLogos.length === 0) return [];
    const repeatCount =
      visibleLogos.length < 4 ? 4 : visibleLogos.length < 8 ? 2 : 1;
    const repeated: ClientLogoItem[] = [];
    for (let r = 0; r < repeatCount; r++) {
      repeated.push(...visibleLogos);
    }
    return repeated;
  }, [visibleLogos]);

  if (!bannerConfig.enabled || visibleLogos.length === 0) {
    return null;
  }

  const secondsPerLogo =
    bannerConfig.speed === 'slow'
      ? 2.65
      : bannerConfig.speed === 'fast'
        ? 1.2
        : 1.85;
  const durationSeconds = Math.max(
    18,
    Math.round(halfTrackLogos.length * secondsPerLogo)
  );

  const title =
    language === 'ar' ? bannerConfig.titleAr : bannerConfig.titleEn;
  const subtitle =
    language === 'ar' ? bannerConfig.subtitleAr : bannerConfig.subtitleEn;

  const getImageToneClass = (item: ClientLogoItem) => {
    if (isLight) return '';
    if (item.toneHint === 'original') return 'brightness-110';
    if (item.toneHint === 'dark-box') {
      return 'ring-1 ring-white/15 rounded-[2px]';
    }
    // adaptive-dark: converts dark ink to crisp off-white while keeping brand color hues intact
    return 'invert hue-rotate-180 brightness-110 contrast-105';
  };

  const renderLogoCard = (
    item: ClientLogoItem,
    index: number,
    copyTag: 'a' | 'b'
  ) => {
    const label =
      language === 'ar'
        ? item.nameAr || item.nameEn
        : item.nameEn || item.nameAr;
    const hasFailed = Boolean(failedIds[item.id]);
    const cleanHref = item.websiteUrl
      ? normalizeExternalUrl(item.websiteUrl)
      : '';
    const waveDelay = `-${((index % 8) * 0.52).toFixed(2)}s`;

    const cardBody = (
      <div
        className={`client-logo-wave group relative flex flex-col items-center justify-center w-[166px] sm:w-[196px] h-[88px] sm:h-[98px] px-5 py-3.5 border transition-colors duration-200 select-none ${
          isLight
            ? 'bg-white border-slate-200 hover:border-[#E02E3D]/75 shadow-2xs'
            : 'bg-[#181818] border-white/10 hover:border-[#E02E3D]/75 hover:bg-[#1e1e1e]'
        }`}
        style={{ animationDelay: waveDelay }}
        title={label}
      >
        {!hasFailed ? (
          <img
            src={item.imageUrl}
            alt={label || 'Client Partner Logo'}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() =>
              setFailedIds((prev) => ({ ...prev, [item.id]: true }))
            }
            className={`max-h-[54px] sm:max-h-[60px] max-w-[132px] sm:max-w-[154px] w-auto h-auto object-contain transition-transform duration-300 ease-out group-hover:scale-110 ${getImageToneClass(
              item
            )}`}
          />
        ) : (
          <span
            className={`text-xs font-semibold text-center leading-snug line-clamp-2 ${
              isLight ? 'text-slate-700' : 'text-white/80'
            }`}
          >
            {label}
          </span>
        )}

        {label && (
          <span
            dir={language === 'ar' ? 'rtl' : 'ltr'}
            className={`pointer-events-none absolute bottom-1 inset-x-2 text-center text-[10px] font-medium truncate opacity-0 group-hover:opacity-100 transition-opacity duration-200 ${
              isLight ? 'text-slate-600' : 'text-white/65'
            }`}
          >
            {label}
          </span>
        )}
      </div>
    );

    if (cleanHref) {
      return (
        <a
          key={`${copyTag}_${item.id}_${index}`}
          href={cleanHref}
          target="_blank"
          rel="noreferrer"
          aria-label={label}
          aria-hidden={copyTag === 'b' ? true : undefined}
          tabIndex={copyTag === 'b' ? -1 : undefined}
          className="shrink-0 mx-2.5 sm:mx-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E02E3D]"
        >
          {cardBody}
        </a>
      );
    }

    return (
      <div
        key={`${copyTag}_${item.id}_${index}`}
        aria-hidden={copyTag === 'b' ? true : undefined}
        className="shrink-0 mx-2.5 sm:mx-3"
      >
        {cardBody}
      </div>
    );
  };

  return (
    <div
      aria-label={title}
      className={`relative w-full border-t overflow-hidden py-10 sm:py-12 transition-colors duration-200 ${
        isLight
          ? 'bg-[#F6F7F9] border-slate-200'
          : 'bg-[#121212] border-white/10'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 lg:pe-28 mb-7">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <span className="w-5 h-[2px] bg-[#E02E3D]" aria-hidden="true" />
              <h2
                className={`text-lg sm:text-xl font-bold tracking-tight text-balance ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {title}
              </h2>
            </div>
            {subtitle && (
              <p
                className={`text-xs sm:text-sm max-w-2xl leading-relaxed ${
                  isLight ? 'text-slate-600' : 'text-white/60'
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>

          <div
            className={`text-xs font-mono-num whitespace-nowrap shrink-0 ${
              isLight ? 'text-slate-500' : 'text-white/45'
            }`}
          >
            {visibleLogos.length}{' '}
            {language === 'ar' ? 'شريك ومطور عقاري' : 'Verified Partners'}
          </div>
        </div>
      </div>

      {/* Seamless Single-Track Horizontal Marquee with Sequential Zoom Wave */}
      <div
        dir="ltr"
        className="client-logos-viewport relative w-full overflow-hidden py-3"
      >
        {/* Edge Fade Masks */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-24 z-10 bg-gradient-to-r ${
            isLight
              ? 'from-[#F6F7F9] via-[#F6F7F9]/80 to-transparent'
              : 'from-[#121212] via-[#121212]/80 to-transparent'
          }`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-24 z-10 bg-gradient-to-l ${
            isLight
              ? 'from-[#F6F7F9] via-[#F6F7F9]/80 to-transparent'
              : 'from-[#121212] via-[#121212]/80 to-transparent'
          }`}
        />

        <div
          className="client-logos-track items-center"
          style={
            {
              '--marquee-duration': `${durationSeconds}s`,
            } as CSSProperties
          }
        >
          {halfTrackLogos.map((item, idx) => renderLogoCard(item, idx, 'a'))}
          {halfTrackLogos.map((item, idx) => renderLogoCard(item, idx, 'b'))}
        </div>
      </div>
    </div>
  );
}
