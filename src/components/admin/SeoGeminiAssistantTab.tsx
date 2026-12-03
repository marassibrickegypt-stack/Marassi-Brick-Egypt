import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Globe,
  Layers,
  Link2,
  ListChecks,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  DbSeoAiItem,
  GeminiArticleDraft,
  GeminiPageContextSummary,
  GeminiSeoRecommendationPayload,
  GeminiSeoToolMode,
  SeoEntityCatalogItem,
} from '../../types/marassi';
import { formatDateTimeShort, type AuthFetchFn } from './AdminUi';

interface SeoGeminiAssistantTabProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  entityCatalog: SeoEntityCatalogItem[];
  onDataReload: () => Promise<void>;
  onStageToPageStudio?: (payload: {
    routePath: string;
    metaTitle?: string;
    metaDescription?: string;
    focusKeywords?: string;
    secondaryKeywords?: string;
    h1Heading?: string;
    h2Headings?: string[];
    schemaJsonLd?: string;
  }) => void;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const TOOL_MODES: Array<{
  id: GeminiSeoToolMode;
  label: string;
  arLabel: string;
  group: 'workflows' | 'tools';
}> = [
  {
    id: 'page_optimization',
    label: 'Page SEO Optimizer',
    arLabel: 'تحسين صفحة كاملة',
    group: 'workflows',
  },
  {
    id: 'article_writer',
    label: 'SEO Article Writer',
    arLabel: 'كاتب المقالات المتخصص',
    group: 'workflows',
  },
  {
    id: 'keyword_suggestions',
    label: '1. Keyword Suggestions',
    arLabel: 'اقتراح الكلمات المفتاحية',
    group: 'tools',
  },
  {
    id: 'keyword_clustering',
    label: '2. Keyword Clustering',
    arLabel: 'تجميع الكلمات المفتاحية',
    group: 'tools',
  },
  {
    id: 'content_brief',
    label: '3. Content Brief Generator',
    arLabel: 'موجز المحتوى',
    group: 'tools',
  },
  {
    id: 'seo_title',
    label: '4. SEO Title Generator',
    arLabel: 'توليد عناوين السيو',
    group: 'tools',
  },
  {
    id: 'meta_description',
    label: '5. Meta Description Generator',
    arLabel: 'توليد وصف الميتا',
    group: 'tools',
  },
  {
    id: 'content_optimization',
    label: '6. Content Optimization',
    arLabel: 'تحسين المحتوى الحالي',
    group: 'tools',
  },
  {
    id: 'internal_links',
    label: '7. Internal Link Suggestions',
    arLabel: 'الروابط الداخلية',
    group: 'tools',
  },
  {
    id: 'faq_suggestions',
    label: '8. FAQ Suggestions',
    arLabel: 'الأسئلة الشائعة',
    group: 'tools',
  },
  {
    id: 'competitor_gap',
    label: '9. Competitor Content Gap',
    arLabel: 'فجوة محتوى المنافسين',
    group: 'tools',
  },
  {
    id: 'arabic_optimization',
    label: '10. Arabic Content Optimization',
    arLabel: 'تحسين المحتوى العربي',
    group: 'tools',
  },
  {
    id: 'english_optimization',
    label: '11. English Content Optimization',
    arLabel: 'تحسين المحتوى الإنجليزي',
    group: 'tools',
  },
  {
    id: 'monthly_calendar',
    label: '12. Monthly Content Calendar',
    arLabel: 'خطة المحتوى الشهرية',
    group: 'tools',
  },
];

function emptyRecommendation(): GeminiSeoRecommendationPayload {
  return {
    summary: '',
    strategyRationale: '',
    guardrailConfirmations: [],
    issuesFound: [],
    optimizationPlan: [],
    proposedSeoTitle: '',
    titleAlternatives: [],
    proposedMetaDescription: '',
    descriptionAlternatives: [],
    proposedH1: '',
    proposedH2s: [],
    focusKeywords: [],
    secondaryKeywords: [],
    arabicContentSection: '',
    englishContentSection: '',
    contentBriefSummary: '',
    keywordSuggestions: [],
    keywordClusters: [],
    internalLinks: [],
    faqs: [],
    competitorGapInsights: [],
    articleDraft: null,
    monthlyCalendar: [],
    proposedSchemaJsonLd: '',
  };
}

