import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Moon,
  Plus,
  RotateCcw,
  Save,
  Sun,
  Trash2,
} from 'lucide-react';
import { DEFAULT_CLIENT_LOGOS, DEFAULT_CLIENT_LOGOS_BANNER } from '../../lib/clientLogos';
import type {
  ClientBannerSpeed,
  ClientLogoItem,
  ClientLogosBannerConfig,
  ClientLogoToneHint,
} from '../../types/marassi';
import { MediaPickerModal, type AuthFetchFn } from './AdminUi';

interface ClientLogosAdminTabProps {
  bannerConfig: ClientLogosBannerConfig;
  canEdit: boolean;
  saving: boolean;
  authFetch: AuthFetchFn;
  onChange: (next: ClientLogosBannerConfig) => void;
  onSave: (overrideBanner?: ClientLogosBannerConfig) => Promise<void>;
}

export function ClientLogosAdminTab({
  bannerConfig,
  canEdit,
  saving,
  authFetch,
  onChange,
  onSave,
}: ClientLogosAdminTabProps) {
  const [previewMode, setPreviewMode] = useState<'dark' | 'light'>('dark');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add new logo form state
  const [newNameAr, setNewNameAr] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newWebsiteUrl, setNewWebsiteUrl] = useState('');
  const [newToneHint, setNewToneHint] = useState<ClientLogoToneHint>('adaptive-dark');
  const [addError, setAddError] = useState('');

  // MediaPickerModal target ('new' or existing logo id)
  const [pickerTarget, setPickerTarget] = useState<string | null>(null);

  const sortedLogos = useMemo(
    () => [...bannerConfig.logos].sort((a, b) => a.order - b.order),
    [bannerConfig.logos]
  );

  const visibleCount = sortedLogos.filter((l) => l.visible).length;

  const filteredLogos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedLogos.filter((logo) => {
      if (visibilityFilter === 'visible' && !logo.visible) return false;
      if (visibilityFilter === 'hidden' && logo.visible) return false;
      if (!q) return true;
      return (
        logo.nameEn.toLowerCase().includes(q) ||
        logo.nameAr.toLowerCase().includes(q) ||
        logo.id.toLowerCase().includes(q)
      );
    });
  }, [sortedLogos, searchQuery, visibilityFilter]);

  const updateLogo = (id: string, patch: Partial<ClientLogoItem>) => {
    const nextLogos = sortedLogos.map((logo) =>
      logo.id === id ? { ...logo, ...patch } : logo
    );
    onChange({ ...bannerConfig, logos: nextLogos });
  };

  const moveLogo = (id: string, direction: -1 | 1) => {
    const idx = sortedLogos.findIndex((l) => l.id === id);
    if (idx === -1) return;
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= sortedLogos.length) return;

    const reordered = [...sortedLogos];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    const normalized = reordered.map((item, i) => ({
      ...item,
      order: i + 1,
    }));
    onChange({ ...bannerConfig, logos: normalized });
  };

  const deleteLogo = (id: string) => {
    const remaining = sortedLogos
      .filter((l) => l.id !== id)
      .map((item, i) => ({ ...item, order: i + 1 }));
    setConfirmDeleteId(null);
    onChange({ ...bannerConfig, logos: remaining });
  };

  const handleAddLogo = async () => {
    setAddError('');
    if (!newImageUrl.trim()) {
      setAddError('Please upload or paste a logo image URL first.');
      return;
    }
    if (!newNameEn.trim() && !newNameAr.trim()) {
      setAddError('Please enter at least one client name (AR or EN).');
      return;
    }

    const newItem: ClientLogoItem = {
      id: `client-${Date.now()}`,
      nameAr: newNameAr.trim() || newNameEn.trim(),
      nameEn: newNameEn.trim() || newNameAr.trim(),
      imageUrl: newImageUrl.trim(),
      websiteUrl: newWebsiteUrl.trim(),
      visible: true,
      order: sortedLogos.length + 1,
      toneHint: newToneHint,
    };

    const nextBanner: ClientLogosBannerConfig = {
      ...bannerConfig,
      logos: [...sortedLogos, newItem],
    };
    onChange(nextBanner);
    setNewNameAr('');
    setNewNameEn('');
    setNewImageUrl('');
    setNewWebsiteUrl('');
    setNewToneHint('adaptive-dark');
    await onSave(nextBanner);
  };

  const handleResetDefaults = async () => {
    const restored: ClientLogosBannerConfig = {
      ...DEFAULT_CLIENT_LOGOS_BANNER,
      logos: DEFAULT_CLIENT_LOGOS.map((item) => ({ ...item })),
    };
    setConfirmReset(false);
    onChange(restored);
    await onSave(restored);
  };

  const getPreviewFilterClass = (toneHint?: ClientLogoToneHint) => {
    if (previewMode === 'light') return '';
    if (toneHint === 'original') return 'brightness-110';
    if (toneHint === 'dark-box') return 'ring-1 ring-white/15 rounded-[2px]';
    return 'invert hue-rotate-180 brightness-110 contrast-105';
  };

  return (
    <div className="space-y-6">
      {/* Banner Settings Header Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Animated Client Logos Banner
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Appears directly under the Hero section · {visibleCount} visible of{' '}
              {sortedLogos.length} total partner logos
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...bannerConfig,
                      enabled: !bannerConfig.enabled,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer transition-colors ${
                    bannerConfig.enabled
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-slate-50 border-slate-300 text-slate-600'
                  }`}
                >
                  {bannerConfig.enabled ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {bannerConfig.enabled ? 'Banner Enabled' : 'Banner Hidden'}
                  </span>
                </button>

                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-slate-500 text-slate-700 rounded-md cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore 31 Default Logos</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1">
                    <span className="text-[11px] font-medium text-amber-800">
                      Reset list?
                    </span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleResetDefaults}
                      className="px-2 py-0.5 text-[11px] font-semibold bg-amber-600 text-white rounded cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-2 py-0.5 text-[11px] text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onSave()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F2942] hover:bg-[#163A5C] disabled:opacity-50 text-white rounded-md cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Publishing...' : 'Save & Publish Logos'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Banner Headline (EN)
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={bannerConfig.titleEn}
              onChange={(e) =>
                onChange({ ...bannerConfig, titleEn: e.target.value })
              }
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Banner Headline (AR)
            </label>
            <input
              dir="rtl"
              type="text"
              disabled={!canEdit}
              value={bannerConfig.titleAr}
              onChange={(e) =>
                onChange({ ...bannerConfig, titleAr: e.target.value })
              }
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Marquee Motion Speed
            </label>
            <select
              disabled={!canEdit}
              value={bannerConfig.speed}
              onChange={(e) =>
                onChange({
                  ...bannerConfig,
                  speed: e.target.value as ClientBannerSpeed,
                })
              }
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white outline-none focus:border-[#0F2942]"
            >
              <option value="slow">Slow (Calm & Architectural)</option>
              <option value="medium">Medium (Balanced Showcase)</option>
              <option value="fast">Fast (Energetic Stream)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Banner Subtitle (EN)
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={bannerConfig.subtitleEn}
              onChange={(e) =>
                onChange({ ...bannerConfig, subtitleEn: e.target.value })
              }
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Banner Subtitle (AR)
            </label>
            <input
              dir="rtl"
              type="text"
              disabled={!canEdit}
              value={bannerConfig.subtitleAr}
              onChange={(e) =>
                onChange({ ...bannerConfig, subtitleAr: e.target.value })
              }
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
            />
          </div>
        </div>
      </div>

      {/* Add New Client Logo Card */}
      {canEdit && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Add New Client Logo
              </h3>
              <p className="text-xs text-slate-500">
                Upload an individual client logo file or pick an existing asset from Media Library.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Client Name (EN)
              </label>
              <input
                type="text"
                value={newNameEn}
                onChange={(e) => setNewNameEn(e.target.value)}
                placeholder="e.g. SODIC Developments"
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Client Name (AR)
              </label>
              <input
                dir="rtl"
                type="text"
                value={newNameAr}
                onChange={(e) => setNewNameAr(e.target.value)}
                placeholder="مثال: سوديك للتطوير العقاري"
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Dark Mode Rendering
              </label>
              <select
                value={newToneHint}
                onChange={(e) =>
                  setNewToneHint(e.target.value as ClientLogoToneHint)
                }
                className="w-full border border-slate-300 rounded-md px-2.5 py-2 text-xs bg-white outline-none focus:border-[#0F2942]"
              >
                <option value="adaptive-dark">Adaptive (Dark Ink → Light)</option>
                <option value="original">Original Colors</option>
                <option value="dark-box">Dark Box Badge</option>
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Logo Image URL / Asset
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="/api/media/... or https://..."
                  className="flex-1 min-w-0 border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget('__new__')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 rounded-md cursor-pointer shrink-0"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Upload / Pick</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3 flex-1 min-w-[240px]">
              <input
                type="text"
                dir="ltr"
                value={newWebsiteUrl}
                onChange={(e) => setNewWebsiteUrl(e.target.value)}
                placeholder="Optional client website link (https://...)"
                className="max-w-sm w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
              />
              {newImageUrl.trim() && (
                <div
                  className={`h-11 px-3 rounded border flex items-center justify-center ${
                    previewMode === 'dark'
                      ? 'bg-[#181818] border-white/15'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <img
                    src={newImageUrl}
                    alt=""
                    className={`max-h-8 max-w-[100px] object-contain ${getPreviewFilterClass(
                      newToneHint
                    )}`}
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleAddLogo}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#E02E3D] hover:bg-[#c82231] disabled:opacity-50 text-white rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Client Logo & Publish</span>
            </button>
          </div>

          {addError && <p className="text-xs text-[#E02E3D]">{addError}</p>}
        </div>
      )}

      {/* Filter & Preview Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search client logos..."
              className="border border-slate-300 rounded-md px-3 py-1.5 text-xs outline-none focus:border-[#0F2942] w-56"
            />
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md">
              {(['all', 'visible', 'hidden'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setVisibilityFilter(mode)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded capitalize cursor-pointer ${
                    visibilityFilter === mode
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-md">
            <button
              type="button"
              onClick={() => setPreviewMode('dark')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer ${
                previewMode === 'dark'
                  ? 'bg-[#181818] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Moon className="w-3 h-3" />
              <span>Dark Card Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('light')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer ${
                previewMode === 'light'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sun className="w-3 h-3" />
              <span>Light Card Preview</span>
            </button>
          </div>
        </div>

        {/* Logos Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredLogos.map((logo) => {
            const globalIndex = sortedLogos.findIndex((l) => l.id === logo.id);
            return (
              <div
                key={logo.id}
                className={`border rounded-lg p-4 space-y-3 transition-colors ${
                  logo.visible
                    ? 'border-slate-200 bg-white'
                    : 'border-slate-200 bg-slate-50 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-[11px] font-semibold text-slate-500">
                    #{String(globalIndex + 1).padStart(2, '0')}
                  </span>

                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={globalIndex <= 0}
                        onClick={() => moveLogo(logo.id, -1)}
                        title="Move earlier"
                        aria-label={`Move ${logo.nameEn} earlier`}
                        className="p-1.5 border border-slate-200 rounded hover:border-slate-400 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5 text-slate-700" />
                      </button>
                      <button
                        type="button"
                        disabled={globalIndex >= sortedLogos.length - 1}
                        onClick={() => moveLogo(logo.id, 1)}
                        title="Move later"
                        aria-label={`Move ${logo.nameEn} later`}
                        className="p-1.5 border border-slate-200 rounded hover:border-slate-400 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5 text-slate-700" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateLogo(logo.id, { visible: !logo.visible })
                        }
                        title={logo.visible ? 'Hide from website' : 'Show on website'}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border rounded cursor-pointer ${
                          logo.visible
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-100 border-slate-300 text-slate-600'
                        }`}
                      >
                        {logo.visible ? (
                          <Eye className="w-3 h-3" />
                        ) : (
                          <EyeOff className="w-3 h-3" />
                        )}
                        <span>{logo.visible ? 'Shown' : 'Hidden'}</span>
                      </button>

                      {confirmDeleteId === logo.id ? (
                        <button
                          type="button"
                          onClick={() => deleteLogo(logo.id)}
                          className="px-2 py-1 text-[11px] font-semibold bg-[#E02E3D] text-white rounded cursor-pointer"
                        >
                          Remove?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(logo.id)}
                          title="Delete logo"
                          aria-label={`Delete ${logo.nameEn}`}
                          className="p-1.5 border border-slate-200 rounded hover:border-red-300 text-slate-400 hover:text-[#E02E3D] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Adaptive Card Preview */}
                <div
                  className={`h-24 rounded border flex items-center justify-center p-4 transition-colors ${
                    previewMode === 'dark'
                      ? 'bg-[#181818] border-white/10'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <img
                    src={logo.imageUrl}
                    alt={logo.nameEn || logo.nameAr}
                    className={`max-h-14 max-w-[165px] object-contain ${getPreviewFilterClass(
                      logo.toneHint
                    )}`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={logo.nameEn}
                    onChange={(e) =>
                      updateLogo(logo.id, { nameEn: e.target.value })
                    }
                    placeholder="Name (EN)"
                    className="border border-slate-300 rounded px-2.5 py-1.5 text-xs outline-none focus:border-[#0F2942]"
                  />
                  <input
                    dir="rtl"
                    type="text"
                    disabled={!canEdit}
                    value={logo.nameAr}
                    onChange={(e) =>
                      updateLogo(logo.id, { nameAr: e.target.value })
                    }
                    placeholder="الاسم (عربي)"
                    className="border border-slate-300 rounded px-2.5 py-1.5 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <select
                    disabled={!canEdit}
                    value={logo.toneHint || 'adaptive-dark'}
                    onChange={(e) =>
                      updateLogo(logo.id, {
                        toneHint: e.target.value as ClientLogoToneHint,
                      })
                    }
                    className="flex-1 border border-slate-300 rounded px-2 py-1.5 text-[11px] bg-white outline-none focus:border-[#0F2942]"
                  >
                    <option value="adaptive-dark">Adaptive Dark Mode</option>
                    <option value="original">Original Colors</option>
                    <option value="dark-box">Dark Box Badge</option>
                  </select>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setPickerTarget(logo.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-slate-300 hover:border-[#0F2942] rounded text-slate-700 cursor-pointer shrink-0"
                    >
                      <ImageIcon className="w-3 h-3" />
                      <span>Replace Image</span>
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  dir="ltr"
                  disabled={!canEdit}
                  value={logo.websiteUrl || ''}
                  onChange={(e) =>
                    updateLogo(logo.id, { websiteUrl: e.target.value })
                  }
                  placeholder="Optional website URL (https://...)"
                  className="w-full border border-slate-200 rounded px-2.5 py-1.5 text-[11px] text-slate-600 outline-none focus:border-[#0F2942]"
                />
              </div>
            );
          })}
        </div>

        {filteredLogos.length === 0 && (
          <div className="py-12 text-center text-xs text-slate-500">
            No client logos match your filter.
          </div>
        )}
      </div>

      {/* Shared Media Picker for Adding / Replacing Individual Logo Images */}
      <MediaPickerModal
        open={pickerTarget !== null}
        defaultFolder="Brand"
        authFetch={authFetch}
        onSelect={(url) => {
          if (pickerTarget === '__new__') {
            setNewImageUrl(url);
          } else if (pickerTarget) {
            updateLogo(pickerTarget, { imageUrl: url });
          }
          setPickerTarget(null);
        }}
        onClose={() => setPickerTarget(null)}
      />
    </div>
  );
}
