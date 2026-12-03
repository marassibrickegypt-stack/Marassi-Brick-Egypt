import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Eye,
  FileCode2,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Link2,
  Plus,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  evaluateOnPageAlerts,
  extractOnPagePayloadFromRow,
  parseBreadcrumbs,
  parseH2List,
  parseHreflangList,
  parseInternalLinks,
  parseRevisionHistory,
  slugifyText,
} from '../../lib/seoIntelligence';
import type {
  DbSeoSetting,
  SeoBreadcrumbItem,
  SeoEntityCatalogItem,
  SeoHreflangItem,
  SeoInternalLink,
  SeoOnPageAlert,
  SeoOnPagePayload,
} from '../../types/marassi';
import { MediaPickerModal, formatDateTimeShort, type AuthFetchFn } from './AdminUi';

interface SeoOnPageStudioTabProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  settings: DbSeoSetting[];
  entityCatalog: SeoEntityCatalogItem[];
  selectedRouteId: number | null;
  onSelectRouteId: (id: number) => void;
  onDataReload: () => Promise<void>;
  onPublishBroadcast: () => Promise<void>;
  onOpenAiOptimizer: (route: DbSeoSetting, currentDraft: SeoOnPagePayload) => void;
  onRequestDeleteRoute: (route: DbSeoSetting) => void;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const ENTITY_GROUPS: Array<{
  type: SeoEntityCatalogItem['entityType'];
  label: string;
}> = [
  { type: 'page', label: 'Website Pages' },
  { type: 'product', label: 'Products' },
  { type: 'project', label: 'Projects' },
  { type: 'article', label: 'Articles & Guides' },
];