export function SeoGeminiAssistantTab({
  authFetch,
  canEdit,
  entityCatalog,
  onDataReload,
  onStageToPageStudio,
  onStatus,
  onError,
}: SeoGeminiAssistantTabProps) {
  const [mode, setMode] = useState<GeminiSeoToolMode>('page_optimization');
  const [selectedRoute, setSelectedRoute] = useState<string>('/');
  const [language, setLanguage] = useState<'bilingual' | 'ar' | 'en'>('bilingual');
  const [topicOrKeyword, setTopicOrKeyword] = useState('');
  const [focusNotes, setFocusNotes] = useState('');
  const [draftContentToOptimize, setDraftContentToOptimize] = useState('');

  const [loadingContext, setLoadingContext] = useState(false);
  const [contextSummary, setContextSummary] =
    useState<GeminiPageContextSummary | null>(null);
  const [savedItems, setSavedItems] = useState<DbSeoAiItem[]>([]);

  const [generating, setGenerating] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [activeItemId, setActiveItemId] = useState<number | null>(null);
  const [activeItemStatus, setActiveItemStatus] = useState<string>('generated');
  const [draftTitle, setDraftTitle] = useState('');
  const [editable, setEditable] = useState<GeminiSeoRecommendationPayload | null>(null);
  const [humanApproved, setHumanApproved] = useState(false);
  const [applyToRouteChecked, setApplyToRouteChecked] = useState(true);

  const loadContextAndItems = useCallback(
    async (routePath: string) => {
      setLoadingContext(true);
      try {
        const res = await authFetch(
          `/api/admin/seo/gemini-assistant/context?routePath=${encodeURIComponent(
            routePath
          )}`
        );
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Failed to load page context.');
        }
        const data = await res.json();
        setContextSummary(data.context ?? null);
        setSavedItems(Array.isArray(data.items) ? data.items : []);
      } catch (err: unknown) {
        onError(
          err instanceof Error
            ? err.message
            : 'Failed to inspect page context for Gemini SEO Assistant.'
        );
      } finally {
        setLoadingContext(false);
      }
    },
    [authFetch, onError]
  );

  useEffect(() => {
    loadContextAndItems(selectedRoute).catch(() => {});
  }, [loadContextAndItems, selectedRoute]);

  const handleGenerate = async () => {
    if (!canEdit) return;
    setGenerating(true);
    setHumanApproved(false);
    onError('');
    try {
      const res = await authFetch('/api/admin/seo/gemini-assistant/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          routePath: selectedRoute,
          language,
          topicOrKeyword,
          focusNotes,
          draftContentToOptimize,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Gemini generation failed.');
      }

      if (body.context) setContextSummary(body.context);
      const rec: GeminiSeoRecommendationPayload =
        body.recommendation || emptyRecommendation();
      setEditable(rec);
      if (body.item) {
        setActiveItemId(body.item.id);
        setActiveItemStatus(body.item.status || 'generated');
        setDraftTitle(body.item.title || '');
        setSavedItems((prev) => [
          body.item,
          ...prev.filter((i) => i.id !== body.item.id),
        ]);
      }
      onStatus(
        `Gemini generated ${mode.replace(/_/g, ' ')} recommendations for ${selectedRoute}. Review & edit before saving or publishing.`
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Gemini request failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleApplyChanges = async () => {
    if (!editable) return;
    setHumanApproved(false);
    if (onStageToPageStudio && selectedRoute) {
      onStageToPageStudio({
        routePath: selectedRoute,
        metaTitle: editable.proposedSeoTitle || undefined,
        metaDescription: editable.proposedMetaDescription || undefined,
        focusKeywords:
          editable.focusKeywords.length > 0
            ? editable.focusKeywords.join(', ')
            : undefined,
        secondaryKeywords:
          editable.secondaryKeywords.length > 0
            ? editable.secondaryKeywords.join(', ')
            : undefined,
        h1Heading: editable.proposedH1 || undefined,
        h2Headings:
          editable.proposedH2s.length > 0 ? editable.proposedH2s : undefined,
        schemaJsonLd: editable.proposedSchemaJsonLd || undefined,
      });
    }
    if (activeItemId && canEdit) {
      setSavingDraft(true);
      try {
        const res = await authFetch(
          `/api/admin/seo/gemini-assistant/items/${activeItemId}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: draftTitle || editable.articleDraft?.title || editable.proposedSeoTitle,
              status: 'draft',
              payload: editable,
            }),
          }
        );
        const body = await res.json().catch(() => ({}));
        if (res.ok && body.item) {
          setActiveItemStatus('draft');
          setSavedItems((prev) =>
            prev.map((i) => (i.id === body.item.id ? body.item : i))
          );
        }
      } finally {
        setSavingDraft(false);
      }
    }
    onStatus(
      `Applied edited recommendations locally and staged to Pages & SERP Studio (${selectedRoute}). Use "Save as Draft" or check approval to "Publish After Approval".`
    );
  };

  const handleSaveAsDraft = async () => {
    if (!canEdit || !editable) return;
    setSavingDraft(true);
    onError('');
    try {
      const res = await authFetch('/api/admin/seo/gemini-assistant/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_draft',
          approved: false,
          applyToRoute: applyToRouteChecked,
          routePath: selectedRoute,
          itemId: activeItemId,
          title:
            draftTitle ||
            editable.articleDraft?.title ||
            editable.proposedSeoTitle ||
            `${mode} · ${selectedRoute}`,
          payload: editable,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Failed to save SEO draft.');
      }
      if (body.item) {
        setActiveItemStatus('draft');
        setSavedItems((prev) =>
          prev.map((i) => (i.id === body.item.id ? body.item : i))
        );
      }
      await onDataReload();
      await loadContextAndItems(selectedRoute);
      onStatus(
        `Saved edited recommendations as Draft${
          applyToRouteChecked ? ` (staged on ${selectedRoute} without altering live public tags)` : ''
        }.`
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to save draft.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublishAfterApproval = async () => {
    if (!canEdit || !editable) return;
    if (!humanApproved) {
      onError(
        'Check the human review & verification box before publishing SEO changes.'
      );
      return;
    }
    setPublishing(true);
    onError('');
    try {
      const res = await authFetch('/api/admin/seo/gemini-assistant/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'publish_approved',
          approved: true,
          applyToRoute: applyToRouteChecked,
          routePath: selectedRoute,
          itemId: activeItemId,
          title:
            draftTitle ||
            editable.articleDraft?.title ||
            editable.proposedSeoTitle ||
            `${mode} · ${selectedRoute}`,
          payload: editable,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Failed to publish approved SEO changes.');
      }
      if (body.item) {
        setActiveItemStatus('published');
        setSavedItems((prev) =>
          prev.map((i) => (i.id === body.item.id ? body.item : i))
        );
      }
      await onDataReload();
      await loadContextAndItems(selectedRoute);
      onStatus(
        `Approved & published Gemini SEO updates for "${selectedRoute}". Live SSR metadata has been updated.`
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to publish.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteSavedItem = async (id: number) => {
    if (!canEdit) return;
    try {
      const res = await authFetch(
        `/api/admin/seo/gemini-assistant/items/${id}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        setSavedItems((prev) => prev.filter((i) => i.id !== id));
        if (activeItemId === id) {
          setActiveItemId(null);
          setEditable(null);
        }
      }
    } catch {
      onError('Failed to delete saved SEO item.');
    }
  };

  const updateArticleField = <K extends keyof GeminiArticleDraft>(
    key: K,
    val: GeminiArticleDraft[K]
  ) => {
    if (!editable || !editable.articleDraft) return;
    setEditable({
      ...editable,
      articleDraft: {
        ...editable.articleDraft,
        [key]: val,
      },
    });
  };

  const severityBadge = (sev: string) => {
    if (sev === 'critical')
      return 'bg-rose-50 text-rose-700 border-rose-200';
    if (sev === 'high')
      return 'bg-amber-50 text-amber-800 border-amber-200';
    if (sev === 'medium')
      return 'bg-sky-50 text-sky-700 border-sky-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  return (
    <div className="space-y-6">
      {/* Header & Strict Guardrails Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#C59B27]" />
              <h2 className="text-base font-bold text-slate-900">
                Gemini SEO Assistant — Marassi Brick Egypt
              </h2>
            </div>
            <p className="text-xs text-slate-500 max-w-3xl">
              Specialized AI SEO strategist for automated cement brick, concrete
              block, interlock paver, and curbstone manufacturing in Egypt. Reads
              live page copy, current SEO metadata, tracked keywords, Search Console
              metrics, and competitor gaps before generating editable recommendations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
              <ShieldCheck className="w-3.5 h-3.5" />
              Verified DB Specs Only
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-700 border border-slate-200 rounded">
              No Auto-Publish · Human Approval Required
            </span>
          </div>
        </div>

        {/* Guardrails Summary */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
          <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
            <span className="font-semibold text-slate-800">No Fake Certs / Tests:</span>{' '}
            Never invents ISO awards or lab test values.
          </div>
          <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
            <span className="font-semibold text-slate-800">No Fake Specs:</span>{' '}
            Quotes only verified MPa, mm dimensions, and weights.
          </div>
          <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
            <span className="font-semibold text-slate-800">No Guessed Volume:</span>{' '}
            Uses GSC data when synced or flags unverified volume.
          </div>
          <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
            <span className="font-semibold text-slate-800">Zero Duplication:</span>{' '}
            Inspects current tags/copy to prevent thin or duplicate output.
          </div>
        </div>
      </div>

      {/* Mode Selection + Page Context Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Controls & Mode Picker */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              1. Assistant Mode (All 12 SEO Functions + Page &amp; Article Workflows)
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {TOOL_MODES.map((m) => {
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`text-left px-2.5 py-2 rounded border text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0F2942] text-white border-[#0F2942] font-semibold'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="truncate">{m.label}</div>
                    <div
                      className={`text-[10px] truncate ${
                        active ? 'text-amber-200' : 'text-slate-400'
                      }`}
                      dir="rtl"
                    >
                      {m.arLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Target Page Route
              </label>
              <select
                value={selectedRoute}
                onChange={(e) => setSelectedRoute(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono"
              >
                {entityCatalog.map((item) => (
                  <option key={item.routePath} value={item.routePath}>
                    {item.routePath} — {item.label}
                  </option>
                ))}
                {!entityCatalog.some((e) => e.routePath === '/') && (
                  <option value="/">/ — Homepage</option>
                )}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Output Language
              </label>
              <select
                value={language}
                onChange={(e) =>
                  setLanguage(e.target.value as 'bilingual' | 'ar' | 'en')
                }
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="bilingual">Bilingual (Arabic + English)</option>
                <option value="ar">Arabic (العربية — السوق المصري)</option>
                <option value="en">English (B2B Engineering)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Topic / Seed Keyword / Article Subject
            </label>
            <input
              type="text"
              value={topicOrKeyword}
              onChange={(e) => setTopicOrKeyword(e.target.value)}
              placeholder="e.g. مواصفات الطوب الإسمنتي المصمت لمشاريع الساحل الشمالي / interlock paver specs Egypt"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Additional Strategy Instructions (Optional)
            </label>
            <textarea
              rows={2}
              value={focusNotes}
              onChange={(e) => setFocusNotes(e.target.value)}
              placeholder="e.g. Target B2B consultants in New Alamein, focus on compressive strength and direct El Saff factory logistics..."
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            />
          </div>

          {(mode === 'content_optimization' ||
            mode === 'arabic_optimization' ||
            mode === 'english_optimization') && (
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Custom Copy / Paragraph to Optimize (Optional)
              </label>
              <textarea
                rows={3}
                value={draftContentToOptimize}
                onChange={(e) => setDraftContentToOptimize(e.target.value)}
                placeholder="Paste specific copy you want Gemini to rewrite & optimize without fluff..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              />
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!canEdit || generating}
              onClick={handleGenerate}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#C59B27]" />
              )}
              <span>
                {generating ? 'Analyzing & Generating...' : 'Generate Recommendations'}
              </span>
            </button>
          </div>
        </div>

        {/* Right: Live Page Context Inspector */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#0F2942]" />
              <h3 className="text-sm font-semibold text-slate-900">
                Live Inspected Page Context ({selectedRoute})
              </h3>
            </div>
            {loadingContext && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Reading page...
              </span>
            )}
          </div>

          {contextSummary ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
                  <div className="font-semibold text-slate-700 text-[11px] uppercase">
                    Current SEO Settings
                  </div>
                  <div>
                    <span className="text-slate-400">Title: </span>
                    <span className="text-slate-900 font-medium">
                      {contextSummary.currentMetaTitle || '— (Missing)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Description: </span>
                    <span className="text-slate-700">
                      {contextSummary.currentMetaDescription || '— (Missing)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">H1: </span>
                    <span className="text-slate-800">
                      {contextSummary.currentH1 || '— (Not set)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Keywords: </span>
                    <span className="text-slate-700">
                      {contextSummary.currentFocusKeywords || '—'}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
                  <div className="font-semibold text-slate-700 text-[11px] uppercase">
                    Search Console &amp; Linked Keywords
                  </div>
                  {contextSummary.gscSummary.available ? (
                    <div className="space-y-1">
                      <div className="text-emerald-800 font-medium">
                        GSC Synced ({contextSummary.gscSummary.dateWindow})
                      </div>
                      <div className="tabular-nums text-slate-700">
                        Clicks: {contextSummary.gscSummary.pageClicks ?? 0} ·
                        Impr: {contextSummary.gscSummary.pageImpressions ?? 0} ·
                        CTR: {contextSummary.gscSummary.pageCtr ?? 0}% ·
                        Pos: {contextSummary.gscSummary.pagePosition ?? '—'}
                      </div>
                    </div>
                  ) : (
                    <div className="text-amber-700">
                      Search Console not synced yet — volume will remain marked
                      Unverified.
                    </div>
                  )}
                  <div className="pt-1">
                    <span className="text-slate-400">Tracked Keywords: </span>
                    <span className="font-semibold text-slate-800">
                      {contextSummary.linkedKeywords.length}
                    </span>
                    {contextSummary.linkedKeywords.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {contextSummary.linkedKeywords.slice(0, 5).map((kw) => (
                          <span
                            key={kw.keyword}
                            className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px]"
                          >
                            {kw.keyword}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400">Competitors Tracked: </span>
                    <span className="font-semibold text-slate-800">
                      {contextSummary.competitorGapSummary.competitorsCount}
                    </span>
                    {contextSummary.competitorGapSummary.missingKeywords.length >
                      0 && (
                      <span className="text-slate-500 ms-1">
                        (
                        {
                          contextSummary.competitorGapSummary.missingKeywords
                            .length
                        }{' '}
                        gap keywords)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 text-[11px] uppercase">
                    Actual Page Copy &amp; Specs Inspected
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    ~{contextSummary.actualWordCountEstimate} words ·{' '}
                    {contextSummary.verifiedProductSpecs.length} verified products
                  </span>
                </div>
                <pre className="whitespace-pre-wrap text-[11px] text-slate-700 font-sans max-h-40 overflow-y-auto leading-relaxed">
                  {contextSummary.actualContentSummary}
                </pre>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-slate-400">
              Select a route to inspect live page content and SEO status.
            </div>
          )}
        </div>
      </div>

      {/* Review, Edit & Approval Workspace */}
      {editable && (
        <div className="bg-white border-2 border-[#0F2942]/20 rounded-lg p-5 space-y-6">
          {/* Sticky Action & Approval Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#C59B27]" />
                <h3 className="text-sm font-bold text-slate-900">
                  Editable SEO Recommendations &amp; Approval Workspace
                </h3>
                <span className="px-2 py-0.5 text-[10px] font-semibold uppercase rounded border bg-slate-100 text-slate-700 border-slate-200">
                  {activeItemStatus}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Review and edit any field below before applying, saving as a
                draft, or publishing after explicit approval.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canEdit}
                onClick={handleApplyChanges}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-md cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0F2942]" />
                <span>Apply Changes</span>
              </button>

              <button
                type="button"
                disabled={!canEdit || savingDraft}
                onClick={handleSaveAsDraft}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-[#0F2942] border border-[#0F2942] rounded-md cursor-pointer disabled:opacity-50"
              >
                {savingDraft && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save as Draft</span>
              </button>

              <button
                type="button"
                disabled={!canEdit || publishing || !humanApproved}
                onClick={handlePublishAfterApproval}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md cursor-pointer disabled:opacity-45"
              >
                {publishing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Publish After Approval</span>
              </button>
            </div>
          </div>

          {/* Human Approval Gate */}
          <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-md flex flex-wrap items-center justify-between gap-3 text-xs">
            <label className="flex items-center gap-2.5 cursor-pointer text-amber-950 font-medium">
              <input
                type="checkbox"
                checked={humanApproved}
                onChange={(e) => setHumanApproved(e.target.checked)}
                className="w-4 h-4 accent-[#0F2942]"
              />
              <span>
                I have reviewed and edited these recommendations, verified all
                engineering specifications, and approve publishing.
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={applyToRouteChecked}
                onChange={(e) => setApplyToRouteChecked(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#0F2942]"
              />
              <span>Sync SEO tags to route &quot;{selectedRoute}&quot;</span>
            </label>
          </div>

          {/* Strategy Summary & Rationale */}
          {(editable.summary || editable.strategyRationale) && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2 text-xs">
              {editable.summary && (
                <div>
                  <span className="font-semibold text-slate-900">Summary: </span>
                  <span className="text-slate-700">{editable.summary}</span>
                </div>
              )}
              {editable.strategyRationale && (
                <div>
                  <span className="font-semibold text-slate-900">
                    SEO Rationale:{' '}
                  </span>
                  <span className="text-slate-700">
                    {editable.strategyRationale}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Diagnosed Issues + Step-by-Step Optimization Plan */}
          {(editable.issuesFound.length > 0 ||
            editable.optimizationPlan.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {editable.issuesFound.length > 0 && (
                <div className="border border-slate-200 rounded-md p-4 space-y-3">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>SEO Issues Diagnosed ({editable.issuesFound.length})</span>
                  </h4>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {editable.issuesFound.map((iss, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {iss.area}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold uppercase border rounded ${severityBadge(
                              iss.severity
                            )}`}
                          >
                            {iss.severity}
                          </span>
                        </div>
                        <div className="text-slate-700">{iss.issue}</div>
                        <div className="text-emerald-800 text-[11px]">
                          Fix: {iss.recommendation}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {editable.optimizationPlan.length > 0 && (
                <div className="border border-slate-200 rounded-md p-4 space-y-3">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <ListChecks className="w-4 h-4 text-[#0F2942]" />
                    <span>Prioritized Optimization Plan</span>
                  </h4>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {editable.optimizationPlan.map((step, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {step.step}. {step.actionTitle}
                          </span>
                          <span className="text-[10px] uppercase font-bold text-slate-500">
                            {step.priority}
                          </span>
                        </div>
                        <div className="text-slate-600">{step.details}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Editable Meta Title, Meta Description, H1/H2 & Keywords */}
          <div className="border border-slate-200 rounded-md p-4 space-y-4">
            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-[#C59B27]" />
              <span>Editable Page Metadata, Headings &amp; Keywords</span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-slate-700">
                    Proposed SEO Title
                  </label>
                  <span
                    className={`tabular-nums text-[11px] ${
                      editable.proposedSeoTitle.length > 65
                        ? 'text-rose-600 font-semibold'
                        : 'text-slate-400'
                    }`}
                  >
                    {editable.proposedSeoTitle.length} chars
                  </span>
                </div>
                <input
                  type="text"
                  dir="auto"
                  value={editable.proposedSeoTitle}
                  onChange={(e) =>
                    setEditable({ ...editable, proposedSeoTitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
                {editable.titleAlternatives.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {editable.titleAlternatives.map((alt, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() =>
                          setEditable({ ...editable, proposedSeoTitle: alt })
                        }
                        className="text-[11px] px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded border border-slate-200 text-left cursor-pointer"
                      >
                        Use: {alt}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-slate-700">
                    Proposed Meta Description
                  </label>
                  <span
                    className={`tabular-nums text-[11px] ${
                      editable.proposedMetaDescription.length > 165
                        ? 'text-rose-600 font-semibold'
                        : 'text-slate-400'
                    }`}
                  >
                    {editable.proposedMetaDescription.length} chars
                  </span>
                </div>
                <textarea
                  rows={2}
                  dir="auto"
                  value={editable.proposedMetaDescription}
                  onChange={(e) =>
                    setEditable({
                      ...editable,
                      proposedMetaDescription: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
                {editable.descriptionAlternatives.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {editable.descriptionAlternatives.map((alt, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() =>
                          setEditable({
                            ...editable,
                            proposedMetaDescription: alt,
                          })
                        }
                        className="text-[11px] px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded border border-slate-200 text-left cursor-pointer"
                      >
                        Alt {i + 1}: {alt.slice(0, 75)}...
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Proposed H1 Heading
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={editable.proposedH1}
                  onChange={(e) =>
                    setEditable({ ...editable, proposedH1: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Proposed H2 Headings (one per line)
                </label>
                <textarea
                  rows={3}
                  dir="auto"
                  value={editable.proposedH2s.join('\n')}
                  onChange={(e) =>
                    setEditable({
                      ...editable,
                      proposedH2s: e.target.value
                        .split('\n')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Focus Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={editable.focusKeywords.join(', ')}
                  onChange={(e) =>
                    setEditable({
                      ...editable,
                      focusKeywords: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Secondary Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={editable.secondaryKeywords.join(', ')}
                  onChange={(e) =>
                    setEditable({
                      ...editable,
                      secondaryKeywords: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>
          </div>

          {/* Bilingual Content Optimization & Brief */}
          {(editable.arabicContentSection ||
            editable.englishContentSection ||
            editable.contentBriefSummary) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-md p-4 space-y-2">
                <label className="block text-xs font-bold text-slate-900">
                  Arabic Content Optimization (تحسين المحتوى العربي)
                </label>
                <textarea
                  rows={5}
                  dir="rtl"
                  value={editable.arabicContentSection}
                  onChange={(e) =>
                    setEditable({
                      ...editable,
                      arabicContentSection: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md leading-relaxed"
                />
              </div>

              <div className="border border-slate-200 rounded-md p-4 space-y-2">
                <label className="block text-xs font-bold text-slate-900">
                  English Content Optimization (B2B Engineering)
                </label>
                <textarea
                  rows={5}
                  dir="ltr"
                  value={editable.englishContentSection}
                  onChange={(e) =>
                    setEditable({
                      ...editable,
                      englishContentSection: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md leading-relaxed"
                />
              </div>

              {editable.contentBriefSummary && (
                <div className="lg:col-span-2 border border-slate-200 rounded-md p-4 space-y-2">
                  <label className="block text-xs font-bold text-slate-900">
                    Content Brief Overview
                  </label>
                  <textarea
                    rows={4}
                    dir="auto"
                    value={editable.contentBriefSummary}
                    onChange={(e) =>
                      setEditable({
                        ...editable,
                        contentBriefSummary: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md leading-relaxed"
                  />
                </div>
              )}
            </div>
          )}

          {/* Article Writer Section */}
          {editable.articleDraft && (
            <div className="border border-slate-200 rounded-md p-4 space-y-4 bg-slate-50/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#0F2942]" />
                  <span>Full SEO Article Draft (Editable Before Approval)</span>
                </h4>
                <span className="px-2.5 py-0.5 text-[11px] font-medium bg-indigo-50 text-indigo-800 border border-indigo-200 rounded">
                  Search Intent: {editable.articleDraft.searchIntent}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Article Title (H1)
                  </label>
                  <input
                    type="text"
                    dir="auto"
                    value={editable.articleDraft.title}
                    onChange={(e) => {
                      updateArticleField('title', e.target.value);
                      updateArticleField('h1', e.target.value);
                    }}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Search Intent
                  </label>
                  <input
                    type="text"
                    value={editable.articleDraft.searchIntent}
                    onChange={(e) =>
                      updateArticleField('searchIntent', e.target.value)
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Article Meta Title
                  </label>
                  <input
                    type="text"
                    dir="auto"
                    value={editable.articleDraft.metaTitle}
                    onChange={(e) =>
                      updateArticleField('metaTitle', e.target.value)
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Article Meta Description
                  </label>
                  <input
                    type="text"
                    dir="auto"
                    value={editable.articleDraft.metaDescription}
                    onChange={(e) =>
                      updateArticleField('metaDescription', e.target.value)
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              {editable.articleDraft.headingsOutline.length > 0 && (
                <div className="p-3 bg-white border border-slate-200 rounded space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700">
                    H1 / H2 / H3 Outline Structure
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-slate-900">
                      H1: {editable.articleDraft.h1 || editable.articleDraft.title}
                    </div>
                    {editable.articleDraft.headingsOutline.map((h, i) => (
                      <div
                        key={i}
                        className={
                          h.level === 'H3' ? 'ps-4 text-slate-600' : 'text-slate-800'
                        }
                      >
                        <span className="font-mono font-semibold text-[#0F2942] me-1.5">
                          {h.level}:
                        </span>
                        <span className="font-medium">{h.heading}</span>
                        {h.keyPoints && (
                          <span className="text-slate-500"> — {h.keyPoints}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Article Body Content (Markdown / Plain Copy)
                </label>
                <textarea
                  rows={12}
                  dir="auto"
                  value={editable.articleDraft.articleBody}
                  onChange={(e) =>
                    updateArticleField('articleBody', e.target.value)
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md leading-relaxed font-sans"
                />
              </div>
            </div>
          )}

          {/* Keyword Suggestions Table */}
          {editable.keywordSuggestions.length > 0 && (
            <div className="border border-slate-200 rounded-md p-4 space-y-3">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#0F2942]" />
                <span>
                  Keyword Suggestions ({editable.keywordSuggestions.length})
                </span>
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Keyword</th>
                      <th className="px-3 py-2">Lang</th>
                      <th className="px-3 py-2">Intent</th>
                      <th className="px-3 py-2">Cluster</th>
                      <th className="px-3 py-2">Route</th>
                      <th className="px-3 py-2">Volume / Evidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {editable.keywordSuggestions.map((k, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {k.keyword}
                        </td>
                        <td className="px-3 py-2 uppercase text-[10px]">
                          {k.language}
                        </td>
                        <td className="px-3 py-2 capitalize">{k.intent}</td>
                        <td className="px-3 py-2">{k.clusterName}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          {k.recommendedRoute}
                        </td>
                        <td className="px-3 py-2 text-slate-500">
                          {k.volumeNote}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Keyword Clusters */}
          {editable.keywordClusters.length > 0 && (
            <div className="border border-slate-200 rounded-md p-4 space-y-3">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#C59B27]" />
                <span>Keyword Clusters ({editable.keywordClusters.length})</span>
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {editable.keywordClusters.map((c, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-50 border border-slate-200 rounded space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {c.clusterName}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {c.targetRoute}
                      </span>
                    </div>
                    <div className="text-slate-600">{c.pillarTopic}</div>
                    <div>
                      <span className="text-slate-400">Primary: </span>
                      <span className="font-semibold text-[#0F2942]">
                        {c.primaryKeyword}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {c.supportingKeywords.map((sk, j) => (
                        <span
                          key={j}
                          className="px-2 py-0.5 bg-white border border-slate-200 rounded text-[11px]"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Internal Links & Competitor Gap Insights */}
          {(editable.internalLinks.length > 0 ||
            editable.competitorGapInsights.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {editable.internalLinks.length > 0 && (
                <div className="border border-slate-200 rounded-md p-4 space-y-3">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 text-[#0F2942]" />
                    <span>Internal Link Suggestions</span>
                  </h4>
                  <div className="space-y-2 text-xs">
                    {editable.internalLinks.map((lnk, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-1"
                      >
                        <div className="font-medium text-slate-900">
                          Anchor: &quot;{lnk.anchorText}&quot;
                        </div>
                        <div className="font-mono text-[11px] text-[#0F2942]">
                          {lnk.sourceRoute} → {lnk.targetRoute}
                        </div>
                        <div className="text-slate-500">
                          {lnk.placementSection} · {lnk.reason}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {editable.competitorGapInsights.length > 0 && (
                <div className="border border-slate-200 rounded-md p-4 space-y-3">
                  <h4 className="text-xs font-bold text-slate-900">
                    Competitor Content Gap Analysis
                  </h4>
                  <div className="space-y-2 text-xs">
                    {editable.competitorGapInsights.map((gap, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-1"
                      >
                        <div className="font-semibold text-slate-900">
                          {gap.topicOrKeyword}
                        </div>
                        <div className="text-slate-600">{gap.opportunity}</div>
                        <div className="text-emerald-800 text-[11px]">
                          Action: {gap.recommendedAction}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Editable FAQs */}
          <div className="border border-slate-200 rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900">
                FAQ Suggestions ({editable.faqs.length})
              </h4>
              <button
                type="button"
                onClick={() =>
                  setEditable({
                    ...editable,
                    faqs: [
                      ...editable.faqs,
                      { question: '', answer: '', language: 'ar' },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add FAQ</span>
              </button>
            </div>
            {editable.faqs.length === 0 ? (
              <div className="text-xs text-slate-400">
                No FAQs in this recommendation payload. Click &quot;Add FAQ&quot; or
                run FAQ Suggestions mode.
              </div>
            ) : (
              <div className="space-y-2.5">
                {editable.faqs.map((faq, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-50 border border-slate-200 rounded space-y-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        dir="auto"
                        placeholder="Question"
                        value={faq.question}
                        onChange={(e) => {
                          const next = [...editable.faqs];
                          next[idx] = { ...faq, question: e.target.value };
                          setEditable({ ...editable, faqs: next });
                        }}
                        className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditable({
                            ...editable,
                            faqs: editable.faqs.filter((_, i) => i !== idx),
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      dir="auto"
                      placeholder="Answer (verified engineering/supply info only)"
                      value={faq.answer}
                      onChange={(e) => {
                        const next = [...editable.faqs];
                        next[idx] = { ...faq, answer: e.target.value };
                        setEditable({ ...editable, faqs: next });
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Monthly Content Calendar */}
          {editable.monthlyCalendar.length > 0 && (
            <div className="border border-slate-200 rounded-md p-4 space-y-3">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-[#C59B27]" />
                <span>
                  Monthly Content Calendar ({editable.monthlyCalendar.length} items)
                </span>
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Week</th>
                      <th className="px-3 py-2">Title</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Lang</th>
                      <th className="px-3 py-2">Route</th>
                      <th className="px-3 py-2">Primary Keyword</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {editable.monthlyCalendar.map((entry, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 whitespace-nowrap font-semibold">
                          W{entry.week} · {entry.publishWindow}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          <div>{entry.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {entry.goal}
                          </div>
                        </td>
                        <td className="px-3 py-2">{entry.contentType}</td>
                        <td className="px-3 py-2 uppercase text-[10px]">
                          {entry.language}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          {entry.targetRoute}
                        </td>
                        <td className="px-3 py-2">{entry.primaryKeyword}</td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setMode('article_writer');
                              setSelectedRoute(entry.targetRoute || '/');
                              setTopicOrKeyword(
                                `${entry.title} — ${entry.primaryKeyword}`
                              );
                              setLanguage(
                                entry.language === 'en'
                                  ? 'en'
                                  : entry.language === 'ar'
                                    ? 'ar'
                                    : 'bilingual'
                              );
                              onStatus(
                                `Loaded calendar item "${entry.title}" into Article Writer inputs. Click "Generate Recommendations" to draft it.`
                              );
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 cursor-pointer"
                          >
                            Draft Article
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Proposed Schema JSON-LD */}
          {editable.proposedSchemaJsonLd && (
            <div className="border border-slate-200 rounded-md p-4 space-y-2">
              <label className="block text-xs font-bold text-slate-900">
                Proposed Schema.org JSON-LD (Editable)
              </label>
              <textarea
                rows={6}
                dir="ltr"
                value={editable.proposedSchemaJsonLd}
                onChange={(e) =>
                  setEditable({
                    ...editable,
                    proposedSchemaJsonLd: e.target.value,
                  })
                }
                className="w-full px-3 py-2 text-[11px] font-mono bg-slate-50 border border-slate-300 rounded-md"
              />
            </div>
          )}
        </div>
      )}

      {/* Saved Drafts, Articles & Approval History */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Saved Gemini SEO Drafts, Articles &amp; Published History ({savedItems.length})
        </h3>
        {savedItems.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            No Gemini SEO Assistant runs saved yet. Choose a mode and click
            &quot;Generate Recommendations&quot;.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {savedItems.map((item) => (
              <div
                key={item.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-900 truncate">
                      {item.title}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {item.targetRoute}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded border ${
                        item.status === 'published'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : item.status === 'draft'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Mode: {item.toolMode} · By {item.createdBy} · Updated{' '}
                    {formatDateTimeShort(item.updatedAt)}
                    {item.approvedBy && ` · Approved by ${item.approvedBy}`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveItemId(item.id);
                      setActiveItemStatus(item.status);
                      setDraftTitle(item.title);
                      setSelectedRoute(item.targetRoute || '/');
                      setEditable(item.payload);
                      setHumanApproved(false);
                      onStatus(`Loaded saved item "${item.title}" for review.`);
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded border border-slate-200 cursor-pointer"
                  >
                    Open &amp; Edit
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedItem(item.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
