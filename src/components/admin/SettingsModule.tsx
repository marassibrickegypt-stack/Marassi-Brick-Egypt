import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Check, Database, Image as ImageIcon, Save, ShieldCheck } from 'lucide-react';
import type { DbSiteConfig } from '../../types/marassi';
import { MediaPickerModal, type AuthFetchFn } from './AdminUi';

interface SettingsModuleProps {
  authFetch: AuthFetchFn;
  isSuperAdmin: boolean;
  onDataUpdated: () => Promise<void>;
}

export function SettingsModule({
  authFetch,
  isSuperAdmin,
  onDataUpdated,
}: SettingsModuleProps) {
  const [config, setConfig] = useState<Partial<DbSiteConfig>>({});
  const [rootSeoId, setRootSeoId] = useState<number | null>(null);
  const [ga4Id, setGa4Id] = useState('');
  const [dbConnected, setDbConnected] = useState(true);
  const [firebaseProjectId, setFirebaseProjectId] = useState('ancient-beaker-l3rp2');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');
  const [mediaOpen, setMediaOpen] = useState(false);

  const loadSettings = async () => {
    setLoading(true);
    setErrorNotice('');
    try {
      const res = await authFetch('/api/admin/settings');
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to load settings (HTTP ${res.status}).`);
      }
      const data = await res.json();
      setConfig(data.config || {});
      setRootSeoId(data.rootSeoId || null);
      setGa4Id(data.ga4MeasurementId || '');
      setDbConnected(Boolean(data.databaseConnected));
      setFirebaseProjectId(data.firebaseProjectId || 'ancient-beaker-l3rp2');
    } catch (err: unknown) {
      setErrorNotice(
        err instanceof Error ? err.message : 'Unable to load settings from database.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings().catch(() => {});
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setSaving(true);
    setErrorNotice('');
    setSavedNotice('');
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          phoneDisplay: config.phoneDisplay,
          whatsappNumber: config.whatsappNumber,
          email: config.email,
          addressEn: config.addressEn,
          addressAr: config.addressAr,
          logoUrl: config.logoUrl,
          defaultLanguage: config.defaultLanguage,
          defaultSeoTitle: config.defaultSeoTitle,
          defaultSeoDescription: config.defaultSeoDescription,
          ga4MeasurementId: ga4Id,
          rootSeoId,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to save settings (HTTP ${res.status}).`);
      }
      const data = await res.json().catch(() => null);
      if (data?.config) {
        setConfig(data.config);
      }
      await onDataUpdated();
      setSavedNotice('System settings saved successfully.');
      setTimeout(() => setSavedNotice(''), 4000);
    } catch (err: unknown) {
      setErrorNotice(
        err instanceof Error ? err.message : 'Failed to save system settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500">
        Loading system settings...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Settings</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Company identity, logo management, contact routing, default SEO, and GA4 measurement settings.
          </p>
        </div>

        {isSuperAdmin && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-[#C59B27]" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        )}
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
          className="p-3 bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 rounded-md flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorNotice}</span>
        </div>
      )}

      {/* Integration & Infrastructure Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center">
              <Database className="w-4 h-4 text-[#0F2942]" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Cloud SQL PostgreSQL
              </div>
              <div className="text-[11px] text-slate-500">
                Primary relational database
              </div>
            </div>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded text-[11px] font-medium ${
              dbConnected
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-rose-50 text-rose-700'
            }`}
          >
            {dbConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-[#0F2942]" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Firebase Authentication
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {firebaseProjectId}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700">
            Active
          </span>
        </div>
      </div>

      {/* Logo & Default Language */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 shadow-2xs">
        <h2 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-3">
          Brand Logo & Language Preferences
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="bg-[#0F172A] p-3 rounded-lg border border-slate-200">
              <img
                src={
                  config.logoUrl ||
                  '/assets/aistudio/579221155_822958743939159_5183128984658417474_n_8c0ea655.jpg'
                }
                alt="Marassi Brick Logo"
                className="h-10 w-auto object-contain mix-blend-lighten"
              />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-800">Website Logo</div>
              <div className="text-[11px] text-slate-500">
                Displayed across the top navigation bar and admin login header.
              </div>
            </div>
          </div>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setMediaOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] rounded-md cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#0F2942]" />
              <span>Change Logo</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Default Public Website Language
            </label>
            <select
              disabled={!isSuperAdmin}
              value={config.defaultLanguage || 'ar'}
              onChange={(e) =>
                setConfig({ ...config, defaultLanguage: e.target.value })
              }
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white outline-none focus:border-[#0F2942]"
            >
              <option value="ar">Arabic (العربية — RTL)</option>
              <option value="en">English (LTR)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              WhatsApp Business Number
            </label>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={config.whatsappNumber || ''}
              onChange={(e) =>
                setConfig({ ...config, whatsappNumber: e.target.value })
              }
              placeholder="+201002692059"
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
            />
          </div>
        </div>
      </div>

      {/* SEO Defaults & GA4 Measurement ID */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-2xs">
        <h2 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-3">
          SEO Defaults & Google Analytics (GA4)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Default SEO Title
            </label>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={config.defaultSeoTitle || ''}
              onChange={(e) =>
                setConfig({ ...config, defaultSeoTitle: e.target.value })
              }
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Google Analytics 4 (GA4) Measurement ID
            </label>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={ga4Id}
              onChange={(e) => setGa4Id(e.target.value)}
              placeholder="G-XXXXXXXXXX"
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-700">
            Default Meta Description
          </label>
          <textarea
            rows={2}
            disabled={!isSuperAdmin}
            value={config.defaultSeoDescription || ''}
            onChange={(e) =>
              setConfig({ ...config, defaultSeoDescription: e.target.value })
            }
            className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
          />
        </div>
      </div>

      <MediaPickerModal
        open={mediaOpen}
        defaultFolder="Brand"
        authFetch={authFetch}
        onSelect={(url) => {
          setConfig((prev) => ({ ...prev, logoUrl: url }));
          setMediaOpen(false);
        }}
        onClose={() => setMediaOpen(false)}
      />
    </form>
  );
}
