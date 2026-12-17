import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Star,
  Eye,
  ShoppingBag,
  ShieldCheck,
  FileText,
  Globe,
  Calendar,
  Layers,
  CheckCircle2,
  ListOrdered,
  Download,
  Send,
  Award,
  TrendingUp,
  Sparkles,
} from 'lucide-react';
import { Ebook, EbookReview, EbookSettings } from '../../types';
import { ebookService, calculateEbookTaxPreview } from '../../services/ebookService';
import { useAuth } from '../../context/AuthContext';
import { EbookPreviewModal } from '../../components/ebooks/EbookPreviewModal';
import { EbookCheckoutModal } from '../../components/ebooks/EbookCheckoutModal';

interface EbookDetailPageProps {
  bookIdOrSlug: string;
  onBackToStore: () => void;
  onGoToLibrary: () => void;
  onOpenAuth?: (mode?: 'login' | 'register', notice?: string) => void;
}

export const EbookDetailPage: React.FC<EbookDetailPageProps> = ({
  bookIdOrSlug,
  onBackToStore,
  onGoToLibrary,
  onOpenAuth,
}) => {
  const { b2cUser, b2bBusiness } = useAuth();
  const isAuthenticated = Boolean(
    (b2cUser?.id && b2cUser?.email) || (b2bBusiness?.id && b2bBusiness?.businessEmail)
  );
  const [book, setBook] = useState<Ebook | null>(null);
  const [reviews, setReviews] = useState<EbookReview[]>([]);
  const [settings, setSettings] = useState<Partial<EbookSettings>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showPreview, setShowPreview] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [pendingBuyAfterAuth, setPendingBuyAfterAuth] = useState(false);

  useEffect(() => {
    if (isAuthenticated && pendingBuyAfterAuth) {
      setShowCheckout(true);
      setPendingBuyAfterAuth(false);
    }
  }, [isAuthenticated, pendingBuyAfterAuth]);

  const handleBuyNow = () => {
    if (!isAuthenticated) {
      setPendingBuyAfterAuth(true);
      onOpenAuth?.(
        'login',
        'Account login is compulsory before purchasing an E-Book. Please sign in or create an account to continue.'
      );
      return;
    }
    setShowCheckout(true);
  };

  // Review Form State
  const [revName, setRevName] = useState(b2cUser?.name || b2bBusiness?.contactPerson || '');
  const [revEmail, setRevEmail] = useState(b2cUser?.email || b2bBusiness?.businessEmail || '');
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revNotice, setRevNotice] = useState<string | null>(null);

  useEffect(() => {
    loadBook();
  }, [bookIdOrSlug]);

  const loadBook = async () => {
    setLoading(true);
    setError(null);
    try {
      const [bookRes, catRes] = await Promise.all([
        ebookService.getBook(bookIdOrSlug),
        ebookService.getCatalog().catch(() => ({ settings: {} })),
      ]);
      setBook(bookRes.book);
      setReviews(bookRes.reviews || []);
      setSettings((catRes as any).settings || {});
      if (typeof document !== 'undefined' && bookRes.book) {
        document.title = `${bookRes.book.title} | Kogniti Minds Digital Publications`;
      }
    } catch (err: any) {
      setError(err?.message || 'E-Book not found.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!book) return;
    setRevSubmitting(true);
    setRevNotice(null);
    try {
      const res = await ebookService.submitReview({
        ebookId: book.id,
        customerName: revName.trim(),
        customerEmail: revEmail.trim(),
        userId: b2cUser?.id || b2bBusiness?.id,
        rating: revRating,
        title: revTitle.trim(),
        comment: revComment.trim(),
      });
      setRevNotice(
        res.status === 'approved'
          ? 'Thank you! Your verified review has been published.'
          : 'Thank you! Your review has been submitted for moderation.'
      );
      setRevTitle('');
      setRevComment('');
      loadBook();
    } catch (err: any) {
      setRevNotice(err?.message || 'Unable to submit review.');
    } finally {
      setRevSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 1.25rem', textAlign: 'center' }}>
        <p style={{ color: '#64748B' }}>Loading E-Book details...</p>
      </div>
    );
  }

  if (error || !book) {
    return (
      <div className="container" style={{ padding: '4rem 1.25rem', textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '0.75rem' }}>Publication Not Found</h2>
        <p style={{ color: '#64748B', marginBottom: '1.25rem' }}>{error || 'This E-Book is unavailable.'}</p>
        <button onClick={onBackToStore} className="btn" style={{ background: '#5B2C48', color: '#FFFFFF' }}>
          <ArrowLeft size={16} /> Back to E-Books Store
        </button>
      </div>
    );
  }

  const taxInfo = calculateEbookTaxPreview(book, 'Uttar Pradesh', settings);
  const discountPct = book.mrp > book.sellingPrice ? Math.round(((book.mrp - book.sellingPrice) / book.mrp) * 100) : 0;

  return (
    <div style={{ background: '#F8FAFC', minHeight: '85vh', paddingBottom: '5rem' }}>
      {/* Breadcrumb Bar */}
      <div style={{ background: '#FFFFFF', borderBottom: '1px solid #E2E8F0', padding: '0.85rem 0' }}>
        <div className="container flex items-center justify-between flex-wrap gap-3">
          <button
            onClick={onBackToStore}
            className="flex items-center gap-2"
            style={{ background: 'none', border: 'none', color: '#5B2C48', fontWeight: 700, fontSize: '0.86rem', cursor: 'pointer' }}
          >
            <ArrowLeft size={16} /> Back to E-Books | Digital Publications
          </button>
          <div style={{ fontSize: '0.78rem', color: '#64748B' }}>
            Category: <strong style={{ color: '#0B2348' }}>{book.categoryName}</strong>
          </div>
        </div>
      </div>

      {/* Main Product Section */}
      <div className="container" style={{ paddingTop: '2.25rem' }}>
        <div
          className="card"
          style={{
            background: '#FFFFFF',
            borderRadius: '20px',
            padding: '2rem',
            border: '1px solid #E2E8F0',
            boxShadow: '0 10px 30px rgba(15, 23, 42, 0.05)',
          }}
        >
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '2rem', alignItems: 'start' }}>
            {/* Left: Cover & Quick Preview */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', background: '#FAF5F8', borderRadius: '16px', padding: '2rem', border: '1px solid rgba(91, 44, 72, 0.12)' }}>
              <img
                src={book.coverImageUrl}
                alt={book.title}
                style={{
                  width: '100%',
                  maxWidth: '280px',
                  borderRadius: '12px',
                  boxShadow: '0 20px 36px rgba(15, 23, 42, 0.25)',
                  marginBottom: '1.35rem',
                }}
              />
              <button
                onClick={() => setShowPreview(true)}
                className="btn btn-outline"
                style={{
                  width: '100%',
                  maxWidth: '280px',
                  justifyContent: 'center',
                  borderColor: '#5B2C48',
                  color: '#5B2C48',
                  fontWeight: 700,
                  borderRadius: '10px',
                  background: '#FFFFFF',
                }}
              >
                <Eye size={16} /> Read Sample Preview ({book.samplePreviewPages || 5} Pages)
              </button>
            </div>

            {/* Right: Metadata, Price, GST & Buy Now */}
            <div>
              <div className="flex flex-wrap gap-2" style={{ marginBottom: '0.75rem' }}>
                <span style={{ background: 'rgba(91, 44, 72, 0.1)', color: '#5B2C48', fontSize: '0.74rem', fontWeight: 800, padding: '0.25rem 0.7rem', borderRadius: '999px' }}>
                  {book.categoryName}
                </span>
                {book.isBestSeller && (
                  <span style={{ background: '#FEF3C7', color: '#92400E', fontSize: '0.74rem', fontWeight: 800, padding: '0.25rem 0.7rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <TrendingUp size={12} /> Bestseller
                  </span>
                )}
                {book.isNewRelease && (
                  <span style={{ background: '#DCFCE7', color: '#065F46', fontSize: '0.74rem', fontWeight: 800, padding: '0.25rem 0.7rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Sparkles size={12} /> New Release
                  </span>
                )}
                {book.isFeatured && (
                  <span style={{ background: '#5B2C48', color: '#FFFFFF', fontSize: '0.74rem', fontWeight: 800, padding: '0.25rem 0.7rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Award size={12} /> Featured
                  </span>
                )}
              </div>

              <h1 style={{ fontSize: 'clamp(1.5rem, 2.8vw, 2.15rem)', fontWeight: 800, color: '#0B2348', lineHeight: 1.2, marginBottom: '0.5rem' }}>
                {book.title}
              </h1>
              <p style={{ fontSize: '1.02rem', color: '#475569', lineHeight: 1.5, marginBottom: '1rem' }}>
                {book.subtitle}
              </p>

              {/* Rating & Author */}
              <div className="flex flex-wrap items-center gap-4" style={{ marginBottom: '1.25rem', fontSize: '0.86rem' }}>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} size={16} fill={s <= Math.round(book.rating || 5) ? '#F59E0B' : 'none'} color="#F59E0B" />
                  ))}
                  <strong style={{ marginLeft: '0.25rem' }}>{(book.rating || 5).toFixed(1)}</strong>
                  <span style={{ color: '#64748B' }}>({book.reviewCount || 0} reviews)</span>
                </div>
                <span style={{ color: '#CBD5E1' }}>|</span>
                <span>Author: <strong style={{ color: '#0B2348' }}>{book.author}</strong></span>
              </div>

              {/* Specifications Grid */}
              <div
                className="grid"
                style={{
                  gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                  gap: '0.75rem',
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: '12px',
                  padding: '1rem',
                  marginBottom: '1.35rem',
                  fontSize: '0.82rem',
                }}
              >
                <div>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem' }}>Publisher</span>
                  <strong style={{ color: '#0B2348' }}>{book.publisher || 'KOGNITI MINDS PRIVATE LIMITED'}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem' }}>Language</span>
                  <strong className="flex items-center gap-1"><Globe size={13} color="#5B2C48" /> {book.language || 'English'}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem' }}>Number of Pages</span>
                  <strong className="flex items-center gap-1"><BookOpen size={13} color="#5B2C48" /> {book.pages} Pages</strong>
                </div>
                <div>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem' }}>File Format</span>
                  <strong className="flex items-center gap-1"><FileText size={13} color="#5B2C48" /> {book.fileFormat || 'PDF'} (Digital)</strong>
                </div>
                <div>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem' }}>Publication Date</span>
                  <strong className="flex items-center gap-1"><Calendar size={13} color="#5B2C48" /> {book.publicationDate}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.72rem' }}>Edition</span>
                  <strong className="flex items-center gap-1"><Layers size={13} color="#5B2C48" /> {book.edition}</strong>
                </div>
              </div>

              {/* Price & GST Details Box */}
              <div
                style={{
                  background: '#FAF5F8',
                  border: '1.5px solid rgba(91, 44, 72, 0.22)',
                  borderRadius: '14px',
                  padding: '1.25rem',
                  marginBottom: '1.35rem',
                }}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-3">
                    <span style={{ fontSize: '2rem', fontWeight: 800, color: '#5B2C48' }}>
                      ₹{taxInfo.grandTotal.toLocaleString('en-IN')}
                    </span>
                    {book.mrp > book.sellingPrice && (
                      <span style={{ fontSize: '1.05rem', color: '#94A3B8', textDecoration: 'line-through' }}>
                        ₹{book.mrp.toLocaleString('en-IN')}
                      </span>
                    )}
                    {discountPct > 0 && (
                      <span style={{ background: '#FFE4E6', color: '#BE123C', fontSize: '0.76rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
                        Save {discountPct}%
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#475569' }}>
                    HSN/SAC: <strong>{book.hsnSacCode || settings.defaultHsnSacCode || '4901'}</strong> • GST Rate: <strong>{taxInfo.gstRate}%</strong>{' '}
                    ({book.priceIncludesGst ? 'Inclusive' : 'Extra'})
                  </div>
                </div>

                <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '0.45rem' }}>
                  Taxable Value: ₹{taxInfo.taxableAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} • GST: ₹{taxInfo.gstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} • Official GST Tax Invoice issued automatically.
                </div>

                <div className="flex flex-wrap gap-3" style={{ marginTop: '1.1rem' }}>
                  <button
                    onClick={handleBuyNow}
                    className="btn"
                    style={{
                      flex: '1 1 220px',
                      justifyContent: 'center',
                      background: '#5B2C48',
                      color: '#FFFFFF',
                      border: 'none',
                      padding: '0.9rem 1.5rem',
                      borderRadius: '10px',
                      fontWeight: 800,
                      fontSize: '1rem',
                    }}
                  >
                    <ShoppingBag size={18} /> Buy Now &amp; Download Instantly
                  </button>
                  <button
                    onClick={() => setShowPreview(true)}
                    className="btn btn-outline"
                    style={{
                      borderColor: '#5B2C48',
                      color: '#5B2C48',
                      padding: '0.9rem 1.25rem',
                      borderRadius: '10px',
                      fontWeight: 700,
                      background: '#FFFFFF',
                    }}
                  >
                    <Eye size={18} /> Sample Preview
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-4" style={{ fontSize: '0.8rem', color: '#475569' }}>
                <span className="flex items-center gap-1.5"><Download size={15} color="#5B2C48" /> Lifetime My Library Access</span>
                <span className="flex items-center gap-1.5"><ShieldCheck size={15} color="#059669" /> Razorpay Verified Payment</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 size={15} color="#059669" /> Instant Email Delivery</span>
              </div>
              <div style={{ marginTop: '0.85rem', fontSize: '0.75rem', color: '#64748B', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '0.65rem 0.85rem', lineHeight: 1.5 }}>
                <strong style={{ color: '#5B2C48' }}>Digital Access &amp; Return Notice:</strong> Delivered electronically in PDF format via My Library &amp; expiring email links. No return, exchange, cancellation, or change-of-mind refund applies after successful delivery, download, activation, or access (subject to applicable law). Duplicate payments, failed delivery, inaccessible files, or materially incorrect descriptions are investigated and remedied.
              </div>
            </div>
          </div>

          {/* Detailed Description & Table of Contents */}
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '2rem', marginTop: '2.5rem', paddingTop: '2rem', borderTop: '1px solid #E2E8F0' }}>
            <div>
              <h2 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#0B2348', marginBottom: '0.85rem' }}>
                About This Publication
              </h2>
              <p style={{ fontSize: '0.95rem', color: '#334155', lineHeight: 1.75 }}>
                {book.description}
              </p>
              {book.isbn && (
                <div style={{ marginTop: '1rem', fontSize: '0.82rem', color: '#64748B' }}>
                  <strong>ISBN:</strong> <span style={{ fontFamily: 'monospace' }}>{book.isbn}</span>
                </div>
              )}
            </div>

            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '1.35rem' }}>
              <h2 className="flex items-center gap-2" style={{ fontSize: '1.2rem', fontWeight: 800, color: '#5B2C48', marginBottom: '0.9rem' }}>
                <ListOrdered size={19} /> Table of Contents
              </h2>
              <ol style={{ paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.55rem', fontSize: '0.9rem', color: '#1E293B' }}>
                {(book.tableOfContents || []).map((ch, i) => (
                  <li key={i} style={{ lineHeight: 1.45 }}>
                    <span style={{ fontWeight: 600 }}>{ch}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>

        {/* Customer Ratings & Reviews */}
        <div
          className="card"
          style={{
            background: '#FFFFFF',
            borderRadius: '20px',
            padding: '2rem',
            border: '1px solid #E2E8F0',
            marginTop: '2rem',
          }}
        >
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '2rem' }}>
            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0B2348', marginBottom: '1rem' }}>
                Reader Ratings &amp; Reviews ({reviews.length})
              </h2>

              {reviews.length === 0 ? (
                <p style={{ color: '#64748B', fontSize: '0.9rem' }}>
                  No reviews yet. Purchase and share the first verified review!
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {reviews.map((rev) => (
                    <div key={rev.id} style={{ padding: '1rem', borderRadius: '12px', border: '1px solid #E2E8F0', background: '#F8FAFC' }}>
                      <div className="flex items-center justify-between flex-wrap gap-2" style={{ marginBottom: '0.4rem' }}>
                        <div className="flex items-center gap-2">
                          <strong style={{ fontSize: '0.9rem', color: '#0B2348' }}>{rev.customerName}</strong>
                          {rev.isVerifiedPurchase && (
                            <span style={{ background: '#DCFCE7', color: '#15803D', fontSize: '0.68rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: '999px' }}>
                              ✓ Verified Purchaser
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star key={n} size={13} fill={n <= rev.rating ? '#F59E0B' : 'none'} color="#F59E0B" />
                          ))}
                        </div>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#1E293B', marginBottom: '0.25rem' }}>{rev.title}</div>
                      <p style={{ fontSize: '0.84rem', color: '#475569', lineHeight: 1.5, margin: 0 }}>{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleSubmitReview} style={{ background: '#FAF5F8', borderRadius: '14px', padding: '1.35rem', border: '1px solid rgba(91, 44, 72, 0.16)' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#5B2C48', marginBottom: '0.85rem' }}>
                Write a Review
              </h3>
              {revNotice && (
                <div style={{ padding: '0.7rem 0.9rem', background: '#ECFDF5', color: '#065F46', borderRadius: '8px', fontSize: '0.82rem', marginBottom: '0.85rem', fontWeight: 600 }}>
                  {revNotice}
                </div>
              )}
              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.65rem', marginBottom: '0.75rem' }}>
                <div>
                  <label className="form-label">Your Name *</label>
                  <input type="text" className="form-input" value={revName} onChange={(e) => setRevName(e.target.value)} required />
                </div>
                <div>
                  <label className="form-label">Purchase Email</label>
                  <input type="email" className="form-input" value={revEmail} onChange={(e) => setRevEmail(e.target.value)} placeholder="For verified badge" />
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                <label className="form-label">Rating</label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((r) => (
                    <button
                      type="button"
                      key={r}
                      onClick={() => setRevRating(r)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.2rem' }}
                    >
                      <Star size={22} fill={r <= revRating ? '#F59E0B' : 'none'} color="#F59E0B" />
                    </button>
                  ))}
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                <label className="form-label">Review Title</label>
                <input type="text" className="form-input" value={revTitle} onChange={(e) => setRevTitle(e.target.value)} placeholder="Summarize your experience" />
              </div>
              <div className="form-group" style={{ marginBottom: '0.9rem' }}>
                <label className="form-label">Review Comment *</label>
                <textarea className="form-input" rows={3} value={revComment} onChange={(e) => setRevComment(e.target.value)} required placeholder="Share how this E-Book helped you..." />
              </div>
              <button
                type="submit"
                disabled={revSubmitting}
                className="btn btn-sm"
                style={{ background: '#5B2C48', color: '#FFFFFF', border: 'none', fontWeight: 700, padding: '0.6rem 1.2rem', borderRadius: '8px' }}
              >
                <Send size={14} /> {revSubmitting ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          </div>
        </div>
      </div>

      {showPreview && (
        <EbookPreviewModal
          book={book}
          onClose={() => setShowPreview(false)}
          onBuyNow={() => {
            setShowPreview(false);
            handleBuyNow();
          }}
        />
      )}

      {showCheckout && (
        <EbookCheckoutModal
          book={book}
          settings={settings}
          onClose={() => setShowCheckout(false)}
          onGoToLibrary={onGoToLibrary}
          onOpenAuth={onOpenAuth}
        />
      )}
    </div>
  );
};
