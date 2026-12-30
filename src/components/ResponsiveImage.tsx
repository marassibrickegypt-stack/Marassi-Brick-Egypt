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

function extractLocalImageBase(src: string): {
  folder: '/images' | '/images/catalog';
  base: string;
  isCatalog: boolean;
} | null {
  const catalogMatch = src.match(/^\/images\/catalog\/([a-z0-9-]+)\.(jpg|jpeg|webp)$/i);
  if (catalogMatch) {
    return {
      folder: '/images/catalog',
      base: catalogMatch[1],
      isCatalog: true,
    };
  }
  const match = src.match(/^\/images\/([a-z0-9-]+)\.(jpg|jpeg|webp)$/i);
  if (!match) return null;
  const base = match[1];
  if (!LOCAL_RESPONSIVE_IMAGES.has(base)) return null;
  return {
    folder: '/images',
    base,
    isCatalog: false,
  };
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
  const resolved = extractLocalImageBase(src);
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

  if (!resolved) {
    return <img {...imgProps} />;
  }

  const { folder, base, isCatalog } = resolved;
  if (isCatalog) {
    return (
      <picture className="contents">
        <source
          type="image/webp"
          srcSet={`${folder}/${base}-sm.webp 480w, ${folder}/${base}.webp 720w`}
          sizes={sizes}
        />
        <img {...imgProps} />
      </picture>
    );
  }

  const isPoster = POSTER_IMAGES.has(base);
  const lgW = isPoster ? 1280 : 880;
  const smW = isPoster ? 640 : 480;

  return (
    <picture className="contents">
      <source
        type="image/avif"
        srcSet={`${folder}/${base}-sm.avif ${smW}w, ${folder}/${base}.avif ${lgW}w`}
        sizes={sizes}
      />
      <source
        type="image/webp"
        srcSet={`${folder}/${base}-sm.webp ${smW}w, ${folder}/${base}.webp ${lgW}w`}
        sizes={sizes}
      />
      <img {...imgProps} />
    </picture>
  );
}
