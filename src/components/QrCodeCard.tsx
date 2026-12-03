import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, QrCode } from 'lucide-react';
import type { Language, PublicTheme } from '../types/marassi';

interface QrCodeCardProps {
  title: string;
  subtitle?: string;
  url: string;
  href?: string;
  accentColor?: string;
  foregroundColor?: string;
  filenameSlug?: string;
  language: Language;
  theme?: PublicTheme;
  compact?: boolean;
  featured?: boolean;
  loading?: boolean;
}

export function QrCodeCard({
  title,
  subtitle,
  url,
  href,
  accentColor = '#E02E3D',
  foregroundColor = '#121212',
  filenameSlug = 'marassi-qr',
  language,
  theme = 'dark',
  compact = false,
  featured = false,
  loading = false,
}: QrCodeCardProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);

  const isLight = theme === 'light';
  const cleanUrl = loading ? '' : url.trim();
  const actionHref = loading ? '' : href || cleanUrl;

  useEffect(() => {
    let active = true;
    if (loading || !cleanUrl) {
      setDataUrl('');
      setError(false);
      return;
    }

    QRCode.toDataURL(cleanUrl, {
      width: featured ? 420 : 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: foregroundColor || '#121212',
        light: '#FFFFFF',
      },
    })
      .then((resUrl) => {
        if (active) {
          setDataUrl(resUrl);
          setError(false);
        }
      })
      .catch(() => {
        if (active) {
          setDataUrl('');
          setError(true);
        }
      });

    return () => {
      active = false;
    };
  }, [cleanUrl, foregroundColor, featured, loading]);

  const handleCopy = async () => {
    if (!cleanUrl) return;
    try {
      await navigator.clipboard.writeText(cleanUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      className={`border flex flex-col justify-between transition-colors ${
        compact ? 'p-4 gap-3' : featured ? 'p-6 sm:p-7 gap-5' : 'p-5 gap-4'
      } ${
        isLight
          ? 'bg-white border-slate-200 hover:border-slate-300'
          : 'bg-[#161616] border-white/10 hover:border-white/25'
      }`}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2 h-2 shrink-0"
              style={{ backgroundColor: accentColor }}
              aria-hidden="true"
            />
            <h3
              className={`font-bold truncate ${
                featured ? 'text-base sm:text-lg' : 'text-sm'
              } ${isLight ? 'text-slate-900' : 'text-white'}`}
            >
              {title}
            </h3>
          </div>
          <QrCode
            className={`w-4 h-4 shrink-0 ${
              isLight ? 'text-slate-400' : 'text-white/40'
            }`}
            aria-hidden="true"
          />
        </div>
        {subtitle && (
          <p
            className={`text-xs leading-relaxed ${
              isLight ? 'text-slate-600' : 'text-white/60'
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>

      {/* Pure White Quiet-Zone QR Box for 100% camera scan reliability */}
      <div className="flex items-center justify-center py-2">
        <div
          className={`bg-white border border-slate-200 p-3 flex items-center justify-center ${
            compact ? 'w-36 h-36' : featured ? 'w-48 h-48 sm:w-52 sm:h-52' : 'w-44 h-44'
          }`}
        >
          {loading ? (
            <span className="text-[11px] text-slate-400 text-center px-2">
              {language === 'ar' ? 'جاري التحميل...' : 'Loading QR...'}
            </span>
          ) : dataUrl ? (
            <img
              src={dataUrl}
              alt={`${title} QR Code`}
              className="w-full h-full object-contain select-none"
            />
          ) : error ? (
            <span className="text-[11px] text-slate-500 text-center px-2">
              {language === 'ar' ? 'تعذر إنشاء الكود' : 'QR generation failed'}
            </span>
          ) : (
            <span className="text-[11px] text-slate-400 text-center px-2">
              {language === 'ar' ? 'أضف رابطاً للتفعيل' : 'Add link to generate'}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {cleanUrl && (
          <div
            dir="ltr"
            title={cleanUrl}
            className={`text-[11px] font-mono truncate px-2.5 py-1.5 border ${
              isLight
                ? 'bg-[#F6F7F9] border-slate-200 text-slate-600'
                : 'bg-[#121212] border-white/10 text-white/60'
            }`}
          >
            {cleanUrl}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!cleanUrl}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-40 ${
              isLight
                ? 'border-slate-300 text-slate-800 hover:border-[#E02E3D]'
                : 'border-white/15 text-white/85 hover:border-[#E02E3D]'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                <span>{language === 'ar' ? 'تم النسخ' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{language === 'ar' ? 'نسخ الرابط' : 'Copy Link'}</span>
              </>
            )}
          </button>

          {dataUrl ? (
            <a
              href={dataUrl}
              download={`${filenameSlug}-qr.png`}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-medium bg-[#E02E3D] hover:bg-[#c82231] text-white transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{language === 'ar' ? 'تحميل PNG' : 'Download'}</span>
            </a>
          ) : (
            <span
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-medium border opacity-40 ${
                isLight
                  ? 'border-slate-200 text-slate-400'
                  : 'border-white/10 text-white/40'
              }`}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{language === 'ar' ? 'تحميل PNG' : 'Download'}</span>
            </span>
          )}
        </div>

        {!compact && actionHref && (
          <a
            href={actionHref}
            target={actionHref.startsWith('http') ? '_blank' : undefined}
            rel={actionHref.startsWith('http') ? 'noreferrer' : undefined}
            className={`w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium transition-colors ${
              isLight
                ? 'text-slate-600 hover:text-[#E02E3D]'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <span>{language === 'ar' ? 'فتح الرابط مباشرة' : 'Open Direct Link'}</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
