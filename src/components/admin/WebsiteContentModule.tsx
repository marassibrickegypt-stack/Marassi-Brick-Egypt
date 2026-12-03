import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  CHANNEL_META_LIST,
  getAboutPageUrl,
  normalizeExternalUrl,
  parseSocialAndQrConfig,
  serializeSocialAndQrConfig,
} from '../../lib/socialAndQr';
import { DEFAULT_CLIENT_LOGOS_BANNER } from '../../lib/clientLogos';
import type {
  ClientLogosBannerConfig,
  CommunicationChannelId,
  CustomSocialChannel,
  DbActivityLog,
  DbSiteConfig,
  DbSiteSection,
  QrSettings,
  SocialAndQrConfig,
} from '../../types/marassi';
import { ChannelIcon } from '../ChannelIcon';
import { QrCodeCard } from '../QrCodeCard';
import { isVideoMediaUrl } from '../SectionBackgroundMedia';
import { formatDateTimeShort, MediaPickerModal, type AuthFetchFn } from './AdminUi';
import { ClientLogosAdminTab } from './ClientLogosAdminTab';

interface WebsiteContentModuleProps {
  sections: DbSiteSection[];
  config: DbSiteConfig | null;
  canEdit: boolean;
  authFetch: AuthFetchFn;
  onDataUpdated: () => Promise<void>;
}

