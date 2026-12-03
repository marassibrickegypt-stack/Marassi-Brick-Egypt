import { Moon, Phone, QrCode, Sun, X } from 'lucide-react';
import { BRAND_LOGO_URL, CONTACT_DETAILS, SECTIONS, UI_COPY } from '../data/marassiData';
import { trackConversionEvent } from '../lib/analyticsEvents';
import type { Language, PublicTheme, SectionId } from '../types/marassi';

interface MobileDrawerProps {
  open: boolean;
  language: Language;
  theme: PublicTheme;
  activeSection: SectionId;
  phoneDisplay?: string;
  hidePhone?: boolean;
  onClose: () => void;
  onNavigate: (id: SectionId) => void;
  onOpenAbout?: () => void;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
}

export function MobileDrawer({
  open,
  language,
  theme,
  activeSection,
  phoneDisplay,
  hidePhone = false,
  onClose,
  onNavigate,
  onOpenAbout,
  onToggleLanguage,
  onToggleTheme,
}: MobileDrawerProps) {
  if (!open) return null;
  const copy = UI_COPY[language];
  const isLight = theme === 'light';
  const phoneText = phoneDisplay || CONTACT_DETAILS.phoneDisplay;
  const phoneHref = `tel:${phoneText.replace(/\s+/g, '')}`;

  const handleSelect = (id: SectionId) => {
    onNavigate(id);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={language === 'ar' ? 'قائمة التنقل' : 'Navigation Menu'}
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm lg:hidden"
    >
      <div
        className={`w-full max-w-xs h-full border-s flex flex-col justify-between p-6 overflow-y-auto ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-[#121212] border-white/10 text-white'
        }`}
      >
        {/* Top Row */}
        <div className="flex items-center justify-between gap-4">
          <img
            src={BRAND_LOGO_URL}
            alt="Marassi Brick"
            width={32}
            height={32}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className={`h-8 w-auto object-contain ${
              isLight ? 'invert mix-blend-multiply contrast-125' : 'mix-blend-lighten'
            }`}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={language === 'ar' ? 'إغلاق القائمة' : 'Close menu'}
            className={`p-2 border hover:border-[#E02E3D] transition-colors cursor-pointer ${
              isLight
                ? 'text-slate-700 hover:text-slate-900 border-slate-200'
                : 'text-white/80 hover:text-white border-white/15'
            }`}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Vertical Navigation Links with Dot Rail */}
        <nav
          className={`flex flex-col gap-5 py-6 border-s ps-5 ms-2 ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          {SECTIONS.map((section) => {
            const isActive = activeSection === section.id;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => handleSelect(section.id)}
                className="relative flex items-center justify-between text-start group cursor-pointer"
              >
                <span
                  className={`absolute -start-[25px] w-2 h-2 rounded-full transition-colors ${
                    isActive
                      ? 'bg-[#E02E3D] ring-4 ring-[#E02E3D]/25'
                      : isLight
                        ? 'bg-slate-300 group-hover:bg-slate-700'
                        : 'bg-white/30 group-hover:bg-white'
                  }`}
                />
                <span
                  className={`text-base font-medium transition-colors ${
                    isActive
                      ? isLight
                        ? 'text-slate-900'
                        : 'text-white'
                      : isLight
                        ? 'text-slate-500 group-hover:text-slate-900'
                        : 'text-white/55 group-hover:text-white'
                  }`}
                >
                  {section.label[language]}
                </span>
                <span
                  className={`font-mono-num text-xs ${
                    isLight ? 'text-slate-400' : 'text-white/30'
                  }`}
                >
                  {section.indexLabel}
                </span>
              </button>
            );
          })}

          {onOpenAbout && (
            <button
              type="button"
              onClick={() => {
                onOpenAbout();
                onClose();
              }}
              className="relative flex items-center justify-between text-start group cursor-pointer pt-2 border-t border-dashed border-white/15"
            >
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#E02E3D]">
                <QrCode className="w-4 h-4" aria-hidden="true" />
                <span>
                  {language === 'ar'
                    ? 'من نحن والسوشيال والـ QR'
                    : 'About, Socials & QR'}
                </span>
              </span>
            </button>
          )}
        </nav>

        {/* Bottom Actions */}
        <div
          className={`space-y-4 pt-4 border-t ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
              {language === 'ar' ? 'المظهر' : 'Theme'}
            </span>
            <button
              type="button"
              onClick={onToggleTheme}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border hover:border-[#E02E3D] cursor-pointer ${
                isLight
                  ? 'border-slate-300 text-slate-800'
                  : 'border-white/20 text-white'
              }`}
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#E02E3D]" />
                  <span>{language === 'ar' ? 'الوضع الفاتح' : 'Light Theme'}</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#E02E3D]" />
                  <span>{language === 'ar' ? 'الوضع الغامق' : 'Dark Theme'}</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
              {language === 'ar' ? 'اللغة' : 'Language'}
            </span>
            <button
              type="button"
              onClick={onToggleLanguage}
              className={`px-3 py-1.5 text-xs font-medium border hover:border-[#E02E3D] cursor-pointer ${
                isLight
                  ? 'border-slate-300 text-slate-800'
                  : 'border-white/20 text-white'
              }`}
            >
              {language === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
            </button>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => handleSelect('contacts')}
              className={`flex items-center gap-3 text-sm font-medium hover:text-[#E02E3D] transition-colors cursor-pointer ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              <span>{copy.catalogGetInTouch}</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#E02E3D]" />
            </button>
            {!hidePhone && (
              <a
                href={phoneHref}
                aria-label={phoneText}
                onClick={() =>
                  trackConversionEvent('phone_click', {
                    location: 'mobile_drawer',
                    channel: 'phone',
                  })
                }
                className={`w-11 h-11 rounded-full border hover:border-[#E02E3D] flex items-center justify-center transition-colors ${
                  isLight
                    ? 'border-slate-300 text-slate-800'
                    : 'border-white/25 text-white'
                }`}
              >
                <Phone className="w-4 h-4" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
