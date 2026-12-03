import { useCallback, useEffect, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  BarChart3,
  Calculator,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Globe2,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  Shield,
  Table2,
  Users,
  X,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../../data/marassiData';
import {
  auth,
  initAuth,
  logoutFirebaseAndDrive,
  testFirestoreConnection,
} from '../../lib/firebase';
import type {
  AdminRole,
  AnalyticsSummary,
  DashboardOverviewPayload,
  Language,
  PublicSiteDataPayload,
} from '../../types/marassi';
import { AdminLogin } from './AdminLogin';
import { AnalyticsModule } from './AnalyticsModule';
import { CustomersModule } from './CustomersModule';
import { GoogleSheetsModule } from './GoogleSheetsModule';
import { MediaLibraryModule } from './MediaLibraryModule';
import { OverviewModule } from './OverviewModule';
import { PricingModule } from './PricingModule';
import { ProductsModule } from './ProductsModule';
import { ProjectsModule } from './ProjectsModule';
import { QuotesModule } from './QuotesModule';
import { SeoCommandCenterModule } from './SeoCommandCenterModule';
import { SettingsModule } from './SettingsModule';
import { UsersPermissionsModule } from './UsersPermissionsModule';
import { WebsiteContentModule } from './WebsiteContentModule';

export type AdminNavId =
  | 'dashboard'
  | 'products'
  | 'pricing'
  | 'quotes'
  | 'projects'
  | 'content'
  | 'media'
  | 'sheets'
  | 'customers'
  | 'analytics'
  | 'seo'
  | 'users'
  | 'settings';

interface NavItem {
  id: AdminNavId;
  label: string;
  icon: typeof LayoutDashboard;
  roles: AdminRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['Super Admin', 'Administrator', 'Sales Manager', 'Sales Employee'],
  },
  {
    id: 'products',
    label: 'Products',
    icon: Package,
    roles: ['Super Admin', 'Administrator', 'Sales Manager', 'Sales Employee'],
  },
  {
    id: 'pricing',
    label: 'Pricing & Delivery',
    icon: Calculator,
    roles: ['Super Admin', 'Administrator', 'Sales Manager', 'Sales Employee'],
  },
  {
    id: 'quotes',
    label: 'Quote Requests',
    icon: FileSpreadsheet,
    roles: ['Super Admin', 'Administrator', 'Sales Manager', 'Sales Employee'],
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: FolderKanban,
    roles: ['Super Admin', 'Administrator', 'Sales Manager', 'Sales Employee'],
  },
  {
    id: 'content',
    label: 'Website Content',
    icon: FileText,
    roles: ['Super Admin', 'Administrator'],
  },
  {
    id: 'media',
    label: 'Media Library',
    icon: ImageIcon,
    roles: ['Super Admin', 'Administrator'],
  },
  {
    id: 'sheets',
    label: 'Google Sheets',
    icon: Table2,
    roles: ['Super Admin', 'Administrator', 'Sales Manager', 'Sales Employee'],
  },
  {
    id: 'customers',
    label: 'Customers',
    icon: Users,
    roles: ['Super Admin', 'Administrator', 'Sales Manager', 'Sales Employee'],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: BarChart3,
    roles: ['Super Admin', 'Administrator', 'Sales Manager'],
  },
  {
    id: 'seo',
    label: 'SEO Command Center',
    icon: Globe2,
    roles: ['Super Admin', 'Administrator', 'Sales Manager'],
  },
  {
    id: 'users',
    label: 'Users & Permissions',
    icon: Shield,
    roles: ['Super Admin'],
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    roles: ['Super Admin'],
  },
];

interface AdminDashboardProps {
  language?: Language;
  onToggleLanguage?: () => void;
  siteData: PublicSiteDataPayload | null;
  onRefreshPublicSiteData: () => Promise<void>;
  onViewLiveSite: () => void;
}

