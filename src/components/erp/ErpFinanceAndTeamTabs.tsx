import React, { useState, useEffect } from 'react';
import {
  Wallet,
  Clock,
  FileSpreadsheet,
  BarChart3,
  Users,
  Settings,
  Plus,
  Trash2,
  Play,
  Square,
  Download,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  KeyRound,
} from 'lucide-react';
import {
  OfflineStore,
  ErpExpense,
  ErpProject,
  ErpTimeEntry,
  StoreMembership,
  ErpStoreSettings,
  ErpAuditLog,
  ErpModuleKey,
  ErpPermissionAction,
} from '../../types';
import { erpService } from '../../services/erpService';
import { NumericInput } from '../common/NumericInput';
import { INDIAN_STATES_GST } from '../../services/ebookService';

const EXPENSE_CATEGORIES = [
  'Stock / Raw Material Purchase',
  'Rent & Utilities',
  'Logistics & Freight',
  'Staff Salaries',
  'Marketing & Advertising',
  'Office Supplies',
  'Equipment & Maintenance',
  'Professional Fees',
  'Other Expense',
];

// ===========================================================================
// J. EXPENSES TAB
// ===========================================================================
export const ErpExpensesTab: React.FC<{
  store: OfflineStore;
  expenses: ErpExpense[];
  onRefresh: () => Promise<void>;
  onToast: (m: string) => void;
}> = ({ store, expenses, onRefresh, onToast }) => {
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'payable'>('all');
  const [form, setForm] = useState({
    category: EXPENSE_CATEGORIES[0],
    vendor_name: '',
    vendor_gstin: '',
    expense_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'Bank Transfer',
    taxable_amount: 0,
    gst_rate: 18,
    itc_eligible: true,
    is_recurring: false,
    status: 'paid' as 'paid' | 'payable',
    notes: '',
    bill_filename: '',
    bill_mime: '',
    bill_base64: '',
  });

  const handleBillFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setForm((p) => ({
        ...p,
        bill_filename: file.name,
        bill_mime: file.type || 'application/pdf',
        bill_base64: String(reader.result || ''),
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await erpService.createExpense(store.store_id, form);
      onToast('Expense recorded successfully.');
      setCreating(false);
      await onRefresh();
    } catch (err: any) { onToast(err?.message || 'Error saving expense.'); }
  };

  const totalExp = expenses.reduce((s, e) => s + (e.total_amount || 0), 0);
  const totalPayable = expenses.filter((e) => e.status === 'payable').reduce((s, e) => s + (e.total_amount || 0), 0);
  const totalItc = expenses.filter((e) => e.itc_eligible).reduce((s, e) => s + (e.gst_amount || 0), 0);
  const filteredExpenses = expenses.filter((e) => {
    if (statusFilter !== 'all' && e.status !== statusFilter) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [e.category, e.vendor_name, e.vendor_gstin, e.notes].some((v) => String(v || '').toLowerCase().includes(term));
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
        <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>TOTAL EXPENSES RECORDED</div><strong style={{ fontSize: '1.3rem', color: '#BE123C' }}>₹{totalExp.toLocaleString('en-IN')}</strong></div>
        <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>VENDOR PAYABLES DUE</div><strong style={{ fontSize: '1.3rem', color: '#D97706' }}>₹{totalPayable.toLocaleString('en-IN')}</strong></div>
        <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>INPUT TAX CREDIT (ITC)</div><strong style={{ fontSize: '1.3rem', color: '#059669' }}>₹{totalItc.toLocaleString('en-IN')}</strong></div>
      </div>

      <div className="card" style={{ padding: '1.35rem' }}>
        <div className="flex flex-wrap justify-between items-center gap-3" style={{ marginBottom: '1rem' }}>
          <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Wallet size={18} color="#5B2C48" /> Business Expenses &amp; Vendor Bills ({filteredExpenses.length})
          </h3>
          <div className="flex flex-wrap gap-2 items-center">
            <input className="form-input" style={{ width: '175px', fontSize: '0.8rem' }} placeholder="Search vendor / GSTIN..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <select className="form-select" style={{ width: 'auto', fontSize: '0.8rem' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
              <option value="all">All Status</option>
              <option value="paid">Paid</option>
              <option value="payable">Payable Due</option>
            </select>
            <a href={erpService.getReportExportUrl('expenses', 'csv', store.store_id)} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
              <Download size={14} /> Export CSV
            </a>
            <button type="button" onClick={() => setCreating(!creating)} className="btn btn-primary btn-sm">
              <Plus size={14} /> Record Expense
            </button>
          </div>
        </div>

        {creating && (
          <form onSubmit={handleCreate} style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '12px', padding: '1rem', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
              <div><label className="form-label">Category *</label>
                <select className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div><label className="form-label">Vendor / Supplier Name *</label><input className="form-input" required value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} /></div>
              <div><label className="form-label">Vendor GSTIN (for ITC)</label><input className="form-input" maxLength={15} style={{ textTransform: 'uppercase' }} value={form.vendor_gstin} onChange={(e) => setForm({ ...form, vendor_gstin: e.target.value.toUpperCase() })} /></div>
              <div><label className="form-label">Expense Date</label><input type="date" className="form-input" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} /></div>
              <div><label className="form-label">Taxable Amount (₹) *</label><NumericInput emptyWhenZero min={0.01} className="form-input" required value={form.taxable_amount} onValueChange={(v) => setForm({ ...form, taxable_amount: v })} /></div>
              <div><label className="form-label">GST Rate (%)</label>
                <select className="form-select" value={form.gst_rate} onChange={(e) => setForm({ ...form, gst_rate: Number(e.target.value) })}>
                  {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
                </select>
              </div>
              <div><label className="form-label">Payment Status</label>
                <select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })}>
                  <option value="paid">Paid</option><option value="payable">Payable (Due)</option>
                </select>
              </div>
              <div><label className="form-label">Upload Bill / Receipt</label><input type="file" accept=".pdf,image/*" onChange={(e) => handleBillFile(e.target.files?.[0])} style={{ fontSize: '0.76rem' }} /></div>
            </div>
            <div className="flex justify-end"><button type="submit" className="btn btn-primary btn-sm">Save Expense</button></div>
          </form>
        )}

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead><tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}><th style={{ padding: '0.6rem' }}>Date</th><th style={{ padding: '0.6rem' }}>Category &amp; Vendor</th><th style={{ padding: '0.6rem' }}>GSTIN</th><th style={{ padding: '0.6rem', textAlign: 'right' }}>Taxable / GST</th><th style={{ padding: '0.6rem', textAlign: 'right' }}>Total</th><th style={{ padding: '0.6rem' }}>Action</th></tr></thead>
            <tbody>
              {filteredExpenses.map((e) => (
                <tr key={e.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                  <td style={{ padding: '0.6rem' }}>{e.expense_date}</td>
                  <td style={{ padding: '0.6rem' }}>
                    <strong>{e.category}</strong>
                    <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                      {e.vendor_name} • <span style={{ color: e.status === 'payable' ? '#D97706' : '#059669', fontWeight: 700 }}>{e.status.toUpperCase()}</span>
                    </div>
                  </td>
                  <td style={{ padding: '0.6rem', fontFamily: 'monospace' }}>{e.vendor_gstin || '-'}</td>
                  <td style={{ padding: '0.6rem', textAlign: 'right' }}>₹{e.taxable_amount} + ₹{e.gst_amount}</td>
                  <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: 800 }}>₹{e.total_amount.toLocaleString('en-IN')}</td>
                  <td style={{ padding: '0.6rem' }}>
                    <div className="flex flex-wrap gap-1.5">
                      {e.status === 'payable' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await erpService.updateExpense(store.store_id, { id: e.id, status: 'paid' });
                            onToast(`Expense to ${e.vendor_name} marked Paid.`);
                            await onRefresh();
                          }}
                          className="btn btn-xs"
                          style={{ background: '#059669', color: '#FFFFFF', border: 'none', fontWeight: 700 }}
                        >
                          Mark Paid
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Delete expense for "${e.vendor_name}"?`)) return;
                          await erpService.deleteExpense(store.store_id, e.id);
                          onToast('Expense deleted.');
                          await onRefresh();
                        }}
                        className="btn btn-outline btn-xs"
                        style={{ color: '#DC2626' }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ===========================================================================
// K. TIME TRACKING TAB
// ===========================================================================
export const ErpTimeTrackingTab: React.FC<{
  store: OfflineStore;
  projects: ErpProject[];
  entries: ErpTimeEntry[];
  onRefresh: () => Promise<void>;
  onToast: (m: string) => void;
}> = ({ store, projects, entries, onRefresh, onToast }) => {
  const [projName, setProjName] = useState('');
  const [projRate, setProjRate] = useState(500);
  const [taskTitle, setTaskTitle] = useState('');
  const [selectedProjId, setSelectedProjId] = useState(projects[0]?.id || '');
  const [manualHours, setManualHours] = useState(2);
  const [, setTick] = useState(0);

  const running = entries.find((e) => e.is_running);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [running]);

  const fmtDuration = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const liveSecs = running ? Math.max(0, Math.round((Date.now() - new Date(running.start_time).getTime()) / 1000)) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
        {/* Live Timer Card */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Clock size={17} color="#5B2C48" /> Live Work Timer &amp; Manual Entry
          </h3>
          {running ? (
            <div style={{ background: '#ECFDF5', border: '1px solid #86EFAC', borderRadius: '10px', padding: '1rem', textAlign: 'center' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#047857' }}>RUNNING: {running.task_title} ({running.project_name})</div>
              <div style={{ fontSize: '2rem', fontWeight: 900, fontFamily: 'monospace', color: '#0B2348', margin: '0.4rem 0' }}>{fmtDuration(liveSecs)}</div>
              <button
                type="button"
                onClick={async () => {
                  await erpService.stopTimer(store.store_id, running.id);
                  onToast('Timer stopped and hours logged.');
                  await onRefresh();
                }}
                className="btn btn-danger btn-sm"
              >
                <Square size={14} /> Stop Timer &amp; Save Log
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <select className="form-select" value={selectedProjId} onChange={(e) => setSelectedProjId(e.target.value)}>
                <option value="">General Store Operations</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name} (₹{p.hourly_rate}/hr)</option>)}
              </select>
              <input className="form-input" placeholder="Task description (e.g. Inventory Audit)" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  onClick={async () => {
                    await erpService.startTimer(store.store_id, { project_id: selectedProjId, task_title: taskTitle || 'Store Task' });
                    onToast('Live timer started.');
                    await onRefresh();
                  }}
                  className="btn btn-primary btn-sm"
                >
                  <Play size={14} /> Start Live Timer
                </button>
                <NumericInput min={0.5} className="form-input" style={{ width: '75px' }} value={manualHours} onValueChange={setManualHours} />
                <button
                  type="button"
                  onClick={async () => {
                    await erpService.addManualTime(store.store_id, { project_id: selectedProjId, task_title: taskTitle || 'Manual Shift', hours: manualHours });
                    onToast(`Logged ${manualHours} hrs manually.`);
                    await onRefresh();
                  }}
                  className="btn btn-outline btn-sm"
                >
                  + Log Hrs
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Create Project */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem', fontWeight: 800 }}>Projects ({projects.length})</h3>
          <div className="flex gap-2" style={{ marginBottom: '0.75rem' }}>
            <input className="form-input" placeholder="New project name" value={projName} onChange={(e) => setProjName(e.target.value)} />
            <NumericInput min={0} emptyWhenZero className="form-input" style={{ width: '90px' }} placeholder="₹/hr" value={projRate} onValueChange={setProjRate} />
            <button
              type="button"
              onClick={async () => {
                if (!projName.trim()) return;
                await erpService.createProject(store.store_id, { name: projName.trim(), hourly_rate: projRate });
                setProjName('');
                onToast('Project created.');
                await onRefresh();
              }}
              className="btn btn-secondary btn-sm"
            >
              Add
            </button>
          </div>
          <div style={{ maxHeight: '120px', overflowY: 'auto', fontSize: '0.8rem' }}>
            {projects.map((p) => (
              <div key={p.id} className="flex justify-between" style={{ padding: '0.35rem 0', borderBottom: '1px solid #F1F5F9' }}>
                <strong>{p.name}</strong>
                <span>₹{p.hourly_rate}/hr</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: '1.25rem' }}>
        <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem', fontWeight: 800 }}>Employee Timesheet &amp; Productivity Log</h3>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead><tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}><th style={{ padding: '0.55rem' }}>Employee</th><th style={{ padding: '0.55rem' }}>Project / Task</th><th style={{ padding: '0.55rem' }}>Type</th><th style={{ padding: '0.55rem', textAlign: 'right' }}>Duration</th></tr></thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                  <td style={{ padding: '0.55rem' }}>{e.member_name}</td>
                  <td style={{ padding: '0.55rem' }}><strong>{e.task_title}</strong> <span style={{ color: '#64748B' }}>({e.project_name})</span></td>
                  <td style={{ padding: '0.55rem' }}><span className="badge badge-slate">{e.is_running ? 'RUNNING' : e.entry_type}</span></td>
                  <td style={{ padding: '0.55rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>{e.is_running ? 'Active...' : fmtDuration(e.duration_seconds)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ===========================================================================
// L. GST FILING TAB
// ===========================================================================
export const ErpGstFilingTab: React.FC<{ store: OfflineStore; gstData: any }> = ({ store, gstData }) => {
  const out = gstData?.outputSummary || { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
  const inp = gstData?.inputSummary || { taxable: 0, totalGst: 0 };
  const gstr1 = gstData?.gstr1 || { b2bCount: 0, b2bTotal: 0, b2cCount: 0, b2cTotal: 0 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '12px', padding: '0.85rem 1.1rem', color: '#92400E', fontSize: '0.82rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <AlertTriangle size={17} style={{ flexShrink: 0 }} />
        <span><strong>Compliance Notice:</strong> {gstData?.disclaimer || 'These registers prepare filing-ready GSTR-1 & GSTR-3B summaries for review with your CA/tax practitioner. They do not file returns directly to the GSTN portal.'}</span>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem' }}>
        <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>OUTPUT TAX (CGST/SGST/IGST)</div><strong style={{ fontSize: '1.25rem', color: '#0B2348' }}>₹{(out.total || 0).toLocaleString('en-IN')}</strong><div style={{ fontSize: '0.72rem', color: '#64748B' }}>C: ₹{out.cgst} | S: ₹{out.sgst} | I: ₹{out.igst}</div></div>
        <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>INPUT TAX CREDIT (ITC)</div><strong style={{ fontSize: '1.25rem', color: '#059669' }}>₹{(inp.totalGst || 0).toLocaleString('en-IN')}</strong><div style={{ fontSize: '0.72rem', color: '#64748B' }}>Eligible Purchases: ₹{inp.taxable}</div></div>
        <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>NET GST PAYABLE (GSTR-3B)</div><strong style={{ fontSize: '1.25rem', color: '#5B2C48' }}>₹{(gstData?.netTaxPayableEstimate || 0).toLocaleString('en-IN')}</strong></div>
        <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>GSTR-1 SUMMARY</div><strong>{gstr1.b2bCount} B2B • {gstr1.b2cCount} B2C</strong><div style={{ fontSize: '0.72rem', color: '#64748B' }}>B2B: ₹{gstr1.b2bTotal} | B2C: ₹{gstr1.b2cTotal}</div></div>
      </div>

      <div className="card" style={{ padding: '1.35rem' }}>
        <div className="flex flex-wrap justify-between items-center gap-3" style={{ marginBottom: '1rem' }}>
          <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <FileSpreadsheet size={18} color="#5B2C48" /> GSTR-1 / GSTR-3B Registers &amp; HSN Summary
          </h3>
          <div className="flex flex-wrap gap-2">
            <a href={erpService.getGstExportUrl('sales_register', 'csv', store.store_id)} target="_blank" rel="noreferrer" className="btn btn-outline btn-xs"><Download size={12} /> Sales CSV</a>
            <a href={erpService.getGstExportUrl('sales_register', 'xls', store.store_id)} target="_blank" rel="noreferrer" className="btn btn-primary btn-xs"><Download size={12} /> Sales Excel (.xls)</a>
            <a href={erpService.getGstExportUrl('hsn', 'xls', store.store_id)} target="_blank" rel="noreferrer" className="btn btn-secondary btn-xs"><Download size={12} /> HSN Excel</a>
            <a href={erpService.getGstExportUrl('purchase_register', 'csv', store.store_id)} target="_blank" rel="noreferrer" className="btn btn-outline btn-xs"><Download size={12} /> Purchase CSV</a>
          </div>
        </div>

        <strong style={{ fontSize: '0.86rem' }}>HSN-Wise Sales Summary ({(gstData?.hsnSummary || []).length})</strong>
        <div style={{ overflowX: 'auto', marginTop: '0.5rem' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead><tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}><th style={{ padding: '0.5rem' }}>HSN / SAC</th><th style={{ padding: '0.5rem', textAlign: 'right' }}>Qty</th><th style={{ padding: '0.5rem', textAlign: 'right' }}>Taxable</th><th style={{ padding: '0.5rem', textAlign: 'right' }}>CGST</th><th style={{ padding: '0.5rem', textAlign: 'right' }}>SGST</th><th style={{ padding: '0.5rem', textAlign: 'right' }}>IGST</th><th style={{ padding: '0.5rem', textAlign: 'right' }}>Total</th></tr></thead>
            <tbody>
              {(gstData?.hsnSummary || []).map((h: any) => (
                <tr key={h.hsn_sac} style={{ borderBottom: '1px solid #F1F5F9' }}>
                  <td style={{ padding: '0.5rem', fontFamily: 'monospace', fontWeight: 700 }}>{h.hsn_sac}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right' }}>{h.qty}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right' }}>₹{h.taxable}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right' }}>₹{h.cgst}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right' }}>₹{h.sgst}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right' }}>₹{h.igst}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 800 }}>₹{h.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ===========================================================================
// M. REPORTS TAB
// ===========================================================================
export const ErpReportsTab: React.FC<{ store: OfflineStore; reportsData: any }> = ({ store, reportsData }) => {
  const pnl = reportsData?.profitAndLoss || { salesTotal: 0, taxableRevenue: 0, expenseTotal: 0, netProfit: 0 };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div className="card" style={{ padding: '1.35rem' }}>
        <div className="flex flex-wrap justify-between items-center gap-3" style={{ marginBottom: '1rem' }}>
          <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <BarChart3 size={18} color="#5B2C48" /> Comprehensive Business &amp; Financial Reports
          </h3>
          <div className="flex flex-wrap gap-2">
            {['sales', 'inventory', 'customers', 'expenses', 'payments'].map((rt) => (
              <div key={rt} className="flex gap-1">
                <a href={erpService.getReportExportUrl(rt, 'pdf', store.store_id)} target="_blank" rel="noreferrer" className="btn btn-outline btn-xs">{rt.toUpperCase()} PDF</a>
                <a href={erpService.getReportExportUrl(rt, 'xls', store.store_id)} target="_blank" rel="noreferrer" className="btn btn-secondary btn-xs">XLS</a>
                <a href={erpService.getReportExportUrl(rt, 'csv', store.store_id)} target="_blank" rel="noreferrer" className="btn btn-outline btn-xs">CSV</a>
              </div>
            ))}
          </div>
        </div>

        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
          <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>GROSS SALES</div><strong style={{ fontSize: '1.25rem' }}>₹{(pnl.salesTotal || 0).toLocaleString('en-IN')}</strong></div>
          <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>TAXABLE REVENUE</div><strong style={{ fontSize: '1.25rem', color: '#0875E1' }}>₹{(pnl.taxableRevenue || 0).toLocaleString('en-IN')}</strong></div>
          <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>TOTAL EXPENSES</div><strong style={{ fontSize: '1.25rem', color: '#DC2626' }}>₹{(pnl.expenseTotal || 0).toLocaleString('en-IN')}</strong></div>
          <div className="card" style={{ padding: '0.9rem' }}><div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700 }}>NET PROFIT / LOSS</div><strong style={{ fontSize: '1.25rem', color: pnl.netProfit >= 0 ? '#059669' : '#DC2626' }}>₹{(pnl.netProfit || 0).toLocaleString('en-IN')}</strong></div>
        </div>

        <strong style={{ fontSize: '0.86rem' }}>Top Performing Products</strong>
        <div style={{ overflowX: 'auto', marginTop: '0.5rem' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead><tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}><th style={{ padding: '0.5rem' }}>Product</th><th style={{ padding: '0.5rem' }}>SKU</th><th style={{ padding: '0.5rem', textAlign: 'right' }}>Qty Sold</th><th style={{ padding: '0.5rem', textAlign: 'right' }}>Revenue</th></tr></thead>
            <tbody>
              {(reportsData?.productPerformance || []).map((p: any, i: number) => (
                <tr key={i} style={{ borderBottom: '1px solid #F1F5F9' }}>
                  <td style={{ padding: '0.5rem', fontWeight: 700 }}>{p.name}</td>
                  <td style={{ padding: '0.5rem' }}>{p.sku}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right' }}>{p.qtySold}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 800 }}>₹{p.revenue.toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ===========================================================================
// N. FIVE-USER TEAM MANAGEMENT TAB
// ===========================================================================
export const ErpTeamTab: React.FC<{
  store: OfflineStore;
  teamData: { members: StoreMembership[]; maxAdditionalMembers: number; additionalUsed: number; roles: Record<string, any>; activity: ErpAuditLog[] };
  onRefresh: () => Promise<void>;
  onToast: (m: string) => void;
}> = ({ store, teamData, onRefresh, onToast }) => {
  const [inviting, setInviting] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [roleKey, setRoleKey] = useState('sales_executive');
  const [staffPassword, setStaffPassword] = useState('');
  const [editingPwdId, setEditingPwdId] = useState<string | null>(null);
  const [newPwdValue, setNewPwdValue] = useState('');
  const [customPerms, setCustomPerms] = useState<Partial<Record<ErpModuleKey, ErpPermissionAction[]>>>({ dashboard: ['view'] });

  const limitReached = (teamData?.additionalUsed || 0) >= 5;

  const toggleCustomPerm = (mod: ErpModuleKey, act: ErpPermissionAction) => {
    setCustomPerms((prev) => {
      const cur = prev[mod] || [];
      const next = cur.includes(act) ? cur.filter((a) => a !== act) : [...cur, act];
      return { ...prev, [mod]: next };
    });
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await erpService.inviteTeamMember(store.store_id, {
        full_name: fullName,
        email,
        mobile,
        role_key: roleKey,
        ...(staffPassword.trim() ? { staff_password: staffPassword.trim() } : {}),
        permissions: roleKey === 'custom' ? customPerms : undefined,
      });
      onToast(
        staffPassword.trim()
          ? `Staff account created for ${email || mobile}! Share Store Code ${store.store_code} + password for Staff Login.`
          : `Team invitation sent to ${email || mobile}! Staff can set password on first login using Store Code ${store.store_code}.`
      );
      setInviting(false);
      setFullName('');
      setEmail('');
      setMobile('');
      setStaffPassword('');
      await onRefresh();
    } catch (err: any) { onToast(err?.message || 'Team limit / invite error.'); }
  };

  return (
    <div className="card" style={{ padding: '1.35rem' }}>
      <div className="flex flex-wrap justify-between items-center gap-3" style={{ marginBottom: '0.85rem' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Users size={18} color="#5B2C48" /> Five-User Store Team Access ({teamData?.additionalUsed || 0} / 5 Staff + 1 Owner)
          </h3>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748B' }}>
            Dedicated Staff Login: Share Store Code <strong style={{ fontFamily: 'monospace', color: '#0B2348' }}>{store.store_code}</strong> + Staff Email/Mobile &amp; Password at <code>/offline-stores</code> → <strong>Store Staff Login</strong>.
          </p>
        </div>
        <button type="button" onClick={() => setInviting(!inviting)} disabled={limitReached && !inviting} className="btn btn-primary btn-sm">
          <Plus size={14} /> {limitReached ? '5/5 Team Limit Reached' : 'Add Staff Member'}
        </button>
      </div>

      {inviting && (
        <form onSubmit={handleInvite} style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '12px', padding: '1rem', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div><label className="form-label">Full Name *</label><input className="form-input" required value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
            <div><label className="form-label">Email Address *</label><input type="email" className="form-input" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div><label className="form-label">Mobile Number</label><input type="tel" name="erp_team_mobile" autoComplete="off" className="form-input" placeholder="Enter 10-digit mobile number" value={mobile} onChange={(e) => setMobile(e.target.value)} /></div>
            <div><label className="form-label">Assigned Role</label>
              <select className="form-select" value={roleKey} onChange={(e) => setRoleKey(e.target.value)}>
                <option value="store_manager">Store Manager</option>
                <option value="accountant">Accountant</option>
                <option value="inventory_manager">Inventory Manager</option>
                <option value="sales_executive">Sales Executive</option>
                <option value="custom">Custom Role (Configure Below)</option>
              </select>
            </div>
            <div>
              <label className="form-label">Staff Login Password *</label>
              <input
                type="password"
                className="form-input"
                required
                minLength={6}
                placeholder="Min 6 chars for Staff Login"
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
              />
            </div>
          </div>

          {roleKey === 'custom' && (
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '0.75rem', fontSize: '0.76rem' }}>
              <strong style={{ display: 'block', marginBottom: '0.4rem' }}>Module-Level Permissions Matrix:</strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.45rem' }}>
                {(['dashboard', 'customers', 'inventory', 'quotes', 'invoices', 'payments', 'credit_notes', 'expenses', 'gst_filing', 'reports'] as ErpModuleKey[]).map((m) => (
                  <div key={m} style={{ border: '1px solid #F1F5F9', padding: '0.35rem 0.5rem', borderRadius: '6px' }}>
                    <div style={{ fontWeight: 700, textTransform: 'capitalize', marginBottom: '0.2rem' }}>{m.replace(/_/g, ' ')}</div>
                    <div className="flex gap-2 flex-wrap">
                      {(['view', 'create', 'edit', 'delete', 'export'] as ErpPermissionAction[]).map((act) => (
                        <label key={act} className="flex items-center gap-1" style={{ cursor: 'pointer' }}>
                          <input type="checkbox" checked={(customPerms[m] || []).includes(act)} onChange={() => toggleCustomPerm(m, act)} /> {act}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end"><button type="submit" className="btn btn-primary btn-sm">Send Invitation &amp; Assign Role</button></div>
        </form>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead><tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}><th style={{ padding: '0.6rem' }}>Member</th><th style={{ padding: '0.6rem' }}>Email / Mobile</th><th style={{ padding: '0.6rem' }}>Role</th><th style={{ padding: '0.6rem' }}>Status</th><th style={{ padding: '0.6rem' }}>Controls</th></tr></thead>
          <tbody>
            {(teamData?.members || []).map((m) => (
              <tr key={m.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                <td style={{ padding: '0.6rem', fontWeight: 700 }}>{m.full_name}</td>
                <td style={{ padding: '0.6rem' }}>{m.email} {m.mobile ? `• ${m.mobile}` : ''}</td>
                <td style={{ padding: '0.6rem' }}><span className="badge badge-blue">{m.role_label}</span></td>
                <td style={{ padding: '0.6rem' }}><span className={`badge ${m.status === 'active' ? 'badge-green' : m.status === 'invited' ? 'badge-amber' : 'badge-slate'}`}>{m.status}</span></td>
                <td style={{ padding: '0.6rem' }}>
                  {m.role_key === 'owner' ? (
                    <span style={{ fontSize: '0.74rem', color: '#059669', fontWeight: 700 }}><ShieldCheck size={13} style={{ display: 'inline' }} /> Primary Owner</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      <select
                        className="form-select"
                        style={{ width: 'auto', padding: '0.2rem 0.5rem', fontSize: '0.74rem' }}
                        value={m.role_key}
                        onChange={async (e) => {
                          await erpService.updateTeamMember(store.store_id, { id: m.id, role_key: e.target.value });
                          onToast('Role updated.');
                          await onRefresh();
                        }}
                      >
                        <option value="store_manager">Store Manager</option>
                        <option value="accountant">Accountant</option>
                        <option value="inventory_manager">Inventory Manager</option>
                        <option value="sales_executive">Sales Executive</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          await erpService.updateTeamMember(store.store_id, { id: m.id, status: m.status === 'deactivated' ? 'active' : 'deactivated' });
                          await onRefresh();
                        }}
                        className="btn btn-outline btn-xs"
                      >
                        {m.status === 'deactivated' ? 'Reactivate' : 'Deactivate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPwdId(editingPwdId === m.id ? null : m.id);
                          setNewPwdValue('');
                        }}
                        className="btn btn-secondary btn-xs"
                      >
                        <KeyRound size={11} /> {m.hasPassword ? 'Change Password' : 'Set Password'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await erpService.updateTeamMember(store.store_id, { id: m.id, action: 'reset_access' });
                          onToast(`Access reset for ${m.full_name}. Staff can set a new password using Store Code ${store.store_code}.`);
                          await onRefresh();
                        }}
                        className="btn btn-secondary btn-xs"
                      >
                        <RefreshCw size={11} /> Reset Access
                      </button>
                      {editingPwdId === m.id && (
                        <div className="flex items-center gap-1" style={{ marginTop: '0.25rem', width: '100%' }}>
                          <input
                            type="password"
                            minLength={6}
                            placeholder="New password (min 6)"
                            value={newPwdValue}
                            onChange={(e) => setNewPwdValue(e.target.value)}
                            className="form-input"
                            style={{ padding: '0.2rem 0.45rem', fontSize: '0.74rem', maxWidth: '170px' }}
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              if (newPwdValue.trim().length < 6) {
                                onToast('Staff password must be at least 6 characters.');
                                return;
                              }
                              await erpService.updateTeamMember(store.store_id, { id: m.id, staff_password: newPwdValue.trim() });
                              onToast(`Staff Login password updated for ${m.full_name}.`);
                              setEditingPwdId(null);
                              setNewPwdValue('');
                              await onRefresh();
                            }}
                            className="btn btn-primary btn-xs"
                          >
                            Save
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ===========================================================================
// O. STORE SETTINGS TAB
// ===========================================================================
export const ErpSettingsTab: React.FC<{
  store: OfflineStore;
  settings: ErpStoreSettings | null;
  onRefresh: () => Promise<void>;
  onToast: (m: string) => void;
}> = ({ store, settings, onRefresh, onToast }) => {
  const [form, setForm] = useState<any>(() => settings || {});
  useEffect(() => { if (settings) setForm(settings); }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await erpService.saveSettings(store.store_id, form);
      onToast('Store ERP Settings saved successfully.');
      await onRefresh();
    } catch (err: any) { onToast(err?.message || 'Failed to save settings.'); }
  };

  return (
    <form onSubmit={handleSave} className="card" style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="flex justify-between items-center">
        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Settings size={18} color="#5B2C48" /> Store Profile, Tax, Numbering &amp; Security Settings
        </h3>
        <button type="submit" className="btn btn-primary btn-sm"><CheckCircle2 size={14} /> Save All Settings</button>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}>
        <div><label className="form-label">Business Display Name</label><input className="form-input" value={form.business_name || ''} onChange={(e) => setForm({ ...form, business_name: e.target.value })} /></div>
        <div><label className="form-label">GSTIN</label><input className="form-input" value={form.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} /></div>
        <div><label className="form-label">State</label>
          <select className="form-select" value={form.state || ''} onChange={(e) => setForm({ ...form, state: e.target.value })}>
            {INDIAN_STATES_GST.map((s) => <option key={s.code} value={s.name}>{s.name} ({s.code})</option>)}
          </select>
        </div>
        <div><label className="form-label">Financial Year</label><input className="form-input" value={form.financial_year || ''} onChange={(e) => setForm({ ...form, financial_year: e.target.value })} /></div>
        <div><label className="form-label">Tax Invoice Prefix</label><input className="form-input" value={form.invoice_prefix || ''} onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value })} /></div>
        <div><label className="form-label">Retail Invoice Prefix</label><input className="form-input" value={form.retail_invoice_prefix || ''} onChange={(e) => setForm({ ...form, retail_invoice_prefix: e.target.value })} /></div>
        <div><label className="form-label">Wholesale Prefix</label><input className="form-input" value={form.wholesale_invoice_prefix || ''} onChange={(e) => setForm({ ...form, wholesale_invoice_prefix: e.target.value })} /></div>
        <div><label className="form-label">Quotation Prefix</label><input className="form-input" value={form.quote_prefix || ''} onChange={(e) => setForm({ ...form, quote_prefix: e.target.value })} /></div>
        <div><label className="form-label">Default Payment Terms</label><input className="form-input" value={form.payment_terms || ''} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })} /></div>
        <div><label className="form-label">Invoice Template</label>
          <select className="form-select" value={form.invoice_template || 'classic_gst'} onChange={(e) => setForm({ ...form, invoice_template: e.target.value })}>
            <option value="classic_gst">Classic GST Tax Invoice</option>
            <option value="modern_indigo">Modern Corporate ERP</option>
            <option value="compact_retail">Compact Retail POS</option>
          </select>
        </div>
        <div><label className="form-label">Store Phone</label><input className="form-input" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <div><label className="form-label">Store Email</label><input className="form-input" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
      </div>

      <div>
        <label className="form-label">Business Address</label>
        <input className="form-input" value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} />
      </div>

      <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '0.9rem' }}>
        <strong style={{ display: 'block', fontSize: '0.84rem', color: '#0B2348', marginBottom: '0.55rem' }}>Bank &amp; UPI Payment Details (Printed on Invoices &amp; Quotes)</strong>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
          <div><label className="form-label">Bank Name</label><input className="form-input" value={form.bank_details?.bank_name || ''} onChange={(e) => setForm({ ...form, bank_details: { ...(form.bank_details || {}), bank_name: e.target.value } })} placeholder="e.g. HDFC Bank" /></div>
          <div><label className="form-label">Account Number</label><input className="form-input" value={form.bank_details?.account_number || ''} onChange={(e) => setForm({ ...form, bank_details: { ...(form.bank_details || {}), account_number: e.target.value } })} placeholder="Account No." /></div>
          <div><label className="form-label">IFSC Code</label><input className="form-input" value={form.bank_details?.ifsc || ''} onChange={(e) => setForm({ ...form, bank_details: { ...(form.bank_details || {}), ifsc: e.target.value.toUpperCase() } })} placeholder="HDFC0001234" /></div>
          <div><label className="form-label">UPI ID</label><input className="form-input" value={form.bank_details?.upi_id || ''} onChange={(e) => setForm({ ...form, bank_details: { ...(form.bank_details || {}), upi_id: e.target.value } })} placeholder="store@upi" /></div>
        </div>
      </div>

      <div>
        <label className="form-label">Document Footer Terms &amp; Conditions</label>
        <textarea className="form-textarea" rows={3} value={form.terms_and_conditions || ''} onChange={(e) => setForm({ ...form, terms_and_conditions: e.target.value })} />
      </div>

      <div className="flex flex-wrap gap-4" style={{ background: '#F8FAFC', padding: '0.85rem', borderRadius: '8px', fontSize: '0.82rem' }}>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.security?.prevent_negative_stock !== false} onChange={(e) => setForm({ ...form, security: { ...(form.security || {}), prevent_negative_stock: e.target.checked } })} /> Prevent Negative Inventory Stock</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.notifications?.low_stock_email !== false} onChange={(e) => setForm({ ...form, notifications: { ...(form.notifications || {}), low_stock_email: e.target.checked } })} /> Low Stock Alerts</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.notifications?.payment_received_email !== false} onChange={(e) => setForm({ ...form, notifications: { ...(form.notifications || {}), payment_received_email: e.target.checked } })} /> Payment Received Alerts</label>
      </div>
    </form>
  );
};
