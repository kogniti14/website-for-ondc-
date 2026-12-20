import React, { useState, useEffect } from 'react';
import {
  Library,
  Download,
  FileText,
  RefreshCw,
  BookOpen,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Lock,
  Eye,
  LogIn,
} from 'lucide-react';
import { EbookLibraryItem, EbookCustomerOrderEntry, EbookInvoice } from '../../types';
import { ebookService, resolveEbookCoverUrl, getEbookFallbackCoverDataUri } from '../../services/ebookService';
import { useAuth } from '../../context/AuthContext';
import { EbookInvoiceModal } from '../../components/ebooks/EbookInvoiceModal';
import { EbookReaderModal } from '../../components/ebooks/EbookReaderModal';
import { EbookDownloadConfirmModal, triggerConfirmedPdfDownload } from '../../components/ebooks/EbookDownloadConfirmModal';

interface MyLibraryPageProps {
  embedded?: boolean;
  onBrowseStore: () => void;
  onOpenAuth?: () => void;
}

export const MyLibraryPage: React.FC<MyLibraryPageProps> = ({
  embedded = false,
  onBrowseStore,
  onOpenAuth,
}) => {
  const { b2cUser, b2bBusiness } = useAuth();
  const activeEmail = b2cUser?.email || b2bBusiness?.businessEmail || '';
  const activeUserId = b2cUser?.id || b2bBusiness?.id || '';

  const [library, setLibrary] = useState<EbookLibraryItem[]>([]);
  const [orders, setOrders] = useState<EbookCustomerOrderEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalInvoice, setModalInvoice] = useState<{
    invoice: EbookInvoice;
    pdfUrl: string | null;
    isCreditNote: boolean;
  } | null>(null);
  const [readerItem, setReaderItem] = useState<{
    item: EbookLibraryItem;
    readUrl: string;
    downloadUrl: string;
  } | null>(null);
  const [downloadConfirmItem, setDownloadConfirmItem] = useState<{
    item: EbookLibraryItem;
    readUrl: string;
    downloadUrl: string;
  } | null>(null);

  const fetchLibrary = async () => {
    if (!activeEmail && !activeUserId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await ebookService.getMyLibrary(activeEmail, activeUserId);
      setLibrary(res.library || []);
      setOrders(res.orders || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load your E-Book library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!embedded && typeof document !== 'undefined') {
      document.title = 'My Library — Purchased E-Books | Kogniti Minds';
    }
    fetchLibrary();
  }, [activeEmail, activeUserId]);

  if (!activeEmail && !activeUserId) {
    return (
      <div className={embedded ? '' : 'container'} style={{ padding: embedded ? '1rem 0' : '4rem 1.25rem', maxWidth: '680px', margin: '0 auto' }}>
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center', background: '#FFFFFF', borderRadius: '18px', border: '1px solid #E2E8F0' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '14px', background: 'rgba(91, 44, 72, 0.1)', color: '#5B2C48', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
            <Lock size={26} />
          </div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0B2348', marginBottom: '0.5rem' }}>
            Sign In to Access Your Digital Library
          </h2>
          <p style={{ color: '#64748B', fontSize: '0.92rem', marginBottom: '1.5rem' }}>
            Log in with the email address you used during purchase to download your E-Books and GST Tax Invoices securely from any device.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            {onOpenAuth && (
              <button
                onClick={onOpenAuth}
                className="btn"
                style={{ background: '#5B2C48', color: '#FFFFFF', border: 'none', fontWeight: 700, borderRadius: '10px', padding: '0.75rem 1.5rem' }}
              >
                <LogIn size={16} /> Sign In to My Account
              </button>
            )}
            <button onClick={onBrowseStore} className="btn btn-outline" style={{ borderColor: '#5B2C48', color: '#5B2C48', borderRadius: '10px', fontWeight: 700 }}>
              <BookOpen size={16} /> Browse E-Books Store
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={embedded ? '' : 'container'} style={{ padding: embedded ? '0' : '2.75rem 1.25rem 5rem' }}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4" style={{ marginBottom: '1.75rem' }}>
        <div>
          <div className="flex items-center gap-2" style={{ color: '#5B2C48', fontWeight: 800, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.25rem' }}>
            <Library size={15} /> Digital Publications Locker
          </div>
          <h2 style={{ fontSize: embedded ? '1.35rem' : '1.9rem', fontWeight: 800, color: '#0B2348', margin: 0 }}>
            My Library &amp; Purchased E-Books
          </h2>
          <p style={{ fontSize: '0.86rem', color: '#64748B', marginTop: '0.2rem' }}>
            Signed in as <strong>{activeEmail}</strong> • Expiring authenticated download links are generated per session.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchLibrary}
            disabled={loading}
            className="btn btn-outline btn-sm"
            style={{ borderRadius: '8px', borderColor: '#CBD5E1' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh Links
          </button>
          <button
            onClick={onBrowseStore}
            className="btn btn-sm"
            style={{ background: '#5B2C48', color: '#FFFFFF', border: 'none', borderRadius: '8px', fontWeight: 700 }}
          >
            <BookOpen size={14} /> Browse More E-Books
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '0.9rem 1rem', background: '#FFF1F2', color: '#BE123C', borderRadius: '10px', marginBottom: '1.25rem', fontSize: '0.86rem' }}>
          {error}
        </div>
      )}

      {/* Purchased E-Books Cards */}
      {loading && library.length === 0 ? (
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center', background: '#FFFFFF', borderRadius: '14px' }}>
          Loading your purchased E-Books...
        </div>
      ) : library.length === 0 ? (
        <div className="card" style={{ padding: '2.75rem', textAlign: 'center', background: '#FAF5F8', borderRadius: '16px', border: '1px dashed rgba(91, 44, 72, 0.3)', marginBottom: '2rem' }}>
          <BookOpen size={38} color="#5B2C48" style={{ margin: '0 auto 0.75rem' }} />
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0B2348' }}>Your Digital Library is Empty</h3>
          <p style={{ fontSize: '0.88rem', color: '#64748B', maxWidth: '460px', margin: '0.4rem auto 1.2rem' }}>
            Once you purchase an E-Book and payment is verified, it appears here instantly for secure PDF downloads from any device.
          </p>
          <button onClick={onBrowseStore} className="btn btn-sm" style={{ background: '#5B2C48', color: '#FFFFFF', border: 'none', fontWeight: 700, padding: '0.65rem 1.3rem', borderRadius: '9px' }}>
            Explore E-Books | Digital Publications
          </button>
        </div>
      ) : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '1.25rem', marginBottom: '2.5rem' }}>
          {library.map((item) => {
            const dlHref = ebookService.resolveDownloadOrPdfUrl(item.downloadUrl);
            const readHref = ebookService.resolveDownloadOrPdfUrl(
              item.readUrl || (item.downloadUrl.includes('mode=read') ? item.downloadUrl : `${item.downloadUrl}&mode=read`)
            );
            return (
              <div
                key={item.permissionId}
                className="card"
                style={{
                  background: '#FFFFFF',
                  borderRadius: '14px',
                  border: '1px solid #E2E8F0',
                  padding: '1.15rem',
                  display: 'flex',
                  gap: '1rem',
                  alignItems: 'flex-start',
                }}
              >
                <img
                  src={resolveEbookCoverUrl(item.ebook.coverImageUrl, item.ebook.id, item.ebook.title, item.ebook.categoryName)}
                  alt={item.ebook.title}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fallbackApplied === '1') return;
                    img.dataset.fallbackApplied = '1';
                    img.src = getEbookFallbackCoverDataUri(item.ebook.title, item.ebook.categoryName);
                  }}
                  style={{ width: '78px', height: '110px', objectFit: 'cover', borderRadius: '8px', flexShrink: 0, display: 'block', boxShadow: '0 6px 14px rgba(0,0,0,0.15)' }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#059669', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', marginBottom: '0.25rem' }}>
                    <ShieldCheck size={12} /> Verified License
                  </div>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0B2348', margin: '0 0 0.25rem', lineHeight: 1.3 }}>
                    {item.ebook.title}
                  </h4>
                  <div style={{ fontSize: '0.76rem', color: '#64748B', marginBottom: '0.5rem' }}>
                    {item.ebook.author} • {item.ebook.pages} pages • PDF
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#475569', marginBottom: '0.75rem', lineHeight: 1.5 }}>
                    <div>
                      Purchased:{' '}
                      <strong>
                        {new Date(item.purchasedAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </strong>
                    </div>
                    <div>
                      Invoice: <strong style={{ fontFamily: 'monospace' }}>{item.invoiceNumber}</strong> • Downloads: <strong>{item.downloadCount}</strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setReaderItem({ item, readUrl: readHref, downloadUrl: dlHref })}
                      className="btn btn-sm"
                      style={{
                        flex: '1 1 130px',
                        justifyContent: 'center',
                        background: '#5B2C48',
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: 700,
                      }}
                    >
                      <BookOpen size={14} /> Open &amp; Read
                    </button>
                    <button
                      type="button"
                      onClick={() => setDownloadConfirmItem({ item, readUrl: readHref, downloadUrl: dlHref })}
                      className="btn btn-outline btn-sm"
                      style={{
                        borderColor: '#5B2C48',
                        color: '#5B2C48',
                        borderRadius: '8px',
                        fontWeight: 700,
                        background: '#FFFFFF',
                      }}
                    >
                      <Download size={14} /> Download PDF
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Purchase History & GST Invoices */}
      <div className="card" style={{ background: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '1.35rem' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0B2348', marginBottom: '1rem' }}>
          E-Book Purchase History &amp; GST Invoices ({orders.length})
        </h3>
        {orders.length === 0 ? (
          <p style={{ fontSize: '0.86rem', color: '#64748B', margin: 0 }}>No E-Book transactions found for this account.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', borderBottom: '2px solid #E2E8F0', textAlign: 'left' }}>
                  <th style={{ padding: '0.7rem' }}>Order ID</th>
                  <th style={{ padding: '0.7rem' }}>Date</th>
                  <th style={{ padding: '0.7rem' }}>Invoice No</th>
                  <th style={{ padding: '0.7rem' }}>Payment Status</th>
                  <th style={{ padding: '0.7rem', textAlign: 'right' }}>Total Paid</th>
                  <th style={{ padding: '0.7rem', textAlign: 'right' }}>GST Invoice</th>
                </tr>
              </thead>
              <tbody>
                {orders.map(({ order, invoice, invoicePdfUrl, creditNotePdfUrl }) => {
                  const status = order.paymentStatus;
                  return (
                    <tr key={order.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '0.7rem', fontFamily: 'monospace', fontWeight: 700 }}>{order.orderNumber}</td>
                      <td style={{ padding: '0.7rem', color: '#475569' }}>
                        {new Date(order.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </td>
                      <td style={{ padding: '0.7rem', fontFamily: 'monospace', color: '#5B2C48', fontWeight: 700 }}>
                        {order.invoiceNumber || '—'}
                      </td>
                      <td style={{ padding: '0.7rem' }}>
                        {status === 'paid' ? (
                          <span style={{ background: '#DCFCE7', color: '#15803D', fontWeight: 700, fontSize: '0.72rem', padding: '0.2rem 0.55rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <CheckCircle2 size={12} /> Paid &amp; Unlocked
                          </span>
                        ) : status === 'refunded' ? (
                          <span style={{ background: '#FFE4E6', color: '#BE123C', fontWeight: 700, fontSize: '0.72rem', padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
                            Refunded
                          </span>
                        ) : status === 'failed' ? (
                          <span style={{ background: '#FEE2E2', color: '#B91C1C', fontWeight: 700, fontSize: '0.72rem', padding: '0.2rem 0.55rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <XCircle size={12} /> Failed
                          </span>
                        ) : (
                          <span style={{ background: '#FEF3C7', color: '#92400E', fontWeight: 700, fontSize: '0.72rem', padding: '0.2rem 0.55rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <Clock size={12} /> Pending
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.7rem', textAlign: 'right', fontWeight: 700 }}>
                        ₹{order.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ padding: '0.7rem', textAlign: 'right' }}>
                        {invoice && invoicePdfUrl ? (
                          <div className="flex justify-end gap-1.5 flex-wrap">
                            <button
                              onClick={() => setModalInvoice({ invoice, pdfUrl: invoicePdfUrl, isCreditNote: false })}
                              className="btn btn-outline btn-sm"
                              style={{ fontSize: '0.74rem', padding: '0.3rem 0.6rem', borderRadius: '6px' }}
                            >
                              <Eye size={13} /> View
                            </button>
                            <a
                              href={ebookService.resolveDownloadOrPdfUrl(invoicePdfUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-sm"
                              style={{ background: '#0B2348', color: '#FFFFFF', border: 'none', fontSize: '0.74rem', padding: '0.3rem 0.65rem', borderRadius: '6px' }}
                            >
                              <FileText size={13} /> PDF
                            </a>
                            {creditNotePdfUrl && (
                              <a
                                href={ebookService.resolveDownloadOrPdfUrl(creditNotePdfUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-sm"
                                style={{ background: '#BE123C', color: '#FFFFFF', border: 'none', fontSize: '0.74rem', padding: '0.3rem 0.65rem', borderRadius: '6px' }}
                              >
                                Credit Note
                              </a>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Not issued</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalInvoice && (
        <EbookInvoiceModal
          invoice={modalInvoice.invoice}
          pdfUrl={modalInvoice.pdfUrl}
          isCreditNote={modalInvoice.isCreditNote}
          onClose={() => setModalInvoice(null)}
        />
      )}

      {readerItem && (
        <EbookReaderModal
          book={readerItem.item.ebook}
          readUrl={readerItem.readUrl}
          downloadUrl={readerItem.downloadUrl}
          invoiceNumber={readerItem.item.invoiceNumber}
          onClose={() => setReaderItem(null)}
          onDownloaded={fetchLibrary}
        />
      )}

      {downloadConfirmItem && (
        <EbookDownloadConfirmModal
          bookTitle={downloadConfirmItem.item.ebook.title}
          fileSizeHint={`${downloadConfirmItem.item.ebook.pages} pages • Verified PDF License (${downloadConfirmItem.item.invoiceNumber})`}
          onReadOnline={() => {
            const target = downloadConfirmItem;
            setDownloadConfirmItem(null);
            setReaderItem(target);
          }}
          onConfirmDownload={() => {
            const target = downloadConfirmItem;
            setDownloadConfirmItem(null);
            triggerConfirmedPdfDownload(target.downloadUrl, `${target.item.ebook.slug || target.item.ebook.id}.pdf`);
            setTimeout(fetchLibrary, 1200);
          }}
          onCancel={() => setDownloadConfirmItem(null)}
        />
      )}
    </div>
  );
};