export function AdminDashboard({
  siteData,
  onRefreshPublicSiteData,
  onViewLiveSite,
}: AdminDashboardProps) {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dbUserId, setDbUserId] = useState<number | undefined>(undefined);
  const [userRole, setUserRole] = useState<AdminRole>('Sales Employee');
  const [accessDeniedMsg, setAccessDeniedMsg] = useState('');

  const [activeNav, setActiveNav] = useState<AdminNavId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<DashboardOverviewPayload | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState('7d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  // Cross-module triggers from Overview Quick Actions & Row View
  const [productCreateTrigger, setProductCreateTrigger] = useState(0);
  const [projectCreateTrigger, setProjectCreateTrigger] = useState(0);
  const [quoteStatusFilter, setQuoteStatusFilter] = useState('All');
  const [inspectQuoteId, setInspectQuoteId] = useState<number | null>(null);

  useEffect(() => {
    testFirestoreConnection().catch(() => {});
    const unsub = initAuth(
      (user) => {
        setFbUser(user);
        if (
          user?.email?.trim().toLowerCase() === 'marassibrickegypt@gmail.com'
        ) {
          setUserRole('Super Admin');
        }
        setAuthReady(true);
      },
      () => {
        setFbUser(null);
        setUserRole('Sales Employee');
        setAuthReady(true);
      }
    );
    return () => unsub();
  }, []);

  const authFetch = useCallback(async (url: string, opts: RequestInit = {}) => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('Not authenticated');
    }
    const token = await currentUser.getIdToken();
    return fetch(url, {
      cache: 'no-store',
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(opts.headers || {}),
      },
    });
  }, []);

  const loadOverview = useCallback(async () => {
    if (!auth.currentUser) return;
    setOverviewLoading(true);
    try {
      const res = await authFetch('/api/admin/overview');
      if (res.ok) {
        setOverview(await res.json());
      }
    } finally {
      setOverviewLoading(false);
    }
  }, [authFetch]);

  const loadAnalytics = useCallback(
    async (range: string, start?: string, end?: string) => {
      if (!auth.currentUser) return;
      setAnalyticsLoading(true);
      try {
        const qs = new URLSearchParams({ range });
        if (range === 'custom' && start) qs.set('start', start);
        if (range === 'custom' && end) qs.set('end', end);
        const res = await authFetch(`/api/admin/analytics?${qs.toString()}`);
        if (res.ok) {
          setAnalytics(await res.json());
        }
      } finally {
        setAnalyticsLoading(false);
      }
    },
    [authFetch]
  );

  const bootstrapSession = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    setAccessDeniedMsg('');

    let meRes = await authFetch('/api/admin/me');
    if (meRes.status === 401) {
      const freshToken = await currentUser.getIdToken(true).catch(() => null);
      if (freshToken) {
        meRes = await fetch('/api/admin/me', {
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${freshToken}`,
          },
        });
      }
    }

    if (meRes.status === 403) {
      const body = await meRes.json().catch(() => ({}));
      setAccessDeniedMsg(
        body.error || 'Your account has been deactivated by a Super Admin.'
      );
      return;
    }
    if (meRes.ok) {
      const meData = await meRes.json();
      setDbUserId(meData.user?.id);
      const fallbackRole: AdminRole =
        currentUser.email?.trim().toLowerCase() === 'marassibrickegypt@gmail.com'
          ? 'Super Admin'
          : 'Sales Employee';
      setUserRole((meData.user?.role as AdminRole) || fallbackRole);
      await Promise.all([loadOverview(), loadAnalytics(analyticsRange)]);
    } else if (
      currentUser.email?.trim().toLowerCase() === 'marassibrickegypt@gmail.com'
    ) {
      setUserRole('Super Admin');
    }
  }, [analyticsRange, authFetch, loadAnalytics, loadOverview]);

  useEffect(() => {
    if (fbUser) {
      bootstrapSession().catch(() => {});
    }
  }, [fbUser, bootstrapSession]);

  if (!authReady) {
    return (
      <div
        dir="ltr"
        className="min-h-screen bg-[#F8FAFC] text-slate-600 flex items-center justify-center text-xs font-medium"
      >
        Loading Marassi Brick Admin Dashboard...
      </div>
    );
  }

  if (!fbUser) {
    return <AdminLogin onBackToSite={onViewLiveSite} />;
  }

  if (accessDeniedMsg) {
    return (
      <div
        dir="ltr"
        className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6"
      >
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 text-center space-y-4 shadow-sm">
          <h2 className="text-base font-bold text-rose-700">Access Restricted</h2>
          <p className="text-xs text-slate-600">{accessDeniedMsg}</p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => logoutFirebaseAndDrive()}
              className="px-4 py-2 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer"
            >
              Sign Out
            </button>
            <button
              type="button"
              onClick={onViewLiveSite}
              className="px-4 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md cursor-pointer"
            >
              Return to Website
            </button>
          </div>
        </div>
      </div>
    );
  }

  const allowedNavItems = NAV_ITEMS.filter((item) =>
    item.roles.includes(userRole)
  );
  const currentNavDef =
    allowedNavItems.find((i) => i.id === activeNav) || allowedNavItems[0];

  const canManageCatalog =
    userRole === 'Super Admin' || userRole === 'Administrator';
  const canEditCustomers =
    userRole === 'Super Admin' ||
    userRole === 'Administrator' ||
    userRole === 'Sales Manager';
  const isSuperAdmin = userRole === 'Super Admin';
  const newQuotesBadge = overview?.kpis.newPendingQuotes || 0;

  const handleOverviewNav = (
    moduleId: string,
    opts?: { openNew?: boolean; filterStatus?: string }
  ) => {
    if (moduleId === 'products') {
      setActiveNav('products');
      if (opts?.openNew) setProductCreateTrigger((c) => c + 1);
    } else if (moduleId === 'projects') {
      setActiveNav('projects');
      if (opts?.openNew) setProjectCreateTrigger((c) => c + 1);
    } else if (moduleId === 'quotes') {
      setQuoteStatusFilter(opts?.filterStatus || 'All');
      setActiveNav('quotes');
    }
  };

  const handleInspectQuote = (quoteId: number) => {
    setQuoteStatusFilter('All');
    setInspectQuoteId(quoteId);
    setActiveNav('quotes');
  };

  const brandLogo = siteData?.config?.logoUrl || BRAND_LOGO_URL;

  const renderSidebarContent = (isMobileDrawer = false) => (
    <div className="flex flex-col h-full min-h-0 justify-between">
      <div className="flex flex-col flex-1 min-h-0">
        {/* Brand Header */}
        <div className="px-4 h-16 shrink-0 border-b border-white/10 flex items-center justify-between gap-2">
          {(!sidebarCollapsed || isMobileDrawer) && (
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={brandLogo}
                alt="Marassi Brick"
                referrerPolicy="no-referrer"
                className="h-7 w-auto object-contain mix-blend-lighten shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold tracking-wider text-white truncate">
                  MARASSI BRICK
                </div>
                <div className="text-[10px] text-[#C59B27] font-medium truncate">
                  Admin Console
                </div>
              </div>
            </div>
          )}

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-white/5 cursor-pointer mx-auto"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="p-3 space-y-1 flex-1 overflow-y-auto min-h-0">
          {allowedNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentNavDef?.id === item.id;
            const showBadge = item.id === 'quotes' && newQuotesBadge > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileMenuOpen(false);
                  if (item.id === 'dashboard') {
                    loadOverview().catch(() => {});
                  } else if (item.id === 'analytics') {
                    loadAnalytics(analyticsRange, customStart, customEnd).catch(
                      () => {}
                    );
                  }
                }}
                title={sidebarCollapsed && !isMobileDrawer ? item.label : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1E293B] text-white border-l-2 border-[#C59B27]'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#C59B27]' : 'text-slate-400'
                    }`}
                  />
                  {(!sidebarCollapsed || isMobileDrawer) && (
                    <span className="truncate">{item.label}</span>
                  )}
                </span>

                {showBadge && (!sidebarCollapsed || isMobileDrawer) && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#C59B27] text-[#0F172A] text-[10px] font-bold tabular-nums">
                    {newQuotesBadge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Account Footer */}
      <div className="p-4 border-t border-white/10 space-y-3">
        {(!sidebarCollapsed || isMobileDrawer) && (
          <div className="space-y-0.5">
            <div className="text-xs font-medium text-white truncate">
              {fbUser.displayName || fbUser.email}
            </div>
            <div className="text-[11px] text-[#C59B27] font-medium truncate">
              {userRole}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => logoutFirebaseAndDrive()}
          title="Sign Out"
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          {(!sidebarCollapsed || isMobileDrawer) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div
      dir="ltr"
      className="min-h-screen bg-[#F8FAFC] text-slate-900 flex"
    >
      {/* Fixed Collapsible Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#0F172A] text-white sticky top-0 h-screen transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-900/60"
          />
          <aside className="relative z-10 w-64 bg-[#0F172A] text-white h-full shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Light Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs font-medium text-slate-400 hidden sm:inline">
              Marassi Brick
            </div>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <span className="text-sm font-semibold text-[#0F2942] truncate">
              {currentNavDef?.label || 'Dashboard'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 text-[11px] font-medium text-slate-700">
              {userRole}
            </span>
            <button
              type="button"
              onClick={onViewLiveSite}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 hover:text-[#0F2942] rounded-md transition-colors cursor-pointer"
            >
              <span>View Website</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#C59B27]" />
            </button>
          </div>
        </header>

        {/* Workspace Module Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {currentNavDef?.id === 'dashboard' && (
            <OverviewModule
              overview={overview}
              loading={overviewLoading}
              canManageCatalog={canManageCatalog}
              onNavigateModule={handleOverviewNav}
              onInspectQuote={handleInspectQuote}
            />
          )}

          {currentNavDef?.id === 'products' && (
            <ProductsModule
              authFetch={authFetch}
              canEdit={canManageCatalog}
              openCreateTrigger={productCreateTrigger}
              onDataChanged={async () => {
                await Promise.all([onRefreshPublicSiteData(), loadOverview()]);
              }}
            />
          )}

          {currentNavDef?.id === 'pricing' && (
            <PricingModule
              authFetch={authFetch}
              canEdit={canManageCatalog}
              onDataChanged={async () => {
                await Promise.all([onRefreshPublicSiteData(), loadOverview()]);
              }}
            />
          )}

          {currentNavDef?.id === 'quotes' && (
            <QuotesModule
              authFetch={authFetch}
              userRole={userRole}
              initialStatusFilter={quoteStatusFilter}
              inspectQuoteId={inspectQuoteId}
              onClearInspectId={() => setInspectQuoteId(null)}
              onStatsChanged={() => {
                loadOverview().catch(() => {});
              }}
            />
          )}

          {currentNavDef?.id === 'projects' && (
            <ProjectsModule
              authFetch={authFetch}
              canEdit={canManageCatalog}
              openCreateTrigger={projectCreateTrigger}
              onDataChanged={async () => {
                await Promise.all([onRefreshPublicSiteData(), loadOverview()]);
              }}
            />
          )}

          {currentNavDef?.id === 'content' && (
            <WebsiteContentModule
              sections={siteData?.sections ?? []}
              config={siteData?.config ?? null}
              canEdit={canManageCatalog}
              authFetch={authFetch}
              onDataUpdated={async () => {
                await Promise.all([onRefreshPublicSiteData(), loadOverview()]);
              }}
            />
          )}

          {currentNavDef?.id === 'media' && (
            <MediaLibraryModule authFetch={authFetch} canEdit={canManageCatalog} />
          )}

          {currentNavDef?.id === 'sheets' && (
            <GoogleSheetsModule
              authFetch={authFetch}
              canManageCatalog={canManageCatalog}
              canEditCustomers={canEditCustomers}
              onDataUpdated={async () => {
                await Promise.all([onRefreshPublicSiteData(), loadOverview()]);
              }}
            />
          )}

          {currentNavDef?.id === 'customers' && (
            <CustomersModule
              authFetch={authFetch}
              canEdit={canEditCustomers}
              onInspectQuote={handleInspectQuote}
            />
          )}

          {currentNavDef?.id === 'analytics' && (
            <AnalyticsModule
              analytics={analytics}
              loading={analyticsLoading}
              range={analyticsRange}
              customStart={customStart}
              customEnd={customEnd}
              onChangeRange={(r, start, end) => {
                setAnalyticsRange(r);
                if (start !== undefined) setCustomStart(start);
                if (end !== undefined) setCustomEnd(end);
                loadAnalytics(r, start ?? customStart, end ?? customEnd).catch(
                  () => {}
                );
              }}
              onGoToSettings={() => {
                if (isSuperAdmin) setActiveNav('settings');
              }}
            />
          )}

          {currentNavDef?.id === 'seo' && (
            <SeoCommandCenterModule
              authFetch={authFetch}
              canEdit={canManageCatalog}
              onDataUpdated={async () => {
                await Promise.all([onRefreshPublicSiteData(), loadOverview()]);
              }}
            />
          )}

          {currentNavDef?.id === 'users' && isSuperAdmin && (
            <UsersPermissionsModule
              authFetch={authFetch}
              currentUserId={dbUserId}
            />
          )}

          {currentNavDef?.id === 'settings' && isSuperAdmin && (
            <SettingsModule
              authFetch={authFetch}
              isSuperAdmin={isSuperAdmin}
              onDataUpdated={onRefreshPublicSiteData}
            />
          )}
        </main>
      </div>
    </div>
  );
}
