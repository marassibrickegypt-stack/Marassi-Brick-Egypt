import { Menu, Moon, Phone, Sun } from 'lucide-react';
import { BRAND_LOGO_URL, CONTACT_DETAILS, UI_COPY } from '../data/marassiData';
import { trackConversionEvent } from '../lib/analyticsEvents';
import type { Language, PublicTheme, SectionId } from '../types/marassi';

interface TopBarProps {
  language: Language;
  theme: PublicTheme;
  activeSection: SectionId;
  phoneDisplay?: string;
  hidePhone?: boolean;
  logoUrl?: string;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onNavigate: (id: SectionId) => void;
  onOpenMobileMenu: () => void;
}

export function TopBar({
  language,
  theme,
  activeSection,
  phoneDisplay,
  hidePhone = false,
  logoUrl,
  onToggleLanguage,
  onToggleTheme,
  onNavigate,
  onOpenMobileMenu,
}: TopBarProps) {
  const copy = UI_COPY[language];
  const phoneText = phoneDisplay || CONTACT_DETAILS.phoneDisplay;
  const phoneHref = `tel:${phoneText.replace(/\s+/g, '')}`;
  const isLight = theme === 'light';

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 px-5 sm:px-8 lg:px-12 py-4 sm:py-5 pointer-events-none transition-colors duration-200 ${
        isLight
          ? 'bg-gradient-to-b from-white/95 via-white/85 to-transparent'
          : 'bg-gradient-to-b from-[#121212]/95 via-[#121212]/70 to-transparent'
      }`}
    >
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4 sm:gap-6 pointer-events-auto">
        <button
          type="button"
          onClick={() => onNavigate('hero')}
          aria-label="Marassi Brick Home"
          className="shrink-0 flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E02E3D] rounded-sm cursor-pointer"
        >
          <img
            src={logoUrl || BRAND_LOGO_URL}
            alt="Marassi Brick"
            width={44}
            height={44}
            decoding="async"
            referrerPolicy="no-referrer"
            className={`h-9 sm:h-11 w-auto object-contain select-none ${
              isLight ? 'invert mix-blend-multiply contrast-125' : 'mix-blend-lighten'
            }`}
          />
        </button>

        <nav
          aria-label={language === 'ar' ? 'التنقل الرئيسي' : 'Primary Navigation'}
          className="hidden lg:flex items-center gap-7 text-xs font-medium tracking-wide"
        >
          {copy.navLinks.map((link) => {
            const isActive = activeSection === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => onNavigate(link.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E02E3D] ${
                  isActive
                    ? isLight
                      ? 'text-slate-900 border-[#E02E3D]'
                      : 'text-white border-[#E02E3D]'
                    : isLight
                      ? 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-400'
                      : 'text-white/60 border-transparent hover:text-white hover:border-white/30'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
          {!hidePhone && (
            <a
              href={phoneHref}
              dir="ltr"
              onClick={() =>
                trackConversionEvent('phone_click', {
                  location: 'top_bar',
                  channel: 'phone',
                })
              }
              className={`hidden md:inline-flex items-center gap-2 text-xs sm:text-sm font-mono-num tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                isLight ? 'text-slate-700 hover:text-slate-950' : 'text-white/90 hover:text-white'
              }`}
            >
              <Phone className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
              <span className={`font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {phoneText}
              </span>
            </a>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark'
                ? language === 'ar'
                  ? 'التبديل للثيم الفاتح'
                  : 'Switch to light theme'
                : language === 'ar'
                  ? 'التبديل للثيم الداكن'
                  : 'Switch to dark theme'
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E02E3D] ${
              isLight
                ? 'border-slate-300 hover:border-[#E02E3D] text-slate-800 bg-white/90'
                : 'border-white/15 hover:border-[#E02E3D] text-white/90 hover:text-white bg-[#181818]/90'
            }`}
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {language === 'ar' ? 'فاتح' : 'Light'}
                </span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {language === 'ar' ? 'غامق' : 'Dark'}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleLanguage}
            className={`px-3 py-1.5 text-xs font-medium border transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E02E3D] ${
              isLight
                ? 'border-slate-300 hover:border-[#E02E3D] text-slate-800 bg-white/90'
                : 'border-white/15 hover:border-[#E02E3D] text-white/90 hover:text-white bg-[#181818]/90'
            }`}
          >
            {language === 'ar' ? 'EN' : 'عربي'}
          </button>

          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label={language === 'ar' ? 'فتح القائمة' : 'Open menu'}
            className={`lg:hidden p-2 border transition-colors cursor-pointer ${
              isLight
                ? 'text-slate-800 border-slate-300 hover:border-slate-900'
                : 'text-white/90 hover:text-white border-white/15 hover:border-white/40'
            }`}
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
