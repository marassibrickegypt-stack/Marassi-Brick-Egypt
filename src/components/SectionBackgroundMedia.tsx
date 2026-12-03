import { useEffect, useId, useRef, useState } from 'react';
import {
  registerSectionVideoSlot,
  useMediaEnvironment,
  type VideoLifecycleTier,
} from '../lib/mediaController';
import type { Language, PublicTheme } from '../types/marassi';
import { ResponsiveImage } from './ResponsiveImage';

const LEGACY_STATIC_DEFAULTS = new Set([
  '/images/hero-brick-factory.jpg',
  '/images/solid-cement-bricks.jpg',
  '/images/hollow-concrete-blocks.jpg',
  '/images/interlock-pavers.jpg',
  '/images/concrete-curbstones.jpg',
]);

export function isVideoMediaUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url) || url.startsWith('data:video/');
}

function deriveStreamVariants(mp4Url: string, webmUrl: string, isMobile: boolean) {
  const isLocalAsset = (u: string) => u.startsWith('/videos/') && !u.includes('-480p.');
  const resolveMp4 =
    isMobile && isLocalAsset(mp4Url)
      ? mp4Url.replace(/\.mp4$/i, '-480p.mp4')
      : mp4Url;

  let resolveWebm = webmUrl;
  if (!resolveWebm && isLocalAsset(mp4Url)) {
    resolveWebm = isMobile
      ? mp4Url.replace(/\.mp4$/i, '-480p.webm')
      : mp4Url.replace(/\.mp4$/i, '.webm');
  } else if (isMobile && isLocalAsset(resolveWebm)) {
    resolveWebm = resolveWebm.replace(/\.webm$/i, '-480p.webm');
  }

  return { mp4: resolveMp4, webm: resolveWebm };
}

export interface SectionBackgroundMediaSource {
  mp4?: string;
  webm?: string;
}

export type VideoBackgroundSource = SectionBackgroundMediaSource;

export interface SectionBackgroundMediaProps {
  mediaUrl?: string | null;
  sources?: SectionBackgroundMediaSource;
  defaultVideoUrl?: string;
  posterUrl: string;
  variant?: 'hero-fullscreen' | 'hero-offset' | 'full-bleed';
  objectPosition?: string;
  minHeightClass?: string;
  className?: string;
  theme: PublicTheme;
  language: Language;
  surfaceTone?: 'base' | 'alt';
  overlayIntensity?: 'subtle' | 'medium' | 'heavy';
  priority?: 'eager' | 'lazy';
  mobileBehavior?: 'lightweight-video' | 'poster-only';
}

export type VideoBackgroundProps = SectionBackgroundMediaProps;

