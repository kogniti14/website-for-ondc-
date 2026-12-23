import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Users,
  Package,
  FileText,
  Receipt,
  Repeat,
  Truck,
  IndianRupee,
  RotateCcw,
  Wallet,
  Clock,
  FileSpreadsheet,
  BarChart3,
  UserPlus,
  Settings,
  Store,
  Bell,
  ArrowLeft,
  Menu,
  X,
  RefreshCw,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { erpService } from '../../services/erpService';
import { OfflineStore, ErpModuleKey, ErpInvoice, ErpNotification, ErpAuthSession } from '../../types';
import { ErpHomeTab, ErpCustomersTab, ErpInventoryTab } from '../../components/erp/ErpHomeAndCatalogTabs';
import {
  ErpQuotesTab,
  ErpInvoicesTab,
  ErpRecurringTab,
  ErpChallansTab,
  ErpPaymentsTab,
  ErpCreditNotesTab,
} from '../../components/erp/ErpBillingTabs';
import {
  ErpExpensesTab,
  ErpTimeTrackingTab,
  ErpGstFilingTab,
  ErpReportsTab,
  ErpTeamTab,
  ErpSettingsTab,
} from '../../components/erp/ErpFinanceAndTeamTabs';
import { ErpDocumentPreviewModal } from '../../components/erp/ErpDocumentPreviewModal';

interface StoreOwnerDashboardPageProps {
  initialStoreId?: string | null;
  onBackToPortal: () => void;
}

const SIDEBAR_ITEMS: { key: ErpModuleKey; label: string; icon: any }[] = [
  { key: 'dashboard', label: 'Home / Dashboard', icon: LayoutDashboard },
  { key: 'customers', label: 'Customers', icon: Users },
  { key: 'inventory', label: 'Items / Inventory', icon: Package },
  { key: 'quotes', label: 'Quotes', icon: FileText },
  { key: 'invoices', label: 'Invoices', icon: Receipt },
  { key: 'recurring_invoices', label: 'Recurring Invoices', icon: Repeat },
  { key: 'delivery_challans', label: 'Delivery Challans', icon: Truck },
  { key: 'payments', label: 'Payments Received', icon: IndianRupee },
  { key: 'credit_notes', label: 'Credit Notes', icon: RotateCcw },
  { key: 'expenses', label: 'Expenses', icon: Wallet },
  { key: 'time_tracking', label: 'Time Tracking', icon: Clock },
  { key: 'gst_filing', label: 'GST Filing', icon: FileSpreadsheet },
  { key: 'reports', label: 'Reports', icon: BarChart3 },
  { key: 'team', label: 'Team (5 Users)', icon: UserPlus },
  { key: 'settings', label: 'Store Settings', icon: Settings },
];

