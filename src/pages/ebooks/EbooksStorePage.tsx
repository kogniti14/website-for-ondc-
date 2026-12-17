import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  BookOpen,
  Star,
  Sparkles,
  Award,
  TrendingUp,
  Eye,
  ShoppingBag,
  FileText,
  ShieldCheck,
  Download,
  Library,
  Filter,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { Ebook, EbookCategory, EbookReview, EbookSettings } from '../../types';
import { ebookService } from '../../services/ebookService';
import { useAuth } from '../../context/AuthContext';
import { EbookPreviewModal } from '../../components/ebooks/EbookPreviewModal';
import { EbookCheckoutModal } from '../../components/ebooks/EbookCheckoutModal';

interface EbooksStorePageProps {
  initialCategorySlug?: string | null;
  onOpenBookDetail: (book: Ebook) => void;
  onGoToLibrary: () => void;
  onOpenAuth?: (mode?: 'login' | 'register', notice?: string) => void;
}

export const EbooksStorePage: React.FC<EbooksStorePageProps> = ({
  initialCategorySlug,
  onOpenBookDetail,
  onGoToLibrary,
  onOpenAuth,
}) => {
  const { b2cUser, b2bBusiness } = useAuth();
  const isAuthenticated = Boolean(
    (b2cUser?.id && b2cUser?.email) || (b2bBusiness?.id && b2bBusiness?.businessEmail)
  );
  const [books, setBooks] = useState<Ebook[]>([]);
  const [categories, setCategories] = useState<EbookCategory[]>([]);
  const [settings, setSettings] = useState<Partial<EbookSettings>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [badgeFilter, setBadgeFilter] = useState<'all' | 'bestseller' | 'new' | 'featured'>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'rating'>('featured');

  const [previewBook, setPreviewBook] = useState<Ebook | null>(null);
  const [checkoutBook, setCheckoutBook] = useState<Ebook | null>(null);
  const [pendingBuyBook, setPendingBuyBook] = useState<Ebook | null>(null);

  useEffect(() => {
    if (isAuthenticated && pendingBuyBook) {
      setCheckoutBook(pendingBuyBook);
      setPendingBuyBook(null);
    }
  }, [isAuthenticated, pendingBuyBook]);

  const handleBuyNow = (book: Ebook) => {
    if (!isAuthenticated) {
      setPendingBuyBook(book);
      onOpenAuth?.(
        'login',
        'Account login is compulsory before purchasing an E-Book. Please sign in or create an account to continue.'
      );
      return;
    }
    setCheckoutBook(book);
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = 'E-Books & Digital Publications | Kogniti Minds Private Limited';
    }
    loadCatalog();
  }, []);

  useEffect(() => {
    if (initialCategorySlug && categories.length > 0) {
      const match = categories.find(
        (c) => c.slug.toLowerCase() === initialCategorySlug.toLowerCase() || c.id === initialCategorySlug
      );
      if (match) setSelectedCategory(match.id);
    } else if (!initialCategorySlug) {
      setSelectedCategory('all');
    }
  }, [initialCategorySlug, categories]);

  const loadCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ebookService.getCatalog();
      setBooks(res.books || []);
      setCategories((res.categories || []).filter((c) => c.isActive !== false));
      setSettings(res.settings || {});
    } catch (err: any) {
      setError(err?.message || 'Unable to load E-Books catalog.');
    } finally {
      setLoading(false);
    }
  };

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = books.filter((b) => {
      if (selectedCategory !== 'all' && b.categoryId !== selectedCategory && b.categoryName !== selectedCategory) {
        return false;
      }
      if (badgeFilter === 'bestseller' && !b.isBestSeller) return false;
      if (badgeFilter === 'new' && !b.isNewRelease) return false;
      if (badgeFilter === 'featured' && !b.isFeatured) return false;
      if (q) {
        const haystack = [
          b.title,
          b.subtitle,
          b.author,
          b.categoryName,
          b.shortDescription,
          ...(b.keywords || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      list = [...list].sort((a, b) => a.sellingPrice - b.sellingPrice);
    } else if (sortBy === 'price_desc') {
      list = [...list].sort((a, b) => b.sellingPrice - a.sellingPrice);
    } else if (sortBy === 'rating') {
      list = [...list].sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else {
      list = [...list].sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
    }
    return list;
  }, [books, selectedCategory, badgeFilter, searchQuery, sortBy]);

  return (
    <div style={{ background: '#F8FAFC', minHeight: '80vh', paddingBottom: '4.5rem' }}>
      {/* Hero Banner (#5B2C48 Primary Brand Identity) */}
      <section
        style={{
          background: 'linear-gradient(135deg, #5B2C48 0%, #3E1B30 58%, #0B2348 100%)',
          color: '#FFFFFF',
          padding: '3.25rem 0 2.75rem',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div className="container" style={{ position: 'relative', zIndex: 2 }}>
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div style={{ maxWidth: '720px' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  background: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(253, 230, 138, 0.35)',
                  color: '#FDE68A',
                  padding: '0.32rem 0.85rem',
                  borderRadius: '999px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  marginBottom: '1rem',
                }}
              >
                <BookOpen size={14} /> Kogniti Minds Digital Publications
              </div>
              <h1
                style={{
                  color: '#FFFFFF',
                  fontSize: 'clamp(1.85rem, 3.6vw, 2.75rem)',
                  fontWeight: 800,
                  lineHeight: 1.15,
                  marginBottom: '0.9rem',
                }}
              >
                Authoritative Digital E-Books &amp; Executive Guides
              </h1>
              <p style={{ color: '#E2E8F0', fontSize: '1rem', lineHeight: 1.6, marginBottom: '1.35rem' }}>
                Published by <strong>KOGNITI MINDS PRIVATE LIMITED</strong>. Browse business playbooks, GeM procurement manuals, ONDC &amp; AI blueprints, and research monographs — with instant PDF download and GST Tax Invoice.
              </p>
              <div className="flex flex-wrap gap-4" style={{ fontSize: '0.82rem', color: '#F1F5F9' }}>
                <span className="flex items-center gap-1.5">
                  <Download size={15} color="#FDE68A" /> Instant PDF Delivery
                </span>
                <span className="flex items-center gap-1.5">
                  <FileText size={15} color="#FDE68A" /> Automated GST Tax Invoice
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck size={15} color="#86EFAC" /> Server-Verified Razorpay Checkout
                </span>
              </div>
            </div>

            <div
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.18)',
                borderRadius: '16px',
                padding: '1.25rem 1.4rem',
                minWidth: '250px',
                backdropFilter: 'blur(8px)',
              }}
            >
              <div style={{ fontSize: '0.78rem', color: '#CBD5E1', marginBottom: '0.35rem' }}>
                Already Purchased an E-Book?
              </div>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '0.85rem' }}>
                Access your encrypted PDFs &amp; GST invoices anytime
              </div>
              <button
                onClick={onGoToLibrary}
                className="btn"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  background: '#FDE68A',
                  color: '#3E1B30',
                  border: 'none',
                  fontWeight: 800,
                  padding: '0.65rem 1rem',
                  borderRadius: '10px',
                }}
              >
                <Library size={16} /> Open My Library
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <div className="container" style={{ marginTop: '-1.4rem', position: 'relative', zIndex: 5 }}>
        <div
          className="card"
          style={{
            background: '#FFFFFF',
            borderRadius: '16px',
            padding: '1.15rem 1.35rem',
            boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
            border: '1px solid #E2E8F0',
          }}
        >
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <div style={{ position: 'relative', flex: '1 1 300px' }}>
              <Search size={17} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search E-Books by title, author, topic, or keyword (e.g. GeM, GST, ONDC, AI)..."
                className="form-input"
                style={{ paddingLeft: '2.5rem', borderRadius: '10px', borderColor: '#CBD5E1' }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'bestseller', 'new', 'featured'] as const).map((bf) => (
                <button
                  key={bf}
                  onClick={() => setBadgeFilter(bf)}
                  className="btn btn-sm"
                  style={{
                    borderRadius: '999px',
                    padding: '0.42rem 0.9rem',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    background: badgeFilter === bf ? '#5B2C48' : '#F1F5F9',
                    color: badgeFilter === bf ? '#FFFFFF' : '#475569',
                    border: 'none',
                  }}
                >
                  {bf === 'all' ? 'All Editions' : bf === 'bestseller' ? 'Bestsellers' : bf === 'new' ? 'New Releases' : 'Featured'}
                </button>
              ))}

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="form-input"
                style={{ width: 'auto', padding: '0.42rem 0.85rem', fontSize: '0.8rem', borderRadius: '10px' }}
                aria-label="Sort E-Books"
              >
                <option value="featured">Sort: Featured</option>
                <option value="rating">Sort: Highest Rated</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-2" style={{ marginTop: '0.95rem', paddingTop: '0.95rem', borderTop: '1px solid #F1F5F9' }}>
            <span className="flex items-center gap-1" style={{ fontSize: '0.76rem', fontWeight: 700, color: '#64748B', marginRight: '0.25rem' }}>
              <Filter size={13} /> Categories:
            </span>
            <button
              onClick={() => setSelectedCategory('all')}
              style={{
                padding: '0.35rem 0.85rem',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: 700,
                border: selectedCategory === 'all' ? '1px solid #5B2C48' : '1px solid #E2E8F0',
                background: selectedCategory === 'all' ? 'rgba(91, 44, 72, 0.1)' : '#FFFFFF',
                color: selectedCategory === 'all' ? '#5B2C48' : '#475569',
                cursor: 'pointer',
              }}
            >
              All ({books.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                style={{
                  padding: '0.35rem 0.85rem',
                  borderRadius: '8px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  border: selectedCategory === cat.id ? '1px solid #5B2C48' : '1px solid #E2E8F0',
                  background: selectedCategory === cat.id ? '#5B2C48' : '#FFFFFF',
                  color: selectedCategory === cat.id ? '#FFFFFF' : '#334155',
                  cursor: 'pointer',
                }}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Book Grid */}
      <div className="container" style={{ marginTop: '2.25rem' }}>
        {loading ? (
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '1.5rem' }}>
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="card" style={{ height: '460px', background: '#FFFFFF', borderRadius: '16px', padding: '1.25rem' }}>
                <div style={{ height: '240px', background: '#E2E8F0', borderRadius: '10px', marginBottom: '1rem' }} />
                <div style={{ height: '18px', width: '80%', background: '#E2E8F0', borderRadius: '6px', marginBottom: '0.6rem' }} />
                <div style={{ height: '14px', width: '55%', background: '#F1F5F9', borderRadius: '6px' }} />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="card" style={{ padding: '2.5rem', textAlign: 'center', background: '#FFFFFF', borderRadius: '16px' }}>
            <p style={{ color: '#BE123C', fontWeight: 600, marginBottom: '1rem' }}>{error}</p>
            <button onClick={loadCatalog} className="btn btn-sm" style={{ background: '#5B2C48', color: '#FFFFFF' }}>
              Retry Loading Publications
            </button>
          </div>
        ) : filteredBooks.length === 0 ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center', background: '#FFFFFF', borderRadius: '16px' }}>
            <BookOpen size={40} color="#94A3B8" style={{ margin: '0 auto 0.75rem' }} />
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>No matching E-Books found</h3>
            <p style={{ color: '#64748B', fontSize: '0.9rem', margin: '0.4rem 0 1rem' }}>
              Try clearing your search or switching to another category.
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setBadgeFilter('all');
              }}
              className="btn btn-sm"
              style={{ background: '#5B2C48', color: '#FFFFFF' }}
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div
            className="grid"
            style={{
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))',
              gap: '1.65rem',
            }}
          >
            {filteredBooks.map((book) => {
              const discountPct =
                book.mrp > book.sellingPrice ? Math.round(((book.mrp - book.sellingPrice) / book.mrp) * 100) : 0;

              return (
                <article
                  key={book.id}
                  className="card"
                  style={{
                    background: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E2E8F0',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    transition: 'transform 0.22s ease, box-shadow 0.22s ease',
                    boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = '0 16px 32px rgba(91, 44, 72, 0.14)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '0 4px 16px rgba(15, 23, 42, 0.05)';
                  }}
                >
                  {/* Book Cover */}
                  <div
                    onClick={() => onOpenBookDetail(book)}
                    style={{
                      position: 'relative',
                      background: 'linear-gradient(180deg, #FAF5F8 0%, #F1F5F9 100%)',
                      padding: '1.35rem 1.35rem 1rem',
                      display: 'flex',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <img
                      src={book.coverImageUrl}
                      alt={book.title}
                      style={{
                        width: '175px',
                        height: '245px',
                        objectFit: 'cover',
                        borderRadius: '10px',
                        boxShadow: '0 14px 26px rgba(15, 23, 42, 0.22)',
                      }}
                    />

                    {/* Badges */}
                    <div style={{ position: 'absolute', top: '12px', left: '12px', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      {book.isBestSeller && (
                        <span
                          style={{
                            background: '#F59E0B',
                            color: '#1E1B18',
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            padding: '0.2rem 0.55rem',
                            borderRadius: '999px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                          }}
                        >
                          <TrendingUp size={11} /> BESTSELLER
                        </span>
                      )}
                      {book.isNewRelease && (
                        <span
                          style={{
                            background: '#059669',
                            color: '#FFFFFF',
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            padding: '0.2rem 0.55rem',
                            borderRadius: '999px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                          }}
                        >
                          <Sparkles size={11} /> NEW RELEASE
                        </span>
                      )}
                      {book.isFeatured && (
                        <span
                          style={{
                            background: '#5B2C48',
                            color: '#FFFFFF',
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            padding: '0.2rem 0.55rem',
                            borderRadius: '999px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                          }}
                        >
                          <Award size={11} /> FEATURED
                        </span>
                      )}
                    </div>

                    {discountPct > 0 && (
                      <span
                        style={{
                          position: 'absolute',
                          top: '12px',
                          right: '12px',
                          background: '#FFE4E6',
                          color: '#BE123C',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          padding: '0.22rem 0.55rem',
                          borderRadius: '999px',
                        }}
                      >
                        SAVE {discountPct}%
                      </span>
                    )}
                  </div>

                  {/* Card Body */}
                  <div style={{ padding: '1.15rem 1.25rem 1.3rem', display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#5B2C48', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
                      {book.categoryName}
                    </div>

                    <h3
                      onClick={() => onOpenBookDetail(book)}
                      style={{
                        fontSize: '1.06rem',
                        fontWeight: 800,
                        color: '#0B2348',
                        lineHeight: 1.3,
                        marginBottom: '0.3rem',
                        cursor: 'pointer',
                      }}
                    >
                      {book.title}
                    </h3>

                    <div style={{ fontSize: '0.78rem', color: '#475569', marginBottom: '0.5rem' }}>
                      By <strong>{book.author}</strong> • <span style={{ color: '#64748B' }}>{book.pages} pages • PDF</span>
                    </div>

                    <p
                      style={{
                        fontSize: '0.82rem',
                        color: '#64748B',
                        lineHeight: 1.5,
                        marginBottom: '0.85rem',
                        flex: 1,
                      }}
                    >
                      {book.shortDescription}
                    </p>

                    {/* Rating & Publisher */}
                    <div className="flex items-center justify-between" style={{ marginBottom: '0.85rem', fontSize: '0.78rem' }}>
                      <div className="flex items-center gap-1">
                        <Star size={14} fill="#F59E0B" color="#F59E0B" />
                        <strong style={{ color: '#0B2348' }}>{(book.rating || 5).toFixed(1)}</strong>
                        <span style={{ color: '#94A3B8' }}>({book.reviewCount || 0} reviews)</span>
                      </div>
                      <span style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 600 }}>
                        Kogniti Minds Press
                      </span>
                    </div>

                    {/* Price Row */}
                    <div
                      className="flex items-baseline justify-between"
                      style={{
                        paddingTop: '0.75rem',
                        borderTop: '1px solid #F1F5F9',
                        marginBottom: '0.9rem',
                      }}
                    >
                      <div className="flex items-baseline gap-2">
                        <span style={{ fontSize: '1.35rem', fontWeight: 800, color: '#5B2C48' }}>
                          ₹{book.sellingPrice.toLocaleString('en-IN')}
                        </span>
                        {book.mrp > book.sellingPrice && (
                          <span style={{ fontSize: '0.85rem', color: '#94A3B8', textDecoration: 'line-through' }}>
                            ₹{book.mrp.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                        <CheckCircle2 size={12} /> GST Invoice
                      </span>
                    </div>

                    {/* Actions */}
                    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
                      <button
                        onClick={() => setPreviewBook(book)}
                        className="btn btn-outline btn-sm"
                        style={{
                          justifyContent: 'center',
                          borderColor: '#CBD5E1',
                          color: '#334155',
                          fontWeight: 700,
                          borderRadius: '9px',
                        }}
                      >
                        <Eye size={14} /> Preview
                      </button>
                      <button
                        onClick={() => handleBuyNow(book)}
                        className="btn btn-sm"
                        style={{
                          justifyContent: 'center',
                          background: '#5B2C48',
                          color: '#FFFFFF',
                          border: 'none',
                          fontWeight: 700,
                          borderRadius: '9px',
                        }}
                      >
                        <ShoppingBag size={14} /> Buy Now
                      </button>
                    </div>

                    <button
                      onClick={() => onOpenBookDetail(book)}
                      style={{
                        marginTop: '0.55rem',
                        width: '100%',
                        background: 'none',
                        border: 'none',
                        color: '#5B2C48',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.3rem',
                      }}
                    >
                      View Full Details &amp; Table of Contents <ArrowRight size={13} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {previewBook && (
        <EbookPreviewModal
          book={previewBook}
          onClose={() => setPreviewBook(null)}
          onBuyNow={(b) => {
            setPreviewBook(null);
            handleBuyNow(b);
          }}
        />
      )}

      {checkoutBook && (
        <EbookCheckoutModal
          book={checkoutBook}
          settings={settings}
          onClose={() => setCheckoutBook(null)}
          onGoToLibrary={onGoToLibrary}
          onOpenAuth={onOpenAuth}
        />
      )}
    </div>
  );
};
