import React, { useState } from 'react';
import {
  FileText,
  Receipt,
  Repeat,
  Truck,
  IndianRupee,
  RotateCcw,
  Plus,
  Eye,
  ArrowRight,
  Pause,
  Play,
  XCircle,
  Search,
  ScanBarcode,
  UserPlus,
  CheckCircle2,
} from 'lucide-react';
import { INDIAN_STATES_GST } from '../../services/ebookService';
import {
  OfflineStore,
  ErpCustomer,
  ErpProduct,
  ErpQuotation,
  ErpInvoice,
  ErpRecurringInvoice,
  ErpDeliveryChallan,
  ErpPayment,
  ErpCreditNote,
} from '../../types';
import { erpService } from '../../services/erpService';
import { ErpLineItemsBuilder, DraftLineItem } from './ErpLineItemsBuilder';
import { NumericInput } from '../common/NumericInput';

const defaultRow = (products: ErpProduct[]): DraftLineItem => {
  const first = products[0];
  return {
    product_id: first?.id || '',
    name: first?.name || '',
    sku: first?.sku || '',
    hsn_sac: first?.hsn_sac || '4820',
    unit: first?.unit || 'PCS',
    item_type: first?.item_type || 'product',
    quantity: 1,
    unit_price: first?.selling_price ?? 0,
    discount_percent: 0,
    gst_rate: first?.gst_rate ?? 18,
  };
};