export const StoreOwnerDashboardPage: React.FC<StoreOwnerDashboardPageProps> = ({
  initialStoreId,
  onBackToPortal,
}) => {
  // Completely isolated ERP Auth Session — separate from Website Customer & Website Admin Panel
  const [erpSession, setErpSession] = useState<ErpAuthSession | null>(() => erpService.getErpAuthSession());
  const userEmail = erpSession?.email || '';
  const userId = erpSession?.userId || '';
  const userName = erpSession?.full_name || '';

  useEffect(() => {
    const syncSession = () => setErpSession(erpService.getErpAuthSession());
    window.addEventListener('km:erp-auth-changed', syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener('km:erp-auth-changed', syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  const [stores, setStores] = useState<any[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string>(initialStoreId || '');
  const [activeTab, setActiveTab] = useState<ErpModuleKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<ErpNotification[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Module Data States
  const [dashPeriod, setDashPeriod] = useState('month');
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [inventoryData, setInventoryData] = useState<any>({ products: [], categories: [], transactions: [], valuation: { totalUnits: 0, purchaseValue: 0, retailValue: 0 } });
  const [quotes, setQuotes] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [recurring, setRecurring] = useState<any[]>([]);
  const [challans, setChallans] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [creditNotes, setCreditNotes] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [timeData, setTimeData] = useState<any>({ projects: [], entries: [] });
  const [gstData, setGstData] = useState<any>(null);
  const [reportsData, setReportsData] = useState<any>(null);
  const [teamData, setTeamData] = useState<any>({ members: [], maxAdditionalMembers: 5, additionalUsed: 0, roles: {}, activity: [] });
  const [settingsData, setSettingsData] = useState<any>(null);

  const [previewDoc, setPreviewDoc] = useState<{ type: 'invoice' | 'quote' | 'challan' | 'credit_note' | 'payment'; doc: any } | null>(null);
  const [creditNoteSeedInvoice, setCreditNoteSeedInvoice] = useState<ErpInvoice | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  useEffect(() => {
    if (erpSession && userEmail) {
      erpService.setActor({ email: userEmail, userId, name: userName });
    } else {
      erpService.setActor(null);
    }
  }, [erpSession, userEmail, userId, userName]);

  const loadSessionAndStoreData = useCallback(async (overrideSid?: string, silent = false) => {
    if (!erpSession || !userEmail) {
      setStores([]);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      erpService.setActor({ email: userEmail, userId, name: userName });
      const sess = await erpService.getSession();
      const approved = (sess.stores || []).filter((s) => s.status === 'approved');
      setStores(approved);
      setNotifications(sess.notifications || []);

      const sid = overrideSid || selectedStoreId || approved[0]?.store_id || '';
      if (!sid || !approved.some((s) => s.store_id === sid)) {
        if (!silent) setLoading(false);
        return;
      }
      setSelectedStoreId(sid);
      erpService.setActiveStoreId(sid);

      const storeObj = approved.find((s) => s.store_id === sid);
      const perms = storeObj?.myPermissions || {};
      const can = (m: ErpModuleKey) => storeObj?.myRoleKey === 'owner' || (Array.isArray(perms[m]) && perms[m]!.includes('view'));

      // Load active store core datasets in parallel obeying RBAC
      const jobs: Promise<void>[] = [];
      if (can('dashboard')) jobs.push(erpService.getDashboard(sid, dashPeriod).then((d) => setDashboardData(d)).catch(() => { }));
      if (can('customers')) jobs.push(erpService.getCustomers(sid).then((d) => setCustomers(d.customers || [])).catch(() => { }));
      if (can('inventory')) jobs.push(erpService.getInventory(sid).then((d) => setInventoryData(d)).catch(() => { }));
      if (can('quotes')) jobs.push(erpService.getQuotes(sid).then((d) => setQuotes(d.quotes || [])).catch(() => { }));
      if (can('invoices')) jobs.push(erpService.getInvoices(sid).then((d) => setInvoices(d.invoices || [])).catch(() => { }));
      if (can('recurring_invoices')) jobs.push(erpService.getRecurringInvoices(sid).then((d) => setRecurring(d.templates || [])).catch(() => { }));
      if (can('delivery_challans')) jobs.push(erpService.getDeliveryChallans(sid).then((d) => setChallans(d.challans || [])).catch(() => { }));
      if (can('payments')) jobs.push(erpService.getPayments(sid).then((d) => setPayments(d.payments || [])).catch(() => { }));
      if (can('credit_notes')) jobs.push(erpService.getCreditNotes(sid).then((d) => setCreditNotes(d.creditNotes || [])).catch(() => { }));
      if (can('expenses')) jobs.push(erpService.getExpenses(sid).then((d) => setExpenses(d.expenses || [])).catch(() => { }));
      if (can('time_tracking')) jobs.push(erpService.getTimeTracking(sid).then((d) => setTimeData(d)).catch(() => { }));
      if (can('gst_filing')) jobs.push(erpService.getGstSummary(sid).then((d) => setGstData(d)).catch(() => { }));
      if (can('reports')) jobs.push(erpService.getReports(sid).then((d) => setReportsData(d)).catch(() => { }));
      if (can('team')) jobs.push(erpService.getTeam(sid).then((d) => setTeamData(d)).catch(() => { }));
      if (can('settings')) jobs.push(erpService.getSettings(sid).then((d) => setSettingsData(d.settings)).catch(() => { }));
      await Promise.all(jobs);
    } catch (err: any) {
      if (!silent) showToast(err?.message || 'Error loading store ERP data.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [erpSession, userEmail, userId, userName, selectedStoreId, dashPeriod]);

  useEffect(() => {
    loadSessionAndStoreData();
  }, [loadSessionAndStoreData]);

  // Real-time background polling for live multi-user & KPI sync
  useEffect(() => {
    const onFocus = () => loadSessionAndStoreData(undefined, true);
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadSessionAndStoreData(undefined, true);
    }, 5000);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadSessionAndStoreData]);

  const activeStore: (OfflineStore & { myRoleKey?: string; myRoleLabel?: string; myPermissions?: any }) | undefined = stores.find((s) => s.store_id === selectedStoreId);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const visibleMenu = SIDEBAR_ITEMS.filter((item) => {
    if (!activeStore) return false;
    const enabledByPlan = !activeStore.enabled_modules || activeStore.enabled_modules.includes(item.key);
    const hasPerm = activeStore.myRoleKey === 'owner' || (Array.isArray(activeStore.myPermissions?.[item.key]) && activeStore.myPermissions[item.key].includes('view'));
    return enabledByPlan && hasPerm;
  });

  if (!loading && (!erpSession || !activeStore || stores.length === 0)) {
    return (
      <div className="container" style={{ padding: '4rem 1.25rem', textAlign: 'center', maxWidth: '620px' }}>
        <div className="card" style={{ padding: '2.5rem' }}>
          {!erpSession ? <ShieldCheck size={44} color="#5B2C48" style={{ margin: '0 auto 1rem' }} /> : <Store size={44} color="#5B2C48" style={{ margin: '0 auto 1rem' }} />}
          <h2 style={{ fontWeight: 800, color: '#0B2348' }}>
            {!erpSession ? 'Offline Store Admin / Staff Sign In Required' : 'No Approved Offline Store Active'}
          </h2>
          <p style={{ color: '#64748B', fontSize: '0.92rem', margin: '0.5rem 0 1.5rem' }}>
            {!erpSession
              ? 'Offline Store ERP uses a dedicated Store Owner & Staff login, completely separate from Website Customer & Website Admin Panel accounts.'
              : 'Store ERP Dashboard access unlocks only after your Offline Store Registration is approved by Admin, or after you sign in via Store Staff Login.'}
          </p>
          <button type="button" onClick={onBackToPortal} className="btn btn-primary">
            <ArrowLeft size={16} /> {!erpSession ? 'Open Store Admin & Staff Login' : 'Go to Offline Store Portal'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ background: '#F1F5F9', minHeight: '90vh' }}>
      {/* Top Store ERP Ribbon */}
      <div style={{ background: 'linear-gradient(90deg, #0B2348 0%, #3E1B30 60%, #5B2C48 100%)', color: '#FFFFFF', padding: '0.75rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.14)' }}>
        <div className="container flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="btn btn-outline-darkbg btn-xs hide-on-desktop">
              {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
            <button type="button" onClick={onBackToPortal} className="btn btn-outline-darkbg btn-xs">
              <ArrowLeft size={13} /> All Stores
            </button>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#FFFFFF' }}>{activeStore?.business_name || 'Loading ERP...'}</div>
              <div style={{ fontSize: '0.7rem', color: '#CBD5E1' }}>
                {activeStore?.store_code} • {activeStore?.myRoleLabel} • GSTIN: {activeStore?.gstin || 'Unregistered'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {stores.length > 1 && (
              <select
                className="form-select"
                style={{ width: 'auto', padding: '0.32rem 0.65rem', fontSize: '0.78rem', background: '#FFFFFF' }}
                value={selectedStoreId}
                onChange={(e) => {
                  setSelectedStoreId(e.target.value);
                  loadSessionAndStoreData(e.target.value);
                }}
              >
                {stores.map((s) => (
                  <option key={s.store_id} value={s.store_id}>{s.business_name} ({s.store_code})</option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowNotifs(!showNotifs)}
              className="btn btn-outline-darkbg btn-xs"
              style={{ position: 'relative' }}
            >
              <Bell size={14} /> Alerts {unreadCount > 0 ? `(${unreadCount})` : ''}
            </button>
            <span style={{ fontSize: '0.68rem', background: 'rgba(16,185,129,0.22)', color: '#6EE7B7', padding: '0.2rem 0.55rem', borderRadius: '999px', fontWeight: 700 }}>
              ● Live Real-Time
            </span>
            <button type="button" onClick={() => loadSessionAndStoreData()} className="btn btn-outline-darkbg btn-xs" disabled={loading}>
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                erpService.clearErpAuthSession();
                onBackToPortal();
              }}
              className="btn btn-outline-darkbg btn-xs"
              style={{ borderColor: 'rgba(254,205,211,0.5)', color: '#FECDD3' }}
            >
              <LogOut size={13} /> Sign Out (ERP)
            </button>
          </div>
        </div>
      </div>

      {/* Main Split ERP Layout */}
      <div className="container" style={{ padding: '1.25rem 1rem 3rem' }}>
        {toast && (
          <div style={{ background: '#0B2348', color: '#FFFFFF', padding: '0.7rem 1rem', borderRadius: '10px', marginBottom: '1rem', fontWeight: 700, fontSize: '0.84rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} style={{ color: '#94A3B8' }}><X size={15} /></button>
          </div>
        )}

        {showNotifs && (
          <div className="card" style={{ padding: '1rem', marginBottom: '1rem', border: '1.5px solid #5B2C48' }}>
            <div className="flex justify-between items-center" style={{ marginBottom: '0.5rem' }}>
              <strong style={{ color: '#0B2348' }}>Store ERP Notifications ({notifications.length})</strong>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (activeStore) await erpService.markNotificationRead(activeStore.store_id);
                    setNotifications((p) => p.map((x) => ({ ...x, is_read: true })));
                  }}
                  className="btn btn-outline btn-xs"
                >
                  Mark All Read
                </button>
                <button type="button" onClick={() => setShowNotifs(false)} className="btn btn-outline btn-xs">Close</button>
              </div>
            </div>
            <div style={{ maxHeight: '180px', overflowY: 'auto', fontSize: '0.8rem' }}>
              {notifications.length === 0 ? (
                <div style={{ color: '#64748B' }}>No notifications yet.</div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} style={{ padding: '0.4rem 0', borderBottom: '1px solid #F1F5F9', opacity: n.is_read ? 0.65 : 1 }}>
                    <strong>{n.title}:</strong> {n.message}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <div className="km-account-layout" style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: '1.25rem', alignItems: 'start' }}>
          {/* Sidebar */}
          <aside
            className={mobileMenuOpen ? '' : 'hide-on-mobile'}
            style={{
              background: '#FFFFFF',
              borderRadius: '14px',
              border: '1px solid #E2E8F0',
              padding: '0.75rem',
              position: 'sticky',
              top: '100px',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.25rem',
            }}
          >
            {visibleMenu.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.key);
                    setMobileMenuOpen(false);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                    padding: '0.6rem 0.75rem',
                    borderRadius: '9px',
                    fontSize: '0.83rem',
                    fontWeight: active ? 800 : 600,
                    background: active ? 'linear-gradient(90deg, #5B2C48 0%, #3E1B30 100%)' : 'transparent',
                    color: active ? '#FFFFFF' : '#334155',
                    textAlign: 'left',
                    width: '100%',
                  }}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </aside>

          {/* Active Workspace Panel */}
          <div style={{ minWidth: 0 }}>
            {activeStore && activeTab === 'dashboard' && (
              <ErpHomeTab
                data={dashboardData}
                period={dashPeriod}
                onChangePeriod={async (p, f, t) => {
                  setDashPeriod(p);
                  const d = await erpService.getDashboard(activeStore.store_id, p, f, t);
                  setDashboardData(d);
                }}
                onNavigateTab={setActiveTab}
              />
            )}

            {activeStore && activeTab === 'customers' && (
              <ErpCustomersTab store={activeStore} customers={customers} onRefresh={loadSessionAndStoreData} onToast={showToast} />
            )}

            {activeStore && activeTab === 'inventory' && (
              <ErpInventoryTab
                store={activeStore}
                products={inventoryData.products || []}
                categories={inventoryData.categories || []}
                transactions={inventoryData.transactions || []}
                valuation={inventoryData.valuation || { totalUnits: 0, purchaseValue: 0, retailValue: 0 }}
                onRefresh={loadSessionAndStoreData}
                onToast={showToast}
              />
            )}

            {activeStore && activeTab === 'quotes' && (
              <ErpQuotesTab
                store={activeStore}
                customers={customers}
                products={inventoryData.products || []}
                quotes={quotes}
                onRefresh={loadSessionAndStoreData}
                onPreviewDoc={(type, doc) => setPreviewDoc({ type, doc })}
                onToast={showToast}
              />
            )}

            {activeStore && activeTab === 'invoices' && (
              <ErpInvoicesTab
                store={activeStore}
                customers={customers}
                products={inventoryData.products || []}
                invoices={invoices}
                onRefresh={loadSessionAndStoreData}
                onPreviewDoc={(type, doc) => setPreviewDoc({ type, doc })}
                onStartCreditNote={(inv) => {
                  setCreditNoteSeedInvoice(inv);
                  setActiveTab('credit_notes');
                }}
                onToast={showToast}
              />
            )}

            {activeStore && activeTab === 'recurring_invoices' && (
              <ErpRecurringTab
                store={activeStore}
                customers={customers}
                products={inventoryData.products || []}
                templates={recurring}
                onRefresh={loadSessionAndStoreData}
                onToast={showToast}
              />
            )}

            {activeStore && activeTab === 'delivery_challans' && (
              <ErpChallansTab
                store={activeStore}
                customers={customers}
                products={inventoryData.products || []}
                challans={challans}
                onRefresh={loadSessionAndStoreData}
                onPreviewDoc={(type, doc) => setPreviewDoc({ type, doc })}
                onToast={showToast}
              />
            )}

            {activeStore && activeTab === 'payments' && (
              <ErpPaymentsTab
                store={activeStore}
                customers={customers}
                invoices={invoices}
                payments={payments}
                onRefresh={loadSessionAndStoreData}
                onPreviewDoc={(type, doc) => setPreviewDoc({ type, doc })}
                onToast={showToast}
              />
            )}

            {activeStore && activeTab === 'credit_notes' && (
              <ErpCreditNotesTab
                store={activeStore}
                invoices={invoices}
                creditNotes={creditNotes}
                initialInvoice={creditNoteSeedInvoice}
                onRefresh={loadSessionAndStoreData}
                onPreviewDoc={(type, doc) => setPreviewDoc({ type, doc })}
                onToast={showToast}
              />
            )}

            {activeStore && activeTab === 'expenses' && (
              <ErpExpensesTab store={activeStore} expenses={expenses} onRefresh={loadSessionAndStoreData} onToast={showToast} />
            )}

            {activeStore && activeTab === 'time_tracking' && (
              <ErpTimeTrackingTab store={activeStore} projects={timeData.projects || []} entries={timeData.entries || []} onRefresh={loadSessionAndStoreData} onToast={showToast} />
            )}

            {activeStore && activeTab === 'gst_filing' && <ErpGstFilingTab store={activeStore} gstData={gstData} />}

            {activeStore && activeTab === 'reports' && <ErpReportsTab store={activeStore} reportsData={reportsData} />}

            {activeStore && activeTab === 'team' && (
              <ErpTeamTab store={activeStore} teamData={teamData} onRefresh={loadSessionAndStoreData} onToast={showToast} />
            )}

            {activeStore && activeTab === 'settings' && (
              <ErpSettingsTab store={activeStore} settings={settingsData} onRefresh={loadSessionAndStoreData} onToast={showToast} />
            )}
          </div>
        </div>
      </div>

      {activeStore && previewDoc && (
        <ErpDocumentPreviewModal
          store={activeStore}
          settings={settingsData}
          docType={previewDoc.type}
          doc={previewDoc.doc}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
};
