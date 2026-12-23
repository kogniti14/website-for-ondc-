import React, { useState } from 'react';
import { X, Download, Printer, Mail, MessageCircle, CheckCircle2 } from 'lucide-react';
import { OfflineStore, ErpStoreSettings } from '../../types';
import { erpService } from '../../services/erpService';

interface ErpDocumentPreviewModalProps {
  store: OfflineStore;
  settings?: ErpStoreSettings | null;
  docType: 'invoice' | 'quote' | 'challan' | 'credit_note' | 'payment';
  doc: any;
  onClose: () => void;
}

export const ErpDocumentPreviewModal: React.FC<ErpDocumentPreviewModalProps> = ({
  store,
  settings,
  docType,
  doc,
  onClose,
}) => {
  const [emailTo, setEmailTo] = useState(doc?.customer_email || '');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailMsg, setEmailMsg] = useState<string | null>(null);

  if (!doc) return null;

  const docNo =
    doc.invoice_number ||
    doc.quote_number ||
    doc.challan_number ||
    doc.credit_note_number ||
    doc.receipt_number ||
    doc.id;
  const docTitleMap: Record<string, string> = {
    invoice: `${String(doc.invoice_type || 'tax').toUpperCase()} TAX INVOICE`,
    quote: 'BUSINESS QUOTATION',
    challan: 'DELIVERY CHALLAN',
    credit_note: 'GST CREDIT NOTE',
    payment: 'PAYMENT RECEIPT',
  };

  const handleSendEmail = async () => {
    if (!emailTo.trim()) {
      setEmailMsg('Please enter recipient email address.');
      return;
    }
    setSendingEmail(true);
    setEmailMsg(null);
    try {
      const res = await erpService.shareDocumentEmail(store.store_id, {
        to: emailTo.trim(),
        docType: docTitleMap[docType],
        docNumber: docNo,
        customerName: doc.customer_name,
        amount: doc.grand_total || doc.amount_received || doc.estimated_value,
      });
      setEmailMsg(res.sent ? `Email sent to ${emailTo}` : 'Share email logged.');
    } catch (err: any) {
      setEmailMsg(err?.message || 'Failed to email document.');
    } finally {
      setSendingEmail(false);
    }
  };

  const waText = encodeURIComponent(
    `*${store.business_name}*\n${docTitleMap[docType]}: *${docNo}*\nCustomer: ${doc.customer_name || '-'}\nAmount: ₹${Number(
      doc.grand_total ?? doc.amount_received ?? doc.estimated_value ?? 0
    ).toLocaleString('en-IN')}\nThank you for your business!`
  );

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        style={{ maxWidth: '820px', padding: '1.5rem', maxHeight: '92vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2" style={{ marginBottom: '1rem', borderBottom: '1px solid #E2E8F0', paddingBottom: '0.75rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0B2348' }}>
              {docTitleMap[docType]} • {docNo}
            </h3>
            <div style={{ fontSize: '0.76rem', color: '#64748B' }}>{store.business_name}</div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={erpService.getPdfDownloadUrl(docType, doc.id, store.store_id)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-xs"
            >
              <Download size={13} /> Download PDF
            </a>
            <button type="button" onClick={() => window.print()} className="btn btn-outline btn-xs">
              <Printer size={13} /> Print
            </button>
            <a
              href={`https://wa.me/${String(doc.customer_mobile || '').replace(/\D/g, '')}?text=${waText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-xs"
              style={{ background: '#16A34A', color: '#FFFFFF' }}
            >
              <MessageCircle size={13} /> WhatsApp
            </a>
            <button type="button" onClick={onClose} className="btn btn-outline btn-xs">
              <X size={14} /> Close
            </button>
          </div>
        </div>

        {/* Share by Email Row */}
        <div className="flex flex-wrap items-center gap-2" style={{ background: '#F8FAFC', padding: '0.6rem 0.85rem', borderRadius: '8px', marginBottom: '1rem', border: '1px solid #E2E8F0' }}>
          <Mail size={15} color="#5B2C48" />
          <input
            type="email"
            className="form-input"
            style={{ flex: '1 1 200px', padding: '0.35rem 0.65rem', fontSize: '0.82rem' }}
            value={emailTo}
            onChange={(e) => setEmailTo(e.target.value)}
            placeholder="customer@email.com"
          />
          <button type="button" onClick={handleSendEmail} disabled={sendingEmail} className="btn btn-secondary btn-xs">
            {sendingEmail ? 'Sending...' : 'Email Document'}
          </button>
          {emailMsg && (
            <span style={{ fontSize: '0.76rem', color: '#059669', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <CheckCircle2 size={13} /> {emailMsg}
            </span>
          )}
        </div>

        {/* Printable Document Sheet */}
        <div style={{ border: '1.5px solid #CBD5E1', borderRadius: '10px', padding: '1.5rem', background: '#FFFFFF' }}>
          <div className="flex flex-wrap justify-between gap-4" style={{ borderBottom: '2px solid #0B2348', paddingBottom: '1rem', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 900, color: '#0B2348' }}>{settings?.business_name || store.business_name}</h2>
              <div style={{ fontSize: '0.8rem', color: '#334155', marginTop: '0.25rem' }}>
                {settings?.address || store.address}, {store.city}, {store.state} ({store.state_code}) - {store.pincode}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '0.15rem' }}>
                GSTIN: <strong>{settings?.gstin || store.gstin || 'Unregistered'}</strong> • Phone: {settings?.phone || store.mobile}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#5B2C48', textTransform: 'uppercase' }}>{docTitleMap[docType]}</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0B2348', fontFamily: 'monospace' }}>{docNo}</div>
              <div style={{ fontSize: '0.78rem', color: '#64748B' }}>
                Date: {doc.invoice_date || doc.quote_date || doc.challan_date || doc.credit_date || doc.payment_date}
              </div>
              {doc.due_date && <div style={{ fontSize: '0.76rem', color: '#DC2626', fontWeight: 600 }}>Due: {doc.due_date}</div>}
            </div>
          </div>

          {/* Party Info */}
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem', fontSize: '0.82rem' }}>
            <div style={{ background: '#F8FAFC', padding: '0.75rem', borderRadius: '8px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Bill To / Party</div>
              <div style={{ fontWeight: 800, color: '#0B2348', marginTop: '0.15rem' }}>{doc.customer_name}</div>
              {doc.customer_company && <div>{doc.customer_company}</div>}
              {doc.customer_billing_address && <div style={{ color: '#475569' }}>{doc.customer_billing_address}</div>}
              {doc.delivery_address && <div style={{ color: '#475569' }}>Delivery: {doc.delivery_address}</div>}
              <div>GSTIN: <strong>{doc.customer_gstin || 'Unregistered'}</strong> • State: {doc.customer_state || store.state}</div>
            </div>

            {docType === 'challan' ? (
              <div style={{ background: '#F8FAFC', padding: '0.75rem', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Transport Details</div>
                <div>Transporter: {doc.transport_name || '-'}</div>
                <div>Vehicle No: {doc.vehicle_number || '-'}</div>
                <div>LR / Docket: {doc.lr_number || '-'}</div>
                <div>Status: <strong>{String(doc.status || '').toUpperCase()}</strong></div>
              </div>
            ) : docType === 'payment' ? (
              <div style={{ background: '#F8FAFC', padding: '0.75rem', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Payment Details</div>
                <div>Mode: <strong>{doc.payment_mode}</strong></div>
                <div>Ref No: {doc.reference_number || '-'}</div>
                <div>Amount Received: <strong>₹{Number(doc.amount_received || 0).toLocaleString('en-IN')}</strong></div>
                <div>Advance Credit: ₹{Number(doc.advance_amount || 0).toLocaleString('en-IN')}</div>
              </div>
            ) : (
              <div style={{ background: '#F8FAFC', padding: '0.75rem', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Tax &amp; Settlement</div>
                <div>Tax Regime: <strong>{doc.tax_mode === 'igst' ? 'Interstate (IGST)' : 'Intrastate (CGST + SGST)'}</strong></div>
                {doc.payment_status && <div>Status: <strong>{String(doc.payment_status).toUpperCase()}</strong></div>}
                {doc.invoice_number && doc.balance_due !== undefined && <div>Balance Due: <strong>₹{Number(doc.balance_due).toLocaleString('en-IN')}</strong></div>}
                {doc.valid_until && <div>Valid Until: {doc.valid_until}</div>}
              </div>
            )}
          </div>

          {/* Line Items Table */}
          {Array.isArray(doc.items) && doc.items.length > 0 && (
            <div style={{ overflowX: 'auto', marginBottom: '1rem' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ background: '#0B2348', color: '#FFFFFF', textAlign: 'left' }}>
                    <th style={{ padding: '0.5rem' }}>#</th>
                    <th style={{ padding: '0.5rem' }}>Item / Description</th>
                    <th style={{ padding: '0.5rem' }}>HSN/SAC</th>
                    <th style={{ padding: '0.5rem', textAlign: 'right' }}>Qty</th>
                    <th style={{ padding: '0.5rem', textAlign: 'right' }}>Rate</th>
                    {docType !== 'challan' && <th style={{ padding: '0.5rem', textAlign: 'right' }}>GST %</th>}
                    {docType !== 'challan' && <th style={{ padding: '0.5rem', textAlign: 'right' }}>Amount</th>}
                  </tr>
                </thead>
                <tbody>
                  {doc.items.map((it: any, idx: number) => (
                    <tr key={idx} style={{ borderBottom: '1px solid #E2E8F0' }}>
                      <td style={{ padding: '0.45rem 0.5rem' }}>{idx + 1}</td>
                      <td style={{ padding: '0.45rem 0.5rem', fontWeight: 600 }}>{it.name}</td>
                      <td style={{ padding: '0.45rem 0.5rem', fontFamily: 'monospace' }}>{it.hsn_sac}</td>
                      <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right' }}>{it.quantity} {it.unit}</td>
                      <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right' }}>₹{Number(it.unit_price || 0).toLocaleString('en-IN')}</td>
                      {docType !== 'challan' && <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right' }}>{it.gst_rate}%</td>}
                      {docType !== 'challan' && <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right', fontWeight: 700 }}>₹{Number(it.line_total || it.taxable_amount || 0).toLocaleString('en-IN')}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Totals Summary */}
          {doc.grand_total !== undefined && (
            <div className="flex justify-end">
              <div style={{ minWidth: '250px', fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <div className="flex justify-between"><span>Taxable Value:</span><strong>₹{Number(doc.taxable_value || 0).toLocaleString('en-IN')}</strong></div>
                {doc.tax_mode === 'igst' ? (
                  <div className="flex justify-between"><span>IGST:</span><span>₹{Number(doc.igst_total || 0).toLocaleString('en-IN')}</span></div>
                ) : (
                  <>
                    <div className="flex justify-between"><span>CGST:</span><span>₹{Number(doc.cgst_total || 0).toLocaleString('en-IN')}</span></div>
                    <div className="flex justify-between"><span>SGST:</span><span>₹{Number(doc.sgst_total || 0).toLocaleString('en-IN')}</span></div>
                  </>
                )}
                {Number(doc.shipping_charge || 0) > 0 && (
                  <div className="flex justify-between"><span>Shipping:</span><span>₹{Number(doc.shipping_charge).toLocaleString('en-IN')}</span></div>
                )}
                <div className="flex justify-between" style={{ borderTop: '2px solid #0B2348', paddingTop: '0.35rem', fontSize: '1rem', fontWeight: 900, color: '#0B2348' }}>
                  <span>Grand Total:</span>
                  <span>₹{Number(doc.grand_total).toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          )}

          {doc.notes && (
            <div style={{ marginTop: '0.85rem', fontSize: '0.78rem', color: '#475569', borderTop: '1px dashed #E2E8F0', paddingTop: '0.5rem' }}>
              <strong>Notes:</strong> {doc.notes}
            </div>
          )}

          {(settings?.bank_details?.bank_name || settings?.bank_details?.account_number || settings?.bank_details?.upi_id) && (docType === 'invoice' || docType === 'quote') && (
            <div style={{ marginTop: '0.75rem', fontSize: '0.76rem', color: '#1E293B', background: '#F8FAFC', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
              <strong>Bank / UPI Payment Details:</strong>{' '}
              {[
                settings.bank_details?.bank_name && `Bank: ${settings.bank_details.bank_name}`,
                settings.bank_details?.account_number && `A/C: ${settings.bank_details.account_number}`,
                settings.bank_details?.ifsc && `IFSC: ${settings.bank_details.ifsc}`,
                settings.bank_details?.upi_id && `UPI: ${settings.bank_details.upi_id}`,
              ]
                .filter(Boolean)
                .join(' • ')}
            </div>
          )}

          {(doc.terms || settings?.terms_and_conditions) && (docType === 'invoice' || docType === 'quote') && (
            <div style={{ marginTop: '0.6rem', fontSize: '0.72rem', color: '#64748B', whiteSpace: 'pre-line' }}>
              <strong>Terms &amp; Conditions:</strong>
              <div>{doc.terms || settings?.terms_and_conditions}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
