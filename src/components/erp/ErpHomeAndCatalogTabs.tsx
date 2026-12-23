import React, { useState } from 'react';
import {
  TrendingUp,
  Users,
  Package,
  AlertTriangle,
  Receipt,
  Download,
  Plus,
  Search,
  Edit3,
  Archive,
  Trash2,
  Eye,
  ArrowUpRight,
  ArrowDownRight,
  History,
  CheckCircle2,
} from 'lucide-react';
import {
  OfflineStore,
  ErpCustomer,
  ErpProduct,
  ErpCategory,
  ErpInventoryTransaction,
} from '../../types';
import { erpService } from '../../services/erpService';
import { INDIAN_STATES_GST } from '../../services/ebookService';
import { NumericInput } from '../common/NumericInput';

export const ErpHomeTab: React.FC<{
  data: any;
  period: string;
  onChangePeriod: (p: string, from?: string, to?: string) => void;
  onNavigateTab: (tab: any) => void;
}> = ({ data, period, onChangePeriod, onNavigateTab }) => {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const kpis = data?.kpis || {};
  const series: any[] = data?.monthlySeries || [];
  const maxVal = Math.max(1, ...series.map((s) => Math.max(s.sales || 0, s.expenses || 0)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Quick Counter Operations Bar */}
      <div className="card flex flex-wrap items-center justify-between gap-2" style={{ padding: '0.85rem 1.25rem', background: 'linear-gradient(90deg, #FDF4F9 0%, #EFF6FF 100%)', border: '1px solid #E2E8F0' }}>
        <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0B2348' }}>Quick Store Actions</div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onNavigateTab('invoices')} className="btn btn-primary btn-xs"><Receipt size={13} /> + New GST Invoice</button>
          <button type="button" onClick={() => onNavigateTab('quotes')} className="btn btn-secondary btn-xs">+ New Quotation</button>
          <button type="button" onClick={() => onNavigateTab('customers')} className="btn btn-outline btn-xs"><Users size={13} /> + Add Customer</button>
          <button type="button" onClick={() => onNavigateTab('inventory')} className="btn btn-outline btn-xs"><Package size={13} /> + Add Stock / Item</button>
          <button type="button" onClick={() => onNavigateTab('payments')} className="btn btn-outline btn-xs">Record Payment</button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="card flex flex-wrap items-center justify-between gap-3" style={{ padding: '0.9rem 1.25rem' }}>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'day', label: 'Today' },
            { id: 'week', label: 'This Week' },
            { id: 'month', label: 'This Month' },
            { id: 'quarter', label: 'This Quarter' },
            { id: 'year', label: 'This Year' },
            { id: 'all', label: 'All Time' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => { setFromDate(''); setToDate(''); onChangePeriod(p.id); }}
              className={`btn btn-xs ${period === p.id && !fromDate ? 'btn-primary' : 'btn-outline'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" className="form-input" style={{ width: 'auto', padding: '0.3rem 0.5rem', fontSize: '0.78rem' }} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <span style={{ fontSize: '0.75rem', color: '#64748B' }}>to</span>
          <input type="date" className="form-input" style={{ width: 'auto', padding: '0.3rem 0.5rem', fontSize: '0.78rem' }} value={toDate} onChange={(e) => setToDate(e.target.value)} />
          <button type="button" onClick={() => onChangePeriod('custom', fromDate, toDate)} className="btn btn-secondary btn-xs">
            Apply Range
          </button>
        </div>
      </div>

      {/* 10 Core KPIs */}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.9rem' }}>
        {[
          { label: 'Total Sales (Incl. GST)', value: `₹${(kpis.totalSales || 0).toLocaleString('en-IN')}`, color: '#0B2348' },
          { label: 'Total Purchases / Expenses', value: `₹${(kpis.totalPurchases || 0).toLocaleString('en-IN')}`, color: '#BE123C' },
          { label: 'Taxable Revenue', value: `₹${(kpis.totalRevenue || 0).toLocaleString('en-IN')}`, color: '#059669' },
          { label: 'Outstanding Receivables', value: `₹${(kpis.outstandingReceivables || 0).toLocaleString('en-IN')}`, color: '#D97706' },
          { label: 'Outstanding Payables', value: `₹${(kpis.outstandingPayables || 0).toLocaleString('en-IN')}`, color: '#9333EA' },
          { label: 'Total Customers', value: kpis.totalCustomers || 0, color: '#0284C7', click: () => onNavigateTab('customers') },
          { label: 'Total Items / Products', value: kpis.totalItems || 0, color: '#0B2348', click: () => onNavigateTab('inventory') },
          { label: 'Low Stock Alerts', value: kpis.lowStockCount || 0, color: (kpis.lowStockCount || 0) > 0 ? '#DC2626' : '#059669', click: () => onNavigateTab('inventory') },
          { label: 'Invoices Generated', value: kpis.totalInvoices || 0, color: '#5B2C48', click: () => onNavigateTab('invoices') },
          { label: 'Pending Payment Invoices', value: kpis.pendingPaymentsCount || 0, color: '#D97706', click: () => onNavigateTab('payments') },
        ].map((k) => (
          <div
            key={k.label}
            onClick={k.click}
            className="card"
            style={{ padding: '1rem', cursor: k.click ? 'pointer' : 'default' }}
          >
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>{k.label}</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 900, color: k.color, marginTop: '0.25rem' }}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Monthly Revenue Chart + Low Stock */}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '1.25rem' }}>
        <div className="card" style={{ padding: '1.25rem' }}>
          <div className="flex items-center justify-between" style={{ marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <TrendingUp size={17} color="#0875E1" /> Monthly Sales vs Expenses Analytics
            </h3>
            <span style={{ fontSize: '0.74rem', color: '#64748B' }}>Last 6 Months</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '0.75rem', height: '180px', paddingTop: '1rem', borderBottom: '1px solid #E2E8F0' }}>
            {series.map((bar) => (
              <div key={bar.month} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem', height: '100%', justifyContent: 'flex-end' }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', width: '100%', justifyContent: 'center', height: '140px' }}>
                  <div
                    title={`Sales: ₹${bar.sales.toLocaleString('en-IN')}`}
                    style={{
                      width: '14px',
                      height: `${Math.max(4, Math.round((bar.sales / maxVal) * 135))}px`,
                      background: 'linear-gradient(180deg, #0875E1 0%, #5B2C48 100%)',
                      borderRadius: '4px 4px 0 0',
                    }}
                  />
                  <div
                    title={`Expenses: ₹${bar.expenses.toLocaleString('en-IN')}`}
                    style={{
                      width: '14px',
                      height: `${Math.max(4, Math.round((bar.expenses / maxVal) * 135))}px`,
                      background: '#F59E0B',
                      borderRadius: '4px 4px 0 0',
                    }}
                  />
                </div>
                <div style={{ fontSize: '0.7rem', color: '#475569', fontWeight: 700 }}>{bar.label}</div>
              </div>
            ))}
          </div>
          <div className="flex gap-4" style={{ marginTop: '0.6rem', fontSize: '0.75rem', color: '#475569' }}>
            <span className="flex items-center gap-1"><span style={{ width: '10px', height: '10px', background: '#0875E1', borderRadius: '2px', display: 'inline-block' }} /> Sales</span>
            <span className="flex items-center gap-1"><span style={{ width: '10px', height: '10px', background: '#F59E0B', borderRadius: '2px', display: 'inline-block' }} /> Expenses / Purchases</span>
          </div>
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <AlertTriangle size={17} color="#D97706" /> Low Stock Inventory Alerts ({(data?.lowStockProducts || []).length})
          </h3>
          {(data?.lowStockProducts || []).length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: '#059669', background: '#ECFDF5', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 600 }}>
              <CheckCircle2 size={18} style={{ display: 'inline', marginRight: '0.35rem' }} /> All inventory levels are healthy!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '210px', overflowY: 'auto' }}>
              {(data?.lowStockProducts || []).map((p: ErpProduct) => (
                <div key={p.id} className="flex justify-between items-center" style={{ padding: '0.55rem 0.75rem', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '8px', fontSize: '0.8rem' }}>
                  <div>
                    <strong style={{ color: '#92400E' }}>{p.name}</strong>
                    <div style={{ fontSize: '0.72rem', color: '#B45309' }}>SKU: {p.sku} • Min Alert: {p.min_stock_alert} {p.unit}</div>
                  </div>
                  <span style={{ fontWeight: 900, color: '#DC2626' }}>{p.current_stock} {p.unit} left</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions & Audit Activity */}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '1.25rem' }}>
        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 800 }}>Recent Transactions</h3>
          {(data?.recentTransactions || []).length === 0 ? (
            <div style={{ color: '#64748B', fontSize: '0.84rem' }}>No transactions yet. Create an invoice or expense to begin.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {(data?.recentTransactions || []).map((t: any, i: number) => (
                <div key={t.id + i} className="flex justify-between items-center" style={{ padding: '0.5rem 0', borderBottom: '1px solid #F1F5F9', fontSize: '0.82rem' }}>
                  <div>
                    <span className="badge badge-slate" style={{ fontSize: '0.65rem', marginRight: '0.4rem' }}>{t.type}</span>
                    <strong>{t.number}</strong> • {t.party}
                    <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{t.date}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <strong style={{ color: t.type === 'Expense' ? '#DC2626' : '#059669' }}>
                      {t.type === 'Expense' ? '-' : '+'}₹{Number(t.amount || 0).toLocaleString('en-IN')}
                    </strong>
                    <div style={{ fontSize: '0.7rem', color: '#64748B' }}>{t.status}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 800 }}>Recent Team Activities</h3>
          {(data?.recentActivities || []).length === 0 ? (
            <div style={{ color: '#64748B', fontSize: '0.84rem' }}>Activity audit logs will appear here.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {(data?.recentActivities || []).slice(0, 8).map((a: any) => (
                <div key={a.id} style={{ padding: '0.45rem 0', borderBottom: '1px solid #F1F5F9', fontSize: '0.8rem' }}>
                  <div style={{ fontWeight: 600, color: '#0B2348' }}>{a.summary}</div>
                  <div style={{ fontSize: '0.7rem', color: '#64748B' }}>
                    {a.actor_email} ({a.actor_role}) • {new Date(a.timestamp).toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ===========================================================================
// B. CUSTOMERS TAB
// ===========================================================================
export const ErpCustomersTab: React.FC<{
  store: OfflineStore;
  customers: ErpCustomer[];
  onRefresh: () => Promise<void>;
  onToast: (m: string) => void;
}> = ({ store, customers, onRefresh, onToast }) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ErpCustomer | null>(null);
  const [ledgerTarget, setLedgerTarget] = useState<{ customer: ErpCustomer; ledger: any } | null>(null);
  const [page, setPage] = useState(1);

  const [form, setForm] = useState({
    name: '', company_name: '', mobile: '', email: '', billing_address: '', shipping_address: '',
    state: store.state, pincode: '', gstin: '', customer_type: 'retail' as any, opening_balance: 0, notes: '',
  });

  const openNew = () => {
    setEditing(null);
    setForm({ name: '', company_name: '', mobile: '', email: '', billing_address: '', shipping_address: '', state: store.state, pincode: '', gstin: '', customer_type: 'retail', opening_balance: 0, notes: '' });
    setModalOpen(true);
  };

  const openEdit = (c: ErpCustomer) => {
    setEditing(c);
    setForm({
      name: c.name, company_name: c.company_name || '', mobile: c.mobile, email: c.email || '',
      billing_address: c.billing_address, shipping_address: c.shipping_address || '', state: c.state,
      pincode: c.pincode || '', gstin: c.gstin || '', customer_type: c.customer_type, opening_balance: c.opening_balance, notes: c.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await erpService.updateCustomer(store.store_id, { id: editing.id, ...form });
        onToast(`Customer "${form.name}" updated.`);
      } else {
        await erpService.createCustomer(store.store_id, form);
        onToast(`Customer "${form.name}" added.`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      onToast(err?.message || 'Error saving customer.');
    }
  };

  const openLedger = async (c: ErpCustomer) => {
    try {
      const res = await erpService.getCustomerLedger(store.store_id, c.id);
      setLedgerTarget({ customer: c, ledger: res.ledger });
    } catch (err: any) {
      onToast(err?.message || 'Failed to load customer ledger.');
    }
  };

  const filtered = customers.filter((c) => {
    if (!showArchived && c.status === 'archived') return false;
    if (typeFilter !== 'all' && c.customer_type !== typeFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [c.name, c.company_name, c.mobile, c.email, c.gstin].some((v) => String(v || '').toLowerCase().includes(q));
  });
  const perPage = 10;
  const paged = filtered.slice((page - 1) * perPage, page * perPage);

  return (
    <div className="card" style={{ padding: '1.35rem' }}>
      <div className="flex flex-wrap items-center justify-between gap-3" style={{ marginBottom: '1rem' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Users size={18} color="#5B2C48" /> Customers &amp; Receivable Ledgers ({filtered.length})
          </h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={erpService.getReportExportUrl('customers', 'csv', store.store_id)} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
            <Download size={14} /> Export CSV
          </a>
          <button type="button" onClick={openNew} className="btn btn-primary btn-sm">
            <Plus size={14} /> Add Customer
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2" style={{ marginBottom: '1rem' }}>
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
          <input className="form-input" style={{ paddingLeft: '2.1rem' }} placeholder="Search name, company, mobile, GSTIN..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <select className="form-select" style={{ width: 'auto' }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">All Types</option>
          <option value="retail">Retail</option>
          <option value="wholesale">Wholesale</option>
          <option value="corporate">Corporate</option>
          <option value="distributor">Distributor</option>
        </select>
        <label className="flex items-center gap-1.5" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show Archived
        </label>
      </div>

      {paged.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2.5rem', color: '#64748B' }}>No customers found. Add your first customer to start billing!</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', textAlign: 'left', borderBottom: '1px solid #E2E8F0' }}>
                <th style={{ padding: '0.65rem' }}>Customer / Company</th>
                <th style={{ padding: '0.65rem' }}>Contact</th>
                <th style={{ padding: '0.65rem' }}>State / GSTIN</th>
                <th style={{ padding: '0.65rem' }}>Type</th>
                <th style={{ padding: '0.65rem', textAlign: 'right' }}>Outstanding</th>
                <th style={{ padding: '0.65rem' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((c) => (
                <tr key={c.id} style={{ borderBottom: '1px solid #F1F5F9', opacity: c.status === 'archived' ? 0.55 : 1 }}>
                  <td style={{ padding: '0.65rem' }}>
                    <strong style={{ color: '#0B2348' }}>{c.name}</strong>
                    {c.company_name && <div style={{ fontSize: '0.74rem', color: '#64748B' }}>{c.company_name}</div>}
                  </td>
                  <td style={{ padding: '0.65rem' }}>
                    <div>{c.mobile}</div>
                    {c.email && <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{c.email}</div>}
                  </td>
                  <td style={{ padding: '0.65rem' }}>
                    <div>{c.state} ({c.state_code})</div>
                    <div style={{ fontFamily: 'monospace', fontSize: '0.74rem' }}>{c.gstin || 'URD'}</div>
                  </td>
                  <td style={{ padding: '0.65rem' }}><span className="badge badge-slate">{c.customer_type}</span></td>
                  <td style={{ padding: '0.65rem', textAlign: 'right', fontWeight: 800, color: c.outstanding_balance > 0 ? '#D97706' : '#059669' }}>
                    ₹{(c.outstanding_balance || 0).toLocaleString('en-IN')}
                  </td>
                  <td style={{ padding: '0.65rem' }}>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => openLedger(c)} className="btn btn-secondary btn-xs"><Eye size={12} /> Ledger</button>
                      <button type="button" onClick={() => openEdit(c)} className="btn btn-outline btn-xs"><Edit3 size={12} /> Edit</button>
                      <button
                        type="button"
                        onClick={async () => {
                          await erpService.archiveOrDeleteCustomer(store.store_id, c.id, false);
                          onToast(c.status === 'archived' ? `Customer "${c.name}" restored.` : `Customer "${c.name}" archived.`);
                          await onRefresh();
                        }}
                        className="btn btn-outline btn-xs"
                        title={c.status === 'archived' ? 'Restore Customer' : 'Archive Customer'}
                      >
                        <Archive size={12} /> {c.status === 'archived' ? 'Restore' : 'Archive'}
                      </button>
                      {c.status === 'archived' && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Permanently delete archived customer "${c.name}"?`)) return;
                            await erpService.archiveOrDeleteCustomer(store.store_id, c.id, true);
                            onToast(`Customer "${c.name}" deleted.`);
                            await onRefresh();
                          }}
                          className="btn btn-outline btn-xs"
                          style={{ color: '#DC2626' }}
                          title="Delete Permanently"
                        >
                          <Trash2 size={12} />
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

      {filtered.length > perPage && (
        <div className="flex justify-end gap-2" style={{ marginTop: '0.85rem' }}>
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="btn btn-outline btn-xs">Prev</button>
          <span style={{ fontSize: '0.78rem', padding: '0.25rem 0.5rem' }}>Page {page} of {Math.ceil(filtered.length / perPage)}</span>
          <button type="button" disabled={page >= Math.ceil(filtered.length / perPage)} onClick={() => setPage((p) => p + 1)} className="btn btn-outline btn-xs">Next</button>
        </div>
      )}

      {/* Add/Edit Customer Modal */}
      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '640px', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 1rem', fontWeight: 800 }}>{editing ? 'Edit Customer' : 'Add New Customer'}</h3>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div><label className="form-label">Customer Name *</label><input className="form-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div><label className="form-label">Company Name</label><input className="form-input" value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} /></div>
                <div><label className="form-label">Mobile Number *</label><input type="tel" name="erp_customer_mobile" autoComplete="off" className="form-input" placeholder="Enter 10-digit mobile number" required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} /></div>
                <div><label className="form-label">Email Address</label><input type="email" className="form-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
                <div><label className="form-label">Customer Type</label>
                  <select className="form-select" value={form.customer_type} onChange={(e) => setForm({ ...form, customer_type: e.target.value as any })}>
                    <option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="corporate">Corporate</option><option value="distributor">Distributor</option>
                  </select>
                </div>
                <div><label className="form-label">GSTIN (Optional)</label><input className="form-input" maxLength={15} style={{ textTransform: 'uppercase' }} value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} /></div>
                <div><label className="form-label">State</label>
                  <select className="form-select" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })}>
                    {INDIAN_STATES_GST.map((s) => <option key={s.code} value={s.name}>{s.name} ({s.code})</option>)}
                  </select>
                </div>
                <div><label className="form-label">Opening Balance (₹)</label><NumericInput emptyWhenZero className="form-input" disabled={Boolean(editing)} value={form.opening_balance} onValueChange={(v) => setForm({ ...form, opening_balance: v })} /></div>
              </div>
              <div><label className="form-label">Billing Address</label><input className="form-input" value={form.billing_address} onChange={(e) => setForm({ ...form, billing_address: e.target.value })} /></div>
              <div><label className="form-label">Shipping Address</label><input className="form-input" value={form.shipping_address} onChange={(e) => setForm({ ...form, shipping_address: e.target.value })} /></div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="btn btn-outline btn-sm">Cancel</button>
                <button type="submit" className="btn btn-primary btn-sm">Save Customer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Ledger Modal */}
      {ledgerTarget && (
        <div className="modal-overlay" onClick={() => setLedgerTarget(null)}>
          <div className="modal-content" style={{ maxWidth: '700px', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center" style={{ marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontWeight: 800 }}>Customer Ledger: {ledgerTarget.customer.name}</h3>
              <button type="button" onClick={() => setLedgerTarget(null)} className="btn btn-outline btn-xs">Close</button>
            </div>
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
              <div className="card" style={{ padding: '0.75rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B' }}>Opening Balance</div><strong>₹{(ledgerTarget.customer.opening_balance || 0).toLocaleString('en-IN')}</strong></div>
              <div className="card" style={{ padding: '0.75rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B' }}>Outstanding Due</div><strong style={{ color: '#D97706' }}>₹{(ledgerTarget.customer.outstanding_balance || 0).toLocaleString('en-IN')}</strong></div>
              <div className="card" style={{ padding: '0.75rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B' }}>Advance Credit</div><strong style={{ color: '#059669' }}>₹{(ledgerTarget.customer.advance_credit || 0).toLocaleString('en-IN')}</strong></div>
            </div>
            <strong style={{ fontSize: '0.84rem' }}>Invoices ({(ledgerTarget.ledger?.invoices || []).length})</strong>
            <div style={{ maxHeight: '200px', overflowY: 'auto', marginBottom: '0.75rem', fontSize: '0.8rem' }}>
              {(ledgerTarget.ledger?.invoices || []).map((i: any) => (
                <div key={i.id} className="flex justify-between" style={{ padding: '0.4rem 0', borderBottom: '1px solid #F1F5F9' }}>
                  <span>{i.invoice_number} ({i.invoice_date})</span>
                  <span>Total: ₹{i.grand_total} • Balance: <strong>₹{i.balance_due}</strong></span>
                </div>
              ))}
            </div>
            <strong style={{ fontSize: '0.84rem' }}>Payments ({(ledgerTarget.ledger?.payments || []).length})</strong>
            <div style={{ maxHeight: '160px', overflowY: 'auto', fontSize: '0.8rem' }}>
              {(ledgerTarget.ledger?.payments || []).map((p: any) => (
                <div key={p.id} className="flex justify-between" style={{ padding: '0.4rem 0', borderBottom: '1px solid #F1F5F9' }}>
                  <span>{p.receipt_number} ({p.payment_date} via {p.payment_mode})</span>
                  <strong style={{ color: '#059669' }}>₹{p.amount_received}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ===========================================================================
// C. INVENTORY & ITEMS TAB
// ===========================================================================
export const ErpInventoryTab: React.FC<{
  store: OfflineStore;
  products: ErpProduct[];
  categories: ErpCategory[];
  transactions: ErpInventoryTransaction[];
  valuation: { totalUnits: number; purchaseValue: number; retailValue: number };
  onRefresh: () => Promise<void>;
  onToast: (m: string) => void;
}> = ({ store, products, categories, transactions, valuation, onRefresh, onToast }) => {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ErpProduct | null>(null);
  const [stockModal, setStockModal] = useState<{ prod: ErpProduct; txn_type: 'stock_in' | 'stock_out' | 'adjustment'; quantity: number; notes: string } | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const [form, setForm] = useState({
    item_type: 'product' as 'product' | 'service',
    name: '', sku: '', barcode: '', image_url: '', category_name: categories[0]?.name || 'General Merchandise',
    brand: '', hsn_sac: '4820', gst_rate: 18, purchase_price: 0, selling_price: 0, wholesale_price: 0, retail_price: 0,
    opening_stock: 0, min_stock_alert: 5, unit: 'PCS', description: '',
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await erpService.updateProduct(store.store_id, { id: editing.id, ...form });
        onToast(`Updated "${form.name}".`);
      } else {
        await erpService.createProduct(store.store_id, form);
        onToast(`Added "${form.name}" to inventory.`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      onToast(err?.message || 'Failed to save item.');
    }
  };

  const handleStockAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockModal) return;
    try {
      await erpService.adjustStock(store.store_id, {
        product_id: stockModal.prod.id,
        txn_type: stockModal.txn_type,
        quantity: stockModal.quantity,
        notes: stockModal.notes,
      });
      onToast(`Stock updated for "${stockModal.prod.name}".`);
      setStockModal(null);
      await onRefresh();
    } catch (err: any) {
      onToast(err?.message || 'Failed to update stock.');
    }
  };

  const filtered = products.filter((p) => {
    if (lowStockOnly && !(p.item_type === 'product' && p.current_stock <= (p.min_stock_alert || 0))) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [p.name, p.sku, p.barcode, p.brand, p.category_name, p.hsn_sac].some((v) => String(v || '').toLowerCase().includes(q));
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Valuation Bar */}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
        <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>TOTAL UNITS IN STOCK</div><strong style={{ fontSize: '1.3rem' }}>{valuation.totalUnits}</strong></div>
        <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>INVENTORY COST VALUE</div><strong style={{ fontSize: '1.3rem', color: '#0B2348' }}>₹{valuation.purchaseValue.toLocaleString('en-IN')}</strong></div>
        <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>RETAIL SALE VALUE</div><strong style={{ fontSize: '1.3rem', color: '#059669' }}>₹{valuation.retailValue.toLocaleString('en-IN')}</strong></div>
      </div>

      <div className="card" style={{ padding: '1.35rem' }}>
        <div className="flex flex-wrap items-center justify-between gap-3" style={{ marginBottom: '1rem' }}>
          <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Package size={18} color="#5B2C48" /> Items, Pricing &amp; Stock Ledger ({filtered.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowHistory(!showHistory)} className="btn btn-outline btn-sm">
              <History size={14} /> {showHistory ? 'Show Items Catalog' : `Stock Movement History (${transactions.length})`}
            </button>
            <a href={erpService.getReportExportUrl('inventory', 'csv', store.store_id)} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
              <Download size={14} /> Export CSV
            </a>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm({ item_type: 'product', name: '', sku: '', barcode: '', image_url: '', category_name: categories[0]?.name || 'General Merchandise', brand: '', hsn_sac: '4820', gst_rate: 18, purchase_price: 0, selling_price: 0, wholesale_price: 0, retail_price: 0, opening_stock: 0, min_stock_alert: 5, unit: 'PCS', description: '' });
                setModalOpen(true);
              }}
              className="btn btn-primary btn-sm"
            >
              <Plus size={14} /> Add Product / Service
            </button>
          </div>
        </div>

        {/* Quick Category Bar */}
        <div className="flex flex-wrap items-center gap-2" style={{ marginBottom: '1rem' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
            <input className="form-input" style={{ paddingLeft: '2.1rem' }} placeholder="Search SKU, barcode, name, HSN..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <label className="flex items-center gap-1.5" style={{ fontSize: '0.8rem', fontWeight: 700, color: lowStockOnly ? '#DC2626' : '#334155' }}>
            <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} /> Low Stock Only
          </label>
          <input className="form-input" style={{ width: '170px' }} placeholder="New category name" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} />
          <button
            type="button"
            onClick={async () => {
              if (!newCatName.trim()) return;
              await erpService.createCategory(store.store_id, newCatName.trim());
              setNewCatName('');
              await onRefresh();
              onToast('Category added.');
            }}
            className="btn btn-secondary btn-sm"
          >
            + Category
          </button>
        </div>

        {showHistory ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead><tr style={{ background: '#F8FAFC', textAlign: 'left', borderBottom: '1px solid #E2E8F0' }}><th style={{ padding: '0.6rem' }}>Date</th><th style={{ padding: '0.6rem' }}>Product</th><th style={{ padding: '0.6rem' }}>Type</th><th style={{ padding: '0.6rem', textAlign: 'right' }}>Delta</th><th style={{ padding: '0.6rem', textAlign: 'right' }}>Stock After</th><th style={{ padding: '0.6rem' }}>Notes</th></tr></thead>
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '0.55rem' }}>{new Date(t.created_at).toLocaleString('en-IN')}</td>
                    <td style={{ padding: '0.55rem', fontWeight: 700 }}>{t.product_name}</td>
                    <td style={{ padding: '0.55rem' }}><span className="badge badge-slate">{t.txn_type}</span></td>
                    <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 800, color: t.qty_delta >= 0 ? '#059669' : '#DC2626' }}>{t.qty_delta >= 0 ? '+' : ''}{t.qty_delta}</td>
                    <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 700 }}>{t.stock_after}</td>
                    <td style={{ padding: '0.55rem', color: '#64748B' }}>{t.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', textAlign: 'left', borderBottom: '1px solid #E2E8F0' }}>
                  <th style={{ padding: '0.65rem' }}>Item &amp; SKU</th>
                  <th style={{ padding: '0.65rem' }}>HSN / GST</th>
                  <th style={{ padding: '0.65rem', textAlign: 'right' }}>Purchase</th>
                  <th style={{ padding: '0.65rem', textAlign: 'right' }}>Selling / Wholesale</th>
                  <th style={{ padding: '0.65rem', textAlign: 'right' }}>Current Stock</th>
                  <th style={{ padding: '0.65rem' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const low = p.item_type === 'product' && p.current_stock <= (p.min_stock_alert || 0);
                  return (
                    <tr key={p.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '0.65rem' }}>
                        <strong style={{ color: '#0B2348' }}>{p.name}</strong>
                        <div style={{ fontSize: '0.73rem', color: '#64748B' }}>{p.sku} • {p.category_name} {p.brand ? `• ${p.brand}` : ''}</div>
                      </td>
                      <td style={{ padding: '0.65rem' }}>{p.hsn_sac} • <strong>{p.gst_rate}%</strong></td>
                      <td style={{ padding: '0.65rem', textAlign: 'right' }}>₹{p.purchase_price}</td>
                      <td style={{ padding: '0.65rem', textAlign: 'right' }}><strong>₹{p.selling_price}</strong> / ₹{p.wholesale_price}</td>
                      <td style={{ padding: '0.65rem', textAlign: 'right' }}>
                        {p.item_type === 'service' ? (
                          <span className="badge badge-blue">Service</span>
                        ) : (
                          <span style={{ fontWeight: 800, color: low ? '#DC2626' : '#059669' }}>
                            {p.current_stock} {p.unit} {low ? '⚠️' : ''}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.65rem' }}>
                        <div className="flex flex-wrap gap-1.5">
                          {p.item_type === 'product' && (
                            <>
                              <button type="button" onClick={() => setStockModal({ prod: p, txn_type: 'stock_in', quantity: 10, notes: 'Stock In' })} className="btn btn-secondary btn-xs">
                                <ArrowUpRight size={12} /> In
                              </button>
                              <button type="button" onClick={() => setStockModal({ prod: p, txn_type: 'stock_out', quantity: 1, notes: 'Stock Out' })} className="btn btn-outline btn-xs">
                                <ArrowDownRight size={12} /> Out
                              </button>
                            </>
                          )}
                          <button type="button" onClick={() => { setEditing(p); setForm({ ...p, brand: p.brand || '', barcode: p.barcode || '', image_url: p.image_url || '', description: p.description || '' }); setModalOpen(true); }} className="btn btn-outline btn-xs">
                            <Edit3 size={12} />
                          </button>
                          <button type="button" onClick={async () => { if (!window.confirm(`Delete item "${p.name}" from inventory?`)) return; await erpService.deleteProduct(store.store_id, p.id); onToast(`Deleted "${p.name}".`); await onRefresh(); }} className="btn btn-outline btn-xs" style={{ color: '#DC2626' }}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Product Modal */}
      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '660px', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 1rem', fontWeight: 800 }}>{editing ? 'Edit Product / Service' : 'Add Product / Service'}</h3>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div><label className="form-label">Item Type</label>
                  <select className="form-select" value={form.item_type} onChange={(e) => setForm({ ...form, item_type: e.target.value as any })}>
                    <option value="product">Physical Product (Tracked Stock)</option>
                    <option value="service">Service (No Stock Tracking)</option>
                  </select>
                </div>
                <div><label className="form-label">Item Name *</label><input className="form-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div>
                  <label className="form-label flex justify-between items-center">
                    <span>SKU</span>
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, sku: `SKU-${Date.now().toString().slice(-5)}`, barcode: f.barcode || `890${Date.now().toString().slice(-9)}` }))}
                      style={{ background: 'none', border: 'none', color: '#5B2C48', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                    >
                      Auto-Generate
                    </button>
                  </label>
                  <input className="form-input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
                </div>
                <div><label className="form-label">Barcode</label><input className="form-input" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} /></div>
                <div><label className="form-label">Category</label>
                  <select className="form-select" value={form.category_name} onChange={(e) => setForm({ ...form, category_name: e.target.value })}>
                    {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
                <div><label className="form-label">Brand</label><input className="form-input" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></div>
                <div><label className="form-label">HSN / SAC Code</label><input className="form-input" value={form.hsn_sac} onChange={(e) => setForm({ ...form, hsn_sac: e.target.value })} /></div>
                <div><label className="form-label">GST Rate (%)</label>
                  <select className="form-select" value={form.gst_rate} onChange={(e) => setForm({ ...form, gst_rate: Number(e.target.value) })}>
                    {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}% GST</option>)}
                  </select>
                </div>
                <div><label className="form-label">Purchase Price (₹)</label><NumericInput emptyWhenZero min={0} className="form-input" value={form.purchase_price} onValueChange={(v) => setForm({ ...form, purchase_price: v })} /></div>
                <div><label className="form-label">Selling / Retail Price (₹)</label><NumericInput emptyWhenZero min={0} className="form-input" value={form.selling_price} onValueChange={(v) => setForm({ ...form, selling_price: v, retail_price: v })} /></div>
                <div><label className="form-label">Wholesale Price (₹)</label><NumericInput emptyWhenZero min={0} className="form-input" value={form.wholesale_price} onValueChange={(v) => setForm({ ...form, wholesale_price: v })} /></div>
                <div><label className="form-label">Unit (PCS/BOX/KG/REAM)</label><input className="form-input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div>
                {!editing && form.item_type === 'product' && (
                  <div><label className="form-label">Opening Stock</label><NumericInput emptyWhenZero min={0} className="form-input" value={form.opening_stock} onValueChange={(v) => setForm({ ...form, opening_stock: v })} /></div>
                )}
                <div><label className="form-label">Minimum Stock Alert</label><NumericInput min={0} className="form-input" value={form.min_stock_alert} onValueChange={(v) => setForm({ ...form, min_stock_alert: v })} /></div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="btn btn-outline btn-sm">Cancel</button>
                <button type="submit" className="btn btn-primary btn-sm">Save Item</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {stockModal && (
        <div className="modal-overlay" onClick={() => setStockModal(null)}>
          <div className="modal-content" style={{ maxWidth: '420px', padding: '1.35rem' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 0.75rem', fontWeight: 800 }}>Adjust Stock: {stockModal.prod.name}</h3>
            <div style={{ fontSize: '0.82rem', color: '#64748B', marginBottom: '0.75rem' }}>
              Current Balance: <strong>{stockModal.prod.current_stock} {stockModal.prod.unit}</strong>
            </div>
            <form onSubmit={handleStockAdjust} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <select className="form-select" value={stockModal.txn_type} onChange={(e) => setStockModal({ ...stockModal, txn_type: e.target.value as any })}>
                <option value="stock_in">Stock In (+ Add Purchase/Restock)</option>
                <option value="stock_out">Stock Out (- Deduct Damaged/Used)</option>
                <option value="adjustment">Manual Delta Adjustment (+/-)</option>
              </select>
              <NumericInput min={0.01} className="form-input" required value={stockModal.quantity} onValueChange={(v) => setStockModal({ ...stockModal, quantity: v })} placeholder="Quantity" />
              <input className="form-input" value={stockModal.notes} onChange={(e) => setStockModal({ ...stockModal, notes: e.target.value })} placeholder="Reason / Reference" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setStockModal(null)} className="btn btn-outline btn-sm">Cancel</button>
                <button type="submit" className="btn btn-primary btn-sm">Apply Stock Update</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
