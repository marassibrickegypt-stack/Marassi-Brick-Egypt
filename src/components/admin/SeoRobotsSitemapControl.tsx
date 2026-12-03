import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  ExternalLink,
  Eye,
  FileText,
  History,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import type {
  DbSeoRobotsVersion,
  RobotsValidationResult,
  SitemapValidationReport,
} from '../../types/marassi';
import { ConfirmModal, formatDateTimeShort, type AuthFetchFn } from './AdminUi';

interface SeoRobotsSitemapControlProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  previewOrigin: string;
  submittingSitemap: boolean;
  onSubmitSitemap: () => Promise<void>;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

export function SeoRobotsSitemapControl({
  authFetch,
  canEdit,
  previewOrigin,
  submittingSitemap,
  onSubmitSitemap,
  onStatus,
  onError,
}: SeoRobotsSitemapControlProps) {
  const [liveContent, setLiveContent] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [saveNote, setSaveNote] = useState('');
  const [versions, setVersions] = useState<DbSeoRobotsVersion[]>([]);
  const [validation, setValidation] = useState<RobotsValidationResult | null>(null);
  const [customTestPath, setCustomTestPath] = useState('/products/solid-standard');

  const [loadingRobots, setLoadingRobots] = useState(true);
  const [validating, setValidating] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [savingRobots, setSavingRobots] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<DbSeoRobotsVersion | null>(null);
  const [restoring, setRestoring] = useState(false);

  const [sitemapReport, setSitemapReport] = useState<SitemapValidationReport | null>(null);
  const [loadingSitemap, setLoadingSitemap] = useState(true);
  const [showXmlPreview, setShowXmlPreview] = useState(false);

  const loadRobotsAndSitemap = useCallback(async () => {
    setLoadingRobots(true);
    setLoadingSitemap(true);
    try {
      const [robRes, smRes] = await Promise.all([
        authFetch('/api/admin/seo/robots'),
        authFetch('/api/admin/seo/sitemap/validate'),
      ]);
      if (robRes.ok) {
        const robBody = await robRes.json();
        const live = String(robBody.liveContent || '');
        setLiveContent(live);
        setDraftContent(live);
        setVersions(Array.isArray(robBody.versions) ? robBody.versions : []);
        setValidation(robBody.validation || null);
      } else {
        const err = await robRes.json().catch(() => ({}));
        if (err.error) onError(err.error);
      }

      if (smRes.ok) {
        setSitemapReport((await smRes.json()) as SitemapValidationReport);
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to load crawl governance data.');
    } finally {
      setLoadingRobots(false);
      setLoadingSitemap(false);
    }
  }, [authFetch, onError]);

  useEffect(() => {
    loadRobotsAndSitemap().catch(() => {});
  }, [loadRobotsAndSitemap]);

  const handleValidateDraft = async (openPreviewAfter = false) => {
    setValidating(true);
    onError('');
    try {
      const res = await authFetch('/api/admin/seo/robots/validate', {
        method: 'POST',
        body: JSON.stringify({
          content: draftContent,
          testPaths: customTestPath.trim() ? [customTestPath.trim()] : [],
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Validation failed.');
      setValidation(body as RobotsValidationResult);
      if (openPreviewAfter) {
        setShowPreview(true);
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to validate robots.txt.');
    } finally {
      setValidating(false);
    }
  };

  const handleConfirmedSaveRobots = async () => {
    if (!canEdit) return;
    setSavingRobots(true);
    onError('');
    try {
      const res = await authFetch('/api/admin/seo/robots', {
        method: 'PUT',
        body: JSON.stringify({
          content: draftContent,
          note: saveNote.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to save robots.txt.');
      setConfirmSaveOpen(false);
      setSaveNote('');
      onStatus(`Saved live /robots.txt (Version #${body.version?.id ?? ''}).`);
      await loadRobotsAndSitemap();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to save live robots.txt.');
    } finally {
      setSavingRobots(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget || !canEdit) return;
    setRestoring(true);
    onError('');
    try {
      const res = await authFetch(`/api/admin/seo/robots/restore/${restoreTarget.id}`, {
        method: 'POST',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to restore robots.txt version.');
      const restoredId = restoreTarget.id;
      setRestoreTarget(null);
      onStatus(`Restored /robots.txt from Version #${restoredId}.`);
      await loadRobotsAndSitemap();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to restore previous version.');
    } finally {
      setRestoring(false);
    }
  };

  const hasUnsavedChanges = useMemo(
    () => draftContent.trim() !== liveContent.trim(),
    [draftContent, liveContent]
  );

  const clientSideBlocksRoot = useMemo(
    () => /(?:^|\n)\s*disallow:\s*\/\s*(?:$|\n)/i.test(draftContent),
    [draftContent]
  );

  const canSaveDraft =
    canEdit &&
    draftContent.trim().length > 0 &&
    !clientSideBlocksRoot &&
    !(validation && !validation.valid);

  return (
    <div className="space-y-6">
      {/* SAFE ROBOTS.TXT GOVERNANCE EDITOR */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0F2942]" />
              <span>Safe robots.txt Editor &amp; Version Governance</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes remain staged in the editor until you validate, preview, and explicitly confirm
              saving to live <span className="font-mono">/robots.txt</span>.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <a
              href="/robots.txt"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#0F2942] hover:underline whitespace-nowrap"
            >
              <span>Live /robots.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#0F2942] hover:underline whitespace-nowrap"
            >
              <span>Live /sitemap.xml</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {(clientSideBlocksRoot || (validation && validation.errors.length > 0)) && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>Validation Errors (Saving is blocked until resolved)</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {validation && validation.errors.length > 0 ? (
                validation.errors.map((err, i) => <li key={i}>{err}</li>)
              ) : (
                <li>
                  Unsafe directive &quot;Disallow: /&quot; would block search engines from crawling the
                  entire website.
                </li>
              )}
            </ul>
          </div>
        )}

        {validation && validation.warnings.length > 0 && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900 space-y-1">
            <div className="font-semibold">Advisory Recommendations</div>
            <ul className="list-disc pl-5 space-y-0.5">
              {validation.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Draft Editor & Controls */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>
                {loadingRobots
                  ? 'Loading live configuration...'
                  : hasUnsavedChanges
                    ? 'Modified draft (live /robots.txt unchanged until confirmed Save)'
                    : 'Matches live /robots.txt'}
              </span>
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    setDraftContent(
                      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${previewOrigin}/sitemap.xml`
                    )
                  }
                  className="text-[#0F2942] hover:underline cursor-pointer"
                >
                  Load Safe Recommended Template
                </button>
              )}
            </div>

            <textarea
              rows={8}
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              disabled={!canEdit}
              dir="ltr"
              className="w-full px-3 py-2.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-md focus:border-[#0F2942] outline-none"
            />

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={customTestPath}
                onChange={(e) => setCustomTestPath(e.target.value)}
                placeholder="/products/solid-standard"
                dir="ltr"
                className="flex-1 min-w-[180px] px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
              />
              <button
                type="button"
                disabled={validating}
                onClick={() => handleValidateDraft(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{validating ? 'Validating...' : 'Validate & Test Path'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!showPreview) {
                    handleValidateDraft(true).catch(() => {});
                  } else {
                    setShowPreview(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{showPreview ? 'Hide Preview' : 'Preview & Diff'}</span>
              </button>
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={saveNote}
                  onChange={(e) => setSaveNote(e.target.value)}
                  placeholder="Optional change note (e.g. Allow new project pages)"
                  className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={submittingSitemap}
                    onClick={onSubmitSitemap}
                    className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {submittingSitemap ? 'Submitting...' : 'Submit Sitemap to GSC'}
                  </button>
                  <button
                    type="button"
                    disabled={!canSaveDraft || savingRobots}
                    onClick={() => setConfirmSaveOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Live robots.txt</span>
                  </button>
                </div>
              </div>
            )}

            {/* Preview & Live Diff + Rule Simulator */}
            {(showPreview || validation) && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-3 text-xs">
                {showPreview && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-[11px] font-semibold text-slate-600 mb-1">
                        Current Live /robots.txt
                      </div>
                      <pre
                        dir="ltr"
                        className="p-2.5 bg-white border border-slate-200 rounded text-[11px] font-mono overflow-x-auto whitespace-pre-wrap"
                      >
                        {liveContent || '(empty)'}
                      </pre>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-[#0F2942] mb-1">
                        Staged Draft Preview
                      </div>
                      <pre
                        dir="ltr"
                        className="p-2.5 bg-white border border-[#0F2942]/30 rounded text-[11px] font-mono overflow-x-auto whitespace-pre-wrap"
                      >
                        {draftContent || '(empty)'}
                      </pre>
                    </div>
                  </div>
                )}

                {validation && validation.testResults.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-700">
                      Googlebot Directive Simulator
                    </div>
                    <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded">
                      {validation.testResults.map((tr) => (
                        <div
                          key={tr.path}
                          className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="font-mono text-slate-800">{tr.path}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500 font-mono">{tr.matchedRule}</span>
                            <span
                              className={`font-bold uppercase ${
                                tr.allowed ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {tr.allowed ? 'Allowed' : 'Blocked'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Version History & Restore Previous Version */}
          <div className="lg:col-span-5 border border-slate-200 rounded-md flex flex-col max-h-[420px]">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-[#0F2942]" />
                <span>Saved Versions ({versions.length})</span>
              </span>
              <span className="text-[11px] text-slate-500">Restore anytime</span>
            </div>

            {versions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No saved robots.txt revisions recorded yet. Saving creates an automatic rollback
                snapshot.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
                {versions.map((ver) => (
                  <div key={ver.id} className="p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 tabular-nums">
                        Version #{ver.id}
                        {ver.isActive && (
                          <span className="text-emerald-700 font-bold ml-2">ACTIVE</span>
                        )}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTimeShort(ver.createdAt)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      By {ver.savedBy} · {ver.note || 'Manual update'}
                    </div>
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setDraftContent(ver.content);
                          setShowPreview(true);
                        }}
                        className="px-2 py-1 text-[11px] bg-white border border-slate-300 hover:border-[#0F2942] rounded cursor-pointer"
                      >
                        Load into Editor
                      </button>
                      {canEdit && !ver.isActive && (
                        <button
                          type="button"
                          onClick={() => setRestoreTarget(ver)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-white border border-amber-300 text-amber-800 hover:bg-amber-50 rounded cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restore Previous Version</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* LIVE XML SITEMAP VALIDATION & LASTMOD INSPECTOR */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0F2942]" />
              <span>XML Sitemap Integrity &amp; Real Last Modified Inspector</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Includes only published, indexable URLs with authentic <span className="font-mono">&lt;lastmod&gt;</span>{' '}
              dates and verified canonicals. Excludes drafts, noindex routes, unpublished items, and
              redirect sources.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowXmlPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>{showXmlPreview ? 'Show URL Table' : 'Inspect Raw XML'}</span>
            </button>
            <button
              type="button"
              disabled={loadingSitemap}
              onClick={() => loadRobotsAndSitemap()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSitemap ? 'animate-spin' : ''}`} />
              <span>Re-validate</span>
            </button>
          </div>
        </div>

        {sitemapReport && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-5 border border-slate-200 rounded-md divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <div className="p-3">
                <div className="text-[11px] text-slate-500">XML Validity</div>
                <div
                  className={`text-sm font-bold ${
                    sitemapReport.valid ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {sitemapReport.valid ? 'Valid <urlset>' : 'Invalid'}
                </div>
              </div>
              <div className="p-3">
                <div className="text-[11px] text-slate-500">Indexable URLs</div>
                <div className="text-sm font-bold text-[#0F2942] tabular-nums">
                  {sitemapReport.totalUrls}
                </div>
              </div>
              <div className="p-3">
                <div className="text-[11px] text-slate-500">Excluded Draft/Noindex</div>
                <div className="text-sm font-bold text-slate-800 tabular-nums">
                  {sitemapReport.excludedDraftOrNoindex}
                </div>
              </div>
              <div className="p-3">
                <div className="text-[11px] text-slate-500">Excluded Unpublished</div>
                <div className="text-sm font-bold text-slate-800 tabular-nums">
                  {sitemapReport.excludedUnpublished}
                </div>
              </div>
              <div className="p-3">
                <div className="text-[11px] text-slate-500">Excluded Redirects</div>
                <div className="text-sm font-bold text-slate-800 tabular-nums">
                  {sitemapReport.excludedRedirects}
                </div>
              </div>
            </div>

            {sitemapReport.canonicalWarnings.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900 space-y-1">
                <div className="font-semibold">Canonical URL Checks</div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {sitemapReport.canonicalWarnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {showXmlPreview ? (
              <pre
                dir="ltr"
                className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-[11px] font-mono overflow-x-auto max-h-80"
              >
                {sitemapReport.xmlPreview}
              </pre>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-md max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left sticky top-0">
                    <tr>
                      <th className="px-4 py-2 font-medium">URL (&lt;loc&gt;)</th>
                      <th className="px-3 py-2 font-medium">Entity</th>
                      <th className="px-3 py-2 font-medium">Real &lt;lastmod&gt;</th>
                      <th className="px-3 py-2 font-medium text-right">Priority</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sitemapReport.entries.map((entry) => (
                      <tr key={entry.loc}>
                        <td className="px-4 py-2 font-mono text-[11px] text-[#0F2942] break-all">
                          {entry.loc}
                        </td>
                        <td className="px-3 py-2 text-slate-600 capitalize">{entry.entityType}</td>
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-700">
                          {entry.lastmod}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">
                          {entry.priority}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {/* Explicit Confirmation Modals */}
      <ConfirmModal
        open={confirmSaveOpen}
        title="Publish Live robots.txt Update?"
        message="This will update the public /robots.txt served to Googlebot and save an automatic backup of your previous version in history."
        confirmLabel="Confirm & Save Live"
        danger={false}
        loading={savingRobots}
        onConfirm={handleConfirmedSaveRobots}
        onCancel={() => setConfirmSaveOpen(false)}
      />

      <ConfirmModal
        open={Boolean(restoreTarget)}
        title={`Restore robots.txt Version #${restoreTarget?.id ?? ''}?`}
        message="This will revert live /robots.txt to the selected historical version and record a new entry in version history."
        confirmLabel="Restore Live Version"
        danger={false}
        loading={restoring}
        onConfirm={handleConfirmRestore}
        onCancel={() => setRestoreTarget(null)}
      />
    </div>
  );
}
