import { useState } from 'react';
import { Globe, Settings } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnalyticsSummary } from '../../types/marassi';

interface AnalyticsModuleProps {
  analytics: AnalyticsSummary | null;
  loading: boolean;
  range: string;
  customStart: string;
  customEnd: string;
  onChangeRange: (range: string, start?: string, end?: string) => void;
  onGoToSettings: () => void;
}

type SourceTab = 'all' | 'seo' | 'social' | 'referral' | 'direct' | 'ads';

export function AnalyticsModule({
  analytics,
  loading,
  range,
  customStart,
  customEnd,
  onChangeRange,
  onGoToSettings,
}: AnalyticsModuleProps) {
  const [activeSource, setActiveSource] = useState<SourceTab>('all');
  const [chartMetric, setChartMetric] = useState<'visits' | 'submissions'>('visits');
  const [startDraft, setStartDraft] = useState(customStart);
  const [endDraft, setEndDraft] = useState(customEnd);

  const sources = analytics?.sources ?? {
    all: 0,
    seo: 0,
    social: 0,
    referral: 0,
    direct: 0,
    ads: 0,
  };

  const sourceTabs: Array<{ id: SourceTab; label: string; count: number }> = [
    { id: 'all', label: 'All', count: sources.all },
    { id: 'seo', label: 'SEO & AEO', count: sources.seo },
    { id: 'social', label: 'Social', count: sources.social },
    { id: 'referral', label: 'Referral', count: sources.referral },
    { id: 'direct', label: 'Direct', count: sources.direct },
    { id: 'ads', label: 'Ads', count: sources.ads },
  ];

  const dailySeries = analytics?.dailySeries ?? [];
  const topViewed = analytics?.topViewedProducts ?? [];
  const hostName =
    typeof window !== 'undefined' ? window.location.host : 'marassibrick.com';

  return (
    <div className="space-y-6">
      {/* Top Bar matching reference Analytics layout */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Analytics</h1>
          <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <span>{hostName}</span>
            <span className="text-slate-300">•</span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  (analytics?.liveActiveVisitors || 0) > 0
                    ? 'bg-emerald-500'
                    : 'bg-slate-400'
                }`}
              />
              <span className="tabular-nums">
                {analytics?.liveActiveVisitors ?? 0} current visits
              </span>
            </span>
          </div>
        </div>

        {/* Date Range Selector */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={range}
            onChange={(e) => onChangeRange(e.target.value, startDraft, endDraft)}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-800 outline-none focus:border-[#0F2942]"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="custom">Custom range</option>
          </select>

          {range === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={startDraft}
                onChange={(e) => setStartDraft(e.target.value)}
                className="px-2 py-1 text-xs bg-white border border-slate-300 rounded-md"
              />
              <span className="text-xs text-slate-400">–</span>
              <input
                type="date"
                value={endDraft}
                onChange={(e) => setEndDraft(e.target.value)}
                className="px-2 py-1 text-xs bg-white border border-slate-300 rounded-md"
              />
              <button
                type="button"
                onClick={() => onChangeRange('custom', startDraft, endDraft)}
                className="px-2.5 py-1 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer"
              >
                Apply
              </button>
            </div>
          )}
        </div>
      </div>

      {/* GA4 Status Banner (Honest connection status, zero fake numbers) */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <span
            className={`w-2 h-2 rounded-full ${
              analytics?.ga4Connected ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          {analytics?.ga4Connected ? (
            <span className="text-slate-700">
              Google Analytics 4 Connected (
              <strong className="font-mono text-[#0F2942]">
                {analytics.ga4MeasurementId}
              </strong>
              ) — paired with first-party server telemetry.
            </span>
          ) : (
            <span className="text-slate-600">
              Google Analytics (GA4) not connected. Displaying verified first-party website visits and quote submissions stored in PostgreSQL.
            </span>
          )}
        </div>

        {!analytics?.ga4Connected && (
          <button
            type="button"
            onClick={onGoToSettings}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F2942] hover:text-[#C59B27] cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Configure GA4 ID</span>
          </button>
        )}
      </div>

      {/* Source Tabs Bar matching screenshot structure */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          {sourceTabs.map((tab) => {
            const isActive = activeSource === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSource(tab.id)}
                className={`p-4 text-left transition-colors relative cursor-pointer ${
                  isActive ? 'bg-slate-50/70' : 'bg-white hover:bg-slate-50/40'
                }`}
              >
                <div className="text-xs font-medium text-slate-600">{tab.label}</div>
                <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                  {loading && !analytics ? '—' : tab.count.toLocaleString()}
                </div>
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#0F2942]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Visits / Submissions Line Chart Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500">
              {chartMetric === 'visits' ? 'Visits' : 'Quote Submissions'}
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
              {chartMetric === 'visits'
                ? (analytics?.pageViews ?? 0).toLocaleString()
                : (analytics?.formSubmissions ?? 0).toLocaleString()}
            </div>
          </div>

          <select
            value={chartMetric}
            onChange={(e) =>
              setChartMetric(e.target.value as 'visits' | 'submissions')
            }
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-800 outline-none focus:border-[#0F2942]"
          >
            <option value="visits">Visits</option>
            <option value="submissions">Quote Submissions</option>
          </select>
        </div>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dailySeries} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '6px',
                  fontSize: '12px',
                }}
              />
              <Line
                type="monotone"
                dataKey={chartMetric}
                stroke="#0F2942"
                strokeWidth={2}
                dot={{ r: 2.5, fill: '#0F2942' }}
                activeDot={{ r: 4, fill: '#C59B27' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom Summary: Quote Conversion Rate & Top Viewed Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 shadow-2xs space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Quote Request Conversion
          </h2>
          <div className="space-y-3">
            <div>
              <div className="text-xs text-slate-500">Conversion Rate</div>
              <div className="text-2xl font-bold text-[#0F2942] tabular-nums">
                {analytics?.conversionRate ?? 0}%
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
              <div>
                <div className="text-slate-400">Unique Sessions</div>
                <div className="font-semibold text-slate-800 tabular-nums">
                  {analytics?.totalSessions ?? 0}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Quote Submissions</div>
                <div className="font-semibold text-slate-800 tabular-nums">
                  {analytics?.formSubmissions ?? 0}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-5 shadow-2xs space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Top Viewed Products
          </h2>
          {topViewed.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No product inspection events recorded in this time range yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {topViewed.map((item) => (
                <div
                  key={item.productId}
                  className="py-2.5 flex items-center justify-between gap-4"
                >
                  <span className="font-medium text-slate-800">{item.name}</span>
                  <span className="font-semibold text-[#0F2942] tabular-nums">
                    {item.views.toLocaleString()} views
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
