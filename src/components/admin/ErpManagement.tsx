import React, { useState, useEffect, useCallback } from 'react';
import {
  Store,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Eye,
  Shield,
  Users,
  FileText,
  Package,
  RefreshCw,
  Settings,
  BarChart3,
  Lock,
  Layers,
} from 'lucide-react';
import { erpService } from '../../services/erpService';
import { OfflineStore, SubscriptionPlan, ErpAuditLog, ErpModuleKey } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { NumericInput } from '../common/NumericInput';

const MODULE_LABELS: { key: ErpModuleKey; label: string }[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'customers', label: 'Customers' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'quotes', label: 'Quotes' },
  { key: 'invoices', label: 'Invoices' },
  { key: 'recurring_invoices', label: 'Recurring Invoices' },
  { key: 'delivery_challans', label: 'Delivery Challans' },
  { key: 'payments', label: 'Payments Received' },
  { key: 'credit_notes', label: 'Credit Notes' },
  { key: 'expenses', label: 'Expenses' },
  { key: 'time_tracking', label: 'Time Tracking' },
  { key: 'gst_filing', label: 'GST Filing' },
  { key: 'reports', label: 'Reports' },
  { key: 'team', label: 'Team (5 Users)' },
  { key: 'settings', label: 'Settings' },
];

