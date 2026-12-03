import { ChevronDown, ChevronUp, QrCode, Shield } from 'lucide-react';
import { SECTIONS, UI_COPY } from '../data/marassiData';
import {
  CHANNEL_META_LIST,
  parseSocialAndQrConfig,
  resolveChannelHref,
} from '../lib/socialAndQr';
import { trackConversionEvent } from '../lib/analyticsEvents';
import type { DbSiteConfig, Language, PublicTheme, SectionId } from '../types/marassi';

interface BottomHudProps {
  language: Language;
  theme: PublicTheme;
  activeSection: SectionId;
  config?: DbSiteConfig | null;
  onNavigate: (id: SectionId) => void;
  onOpenAbout: () => void;
  onOpenAdmin: () => void;
}

export function BottomHud({
  language,
  theme,
  activeSection,
  config,
  onNavigate,
  onOpenAbout,
  onOpenAdmin,
}: BottomHudProps) {
  const copy = UI_COPY[language];
  const isLight = theme === 'light';
  const currentIndex = SECTIONS.findIndex((s) => s.id === activeSection);
  const safeIndex = currentIndex === -1 ? 0 : currentIndex;
  const currentNum = SECTIONS[safeIndex].indexLabel;
  const isLast = safeIndex === SECTIONS.length - 1;
  const nextSection = isLast ? SECTIONS[0].id : SECTIONS[safeIndex + 1].id;

  const parsed = parseSocialAndQrConfig(config);
  const visibleHudLinks = CHANNEL_META_LIST.filter(
    (m) =>
      (m.category === 'social' || m.id === 'whatsapp') &&
      parsed.channels[m.id]?.visible &&
      parsed.channels[m.id]?.url.trim() !== ''
  ).slice(0, 3);

  return (
    <div
      className={`fixed bottom-0 inset-x-0 z-30 px-5 sm:px-8 lg:px-12 py-4 sm:py-5 pointer-events-none ${
        isLight
          ? 'bg-gradient-to-t from-white/95 via-white/70 to-transparent'
          : 'bg-gradient-to-t from-[#121212]/90 via-[#121212]/40 to-transparent'
      }`}
    >
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4 pointer-events-auto">
        {/* Slide Counter: 01 / 07 */}
        <div dir="ltr" className="flex items-baseline gap-2 font-mono-num select-none">
          <span
            className={`text-xl sm:text-2xl font-semibold ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {currentNum}
          </span>
          <span className={isLight ? 'text-xs text-slate-400' : 'text-xs text-white/35'}>
            /
          </span>
          <span className={isLight ? 'text-xs text-slate-500' : 'text-xs text-white/40'}>
            07
          </span>
        </div>

        {/* Center Next / Top Action */}
        <button
          type="button"
          onClick={() => onNavigate(nextSection)}
          className={`flex flex-col items-center gap-0.5 text-[11px] font-medium tracking-wide transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E02E3D] px-3 py-1 ${
            isLight
              ? 'text-slate-600 hover:text-slate-950'
              : 'text-white/65 hover:text-white'
          }`}
        >
          <span>{isLast ? copy.backToTop : copy.nextSlide}</span>
          {isLast ? (
            <ChevronUp className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
          ) : (
            <ChevronDown
              className={`w-3.5 h-3.5 ${isLight ? 'text-slate-500' : 'text-white/60'}`}
              aria-hidden="true"
            />
          )}
        </button>

        {/* Visible Social Links, About/QR & Admin OS Portal Switch */}
        <div
          className={`flex items-center gap-4 sm:gap-5 text-xs ${
            isLight ? 'text-slate-600' : 'text-white/55'
          }`}
        >
          {visibleHudLinks.map((meta) => {
            const ch = parsed.channels[meta.id];
            const href = resolveChannelHref(meta.id, ch.url, language, true);
            return (
              <a
                key={meta.id}
                href={href}
                target="_blank"
                rel="noreferrer"
                onClick={() => {
                  if (meta.id === 'whatsapp') {
                    trackConversionEvent('whatsapp_click', {
                      location: 'bottom_hud',
                      channel: 'whatsapp',
                    });
                  }
                }}
                className={`hidden md:inline transition-colors whitespace-nowrap ${
                  isLight ? 'hover:text-slate-950' : 'hover:text-white'
                }`}
              >
                {language === 'ar'
                  ? meta.id === 'whatsapp'
                    ? 'واتساب'
                    : meta.labelAr
                  : meta.id === 'whatsapp'
                    ? 'WhatsApp'
                    : meta.labelEn}
              </a>
            );
          })}

          <button
            type="button"
            onClick={onOpenAbout}
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium hover:text-[#E02E3D] transition-colors whitespace-nowrap cursor-pointer ${
              isLight ? 'text-slate-700' : 'text-white/80'
            }`}
          >
            <QrCode className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
            <span>{language === 'ar' ? 'من نحن والـ QR' : 'About & QR'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAdmin}
            className={`inline-flex items-center gap-1.5 text-[11px] font-mono hover:text-[#E02E3D] transition-colors whitespace-nowrap cursor-pointer ${
              isLight ? 'text-slate-700' : 'text-white/70'
            }`}
          >
            <Shield className="w-3 h-3 text-[#E02E3D]" aria-hidden="true" />
            <span>Admin OS</span>
          </button>
        </div>
      </div>
    </div>
  );
}
