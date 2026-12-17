import React from 'react';
import { X, Printer, Download, ShieldCheck } from 'lucide-react';
import { EbookInvoice } from '../../types';
import { ebookService } from '../../services/ebookService';

interface EbookInvoiceModalProps {
  invoice: EbookInvoice;
  pdfUrl?: string | null;
  isCreditNote?: boolean;
  onClose: () => void;
}

export const EbookInvoiceModal: React.FC<EbookInvoiceModalProps> = ({
  invoice,
  pdfUrl,
  isCreditNote = false,
  onClose,
}) => {
  const seller = invoice.sellerDetails;
  const cust = invoice.customerDetails;
  const addr = invoice.billingAddress;
  const docNo = isCreditNote ? invoice.creditNoteNumber || `CN-${invoice.invoiceNumber}` : invoice.invoiceNumber;
  const docDate = new Date(
    isCreditNote ? invoice.creditedAt || invoice.createdAt : invoice.invoiceDate || invoice.createdAt
  ).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  const resolvedPdfUrl = pdfUrl ? ebookService.resolveDownloadOrPdfUrl(pdfUrl) : '';

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.8)',
        backdropFilter: 'blur(6px)',
        zIndex: 10060,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        overflowY: 'auto',
      }}
    >
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '860px',
          background: '#FFFFFF',
          borderRadius: '14px',
          padding: '1.75rem',
          maxHeight: '94vh',
          overflowY: 'auto',
          boxShadow: '0 25px 50px rgba(0,0,0,0.4)',
        }}
      >
        <div className="hide-on-print flex flex-wrap items-center justify-between gap-3" style={{ paddingBottom: '1rem', borderBottom: '1px solid #E2E8F0', marginBottom: '1.25rem' }}>
          <div className="flex items-center gap-2">
            <span style={{ background: isCreditNote ? '#FFE4E6' : '#FAF5F8', color: isCreditNote ? '#BE123C' : '#5B2C48', fontWeight: 800, fontSize: '0.78rem', padding: '0.35rem 0.75rem', borderRadius: '999px' }}>
              {isCreditNote ? 'GST Credit Note' : 'GST Tax Invoice'}
            </span>
            <span style={{ background: '#DCFCE7', color: '#15803D', fontWeight: 700, fontSize: '0.75rem', padding: '0.3rem 0.65rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <ShieldCheck size={13} /> Verified Digital Supply
            </span>
          </div>

          <div className="flex items-center gap-2">
            {resolvedPdfUrl && (
              <a
                href={resolvedPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ background: '#5B2C48', color: '#FFFFFF', border: 'none', fontWeight: 700, borderRadius: '8px' }}
              >
                <Download size={14} /> Download Official PDF
              </a>
            )}
            <button onClick={() => window.print()} className="btn btn-outline btn-sm" style={{ borderRadius: '8px' }}>
              <Printer size={14} /> Print
            </button>
            <button onClick={onClose} className="btn btn-outline btn-sm" style={{ borderRadius: '8px' }}>
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Printable Invoice Body */}
        <div style={{ border: '1px solid #CBD5E1', borderRadius: '10px', overflow: 'hidden', backgroundColor: '#FFFFFF' }}>
          <div style={{ background: '#5B2C48', color: '#FFFFFF', padding: '1.35rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ flex: '1 1 320px', minWidth: 0, overflowWrap: 'anywhere' }}>
              <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{seller.legal_name}</div>
              <div style={{ fontSize: '0.78rem', color: '#FDE68A', marginTop: '0.25rem' }}>
                CIN: {seller.cin} • PAN: {seller.pan} • GSTIN: {seller.gstin}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#E2E8F0', marginTop: '0.25rem', lineHeight: 1.45 }}>
                {seller.address_line_1}, {seller.address_line_2}, {seller.state} – {seller.pincode}, India
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: '1.05rem', fontWeight: 900, letterSpacing: '0.03em' }}>
                {isCreditNote ? 'GST CREDIT NOTE' : 'GST TAX INVOICE'}
              </div>
              <div style={{ fontSize: '0.82rem', fontFamily: 'monospace', color: '#FDE68A', marginTop: '0.15rem' }}>{docNo}</div>
              <div style={{ fontSize: '0.76rem', color: '#E2E8F0', marginTop: '0.15rem' }}>Date: {docDate}</div>
              <div style={{ fontSize: '0.72rem', color: '#E2E8F0', marginTop: '0.1rem' }}>Original for Recipient</div>
            </div>
          </div>

          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem', padding: '1.2rem 1.5rem', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', fontSize: '0.82rem', lineHeight: 1.55 }}>
            <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <div style={{ fontWeight: 800, color: '#5B2C48', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
                Billed To / Recipient
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0B2348' }}>{cust.name}</div>
              <div style={{ color: '#475569', marginTop: '0.15rem' }}>{addr.street}, {addr.city}, {addr.state} - {addr.pincode}</div>
              <div style={{ color: '#475569', marginTop: '0.15rem' }}>
                Place of Supply: <strong>{addr.state} (Code: {addr.stateCode})</strong>
              </div>
              <div style={{ color: '#475569', marginTop: '0.15rem' }}>
                Email: {cust.email} • Mobile: {cust.phone}
              </div>
              <div style={{ color: '#0B2348', fontWeight: 600, marginTop: '0.2rem' }}>
                GSTIN: {invoice.customerGstin || 'Unregistered (B2C)'}
              </div>
            </div>
            <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <div style={{ fontWeight: 800, color: '#5B2C48', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
                Document &amp; Supplier Details
              </div>
              <div>Order ID: <strong>{invoice.orderNumber}</strong></div>
              {invoice.paymentId && <div style={{ marginTop: '0.15rem' }}>Payment Ref: <strong style={{ fontFamily: 'monospace' }}>{invoice.paymentId}</strong></div>}
              <div style={{ marginTop: '0.15rem' }}>Supplier State: <strong>{seller.gst_state} (Code: {seller.gst_state_code})</strong></div>
              <div style={{ marginTop: '0.15rem' }}>Support: {seller.support_email} | {seller.support_phone}</div>
            </div>
          </div>

          <div style={{ padding: '1.25rem 1.5rem', overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: '640px', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: '#0B2348', color: '#FFFFFF', textAlign: 'left' }}>
                  <th style={{ padding: '0.65rem 0.6rem', width: '40px' }}>#</th>
                  <th style={{ padding: '0.65rem 0.6rem' }}>E-Book Title</th>
                  <th style={{ padding: '0.65rem 0.6rem', width: '88px' }}>HSN/SAC</th>
                  <th style={{ padding: '0.65rem 0.6rem', textAlign: 'center', width: '52px' }}>Qty</th>
                  <th style={{ padding: '0.65rem 0.6rem', textAlign: 'right', width: '92px' }}>Taxable</th>
                  <th style={{ padding: '0.65rem 0.6rem', textAlign: 'center', width: '64px' }}>GST %</th>
                  <th style={{ padding: '0.65rem 0.6rem', textAlign: 'right', width: '86px' }}>GST Amt</th>
                  <th style={{ padding: '0.65rem 0.6rem', textAlign: 'right', width: '96px' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {(invoice.items || []).map((it, idx) => {
                  const itemTax = (it.cgst || 0) + (it.sgst || 0) + (it.igst || 0);
                  return (
                    <tr key={it.id || idx} style={{ borderBottom: '1px solid #E2E8F0' }}>
                      <td style={{ padding: '0.7rem 0.6rem', verticalAlign: 'top' }}>{idx + 1}</td>
                      <td style={{ padding: '0.7rem 0.6rem', fontWeight: 700, verticalAlign: 'top', overflowWrap: 'anywhere' }}>{it.title}</td>
                      <td style={{ padding: '0.7rem 0.6rem', fontFamily: 'monospace', verticalAlign: 'top' }}>{it.hsnSacCode}</td>
                      <td style={{ padding: '0.7rem 0.6rem', textAlign: 'center', verticalAlign: 'top' }}>{it.quantity}</td>
                      <td style={{ padding: '0.7rem 0.6rem', textAlign: 'right', verticalAlign: 'top', whiteSpace: 'nowrap' }}>₹{it.taxableValue.toFixed(2)}</td>
                      <td style={{ padding: '0.7rem 0.6rem', textAlign: 'center', verticalAlign: 'top' }}>{it.gstRate}%</td>
                      <td style={{ padding: '0.7rem 0.6rem', textAlign: 'right', verticalAlign: 'top', whiteSpace: 'nowrap' }}>₹{itemTax.toFixed(2)}</td>
                      <td style={{ padding: '0.7rem 0.6rem', textAlign: 'right', fontWeight: 700, verticalAlign: 'top', whiteSpace: 'nowrap' }}>₹{it.total.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1.25rem', marginTop: '1.15rem' }}>
              <div style={{ flex: '1 1 260px', fontSize: '0.78rem', color: '#475569', lineHeight: 1.55 }}>
                <div><strong>Supply Mode:</strong> Instant Digital PDF Delivery (No Physical Shipping)</div>
                <div style={{ marginTop: '0.35rem' }}>
                  <strong>Declaration:</strong> Certified that the particulars given above are true and correct under applicable Indian GST rules.
                </div>
              </div>
              <div style={{ width: '300px', maxWidth: '100%', background: '#FAF5F8', border: '1px solid rgba(91, 44, 72, 0.2)', borderRadius: '8px', padding: '0.9rem 1rem', fontSize: '0.84rem' }}>
                <div className="flex justify-between" style={{ marginBottom: '0.35rem' }}>
                  <span>Taxable Value</span>
                  <span>₹{invoice.taxableAmount.toFixed(2)}</span>
                </div>
                {invoice.isInterState ? (
                  <div className="flex justify-between" style={{ marginBottom: '0.35rem' }}>
                    <span>IGST</span>
                    <span>₹{invoice.igst.toFixed(2)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between" style={{ marginBottom: '0.35rem' }}>
                      <span>CGST</span>
                      <span>₹{invoice.cgst.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between" style={{ marginBottom: '0.35rem' }}>
                      <span>SGST</span>
                      <span>₹{invoice.sgst.toFixed(2)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between" style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid rgba(91,44,72,0.2)', fontWeight: 800, fontSize: '0.98rem', color: '#5B2C48' }}>
                  <span>{isCreditNote ? 'Total Credited' : 'Grand Total'}</span>
                  <span>₹{(isCreditNote ? invoice.refundAmount ?? invoice.grandTotal : invoice.grandTotal).toFixed(2)}</span>
                </div>
              </div>
            </div>

            <div style={{ marginTop: '1.25rem', paddingTop: '0.9rem', borderTop: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', fontSize: '0.74rem', color: '#64748B' }}>
              <div>Computer-generated invoice • Valid without physical signature</div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 800, color: '#0B2348' }}>For {seller.legal_name}</div>
                <div style={{ marginTop: '0.25rem' }}>Authorized Signatory</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
