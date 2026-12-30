import type { CSSProperties } from 'react';

const LOCAL_RESPONSIVE_IMAGES = new Set([
  'hero-brick-factory',
  'about-curing-plant',
  'projects-coastal-site',
  'quality-compression-lab',
  'contacts-logistics-bay',
  'solid-cement-bricks',
  'hollow-concrete-blocks',
  'interlock-pavers',
  'concrete-curbstones',
]);

const POSTER_IMAGES = new Set([
  'hero-brick-factory',
  'about-curing-plant',
  'projects-coastal-site',
  'quality-compression-lab',
  'contacts-logistics-bay',
]);

function extractLocalImageBase(src: string): string | null {
  const match = src.match(/^\/images\/([a-z0-9-]+)\.(jpg|jpeg|webp)$/i);
  if (!match) return null;
  const base = match[1];
  return LOCAL_RESPONSIVE_IMAGES.has(base) ? base : null;
}

export interface ResponsiveImageProps {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  sizes?: string;
  className?: string;
  style?: CSSProperties;
  priority?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
  ariaHidden?: boolean;
}

export function ResponsiveImage({
  src,
  alt,
  width = 1280,
  height = 720,
  sizes = '(max-width: 767px) 100vw, 50vw',
  className = '',
  style,
  priority = 'lazy',
  fetchPriority,
  ariaHidden,
}: ResponsiveImageProps) {
  const base = extractLocalImageBase(src);
  const loadingAttr = priority === 'eager' ? 'eager' : 'lazy';
  const decodingAttr = priority === 'eager' ? 'sync' : 'async';

  const imgProps = {
    src,
    alt,
    width,
    height,
    loading: loadingAttr as 'eager' | 'lazy',
    decoding: decodingAttr as 'sync' | 'async',
    fetchPriority,
    referrerPolicy: 'no-referrer' as const,
    style,
    className,
    ...(ariaHidden ? { 'aria-hidden': true as const } : {}),
  };

  if (!base) {
    return <img {...imgProps} />;
  }

  const isPoster = POSTER_IMAGES.has(base);
  const lgW = isPoster ? 1280 : 880;
  const smW = isPoster ? 640 : 480;

  return (
    <picture className="contents">
      <source
        type="image/avif"
        srcSet={`/images/${base}-sm.avif ${smW}w, /images/${base}.avif ${lgW}w`}
        sizes={sizes}
      />
      <source
        type="image/webp"
        srcSet={`/images/${base}-sm.webp ${smW}w, /images/${base}.webp ${lgW}w`}
        sizes={sizes}
      />
      <img {...imgProps} />
    </picture>
  );
}
