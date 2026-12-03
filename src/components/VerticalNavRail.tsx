import { SECTIONS } from '../data/marassiData';
import type { Language, PublicTheme, SectionId } from '../types/marassi';

interface VerticalNavRailProps {
  language: Language;
  theme: PublicTheme;
  activeSection: SectionId;
  onNavigate: (id: SectionId) => void;
}

export function VerticalNavRail({
  language,
  theme,
  activeSection,
  onNavigate,
}: VerticalNavRailProps) {
  const isLight = theme === 'light';

  return (
    <aside
      aria-label={language === 'ar' ? 'شريط أقسام الصفحة' : 'Section Navigation Rail'}
      className="fixed end-6 xl:end-10 top-1/2 -translate-y-1/2 z-30 hidden lg:flex flex-col items-end pointer-events-none"
    >
      <div
        className={`relative flex flex-col gap-5 py-4 pe-4 border-e pointer-events-auto ${
          isLight ? 'border-slate-300' : 'border-white/10'
        }`}
      >
        {SECTIONS.map((section) => {
          const isActive = activeSection === section.id;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => onNavigate(section.id)}
              className="group relative flex items-center justify-end gap-3 text-xs transition-colors duration-150 cursor-pointer focus-visible:outline-none"
            >
              <span
                className={`whitespace-nowrap transition-all duration-150 ${
                  isActive
                    ? isLight
                      ? 'text-slate-900 font-semibold opacity-100'
                      : 'text-white font-medium opacity-100'
                    : isLight
                      ? 'text-slate-400 group-hover:text-slate-800'
                      : 'text-white/40 group-hover:text-white/80'
                }`}
              >
                {section.label[language]}
              </span>

              <span className="relative -me-[22px] flex items-center justify-center w-5 h-5">
                {isActive ? (
                  <span
                    className={`flex items-center justify-center w-4 h-4 rounded-full border ${
                      isLight
                        ? 'border-[#E02E3D] bg-white shadow-sm'
                        : 'border-white/60 bg-[#121212] shadow-[0_0_12px_rgba(255,255,255,0.25)]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isLight ? 'bg-[#E02E3D]' : 'bg-white'
                      }`}
                    />
                  </span>
                ) : (
                  <span
                    className={`w-1.5 h-1.5 rounded-full transition-colors ${
                      isLight
                        ? 'bg-slate-300 group-hover:bg-[#E02E3D]'
                        : 'bg-white/30 group-hover:bg-[#E02E3D]'
                    }`}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
