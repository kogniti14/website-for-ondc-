import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  BarChart3,
  ShoppingCart,
  FolderTree,
  MessageSquare,
  Settings,
  ShieldAlert,
  Plus,
  Edit,
  Trash2,
  Upload,
  Download,
  FileText,
  RefreshCw,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Eye,
  Award,
  TrendingUp,
  Sparkles,
  AlertTriangle,
  HardDrive,
} from 'lucide-react';
import {
  Ebook,
  EbookCategory,
  EbookOrder,
  EbookInvoice,
  EbookReview,
  EbookSettings,
  EbookAnalytics,
  EbookDownloadLog,
} from '../../types';
import { ebookService } from '../../services/ebookService';
import { getProductionApiUrl } from '../../services/apiConfig';
import { EbookInvoiceModal } from '../ebooks/EbookInvoiceModal';

type SubTab = 'analytics' | 'books' | 'orders' | 'categories' | 'reviews' | 'logs' | 'settings';

const readFileAsBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });

export const EbookManagement: React.FC = () => {
  const [subTab, setSubTab] = useState<SubTab>('analytics');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [books, setBooks] = useState<Ebook[]>([]);
  const [categories, setCategories] = useState<EbookCategory[]>([]);
  const [orders, setOrders] = useState<EbookOrder[]>([]);
  const [invoices, setInvoices] = useState<EbookInvoice[]>([]);
  const [reviews, setReviews] = useState<EbookReview[]>([]);
  const [downloadLogs, setDownloadLogs] = useState<EbookDownloadLog[]>([]);
  const [settings, setSettings] = useState<EbookSettings>({
    defaultGstRate: 0,
    defaultHsnSacCode: '4901',
    priceIncludesGst: true,
    taxVerifiedByProfessional: false,
    invoicePrefix: 'KM/EBK/2026-27',
    creditNotePrefix: 'CN/EBK/2026-27',
    downloadLinkExpiryMinutes: 30,
    emailLinkExpiryHours: 72,
    maxDownloadsPerHour: 20,
    autoApproveVerifiedReviews: true,
    sendOrderConfirmationEmail: true,
    sendInvoiceEmail: true,
    sendRefundEmail: true,
  });
  const [analytics, setAnalytics] = useState<EbookAnalytics>({
    totalBooksSold: 0,
    totalOrders: 0,
    paidOrders: 0,
    grossSales: 0,
    gstCollected: 0,
    refundedAmount: 0,
    netRevenue: 0,
    bestsellingBooks: [],
    monthlySales: [],
  });

  // Book Editor State
  const [editingBook, setEditingBook] = useState<Partial<Ebook> | null>(null);
  const [tocInput, setTocInput] = useState('');
  const [keywordsInput, setKeywordsInput] = useState('');
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [savingBook, setSavingBook] = useState(false);

  // Category Editor State
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Invoice Modal & Refund Modal State
  const [viewInvoiceModal, setViewInvoiceModal] = useState<{ invoice: EbookInvoice; isCreditNote: boolean } | null>(null);
  const [refundTargetOrder, setRefundTargetOrder] = useState<EbookOrder | null>(null);
  const [refundReason, setRefundReason] = useState('Customer requested refund / duplicate purchase');
  const [processingRefund, setProcessingRefund] = useState(false);

  const showToast = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await ebookService.getAdminOverview();
      setBooks(res.books || []);
      setCategories(res.categories || []);
      setOrders(res.orders || []);
      setInvoices(res.invoices || []);
      setReviews(res.reviews || []);
      setDownloadLogs(res.downloadLogs || []);
      if (res.settings) setSettings(res.settings);
      if (res.analytics) setAnalytics(res.analytics);
    } catch (err: any) {
      showToast('error', err?.message || 'Unable to load E-Books Admin overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const openBookEditor = (book?: Ebook) => {
    if (book) {
      setEditingBook({ ...book });
      setTocInput((book.tableOfContents || []).join('\n'));
      setKeywordsInput((book.keywords || []).join(', '));
    } else {
      const defaultCat = categories[0];
      setEditingBook({
        title: '',
        subtitle: '',
        author: 'Kogniti Minds Editorial',
        publisher: 'KOGNITI MINDS PRIVATE LIMITED',
        categoryId: defaultCat?.id || 'ebk_cat_business',
        categoryName: defaultCat?.name || 'Business & Entrepreneurship',
        language: 'English',
        pages: 120,
        fileFormat: 'PDF',
        publicationDate: new Date().toISOString().slice(0, 10),
        edition: '1st Edition',
        isbn: '',
        mrp: 799,
        sellingPrice: 399,
        gstRate: settings.defaultGstRate,
        hsnSacCode: settings.defaultHsnSacCode,
        priceIncludesGst: settings.priceIncludesGst,
        coverImageUrl: '/ebooks/covers/gem-government-procurement-mastery-guide.svg',
        samplePreviewUrl: '',
        samplePreviewPages: 5,
        shortDescription: '',
        description: '',
        isPublished: true,
        isFeatured: false,
        isBestSeller: false,
        isNewRelease: true,
      });
      setTocInput('Introduction & Overview\nCore Framework & Compliance\nExecution Checklist');
      setKeywordsInput('Kogniti Minds, Guide, PDF');
    }
  };

  const handleUploadBookAsset = async (
    uploadType: 'private_pdf' | 'cover' | 'preview_pdf',
    file: File
  ) => {
    if (!editingBook) return;
    setUploadingField(uploadType);
    try {
      const base64 = await readFileAsBase64(file);
      const res = await ebookService.uploadFile({
        uploadType,
        ebookId: editingBook.id || '',
        fileName: file.name,
        base64,
      });
      if (uploadType === 'private_pdf' && res.privateFileMeta) {
        setEditingBook((prev) => ({
          ...prev,
          privateFileMeta: res.privateFileMeta,
          hasPrivateFile: true,
        } as any));
        showToast('success', `Private E-Book PDF "${file.name}" encrypted & backed up securely.`);
      } else if (uploadType === 'cover' && res.url) {
        setEditingBook((prev) => ({ ...prev, coverImageUrl: res.url }));
        showToast('success', 'Book cover image uploaded.');
      } else if (uploadType === 'preview_pdf' && res.url) {
        setEditingBook((prev) => ({ ...prev, samplePreviewUrl: res.url }));
        showToast('success', 'Sample preview PDF uploaded.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Upload failed.');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBook) return;
    setSavingBook(true);
    try {
      const cat = categories.find((c) => c.id === editingBook.categoryId);
      const payload: Partial<Ebook> = {
        ...editingBook,
        categoryName: cat ? cat.name : editingBook.categoryName,
        tableOfContents: tocInput.split('\n').map((s) => s.trim()).filter(Boolean),
        keywords: keywordsInput.split(',').map((s) => s.trim()).filter(Boolean),
      };
      await ebookService.saveBook(payload);
      showToast('success', 'E-Book saved successfully.');
      setEditingBook(null);
      await loadOverview();
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save E-Book.');
    } finally {
      setSavingBook(false);
    }
  };

  const handleDeleteBook = async (book: Ebook) => {
    if (!window.confirm(`Delete E-Book "${book.title}"? Existing customer orders and invoices remain preserved.`)) {
      return;
    }
    try {
      await ebookService.deleteBook(book.id);
      showToast('success', 'E-Book deleted from catalog.');
      await loadOverview();
    } catch (err: any) {
      showToast('error', err?.message || 'Delete failed.');
    }
  };

  const handleRestoreBackup = async (ebookId: string) => {
    try {
      const res = await ebookService.restoreBackup(ebookId);
      showToast('success', res.message || 'Restored from backup.');
      await loadOverview();
    } catch (err: any) {
      showToast('error', err?.message || 'Restore failed.');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await ebookService.saveCategory({ name: newCatName.trim(), description: newCatDesc.trim(), isActive: true });
      setNewCatName('');
      setNewCatDesc('');
      showToast('success', 'Category saved.');
      await loadOverview();
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save category.');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (!window.confirm('Delete this E-Book category?')) return;
    try {
      await ebookService.deleteCategory(id);
      showToast('success', 'Category deleted.');
      await loadOverview();
    } catch (err: any) {
      showToast('error', err?.message || 'Delete failed.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ebookService.saveSettings(settings);
      showToast('success', 'GST, HSN/SAC & E-Book security settings saved.');
      await loadOverview();
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save settings.');
    }
  };

  const handleConfirmRefund = async () => {
    if (!refundTargetOrder) return;
    setProcessingRefund(true);
    try {
      const res = await ebookService.refundOrder(refundTargetOrder.id, refundReason);
      showToast('success', `Refund processed. Credit Note ${res.creditNoteNumber} issued & access revoked.`);
      setRefundTargetOrder(null);
      await loadOverview();
    } catch (err: any) {
      showToast('error', err?.message || 'Refund processing failed.');
    } finally {
      setProcessingRefund(false);
    }
  };

  const handleModerateReview = async (reviewId: string, status: 'approved' | 'rejected' | 'delete') => {
    try {
      await ebookService.moderateReview(reviewId, status);
      showToast('success', `Review ${status === 'delete' ? 'deleted' : status}.`);
      await loadOverview();
    } catch (err: any) {
      showToast('error', err?.message || 'Moderation failed.');
    }
  };

  const getAdminInvoicePdfUrl = (invoiceId: string, isCreditNote = false) =>
    getProductionApiUrl(
      `/api/ebooks.php?action=invoice-pdf&invoiceId=${encodeURIComponent(invoiceId)}&admin_role=super_admin${isCreditNote ? '&type=credit_note' : ''}`
    );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Module Header */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #5B2C48 0%, #3E1C31 100%)',
          color: '#FFFFFF',
          borderRadius: '16px',
          padding: '1.5rem 1.75rem',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ fontSize: '0.72rem', color: '#FDE68A', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Kogniti Minds Digital Publishing Console
          </div>
          <h2 style={{ color: '#FFFFFF', fontSize: '1.45rem', fontWeight: 800, margin: '0.2rem 0 0' }}>
            E-Books, GST Invoicing &amp; Digital Content Security
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={loadOverview}
            className="btn btn-sm"
            style={{ background: 'rgba(255,255,255,0.14)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.25)', borderRadius: '8px' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            onClick={() => openBookEditor()}
            className="btn btn-sm"
            style={{ background: '#FDE68A', color: '#3E1B30', border: 'none', fontWeight: 800, borderRadius: '8px' }}
          >
            <Plus size={15} /> Add New E-Book
          </button>
        </div>
      </div>

      {/* Tax Validation Warning if not yet verified */}
      {!settings.taxVerifiedByProfessional && (
        <div
          style={{
            background: '#FFFBEB',
            border: '1px solid #FDE68A',
            borderLeft: '4px solid #D97706',
            borderRadius: '10px',
            padding: '0.9rem 1.15rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            fontSize: '0.84rem',
            color: '#92400E',
          }}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} color="#D97706" />
            <span>
              <strong>Tax Compliance Reminder:</strong> Validate applicable GST rates and HSN/SAC classification ({settings.defaultHsnSacCode} @ {settings.defaultGstRate}%) with Kogniti Minds' tax professional under <em>GST &amp; Security Settings</em> before live commercial sales.
            </span>
          </div>
          <button
            onClick={() => setSubTab('settings')}
            className="btn btn-sm"
            style={{ background: '#D97706', color: '#FFFFFF', border: 'none', fontWeight: 700, borderRadius: '7px' }}
          >
            Review GST Config
          </button>
        </div>
      )}

      {notice && (
        <div
          style={{
            padding: '0.85rem 1.1rem',
            borderRadius: '10px',
            background: notice.type === 'success' ? '#ECFDF5' : '#FFF1F2',
            border: `1px solid ${notice.type === 'success' ? '#A7F3D0' : '#FECDD3'}`,
            color: notice.type === 'success' ? '#065F46' : '#BE123C',
            fontWeight: 600,
            fontSize: '0.86rem',
          }}
        >
          {notice.text}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'analytics', label: 'Sales Analytics', icon: BarChart3 },
            { id: 'books', label: `Catalog (${books.length})`, icon: BookOpen },
            { id: 'orders', label: `Orders & Invoices (${orders.length})`, icon: ShoppingCart },
            { id: 'categories', label: `Categories (${categories.length})`, icon: FolderTree },
            { id: 'reviews', label: `Reviews (${reviews.length})`, icon: MessageSquare },
            { id: 'logs', label: `Download Security Logs (${downloadLogs.length})`, icon: ShieldAlert },
            { id: 'settings', label: 'GST & Security Settings', icon: Settings },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className="btn btn-sm"
              style={{
                borderRadius: '10px',
                background: active ? '#5B2C48' : '#FFFFFF',
                color: active ? '#FFFFFF' : '#334155',
                border: active ? '1px solid #5B2C48' : '1px solid #CBD5E1',
                fontWeight: 700,
              }}
            >
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. ANALYTICS TAB */}
      {subTab === 'analytics' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: '1rem' }}>
            {[
              { label: 'Total E-Books Sold', val: String(analytics.totalBooksSold), color: '#5B2C48' },
              { label: 'Total Orders (Paid / All)', val: `${analytics.paidOrders} / ${analytics.totalOrders}`, color: '#0B2348' },
              { label: 'Gross Sales', val: `₹${analytics.grossSales.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, color: '#059669' },
              { label: 'GST Collected', val: `₹${analytics.gstCollected.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, color: '#D97706' },
              { label: 'Net Revenue', val: `₹${analytics.netRevenue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, color: '#0875E1' },
            ].map((kpi) => (
              <div key={kpi.label} className="card" style={{ background: '#FFFFFF', borderRadius: '14px', padding: '1.2rem', border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '0.76rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>{kpi.label}</div>
                <div style={{ fontSize: '1.55rem', fontWeight: 800, color: kpi.color, marginTop: '0.35rem' }}>{kpi.val}</div>
              </div>
            ))}
          </div>

          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
            <div className="card" style={{ background: '#FFFFFF', borderRadius: '14px', padding: '1.35rem', border: '1px solid #E2E8F0' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '0.9rem' }}>Bestselling E-Books</h3>
              {analytics.bestsellingBooks.length === 0 ? (
                <p style={{ fontSize: '0.85rem', color: '#64748B' }}>No paid E-Book sales recorded yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {analytics.bestsellingBooks.map((b, idx) => (
                    <div key={b.ebookId} className="flex items-center justify-between" style={{ padding: '0.65rem 0.85rem', background: '#F8FAFC', borderRadius: '10px' }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                        #{idx + 1} {b.title}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: '#5B2C48', fontWeight: 800 }}>
                        {b.unitsSold} sold • ₹{b.revenue.toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card" style={{ background: '#FFFFFF', borderRadius: '14px', padding: '1.35rem', border: '1px solid #E2E8F0' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '0.9rem' }}>Monthly Sales Report</h3>
              {analytics.monthlySales.length === 0 ? (
                <p style={{ fontSize: '0.85rem', color: '#64748B' }}>Monthly report populates automatically as paid orders arrive.</p>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #E2E8F0', textAlign: 'left' }}>
                      <th style={{ padding: '0.5rem' }}>Month</th>
                      <th style={{ padding: '0.5rem' }}>Orders</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>Gross</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>GST</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>Net</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.monthlySales.map((m) => (
                      <tr key={m.month} style={{ borderBottom: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '0.55rem 0.5rem', fontWeight: 700 }}>{m.month}</td>
                        <td style={{ padding: '0.55rem 0.5rem' }}>{m.orders}</td>
                        <td style={{ padding: '0.55rem 0.5rem', textAlign: 'right' }}>₹{m.grossSales.toFixed(2)}</td>
                        <td style={{ padding: '0.55rem 0.5rem', textAlign: 'right' }}>₹{m.gstCollected.toFixed(2)}</td>
                        <td style={{ padding: '0.55rem 0.5rem', textAlign: 'right', fontWeight: 700 }}>₹{m.netRevenue.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. CATALOG TAB */}
      {subTab === 'books' && (
        <div className="card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '1.35rem', border: '1px solid #E2E8F0' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', borderBottom: '2px solid #E2E8F0', textAlign: 'left' }}>
                  <th style={{ padding: '0.7rem' }}>Book</th>
                  <th style={{ padding: '0.7rem' }}>Category</th>
                  <th style={{ padding: '0.7rem' }}>Pricing &amp; GST</th>
                  <th style={{ padding: '0.7rem' }}>Private PDF &amp; Backup</th>
                  <th style={{ padding: '0.7rem' }}>Labels &amp; Status</th>
                  <th style={{ padding: '0.7rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {books.map((b) => (
                  <tr key={b.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '0.75rem 0.7rem' }}>
                      <div className="flex items-center gap-3">
                        <img src={b.coverImageUrl} alt={b.title} style={{ width: '42px', height: '58px', objectFit: 'cover', borderRadius: '6px' }} />
                        <div>
                          <div style={{ fontWeight: 800, color: '#0B2348' }}>{b.title}</div>
                          <div style={{ fontSize: '0.74rem', color: '#64748B' }}>{b.author} • {b.pages}p</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '0.7rem', color: '#475569' }}>{b.categoryName}</td>
                    <td style={{ padding: '0.7rem' }}>
                      <div style={{ fontWeight: 800, color: '#5B2C48' }}>₹{b.sellingPrice} <span style={{ textDecoration: 'line-through', color: '#94A3B8', fontWeight: 400 }}>₹{b.mrp}</span></div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B' }}>GST: {b.gstRate}% • HSN/SAC: {b.hsnSacCode}</div>
                    </td>
                    <td style={{ padding: '0.7rem' }}>
                      <div className="flex flex-col gap-1">
                        <span style={{ fontSize: '0.74rem', fontWeight: 700, color: b.storageHealth?.hasPrivatePdf ? '#059669' : '#BE123C' }}>
                          {b.storageHealth?.hasPrivatePdf ? '✓ Private PDF Ready' : '✕ Missing Private PDF'}
                        </span>
                        <span style={{ fontSize: '0.7rem', color: '#64748B' }}>
                          {b.storageHealth?.hasBackup ? 'Backup Verified' : 'No Backup'} • {b.totalDownloads || 0} dl
                        </span>
                        {b.storageHealth?.hasBackup && (
                          <button
                            onClick={() => handleRestoreBackup(b.id)}
                            style={{ background: 'none', border: 'none', color: '#0875E1', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', textAlign: 'left', padding: 0 }}
                          >
                            <HardDrive size={11} style={{ display: 'inline', marginRight: '3px' }} /> Restore Backup
                          </button>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '0.7rem' }}>
                      <div className="flex flex-wrap gap-1">
                        <span className={`badge ${b.isPublished ? 'badge-green' : 'badge-red'}`} style={{ fontSize: '0.68rem' }}>
                          {b.isPublished ? 'Published' : 'Draft'}
                        </span>
                        {b.isBestSeller && <span className="badge badge-amber" style={{ fontSize: '0.66rem' }}>Bestseller</span>}
                        {b.isFeatured && <span className="badge badge-purple" style={{ fontSize: '0.66rem' }}>Featured</span>}
                        {b.isNewRelease && <span className="badge badge-blue" style={{ fontSize: '0.66rem' }}>New</span>}
                      </div>
                    </td>
                    <td style={{ padding: '0.7rem', textAlign: 'right' }}>
                      <div className="flex justify-end gap-1.5">
                        <button onClick={() => openBookEditor(b)} className="btn btn-outline btn-sm" style={{ padding: '0.35rem 0.6rem' }}>
                          <Edit size={13} /> Edit
                        </button>
                        <button onClick={() => handleDeleteBook(b)} className="btn btn-outline btn-sm" style={{ padding: '0.35rem 0.6rem', color: '#BE123C', borderColor: '#FECDD3' }}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. ORDERS & INVOICES TAB */}
      {subTab === 'orders' && (
        <div className="card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '1.35rem', border: '1px solid #E2E8F0' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', borderBottom: '2px solid #E2E8F0', textAlign: 'left' }}>
                  <th style={{ padding: '0.7rem' }}>Order &amp; Date</th>
                  <th style={{ padding: '0.7rem' }}>Customer &amp; GSTIN</th>
                  <th style={{ padding: '0.7rem' }}>Invoice / Credit Note</th>
                  <th style={{ padding: '0.7rem' }}>Payment &amp; Webhook</th>
                  <th style={{ padding: '0.7rem', textAlign: 'right' }}>Amount (Taxable + GST)</th>
                  <th style={{ padding: '0.7rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>
                      No E-Book orders placed yet.
                    </td>
                  </tr>
                ) : (
                  orders.map((ord) => {
                    const inv = invoices.find((i) => i.id === ord.invoiceId);
                    return (
                      <tr key={ord.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '0.7rem' }}>
                          <div style={{ fontFamily: 'monospace', fontWeight: 700 }}>{ord.orderNumber}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{new Date(ord.createdAt).toLocaleString('en-IN')}</div>
                        </td>
                        <td style={{ padding: '0.7rem' }}>
                          <div style={{ fontWeight: 700 }}>{ord.customerName}</div>
                          <div style={{ fontSize: '0.73rem', color: '#64748B' }}>{ord.customerEmail} • {ord.customerPhone}</div>
                          <div style={{ fontSize: '0.71rem', color: '#475569' }}>
                            {ord.billingAddress?.state} ({ord.billingAddress?.stateCode}) {ord.customerGstin ? `• GSTIN: ${ord.customerGstin}` : ''}
                          </div>
                        </td>
                        <td style={{ padding: '0.7rem', fontFamily: 'monospace' }}>
                          <div style={{ fontWeight: 700, color: '#5B2C48' }}>{ord.invoiceNumber || '—'}</div>
                          {ord.creditNoteNumber && (
                            <div style={{ fontSize: '0.72rem', color: '#BE123C', fontWeight: 700 }}>CN: {ord.creditNoteNumber}</div>
                          )}
                        </td>
                        <td style={{ padding: '0.7rem' }}>
                          <span
                            className={`badge ${
                              ord.paymentStatus === 'paid' ? 'badge-green' : ord.paymentStatus === 'refunded' ? 'badge-red' : 'badge-amber'
                            }`}
                            style={{ fontSize: '0.7rem' }}
                          >
                            {ord.paymentStatus.toUpperCase()}
                          </span>
                          <div style={{ fontSize: '0.7rem', color: '#64748B', marginTop: '0.2rem' }}>
                            {ord.razorpayPaymentId || 'Awaiting capture'} {ord.webhookVerified ? '• Verified' : ''}
                          </div>
                        </td>
                        <td style={{ padding: '0.7rem', textAlign: 'right' }}>
                          <div style={{ fontWeight: 800 }}>₹{ord.grandTotal.toFixed(2)}</div>
                          <div style={{ fontSize: '0.71rem', color: '#64748B' }}>
                            Taxable ₹{ord.taxableAmount.toFixed(2)} + GST ₹{ord.gstAmount.toFixed(2)}
                          </div>
                        </td>
                        <td style={{ padding: '0.7rem', textAlign: 'right' }}>
                          <div className="flex justify-end gap-1.5 flex-wrap">
                            {inv && (
                              <>
                                <button
                                  onClick={() => setViewInvoiceModal({ invoice: inv, isCreditNote: false })}
                                  className="btn btn-outline btn-sm"
                                  style={{ fontSize: '0.72rem', padding: '0.3rem 0.55rem' }}
                                >
                                  <Eye size={12} /> Invoice
                                </button>
                                <a
                                  href={getAdminInvoicePdfUrl(inv.id, false)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-sm"
                                  style={{ background: '#0B2348', color: '#FFFFFF', border: 'none', fontSize: '0.72rem', padding: '0.3rem 0.55rem' }}
                                >
                                  <Download size={12} /> PDF
                                </a>
                              </>
                            )}
                            {ord.paymentStatus === 'paid' && (
                              <button
                                onClick={() => setRefundTargetOrder(ord)}
                                className="btn btn-outline btn-sm"
                                style={{ color: '#BE123C', borderColor: '#FECDD3', fontSize: '0.72rem', padding: '0.3rem 0.55rem' }}
                              >
                                <RotateCcw size={12} /> Refund
                              </button>
                            )}
                            {inv && ord.paymentStatus === 'refunded' && (
                              <a
                                href={getAdminInvoicePdfUrl(inv.id, true)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-sm"
                                style={{ background: '#BE123C', color: '#FFFFFF', border: 'none', fontSize: '0.72rem', padding: '0.3rem 0.55rem' }}
                              >
                                Credit Note PDF
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. CATEGORIES TAB */}
      {subTab === 'categories' && (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
          <form onSubmit={handleAddCategory} className="card" style={{ background: '#FFFFFF', borderRadius: '14px', padding: '1.35rem', border: '1px solid #E2E8F0' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '0.9rem' }}>Add Configurable Category</h3>
            <div className="form-group">
              <label className="form-label">Category Name *</label>
              <input type="text" className="form-input" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} required placeholder="e.g. Legal & Tax Guides" />
            </div>
            <div className="form-group">
              <label className="form-label">Description</label>
              <textarea className="form-input" rows={2} value={newCatDesc} onChange={(e) => setNewCatDesc(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-sm" style={{ background: '#5B2C48', color: '#FFFFFF', border: 'none', fontWeight: 700 }}>
              <Plus size={14} /> Add Category
            </button>
          </form>

          <div className="card" style={{ background: '#FFFFFF', borderRadius: '14px', padding: '1.35rem', border: '1px solid #E2E8F0' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '0.9rem' }}>Active Bookstore Categories</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {categories.map((c) => (
                <div key={c.id} className="flex items-center justify-between" style={{ padding: '0.7rem 0.9rem', border: '1px solid #E2E8F0', borderRadius: '10px' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{c.name}</div>
                    <div style={{ fontSize: '0.74rem', color: '#64748B' }}>/{c.slug}</div>
                  </div>
                  <button onClick={() => handleDeleteCategory(c.id)} className="btn btn-outline btn-sm" style={{ color: '#BE123C', borderColor: '#FECDD3' }}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. REVIEWS TAB */}
      {subTab === 'reviews' && (
        <div className="card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '1.35rem', border: '1px solid #E2E8F0' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '1rem' }}>Customer Reviews Moderation</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            {reviews.map((r) => (
              <div key={r.id} className="flex flex-wrap justify-between items-center gap-3" style={{ padding: '0.9rem 1rem', border: '1px solid #E2E8F0', borderRadius: '10px', background: '#F8FAFC' }}>
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <div className="flex items-center gap-2">
                    <strong>{r.customerName}</strong>
                    <span style={{ fontSize: '0.75rem', color: '#5B2C48', fontWeight: 700 }}>★ {r.rating}/5</span>
                    <span className={`badge ${r.status === 'approved' ? 'badge-green' : r.status === 'rejected' ? 'badge-red' : 'badge-amber'}`} style={{ fontSize: '0.68rem' }}>
                      {r.status}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748B' }}>{r.ebookTitle}</div>
                  <div style={{ fontSize: '0.84rem', marginTop: '0.25rem' }}><strong>{r.title}:</strong> {r.comment}</div>
                </div>
                <div className="flex gap-1.5">
                  <button onClick={() => handleModerateReview(r.id, 'approved')} className="btn btn-outline btn-sm" style={{ color: '#059669', borderColor: '#A7F3D0' }}>
                    <CheckCircle2 size={13} /> Approve
                  </button>
                  <button onClick={() => handleModerateReview(r.id, 'rejected')} className="btn btn-outline btn-sm" style={{ color: '#D97706', borderColor: '#FDE68A' }}>
                    <XCircle size={13} /> Reject
                  </button>
                  <button onClick={() => handleModerateReview(r.id, 'delete')} className="btn btn-outline btn-sm" style={{ color: '#BE123C', borderColor: '#FECDD3' }}>
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. SECURITY LOGS TAB */}
      {subTab === 'logs' && (
        <div className="card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '1.35rem', border: '1px solid #E2E8F0' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '1rem' }}>Digital Content Security &amp; Download Audit Logs</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', borderBottom: '2px solid #E2E8F0', textAlign: 'left' }}>
                  <th style={{ padding: '0.6rem' }}>Timestamp</th>
                  <th style={{ padding: '0.6rem' }}>Action</th>
                  <th style={{ padding: '0.6rem' }}>Customer Email</th>
                  <th style={{ padding: '0.6rem' }}>E-Book / Order</th>
                  <th style={{ padding: '0.6rem' }}>IP Address</th>
                  <th style={{ padding: '0.6rem' }}>Reason</th>
                </tr>
              </thead>
              <tbody>
                {downloadLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center', color: '#64748B' }}>No download activity logged yet.</td>
                  </tr>
                ) : (
                  downloadLogs.map((l) => (
                    <tr key={l.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '0.6rem' }}>{new Date(l.timestamp).toLocaleString('en-IN')}</td>
                      <td style={{ padding: '0.6rem' }}>
                        <span className={`badge ${l.action === 'download_success' ? 'badge-green' : 'badge-red'}`} style={{ fontSize: '0.68rem' }}>
                          {l.action}
                        </span>
                      </td>
                      <td style={{ padding: '0.6rem' }}>{l.customerEmail || '—'}</td>
                      <td style={{ padding: '0.6rem', fontFamily: 'monospace' }}>{l.ebookId} / {l.orderId}</td>
                      <td style={{ padding: '0.6rem', fontFamily: 'monospace' }}>{l.ipAddress}</td>
                      <td style={{ padding: '0.6rem' }}>{l.reason}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. SETTINGS TAB */}
      {subTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '1.5rem', border: '1px solid #E2E8F0' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0B2348', marginBottom: '1rem' }}>
            GST Classification, Sequential Invoicing &amp; Digital Security Config
          </h3>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Default GST Rate (%)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                max={28}
                className="form-input"
                value={settings.defaultGstRate}
                onChange={(e) => setSettings({ ...settings, defaultGstRate: Number(e.target.value) })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Default HSN / SAC Code</label>
              <input
                type="text"
                className="form-input"
                value={settings.defaultHsnSacCode}
                onChange={(e) => setSettings({ ...settings, defaultHsnSacCode: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Invoice Prefix</label>
              <input
                type="text"
                className="form-input"
                value={settings.invoicePrefix}
                onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Credit Note Prefix</label>
              <input
                type="text"
                className="form-input"
                value={settings.creditNotePrefix}
                onChange={(e) => setSettings({ ...settings, creditNotePrefix: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Download Link Expiry (Minutes)</label>
              <input
                type="number"
                min={5}
                className="form-input"
                value={settings.downloadLinkExpiryMinutes}
                onChange={(e) => setSettings({ ...settings, downloadLinkExpiryMinutes: Number(e.target.value) })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Max Downloads / Hour (Rate Limit)</label>
              <input
                type="number"
                min={5}
                className="form-input"
                value={settings.maxDownloadsPerHour}
                onChange={(e) => setSettings({ ...settings, maxDownloadsPerHour: Number(e.target.value) })}
              />
            </div>
          </div>

          <div style={{ background: '#FAF5F8', border: '1px solid rgba(91, 44, 72, 0.2)', borderRadius: '12px', padding: '1rem', marginTop: '0.75rem', marginBottom: '1rem' }}>
            <label className="flex items-center gap-2" style={{ fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer', marginBottom: '0.65rem' }}>
              <input
                type="checkbox"
                checked={settings.taxVerifiedByProfessional}
                onChange={(e) => setSettings({ ...settings, taxVerifiedByProfessional: e.target.checked })}
              />
              GST Rate &amp; HSN/SAC Classification Validated by Company Tax Professional
            </label>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
              <input
                type="text"
                className="form-input"
                placeholder="CA / Tax Advisor Name & Firm"
                value={settings.taxVerifiedByName || ''}
                onChange={(e) => setSettings({ ...settings, taxVerifiedByName: e.target.value })}
              />
              <input
                type="date"
                className="form-input"
                value={settings.taxVerifiedDate || ''}
                onChange={(e) => setSettings({ ...settings, taxVerifiedDate: e.target.value })}
              />
            </div>
          </div>

          <button type="submit" className="btn" style={{ background: '#5B2C48', color: '#FFFFFF', border: 'none', fontWeight: 700 }}>
            Save E-Book Settings
          </button>
        </form>
      )}

      {/* BOOK EDITOR MODAL */}
      {editingBook && (
        <div
          className="modal-overlay"
          onClick={() => setEditingBook(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.75)', zIndex: 10050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', overflowY: 'auto' }}
        >
          <form
            onSubmit={handleSaveBook}
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: '820px', background: '#FFFFFF', borderRadius: '16px', padding: '1.75rem', maxHeight: '92vh', overflowY: 'auto' }}
          >
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#5B2C48', marginBottom: '1rem' }}>
              {editingBook.id ? 'Edit E-Book' : 'Add New E-Book'}
            </h3>

            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label">Title *</label>
                <input type="text" className="form-input" required value={editingBook.title || ''} onChange={(e) => setEditingBook({ ...editingBook, title: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Subtitle</label>
                <input type="text" className="form-input" value={editingBook.subtitle || ''} onChange={(e) => setEditingBook({ ...editingBook, subtitle: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Author *</label>
                <input type="text" className="form-input" required value={editingBook.author || ''} onChange={(e) => setEditingBook({ ...editingBook, author: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Category *</label>
                <select className="form-input" value={editingBook.categoryId || ''} onChange={(e) => setEditingBook({ ...editingBook, categoryId: e.target.value })}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Regular Price (MRP ₹) *</label>
                <input type="number" className="form-input" required min={1} value={editingBook.mrp || 0} onChange={(e) => setEditingBook({ ...editingBook, mrp: Number(e.target.value) })} />
              </div>
              <div className="form-group">
                <label className="form-label">Discounted Selling Price (₹) *</label>
                <input type="number" className="form-input" required min={1} value={editingBook.sellingPrice || 0} onChange={(e) => setEditingBook({ ...editingBook, sellingPrice: Number(e.target.value) })} />
              </div>
              <div className="form-group">
                <label className="form-label">GST Rate (%)</label>
                <input type="number" step="0.01" min={0} max={28} className="form-input" value={editingBook.gstRate ?? 0} onChange={(e) => setEditingBook({ ...editingBook, gstRate: Number(e.target.value) })} />
              </div>
              <div className="form-group">
                <label className="form-label">HSN / SAC Code</label>
                <input type="text" className="form-input" value={editingBook.hsnSacCode || ''} onChange={(e) => setEditingBook({ ...editingBook, hsnSacCode: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Pages</label>
                <input type="number" className="form-input" value={editingBook.pages || 100} onChange={(e) => setEditingBook({ ...editingBook, pages: Number(e.target.value) })} />
              </div>
              <div className="form-group">
                <label className="form-label">Language</label>
                <input type="text" className="form-input" value={editingBook.language || 'English'} onChange={(e) => setEditingBook({ ...editingBook, language: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Publication Date</label>
                <input type="date" className="form-input" value={editingBook.publicationDate || ''} onChange={(e) => setEditingBook({ ...editingBook, publicationDate: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Edition</label>
                <input type="text" className="form-input" value={editingBook.edition || ''} onChange={(e) => setEditingBook({ ...editingBook, edition: e.target.value })} />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Short Description</label>
              <input type="text" className="form-input" value={editingBook.shortDescription || ''} onChange={(e) => setEditingBook({ ...editingBook, shortDescription: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Detailed Description</label>
              <textarea className="form-input" rows={3} value={editingBook.description || ''} onChange={(e) => setEditingBook({ ...editingBook, description: e.target.value })} />
            </div>
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label">Table of Contents (one chapter per line)</label>
                <textarea className="form-input" rows={4} value={tocInput} onChange={(e) => setTocInput(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Search Keywords (comma separated)</label>
                <textarea className="form-input" rows={4} value={keywordsInput} onChange={(e) => setKeywordsInput(e.target.value)} />
              </div>
            </div>

            {/* Secure Uploads */}
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem', background: '#FAF5F8', padding: '1rem', borderRadius: '12px', marginBottom: '1rem' }}>
              <div>
                <label className="form-label">Full Paid E-Book PDF (Private Storage)</label>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => e.target.files?.[0] && handleUploadBookAsset('private_pdf', e.target.files[0])}
                />
                {uploadingField === 'private_pdf' && <div style={{ fontSize: '0.74rem', color: '#5B2C48' }}>Encrypting & backing up PDF...</div>}
              </div>
              <div>
                <label className="form-label">Book Cover Image (PNG/JPG/WEBP)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => e.target.files?.[0] && handleUploadBookAsset('cover', e.target.files[0])}
                />
              </div>
              <div>
                <label className="form-label">Sample Preview PDF (Public Excerpt)</label>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => e.target.files?.[0] && handleUploadBookAsset('preview_pdf', e.target.files[0])}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4" style={{ marginBottom: '1.25rem', fontSize: '0.84rem' }}>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={editingBook.isPublished !== false} onChange={(e) => setEditingBook({ ...editingBook, isPublished: e.target.checked })} /> Published</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editingBook.isFeatured)} onChange={(e) => setEditingBook({ ...editingBook, isFeatured: e.target.checked })} /> Featured</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editingBook.isBestSeller)} onChange={(e) => setEditingBook({ ...editingBook, isBestSeller: e.target.checked })} /> Bestseller</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editingBook.isNewRelease)} onChange={(e) => setEditingBook({ ...editingBook, isNewRelease: e.target.checked })} /> New Release</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={editingBook.priceIncludesGst !== false} onChange={(e) => setEditingBook({ ...editingBook, priceIncludesGst: e.target.checked })} /> Price Includes GST</label>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingBook(null)} className="btn btn-outline btn-sm">Cancel</button>
              <button type="submit" disabled={savingBook} className="btn btn-sm" style={{ background: '#5B2C48', color: '#FFFFFF', border: 'none', fontWeight: 700 }}>
                {savingBook ? 'Saving...' : 'Save E-Book'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REFUND MODAL */}
      {refundTargetOrder && (
        <div
          className="modal-overlay"
          onClick={() => setRefundTargetOrder(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.75)', zIndex: 10055, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '480px', background: '#FFFFFF', borderRadius: '14px', padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#BE123C', marginBottom: '0.6rem' }}>
              Process Refund &amp; Issue Credit Note
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#475569', marginBottom: '1rem' }}>
              Order <strong>{refundTargetOrder.orderNumber}</strong> (₹{refundTargetOrder.grandTotal.toFixed(2)}). This will issue a sequential GST Credit Note, revoke download permissions, and email the customer.
            </p>
            <div className="form-group">
              <label className="form-label">Refund Reason *</label>
              <textarea className="form-input" rows={3} value={refundReason} onChange={(e) => setRefundReason(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setRefundTargetOrder(null)} className="btn btn-outline btn-sm">Cancel</button>
              <button onClick={handleConfirmRefund} disabled={processingRefund} className="btn btn-sm" style={{ background: '#BE123C', color: '#FFFFFF', border: 'none', fontWeight: 700 }}>
                {processingRefund ? 'Processing...' : 'Confirm Refund & Credit Note'}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewInvoiceModal && (
        <EbookInvoiceModal
          invoice={viewInvoiceModal.invoice}
          pdfUrl={getAdminInvoicePdfUrl(viewInvoiceModal.invoice.id, viewInvoiceModal.isCreditNote)}
          isCreditNote={viewInvoiceModal.isCreditNote}
          onClose={() => setViewInvoiceModal(null)}
        />
      )}
    </div>
  );
};
