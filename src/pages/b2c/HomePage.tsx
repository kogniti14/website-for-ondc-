import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  Briefcase,
  ShieldCheck,
  Truck,
  CheckCircle2,
  Building,
  Sparkles,
  Award,
  Zap,
  Tag,
  Headphones,
  FileText,
  Building2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Product, Category, GalleryStory, CompanyCertification, SiteMedia } from '../../types';
import { storageService } from '../../services/storageService';
import { dataSyncBus } from '../../services/dataSyncBus';
import { getTelUrl, getWhatsAppUrl, getWhatsAppDisplayNumber } from '../../config/whatsappConfig';
import { TestimonialCarousel } from '../../components/home/TestimonialCarousel';

interface HomePageProps {
  products?: Product[];
  categories?: Category[];
  onSelectCategory?: (cat: string) => void;
  onOpenProduct?: (product: Product) => void;
  onBuyNow?: (product: Product) => void;
  setActiveTab: (tab: string) => void;
  openB2BAuthModal: () => void;
  onOpenStory?: (story: GalleryStory) => void;
  onOpenCertificate?: (cert: CompanyCertification) => void;
  onNavigateToShop?: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  products = [],
  onOpenProduct,
  setActiveTab,
  openB2BAuthModal,
  onNavigateToShop,
}) => {
  const [deliveredUnits, setDeliveredUnits] = useState<number>(() => storageService.getDeliveredUnitsCount());
  const [storeRating, setStoreRating] = useState<number>(() => storageService.getConsumerB2BRating().rating);
  const [siteMedia, setSiteMedia] = useState<SiteMedia>(() => storageService.getSiteMedia());
  const [showcaseIndex, setShowcaseIndex] = useState<number>(0);
  const [isShowcaseHovered, setIsShowcaseHovered] = useState<boolean>(false);

  const showcaseItems = React.useMemo(
    () => storageService.getHeroShowcaseItems(siteMedia, products),
    [siteMedia, products]
  );

  const safeShowcaseIndex = showcaseItems.length > 0 ? showcaseIndex % showcaseItems.length : 0;
  const activeShowcase = showcaseItems[safeShowcaseIndex];
  const showcaseIntervalMs = Math.max(3000, Number(siteMedia?.heroShowcaseIntervalMs) || 5000);

  useEffect(() => {
    if (showcaseItems.length <= 1 || isShowcaseHovered) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setShowcaseIndex((prev) => (prev + 1) % showcaseItems.length);
    }, showcaseIntervalMs);
    return () => clearInterval(timer);
  }, [showcaseItems.length, showcaseIntervalMs, isShowcaseHovered]);

  const handleOpenShowcaseProduct = () => {
    if (!activeShowcase) return;
    const matched =
      (activeShowcase.productId && products.find((p) => p.id === activeShowcase.productId)) ||
      products.find((p) => p.name.toLowerCase() === (activeShowcase.title || '').toLowerCase());
    if (matched && onOpenProduct) {
      onOpenProduct(matched);
      return;
    }
    if (onNavigateToShop) {
      onNavigateToShop();
    } else {
      setActiveTab('products');
    }
  };

  useEffect(() => {
    const updateMetricsLocal = () => {
      setDeliveredUnits(storageService.getDeliveredUnitsCount());
      setStoreRating(storageService.getConsumerB2BRating().rating);
    };
    const refreshFromServer = () => {
      storageService.fetchLiveStorefrontMetrics().then((m) => {
        if (m) {
          setDeliveredUnits(m.deliveredUnits);
          setStoreRating(Math.max(4.0, Math.min(5.0, m.rating)));
        }
      });
    };

    updateMetricsLocal();
    refreshFromServer();

    const unsubOrders = dataSyncBus.subscribe('orders_updated', () => {
      updateMetricsLocal();
      refreshFromServer();
    });
    const unsubB2C = dataSyncBus.subscribe('b2c_orders', () => {
      updateMetricsLocal();
      refreshFromServer();
    });
    const unsubB2B = dataSyncBus.subscribe('b2b_orders', () => {
      updateMetricsLocal();
      refreshFromServer();
    });
    const unsubReviews = dataSyncBus.subscribe('reviews', () => {
      updateMetricsLocal();
      refreshFromServer();
    });
    const unsubTestimonials = dataSyncBus.subscribe('testimonials', () => {
      updateMetricsLocal();
      refreshFromServer();
    });
    const unsubMetrics = dataSyncBus.subscribe('metrics_updated', (m: any) => {
      if (m && typeof m.deliveredUnits === 'number') setDeliveredUnits(m.deliveredUnits);
      if (m && typeof m.rating === 'number') setStoreRating(Math.max(4.0, Math.min(5.0, m.rating)));
    });
    const unsubMedia = dataSyncBus.subscribe('site_media', (m) => {
      if (m) setSiteMedia(m);
    });

    // Real-time background poll with jitter & visibility check (prevents thundering herd under 100+ concurrent users)
    const pollMs = 30000 + Math.floor(Math.random() * 6000);
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      updateMetricsLocal();
      refreshFromServer();
    }, pollMs);

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        updateMetricsLocal();
        refreshFromServer();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      unsubOrders();
      unsubB2C();
      unsubB2B();
      unsubReviews();
      unsubTestimonials();
      unsubMetrics();
      unsubMedia();
      clearInterval(interval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, []);

  return (
    <div>
      {/* 1. Hero Section */}
      <section
        className="km-hero-section"
        style={{
          position: 'relative',
          background: 'linear-gradient(135deg, #0A0F1D 0%, #172554 50%, #0F172A 100%)',
          color: '#FFFFFF',
          padding: '4.5rem 0 5rem',
          overflow: 'hidden',
        }}
      >
        {/* Ambient Glows */}
        <div
          style={{
            position: 'absolute',
            top: '-15%',
            right: '5%',
            width: '450px',
            height: '450px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(37, 99, 235, 0.25) 0%, rgba(37, 99, 235, 0) 70%)',
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: '-10%',
            left: '10%',
            width: '350px',
            height: '350px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(16, 185, 129, 0.15) 0%, rgba(16, 185, 129, 0) 70%)',
            pointerEvents: 'none',
          }}
        />

        <div className="container" style={{ position: 'relative', zIndex: 1 }}>
          <div
            className="grid"
            style={{
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
              gap: '2.5rem',
              alignItems: 'center',
            }}
          >
            {/* Hero Left Content */}
            <div>
              {/* Trust Pill */}
              <div
                className="inline-flex items-center gap-2"
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  padding: '0.35rem 0.85rem',
                  borderRadius: 'var(--radius-full)',
                  fontSize: '0.78rem',
                  color: '#93C5FD',
                  fontWeight: 600,
                  marginBottom: '1.25rem',
                  backdropFilter: 'blur(8px)',
                }}
              >
                <Sparkles size={14} className="text-amber-400" />
                <span>From Agri-Waste to Sustainable Paper</span>
              </div>

              {/* Main Headline */}
              <h1
                style={{
                  fontSize: 'clamp(2.1rem, 4.5vw, 3.4rem)',
                  fontWeight: 800,
                  lineHeight: '1.15',
                  color: '#FFFFFF',
                  letterSpacing: '-0.03em',
                  marginBottom: '1.25rem',
                }}
              >
                From Farm Waste to{' '}
                <span
                  style={{
                    background: 'linear-gradient(90deg, #60A5FA 0%, #34D399 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }}
                >
                  Future-Ready Paper.
                </span>
              </h1>

              {/* Subheading */}
              <div
                style={{
                  fontSize: '1.05rem',
                  lineHeight: '1.6',
                  color: '#CBD5E1',
                  marginBottom: '2rem',
                  maxWidth: '560px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.65rem',
                }}
              >
                <p style={{ margin: 0 }}>
                  From agricultural waste to everyday paper — discover sustainable paper solutions created for individuals, businesses, schools, offices, and institutions.
                </p>
                <p style={{ margin: 0, fontSize: '0.92rem', color: '#94A3B8' }}>
                  Made with purpose. Designed for performance. Competitive pricing with GST-compliant billing and eligible input tax credit for registered businesses.
                </p>
              </div>

              {/* CTA Buttons */}
              <div className="flex items-center gap-4 flex-wrap km-hero-cta-group" style={{ marginBottom: '2.5rem' }}>
                <button
                  onClick={() => {
                    if (onNavigateToShop) onNavigateToShop();
                    else setActiveTab('products');
                  }}
                  className="btn btn-primary btn-lg"
                  style={{
                    borderRadius: 'var(--radius-full)',
                    padding: '0.85rem 2rem',
                    boxShadow: '0 8px 24px rgba(37, 99, 235, 0.4)',
                  }}
                >
                  Shop Now <ArrowRight size={18} />
                </button>

                <button
                  onClick={() => setActiveTab('b2b-deals')}
                  className="btn btn-lg"
                  style={{
                    borderRadius: 'var(--radius-full)',
                    background: 'rgba(255, 255, 255, 0.1)',
                    border: '1.5px solid rgba(255, 255, 255, 0.25)',
                    color: '#FFFFFF',
                    padding: '0.85rem 1.85rem',
                    backdropFilter: 'blur(8px)',
                  }}
                >
                  <Briefcase size={18} className="text-amber-400" /> Explore B2B Deals
                </button>
              </div>

              {/* Key Trust Metrics */}
              <div
                className="km-hero-stats-grid"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '1.5rem',
                  paddingTop: '1.75rem',
                  borderTop: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                <div>
                  <div className="km-hero-stat-value" style={{ fontSize: '1.65rem', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.2 }}>
                    {deliveredUnits.toLocaleString()}+
                  </div>
                  <div className="km-hero-stat-label" style={{ fontSize: '0.78rem', color: '#94A3B8', marginTop: '0.25rem' }}>Units Delivered Pan-India</div>
                </div>
                <div>
                  <div className="km-hero-stat-value" style={{ fontSize: '1.65rem', fontWeight: 800, color: '#34D399', lineHeight: 1.2 }}>100%</div>
                  <div className="km-hero-stat-label" style={{ fontSize: '0.78rem', color: '#94A3B8', marginTop: '0.25rem' }}>GST Input Tax Credit</div>
                </div>
                <div>
                  <div className="km-hero-stat-value" style={{ fontSize: '1.65rem', fontWeight: 800, color: '#FBBF24', lineHeight: 1.2 }}>
                    {Math.max(4.0, storeRating).toFixed(1)} ★
                  </div>
                  <div className="km-hero-stat-label" style={{ fontSize: '0.78rem', color: '#94A3B8', marginTop: '0.25rem' }}>Consumer &amp; B2B Rating</div>
                </div>
              </div>
            </div>

            {/* Hero Right Visual Banner (5-Second Multi-Product Showcase Carousel) */}
            <div
              style={{ position: 'relative' }}
              onMouseEnter={() => setIsShowcaseHovered(true)}
              onMouseLeave={() => setIsShowcaseHovered(false)}
            >
              <div
                onClick={handleOpenShowcaseProduct}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenShowcaseProduct();
                  }
                }}
                aria-label={`View featured product: ${activeShowcase?.title || 'Kogniti Minds Product'}`}
                style={{
                  position: 'relative',
                  borderRadius: 'var(--radius-xl)',
                  overflow: 'hidden',
                  boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  background: 'rgba(15, 23, 42, 0.8)',
                  cursor: 'pointer',
                }}
              >
                <img
                  key={activeShowcase?.id || activeShowcase?.image || 'default_hero_banner'}
                  src={
                    activeShowcase?.image ||
                    siteMedia?.heroBanner ||
                    'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=1200&q=80'
                  }
                  alt={activeShowcase?.alt || activeShowcase?.title || 'Kogniti Minds Featured Product'}
                  className="km-hero-showcase-img km-showcase-fade"
                  style={{ width: '100%', height: '355px', objectFit: 'cover', display: 'block' }}
                />

                {/* Top-Right Slide Counter Pill */}
                {showcaseItems.length > 1 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '14px',
                      right: '14px',
                      background: 'rgba(10, 15, 29, 0.72)',
                      backdropFilter: 'blur(8px)',
                      border: '1px solid rgba(255, 255, 255, 0.18)',
                      color: '#F8FAFC',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '0.28rem 0.65rem',
                      borderRadius: '999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      zIndex: 3,
                    }}
                  >
                    <span
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: isShowcaseHovered ? '#FBBF24' : '#34D399',
                        display: 'inline-block',
                      }}
                    />
                    {safeShowcaseIndex + 1} / {showcaseItems.length}
                  </div>
                )}

                {/* Prev / Next Navigation Buttons */}
                {showcaseItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="km-hero-showcase-arrow km-hero-showcase-arrow-prev"
                      aria-label="Previous showcase product"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowcaseIndex((prev) => (prev - 1 + showcaseItems.length) % showcaseItems.length);
                      }}
                      style={{
                        position: 'absolute',
                        left: '10px',
                        top: '44%',
                        transform: 'translateY(-50%)',
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        background: 'rgba(10, 15, 29, 0.68)',
                        backdropFilter: 'blur(8px)',
                        border: '1px solid rgba(255, 255, 255, 0.22)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 3,
                      }}
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <button
                      type="button"
                      className="km-hero-showcase-arrow km-hero-showcase-arrow-next"
                      aria-label="Next showcase product"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowcaseIndex((prev) => (prev + 1) % showcaseItems.length);
                      }}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '44%',
                        transform: 'translateY(-50%)',
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        background: 'rgba(10, 15, 29, 0.68)',
                        backdropFilter: 'blur(8px)',
                        border: '1px solid rgba(255, 255, 255, 0.22)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 3,
                      }}
                    >
                      <ChevronRight size={18} />
                    </button>
                  </>
                )}

                <div
                  key={`overlay_${activeShowcase?.id || safeShowcaseIndex}`}
                  className="km-hero-showcase-overlay km-showcase-fade"
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    background:
                      'linear-gradient(to top, rgba(10, 15, 29, 0.96) 0%, rgba(10, 15, 29, 0.84) 55%, rgba(10, 15, 29, 0) 100%)',
                    padding: '2.5rem 1.5rem 1.35rem',
                  }}
                >
                  <div className="flex items-end justify-between" style={{ gap: '1rem' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      {(activeShowcase?.tag || '').trim() !== '' && (
                        <span className="badge badge-amber" style={{ fontSize: '0.68rem', marginBottom: '0.3rem', display: 'inline-block' }}>
                          {activeShowcase?.tag}
                        </span>
                      )}
                      {(activeShowcase?.title || '').trim() !== '' && (
                        <h4
                          className="km-hero-showcase-title"
                          style={{
                            color: '#FFFFFF',
                            fontSize: '1.08rem',
                            fontWeight: 700,
                            lineHeight: 1.3,
                            margin: 0,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {activeShowcase?.title}
                        </h4>
                      )}
                      {(activeShowcase?.subtitle || '').trim() !== '' && (
                        <div
                          className="km-hero-showcase-subtitle"
                          style={{
                            color: '#CBD5E1',
                            fontSize: '0.8rem',
                            marginTop: '0.2rem',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {activeShowcase?.subtitle}
                        </div>
                      )}
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      {(activeShowcase?.price || '').trim() !== '' && (
                        <div className="km-hero-showcase-price" style={{ fontSize: '1.3rem', fontWeight: 800, color: '#38BDF8', lineHeight: 1.1 }}>
                          {activeShowcase?.price}
                        </div>
                      )}
                      {(activeShowcase?.oldPrice || '').trim() !== '' && (
                        <div style={{ fontSize: '0.75rem', color: '#94A3B8', textDecoration: 'line-through' }}>
                          {activeShowcase?.oldPrice}
                        </div>
                      )}
                      {(activeShowcase?.disclaimer || '').trim() !== '' && (
                        <div style={{ fontSize: '0.62rem', color: '#94A3B8', marginTop: '2px', whiteSpace: 'nowrap' }}>
                          {activeShowcase?.disclaimer}
                        </div>
                      )}
                      <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#93C5FD', marginTop: '0.28rem', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                        View Details <ArrowRight size={11} />
                      </div>
                    </div>
                  </div>

                  {/* Pagination Dots */}
                  {showcaseItems.length > 1 && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.4rem',
                        marginTop: '0.75rem',
                      }}
                    >
                      {showcaseItems.map((slide, idx) => {
                        const isActive = idx === safeShowcaseIndex;
                        return (
                          <button
                            key={slide.id || idx}
                            type="button"
                            aria-label={`Show product ${idx + 1}: ${slide.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowcaseIndex(idx);
                            }}
                            style={{
                              width: isActive ? '22px' : '7px',
                              height: '7px',
                              borderRadius: '999px',
                              background: isActive ? '#38BDF8' : 'rgba(255, 255, 255, 0.35)',
                              transition: 'all 0.25s ease',
                              padding: 0,
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 5-Second Auto-Advance Progress Indicator */}
                {showcaseItems.length > 1 && !isShowcaseHovered && (
                  <div
                    key={`progress_${safeShowcaseIndex}_${showcaseItems.length}`}
                    className="km-showcase-progress-bar"
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      height: '3px',
                      background: 'linear-gradient(90deg, #38BDF8 0%, #34D399 100%)',
                      animationDuration: `${showcaseIntervalMs}ms`,
                      zIndex: 4,
                    }}
                  />
                )}
              </div>

              {/* Floating Stat Badge */}
              {siteMedia?.heroFloatingBadgeVisible !== false && (
                <div
                  className="km-hero-floating-badge"
                  style={{
                    position: 'absolute',
                    top: '-15px',
                    left: '-15px',
                    background: 'rgba(15, 23, 42, 0.92)',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '0.85rem 1.1rem',
                    boxShadow: 'var(--shadow-xl)',
                    backdropFilter: 'blur(12px)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    zIndex: 5,
                  }}
                >
                  <div
                    className="km-hero-floating-badge-icon"
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '50%',
                      background: 'rgba(16, 185, 129, 0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#34D399',
                    }}
                  >
                    <CheckCircle2 size={20} />
                  </div>
                  <div>
                    <div className="km-hero-floating-badge-title" style={{ fontSize: '0.85rem', fontWeight: 800, color: '#FFFFFF' }}>
                      {activeShowcase?.badgeTitle || siteMedia?.heroFloatingBadgeTitle || 'GST Compliant Invoicing'}
                    </div>
                    <div className="km-hero-floating-badge-sub" style={{ fontSize: '0.72rem', color: '#94A3B8' }}>
                      {activeShowcase?.badgeSubtitle || siteMedia?.heroFloatingBadgeSubtitle || 'Automatic 18% Input Tax Benefit'}
                    </div>
                  </div>
                </div>
              )}

              {/* Available On Section (Exact match from reference image) */}
              <div
                style={{
                  marginTop: '1.5rem',
                  paddingLeft: '0.25rem',
                }}
              >
                <div className="official-platform-card">
                  <img
                    src="/available-on-hero.png"
                    alt="Available on GeM — Government e-Marketplace and ONDC — Open Network for Digital Commerce"
                    className="official-platform-banner-img"
                  />
                </div>

                {/* Official Accredited Government Ecosystem Strip */}
                <div
                  style={{
                    marginTop: '0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <a
                    href="https://msme.gov.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      background: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      padding: '0.35rem 0.75rem',
                      borderRadius: '8px',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                      textDecoration: 'none',
                      transition: 'transform 0.2s ease',
                    }}
                    title="Ministry of Micro, Small & Medium Enterprises, Govt. of India"
                  >
                    <img
                      src="/official-msme-gov-logo.png?v=20261002"
                      alt="Ministry of Micro, Small and Medium Enterprises, Govt. of India"
                      style={{ height: '24px', width: 'auto', display: 'block' }}
                    />
                  </a>
                  <a
                    href="https://www.makeinindia.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      background: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      padding: '0.35rem 0.75rem',
                      borderRadius: '8px',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                      textDecoration: 'none',
                      transition: 'transform 0.2s ease',
                    }}
                    title="Make in India & Atmanirbhar Bharat National Initiative"
                  >
                    <img
                      src="/official-make-in-india-seal.png?v=20261002"
                      alt="Make in India / Atmanirbhar Bharat"
                      style={{ height: '26px', width: 'auto', display: 'block' }}
                    />
                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0F172A', letterSpacing: '0.02em' }}>
                      MAKE IN INDIA
                    </span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Brand Value Assurance Banner */}
      <div
        style={{
          background: '#0B132B',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          padding: '1.1rem 0',
          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        }}
      >
        <div className="container">
          {siteMedia?.assuranceBanner && (
            <div style={{ marginBottom: '1.25rem', borderRadius: '10px', overflow: 'hidden', border: '1px solid rgba(255, 255, 255, 0.1)' }}>
              <img
                key={siteMedia.assuranceBanner}
                src={siteMedia.assuranceBanner}
                alt="Brand Value Assurance Banner"
                style={{ width: '100%', maxHeight: '200px', objectFit: 'cover', display: 'block' }}
              />
            </div>
          )}
          <div
            className="km-assurance-row"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-around',
              flexWrap: 'wrap',
              gap: '1.5rem',
              fontSize: '0.86rem',
              fontWeight: 600,
              color: '#E2E8F0',
            }}
          >
            <div className="flex items-center gap-2">
              <Truck size={18} className="text-emerald-400" />
              <span>FREE PAN-INDIA DELIVERY on Orders Above ₹1,999</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-amber-400" />
              <span>100% GENUINE PRODUCTS | GST Invoice Available</span>
            </div>
            <div className="flex items-center gap-2">
              <Building2 size={18} className="text-blue-400" />
              <span>
                B2B & INSTITUTIONAL ENQUIRIES:{' '}
                <a href={getTelUrl()} style={{ color: '#93C5FD', fontWeight: 700, textDecoration: 'underline' }}>
                  {getWhatsAppDisplayNumber()}
                </a>
                {' | '}
                <a
                  href={getWhatsAppUrl("Hello Kogniti Minds, I have an enquiry regarding institutional orders.")}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#86EFAC', fontWeight: 700, textDecoration: 'underline' }}
                >
                  WhatsApp
                </a>
              </span>
            </div>
          </div>
        </div>
      </div>


      {/* 2. Shop Now Direct Shopping Callout */}
      <section className="km-section-compact" style={{ padding: '3rem 0 4rem' }}>
        <div className="container">
          <div
            className="card km-callout-card"
            style={{
              background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
              color: '#FFFFFF',
              borderRadius: 'var(--radius-xl)',
              padding: '2.5rem 2rem',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1.5rem',
              boxShadow: '0 12px 32px rgba(15, 23, 42, 0.12)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <div style={{ maxWidth: '640px' }}>
              <div className="flex items-center gap-2" style={{ marginBottom: '0.5rem' }}>
                <span className="badge badge-amber">★ Popular Demands</span>
                <span style={{ fontSize: '0.82rem', color: '#94A3B8' }}>Direct Manufacturer Pricing • 100% Tree-Free</span>
              </div>
              <h3 style={{ fontSize: 'clamp(1.4rem, 2.5vw, 1.85rem)', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.5rem' }}>
                Ready to Experience Agro-Waste Paper?
              </h3>
              <p style={{ color: '#CBD5E1', fontSize: '0.94rem', lineHeight: '1.6', margin: 0 }}>
                Browse our complete catalog of tree-free copier paper, notebooks, journals and desk essentials. High opacity, jam-free performance, and direct GST billing.
              </p>
            </div>
            <button
              onClick={() => {
                if (onNavigateToShop) onNavigateToShop();
                else setActiveTab('products');
              }}
              className="btn btn-primary btn-lg"
              style={{
                borderRadius: 'var(--radius-full)',
                padding: '0.85rem 2.25rem',
                fontSize: '0.95rem',
                fontWeight: 700,
                boxShadow: '0 8px 24px rgba(37, 99, 235, 0.4)',
                whiteSpace: 'nowrap',
              }}
            >
              Shop Now <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {/* 3. Dedicated B2B Promotional Bridge Section */}
      <section
        className="km-section-compact"
        style={{
          background: 'linear-gradient(135deg, #0A0F1D 0%, #1E293B 100%)',
          color: '#FFFFFF',
          padding: '5rem 0',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div className="container">
          <div
            className="grid"
            style={{
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
              gap: '2.5rem',
              alignItems: 'center',
            }}
          >
            {/* Left Col */}
            <div>
              <span
                style={{
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: '#FBBF24',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  padding: '0.35rem 0.85rem',
                  borderRadius: 'var(--radius-full)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  marginBottom: '1rem',
                }}
              >
                <Building size={14} /> Dedicated Enterprise & Institutional Procurement
              </span>

              <h2
                style={{
                  fontSize: 'clamp(2rem, 3.5vw, 2.75rem)',
                  fontWeight: 800,
                  lineHeight: '1.2',
                  color: '#FFFFFF',
                  marginBottom: '1.25rem',
                }}
              >
                Power Your Business with Better B2B Deals
              </h2>

              <p style={{ fontSize: '0.98rem', color: '#CBD5E1', lineHeight: '1.6', marginBottom: '2rem' }}>
                Equip your offices, colleges, training centers and retail stores at direct wholesale prices. Get GST input tax invoices, tier quantity discount slabs, and flexible payment terms.
              </p>

              <div
                className="grid"
                style={{
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))',
                  gap: '1.25rem',
                  marginBottom: '2.5rem',
                }}
              >
                <div className="flex items-start gap-3">
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '8px',
                      background: 'rgba(37, 99, 235, 0.2)',
                      color: '#60A5FA',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Tag size={18} />
                  </div>
                  <div>
                    <div style={{ color: '#FFFFFF', fontWeight: 700, fontSize: '0.9rem' }}>Tiered Wholesale Slabs</div>
                    <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Up to 28% off based on order volume</div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '8px',
                      background: 'rgba(16, 185, 129, 0.2)',
                      color: '#34D399',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <FileText size={18} />
                  </div>
                  <div>
                    <div style={{ color: '#FFFFFF', fontWeight: 700, fontSize: '0.9rem' }}>Official GST Billing</div>
                    <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Full 18% Input Tax Credit claimable</div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '8px',
                      background: 'rgba(245, 158, 11, 0.2)',
                      color: '#FBBF24',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Headphones size={18} />
                  </div>
                  <div>
                    <div style={{ color: '#FFFFFF', fontWeight: 700, fontSize: '0.9rem' }}>Account Manager</div>
                    <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Direct single-point contact & support</div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '8px',
                      background: 'rgba(147, 51, 234, 0.2)',
                      color: '#C084FC',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Truck size={18} />
                  </div>
                  <div>
                    <div style={{ color: '#FFFFFF', fontWeight: 700, fontSize: '0.9rem' }}>Heavy Cargo Freight</div>
                    <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Scheduled multi-point campus delivery</div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4 flex-wrap">
                <button
                  onClick={() => setActiveTab('b2b-deals')}
                  className="btn btn-amber btn-lg"
                  style={{ borderRadius: 'var(--radius-full)', padding: '0.85rem 2rem' }}
                >
                  <Briefcase size={18} /> Explore B2B Deals
                </button>
                <button
                  onClick={openB2BAuthModal}
                  className="btn btn-outline"
                  style={{
                    borderRadius: 'var(--radius-full)',
                    color: '#FFFFFF',
                    borderColor: 'rgba(255, 255, 255, 0.3)',
                    background: 'transparent',
                    padding: '0.85rem 1.75rem',
                  }}
                >
                  Become a B2B Customer
                </button>
              </div>
            </div>

            {/* Right Interactive Quotation Preview Card */}
            <div
              className="km-rfq-sim-card"
              style={{
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1.5px solid rgba(255, 255, 255, 0.15)',
                borderRadius: 'var(--radius-xl)',
                padding: '2rem',
                boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)',
                backdropFilter: 'blur(16px)',
              }}
            >
              <div className="flex items-center justify-between" style={{ marginBottom: '1.25rem' }}>
                <span style={{ fontSize: '0.8rem', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Institutional RFQ Simulator
                </span>
                <span className="badge badge-green">Verified B2B Advantage</span>
              </div>

              <h4 style={{ color: '#FFFFFF', fontSize: '1.2rem', fontWeight: 800, marginBottom: '0.5rem' }}>
                Institutional Agro Copier Paper Pallet (100,000 Sheets)
              </h4>
              <p style={{ fontSize: '0.8rem', color: '#94A3B8', marginBottom: '1.5rem' }}>
                Simulation for University / Corporate Campus Procurement (40 Cartons / 200 Reams)
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
                <div className="flex justify-between" style={{ fontSize: '0.85rem' }}>
                  <span style={{ color: '#94A3B8' }}>Retail Price (200 Reams)*:</span>
                  <span style={{ color: '#CBD5E1', textDecoration: 'line-through' }}>₹79,800*</span>
                </div>
                <div className="flex justify-between" style={{ fontSize: '0.85rem' }}>
                  <span style={{ color: '#94A3B8' }}>Wholesale Pallet Price*:</span>
                  <span style={{ color: '#FFFFFF', fontWeight: 600 }}>₹39,600*</span>
                </div>
                <div className="flex justify-between" style={{ fontSize: '0.85rem' }}>
                  <span style={{ color: '#34D399' }}>Volume Tier Discount (12%)*:</span>
                  <span style={{ color: '#34D399', fontWeight: 700 }}>- ₹4,752*</span>
                </div>
                <div className="flex justify-between" style={{ fontSize: '0.85rem' }}>
                  <span style={{ color: '#38BDF8' }}>Input Tax Credit (18% GST)*:</span>
                  <span style={{ color: '#38BDF8', fontWeight: 700 }}>₹6,273 Claimable*</span>
                </div>
                <div
                  className="flex justify-between items-baseline"
                  style={{
                    paddingTop: '0.75rem',
                    borderTop: '1px solid rgba(255, 255, 255, 0.15)',
                  }}
                >
                  <span style={{ fontWeight: 700, color: '#FFFFFF' }}>Total Net Savings*:</span>
                  <span style={{ fontSize: '1.4rem', fontWeight: 800, color: '#FBBF24' }}>
                    Save ₹51,000+*
                  </span>
                </div>
              </div>

              {/* Illustrative Example & Terms Notice */}
              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.65rem 0.85rem',
                  marginBottom: '1.25rem',
                  fontSize: '0.72rem',
                  color: '#94A3B8',
                  lineHeight: '1.45',
                  textAlign: 'left',
                }}
              >
                <div style={{ color: '#FCD34D', fontWeight: 700, marginBottom: '0.15rem' }}>
                  * Illustrative Examples Only
                </div>
                <div>
                  All amounts, discounts, and tax savings are illustrative examples only and are not final prices. Actual pricing will depend on the final quotation, order quantity, applicable taxes, and approved offers.
                </div>
                <div style={{ marginTop: '0.25rem', color: '#E2E8F0', fontWeight: 700 }}>
                  *Terms and Conditions Apply
                </div>
              </div>

              <button
                onClick={() => setActiveTab('rfq')}
                className="btn btn-primary"
                style={{ width: '100%', borderRadius: 'var(--radius-md)' }}
              >
                Request Custom RFQ for Your Organization
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Why Choose Kogniti Minds */}
      <section className="km-section-compact" style={{ padding: '4rem 0', backgroundColor: '#F1F5F9' }}>
        <div className="container">
          <div style={{ textAlign: 'center', maxWidth: '650px', margin: '0 auto 3rem' }}>
            <span className="badge badge-blue" style={{ marginBottom: '0.4rem' }}>
              Why Kogniti Minds
            </span>
            <h2 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--slate-900)' }}>
              Engineered for Reliability & Scale
            </h2>
            <p style={{ color: 'var(--slate-500)', fontSize: '0.95rem', marginTop: '0.35rem' }}>
              We bridge the gap between sustainable material innovation from farm residues and reliable Indian commerce.
            </p>
          </div>

          <div
            className="grid"
            style={{
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
              gap: '1.5rem',
            }}
          >
            <div className="card" style={{ padding: '1.75rem', background: '#FFFFFF' }}>
              <div
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '12px',
                  background: 'var(--primary-light)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <Award size={24} />
              </div>
              <h4 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Certified Tree-Free Excellence
              </h4>
              <p style={{ fontSize: '0.85rem', color: 'var(--slate-600)', lineHeight: '1.5' }}>
                Every ream and notebook is precision-milled from upcycled agricultural crop residue, meeting ISO 9001 and ISO 14001 environmental standards for jam-free printing and smudge-free writing.
              </p>
            </div>

            <div className="card" style={{ padding: '1.75rem', background: '#FFFFFF' }}>
              <div
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '12px',
                  background: 'var(--emerald-50)',
                  color: 'var(--emerald-600)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <Zap size={24} />
              </div>
              <h4 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Competitive Pricing
              </h4>
              <p style={{ fontSize: '0.85rem', color: 'var(--slate-600)', lineHeight: '1.5' }}>
                Eliminate distributor markups. We deliver straight from our Indian agro-paper manufacturing facilities to your doorstep at direct manufacturer pricing.
              </p>
            </div>

            <div className="card" style={{ padding: '1.75rem', background: '#FFFFFF' }}>
              <div
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '12px',
                  background: 'var(--amber-50)',
                  color: 'var(--amber-600)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <ShieldCheck size={24} />
              </div>
              <h4 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Secure Indian Payments
              </h4>
              <p style={{ fontSize: '0.85rem', color: 'var(--slate-600)', lineHeight: '1.5' }}>
                Full integration with UPI, RuPay, Visa, Mastercard, Corporate Net Banking, and Purchase Order credit facilities.
              </p>
            </div>

            <div className="card" style={{ padding: '1.75rem', background: '#FFFFFF' }}>
              <div
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '12px',
                  background: 'rgba(147, 51, 234, 0.1)',
                  color: '#9333EA',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <Truck size={24} />
              </div>
              <h4 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Pan-India Express Logistics
              </h4>
              <p style={{ fontSize: '0.85rem', color: 'var(--slate-600)', lineHeight: '1.5' }}>
                Direct surface and air logistics partnerships with Delhivery and Blue Dart with real-time end-to-end dispatch tracking.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Client Trust Testimonial Carousel */}
      <TestimonialCarousel />

    </div>
  );
};