export const ErpManagement: React.FC = () => {
  const { currentAdminUser } = useAuth();
  const [subTab, setSubTab] = useState<'applications' | 'stores' | 'plans' | 'audit'>('applications');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [metrics, setMetrics] = useState<any>({});
  const [stores, setStores] = useState<(OfflineStore & { teamCount: number; documents: any[] })[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [auditLogs, setAuditLogs] = useState<ErpAuditLog[]>([]);
  const [selectedStore, setSelectedStore] = useState<(OfflineStore & { teamCount: number; documents: any[] }) | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await erpService.adminGetOverview();
      setMetrics(res.metrics || {});
      setStores(res.stores || []);
      setPlans(res.plans || []);
      setAuditLogs(res.auditLogs || []);
    } catch (err: any) {
      if (!silent) notify(err?.message || 'Failed to load ERP Admin data.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const onFocus = () => loadOverview(true);
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadOverview(true);
    }, 5000);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadOverview]);

  const handleDecision = async (storeId: string, decision: string) => {
    try {
      if ((decision === 'rejected' || decision === 'additional_info_required') && !decisionNote.trim()) {
        notify('Please enter a reason or document request note before proceeding.');
        return;
      }
      await erpService.adminDecideApplication(
        storeId,
        decision,
        decisionNote.trim(),
        currentAdminUser?.email || 'kogniti14@kognitiminds.com'
      );
      notify(`Store status updated to "${decision.replace(/_/g, ' ').toUpperCase()}"!`);
      setDecisionNote('');
      setSelectedStore(null);
      await loadOverview();
    } catch (err: any) {
      notify(err?.message || 'Failed to update store status.');
    }
  };

  const handleInspectAnalytics = async (storeId: string) => {
    try {
      const res = await erpService.adminGetStoreAnalytics(storeId);
      setAnalyticsData(res.analytics);
      await loadOverview();
    } catch (err: any) {
      notify(err?.message || 'Failed to read analytics.');
    }
  };

  const handleUpdateStoreConfig = async (store: OfflineStore, patch: any) => {
    try {
      await erpService.adminConfigureStore({ store_id: store.store_id, ...patch });
      notify(`Configuration saved for ${store.business_name}.`);
      await loadOverview();
    } catch (err: any) {
      notify(err?.message || 'Failed to save configuration.');
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    try {
      await erpService.adminSavePlan(editingPlan);
      notify(`Subscription plan "${editingPlan.name}" updated.`);
      setEditingPlan(null);
      await loadOverview();
    } catch (err: any) {
      notify(err?.message || 'Failed to save plan.');
    }
  };

  const filteredStores = stores.filter((s) => (statusFilter === 'all' ? true : s.status === statusFilter));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header & KPI Bar */}
      <div className="card" style={{ background: '#FFFFFF', borderRadius: '14px', padding: '1.35rem' }}>
        <div className="flex flex-wrap items-center justify-between gap-4" style={{ marginBottom: '1.25rem' }}>
          <div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: '#0B2348', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Store size={22} color="#5B2C48" /> Offline Store Management &amp; Multi-Tenant ERP Control
            </h2>
            <p style={{ fontSize: '0.84rem', color: '#64748B', margin: '0.25rem 0 0' }}>
              Verify store KYCs, approve/suspend tenants, configure subscription plans, and review platform audit trails.
            </p>
          </div>
          <button type="button" onClick={() => loadOverview(false)} className="btn btn-outline btn-sm" disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Sync Platform Metrics
          </button>
        </div>

        {toast && (
          <div style={{ background: '#EFF6FF', border: '1px solid #93C5FD', color: '#1E40AF', padding: '0.65rem 1rem', borderRadius: '8px', marginBottom: '1rem', fontWeight: 700, fontSize: '0.85rem' }}>
            {toast}
          </div>
        )}

        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.85rem' }}>
          {[
            { label: 'Total Stores', value: metrics.totalStores ?? 0, color: '#0B2348' },
            { label: 'Approved Active', value: metrics.approvedStores ?? 0, color: '#059669' },
            { label: 'Pending Review', value: metrics.pendingApplications ?? 0, color: '#D97706' },
            { label: 'Suspended', value: metrics.suspendedStores ?? 0, color: '#DC2626' },
            { label: 'Store Owners', value: metrics.totalStoreOwners ?? 0, color: '#2563EB' },
            { label: 'Team Members', value: metrics.totalTeamMembers ?? 0, color: '#7E22CE' },
            { label: 'Total Invoices', value: metrics.totalInvoicesGenerated ?? 0, color: '#5B2C48' },
            { label: 'Listed Items', value: metrics.totalProductsListed ?? 0, color: '#0284C7' },
          ].map((k) => (
            <div key={k.label} style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '0.85rem' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>{k.label}</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: k.color, marginTop: '0.15rem' }}>{k.value}</div>
            </div>
          ))}
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-2" style={{ marginTop: '1.25rem', borderTop: '1px solid #E2E8F0', paddingTop: '1rem' }}>
          {[
            { id: 'applications', label: 'Offline Store Applications', icon: FileText },
            { id: 'stores', label: 'Stores, Limits & Modules', icon: Settings },
            { id: 'plans', label: 'Subscription Plans', icon: Layers },
            { id: 'audit', label: `Audit Logs (${auditLogs.length})`, icon: Shield },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as any)}
                className={`btn btn-sm ${active ? 'btn-primary' : 'btn-outline'}`}
                style={active ? { background: '#5B2C48', borderColor: '#5B2C48' } : {}}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Offline Store Applications */}
      {subTab === 'applications' && (
        <div className="card" style={{ background: '#FFFFFF', borderRadius: '14px', padding: '1.35rem' }}>
          <div className="flex flex-wrap items-center justify-between gap-3" style={{ marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Store Applications Queue</h3>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'pending', 'under_review', 'additional_info_required', 'approved', 'rejected', 'suspended'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`btn btn-xs ${statusFilter === st ? 'btn-primary' : 'btn-outline'}`}
                >
                  {st.replace(/_/g, ' ').toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {filteredStores.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2.5rem', color: '#64748B' }}>
              No offline store applications found for this filter.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ background: '#F8FAFC', textAlign: 'left', borderBottom: '1px solid #E2E8F0' }}>
                    <th style={{ padding: '0.7rem' }}>Store &amp; Code</th>
                    <th style={{ padding: '0.7rem' }}>Owner Contact</th>
                    <th style={{ padding: '0.7rem' }}>Location &amp; Type</th>
                    <th style={{ padding: '0.7rem' }}>GSTIN / PAN</th>
                    <th style={{ padding: '0.7rem' }}>Status</th>
                    <th style={{ padding: '0.7rem' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStores.map((st) => (
                    <tr key={st.store_id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '0.75rem' }}>
                        <div style={{ fontWeight: 800, color: '#0B2348' }}>{st.business_name}</div>
                        <div style={{ fontSize: '0.74rem', color: '#5B2C48', fontFamily: 'monospace' }}>{st.store_code}</div>
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <div style={{ fontWeight: 600 }}>{st.owner_name}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{st.owner_email} • {st.mobile}</div>
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <div>{st.business_type} ({st.business_category})</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{st.city}, {st.state} - {st.pincode}</div>
                      </td>
                      <td style={{ padding: '0.75rem', fontFamily: 'monospace', fontSize: '0.78rem' }}>
                        <div>GST: {st.gstin || 'Unregistered'}</div>
                        <div>PAN: {st.pan || '-'}</div>
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <span className="badge badge-slate" style={{ fontSize: '0.7rem' }}>
                          {st.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <div className="flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => { setSelectedStore(st); setDecisionNote(''); }} className="btn btn-outline btn-xs">
                            <Eye size={12} /> Review KYC
                          </button>
                          {st.status !== 'approved' && (
                            <button type="button" onClick={() => handleDecision(st.store_id, 'approved')} className="btn btn-primary btn-xs">
                              <CheckCircle2 size={12} /> Approve
                            </button>
                          )}
                          {st.status === 'approved' && (
                            <button type="button" onClick={() => handleInspectAnalytics(st.store_id)} className="btn btn-secondary btn-xs">
                              <BarChart3 size={12} /> Analytics
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Stores, Team Caps & Module Governance */}
      {subTab === 'stores' && (
        <div className="card" style={{ background: '#FFFFFF', borderRadius: '14px', padding: '1.35rem' }}>
          <h3 style={{ margin: '0 0 1rem', fontSize: '1.1rem', fontWeight: 800 }}>Registered Stores Governance &amp; Module Toggles</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {stores.map((st) => (
              <div key={st.store_id} style={{ border: '1px solid #E2E8F0', borderRadius: '12px', padding: '1rem' }}>
                <div className="flex flex-wrap items-center justify-between gap-3" style={{ marginBottom: '0.75rem' }}>
                  <div>
                    <strong style={{ fontSize: '1rem', color: '#0B2348' }}>{st.business_name}</strong>{' '}
                    <span style={{ fontSize: '0.75rem', color: '#64748B' }}>({st.store_code} • Team: {st.teamCount}/5 Additional)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className="form-select"
                      style={{ width: 'auto', padding: '0.35rem 0.7rem', fontSize: '0.8rem' }}
                      value={st.subscription_plan_id || 'free'}
                      onChange={(e) => handleUpdateStoreConfig(st, { subscription_plan_id: e.target.value })}
                    >
                      {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    {st.status === 'approved' ? (
                      <button type="button" onClick={() => handleDecision(st.store_id, 'suspended')} className="btn btn-danger btn-xs">
                        Suspend Store
                      </button>
                    ) : (
                      <button type="button" onClick={() => handleDecision(st.store_id, 'approved')} className="btn btn-primary btn-xs">
                        Activate / Approve
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MODULE_LABELS.map((m) => {
                    const enabled = (st.enabled_modules || MODULE_LABELS.map((x) => x.key)).includes(m.key);
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => {
                          const cur = st.enabled_modules || MODULE_LABELS.map((x) => x.key);
                          const next = enabled ? cur.filter((k) => k !== m.key) : [...cur, m.key];
                          handleUpdateStoreConfig(st, { enabled_modules: next });
                        }}
                        className={`btn btn-xs ${enabled ? 'btn-secondary' : 'btn-outline'}`}
                        style={{ opacity: enabled ? 1 : 0.55 }}
                      >
                        {enabled ? '✓ ' : '+ '}
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Subscription Plans Configurator */}
      {subTab === 'plans' && (
        <div className="card" style={{ background: '#FFFFFF', borderRadius: '14px', padding: '1.35rem' }}>
          <h3 style={{ margin: '0 0 1rem', fontSize: '1.1rem', fontWeight: 800 }}>Configurable Subscription Plans</h3>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
            {plans.map((p) => (
              <div key={p.id} style={{ border: '1px solid #CBD5E1', borderRadius: '12px', padding: '1.1rem', background: '#F8FAFC' }}>
                <div className="flex justify-between items-center" style={{ marginBottom: '0.4rem' }}>
                  <strong style={{ fontSize: '1rem', color: '#0B2348' }}>{p.name}</strong>
                  <span className="badge badge-blue">{p.id}</span>
                </div>
                <p style={{ fontSize: '0.78rem', color: '#64748B', minHeight: '2.4rem' }}>{p.description}</p>
                <div style={{ fontSize: '0.8rem', color: '#1E293B', display: 'flex', flexDirection: 'column', gap: '0.25rem', marginBottom: '0.85rem' }}>
                  <div>Price: <strong>₹{p.priceMonthlyInr}/mo</strong> (₹{p.priceYearlyInr}/yr)</div>
                  <div>Max Stores/User: <strong>{p.maxStoresPerUser}</strong></div>
                  <div>Max Team/Store: <strong>{p.maxTeamMembersPerStore}</strong> (+ Owner)</div>
                  <div>Invoices/Mo: <strong>{p.monthlyInvoiceLimit < 0 ? 'Unlimited' : p.monthlyInvoiceLimit}</strong></div>
                  <div>Inventory SKUs: <strong>{p.maxInventoryItems < 0 ? 'Unlimited' : p.maxInventoryItems}</strong></div>
                </div>
                <button type="button" onClick={() => setEditingPlan({ ...p })} className="btn btn-outline btn-sm" style={{ width: '100%' }}>
                  Configure Plan Limits
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Platform Audit Trail */}
      {subTab === 'audit' && (
        <div className="card" style={{ background: '#FFFFFF', borderRadius: '14px', padding: '1.35rem' }}>
          <h3 style={{ margin: '0 0 1rem', fontSize: '1.1rem', fontWeight: 800 }}>Security &amp; Multi-Tenant Audit Logs</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}>
                  <th style={{ padding: '0.6rem' }}>Timestamp</th>
                  <th style={{ padding: '0.6rem' }}>Actor &amp; Role</th>
                  <th style={{ padding: '0.6rem' }}>Action</th>
                  <th style={{ padding: '0.6rem' }}>Store ID</th>
                  <th style={{ padding: '0.6rem' }}>Summary</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((l) => (
                  <tr key={l.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '0.55rem', whiteSpace: 'nowrap', color: '#64748B' }}>{new Date(l.timestamp).toLocaleString('en-IN')}</td>
                    <td style={{ padding: '0.55rem' }}>{l.actor_email} <span className="badge badge-slate">{l.actor_role}</span></td>
                    <td style={{ padding: '0.55rem', fontFamily: 'monospace', fontWeight: 700 }}>{l.action}</td>
                    <td style={{ padding: '0.55rem', fontFamily: 'monospace', fontSize: '0.72rem' }}>{l.store_id || '-'}</td>
                    <td style={{ padding: '0.55rem' }}>{l.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* KYC & Application Review Modal */}
      {selectedStore && (
        <div className="modal-overlay" onClick={() => setSelectedStore(null)}>
          <div className="modal-content" style={{ maxWidth: '720px', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center" style={{ marginBottom: '1rem', borderBottom: '1px solid #E2E8F0', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>Review Store Application: {selectedStore.business_name}</h3>
                <div style={{ fontSize: '0.78rem', color: '#64748B' }}>{selectedStore.store_code} • {selectedStore.owner_email}</div>
              </div>
              <button type="button" onClick={() => setSelectedStore(null)} className="btn btn-outline btn-xs">Close</button>
            </div>

            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.84rem', marginBottom: '1rem' }}>
              <div><strong>Owner:</strong> {selectedStore.owner_name} ({selectedStore.mobile})</div>
              <div><strong>Category / Type:</strong> {selectedStore.business_category} ({selectedStore.business_type})</div>
              <div><strong>GSTIN:</strong> {selectedStore.gstin || 'Not Provided'}</div>
              <div><strong>PAN:</strong> {selectedStore.pan || 'Not Provided'}</div>
              <div style={{ gridColumn: '1 / -1' }}><strong>Address:</strong> {selectedStore.address}, {selectedStore.city}, {selectedStore.district}, {selectedStore.state} - {selectedStore.pincode}</div>
            </div>

            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '0.85rem', marginBottom: '1rem' }}>
              <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: '0.5rem' }}>Uploaded KYC &amp; Brand Documents ({(selectedStore.documents || []).length}):</strong>
              {(selectedStore.documents || []).length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: '#64748B' }}>No documents attached.</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(selectedStore.documents || []).map((doc: any) => (
                    <a
                      key={doc.id}
                      href={erpService.getDocumentUrl(doc.id, selectedStore.store_id, true)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline btn-xs"
                    >
                      <FileText size={12} /> {doc.label || doc.original_filename}
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label className="form-label">Admin Review Note / Rejection Reason / Additional Document Request</label>
              <textarea
                className="form-textarea"
                rows={2}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Required when rejecting or requesting additional documents..."
              />
            </div>

            <div className="flex flex-wrap gap-2 justify-end">
              <button type="button" onClick={() => handleDecision(selectedStore.store_id, 'under_review')} className="btn btn-secondary btn-sm">
                Mark Under Review
              </button>
              <button type="button" onClick={() => handleDecision(selectedStore.store_id, 'additional_info_required')} className="btn btn-amber btn-sm">
                Request Additional Info
              </button>
              <button type="button" onClick={() => handleDecision(selectedStore.store_id, 'rejected')} className="btn btn-danger btn-sm">
                Reject Application
              </button>
              <button type="button" onClick={() => handleDecision(selectedStore.store_id, 'approved')} className="btn btn-primary btn-sm">
                <CheckCircle2 size={14} /> Approve Store
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Audited Store Analytics Modal */}
      {analyticsData && (
        <div className="modal-overlay" onClick={() => setAnalyticsData(null)}>
          <div className="modal-content" style={{ maxWidth: '520px', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 0.35rem', fontWeight: 800 }}>Audited Read-Only Analytics: {analyticsData.storeName}</h3>
            <p style={{ fontSize: '0.76rem', color: '#64748B', marginBottom: '1rem' }}>
              <Lock size={12} style={{ display: 'inline', verticalAlign: 'middle' }} /> This view has been recorded in the platform audit trail.
            </p>
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
              <div className="card" style={{ padding: '0.85rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B' }}>Total Sales</div><strong style={{ fontSize: '1.15rem' }}>₹{(analyticsData.totalSales || 0).toLocaleString('en-IN')}</strong></div>
              <div className="card" style={{ padding: '0.85rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B' }}>Payments Collected</div><strong style={{ fontSize: '1.15rem', color: '#059669' }}>₹{(analyticsData.totalPaymentsReceived || 0).toLocaleString('en-IN')}</strong></div>
              <div className="card" style={{ padding: '0.85rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B' }}>Expenses Recorded</div><strong style={{ fontSize: '1.15rem', color: '#DC2626' }}>₹{(analyticsData.totalExpenses || 0).toLocaleString('en-IN')}</strong></div>
              <div className="card" style={{ padding: '0.85rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B' }}>Invoices / Customers / SKUs</div><strong>{analyticsData.invoiceCount} / {analyticsData.customerCount} / {analyticsData.productCount}</strong></div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setAnalyticsData(null)} className="btn btn-primary btn-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Plan Editor Modal */}
      {editingPlan && (
        <div className="modal-overlay" onClick={() => setEditingPlan(null)}>
          <div className="modal-content" style={{ maxWidth: '520px', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 1rem', fontWeight: 800 }}>Configure Plan: {editingPlan.name}</h3>
            <form onSubmit={handleSavePlan} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label className="form-label">Plan Display Name</label>
                <input className="form-input" value={editingPlan.name} onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })} />
              </div>
              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Monthly Price (₹)</label>
                  <NumericInput min={0} emptyWhenZero className="form-input" value={editingPlan.priceMonthlyInr} onValueChange={(v) => setEditingPlan({ ...editingPlan, priceMonthlyInr: v })} />
                </div>
                <div>
                  <label className="form-label">Yearly Price (₹)</label>
                  <NumericInput min={0} emptyWhenZero className="form-input" value={editingPlan.priceYearlyInr} onValueChange={(v) => setEditingPlan({ ...editingPlan, priceYearlyInr: v })} />
                </div>
                <div>
                  <label className="form-label">Max Team Members (Max 5)</label>
                  <NumericInput max={5} min={0} allowDecimal={false} className="form-input" value={editingPlan.maxTeamMembersPerStore} onValueChange={(v) => setEditingPlan({ ...editingPlan, maxTeamMembersPerStore: Math.min(5, v) })} />
                </div>
                <div>
                  <label className="form-label">Invoices/Month (-1 = Unlimited)</label>
                  <NumericInput allowNegative allowDecimal={false} className="form-input" value={editingPlan.monthlyInvoiceLimit} onValueChange={(v) => setEditingPlan({ ...editingPlan, monthlyInvoiceLimit: v })} />
                </div>
                <div>
                  <label className="form-label">Max Inventory SKUs (-1 = Unlim)</label>
                  <NumericInput allowNegative allowDecimal={false} className="form-input" value={editingPlan.maxInventoryItems} onValueChange={(v) => setEditingPlan({ ...editingPlan, maxInventoryItems: v })} />
                </div>
                <div>
                  <label className="form-label">Storage Limit (MB)</label>
                  <NumericInput min={0} allowDecimal={false} className="form-input" value={editingPlan.storageLimitMb} onValueChange={(v) => setEditingPlan({ ...editingPlan, storageLimitMb: v })} />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingPlan(null)} className="btn btn-outline btn-sm">Cancel</button>
                <button type="submit" className="btn btn-primary btn-sm">Save Plan Configuration</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