export function WebsiteContentModule({
  sections,
  config,
  canEdit,
  authFetch,
  onDataUpdated,
}: WebsiteContentModuleProps) {
  const [tab, setTab] = useState<'hero' | 'clients' | 'about' | 'contact' | 'qr' | 'sections'>(
    'hero'
  );
  const [heroForm, setHeroForm] = useState<Partial<DbSiteSection>>({});
  const [aboutForm, setAboutForm] = useState<Partial<DbSiteSection>>({});
  const [allSlides, setAllSlides] = useState<DbSiteSection[]>([]);
  const [configForm, setConfigForm] = useState<Partial<DbSiteConfig>>({});
  const [socialQr, setSocialQr] = useState<SocialAndQrConfig>(() =>
    parseSocialAndQrConfig(config)
  );

  const [mediaTarget, setMediaTarget] = useState<{
    type: 'hero' | 'about' | 'slide';
    slideId?: number;
  } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');
  const [qrSocialLogs, setQrSocialLogs] = useState<DbActivityLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const loadQrSocialLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const res = await authFetch(
        '/api/admin/activity-logs?entityTypes=qr_social,config&limit=15'
      );
      if (res.ok) {
        const rows = (await res.json()) as DbActivityLog[];
        setQrSocialLogs(rows);
      }
    } catch {
      // keep existing logs on transient network issue
    } finally {
      setLogsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadQrSocialLogs().catch(() => {});
  }, [loadQrSocialLogs]);

  useEffect(() => {
    setAllSlides(sections);
    const s01 = sections.find((s) => s.slideNumber === '01');
    const s02 = sections.find((s) => s.slideNumber === '02');
    if (s01) setHeroForm(s01);
    if (s02) setAboutForm(s02);
  }, [sections]);

  useEffect(() => {
    if (config) {
      setConfigForm(config);
      setSocialQr(parseSocialAndQrConfig(config));
    }
  }, [config]);

  const showSaved = (msg: string) => {
    setErrorNotice('');
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 4000);
  };

  const showError = (msg: string) => {
    setSavedNotice('');
    setErrorNotice(msg);
  };

  const saveSlide = async (slide: Partial<DbSiteSection>) => {
    if (!slide.id) return;
    setSaving(true);
    setErrorNotice('');
    try {
      const res = await authFetch(`/api/admin/sections/${slide.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          eyebrowText: slide.eyebrowText,
          eyebrowTextAr: slide.eyebrowTextAr,
          headline: slide.headline,
          headlineAr: slide.headlineAr,
          subheadline: slide.subheadline,
          subheadlineAr: slide.subheadlineAr,
          accentNote: slide.accentNote,
          accentNoteAr: slide.accentNoteAr,
          ctaText: slide.ctaText,
          ctaTextAr: slide.ctaTextAr,
          mediaUrl: slide.mediaUrl,
          isActive: slide.isActive,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to save slide (HTTP ${res.status}).`);
      }
      await onDataUpdated();
      showSaved(`Slide ${slide.slideNumber} published to live website.`);
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : 'Failed to save slide.');
    } finally {
      setSaving(false);
    }
  };

  const updateChannel = (
    id: CommunicationChannelId,
    patch: Partial<{ url: string; visible: boolean; handle: string }>
  ) => {
    setSocialQr((prev) => ({
      ...prev,
      channels: {
        ...prev.channels,
        [id]: {
          ...prev.channels[id],
          ...patch,
        },
      },
    }));
  };

  const updateQr = (patch: Partial<QrSettings>) => {
    setSocialQr((prev) => ({
      ...prev,
      qr: {
        ...prev.qr,
        ...patch,
      },
    }));
  };

  const addCustomChannel = () => {
    const newItem: CustomSocialChannel = {
      id: `custom-${Date.now()}`,
      nameAr: '',
      nameEn: '',
      url: '',
      handle: '',
      visible: true,
    };
    setSocialQr((prev) => ({
      ...prev,
      customChannels: [...prev.customChannels, newItem],
    }));
  };

  const updateCustomChannel = (
    id: string,
    patch: Partial<CustomSocialChannel>
  ) => {
    setSocialQr((prev) => ({
      ...prev,
      customChannels: prev.customChannels.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      ),
    }));
  };

  const removeCustomChannel = (id: string) => {
    setSocialQr((prev) => ({
      ...prev,
      customChannels: prev.customChannels.filter((c) => c.id !== id),
    }));
  };

  const saveConfigSection = async (
    customMsg?: string,
    overrideSocialQr?: SocialAndQrConfig
  ) => {
    setSaving(true);
    setErrorNotice('');
    try {
      const baseState = overrideSocialQr ?? socialQr;
      const normalizedQrUrl = normalizeExternalUrl(baseState.qr.customAboutUrl || '');
      const syncedState: SocialAndQrConfig = {
        ...baseState,
        qr: {
          ...baseState.qr,
          customAboutUrl: normalizedQrUrl,
        },
        channels: {
          ...baseState.channels,
          phone: {
            ...baseState.channels.phone,
            url: configForm.phoneDisplay ?? baseState.channels.phone.url,
          },
          whatsapp: {
            ...baseState.channels.whatsapp,
            url: configForm.whatsappNumber ?? baseState.channels.whatsapp.url,
          },
          email: {
            ...baseState.channels.email,
            url: configForm.email ?? baseState.channels.email.url,
          },
        },
      };

      const res = await authFetch('/api/admin/site-config', {
        method: 'PUT',
        body: JSON.stringify({
          phoneDisplay: configForm.phoneDisplay,
          whatsappNumber: configForm.whatsappNumber,
          email: configForm.email,
          addressEn: configForm.addressEn,
          addressAr: configForm.addressAr,
          yearsExperience: configForm.yearsExperience,
          projectsCount: configForm.projectsCount,
          clientsCount: configForm.clientsCount,
          dailyCapacity: configForm.dailyCapacity,
          whyChooseUsEn: configForm.whyChooseUsEn,
          whyChooseUsAr: configForm.whyChooseUsAr,
          socialLinksJson: serializeSocialAndQrConfig(syncedState),
          footerTextEn: configForm.footerTextEn,
          footerTextAr: configForm.footerTextAr,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(
          body.error || `Failed to save settings (HTTP ${res.status}).`
        );
      }
      const updatedConfig: DbSiteConfig = await res.json();
      setConfigForm(updatedConfig);
      setSocialQr(parseSocialAndQrConfig(updatedConfig));
      await Promise.all([onDataUpdated(), loadQrSocialLogs()]);
      showSaved(
        customMsg || 'Company details, social channels & QR settings published live.'
      );
    } catch (err: unknown) {
      showError(
        err instanceof Error ? err.message : 'Failed to save configuration to database.'
      );
    } finally {
      setSaving(false);
    }
  };

  const latestQrSocialLog =
    qrSocialLogs.find((item) => item.entityType === 'qr_social') || qrSocialLogs[0];

  const renderQrSocialActivityLogCard = () => (
    <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[#0F2942]/5 border border-[#0F2942]/15 flex items-center justify-center">
            <History className="w-4 h-4 text-[#0F2942]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              QR & Social Links Activity Log (سجل تعديلات الروابط والـ QR)
            </h3>
            <p className="text-[11px] text-slate-500">
              Tracks every saved change to the unified /about QR URL, visibility, and social channel links.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {latestQrSocialLog && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-100 text-[11px] font-medium text-slate-700">
              <Clock className="w-3 h-3 text-[#C59B27]" />
              <span>Last updated: {formatDateTimeShort(latestQrSocialLog.createdAt)}</span>
            </span>
          )}
          <button
            type="button"
            disabled={logsLoading}
            onClick={() => loadQrSocialLogs()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-300 hover:border-[#0F2942] rounded cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${logsLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {logsLoading && qrSocialLogs.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500">
          Loading configuration activity log...
        </div>
      ) : qrSocialLogs.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500">
          No QR or social link modifications recorded yet. Save any change above to create the first audit entry.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-md overflow-hidden">
          {qrSocialLogs.map((log) => (
            <div
              key={log.id}
              className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white hover:bg-slate-50/70"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      log.entityType === 'qr_social'
                        ? 'bg-[#0F2942] text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {log.entityType === 'qr_social' ? 'QR / Social' : 'Site Config'}
                  </span>
                  <span className="text-xs font-semibold text-slate-900">
                    {log.action}
                  </span>
                </div>
                <div className="text-xs text-slate-700 font-mono break-all">
                  {log.entityLabel}
                </div>
              </div>

              <div className="text-left sm:text-right shrink-0 space-y-0.5">
                <div className="text-[11px] font-medium text-slate-800">
                  {log.actorEmail}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {formatDateTimeShort(log.createdAt)} · {log.actorRole}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const tabs = [
    { id: 'hero' as const, label: 'Hero Section' },
    { id: 'clients' as const, label: 'Client Logos (شريط العملاء)' },
    { id: 'about' as const, label: 'About & Why Choose Us' },
    { id: 'contact' as const, label: 'Contacts, Maps & Socials' },
    { id: 'qr' as const, label: 'Single Landing QR (/about)' },
    { id: 'sections' as const, label: 'All Slides (01–07)' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Website Content</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Edit public website copy, banners, company stats, contact details, and preview changes before publishing.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-800 rounded-md cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5 text-[#0F2942]" />
          <span>Preview Changes</span>
        </button>
      </div>

      {savedNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 rounded-md flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div
          role="alert"
          className="p-3 bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 rounded-md flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorNotice('')}
            className="text-rose-600 hover:text-rose-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="bg-white border border-slate-200 rounded-lg p-1.5 inline-flex flex-wrap gap-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
              tab === item.id
                ? 'bg-[#0F2942] text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* HERO TAB */}
      {tab === 'hero' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Hero Banner & Headline</h2>
              <p className="text-xs text-slate-500">
                Primary landing slide seen first by visitors on the website.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={() => saveSlide(heroForm)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5 text-[#C59B27]" />
                <span>{saving ? 'Publishing...' : 'Publish Hero'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
            {isVideoMediaUrl(heroForm.mediaUrl) ? (
              <video
                src={heroForm.mediaUrl}
                muted
                loop
                autoPlay
                playsInline
                className="w-32 h-20 rounded object-cover border border-slate-200 bg-slate-900"
              />
            ) : (
              <img
                src={heroForm.mediaUrl || '/images/hero-brick-factory.jpg'}
                alt="Hero Banner"
                className="w-32 h-20 rounded object-cover border border-slate-200 bg-slate-900"
              />
            )}
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-slate-700">Hero Background Banner</div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setMediaTarget({ type: 'hero' })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] rounded-md cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#0F2942]" />
                  <span>Change Banner Image</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Hero Headline (EN)
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={heroForm.headline || ''}
                onChange={(e) => setHeroForm({ ...heroForm, headline: e.target.value })}
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Hero Headline (AR)
              </label>
              <input
                dir="rtl"
                type="text"
                disabled={!canEdit}
                value={heroForm.headlineAr || ''}
                onChange={(e) =>
                  setHeroForm({ ...heroForm, headlineAr: e.target.value })
                }
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Eyebrow / Price Highlight (EN)
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={heroForm.eyebrowText || ''}
                onChange={(e) =>
                  setHeroForm({ ...heroForm, eyebrowText: e.target.value })
                }
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Eyebrow / Price Highlight (AR)
              </label>
              <input
                dir="rtl"
                type="text"
                disabled={!canEdit}
                value={heroForm.eyebrowTextAr || ''}
                onChange={(e) =>
                  setHeroForm({ ...heroForm, eyebrowTextAr: e.target.value })
                }
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Hero Description / Offer Note (EN)
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={heroForm.accentNote || ''}
                onChange={(e) =>
                  setHeroForm({ ...heroForm, accentNote: e.target.value })
                }
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Hero Description / Offer Note (AR)
              </label>
              <textarea
                dir="rtl"
                rows={2}
                disabled={!canEdit}
                value={heroForm.accentNoteAr || ''}
                onChange={(e) =>
                  setHeroForm({ ...heroForm, accentNoteAr: e.target.value })
                }
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
              />
            </div>
          </div>
        </div>
      )}

      {/* ABOUT & STATS & WHY CHOOSE US */}
      {tab === 'about' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h2 className="text-sm font-bold text-slate-900">About Us Content</h2>
              {canEdit && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveSlide(aboutForm)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>Save About Copy</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  About Headline (EN)
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={aboutForm.headline || ''}
                  onChange={(e) =>
                    setAboutForm({ ...aboutForm, headline: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  About Headline (AR)
                </label>
                <input
                  dir="rtl"
                  type="text"
                  disabled={!canEdit}
                  value={aboutForm.headlineAr || ''}
                  onChange={(e) =>
                    setAboutForm({ ...aboutForm, headlineAr: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  About Description (EN)
                </label>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={aboutForm.subheadline || ''}
                  onChange={(e) =>
                    setAboutForm({ ...aboutForm, subheadline: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  About Description (AR)
                </label>
                <textarea
                  dir="rtl"
                  rows={3}
                  disabled={!canEdit}
                  value={aboutForm.subheadlineAr || ''}
                  onChange={(e) =>
                    setAboutForm({ ...aboutForm, subheadlineAr: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
            </div>
          </div>

          {/* Company Stats + Why Choose Us */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h2 className="text-sm font-bold text-slate-900">
                Company Stats & Why Choose Us
              </h2>
              {canEdit && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveConfigSection('Company stats & highlights saved.')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>Save Stats & Highlights</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Production Lines / Capacity
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={configForm.dailyCapacity || ''}
                  onChange={(e) =>
                    setConfigForm({ ...configForm, dailyCapacity: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Completed Projects
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={configForm.projectsCount || ''}
                  onChange={(e) =>
                    setConfigForm({ ...configForm, projectsCount: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Years Experience
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={configForm.yearsExperience || ''}
                  onChange={(e) =>
                    setConfigForm({ ...configForm, yearsExperience: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Active Clients
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={configForm.clientsCount || ''}
                  onChange={(e) =>
                    setConfigForm({ ...configForm, clientsCount: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Why Choose Us Points (EN, separated by | )
                </label>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={configForm.whyChooseUsEn || ''}
                  onChange={(e) =>
                    setConfigForm({ ...configForm, whyChooseUsEn: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Why Choose Us Points (AR, separated by | )
                </label>
                <textarea
                  dir="rtl"
                  rows={3}
                  disabled={!canEdit}
                  value={configForm.whyChooseUsAr || ''}
                  onChange={(e) =>
                    setConfigForm({ ...configForm, whyChooseUsAr: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONTACTS, SOCIAL CHANNELS & VISIBILITY */}
      {tab === 'contact' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Primary Contact Info & Footer
                </h2>
                <p className="text-xs text-slate-500">
                  Manage factory address, primary hotline, WhatsApp, and footer copyright copy.
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    saveConfigSection('Contact channels & social visibility published live.')
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>Publish All Channels</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Primary Phone Number
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={configForm.phoneDisplay || ''}
                  onChange={(e) => {
                    setConfigForm({ ...configForm, phoneDisplay: e.target.value });
                    updateChannel('phone', {
                      url: e.target.value,
                      handle: e.target.value,
                    });
                  }}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Primary WhatsApp Number
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={configForm.whatsappNumber || ''}
                  onChange={(e) => {
                    setConfigForm({ ...configForm, whatsappNumber: e.target.value });
                    updateChannel('whatsapp', {
                      url: e.target.value,
                      handle: e.target.value,
                    });
                  }}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Corporate Email
                </label>
                <input
                  type="email"
                  disabled={!canEdit}
                  value={configForm.email || ''}
                  onChange={(e) => {
                    setConfigForm({ ...configForm, email: e.target.value });
                    updateChannel('email', {
                      url: e.target.value,
                      handle: e.target.value,
                    });
                  }}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Factory Address (EN)
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={configForm.addressEn || ''}
                  onChange={(e) =>
                    setConfigForm({ ...configForm, addressEn: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Factory Address (AR)
                </label>
                <input
                  dir="rtl"
                  type="text"
                  disabled={!canEdit}
                  value={configForm.addressAr || ''}
                  onChange={(e) =>
                    setConfigForm({ ...configForm, addressAr: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Footer Content (EN)
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={configForm.footerTextEn || ''}
                  onChange={(e) =>
                    setConfigForm({ ...configForm, footerTextEn: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Footer Content (AR)
                </label>
                <input
                  dir="rtl"
                  type="text"
                  disabled={!canEdit}
                  value={configForm.footerTextAr || ''}
                  onChange={(e) =>
                    setConfigForm({ ...configForm, footerTextAr: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
            </div>
          </div>

          {/* All Social Media, Google Maps & Communication Channels Show/Hide & Links Matrix */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Social Media, Google Maps & Contact Channels (Show / Hide)
                </h2>
                <p className="text-xs text-slate-500">
                  Edit links & numbers and toggle which channels appear on the unified /about landing page and website footer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('qr')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 hover:border-[#0F2942] rounded-md text-slate-800 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-[#E02E3D]" />
                <span>View Single Landing QR</span>
              </button>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-md overflow-hidden">
              {CHANNEL_META_LIST.map((meta) => {
                const ch = socialQr.channels[meta.id];
                const isPrimarySynced =
                  meta.id === 'phone' || meta.id === 'whatsapp' || meta.id === 'email';
                const currentVal =
                  meta.id === 'phone'
                    ? configForm.phoneDisplay ?? ch.url
                    : meta.id === 'whatsapp'
                      ? configForm.whatsappNumber ?? ch.url
                      : meta.id === 'email'
                        ? configForm.email ?? ch.url
                        : ch.url;

                return (
                  <div
                    key={meta.id}
                    className={`p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center ${
                      ch.visible ? 'bg-white' : 'bg-slate-50/75'
                    }`}
                  >
                    <div className="lg:col-span-3 flex items-center gap-3">
                      <div
                        className="w-8 h-8 rounded flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: meta.brandColor }}
                      >
                        <ChannelIcon id={meta.id} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {meta.labelEn}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {meta.labelAr}
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={currentVal}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (meta.id === 'phone') {
                            setConfigForm((prev) => ({ ...prev, phoneDisplay: v }));
                          } else if (meta.id === 'whatsapp') {
                            setConfigForm((prev) => ({ ...prev, whatsappNumber: v }));
                          } else if (meta.id === 'email') {
                            setConfigForm((prev) => ({ ...prev, email: v }));
                          }
                          updateChannel(meta.id, { url: v });
                        }}
                        placeholder={meta.placeholder}
                        className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 text-xs outline-none focus:border-[#0F2942]"
                      />
                      {isPrimarySynced && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Synced with primary contact fields above
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-2">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={ch.handle || ''}
                        onChange={(e) =>
                          updateChannel(meta.id, { handle: e.target.value })
                        }
                        placeholder={
                          meta.category === 'location'
                            ? 'Address label (optional)'
                            : 'Display handle (optional)'
                        }
                        className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 text-xs outline-none focus:border-[#0F2942]"
                      />
                    </div>

                    <div className="lg:col-span-2 flex items-center justify-end">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          updateChannel(meta.id, { visible: !ch.visible })
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border cursor-pointer transition-colors ${
                          ch.visible
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-100 border-slate-200 text-slate-500'
                        }`}
                      >
                        {ch.visible ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Visible</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Hidden</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Custom Extra Social / Messaging Platforms */}
            <div className="pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-800">
                    Custom Social / Communication Links
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Add extra channels (e.g. Telegram, Snapchat, Threads, Catalog PDF) with Show / Hide control.
                  </p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={addCustomChannel}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#E02E3D]" />
                    <span>Add Channel</span>
                  </button>
                )}
              </div>

              {socialQr.customChannels.map((custom) => (
                <div
                  key={custom.id}
                  className="p-3 border border-slate-200 rounded-md grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center bg-slate-50/50"
                >
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={custom.nameEn}
                    onChange={(e) =>
                      updateCustomChannel(custom.id, { nameEn: e.target.value })
                    }
                    placeholder="Name (EN)"
                    className="md:col-span-2 border border-slate-300 bg-white rounded px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    dir="rtl"
                    type="text"
                    disabled={!canEdit}
                    value={custom.nameAr}
                    onChange={(e) =>
                      updateCustomChannel(custom.id, { nameAr: e.target.value })
                    }
                    placeholder="الاسم بالعربي"
                    className="md:col-span-2 border border-slate-300 bg-white rounded px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    type="url"
                    disabled={!canEdit}
                    value={custom.url}
                    onChange={(e) =>
                      updateCustomChannel(custom.id, { url: e.target.value })
                    }
                    placeholder="https://..."
                    className="md:col-span-5 border border-slate-300 bg-white rounded px-2.5 py-1.5 text-xs outline-none"
                  />
                  <div className="md:col-span-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        updateCustomChannel(custom.id, { visible: !custom.visible })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border cursor-pointer ${
                        custom.visible
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-100 border-slate-200 text-slate-500'
                      }`}
                    >
                      {custom.visible ? 'Visible' : 'Hidden'}
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => removeCustomChannel(custom.id)}
                        aria-label="Remove channel"
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {renderQrSocialActivityLogCard()}
        </div>
      )}

      {/* SINGLE LANDING PAGE QR CONTROL & LIVE PREVIEW TAB */}
      {tab === 'qr' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Unified Single QR Code Settings (/about)
                </h2>
                <p className="text-xs text-slate-500">
                  Clients scan this single QR code to access all enabled WhatsApp, phone, social media, and Google Maps links on one landing page.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href="/about"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-800 rounded-md"
                >
                  <Eye className="w-3.5 h-3.5 text-[#0F2942]" />
                  <span>Open /about</span>
                </a>
                {canEdit && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveConfigSection('Unified QR settings published live.')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-[#C59B27]" />
                    <span>Save QR Settings</span>
                  </button>
                )}
              </div>
            </div>

            {/* Public Visibility Toggle for the QR Card on /about */}
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => {
                const nextState = !(socialQr.qr.enabled && socialQr.qr.showAboutQr);
                updateQr({ enabled: nextState, showAboutQr: nextState });
              }}
              className={`w-full p-4 border rounded-lg text-start transition-colors cursor-pointer ${
                socialQr.qr.enabled && socialQr.qr.showAboutQr
                  ? 'border-emerald-300 bg-emerald-50/70'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">
                  Show Unified QR Share Card on Public /about Page
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                    socialQr.qr.enabled && socialQr.qr.showAboutQr
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-300 text-slate-700'
                  }`}
                >
                  {socialQr.qr.enabled && socialQr.qr.showAboutQr ? 'VISIBLE' : 'HIDDEN'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Even if hidden on the public page, you can always download the PNG here for printed flyers and company cards.
              </p>
            </button>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5 md:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  Target Landing URL (leave blank to automatically use /about)
                </label>
                <input
                  dir="ltr"
                  type="text"
                  disabled={!canEdit}
                  value={socialQr.qr.customAboutUrl}
                  onChange={(e) => updateQr({ customAboutUrl: e.target.value })}
                  placeholder="https://marassibrickeg.gt.tc/about"
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
                />
                {(() => {
                  const persistedQrUrl = parseSocialAndQrConfig(config).qr.customAboutUrl.trim();
                  const draftQrUrl = normalizeExternalUrl(socialQr.qr.customAboutUrl || '');
                  const hasUnsavedUrlChange = draftQrUrl !== persistedQrUrl;
                  return (
                    <div
                      className={`text-[11px] px-2.5 py-1.5 rounded border flex flex-wrap items-center justify-between gap-2 ${
                        hasUnsavedUrlChange
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <span>
                        {hasUnsavedUrlChange
                          ? 'Unsaved URL change — click "Save QR Settings" to write to database.'
                          : 'Saved in Database:'}
                      </span>
                      <span dir="ltr" className="font-mono font-semibold truncate max-w-full">
                        {persistedQrUrl || '(Auto: current domain /about)'}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className="space-y-1 md:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  QR Code Ink Color
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {['#121212', '#0F2942', '#E02E3D', '#1E293B'].map((col) => (
                    <button
                      key={col}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => updateQr({ foregroundColor: col })}
                      className={`px-3 py-1.5 text-xs font-mono border rounded flex items-center gap-1.5 cursor-pointer ${
                        socialQr.qr.foregroundColor === col
                          ? 'border-[#0F2942] ring-2 ring-[#0F2942]/20 font-bold'
                          : 'border-slate-300'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-xs border border-slate-200"
                        style={{ backgroundColor: col }}
                      />
                      <span>{col}</span>
                    </button>
                  ))}
                  <input
                    type="color"
                    disabled={!canEdit}
                    value={socialQr.qr.foregroundColor}
                    onChange={(e) => updateQr({ foregroundColor: e.target.value })}
                    className="w-9 h-8 border border-slate-300 rounded cursor-pointer"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  QR Section Title (EN)
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={socialQr.qr.sectionTitleEn}
                  onChange={(e) => updateQr({ sectionTitleEn: e.target.value })}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  QR Section Title (AR)
                </label>
                <input
                  dir="rtl"
                  type="text"
                  disabled={!canEdit}
                  value={socialQr.qr.sectionTitleAr}
                  onChange={(e) => updateQr({ sectionTitleAr: e.target.value })}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  QR Caption (EN)
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={socialQr.qr.aboutLabelEn}
                  onChange={(e) => updateQr({ aboutLabelEn: e.target.value })}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  QR Caption (AR)
                </label>
                <input
                  dir="rtl"
                  type="text"
                  disabled={!canEdit}
                  value={socialQr.qr.aboutLabelAr}
                  onChange={(e) => updateQr({ aboutLabelAr: e.target.value })}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
            </div>

            {/* Active Channels Included Summary */}
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Visible Channels Currently Shown When Scanning This QR:
                </span>
                <button
                  type="button"
                  onClick={() => setTab('contact')}
                  className="text-[11px] font-medium text-[#E02E3D] hover:underline cursor-pointer"
                >
                  Edit Channels & Visibility →
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CHANNEL_META_LIST.filter(
                  (m) =>
                    socialQr.channels[m.id]?.visible &&
                    socialQr.channels[m.id]?.url.trim() !== ''
                ).map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded text-[11px] text-slate-800"
                  >
                    <ChannelIcon id={m.id} className="w-3 h-3" />
                    <span>{m.labelEn}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Single Live QR Preview & Download */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-2xs">
            <div className="border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Unified Company QR Code (Ready to Print)
              </h3>
              <p className="text-xs text-slate-500">
                One single code for flyers, business cards, exhibition signs & trucks.
              </p>
            </div>

            <QrCodeCard
              featured
              title="Marassi Unified Contact Hub (/about)"
              subtitle={socialQr.qr.aboutLabelEn}
              url={getAboutPageUrl(socialQr.qr)}
              foregroundColor={socialQr.qr.foregroundColor}
              filenameSlug="marassi-unified-landing"
              language="en"
              theme="light"
            />
          </div>

          <div className="lg:col-span-12">{renderQrSocialActivityLogCard()}</div>
        </div>
      )}

      {/* CLIENT LOGOS TAB */}
      {tab === 'clients' && (
        <ClientLogosAdminTab
          bannerConfig={socialQr.clientLogosBanner ?? DEFAULT_CLIENT_LOGOS_BANNER}
          canEdit={canEdit}
          saving={saving}
          authFetch={authFetch}
          onChange={(nextBanner: ClientLogosBannerConfig) =>
            setSocialQr((prev) => ({ ...prev, clientLogosBanner: nextBanner }))
          }
          onSave={async (overrideBanner?: ClientLogosBannerConfig) => {
            const targetBanner =
              overrideBanner ??
              socialQr.clientLogosBanner ??
              DEFAULT_CLIENT_LOGOS_BANNER;
            const nextState: SocialAndQrConfig = {
              ...socialQr,
              clientLogosBanner: targetBanner,
            };
            await saveConfigSection(
              'Client logos & marquee settings published to live website.',
              nextState
            );
          }}
        />
      )}

      {/* ALL SLIDES TAB */}
      {tab === 'sections' && (
        <div className="space-y-4">
          {allSlides.map((slide) => (
            <div
              key={slide.id}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="px-2.5 py-1 rounded bg-[#0F2942] text-white text-xs font-bold tabular-nums">
                    {slide.slideNumber}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-slate-900 uppercase">
                      {slide.slug}
                    </div>
                    <div className="text-xs text-slate-500">{slide.headline}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setMediaTarget({ type: 'slide', slideId: slide.id })
                        }
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] rounded-md cursor-pointer"
                      >
                        Change Background
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveSlide(slide)}
                        className="px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer"
                      >
                        Save Slide
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  disabled={!canEdit}
                  value={slide.headline}
                  onChange={(e) =>
                    setAllSlides((prev) =>
                      prev.map((s) =>
                        s.id === slide.id ? { ...s, headline: e.target.value } : s
                      )
                    )
                  }
                  placeholder="Headline (EN)"
                  className="border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
                <input
                  dir="rtl"
                  type="text"
                  disabled={!canEdit}
                  value={slide.headlineAr}
                  onChange={(e) =>
                    setAllSlides((prev) =>
                      prev.map((s) =>
                        s.id === slide.id ? { ...s, headlineAr: e.target.value } : s
                      )
                    )
                  }
                  placeholder="Headline (AR)"
                  className="border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Media Picker */}
      <MediaPickerModal
        open={mediaTarget !== null}
        defaultFolder="Banners"
        authFetch={authFetch}
        onSelect={(url) => {
          if (mediaTarget?.type === 'hero') {
            setHeroForm((prev) => ({ ...prev, mediaUrl: url }));
          } else if (mediaTarget?.type === 'about') {
            setAboutForm((prev) => ({ ...prev, mediaUrl: url }));
          } else if (mediaTarget?.type === 'slide' && mediaTarget.slideId) {
            setAllSlides((prev) =>
              prev.map((s) =>
                s.id === mediaTarget.slideId ? { ...s, mediaUrl: url } : s
              )
            );
          }
          setMediaTarget(null);
        }}
        onClose={() => setMediaTarget(null)}
      />

      {/* Live Preview Modal Before Publishing */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-4xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#0F172A] text-white flex items-center justify-between">
              <div className="text-xs font-semibold">
                Live Draft Preview (Changes shown before publishing)
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto bg-[#121212] text-white p-8 space-y-8">
              <div className="relative rounded-lg overflow-hidden border border-white/10 p-8 min-h-[260px] flex flex-col justify-center">
                {isVideoMediaUrl(heroForm.mediaUrl) ? (
                  <video
                    src={heroForm.mediaUrl}
                    muted
                    loop
                    autoPlay
                    playsInline
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                  />
                ) : (
                  <img
                    src={heroForm.mediaUrl || '/images/hero-brick-factory.jpg'}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                  />
                )}
                <div className="relative z-10 max-w-xl space-y-3">
                  <div className="text-xs text-[#E02E3D] font-semibold">
                    {heroForm.eyebrowText}
                  </div>
                  <h3 className="text-2xl font-bold">{heroForm.headline}</h3>
                  <p className="text-xs text-white/75">{heroForm.accentNote}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-white/10 pt-6">
                <div className="space-y-2">
                  <div className="text-xs text-[#E02E3D]">About Us</div>
                  <h4 className="text-lg font-bold">{aboutForm.headline}</h4>
                  <p className="text-xs text-white/70 leading-relaxed">
                    {aboutForm.subheadline}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4 bg-[#181818] p-4 rounded border border-white/10">
                  <div>
                    <div className="text-xl font-bold">{configForm.dailyCapacity}</div>
                    <div className="text-[11px] text-white/50">Daily Capacity</div>
                  </div>
                  <div>
                    <div className="text-xl font-bold">{configForm.projectsCount}</div>
                    <div className="text-[11px] text-white/50">Projects</div>
                  </div>
                  <div>
                    <div className="text-xl font-bold">{configForm.yearsExperience}</div>
                    <div className="text-[11px] text-white/50">Experience</div>
                  </div>
                  <div>
                    <div className="text-xl font-bold">{configForm.clientsCount}</div>
                    <div className="text-[11px] text-white/50">Clients</div>
                  </div>
                </div>
              </div>

              <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4 text-xs text-white/60">
                <span>{configForm.footerTextEn}</span>
                <span>
                  {configForm.phoneDisplay} · {configForm.email}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