// ===========================================================================
// D. QUOTES TAB
// ===========================================================================
export const ErpQuotesTab: React.FC<{
  store: OfflineStore;
  customers: ErpCustomer[];
  products: ErpProduct[];
  quotes: ErpQuotation[];
  onRefresh: () => Promise<void>;
  onPreviewDoc: (type: 'quote' | 'invoice', doc: any) => void;
  onToast: (m: string) => void;
}> = ({ store, customers, products, quotes, onRefresh, onPreviewDoc, onToast }) => {
  const [creating, setCreating] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [validUntil, setValidUntil] = useState(new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10));
  const [shipping, setShipping] = useState(0);
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<DraftLineItem[]>(() => [defaultRow(products)]);

  const selectedCust = customers.find((c) => c.id === customerId);
  const isInterstate = Boolean(selectedCust && selectedCust.state_code !== store.state_code);
  const filteredQuotes = quotes.filter((q) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [q.quote_number, q.customer_name, q.status].some((v) => String(v || '').toLowerCase().includes(term));
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await erpService.createQuote(store.store_id, {
        customer_id: customerId,
        valid_until: validUntil,
        shipping_charge: shipping,
        notes,
        items,
      });
      onToast(`Quotation ${res.quote.quote_number} created.`);
      setCreating(false);
      await onRefresh();
    } catch (err: any) {
      onToast(err?.message || 'Failed to create quote.');
    }
  };

  return (
    <div className="card" style={{ padding: '1.35rem' }}>
      <div className="flex flex-wrap justify-between items-center gap-3" style={{ marginBottom: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <FileText size={18} color="#5B2C48" /> Quotations &amp; Estimates ({filteredQuotes.length})
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '9px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
            <input className="form-input" style={{ paddingLeft: '1.9rem', width: '200px', fontSize: '0.8rem' }} placeholder="Search quotes..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button type="button" onClick={() => { setCustomerId(''); setItems([defaultRow(products)]); setCreating(!creating); }} className="btn btn-primary btn-sm">
            <Plus size={14} /> {creating ? 'Close Builder' : 'New Quotation'}
          </button>
        </div>
      </div>

      {creating && (
        <form onSubmit={handleCreate} style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label className="form-label">Customer *</label>
              <select className="form-select" required value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">-- Select Customer --</option>
                {customers.filter((c) => c.status !== 'archived').map((c) => <option key={c.id} value={c.id}>{c.name} ({c.state})</option>)}
              </select>
            </div>
            <div><label className="form-label">Valid Until</label><input type="date" className="form-input" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></div>
            <div><label className="form-label">Shipping Charge (₹)</label><NumericInput emptyWhenZero min={0} className="form-input" placeholder="0" value={shipping} onValueChange={setShipping} /></div>
          </div>
          <ErpLineItemsBuilder products={products} items={items} onChange={setItems} isInterstate={isInterstate} shippingCharge={shipping} />
          <input className="form-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Terms / Quote notes..." />
          <div className="flex justify-end"><button type="submit" className="btn btn-primary btn-sm">Generate Quotation</button></div>
        </form>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead><tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}><th style={{ padding: '0.6rem' }}>Quote #</th><th style={{ padding: '0.6rem' }}>Customer</th><th style={{ padding: '0.6rem' }}>Valid Until</th><th style={{ padding: '0.6rem', textAlign: 'right' }}>Total</th><th style={{ padding: '0.6rem' }}>Status</th><th style={{ padding: '0.6rem' }}>Actions</th></tr></thead>
          <tbody>
            {filteredQuotes.map((q) => (
              <tr key={q.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                <td style={{ padding: '0.6rem', fontWeight: 800, fontFamily: 'monospace' }}>{q.quote_number}</td>
                <td style={{ padding: '0.6rem' }}>{q.customer_name}</td>
                <td style={{ padding: '0.6rem' }}>{q.valid_until}</td>
                <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: 800 }}>₹{q.grand_total.toLocaleString('en-IN')}</td>
                <td style={{ padding: '0.6rem' }}><span className={`badge ${q.status === 'accepted' || q.status === 'converted' ? 'badge-green' : q.status === 'declined' || q.status === 'expired' ? 'badge-rose' : 'badge-blue'}`}>{q.status}</span></td>
                <td style={{ padding: '0.6rem' }}>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => onPreviewDoc('quote', q)} className="btn btn-outline btn-xs"><Eye size={12} /> PDF / Share</button>
                    {q.status !== 'converted' && q.status !== 'accepted' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await erpService.updateQuoteStatus(store.store_id, q.id, 'accepted');
                          onToast(`Quote ${q.quote_number} marked Accepted.`);
                          await onRefresh();
                        }}
                        className="btn btn-outline btn-xs"
                        style={{ color: '#059669' }}
                      >
                        <CheckCircle2 size={12} /> Accept
                      </button>
                    )}
                    {q.status !== 'converted' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await erpService.convertQuoteToInvoice(store.store_id, q.id, 'tax');
                            onToast(`Converted to Invoice ${res.invoice.invoice_number} (Stock deducted)!`);
                            await onRefresh();
                          } catch (err: any) { onToast(err?.message || 'Conversion failed.'); }
                        }}
                        className="btn btn-primary btn-xs"
                      >
                        Convert to Invoice <ArrowRight size={12} />
                      </button>
                    )}
                  </div>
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
// E. INVOICES TAB
// ===========================================================================
export const ErpInvoicesTab: React.FC<{
  store: OfflineStore;
  customers: ErpCustomer[];
  products: ErpProduct[];
  invoices: ErpInvoice[];
  onRefresh: () => Promise<void>;
  onPreviewDoc: (type: 'invoice', doc: any) => void;
  onStartCreditNote: (inv: ErpInvoice) => void;
  onToast: (m: string) => void;
}> = ({ store, customers, products, invoices, onRefresh, onPreviewDoc, onStartCreditNote, onToast }) => {
  const [creating, setCreating] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [invoiceType, setInvoiceType] = useState<'tax' | 'retail' | 'wholesale'>('tax');
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10));
  const [shipping, setShipping] = useState(0);
  const [initPayAmt, setInitPayAmt] = useState(0);
  const [initPayMode, setInitPayMode] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Card'>('Cash');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<DraftLineItem[]>(() => [defaultRow(products)]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'paid' | 'cancelled'>('all');
  const [search, setSearch] = useState('');
  const [scanCode, setScanCode] = useState('');
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCust, setQuickCust] = useState({ name: '', mobile: '', state: store.state, gstin: '' });

  const handleBarcodeScanAdd = () => {
    const code = scanCode.trim().toLowerCase();
    if (!code) return;
    const match = products.find(
      (p) =>
        String(p.barcode || '').toLowerCase() === code ||
        String(p.sku || '').toLowerCase() === code ||
        String(p.name || '').toLowerCase().includes(code)
    );
    if (!match) {
      onToast(`No item matching "${scanCode.trim()}" found in Inventory.`);
      return;
    }
    const unitPrice =
      invoiceType === 'wholesale'
        ? match.wholesale_price ?? match.selling_price ?? 0
        : match.selling_price ?? match.retail_price ?? 0;
    setItems((prev) => {
      const idx = prev.findIndex((row) => row.product_id === match.id);
      if (idx >= 0) {
        return prev.map((r, i) => (i === idx ? { ...r, quantity: Number(r.quantity || 0) + 1 } : r));
      }
      const blankFirst = prev.length === 1 && !prev[0].product_id && !prev[0].name;
      const newRow: DraftLineItem = {
        product_id: match.id,
        name: match.name,
        sku: match.sku,
        hsn_sac: match.hsn_sac || '4820',
        unit: match.unit || 'PCS',
        item_type: match.item_type || 'product',
        quantity: 1,
        unit_price: unitPrice,
        discount_percent: 0,
        gst_rate: match.gst_rate ?? 18,
      };
      return blankFirst ? [newRow] : [...prev, newRow];
    });
    setScanCode('');
    onToast(`Added "${match.name}" to invoice.`);
  };

  const handleQuickCustomerSave = async () => {
    if (!quickCust.name.trim() || !quickCust.mobile.trim()) {
      onToast('Customer Name and Mobile are required.');
      return;
    }
    try {
      const res = await erpService.createCustomer(store.store_id, {
        name: quickCust.name.trim(),
        mobile: quickCust.mobile.trim(),
        state: quickCust.state || store.state,
        gstin: quickCust.gstin.trim().toUpperCase(),
        customer_type: invoiceType === 'wholesale' ? 'wholesale' : 'retail',
        billing_address: '',
      });
      await onRefresh();
      setCustomerId(res.customer.id);
      setQuickCustOpen(false);
      setQuickCust({ name: '', mobile: '', state: store.state, gstin: '' });
      onToast(`Customer "${res.customer.name}" added & selected!`);
    } catch (err: any) {
      onToast(err?.message || 'Failed to add quick customer.');
    }
  };

  // Direct Record Payment modal state for unpaid/partial invoices
  const [payInvoice, setPayInvoice] = useState<ErpInvoice | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMode, setPayMode] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque' | 'Card'>('UPI');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [paySaving, setPaySaving] = useState(false);

  const selectedCust = customers.find((c) => c.id === customerId);
  const isInterstate = Boolean(selectedCust && selectedCust.state_code !== store.state_code);

  const openRecordPayment = (inv: ErpInvoice) => {
    setPayInvoice(inv);
    setPayAmount(Number(inv.balance_due) || 0);
    setPayMode('UPI');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayRef('');
    setPayNotes(`Payment received for ${inv.invoice_number}`);
  };

  const handleInvoicePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoice || payAmount <= 0) return;
    setPaySaving(true);
    try {
      const allocAmt = Math.min(payAmount, Number(payInvoice.balance_due) || payAmount);
      const res = await erpService.recordPayment(store.store_id, {
        customer_id: payInvoice.customer_id,
        amount_received: payAmount,
        payment_date: payDate,
        payment_mode: payMode,
        reference_number: payRef,
        notes: payNotes,
        allocations: [{ invoice_id: payInvoice.id, allocated_amount: allocAmt }],
      });
      onToast(`Payment Receipt ${res.payment.receipt_number} recorded for ${payInvoice.invoice_number}!`);
      setPayInvoice(null);
      await onRefresh();
    } catch (err: any) {
      onToast(err?.message || 'Failed to record payment.');
    } finally {
      setPaySaving(false);
    }
  };

  const filteredInvoices = invoices.filter((inv) => {
    if (statusFilter === 'unpaid' && !(inv.balance_due > 0 && inv.payment_status !== 'cancelled' && inv.payment_status !== 'credited')) return false;
    if (statusFilter === 'paid' && inv.payment_status !== 'paid') return false;
    if (statusFilter === 'cancelled' && !(inv.payment_status === 'cancelled' || inv.payment_status === 'credited')) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [inv.invoice_number, inv.customer_name, inv.customer_gstin, inv.payment_status].some((v) => String(v || '').toLowerCase().includes(term));
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await erpService.createInvoice(store.store_id, {
        customer_id: customerId,
        invoice_type: invoiceType,
        due_date: dueDate,
        shipping_charge: shipping,
        initial_payment_amount: initPayAmt,
        initial_payment_mode: initPayMode,
        notes,
        items,
      });
      onToast(`Invoice ${res.invoice.invoice_number} issued & inventory updated!`);
      setCreating(false);
      setInitPayAmt(0);
      await onRefresh();
    } catch (err: any) {
      onToast(err?.message || 'Failed to generate invoice.');
    }
  };

  return (
    <div className="card" style={{ padding: '1.35rem' }}>
      <div className="flex flex-wrap justify-between items-center gap-3" style={{ marginBottom: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Receipt size={18} color="#5B2C48" /> Tax, Retail &amp; Wholesale Invoices ({invoices.length})
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'all', label: `All (${invoices.length})` },
            { id: 'unpaid', label: `Unpaid / Partial (${invoices.filter((i) => i.balance_due > 0 && i.payment_status !== 'cancelled' && i.payment_status !== 'credited').length})` },
            { id: 'paid', label: `Paid (${invoices.filter((i) => i.payment_status === 'paid').length})` },
            { id: 'cancelled', label: 'Cancelled / Credited' },
          ] as const).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`btn btn-xs ${statusFilter === f.id ? 'btn-secondary' : 'btn-outline'}`}
            >
              {f.label}
            </button>
          ))}
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '9px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
            <input className="form-input" style={{ paddingLeft: '1.9rem', width: '190px', fontSize: '0.8rem' }} placeholder="Search invoice / customer..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button type="button" onClick={() => { setCustomerId(''); setItems([defaultRow(products)]); setCreating(!creating); }} className="btn btn-primary btn-sm">
            <Plus size={14} /> {creating ? 'Close Builder' : 'Create Invoice'}
          </button>
        </div>
      </div>

      {creating && (
        <form onSubmit={handleCreate} style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label className="form-label flex justify-between items-center">
                <span>Customer *</span>
                <button
                  type="button"
                  onClick={() => setQuickCustOpen(!quickCustOpen)}
                  style={{ background: 'none', border: 'none', color: '#5B2C48', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                >
                  <UserPlus size={12} /> + Quick Customer
                </button>
              </label>
              <select className="form-select" required value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">-- Select Customer --</option>
                {customers.filter((c) => c.status !== 'archived').map((c) => <option key={c.id} value={c.id}>{c.name} ({c.state})</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Invoice Type</label>
              <select className="form-select" value={invoiceType} onChange={(e) => setInvoiceType(e.target.value as any)}>
                <option value="tax">GST Tax Invoice (INV)</option>
                <option value="retail">Retail Invoice (RET)</option>
                <option value="wholesale">Wholesale Invoice (WHL)</option>
              </select>
            </div>
            <div><label className="form-label">Due Date</label><input type="date" className="form-input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
            <div><label className="form-label">Shipping (₹)</label><NumericInput emptyWhenZero min={0} className="form-input" placeholder="0" value={shipping} onValueChange={setShipping} /></div>
            <div><label className="form-label">Amount Paid Now (₹)</label><NumericInput emptyWhenZero min={0} className="form-input" placeholder="0" value={initPayAmt} onValueChange={setInitPayAmt} /></div>
            <div><label className="form-label">Payment Mode</label>
              <select className="form-select" value={initPayMode} onChange={(e) => setInitPayMode(e.target.value as any)}>
                <option value="Cash">Cash</option><option value="UPI">UPI</option><option value="Bank Transfer">Bank Transfer</option><option value="Card">Card</option>
              </select>
            </div>
          </div>
          <ErpLineItemsBuilder products={products} items={items} onChange={setItems} priceTier={invoiceType === 'wholesale' ? 'wholesale_price' : 'selling_price'} isInterstate={isInterstate} shippingCharge={shipping} amountPaid={initPayAmt} />
          {quickCustOpen && (
            <div style={{ background: '#FFFFFF', border: '1px solid #E9D5E1', borderRadius: '10px', padding: '0.75rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '0.55rem', alignItems: 'end' }}>
              <div><label className="form-label">Name *</label><input className="form-input" value={quickCust.name} onChange={(e) => setQuickCust({ ...quickCust, name: e.target.value })} placeholder="Customer name" /></div>
              <div><label className="form-label">Mobile *</label><input type="tel" className="form-input" value={quickCust.mobile} onChange={(e) => setQuickCust({ ...quickCust, mobile: e.target.value })} placeholder="10-digit mobile" /></div>
              <div><label className="form-label">State</label>
                <select className="form-select" value={quickCust.state} onChange={(e) => setQuickCust({ ...quickCust, state: e.target.value })}>
                  {INDIAN_STATES_GST.map((s) => <option key={s.code} value={s.name}>{s.name}</option>)}
                </select>
              </div>
              <div><label className="form-label">GSTIN (Optional)</label><input className="form-input" value={quickCust.gstin} onChange={(e) => setQuickCust({ ...quickCust, gstin: e.target.value.toUpperCase() })} placeholder="Optional" /></div>
              <button type="button" onClick={handleQuickCustomerSave} className="btn btn-primary btn-sm">Save &amp; Select</button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2" style={{ background: '#FFFFFF', border: '1px dashed #94A3B8', borderRadius: '8px', padding: '0.55rem 0.75rem' }}>
            <ScanBarcode size={16} color="#5B2C48" />
            <input
              className="form-input"
              style={{ flex: '1 1 220px', fontSize: '0.82rem' }}
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleBarcodeScanAdd();
                }
              }}
              placeholder="POS Fast Add: Scan or enter Barcode / SKU / Product name & press Enter"
            />
            <button type="button" onClick={handleBarcodeScanAdd} className="btn btn-secondary btn-xs">+ Add Item</button>
          </div>
          <input className="form-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Invoice notes or PO reference..." />
          <div className="flex justify-end"><button type="submit" className="btn btn-primary btn-sm">Issue Invoice &amp; Deduct Stock</button></div>
        </form>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead><tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}><th style={{ padding: '0.6rem' }}>Invoice #</th><th style={{ padding: '0.6rem' }}>Customer</th><th style={{ padding: '0.6rem' }}>Date / Due</th><th style={{ padding: '0.6rem', textAlign: 'right' }}>Total / Paid</th><th style={{ padding: '0.6rem', textAlign: 'right' }}>Balance</th><th style={{ padding: '0.6rem' }}>Status</th><th style={{ padding: '0.6rem' }}>Actions</th></tr></thead>
          <tbody>
            {filteredInvoices.map((inv) => (
              <tr key={inv.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                <td style={{ padding: '0.6rem', fontFamily: 'monospace', fontWeight: 800 }}>
                  {inv.invoice_number}
                  <div style={{ fontSize: '0.68rem', color: '#64748B', textTransform: 'uppercase' }}>{inv.invoice_type}</div>
                </td>
                <td style={{ padding: '0.6rem' }}><strong>{inv.customer_name}</strong><div style={{ fontSize: '0.72rem', color: '#64748B' }}>{inv.customer_gstin || 'URD'} • {inv.tax_mode === 'igst' ? 'IGST' : 'CGST+SGST'}</div></td>
                <td style={{ padding: '0.6rem' }}><div>{inv.invoice_date}</div><div style={{ fontSize: '0.72rem', color: '#64748B' }}>Due: {inv.due_date}</div></td>
                <td style={{ padding: '0.6rem', textAlign: 'right' }}><strong>₹{inv.grand_total.toLocaleString('en-IN')}</strong><div style={{ fontSize: '0.72rem', color: '#059669' }}>Paid: ₹{inv.amount_paid.toLocaleString('en-IN')}</div></td>
                <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: 800, color: inv.balance_due > 0 ? '#D97706' : '#059669' }}>₹{inv.balance_due.toLocaleString('en-IN')}</td>
                <td style={{ padding: '0.6rem' }}><span className={`badge ${inv.payment_status === 'paid' ? 'badge-green' : inv.payment_status === 'cancelled' ? 'badge-rose' : 'badge-amber'}`}>{inv.payment_status}</span></td>
                <td style={{ padding: '0.6rem' }}>
                  <div className="flex flex-wrap gap-1.5">
                    {inv.balance_due > 0 && inv.payment_status !== 'cancelled' && inv.payment_status !== 'credited' && (
                      <button
                        type="button"
                        onClick={() => openRecordPayment(inv)}
                        className="btn btn-xs"
                        style={{ background: '#059669', color: '#FFFFFF', border: 'none', fontWeight: 700 }}
                      >
                        <IndianRupee size={12} /> Record Payment
                      </button>
                    )}
                    <button type="button" onClick={() => onPreviewDoc('invoice', inv)} className="btn btn-outline btn-xs"><Eye size={12} /> PDF / Share</button>
                    {inv.payment_status !== 'cancelled' && inv.payment_status !== 'credited' && (
                      <>
                        <button type="button" onClick={() => onStartCreditNote(inv)} className="btn btn-secondary btn-xs"><RotateCcw size={12} /> Credit Note</button>
                        <button
                          type="button"
                          onClick={async () => {
                            await erpService.cancelInvoice(store.store_id, inv.id, 'Cancelled by Store User');
                            onToast(`Invoice ${inv.invoice_number} cancelled & stock restored.`);
                            await onRefresh();
                          }}
                          className="btn btn-outline btn-xs"
                          style={{ color: '#DC2626' }}
                        >
                          <XCircle size={12} /> Cancel
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Record Payment Modal for Unpaid / Partial Invoices */}
      {payInvoice && (
        <div className="modal-overlay" onClick={() => setPayInvoice(null)}>
          <div className="modal-content" style={{ maxWidth: '480px', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 0.35rem', fontSize: '1.15rem', fontWeight: 800, color: '#0B2348', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <IndianRupee size={18} color="#059669" /> Record Payment for {payInvoice.invoice_number}
            </h3>
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '0.75rem 0.9rem', marginBottom: '1rem', fontSize: '0.82rem' }}>
              <div>Customer: <strong>{payInvoice.customer_name}</strong></div>
              <div className="flex flex-wrap gap-3" style={{ marginTop: '0.25rem' }}>
                <span>Invoice Total: <strong>₹{payInvoice.grand_total.toLocaleString('en-IN')}</strong></span>
                <span>Paid: <strong style={{ color: '#059669' }}>₹{payInvoice.amount_paid.toLocaleString('en-IN')}</strong></span>
                <span>Balance Due: <strong style={{ color: '#D97706' }}>₹{payInvoice.balance_due.toLocaleString('en-IN')}</strong></span>
              </div>
            </div>
            <form onSubmit={handleInvoicePaymentSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Amount Received (₹) *</label>
                  <NumericInput
                    min={0.01}
                    className="form-input"
                    required
                    value={payAmount}
                    onValueChange={setPayAmount}
                  />
                </div>
                <div>
                  <label className="form-label">Payment Date *</label>
                  <input type="date" className="form-input" required value={payDate} onChange={(e) => setPayDate(e.target.value)} />
                </div>
                <div>
                  <label className="form-label">Payment Mode</label>
                  <select className="form-select" value={payMode} onChange={(e) => setPayMode(e.target.value as any)}>
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer / NEFT / RTGS</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">UTR / Reference / Cheque No</label>
                  <input className="form-input" placeholder="e.g. UTR123456" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="form-label">Receipt Notes</label>
                <input className="form-input" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPayInvoice(null)} className="btn btn-outline btn-sm">Cancel</button>
                <button type="submit" disabled={paySaving} className="btn btn-sm" style={{ background: '#059669', color: '#FFFFFF', border: 'none', fontWeight: 700 }}>
                  {paySaving ? 'Recording...' : 'Confirm & Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ===========================================================================
// F. RECURRING INVOICES TAB
// ===========================================================================
export const ErpRecurringTab: React.FC<{
  store: OfflineStore;
  customers: ErpCustomer[];
  products: ErpProduct[];
  templates: ErpRecurringInvoice[];
  onRefresh: () => Promise<void>;
  onToast: (m: string) => void;
}> = ({ store, customers, products, templates, onRefresh, onToast }) => {
  const [creating, setCreating] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [nextRunDate, setNextRunDate] = useState(new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<DraftLineItem[]>(() => [defaultRow(products)]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await erpService.createRecurringInvoice(store.store_id, {
        template_name: templateName,
        customer_id: customerId,
        frequency,
        start_date: nextRunDate,
        next_run_date: nextRunDate,
        items,
      });
      onToast('Recurring invoice template created.');
      setCreating(false);
      await onRefresh();
    } catch (err: any) { onToast(err?.message || 'Error saving recurring template.'); }
  };

  return (
    <div className="card" style={{ padding: '1.35rem' }}>
      <div className="flex flex-wrap justify-between items-center gap-3" style={{ marginBottom: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Repeat size={18} color="#5B2C48" /> Recurring Invoices &amp; Subscriptions ({templates.length})
        </h3>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={async () => {
              const res = await erpService.runDueRecurringInvoices(store.store_id);
              onToast(`Generated ${res.generatedCount} due recurring invoice(s).`);
              await onRefresh();
            }}
            className="btn btn-secondary btn-sm"
          >
            <Play size={14} /> Run Due Templates Now
          </button>
          <button type="button" onClick={() => { setCustomerId(''); setItems([defaultRow(products)]); setCreating(!creating); }} className="btn btn-primary btn-sm">
            <Plus size={14} /> New Recurring Template
          </button>
        </div>
      </div>

      {creating && (
        <form onSubmit={handleCreate} style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '12px', padding: '1rem', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem' }}>
            <div><label className="form-label">Template Name *</label><input className="form-input" required value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder="Monthly Supply Retainer" /></div>
            <div><label className="form-label">Customer *</label>
              <select className="form-select" required value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">-- Select Customer --</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label className="form-label">Frequency</label>
              <select className="form-select" value={frequency} onChange={(e) => setFrequency(e.target.value as any)}>
                <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option>
              </select>
            </div>
            <div><label className="form-label">Next Run Date</label><input type="date" className="form-input" value={nextRunDate} onChange={(e) => setNextRunDate(e.target.value)} /></div>
          </div>
          <ErpLineItemsBuilder products={products} items={items} onChange={setItems} />
          <div className="flex justify-end"><button type="submit" className="btn btn-primary btn-sm">Activate Recurring Template</button></div>
        </form>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead><tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}><th style={{ padding: '0.6rem' }}>Template</th><th style={{ padding: '0.6rem' }}>Customer</th><th style={{ padding: '0.6rem' }}>Frequency / Next Run</th><th style={{ padding: '0.6rem' }}>Generated</th><th style={{ padding: '0.6rem' }}>Status</th><th style={{ padding: '0.6rem' }}>Controls</th></tr></thead>
          <tbody>
            {templates.map((t) => (
              <tr key={t.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                <td style={{ padding: '0.6rem', fontWeight: 700 }}>{t.template_name}</td>
                <td style={{ padding: '0.6rem' }}>{t.customer_name}</td>
                <td style={{ padding: '0.6rem' }}>{t.frequency} • Next: <strong>{t.next_run_date}</strong></td>
                <td style={{ padding: '0.6rem' }}>{t.generated_count} invoices</td>
                <td style={{ padding: '0.6rem' }}><span className="badge badge-slate">{t.status}</span></td>
                <td style={{ padding: '0.6rem' }}>
                  <div className="flex gap-1.5">
                    {t.status === 'active' && (
                      <button type="button" onClick={async () => { await erpService.updateRecurringInvoice(store.store_id, t.id, 'paused'); await onRefresh(); }} className="btn btn-outline btn-xs"><Pause size={12} /> Pause</button>
                    )}
                    {t.status === 'paused' && (
                      <button type="button" onClick={async () => { await erpService.updateRecurringInvoice(store.store_id, t.id, 'active'); await onRefresh(); }} className="btn btn-primary btn-xs"><Play size={12} /> Resume</button>
                    )}
                    {t.status !== 'cancelled' && (
                      <button type="button" onClick={async () => { await erpService.updateRecurringInvoice(store.store_id, t.id, 'cancelled'); await onRefresh(); }} className="btn btn-outline btn-xs" style={{ color: '#DC2626' }}>Cancel</button>
                    )}
                  </div>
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
// G. DELIVERY CHALLANS TAB
// ===========================================================================
export const ErpChallansTab: React.FC<{
  store: OfflineStore;
  customers: ErpCustomer[];
  products: ErpProduct[];
  challans: ErpDeliveryChallan[];
  onRefresh: () => Promise<void>;
  onPreviewDoc: (type: 'challan', doc: any) => void;
  onToast: (m: string) => void;
}> = ({ store, customers, products, challans, onRefresh, onPreviewDoc, onToast }) => {
  const [creating, setCreating] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [transportName, setTransportName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [items, setItems] = useState<DraftLineItem[]>(() => [defaultRow(products)]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await erpService.createDeliveryChallan(store.store_id, {
        customer_id: customerId,
        transport_name: transportName,
        vehicle_number: vehicleNumber,
        delivery_address: deliveryAddress,
        items,
      });
      onToast(`Delivery Challan ${res.challan.challan_number} created.`);
      setCreating(false);
      await onRefresh();
    } catch (err: any) { onToast(err?.message || 'Error creating challan.'); }
  };

  return (
    <div className="card" style={{ padding: '1.35rem' }}>
      <div className="flex flex-wrap justify-between items-center gap-3" style={{ marginBottom: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Truck size={18} color="#5B2C48" /> Delivery Challans ({challans.length})
        </h3>
        <button type="button" onClick={() => { setCustomerId(''); setItems([defaultRow(products)]); setCreating(!creating); }} className="btn btn-primary btn-sm">
          <Plus size={14} /> New Delivery Challan
        </button>
      </div>

      {creating && (
        <form onSubmit={handleCreate} style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '12px', padding: '1rem', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem' }}>
            <div><label className="form-label">Customer *</label>
              <select className="form-select" required value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">-- Select Customer --</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label className="form-label">Transport / Courier</label><input className="form-input" value={transportName} onChange={(e) => setTransportName(e.target.value)} /></div>
            <div><label className="form-label">Vehicle Number</label><input className="form-input" value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} placeholder="UP16 AB 1234" /></div>
            <div><label className="form-label">Delivery Address</label><input className="form-input" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Defaults to customer shipping address" /></div>
          </div>
          <ErpLineItemsBuilder products={products} items={items} onChange={setItems} />
          <div className="flex justify-end"><button type="submit" className="btn btn-primary btn-sm">Create Delivery Challan</button></div>
        </form>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead><tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}><th style={{ padding: '0.6rem' }}>Challan #</th><th style={{ padding: '0.6rem' }}>Customer</th><th style={{ padding: '0.6rem' }}>Transport / Vehicle</th><th style={{ padding: '0.6rem' }}>Qty</th><th style={{ padding: '0.6rem' }}>Status</th><th style={{ padding: '0.6rem' }}>Actions</th></tr></thead>
          <tbody>
            {challans.map((dc) => (
              <tr key={dc.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                <td style={{ padding: '0.6rem', fontWeight: 800, fontFamily: 'monospace' }}>{dc.challan_number}</td>
                <td style={{ padding: '0.6rem' }}>{dc.customer_name}</td>
                <td style={{ padding: '0.6rem' }}>{dc.transport_name || '-'} ({dc.vehicle_number || 'N/A'})</td>
                <td style={{ padding: '0.6rem', fontWeight: 700 }}>{dc.total_qty} units</td>
                <td style={{ padding: '0.6rem' }}><span className="badge badge-blue">{dc.status}</span></td>
                <td style={{ padding: '0.6rem' }}>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => onPreviewDoc('challan', dc)} className="btn btn-outline btn-xs"><Eye size={12} /> PDF / Print</button>
                    {dc.status === 'draft' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await erpService.updateChallanStatus(store.store_id, dc.id, 'dispatched');
                          onToast(`Challan ${dc.challan_number} marked Dispatched.`);
                          await onRefresh();
                        }}
                        className="btn btn-secondary btn-xs"
                      >
                        Mark Dispatched
                      </button>
                    )}
                    {dc.status === 'dispatched' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await erpService.updateChallanStatus(store.store_id, dc.id, 'delivered');
                          onToast(`Challan ${dc.challan_number} marked Delivered.`);
                          await onRefresh();
                        }}
                        className="btn btn-outline btn-xs"
                        style={{ color: '#059669' }}
                      >
                        Mark Delivered
                      </button>
                    )}
                    {dc.status !== 'invoiced' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await erpService.convertChallanToInvoice(store.store_id, dc.id);
                            onToast(`Converted to Invoice ${res.invoice.invoice_number}!`);
                            await onRefresh();
                          } catch (err: any) { onToast(err?.message || 'Conversion failed.'); }
                        }}
                        className="btn btn-primary btn-xs"
                      >
                        Convert to Invoice
                      </button>
                    )}
                  </div>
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
// H. PAYMENTS RECEIVED TAB
// ===========================================================================
export const ErpPaymentsTab: React.FC<{
  store: OfflineStore;
  customers: ErpCustomer[];
  invoices: ErpInvoice[];
  payments: ErpPayment[];
  onRefresh: () => Promise<void>;
  onPreviewDoc: (type: 'payment', doc: any) => void;
  onToast: (m: string) => void;
}> = ({ store, customers, invoices, payments, onRefresh, onPreviewDoc, onToast }) => {
  const [creating, setCreating] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [amount, setAmount] = useState(0);
  const [mode, setMode] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque' | 'Card'>('UPI');
  const [refNo, setRefNo] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');

  const openCustInvoices = invoices.filter((i) => i.customer_id === customerId && i.balance_due > 0 && i.payment_status !== 'cancelled');

  const handleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const allocs = selectedInvoiceId
        ? [{ invoice_id: selectedInvoiceId, allocated_amount: amount }]
        : openCustInvoices.map((i) => ({ invoice_id: i.id, allocated_amount: i.balance_due }));
      const res = await erpService.recordPayment(store.store_id, {
        customer_id: customerId,
        amount_received: amount,
        payment_mode: mode,
        reference_number: refNo,
        allocations: allocs,
      });
      onToast(`Receipt ${res.payment.receipt_number} recorded.`);
      setCreating(false);
      await onRefresh();
    } catch (err: any) { onToast(err?.message || 'Payment failed.'); }
  };

  return (
    <div className="card" style={{ padding: '1.35rem' }}>
      <div className="flex flex-wrap justify-between items-center gap-3" style={{ marginBottom: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <IndianRupee size={18} color="#5B2C48" /> Payments Received &amp; Receipts ({payments.length})
        </h3>
        <button type="button" onClick={() => { setCustomerId(''); setCreating(!creating); }} className="btn btn-primary btn-sm">
          <Plus size={14} /> Record Payment
        </button>
      </div>

      {creating && (
        <form onSubmit={handleRecord} style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '12px', padding: '1rem', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div><label className="form-label">Customer *</label>
              <select className="form-select" required value={customerId} onChange={(e) => { setCustomerId(e.target.value); setSelectedInvoiceId(''); }}>
                <option value="">-- Select Customer --</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name} (Due: ₹{c.outstanding_balance})</option>)}
              </select>
            </div>
            <div><label className="form-label">Allocate to Invoice</label>
              <select className="form-select" value={selectedInvoiceId} onChange={(e) => { setSelectedInvoiceId(e.target.value); const f = openCustInvoices.find((x) => x.id === e.target.value); if (f) setAmount(f.balance_due); }}>
                <option value="">Auto-Allocate Oldest / Advance</option>
                {openCustInvoices.map((i) => <option key={i.id} value={i.id}>{i.invoice_number} (Due: ₹{i.balance_due})</option>)}
              </select>
            </div>
            <div><label className="form-label">Amount Received (₹) *</label><NumericInput emptyWhenZero min={0.01} className="form-input" required placeholder="0.00" value={amount} onValueChange={setAmount} /></div>
            <div><label className="form-label">Payment Mode</label>
              <select className="form-select" value={mode} onChange={(e) => setMode(e.target.value as any)}>
                <option value="Cash">Cash</option><option value="UPI">UPI</option><option value="Bank Transfer">Bank Transfer</option><option value="Cheque">Cheque</option><option value="Card">Card</option>
              </select>
            </div>
            <div><label className="form-label">Reference / UTR / Cheque No</label><input className="form-input" value={refNo} onChange={(e) => setRefNo(e.target.value)} /></div>
          </div>
          <div className="flex justify-end"><button type="submit" className="btn btn-primary btn-sm">Save Payment Receipt</button></div>
        </form>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead><tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}><th style={{ padding: '0.6rem' }}>Receipt #</th><th style={{ padding: '0.6rem' }}>Date</th><th style={{ padding: '0.6rem' }}>Customer</th><th style={{ padding: '0.6rem' }}>Mode &amp; Ref</th><th style={{ padding: '0.6rem', textAlign: 'right' }}>Received</th><th style={{ padding: '0.6rem' }}>Actions</th></tr></thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                <td style={{ padding: '0.6rem', fontFamily: 'monospace', fontWeight: 800 }}>{p.receipt_number}</td>
                <td style={{ padding: '0.6rem' }}>{p.payment_date}</td>
                <td style={{ padding: '0.6rem' }}>{p.customer_name}</td>
                <td style={{ padding: '0.6rem' }}>{p.payment_mode} {p.reference_number ? `(${p.reference_number})` : ''}</td>
                <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: 800, color: '#059669' }}>₹{p.amount_received.toLocaleString('en-IN')}</td>
                <td style={{ padding: '0.6rem' }}>
                  <button type="button" onClick={() => onPreviewDoc('payment', p)} className="btn btn-outline btn-xs"><Eye size={12} /> Receipt PDF</button>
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
// I. CREDIT NOTES TAB
// ===========================================================================
export const ErpCreditNotesTab: React.FC<{
  store: OfflineStore;
  invoices: ErpInvoice[];
  creditNotes: ErpCreditNote[];
  initialInvoice: ErpInvoice | null;
  onRefresh: () => Promise<void>;
  onPreviewDoc: (type: 'credit_note', doc: any) => void;
  onToast: (m: string) => void;
}> = ({ store, invoices, creditNotes, initialInvoice, onRefresh, onPreviewDoc, onToast }) => {
  const [creating, setCreating] = useState(Boolean(initialInvoice));
  const [invoiceId, setInvoiceId] = useState(initialInvoice?.id || invoices[0]?.id || '');
  const [reasonType, setReasonType] = useState<'sales_return' | 'damaged_goods' | 'rate_difference' | 'invoice_cancellation'>('sales_return');
  const [restoreStock, setRestoreStock] = useState(true);
  const [notes, setNotes] = useState('');

  const targetInv = invoices.find((i) => i.id === invoiceId);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetInv) return;
    try {
      const res = await erpService.createCreditNote(store.store_id, {
        invoice_id: targetInv.id,
        reason_type: reasonType,
        reason_notes: notes,
        restore_stock: restoreStock,
        items: targetInv.items,
      });
      onToast(`Credit Note ${res.creditNote.credit_note_number} issued!`);
      setCreating(false);
      await onRefresh();
    } catch (err: any) { onToast(err?.message || 'Credit note error.'); }
  };

  return (
    <div className="card" style={{ padding: '1.35rem' }}>
      <div className="flex flex-wrap justify-between items-center gap-3" style={{ marginBottom: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <RotateCcw size={18} color="#5B2C48" /> Credit Notes &amp; Sales Returns ({creditNotes.length})
        </h3>
        <button type="button" onClick={() => setCreating(!creating)} className="btn btn-primary btn-sm">
          <Plus size={14} /> Issue Credit Note
        </button>
      </div>

      {creating && (
        <form onSubmit={handleCreate} style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '12px', padding: '1rem', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
            <div><label className="form-label">Original Invoice *</label>
              <select className="form-select" required value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)}>
                <option value="">-- Select Invoice --</option>
                {invoices.filter((i) => i.payment_status !== 'cancelled' && i.payment_status !== 'credited').map((i) => (
                  <option key={i.id} value={i.id}>{i.invoice_number} — {i.customer_name} (₹{i.grand_total})</option>
                ))}
              </select>
            </div>
            <div><label className="form-label">Return / Adjustment Reason</label>
              <select className="form-select" value={reasonType} onChange={(e) => setReasonType(e.target.value as any)}>
                <option value="sales_return">Sales Return</option>
                <option value="damaged_goods">Damaged Product Return</option>
                <option value="rate_difference">Rate / Discount Difference</option>
                <option value="invoice_cancellation">Invoice Cancellation</option>
              </select>
            </div>
            <label className="flex items-center gap-2" style={{ fontSize: '0.82rem', fontWeight: 700, paddingTop: '1.25rem' }}>
              <input type="checkbox" checked={restoreStock} onChange={(e) => setRestoreStock(e.target.checked)} />
              Restore Returned Stock to Inventory
            </label>
          </div>
          <input className="form-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Return remarks / credit note description" />
          <div className="flex justify-end"><button type="submit" className="btn btn-primary btn-sm" disabled={!targetInv}>Issue GST Credit Note</button></div>
        </form>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead><tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}><th style={{ padding: '0.6rem' }}>Credit Note #</th><th style={{ padding: '0.6rem' }}>Against Invoice</th><th style={{ padding: '0.6rem' }}>Customer</th><th style={{ padding: '0.6rem' }}>Reason</th><th style={{ padding: '0.6rem', textAlign: 'right' }}>Amount</th><th style={{ padding: '0.6rem' }}>Actions</th></tr></thead>
          <tbody>
            {creditNotes.map((c) => (
              <tr key={c.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                <td style={{ padding: '0.6rem', fontWeight: 800, fontFamily: 'monospace' }}>{c.credit_note_number}</td>
                <td style={{ padding: '0.6rem' }}>{c.invoice_number}</td>
                <td style={{ padding: '0.6rem' }}>{c.customer_name}</td>
                <td style={{ padding: '0.6rem' }}><span className="badge badge-amber">{c.reason_type.replace(/_/g, ' ')}</span></td>
                <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: 800, color: '#BE123C' }}>₹{c.grand_total.toLocaleString('en-IN')}</td>
                <td style={{ padding: '0.6rem' }}>
                  <button type="button" onClick={() => onPreviewDoc('credit_note', c)} className="btn btn-outline btn-xs"><Eye size={12} /> Credit Note PDF</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