export function SeoOnPageStudioTab({
  authFetch,
  canEdit,
  settings,
  entityCatalog,
  selectedRouteId,
  onSelectRouteId,
  onDataReload,
  onPublishBroadcast,
  onOpenAiOptimizer,
  onRequestDeleteRoute,
  onStatus,
  onError,
}: SeoOnPageStudioTabProps) {
  const selectedRoute = useMemo(
    () => settings.find((s) => s.id === selectedRouteId) ?? settings[0] ?? null,
    [settings, selectedRouteId]
  );

  // Full 15-field draft state
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [focusKeywords, setFocusKeywords] = useState('');
  const [secondaryKeywords, setSecondaryKeywords] = useState('');
  const [entitySlug, setEntitySlug] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [noindex, setNoindex] = useState(false);

  const [ogType, setOgType] = useState('website');
  const [ogTitle, setOgTitle] = useState('');
  const [ogDescription, setOgDescription] = useState('');
  const [ogImageUrl, setOgImageUrl] = useState('');

  const [twitterCard, setTwitterCard] = useState('summary_large_image');
  const [twitterTitle, setTwitterTitle] = useState('');
  const [twitterDescription, setTwitterDescription] = useState('');
  const [twitterImageUrl, setTwitterImageUrl] = useState('');

  const [schemaJsonLd, setSchemaJsonLd] = useState('');
  const [imageAltText, setImageAltText] = useState('');
  const [h1Heading, setH1Heading] = useState('');
  const [h2Headings, setH2Headings] = useState<string[]>([]);
  const [internalLinks, setInternalLinks] = useState<SeoInternalLink[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<SeoBreadcrumbItem[]>([]);
  const [hreflangTags, setHreflangTags] = useState<SeoHreflangItem[]>([]);
  const [ga4MeasurementId, setGa4MeasurementId] = useState('');

  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);
  const [subTab, setSubTab] = useState<
    'core' | 'headings' | 'social' | 'schema'
  >('core');
  const [catalogGroupFilter, setCatalogGroupFilter] = useState<
    'all' | SeoEntityCatalogItem['entityType']
  >('all');

  // Workflow states
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [selectedRollbackVersion, setSelectedRollbackVersion] = useState<string>('');
  const [initializingEntity, setInitializingEntity] = useState(false);

  // New Route / Article Creation
  const [newEntityOpen, setNewEntityOpen] = useState(false);
  const [newEntityType, setNewEntityType] = useState<'article' | 'page'>('article');
  const [newEntitySlug, setNewEntitySlug] = useState('');
  const [newEntityTitle, setNewEntityTitle] = useState('');
  const [creatingEntity, setCreatingEntity] = useState(false);

  // Preview SSR HTML Modal
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewMode, setPreviewMode] = useState<'draft' | 'published'>('draft');
  const [previewData, setPreviewData] = useState<{
    html: string;
    resolved: {
      routePath: string;
      title: string;
      description: string;
      canonicalUrl: string;
      robotsContent: string;
      ogTitle: string;
      ogDescription: string;
      ogImageUrl: string;
      ogImageAlt: string;
      h1Heading: string;
      h2Headings: string[];
      hreflangTags: SeoHreflangItem[];
      breadcrumbs: SeoBreadcrumbItem[];
      internalLinks: SeoInternalLink[];
      isPreviewDraft?: boolean;
    };
  } | null>(null);

  // Media Picker target
  const [mediaTarget, setMediaTarget] = useState<'og' | 'twitter' | null>(null);

  // Hydrate editor whenever selectedRoute changes (respecting saved DB draft if status === 'draft')
  useEffect(() => {
    if (!selectedRoute) return;
    let payload = extractOnPagePayloadFromRow(selectedRoute);
    if (selectedRoute.draftPayloadJson) {
      try {
        const draftObj = JSON.parse(
          selectedRoute.draftPayloadJson
        ) as Partial<SeoOnPagePayload>;
        payload = { ...payload, ...draftObj };
      } catch {
        // fallback to published payload
      }
    }

    setMetaTitle(payload.metaTitle || '');
    setMetaDescription(payload.metaDescription || '');
    setFocusKeywords(payload.focusKeywords || '');
    setSecondaryKeywords(payload.secondaryKeywords || '');
    setEntitySlug(payload.entitySlug || '');
    setCanonicalUrl(payload.canonicalUrl || '');
    setNoindex(Boolean(payload.noindex));

    setOgType(payload.ogType || 'website');
    setOgTitle(payload.ogTitle || '');
    setOgDescription(payload.ogDescription || '');
    setOgImageUrl(payload.ogImageUrl || '');

    setTwitterCard(payload.twitterCard || 'summary_large_image');
    setTwitterTitle(payload.twitterTitle || '');
    setTwitterDescription(payload.twitterDescription || '');
    setTwitterImageUrl(payload.twitterImageUrl || '');

    setSchemaJsonLd(payload.schemaJsonLd || '');
    setImageAltText(payload.imageAltText || '');
    setH1Heading(payload.h1Heading || '');
    setH2Headings(parseH2List(payload.h2HeadingsJson));
    setInternalLinks(parseInternalLinks(payload.internalLinksJson));
    setBreadcrumbs(parseBreadcrumbs(payload.breadcrumbsJson));
    setHreflangTags(parseHreflangList(payload.hreflangJson));
    setGa4MeasurementId(payload.ga4MeasurementId || '');
    setSelectedRollbackVersion('');
    setHasUnsavedEdits(false);
  }, [selectedRoute]);

  const buildCurrentPayload = (): SeoOnPagePayload => ({
    metaTitle: metaTitle.trim(),
    metaDescription: metaDescription.trim(),
    focusKeywords: focusKeywords.trim(),
    secondaryKeywords: secondaryKeywords.trim(),
    entityType:
      (selectedRoute?.entityType as SeoOnPagePayload['entityType']) || 'page',
    entitySlug: entitySlug.trim(),
    canonicalUrl: canonicalUrl.trim(),
    noindex,
    ogType: ogType.trim() || 'website',
    ogTitle: ogTitle.trim(),
    ogDescription: ogDescription.trim(),
    ogImageUrl: ogImageUrl.trim(),
    twitterCard: twitterCard.trim() || 'summary_large_image',
    twitterTitle: twitterTitle.trim(),
    twitterDescription: twitterDescription.trim(),
    twitterImageUrl: twitterImageUrl.trim(),
    schemaJsonLd: schemaJsonLd.trim(),
    imageAltText: imageAltText.trim(),
    h1Heading: h1Heading.trim(),
    h2HeadingsJson: JSON.stringify(h2Headings.map((h) => h.trim()).filter(Boolean)),
    internalLinksJson: JSON.stringify(
      internalLinks.filter((l) => l.anchor.trim() && l.url.trim())
    ),
    breadcrumbsJson: JSON.stringify(
      breadcrumbs.filter((b) => b.name.trim() && b.url.trim())
    ),
    hreflangJson: JSON.stringify(
      hreflangTags.filter((h) => h.lang.trim() && h.url.trim())
    ),
    ga4MeasurementId: ga4MeasurementId.trim(),
  });

  const jsonLdError = useMemo(() => {
    if (!schemaJsonLd.trim()) return '';
    try {
      JSON.parse(schemaJsonLd);
      return '';
    } catch (err: unknown) {
      return err instanceof Error ? err.message : 'Invalid JSON syntax';
    }
  }, [schemaJsonLd]);

  // Live On-Page alerts computed over the active draft + all other routes
  const liveAllAlerts = useMemo<SeoOnPageAlert[]>(() => {
    if (!selectedRoute) return evaluateOnPageAlerts(settings, { useDraftIfPresent: true });
    const currentDraft = buildCurrentPayload();
    const patchedSettings = settings.map((s) =>
      s.id === selectedRoute.id
        ? {
            ...s,
            draftPayloadJson: JSON.stringify(currentDraft),
          }
        : s
    );
    return evaluateOnPageAlerts(patchedSettings, { useDraftIfPresent: true });
  }, [
    settings,
    selectedRoute,
    metaTitle,
    metaDescription,
    canonicalUrl,
    h1Heading,
    imageAltText,
    schemaJsonLd,
  ]);

  const activeRouteAlerts = useMemo(
    () =>
      selectedRoute
        ? liveAllAlerts.filter((a) => a.seoId === selectedRoute.id)
        : [],
    [liveAllAlerts, selectedRoute]
  );

  const revisions = useMemo(
    () => parseRevisionHistory(selectedRoute?.revisionHistoryJson),
    [selectedRoute?.revisionHistoryJson]
  );

  const hasPersistedDraft = Boolean(
    selectedRoute?.status === 'draft' && selectedRoute?.draftPayloadJson
  );

  const markDirty = () => {
    if (!hasUnsavedEdits) setHasUnsavedEdits(true);
  };

  const handleSaveDraft = async (): Promise<boolean> => {
    if (!selectedRoute || !canEdit) return false;
    if (jsonLdError) {
      onError(`Schema JSON-LD syntax error: ${jsonLdError}`);
      return false;
    }
    setSavingDraft(true);
    onError('');
    onStatus('');
    try {
      const payload = buildCurrentPayload();
      const res = await authFetch(`/api/admin/seo/${selectedRoute.id}/draft`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to save draft.');
      setHasUnsavedEdits(false);
      onStatus(
        `Saved SEO Draft for "${selectedRoute.routePath}". Live public HTML remains unchanged until published.`
      );
      await onDataReload();
      return true;
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to save SEO draft.');
      return false;
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublishLive = async () => {
    if (!selectedRoute || !canEdit) return;
    if (jsonLdError) {
      onError(`Schema JSON-LD syntax error: ${jsonLdError}`);
      return;
    }
    setPublishing(true);
    onError('');
    onStatus('');
    try {
      const payload = buildCurrentPayload();
      const res = await authFetch(`/api/admin/seo/${selectedRoute.id}/publish`, {
        method: 'POST',
        body: JSON.stringify({ payload }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to publish SEO configuration.');
      setHasUnsavedEdits(false);
      onStatus(
        `Published "${selectedRoute.routePath}" to live public SSR HTML & search metadata.`
      );
      await Promise.all([onDataReload(), onPublishBroadcast()]);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setPublishing(false);
    }
  };

  const handleRollback = async () => {
    if (!selectedRoute || !canEdit) return;
    setRollingBack(true);
    onError('');
    onStatus('');
    try {
      const versionNum = selectedRollbackVersion
        ? Number(selectedRollbackVersion)
        : undefined;
      const res = await authFetch(`/api/admin/seo/${selectedRoute.id}/rollback`, {
        method: 'POST',
        body: JSON.stringify(
          versionNum !== undefined ? { revisionVersion: versionNum } : {}
        ),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Rollback failed.');
      setHasUnsavedEdits(false);
      onStatus(`Rolled back "${selectedRoute.routePath}" to previous published revision.`);
      await Promise.all([onDataReload(), onPublishBroadcast()]);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setRollingBack(false);
    }
  };

  const handleOpenPreview = async (mode: 'draft' | 'published' = 'draft') => {
    if (!selectedRoute) return;
    setPreviewMode(mode);
    setPreviewOpen(true);
    setPreviewLoading(true);
    try {
      if (mode === 'draft' && canEdit && hasUnsavedEdits && !jsonLdError) {
        const payload = buildCurrentPayload();
        await authFetch(`/api/admin/seo/${selectedRoute.id}/draft`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setHasUnsavedEdits(false);
      }
      const res = await authFetch(
        `/api/admin/seo/${selectedRoute.id}/preview-html?mode=${mode}`
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to render SSR preview.');
      setPreviewData(body);
      if (mode === 'draft' && hasUnsavedEdits) {
        await onDataReload();
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Preview render failed.');
      setPreviewOpen(false);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSelectCatalogEntity = async (item: SeoEntityCatalogItem) => {
    if (item.hasSeoRecord && item.seoId) {
      onSelectRouteId(item.seoId);
      return;
    }
    if (!canEdit) {
      onError(`No SEO record initialized yet for "${item.routePath}".`);
      return;
    }
    setInitializingEntity(true);
    onError('');
    try {
      const origin =
        typeof window !== 'undefined'
          ? window.location.origin
          : 'https://marassibrickegypt.com';
      const res = await authFetch('/api/admin/seo/routes', {
        method: 'POST',
        body: JSON.stringify({
          routePath: item.routePath,
          entityType: item.entityType,
          entitySlug: item.entitySlug,
          metaTitle: `${item.label.split(' (')[0]} | شركة مراسي للطوب الإسمنتي`,
          metaDescription:
            'منتجات ومشاريع شركة مراسي للطوب الإسمنتي الآلي بالمنطقة الصناعية بمدينة الصف.',
          canonicalUrl: `${origin}${item.routePath}`,
          h1Heading: item.label.split(' (')[0],
          imageAltText: item.label.split(' (')[0],
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to initialize SEO entity.');
      await onDataReload();
      if (body.id) onSelectRouteId(body.id);
      onStatus(`Initialized On-Page SEO record for "${item.routePath}".`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Initialization failed.');
    } finally {
      setInitializingEntity(false);
    }
  };

  const handleCreateCustomEntity = async () => {
    const cleanSlug = slugifyText(newEntitySlug || newEntityTitle, '');
    if (!cleanSlug) {
      onError('Please enter a valid URL slug.');
      return;
    }
    const routePath =
      newEntityType === 'article' ? `/articles/${cleanSlug}` : `/${cleanSlug}`;
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'https://marassibrickegypt.com';

    setCreatingEntity(true);
    onError('');
    try {
      const res = await authFetch('/api/admin/seo/routes', {
        method: 'POST',
        body: JSON.stringify({
          routePath,
          entityType: newEntityType,
          entitySlug: cleanSlug,
          metaTitle: newEntityTitle.trim()
            ? `${newEntityTitle.trim()} | شركة مراسي`
            : `مراسي | ${cleanSlug}`,
          metaDescription:
            'مواصفات وأدلة تصنيع الطوب الإسمنتي الآلي والبلوك الخرساني من شركة مراسي.',
          canonicalUrl: `${origin}${routePath}`,
          h1Heading: newEntityTitle.trim() || cleanSlug,
          imageAltText: newEntityTitle.trim() || cleanSlug,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to create SEO route.');
      setNewEntityOpen(false);
      setNewEntitySlug('');
      setNewEntityTitle('');
      await onDataReload();
      if (body.id) onSelectRouteId(body.id);
      onStatus(`Created ${newEntityType} SEO page "${routePath}".`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to create route.');
    } finally {
      setCreatingEntity(false);
    }
  };

  const previewOrigin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://marassibrickegypt.com';

  const previewAbsImage = useMemo(() => {
    const img = (ogImageUrl || '/images/hero-brick-factory.jpg').trim();
    if (/^https?:\/\//i.test(img)) return img;
    return `${previewOrigin}${img.startsWith('/') ? '' : '/'}${img}`;
  }, [ogImageUrl, previewOrigin]);

  const eightCheckMatrix = useMemo(() => {
    const alertTypes = new Set(activeRouteAlerts.map((a) => a.type));
    const checks: Array<{ label: SeoOnPageAlert['type']; ok: boolean }> = [
      { label: 'Missing Title', ok: !alertTypes.has('Missing Title') },
      { label: 'Missing Description', ok: !alertTypes.has('Missing Description') },
      { label: 'Duplicate Title', ok: !alertTypes.has('Duplicate Title') },
      { label: 'Duplicate Description', ok: !alertTypes.has('Duplicate Description') },
      { label: 'Missing H1', ok: !alertTypes.has('Missing H1') },
      { label: 'Invalid Canonical', ok: !alertTypes.has('Invalid Canonical') },
      { label: 'Missing Alt Text', ok: !alertTypes.has('Missing Alt Text') },
      { label: 'Missing Schema', ok: !alertTypes.has('Missing Schema') },
    ];
    return checks;
  }, [activeRouteAlerts]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT SIDEBAR: Grouped Entity Switcher (Pages, Products, Projects, Articles) */}
      <div className="lg:col-span-3 bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Site Entities ({entityCatalog.length})
          </h2>
          {canEdit && (
            <button
              type="button"
              onClick={() => setNewEntityOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#0F2942] text-white rounded cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>New Article/Page</span>
            </button>
          )}
        </div>

        {newEntityOpen && canEdit && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
            <div className="flex gap-1.5">
              {(['article', 'page'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setNewEntityType(t)}
                  className={`flex-1 py-1 text-[11px] font-medium rounded border cursor-pointer ${
                    newEntityType === t
                      ? 'bg-[#0F2942] text-white border-[#0F2942]'
                      : 'bg-white text-slate-600 border-slate-300'
                  }`}
                >
                  {t === 'article' ? 'Article (/articles/...)' : 'Custom Page (/...)'}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={newEntityTitle}
              onChange={(e) => setNewEntityTitle(e.target.value)}
              placeholder="Page/Article Title (e.g. دليل مقاسات الطوب)"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              value={newEntitySlug}
              onChange={(e) => setNewEntitySlug(e.target.value)}
              placeholder="url-slug (e.g. cement-brick-sizes)"
              dir="ltr"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setNewEntityOpen(false)}
                className="px-2 py-1 text-[11px] text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingEntity}
                onClick={handleCreateCustomEntity}
                className="px-2.5 py-1 text-[11px] font-medium bg-[#0F2942] text-white rounded cursor-pointer disabled:opacity-50"
              >
                {creatingEntity ? 'Creating...' : 'Create'}
              </button>
            </div>
          </div>
        )}

        {/* Group Filter Pills */}
        <div className="flex flex-wrap gap-1">
          {(['all', 'page', 'product', 'project', 'article'] as const).map((grp) => (
            <button
              key={grp}
              type="button"
              onClick={() => setCatalogGroupFilter(grp)}
              className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                catalogGroupFilter === grp
                  ? 'bg-[#0F2942] text-white border-[#0F2942]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {grp === 'all'
                ? 'All'
                : grp === 'page'
                  ? 'Pages'
                  : grp === 'product'
                    ? 'Products'
                    : grp === 'project'
                      ? 'Projects'
                      : 'Articles'}
            </button>
          ))}
        </div>

        {/* Grouped Route List */}
        <div className="space-y-3 max-h-[540px] overflow-y-auto pe-1">
          {ENTITY_GROUPS.filter(
            (g) => catalogGroupFilter === 'all' || catalogGroupFilter === g.type
          ).map((group) => {
            const items = entityCatalog.filter((item) => item.entityType === group.type);
            if (items.length === 0) return null;
            return (
              <div key={group.type} className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1 pt-1">
                  {group.label} ({items.length})
                </div>
                {items.map((item) => {
                  const settingRow = item.seoId
                    ? settings.find((s) => s.id === item.seoId)
                    : undefined;
                  const isSelected = Boolean(
                    selectedRoute && item.seoId === selectedRoute.id
                  );
                  const routeAlertCount = settingRow
                    ? liveAllAlerts.filter((a) => a.seoId === settingRow.id).length
                    : 0;
                  const isDraft = settingRow?.status === 'draft';

                  return (
                    <button
                      key={item.routePath}
                      type="button"
                      disabled={initializingEntity}
                      onClick={() => handleSelectCatalogEntity(item)}
                      className={`w-full text-left px-2.5 py-2 rounded-md text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#0F2942] text-white font-medium'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">{item.label}</div>
                        <div
                          dir="ltr"
                          className={`text-[10px] font-mono truncate ${
                            isSelected ? 'text-white/70' : 'text-slate-400'
                          }`}
                        >
                          {item.routePath}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!item.hasSeoRecord && (
                          <span className="px-1.5 py-0.5 text-[10px] rounded bg-slate-200 text-slate-700">
                            Init
                          </span>
                        )}
                        {isDraft && (
                          <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-100 text-amber-800">
                            Draft
                          </span>
                        )}
                        {settingRow?.noindex && (
                          <span className="px-1.5 py-0.5 text-[10px] rounded bg-slate-200 text-slate-700">
                            noindex
                          </span>
                        )}
                        {routeAlertCount > 0 && (
                          <span
                            className={`px-1.5 py-0.5 text-[10px] rounded font-semibold ${
                              isSelected
                                ? 'bg-rose-500 text-white'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {routeAlertCount}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Site-wide Alerts Summary Box */}
        <div className="pt-3 border-t border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              Site-Wide On-Page Alerts
            </span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-semibold rounded ${
                liveAllAlerts.length === 0
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              {liveAllAlerts.length}
            </span>
          </div>
          {liveAllAlerts.length === 0 ? (
            <div className="text-[11px] text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>All configured routes pass 8-point checks.</span>
            </div>
          ) : (
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {liveAllAlerts.slice(0, 12).map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => alert.seoId && onSelectRouteId(alert.seoId)}
                  className="w-full text-left p-1.5 rounded bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] flex items-start gap-1.5 cursor-pointer"
                >
                  {alert.severity === 'error' ? (
                    <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-800">{alert.type}</span>{' '}
                    <span className="font-mono text-[10px] text-slate-500">
                      ({alert.routePath})
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* CENTER WORKBENCH: Workflow Bar + 15-Field On-Page Editor + Alerts */}
      {selectedRoute && (
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          {/* Header & Publish Workflow Controls */}
          <div className="space-y-3 pb-3 border-b border-slate-200">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {selectedRoute.entityType || 'page'}
                  </span>
                  {hasUnsavedEdits ? (
                    <span className="px-2 py-0.5 text-[10px] font-medium bg-amber-100 text-amber-800 rounded">
                      Unsaved Edits
                    </span>
                  ) : hasPersistedDraft ? (
                    <span className="px-2 py-0.5 text-[10px] font-medium bg-indigo-50 text-indigo-700 rounded">
                      Draft Pending Publish
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 rounded">
                      Published Live
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold font-mono text-[#0F2942] mt-0.5">
                  {selectedRoute.routePath}
                </div>
                {selectedRoute.publishedAt && (
                  <div className="text-[11px] text-slate-400">
                    Last published {formatDateTimeShort(selectedRoute.publishedAt)}
                    {selectedRoute.publishedBy ? ` by ${selectedRoute.publishedBy}` : ''}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onOpenAiOptimizer(selectedRoute, buildCurrentPayload())}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-[#C59B27]/15 text-[#8A690E] border border-[#C59B27]/40 hover:bg-[#C59B27]/25 rounded-md cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Gemini AI</span>
                  </button>
                )}
                {canEdit &&
                  selectedRoute.routePath !== '/' &&
                  selectedRoute.routePath !== '/about' && (
                    <button
                      type="button"
                      onClick={() => onRequestDeleteRoute(selectedRoute)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Delete SEO route configuration"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
              </div>
            </div>

            {/* Preview -> Save Draft -> Publish -> Rollback Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOpenPreview('draft')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview SSR HTML</span>
                </button>

                {canEdit && (
                  <>
                    <button
                      type="button"
                      disabled={savingDraft || Boolean(jsonLdError)}
                      onClick={handleSaveDraft}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-800 rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingDraft ? 'Saving...' : 'Save Draft'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={publishing || Boolean(jsonLdError)}
                      onClick={handlePublishLive}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{publishing ? 'Publishing...' : 'Publish Live'}</span>
                    </button>
                  </>
                )}
              </div>

              {canEdit && (selectedRoute.previousPublishedJson || revisions.length > 0) && (
                <div className="flex items-center gap-1.5">
                  {revisions.length > 0 && (
                    <select
                      value={selectedRollbackVersion}
                      onChange={(e) => setSelectedRollbackVersion(e.target.value)}
                      className="px-2 py-1 text-[11px] bg-white border border-slate-300 rounded"
                    >
                      <option value="">Latest Previous Rev</option>
                      {revisions.map((r) => (
                        <option key={r.version} value={String(r.version)}>
                          v{r.version} ({r.action}) · {formatDateTimeShort(r.savedAt)}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={rollingBack}
                    onClick={handleRollback}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-md cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{rollingBack ? 'Restoring...' : 'Rollback'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Active Route 8-Point Alert Bar */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
            <div className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
              On-Page Diagnostics (8 Automated Checks)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {eightCheckMatrix.map((chk) => (
                <div
                  key={chk.label}
                  className={`px-2 py-1 rounded text-[11px] flex items-center gap-1 border ${
                    chk.ok
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800 font-medium'
                  }`}
                >
                  {chk.ok ? (
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                  ) : (
                    <XCircle className="w-3 h-3 shrink-0" />
                  )}
                  <span className="truncate">{chk.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 4 Organized Section Sub-Tabs for 15 On-Page Fields */}
          <div className="flex items-center gap-1 border-b border-slate-200">
            {[
              { id: 'core' as const, label: 'Search Meta & URL' },
              { id: 'headings' as const, label: 'H1/H2 & Links' },
              { id: 'social' as const, label: 'OG & Twitter' },
              { id: 'schema' as const, label: 'Schema & hreflang' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSubTab(st.id)}
                className={`px-3 py-2 text-xs font-medium border-b-2 cursor-pointer ${
                  subTab === st.id
                    ? 'border-[#0F2942] text-[#0F2942] font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* SUBTAB 1: SEARCH META & SLUG / CANONICAL / NOINDEX / ALT */}
          {subTab === 'core' && (
            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-slate-700">Meta Title</label>
                  <span
                    className={`tabular-nums text-[11px] font-medium ${
                      metaTitle.length >= 30 && metaTitle.length <= 65
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {metaTitle.length} / 65 chars
                  </span>
                </div>
                <input
                  type="text"
                  value={metaTitle}
                  onChange={(e) => {
                    setMetaTitle(e.target.value);
                    markDirty();
                  }}
                  disabled={!canEdit}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:border-[#0F2942] outline-none"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-slate-700">Meta Description</label>
                  <span
                    className={`tabular-nums text-[11px] font-medium ${
                      metaDescription.length >= 120 && metaDescription.length <= 165
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {metaDescription.length} / 165 chars
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={metaDescription}
                  onChange={(e) => {
                    setMetaDescription(e.target.value);
                    markDirty();
                  }}
                  disabled={!canEdit}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:border-[#0F2942] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Focus Keyword
                  </label>
                  <input
                    type="text"
                    value={focusKeywords}
                    onChange={(e) => {
                      setFocusKeywords(e.target.value);
                      markDirty();
                    }}
                    disabled={!canEdit}
                    placeholder="مصنع طوب إسمنتي"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Secondary Keywords (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={secondaryKeywords}
                    onChange={(e) => {
                      setSecondaryKeywords(e.target.value);
                      markDirty();
                    }}
                    disabled={!canEdit}
                    placeholder="طوب خرساني, توريد طوب"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Slug
                  </label>
                  <input
                    type="text"
                    value={entitySlug}
                    onChange={(e) => {
                      setEntitySlug(e.target.value);
                      markDirty();
                    }}
                    disabled={!canEdit}
                    dir="ltr"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    GA4 Measurement ID
                  </label>
                  <input
                    type="text"
                    value={ga4MeasurementId}
                    onChange={(e) => {
                      setGa4MeasurementId(e.target.value);
                      markDirty();
                    }}
                    disabled={!canEdit}
                    placeholder="G-L7QY655X25"
                    dir="ltr"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Canonical URL
                </label>
                <input
                  type="text"
                  value={canonicalUrl}
                  onChange={(e) => {
                    setCanonicalUrl(e.target.value);
                    markDirty();
                  }}
                  disabled={!canEdit}
                  dir="ltr"
                  placeholder="https://marassibrickegypt.com/"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Primary Image Alt Text
                </label>
                <input
                  type="text"
                  value={imageAltText}
                  onChange={(e) => {
                    setImageAltText(e.target.value);
                    markDirty();
                  }}
                  disabled={!canEdit}
                  placeholder="مصنع مراسي للطوب الإسمنتي الآلي - المنطقة الصناعية بالصف"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>

              <div className="pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noindex}
                    onChange={(e) => {
                      setNoindex(e.target.checked);
                      markDirty();
                    }}
                    disabled={!canEdit}
                    className="rounded border-slate-300"
                  />
                  <span>Noindex / Nofollow (Exclude from search indexing &amp; sitemap)</span>
                </label>
              </div>
            </div>
          )}

          {/* SUBTAB 2: H1 / H2 / INTERNAL LINKS / BREADCRUMBS */}
          {subTab === 'headings' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Primary H1 Heading
                </label>
                <input
                  type="text"
                  value={h1Heading}
                  onChange={(e) => {
                    setH1Heading(e.target.value);
                    markDirty();
                  }}
                  disabled={!canEdit}
                  placeholder="مصنع مراسي للطوب الإسمنتي الآلي والبلوك الخرساني"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>

              {/* H2 Headings List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    H2 Section Headings ({h2Headings.length})
                  </label>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setH2Headings((prev) => [...prev, '']);
                        markDirty();
                      }}
                      className="text-[11px] text-[#0F2942] font-medium hover:underline cursor-pointer"
                    >
                      + Add H2
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {h2Headings.length === 0 ? (
                    <div className="text-[11px] text-slate-400">
                      No H2 headings configured.
                    </div>
                  ) : (
                    h2Headings.map((h2, idx) => (
                      <div key={idx} className="flex gap-1.5">
                        <input
                          type="text"
                          value={h2}
                          onChange={(e) => {
                            const val = e.target.value;
                            setH2Headings((prev) =>
                              prev.map((item, i) => (i === idx ? val : item))
                            );
                            markDirty();
                          }}
                          disabled={!canEdit}
                          placeholder={`H2 Heading #${idx + 1}`}
                          className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                        />
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setH2Headings((prev) => prev.filter((_, i) => i !== idx));
                              markDirty();
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Internal Links Builder */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-[#0F2942]" />
                    <span>Internal Links ({internalLinks.length})</span>
                  </label>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setInternalLinks((prev) => [...prev, { anchor: '', url: '/' }]);
                        markDirty();
                      }}
                      className="text-[11px] text-[#0F2942] font-medium hover:underline cursor-pointer"
                    >
                      + Add Internal Link
                    </button>
                  )}
                </div>
                {internalLinks.map((lnk, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      value={lnk.anchor}
                      onChange={(e) => {
                        const anchor = e.target.value;
                        setInternalLinks((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, anchor } : item))
                        );
                        markDirty();
                      }}
                      disabled={!canEdit}
                      placeholder="Anchor text"
                      className="col-span-5 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                    />
                    <input
                      type="text"
                      value={lnk.url}
                      onChange={(e) => {
                        const url = e.target.value;
                        setInternalLinks((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, url } : item))
                        );
                        markDirty();
                      }}
                      disabled={!canEdit}
                      dir="ltr"
                      placeholder="/products/solid-standard"
                      className="col-span-6 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
                    />
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setInternalLinks((prev) => prev.filter((_, i) => i !== idx));
                          markDirty();
                        }}
                        className="col-span-1 p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Breadcrumbs Builder */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Breadcrumbs ({breadcrumbs.length})
                  </label>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setBreadcrumbs((prev) => [
                          ...prev,
                          { name: 'الرئيسية', url: '/' },
                        ]);
                        markDirty();
                      }}
                      className="text-[11px] text-[#0F2942] font-medium hover:underline cursor-pointer"
                    >
                      + Add Crumb
                    </button>
                  )}
                </div>
                {breadcrumbs.map((crumb, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      value={crumb.name}
                      onChange={(e) => {
                        const name = e.target.value;
                        setBreadcrumbs((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, name } : item))
                        );
                        markDirty();
                      }}
                      disabled={!canEdit}
                      placeholder="Crumb Label"
                      className="col-span-5 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                    />
                    <input
                      type="text"
                      value={crumb.url}
                      onChange={(e) => {
                        const url = e.target.value;
                        setBreadcrumbs((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, url } : item))
                        );
                        markDirty();
                      }}
                      disabled={!canEdit}
                      dir="ltr"
                      placeholder="/products/..."
                      className="col-span-6 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
                    />
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setBreadcrumbs((prev) => prev.filter((_, i) => i !== idx));
                          markDirty();
                        }}
                        className="col-span-1 p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SUBTAB 3: OPEN GRAPH & TWITTER CARDS */}
          {subTab === 'social' && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">OpenGraph</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600">
                      og:type
                    </label>
                    <select
                      value={ogType}
                      onChange={(e) => {
                        setOgType(e.target.value);
                        markDirty();
                      }}
                      disabled={!canEdit}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                    >
                      <option value="website">website</option>
                      <option value="product">product</option>
                      <option value="article">article</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600">
                      og:image URL
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={ogImageUrl}
                        onChange={(e) => {
                          setOgImageUrl(e.target.value);
                          markDirty();
                        }}
                        disabled={!canEdit}
                        dir="ltr"
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
                      />
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setMediaTarget('og')}
                          className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                          title="Choose from Media Library"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <input
                  type="text"
                  value={ogTitle}
                  onChange={(e) => {
                    setOgTitle(e.target.value);
                    markDirty();
                  }}
                  disabled={!canEdit}
                  placeholder="og:title (falls back to Meta Title if empty)"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
                <textarea
                  rows={2}
                  value={ogDescription}
                  onChange={(e) => {
                    setOgDescription(e.target.value);
                    markDirty();
                  }}
                  disabled={!canEdit}
                  placeholder="og:description (falls back to Meta Description if empty)"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">Twitter Cards</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600">
                      twitter:card
                    </label>
                    <select
                      value={twitterCard}
                      onChange={(e) => {
                        setTwitterCard(e.target.value);
                        markDirty();
                      }}
                      disabled={!canEdit}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                    >
                      <option value="summary_large_image">summary_large_image</option>
                      <option value="summary">summary</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600">
                      twitter:image URL
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={twitterImageUrl}
                        onChange={(e) => {
                          setTwitterImageUrl(e.target.value);
                          markDirty();
                        }}
                        disabled={!canEdit}
                        dir="ltr"
                        placeholder="Defaults to OG image"
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
                      />
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setMediaTarget('twitter')}
                          className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <input
                  type="text"
                  value={twitterTitle}
                  onChange={(e) => {
                    setTwitterTitle(e.target.value);
                    markDirty();
                  }}
                  disabled={!canEdit}
                  placeholder="twitter:title (falls back to OG/Meta Title)"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
                <textarea
                  rows={2}
                  value={twitterDescription}
                  onChange={(e) => {
                    setTwitterDescription(e.target.value);
                    markDirty();
                  }}
                  disabled={!canEdit}
                  placeholder="twitter:description (falls back to OG/Meta Description)"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
              </div>
            </div>
          )}

          {/* SUBTAB 4: SCHEMA JSON-LD & HREFLANG */}
          {subTab === 'schema' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-slate-700 flex items-center gap-1.5">
                    <FileCode2 className="w-3.5 h-3.5 text-[#0F2942]" />
                    <span>Schema.org JSON-LD</span>
                  </label>
                  {schemaJsonLd.trim() && (
                    <span
                      className={`text-[11px] font-medium ${
                        jsonLdError ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {jsonLdError ? `Invalid JSON: ${jsonLdError}` : 'Valid JSON-LD'}
                    </span>
                  )}
                </div>
                <textarea
                  rows={8}
                  value={schemaJsonLd}
                  onChange={(e) => {
                    setSchemaJsonLd(e.target.value);
                    markDirty();
                  }}
                  disabled={!canEdit}
                  dir="ltr"
                  className="w-full px-3 py-2 text-[11px] font-mono bg-slate-50 border border-slate-300 rounded-md focus:border-[#0F2942] outline-none"
                />
              </div>

              {/* hreflang Builder */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    hreflang Alternate Links ({hreflangTags.length})
                  </label>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setHreflangTags((prev) => [
                          ...prev,
                          {
                            lang: 'ar-EG',
                            url: `${previewOrigin}${selectedRoute.routePath}`,
                          },
                        ]);
                        markDirty();
                      }}
                      className="text-[11px] text-[#0F2942] font-medium hover:underline cursor-pointer"
                    >
                      + Add hreflang
                    </button>
                  )}
                </div>
                {hreflangTags.map((tag, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      value={tag.lang}
                      onChange={(e) => {
                        const lang = e.target.value;
                        setHreflangTags((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, lang } : item))
                        );
                        markDirty();
                      }}
                      disabled={!canEdit}
                      dir="ltr"
                      placeholder="ar-EG / en-US / x-default"
                      className="col-span-4 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
                    />
                    <input
                      type="text"
                      value={tag.url}
                      onChange={(e) => {
                        const url = e.target.value;
                        setHreflangTags((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, url } : item))
                        );
                        markDirty();
                      }}
                      disabled={!canEdit}
                      dir="ltr"
                      placeholder="https://marassibrickegypt.com/..."
                      className="col-span-7 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
                    />
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setHreflangTags((prev) => prev.filter((_, i) => i !== idx));
                          markDirty();
                        }}
                        className="col-span-1 p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* RIGHT COLUMN: Live Google Search Snippet + Social OpenGraph Card */}
      <div className="lg:col-span-4 space-y-5">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Google Search Snippet Preview
            </h3>
            <Globe className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="p-4 bg-white border border-slate-200 rounded-md space-y-1.5">
            <div className="text-[11px] text-slate-600 truncate font-mono">
              {canonicalUrl || `${previewOrigin}${selectedRoute?.routePath || '/'}`}
            </div>
            <div className="text-base font-medium text-[#1a0dab] leading-snug line-clamp-2">
              {metaTitle || 'Marassi Brick Egypt'}
            </div>
            <div className="text-xs text-[#4d5156] leading-relaxed line-clamp-3">
              {metaDescription ||
                'Add a compelling meta description between 120 and 160 characters.'}
            </div>
            {focusKeywords && (
              <div className="pt-2 flex flex-wrap gap-1">
                {focusKeywords
                  .split(/[,،]+/)
                  .map((k) => k.trim())
                  .filter(Boolean)
                  .slice(0, 3)
                  .map((kw) => {
                    const matched =
                      metaTitle.toLowerCase().includes(kw.toLowerCase()) ||
                      metaDescription.toLowerCase().includes(kw.toLowerCase());
                    return (
                      <span
                        key={kw}
                        className={`px-1.5 py-0.5 text-[10px] rounded ${
                          matched
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {kw} {matched ? '✓' : '· not in snippet'}
                      </span>
                    );
                  })}
              </div>
            )}
          </div>
          {selectedRoute && !selectedRoute.routePath.includes('#') && (
            <div className="flex justify-end">
              <a
                href={selectedRoute.routePath}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F2942] hover:underline"
              >
                <span>Open Live Public URL</span>
                <ArrowUpRight className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Social OpenGraph / Twitter Card
          </h3>
          <div className="border border-slate-200 rounded-md overflow-hidden bg-slate-50">
            <div className="aspect-[16/9] bg-slate-200 overflow-hidden">
              <img
                src={previewAbsImage}
                alt={imageAltText || 'OG Preview'}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-3 space-y-1 bg-white">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                marassibrickegypt.com · {ogType || 'website'}
              </div>
              <div className="text-xs font-semibold text-slate-900 line-clamp-2">
                {ogTitle || metaTitle || 'Marassi Brick'}
              </div>
              <div className="text-[11px] text-slate-500 line-clamp-2">
                {ogDescription || metaDescription}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SSR HTML Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-lg shadow-xl flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-[#0F2942]" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Public Crawler SSR HTML Preview ({selectedRoute?.routePath})
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex border border-slate-300 rounded overflow-hidden text-[11px]">
                  <button
                    type="button"
                    onClick={() => handleOpenPreview('draft')}
                    className={`px-2.5 py-1 cursor-pointer ${
                      previewMode === 'draft'
                        ? 'bg-[#0F2942] text-white'
                        : 'bg-white text-slate-700'
                    }`}
                  >
                    Draft Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPreview('published')}
                    className={`px-2.5 py-1 cursor-pointer ${
                      previewMode === 'published'
                        ? 'bg-[#0F2942] text-white'
                        : 'bg-white text-slate-700'
                    }`}
                  >
                    Live Published
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
              {previewLoading ? (
                <div className="py-12 text-center text-slate-500">
                  Rendering server-side HTML output...
                </div>
              ) : previewData ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                    <div>
                      <span className="text-slate-400">Title: </span>
                      <span className="font-semibold text-slate-900">
                        {previewData.resolved.title}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Robots: </span>
                      <span className="font-mono text-slate-800">
                        {previewData.resolved.robotsContent}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400">Canonical: </span>
                      <span className="font-mono text-slate-800">
                        {previewData.resolved.canonicalUrl}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">SSR H1: </span>
                      <span className="font-medium text-slate-900">
                        {previewData.resolved.h1Heading || '(title fallback)'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Counts: </span>
                      <span className="text-slate-700">
                        {previewData.resolved.h2Headings.length} H2 ·{' '}
                        {previewData.resolved.breadcrumbs.length} crumbs ·{' '}
                        {previewData.resolved.internalLinks.length} links ·{' '}
                        {previewData.resolved.hreflangTags.length} hreflang
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold uppercase text-slate-500 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      <span>Exact HTML Returned to Search Crawlers</span>
                    </div>
                    <pre
                      dir="ltr"
                      className="p-3 bg-slate-900 text-slate-100 rounded-md text-[11px] font-mono overflow-x-auto max-h-80"
                    >
                      {previewData.html}
                    </pre>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Media Picker for OG / Twitter Images */}
      <MediaPickerModal
        open={Boolean(mediaTarget)}
        defaultFolder="Banners"
        authFetch={authFetch}
        onSelect={(url) => {
          if (mediaTarget === 'og') setOgImageUrl(url);
          if (mediaTarget === 'twitter') setTwitterImageUrl(url);
          markDirty();
          setMediaTarget(null);
        }}
        onClose={() => setMediaTarget(null)}
      />
    </div>
  );
}
