import { APPLICATION_SECTORS, UI_COPY } from '../../data/marassiData';
import { toProjectSlug } from '../../lib/seoIntelligence';
import { ResponsiveImage } from '../ResponsiveImage';
import { Reveal } from '../Reveal';
import { SectionBackgroundMedia } from '../SectionBackgroundMedia';
import type {
  DbSiteSection,
  Language,
  ProjectItem,
  PublicTheme,
} from '../../types/marassi';

interface ProjectsSectionProps {
  language: Language;
  theme: PublicTheme;
  projects: ProjectItem[];
  section?: DbSiteSection;
  onOpenProject?: (slug: string) => void;
}

export function ProjectsSection({
  language,
  theme,
  projects,
  section,
  onOpenProject,
}: ProjectsSectionProps) {
  const copy = UI_COPY[language];
  const isLight = theme === 'light';

  const tag =
    language === 'ar'
      ? section?.eyebrowTextAr || copy.projectsTag
      : section?.eyebrowText || copy.projectsTag;
  const title =
    language === 'ar'
      ? section?.headlineAr || copy.projectsTitle
      : section?.headline || copy.projectsTitle;
  const subtitle =
    language === 'ar'
      ? section?.subheadlineAr || copy.projectsSubtitle
      : section?.subheadline || copy.projectsSubtitle;

  if (section && section.isActive === false) return null;

  return (
    <section
      id="projects"
      data-section="projects"
      className={`relative min-h-screen w-full border-t flex items-center py-24 px-5 sm:px-8 lg:px-12 overflow-hidden ${
        isLight
          ? 'bg-[#F6F7F9] border-slate-200'
          : 'bg-[#121212] border-white/10'
      }`}
    >
      <SectionBackgroundMedia
        mediaUrl={section?.mediaUrl}
        sources={{ mp4: '/videos/projects-coastal.mp4' }}
        posterUrl="/images/projects-coastal-site.jpg"
        theme={theme}
        language={language}
        surfaceTone="alt"
        overlayIntensity="subtle"
      />
      <div className="relative z-10 max-w-[1440px] w-full mx-auto lg:pe-28 space-y-10">
        <Reveal>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-3">
              <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
              <span
                className={`text-xs font-medium ${
                  isLight ? 'text-slate-600' : 'text-white/60'
                }`}
              >
                {tag}
              </span>
            </div>
            <h2
              className={`text-3xl sm:text-4xl font-bold text-balance ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              {title}
            </h2>
          </div>
          <p
            className={`text-xs sm:text-sm max-w-md leading-relaxed ${
              isLight ? 'text-slate-600' : 'text-white/60'
            }`}
          >
            {subtitle}
          </p>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {projects.map((project, idx) => (
            <Reveal key={project.id} delayMs={idx * 80} className="flex">
              <article
                className={`group border flex flex-col justify-between w-full overflow-hidden transition-colors ${
                  isLight
                    ? 'bg-white border-slate-200 hover:border-slate-400 shadow-2xs'
                    : 'bg-[#161616] border-white/10 hover:border-white/25'
                }`}
              >
              <div
                className={`relative aspect-[16/10] w-full overflow-hidden ${
                  isLight ? 'bg-slate-100' : 'bg-[#121212]'
                }`}
              >
                <ResponsiveImage
                  src={project.image}
                  alt={project.title[language]}
                  width={880}
                  height={550}
                  sizes="(max-width: 1023px) 100vw, 33vw"
                  priority="lazy"
                  className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                />
                <div
                  className={`absolute inset-0 ${
                    isLight
                      ? 'bg-gradient-to-t from-white/50 via-transparent to-transparent'
                      : 'bg-gradient-to-t from-[#161616] via-[#161616]/20 to-transparent'
                  }`}
                />
              </div>

              <div className="p-6 space-y-5 flex-1 flex flex-col justify-between">
                <div className="space-y-3">
                  <div
                    className={`flex items-center gap-2 text-xs ${
                      isLight ? 'text-slate-500' : 'text-white/50'
                    }`}
                  >
                    <span>{project.location[language]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{project.year}</span>
                  </div>

                  <h3
                    className={`text-lg sm:text-xl font-bold leading-snug ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {project.title[language]}
                  </h3>

                  <p
                    className={`text-xs sm:text-sm leading-relaxed ${
                      isLight ? 'text-slate-600' : 'text-white/60'
                    }`}
                  >
                    {project.summary[language]}
                  </p>
                </div>

                <div
                  className={`pt-4 border-t flex items-baseline justify-between gap-4 ${
                    isLight ? 'border-slate-100' : 'border-white/10'
                  }`}
                >
                  <div>
                    <div
                      className={`text-2xl font-bold font-mono-num ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {project.metricValue}
                    </div>
                    <div
                      className={`text-[11px] ${
                        isLight ? 'text-slate-500' : 'text-white/50'
                      }`}
                    >
                      {project.metricUnit[language]}
                    </div>
                  </div>
                  <div className="text-end space-y-1">
                    <div className="text-[11px] text-[#E02E3D] font-medium">
                      {project.productUsed[language]}
                    </div>
                    {onOpenProject && (
                      <a
                        href={`/projects/${encodeURIComponent(
                          toProjectSlug({
                            id: project.dbId || idx + 1,
                            title: project.title.en || project.title.ar,
                          })
                        )}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenProject(
                            toProjectSlug({
                              id: project.dbId || idx + 1,
                              title: project.title.en || project.title.ar,
                            })
                          );
                        }}
                        className={`inline-block text-[11px] underline hover:text-[#E02E3D] transition-colors ${
                          isLight ? 'text-slate-600' : 'text-white/65'
                        }`}
                      >
                        {language === 'ar' ? 'ملف المشروع ←' : 'Project Case Study →'}
                      </a>
                    )}
                  </div>
                </div>
              </div>
              </article>
            </Reveal>
          ))}
        </div>

        {/* Verified Application Sectors Strip */}
        <Reveal delayMs={160}>
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px border ${
              isLight ? 'bg-slate-200 border-slate-200' : 'bg-white/10 border-white/10'
            }`}
          >
            {APPLICATION_SECTORS.map((sector, idx) => (
              <div
                key={sector.id}
                className={`p-5 space-y-1.5 ${
                  isLight ? 'bg-white' : 'bg-[#161616]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-[11px] font-semibold text-[#E02E3D]">
                    0{idx + 1}.
                  </span>
                </div>
                <h3
                  className={`text-sm font-semibold ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {sector.title[language]}
                </h3>
                <p
                  className={`text-xs leading-relaxed ${
                    isLight ? 'text-slate-600' : 'text-white/60'
                  }`}
                >
                  {sector.detail[language]}
                </p>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