export function SectionBackgroundMedia({
  mediaUrl,
  sources,
  defaultVideoUrl,
  posterUrl,
  variant = 'full-bleed',
  objectPosition = 'center center',
  minHeightClass = '',
  className = '',
  theme,
  language,
  surfaceTone = 'base',
  overlayIntensity = 'medium',
  priority = 'lazy',
  mobileBehavior = 'lightweight-video',
}: SectionBackgroundMediaProps) {
  const slotId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const slotHandleRef = useRef<ReturnType<typeof registerSectionVideoSlot> | null>(null);
  const env = useMediaEnvironment();

  const [heroReady, setHeroReady] = useState(priority !== 'eager');
  const [tier, setTier] = useState<VideoLifecycleTier>('dormant');
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const isLight = theme === 'light';
  const isHeroVariant =
    variant === 'hero-fullscreen' || variant === 'hero-offset';

  const defaultMp4 = sources?.mp4 || defaultVideoUrl || '';
  const defaultWebm = sources?.webm || '';
  const trimmed = (mediaUrl || '').trim();
  const isLegacyStatic = !trimmed || LEGACY_STATIC_DEFAULTS.has(trimmed);

  const resolvedCustomUrl = isLegacyStatic ? '' : trimmed;
  const isCustomImage =
    Boolean(resolvedCustomUrl) && !isVideoMediaUrl(resolvedCustomUrl);

  const rawMp4Src = isCustomImage
    ? ''
    : resolvedCustomUrl && !/\.webm(\?.*)?$/i.test(resolvedCustomUrl)
      ? resolvedCustomUrl
      : defaultMp4;
  const rawWebmSrc = isCustomImage
    ? ''
    : resolvedCustomUrl && /\.webm(\?.*)?$/i.test(resolvedCustomUrl)
      ? resolvedCustomUrl
      : defaultWebm;

  const { mp4: mp4Src, webm: webmSrc } = deriveStreamVariants(
    rawMp4Src,
    rawWebmSrc,
    env.isMobileViewport
  );

  const isConstrainedMobile =
    env.saveData ||
    env.slowConnection ||
    (mobileBehavior === 'poster-only' && env.isMobileViewport);

  const hasVideoStream = Boolean(mp4Src || webmSrc);
  const shouldAllowVideo =
    heroReady &&
    hasVideoStream &&
    !isCustomImage &&
    !env.reducedMotion &&
    !isConstrainedMobile &&
    !videoFailed;

  // Reset playback state if source URL changes (e.g. Admin updates mediaUrl)
  useEffect(() => {
    setVideoFailed(false);
    setVideoPlaying(false);
  }, [mp4Src, webmSrc]);

  // Unlock Hero video strictly after initial page load & browser idle so LCP stays uncontended
  useEffect(() => {
    if (priority !== 'eager') {
      setHeroReady(true);
      return;
    }
    if (typeof window === 'undefined') return;

    let cancelled = false;
    let idleId: number | null = null;
    let fallbackTimer: number | null = null;

    const scheduleIdle = () => {
      if (cancelled) return;
      const activate = () => {
        if (!cancelled) setHeroReady(true);
      };
      const ric = (
        window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        }
      ).requestIdleCallback;

      if (ric) {
        idleId = ric(activate, { timeout: 1200 });
      } else {
        fallbackTimer = window.setTimeout(activate, 350);
      }
    };

    if (document.readyState === 'complete') {
      scheduleIdle();
      return () => {
        cancelled = true;
        if (idleId !== null) window.cancelIdleCallback?.(idleId);
        if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      };
    }

    window.addEventListener('load', scheduleIdle, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener('load', scheduleIdle);
      if (idleId !== null) window.cancelIdleCallback?.(idleId);
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
    };
  }, [priority]);

  // Register section once with centralized shared coordinator (zero per-section observers)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handle = registerSectionVideoSlot(slotId, el, shouldAllowVideo, setTier);
    slotHandleRef.current = handle;

    return () => {
      handle.unregister();
      slotHandleRef.current = null;
    };
  }, [slotId]);

  // Update coordinator eligibility cleanly without tearing down slot observer
  useEffect(() => {
    slotHandleRef.current?.updateEligibility(shouldAllowVideo);
  }, [shouldAllowVideo]);

  const shouldMountVideo = shouldAllowVideo && tier !== 'dormant';
  const isActive = shouldMountVideo && tier === 'active' && env.tabVisible;

  // Manage deterministic playback & release video decoder resources when unmounted or dormant
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !shouldMountVideo) return;

    if (isActive) {
      vid.muted = true;
      vid.defaultMuted = true;
      vid.play().catch(() => {
        setVideoPlaying(false);
      });
    } else {
      vid.pause();
    }
  }, [isActive, shouldMountVideo, mp4Src, webmSrc]);

  // Detach video source & release hardware decoder buffers whenever video unmounts (becomes dormant)
  useEffect(() => {
    if (!shouldMountVideo) {
      setVideoPlaying(false);
      return;
    }

    const vid = videoRef.current;
    return () => {
      if (vid) {
        try {
          vid.pause();
          vid.removeAttribute('src');
          vid.load();
        } catch {
          // ignore cleanup errors during teardown
        }
      }
    };
  }, [shouldMountVideo, mp4Src, webmSrc]);

  const fallbackImgSrc = isCustomImage ? resolvedCustomUrl : posterUrl;
  const posterSizes = isHeroVariant ? '100vw' : '(max-width: 767px) 220px, 100vw';
  const preloadAttr = isActive ? 'metadata' : 'none';

  if (isHeroVariant) {
    const wrapperBounds =
      variant === 'hero-fullscreen'
        ? 'inset-0 w-full h-full'
        : 'inset-y-0 end-0 w-full lg:w-[70%]';

    const heroVideoTargetOpacity = isLight
      ? 'opacity-30 lg:opacity-45'
      : 'opacity-55 lg:opacity-75';

    return (
      <div
        ref={containerRef}
        aria-hidden="true"
        className={`pointer-events-none absolute ${wrapperBounds} ${minHeightClass} overflow-hidden ${className}`}
      >
        <div className="relative w-full h-full">
          <ResponsiveImage
            src={fallbackImgSrc}
            alt=""
            width={1280}
            height={720}
            sizes={posterSizes}
            priority="eager"
            fetchPriority="high"
            style={{ objectPosition }}
            className={`w-full h-full object-cover ${
              isLight
                ? 'opacity-30 lg:opacity-45 contrast-105'
                : 'opacity-55 lg:opacity-75 contrast-110'
            }`}
          />

          {shouldMountVideo && (
            <video
              ref={videoRef}
              loop
              muted
              playsInline
              disablePictureInPicture
              preload={preloadAttr}
              poster={fallbackImgSrc}
              onPlaying={() => setVideoPlaying(true)}
              onError={() => setVideoFailed(true)}
              style={{ objectPosition }}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
                isLight ? 'contrast-105' : 'contrast-110'
              } ${videoPlaying ? heroVideoTargetOpacity : 'opacity-0'}`}
            >
              {mp4Src && <source src={mp4Src} type="video/mp4" />}
              {webmSrc && <source src={webmSrc} type="video/webm" />}
            </video>
          )}

          <div
            className={`absolute inset-0 ${
              isLight
                ? language === 'ar'
                  ? 'bg-gradient-to-l from-white/95 via-white/80 to-white/40'
                  : 'bg-gradient-to-r from-white/95 via-white/80 to-white/40'
                : language === 'ar'
                  ? 'bg-gradient-to-l from-[#121212] via-[#121212]/72 to-[#121212]/35'
                  : 'bg-gradient-to-r from-[#121212] via-[#121212]/72 to-[#121212]/35'
            }`}
          />

          <div
            className={`absolute inset-0 ${
              isLight
                ? 'bg-gradient-to-t from-white via-transparent to-white/85'
                : 'bg-gradient-to-t from-[#121212] via-transparent to-[#121212]/80'
            }`}
          />
        </div>
      </div>
    );
  }

  const videoOpacityClass =
    overlayIntensity === 'subtle'
      ? isLight
        ? 'opacity-22 contrast-105'
        : 'opacity-32 mix-blend-lighten contrast-110'
      : overlayIntensity === 'heavy'
        ? isLight
          ? 'opacity-12 contrast-100'
          : 'opacity-18 mix-blend-lighten contrast-105'
        : isLight
          ? 'opacity-18 contrast-105'
          : 'opacity-24 mix-blend-lighten contrast-110';

  const darkGrad =
    overlayIntensity === 'heavy'
      ? surfaceTone === 'alt'
        ? 'bg-gradient-to-b from-[#141414]/96 via-[#141414]/88 to-[#141414]/96'
        : 'bg-gradient-to-b from-[#121212]/96 via-[#121212]/86 to-[#121212]/96'
      : surfaceTone === 'alt'
        ? 'bg-gradient-to-b from-[#141414]/92 via-[#141414]/72 to-[#141414]/94'
        : 'bg-gradient-to-b from-[#121212]/92 via-[#121212]/70 to-[#121212]/94';

  const lightGrad =
    overlayIntensity === 'heavy'
      ? surfaceTone === 'alt'
        ? 'bg-gradient-to-b from-[#F6F7F9]/96 via-[#F6F7F9]/90 to-[#F6F7F9]/96'
        : 'bg-gradient-to-b from-white/96 via-white/90 to-white/96'
      : surfaceTone === 'alt'
        ? 'bg-gradient-to-b from-[#F6F7F9]/92 via-[#F6F7F9]/80 to-[#F6F7F9]/95'
        : 'bg-gradient-to-b from-white/92 via-white/78 to-white/95';

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${minHeightClass} overflow-hidden ${className}`}
    >
      <ResponsiveImage
        src={fallbackImgSrc}
        alt=""
        width={1280}
        height={720}
        sizes={posterSizes}
        priority="lazy"
        style={{ objectPosition }}
        className={`w-full h-full object-cover ${
          isLight ? 'opacity-15' : 'opacity-20 mix-blend-lighten'
        }`}
      />

      {shouldMountVideo && (
        <video
          ref={videoRef}
          loop
          muted
          playsInline
          disablePictureInPicture
          preload={preloadAttr}
          poster={fallbackImgSrc}
          onPlaying={() => setVideoPlaying(true)}
          onError={() => setVideoFailed(true)}
          style={{ objectPosition }}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
            videoPlaying ? videoOpacityClass : 'opacity-0'
          }`}
        >
          {mp4Src && <source src={mp4Src} type="video/mp4" />}
          {webmSrc && <source src={webmSrc} type="video/webm" />}
        </video>
      )}
      <div className={`absolute inset-0 ${isLight ? lightGrad : darkGrad}`} />
    </div>
  );
}

export { SectionBackgroundMedia as VideoBackground };
