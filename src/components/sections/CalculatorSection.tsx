import { useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { UI_COPY } from '../../data/marassiData';
import { ResponsiveImage } from '../ResponsiveImage';
import { Reveal } from '../Reveal';
import { SectionBackgroundMedia } from '../SectionBackgroundMedia';
import type {
  DbSiteSection,
  Language,
  ProductItem,
  PublicTheme,
  QuoteDraft,
} from '../../types/marassi';

interface CalculatorSectionProps {
  language: Language;
  theme: PublicTheme;
  products: ProductItem[];
  section?: DbSiteSection;
  selectedProductId: string;
  onSelectProduct: (id: string, dbId?: number) => void;
  onAttachQuote: (draft: QuoteDraft) => void;
}

export function CalculatorSection({
  language,
  theme,
  products,
  section,
  selectedProductId,
  onSelectProduct,
  onAttachQuote,
}: CalculatorSectionProps) {
  const copy = UI_COPY[language];
  const isLight = theme === 'light';
  const [mode, setMode] = useState<'area' | 'wall'>('area');
  const [areaInput, setAreaInput] = useState<string>('250');
  const [wallLength, setWallLength] = useState<string>('25');
  const [wallHeight, setWallHeight] = useState<string>('3');
  const [wastagePercent, setWastagePercent] = useState<number>(5);

  const product = products.find((p) => p.id === selectedProductId) ?? products[0];
  if (!product || (section && section.isActive === false)) return null;

  const calcTag =
    language === 'ar'
      ? section?.eyebrowTextAr || copy.calcTag
      : section?.eyebrowText || copy.calcTag;
  const calcTitle =
    language === 'ar'
      ? section?.headlineAr || copy.calcTitle
      : section?.headline || copy.calcTitle;
  const rawSubtitle =
    language === 'ar'
      ? section?.subheadlineAr || copy.calcSubtitle
      : section?.subheadline || copy.calcSubtitle;
  const calcSubtitle = /budget|تكلفة/i.test(rawSubtitle)
    ? language === 'ar'
      ? 'اختر نوع الطوب أو الإنترلوك وأدخل المساحة أو أبعاد الحائط لحساب إجمالي الوحدات وعدد الباليتات والوزن التقديري فوراً.'
      : 'Select a Marassi Brick specification and enter your wall or paving area to compute exact units, pallets, and tonnage.'
    : rawSubtitle;

  const isLinearUnit = product.priceUnit === 'per_piece' || product.category === 'curbstone';

  const rawArea =
    mode === 'area' || isLinearUnit
      ? Math.max(0, Number(areaInput) || 0)
      : Math.max(0, (Number(wallLength) || 0) * (Number(wallHeight) || 0));

  const multiplier = 1 + wastagePercent / 100;
  const totalUnits = Math.ceil(rawArea * product.unitsPerSqm * multiplier);
  const totalPallets =
    totalUnits > 0 ? Math.ceil(totalUnits / product.unitsPerPallet) : 0;
  const totalTons = Number(((totalUnits * product.weightKg) / 1000).toFixed(1));

  const ArrowIcon = language === 'ar' ? ArrowLeft : ArrowRight;

  const handleAttach = () => {
    if (rawArea <= 0) return;
    onAttachQuote({
      productId: product.id,
      dbProductId: product.dbId,
      productName: product.name[language],
      areaSqm: Number(rawArea.toFixed(1)),
      wastagePercent,
      totalUnits,
      totalPallets,
      totalTons,
      estimatedEgp: 0,
    });
  };

  const handleReset = () => {
    setMode('area');
    setAreaInput('250');
    setWallLength('25');
    setWallHeight('3');
    setWastagePercent(5);
  };

  return (
    <section
      id="calculator"
      data-section="calculator"
      className={`relative min-h-screen w-full border-t flex items-center py-24 px-5 sm:px-8 lg:px-12 overflow-hidden ${
        isLight
          ? 'bg-white border-slate-200'
          : 'bg-[#181818] border-white/10'
      }`}
    >
      <SectionBackgroundMedia
        mediaUrl={section?.mediaUrl}
        sources={{ mp4: '/videos/calculator-pavers.mp4' }}
        posterUrl="/images/interlock-pavers.jpg"
        theme={theme}
        language={language}
        surfaceTone="base"
        overlayIntensity="heavy"
        mobileBehavior="poster-only"
      />
      <div className="relative z-10 max-w-[1440px] w-full mx-auto lg:pe-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <Reveal className="lg:col-span-7 space-y-6 order-2 lg:order-1">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
                <span
                  className={`text-xs font-medium ${
                    isLight ? 'text-slate-600' : 'text-white/60'
                  }`}
                >
                  {calcTag}
                </span>
              </div>
              <h2
                className={`text-2xl sm:text-4xl font-bold text-balance ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {calcTitle}
              </h2>
              <p
                className={`text-xs sm:text-sm leading-relaxed max-w-xl ${
                  isLight ? 'text-slate-600' : 'text-white/60'
                }`}
              >
                {calcSubtitle}
              </p>
            </div>

            <div
              className={`border p-6 sm:p-8 space-y-6 ${
                isLight
                  ? 'bg-[#F6F7F9] border-slate-200'
                  : 'bg-[#121212] border-white/10'
              }`}
            >
              <div className="space-y-2">
                <label
                  htmlFor="calc-product"
                  className={`block text-xs font-medium ${
                    isLight ? 'text-slate-700' : 'text-white/70'
                  }`}
                >
                  {copy.calcProductLabel}
                </label>
                <select
                  id="calc-product"
                  value={product.id}
                  onChange={(e) => {
                    const found = products.find((p) => p.id === e.target.value);
                    onSelectProduct(e.target.value, found?.dbId);
                  }}
                  className={`w-full border focus:border-[#E02E3D] text-sm px-4 py-3 outline-none transition-colors ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-[#1a1a1a] border-white/15 text-white'
                  }`}
                >
                  {products.map((item) => (
                    <option
                      key={item.id}
                      value={item.id}
                      className={isLight ? 'bg-white' : 'bg-[#181818]'}
                    >
                      {item.name[language]} ({item.dimensionsCm})
                    </option>
                  ))}
                </select>
              </div>

              {!isLinearUnit && (
                <div
                  className={`grid grid-cols-2 gap-2 p-1 border ${
                    isLight
                      ? 'bg-white border-slate-200'
                      : 'bg-[#181818] border-white/10'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setMode('area')}
                    className={`py-2 px-3 text-xs font-medium transition-colors cursor-pointer ${
                      mode === 'area'
                        ? 'bg-[#E02E3D] text-white'
                        : isLight
                          ? 'text-slate-600 hover:text-slate-900'
                          : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {copy.calcModeArea}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('wall')}
                    className={`py-2 px-3 text-xs font-medium transition-colors cursor-pointer ${
                      mode === 'wall'
                        ? 'bg-[#E02E3D] text-white'
                        : isLight
                          ? 'text-slate-600 hover:text-slate-900'
                          : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {copy.calcModeWall}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {mode === 'area' || isLinearUnit ? (
                  <div className="space-y-2">
                    <label
                      htmlFor="calc-area"
                      className={`block text-xs font-medium ${
                        isLight ? 'text-slate-700' : 'text-white/70'
                      }`}
                    >
                      {isLinearUnit
                        ? language === 'ar'
                          ? 'إجمالي الطول المطلوب (م.ط)'
                          : 'Border Length (Linear m)'
                        : copy.calcAreaLabel}
                    </label>
                    <input
                      id="calc-area"
                      type="number"
                      min="1"
                      step="1"
                      value={areaInput}
                      onChange={(e) => setAreaInput(e.target.value)}
                      className={`w-full border focus:border-[#E02E3D] font-mono-num text-base px-4 py-2.5 outline-none ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-[#1a1a1a] border-white/15 text-white'
                      }`}
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <label
                        htmlFor="calc-length"
                        className={`block text-xs font-medium ${
                          isLight ? 'text-slate-700' : 'text-white/70'
                        }`}
                      >
                        {copy.calcWallLength}
                      </label>
                      <input
                        id="calc-length"
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={wallLength}
                        onChange={(e) => setWallLength(e.target.value)}
                        className={`w-full border focus:border-[#E02E3D] font-mono-num text-base px-3 py-2.5 outline-none ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-900'
                            : 'bg-[#1a1a1a] border-white/15 text-white'
                        }`}
                      />
                    </div>
                    <div className="space-y-2">
                      <label
                        htmlFor="calc-height"
                        className={`block text-xs font-medium ${
                          isLight ? 'text-slate-700' : 'text-white/70'
                        }`}
                      >
                        {copy.calcWallHeight}
                      </label>
                      <input
                        id="calc-height"
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={wallHeight}
                        onChange={(e) => setWallHeight(e.target.value)}
                        className={`w-full border focus:border-[#E02E3D] font-mono-num text-base px-3 py-2.5 outline-none ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-900'
                            : 'bg-[#1a1a1a] border-white/15 text-white'
                        }`}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <span
                    className={`block text-xs font-medium ${
                      isLight ? 'text-slate-700' : 'text-white/70'
                    }`}
                  >
                    {copy.calcWastageLabel}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[3, 5, 10].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setWastagePercent(pct)}
                        className={`py-2.5 font-mono-num text-xs font-medium border transition-colors cursor-pointer ${
                          wastagePercent === pct
                            ? 'border-[#E02E3D] bg-[#E02E3D]/15 text-[#E02E3D]'
                            : isLight
                              ? 'border-slate-300 bg-white text-slate-600 hover:text-slate-900'
                              : 'border-white/15 bg-[#1a1a1a] text-white/60 hover:text-white'
                        }`}
                      >
                        +{pct}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3 Engineering Outputs (No Prices) */}
              <div
                className={`grid grid-cols-3 gap-4 pt-5 border-t ${
                  isLight ? 'border-slate-200' : 'border-white/10'
                }`}
              >
                <div>
                  <div
                    className={`text-[11px] ${
                      isLight ? 'text-slate-500' : 'text-white/50'
                    }`}
                  >
                    {copy.calcOutUnits}
                  </div>
                  <div
                    className={`text-xl sm:text-2xl font-bold font-mono-num mt-1 ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {totalUnits.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div
                    className={`text-[11px] ${
                      isLight ? 'text-slate-500' : 'text-white/50'
                    }`}
                  >
                    {copy.calcOutPallets}
                  </div>
                  <div
                    className={`text-xl sm:text-2xl font-bold font-mono-num mt-1 ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {totalPallets.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div
                    className={`text-[11px] ${
                      isLight ? 'text-slate-500' : 'text-white/50'
                    }`}
                  >
                    {copy.calcOutWeight}
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-[#E02E3D] font-mono-num mt-1">
                    {totalTons.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <button
                  type="button"
                  onClick={handleAttach}
                  disabled={rawArea <= 0}
                  className="inline-flex items-center gap-3 px-6 py-3 text-xs sm:text-sm font-medium bg-[#E02E3D] hover:bg-[#c82231] disabled:opacity-40 text-white transition-colors cursor-pointer"
                >
                  <span>{copy.calcAttachQuote}</span>
                  <ArrowIcon className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  className={`inline-flex items-center gap-2 text-xs transition-colors cursor-pointer py-2 ${
                    isLight
                      ? 'text-slate-500 hover:text-slate-900'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copy.calcReset}</span>
                </button>
              </div>
            </div>
          </Reveal>

          <Reveal
            delayMs={100}
            className="lg:col-span-5 flex flex-col justify-between gap-8 order-1 lg:order-2"
          >
            <div className="flex items-start justify-end gap-3 select-none">
              <div
                className={`text-6xl sm:text-7xl xl:text-8xl font-bold leading-none tracking-tight ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {copy.calcBgBigTop}
              </div>
              <div
                className={`text-2xl sm:text-3xl font-medium pt-2 ${
                  isLight ? 'text-slate-600' : 'text-white/80'
                }`}
                style={{ writingMode: 'vertical-rl' }}
              >
                {copy.calcBgBigSide}
              </div>
            </div>

            <div
              className={`relative aspect-[4/3] w-full border overflow-hidden ${
                isLight
                  ? 'bg-slate-100 border-slate-200'
                  : 'bg-[#121212] border-white/10'
              }`}
            >
              <ResponsiveImage
                src={product.image}
                alt={product.name[language]}
                width={880}
                height={660}
                sizes="(max-width: 1023px) 100vw, 40vw"
                priority="lazy"
                className="w-full h-full object-cover object-center opacity-90"
              />
              <div
                className={`absolute inset-0 ${
                  isLight
                    ? 'bg-gradient-to-t from-slate-900/75 via-transparent to-transparent'
                    : 'bg-gradient-to-t from-[#121212] via-transparent to-transparent'
                }`}
              />
              <div className="absolute bottom-4 inset-x-4 flex items-end justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono-num text-white/75" dir="ltr">
                    {product.dimensionsCm}
                    {product.strengthMpa > 0
                      ? ` · ${product.strengthMpa} MPa`
                      : ` · ${product.weightKg} kg`}
                  </div>
                  <div className="text-sm sm:text-base font-semibold text-white">
                    {product.name[language]}
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
