import {
  ArrowRight,
  Clock,
  FileSpreadsheet,
  FolderKanban,
  Package,
  Plus,
} from 'lucide-react';
import type { DashboardOverviewPayload } from '../../types/marassi';
import { formatDateShort, QuoteStatusBadge } from './AdminUi';

interface OverviewModuleProps {
  overview: DashboardOverviewPayload | null;
  loading: boolean;
  canManageCatalog: boolean;
  onNavigateModule: (moduleId: string, opts?: { openNew?: boolean; filterStatus?: string }) => void;
  onInspectQuote: (quoteId: number) => void;
}

export function OverviewModule({
  overview,
  loading,
  canManageCatalog,
  onNavigateModule,
  onInspectQuote,
}: OverviewModuleProps) {
  const kpis = overview?.kpis ?? {
    totalQuotes: 0,
    newPendingQuotes: 0,
    activeProducts: 0,
    publishedProjects: 0,
  };

  const recentQuotes = overview?.recentQuotes ?? [];
  const recentActivity = overview?.recentActivity ?? [];

  const cards = [
    {
      label: 'Total Quote Requests',
      value: kpis.totalQuotes,
      icon: FileSpreadsheet,
      accent: 'text-[#0F2942] bg-slate-100',
    },
    {
      label: 'New / Pending Requests',
      value: kpis.newPendingQuotes,
      icon: Clock,
      accent: 'text-[#92400E] bg-amber-50 border border-amber-200/70',
    },
    {
      label: 'Active Products',
      value: kpis.activeProducts,
      icon: Package,
      accent: 'text-[#0F2942] bg-slate-100',
    },
    {
      label: 'Published Projects',
      value: kpis.publishedProjects,
      icon: FolderKanban,
      accent: 'text-[#0F2942] bg-slate-100',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Title & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Dashboard Overview</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live snapshot calculated directly from database records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManageCatalog && (
            <>
              <button
                type="button"
                onClick={() => onNavigateModule('products', { openNew: true })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#C59B27]" />
                <span>Add Product</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateModule('projects', { openNew: true })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-800 rounded-md transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#0F2942]" />
                <span>Add Project</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onNavigateModule('quotes', { filterStatus: 'New' })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-amber-50 hover:bg-amber-100 text-[#92400E] border border-amber-200 rounded-md transition-colors cursor-pointer"
          >
            <span>View New Requests</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4 Essential KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white border border-slate-200 rounded-lg p-5 flex items-start justify-between gap-4 shadow-2xs"
            >
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-500">{card.label}</div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums">
                  {loading && !overview ? '—' : card.value.toLocaleString()}
                </div>
              </div>
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${card.accent}`}
              >
                <Icon className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Quote Requests & Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Recent Quote Requests */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Quote Requests
            </h2>
            <button
              type="button"
              onClick={() => onNavigateModule('quotes')}
              className="text-xs font-medium text-[#0F2942] hover:text-[#C59B27] cursor-pointer"
            >
              View all
            </button>
          </div>

          {recentQuotes.length === 0 ? (
            <div className="p-10 text-center space-y-1">
              <div className="text-sm font-medium text-slate-700">
                No quote requests yet
              </div>
              <p className="text-xs text-slate-500">
                Submitted inquiries from the website quotation form will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Customer Name</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Quantity</th>
                    <th className="py-3 px-4">Request Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {recentQuotes.map((q) => (
                    <tr key={q.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {q.customerName}
                        {q.companyName && (
                          <div className="text-[11px] text-slate-500 font-normal">
                            {q.companyName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-[180px] truncate">
                        {q.productName || q.projectType}
                      </td>
                      <td className="py-3 px-4 text-slate-700 tabular-nums">
                        {q.estimatedQuantity > 0
                          ? q.estimatedQuantity.toLocaleString()
                          : q.calculatedAreaSqm > 0
                            ? `${q.calculatedAreaSqm} m²`
                            : 'Custom'}
                      </td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap tabular-nums">
                        {formatDateShort(q.createdAt)}
                      </td>
                      <td className="py-3 px-4">
                        <QuoteStatusBadge status={q.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectQuote(q.id)}
                          className="text-xs font-medium text-[#0F2942] hover:text-[#C59B27] cursor-pointer"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Activity Feed */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
          </div>

          {recentActivity.length === 0 ? (
            <div className="p-8 text-center space-y-1">
              <div className="text-xs font-medium text-slate-600">
                No recorded activity yet
              </div>
              <p className="text-[11px] text-slate-400">
                New quotes, product updates, and publishing actions are logged here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentActivity.map((item) => (
                <li key={item.id} className="px-5 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      {item.action}
                    </span>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                      {formatDateShort(item.createdAt)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 truncate">
                    {item.entityLabel}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {item.actorEmail}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
