import React, { useState, useEffect } from 'react';
import {
  Building2,
  FileText,
  ShieldCheck,
  Truck,
  TrendingDown,
  ArrowRight,
  CheckCircle2,
  Users,
  Award,
  Layers,
  Sparkles,
  PhoneCall,
  Lock,
  Tag,
} from 'lucide-react';
import { useAuth, isB2BProfileComplete } from '../../context/AuthContext';
import { Product, GalleryStory, CompanyCertification } from '../../types';
import { galleryService } from '../../services/galleryService';
import { certificationService } from '../../services/certificationService';
import { dataSyncBus } from '../../services/dataSyncBus';

interface B2BHomePageProps {
  products: Product[];
  setB2bTab: (tab: string) => void;
  openB2BAuthModal: () => void;
  onOpenProduct: (product: Product) => void;
  onOpenStory?: (story: GalleryStory) => void;
  onOpenCertificate?: (cert: CompanyCertification) => void;
}

export const B2BHomePage: React.FC<B2BHomePageProps> = ({
  products,
  setB2bTab,
  openB2BAuthModal,
  onOpenProduct,
  onOpenStory,
  onOpenCertificate,
}) => {
  const { role, b2bBusiness } = useAuth();
  const isApproved = role === 'b2b' && isB2BProfileComplete(b2bBusiness) && b2bBusiness?.status === 'approved';
  const [, setSyncTick] = useState(0);

  useEffect(() => {
    const refresh = () => setSyncTick((t) => t + 1);
    galleryService.hydrateFromServer(true);
    certificationService.hydrateFromServer(true);
    const unsub1 = dataSyncBus.subscribe('stories', refresh);
    const unsub2 = dataSyncBus.subscribe('gallery_categories', refresh);
    const unsub3 = dataSyncBus.subscribe('certifications', refresh);
    const unsub4 = dataSyncBus.subscribe('certification_categories', refresh);
    return () => {
      unsub1();
      unsub2();
      unsub3();
      unsub4();
    };
  }, []);

  const featuredStories = galleryService
    .getStories({ visibility: 'b2b', status: 'published', featuredOnly: true })
    .slice(0, 3);
  const displayStories = featuredStories.length > 0
    ? featuredStories
    : galleryService.getStories({ visibility: 'b2b', status: 'published' }).slice(0, 3);

  const featuredCertifications = certificationService
    .getCertificates({ visibility: 'b2b', status: 'published', featuredOnly: true })
    .slice(0, 3);
  const displayCertifications = featuredCertifications.length > 0
    ? featuredCertifications
    : certificationService.getCertificates({ visibility: 'b2b', status: 'published' }).slice(0, 3);

  return (
    <div style={{ backgroundColor: '#0A0F1D', color: '#E2E8F0', minHeight: '100vh' }}>
      {/* 1. B2B Corporate Hero Section */}
      <section
        style={{
          position: 'relative',
          padding: '5rem 0 5.5rem',
          background: 'radial-gradient(ellipse at top, #1E293B 0%, #0A0F1D 70%)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          overflow: 'hidden',
        }}
      >
        <div className="container" style={{ position: 'relative', zIndex: 2 }}>
          <div style={{ maxWidth: '820px', margin: '0 auto', textAlign: 'center' }}>
            <div className="flex items-center justify-center gap-2.5 flex-wrap" style={{ marginBottom: '1.25rem' }}>
              <div
                className="inline-flex items-center gap-2"
                style={{
                  background: 'rgba(217, 119, 6, 0.15)',
                  border: '1px solid rgba(217, 119, 6, 0.3)',
                  padding: '0.35rem 0.9rem',
                  borderRadius: 'var(--radius-full)',
                  fontSize: '0.78rem',
                  color: '#FBBF24',
                  fontWeight: 700,
                }}
              >
                <Building2 size={14} /> Institutional & Wholesale Division
              </div>
              <div
                className="inline-flex items-center gap-1.5"
                style={{
                  background: 'rgba(16, 185, 129, 0.15)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  padding: '0.35rem 0.9rem',
                  borderRadius: 'var(--radius-full)',
                  fontSize: '0.78rem',
                  color: '#34D399',
                  fontWeight: 800,
                  letterSpacing: '0.03em',
                }}
              >
                <Tag size={14} /> DIRECT MANUFACTURER PRICING
              </div>
            </div>

            <h1
              style={{
                fontSize: 'clamp(2.3rem, 5vw, 3.8rem)',
                fontWeight: 800,
                lineHeight: '1.15',
                color: '#FFFFFF',
                letterSpacing: '-0.03em',
                marginBottom: '1.25rem',
              }}
            >
              Exclusive B2B Deals for Businesses
            </h1>

            <p
              style={{
                fontSize: '1.15rem',
                lineHeight: '1.6',
                color: '#94A3B8',
                marginBottom: '2.5rem',
                maxWidth: '680px',
                margin: '0 auto 2.5rem',
              }}
            >
              Bulk purchasing made simple, transparent and efficient. Direct manufacturer wholesale pricing, tiered volume discount slabs, and 100% GST input tax credit for institutions.
            </p>

            {/* CTAs */}
            <div className="flex items-center justify-center gap-4 flex-wrap" style={{ marginBottom: '3rem' }}>
              {isApproved ? (
                <button
                  onClick={() => setB2bTab('catalog')}
                  className="btn btn-amber btn-lg"
                  style={{ borderRadius: 'var(--radius-full)', padding: '0.85rem 2rem' }}
                >
                  Browse Wholesale Catalog <ArrowRight size={18} />
                </button>
              ) : (
                <>
                  <button
                    onClick={openB2BAuthModal}
                    className="btn btn-amber btn-lg"
                    style={{ borderRadius: 'var(--radius-full)', padding: '0.85rem 2rem' }}
                  >
                    Register as a Business <ArrowRight size={18} />
                  </button>
                  <button
                    onClick={openB2BAuthModal}
                    className="btn btn-outline-darkbg"
                    style={{
                      borderRadius: 'var(--radius-full)',
                      padding: '0.85rem 1.75rem',
                    }}
                  >
                    Login to B2B Portal
                  </button>
                </>
              )}

              <button
                onClick={() => setB2bTab('rfq')}
                className="btn btn-lg"
                style={{
                  borderRadius: 'var(--radius-full)',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1.5px solid rgba(255, 255, 255, 0.2)',
                  color: '#FFFFFF',
                  padding: '0.85rem 1.75rem',
                }}
              >
                <FileText size={18} className="text-amber-400" /> Request a Custom Quote
              </button>
            </div>

            {/* GeM & ONDC Official Procurement Channels */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '2rem',
              }}
            >
              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  borderRadius: 'var(--radius-xl)',
                  padding: '0.65rem 1.5rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '1.25rem',
                  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
                  backdropFilter: 'blur(12px)',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                }}
              >
                <div style={{ textAlign: 'left' }}>
                  <div
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: '#38BDF8',
                    }}
                  >
                    Institutional & Government Tenders
                  </div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#FFFFFF' }}>
                    Procure via GeM & ONDC
                  </div>
                </div>
                <div
                  style={{
                    height: '38px',
                    width: '1px',
                    background: 'rgba(255, 255, 255, 0.2)',
                  }}
                  className="hide-on-mobile"
                />
                <div className="official-platform-card" style={{ padding: '6px 12px' }}>
                  <img
                    src="/available-on-hero.png"
                    alt="Available on GeM (Government e-Marketplace) and ONDC (Open Network for Digital Commerce)"
                    className="official-platform-banner-img"
                    style={{ height: '42px' }}
                  />
                </div>
              </div>
            </div>

            {/* Pillar Grid Strip */}
            <div
              className="grid"
              style={{
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',
                gap: '1.25rem',
                paddingTop: '2.5rem',
                borderTop: '1px solid rgba(255, 255, 255, 0.1)',
                textAlign: 'left',
              }}
            >
              <div style={{ padding: '0.75rem', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '8px' }}>
                <div style={{ color: '#34D399', fontWeight: 800, fontSize: '1.15rem' }}>Direct Manufacturer Pricing</div>
                <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Zero distributor markups on bulk supply</div>
              </div>
              <div style={{ padding: '0.75rem', background: 'rgba(255, 255, 255, 0.03)', borderRadius: '8px' }}>
                <div style={{ color: '#38BDF8', fontWeight: 800, fontSize: '1.15rem' }}>Wholesale Slabs*</div>
                <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Tiered volume pricing up to 28% off*</div>
              </div>
              <div style={{ padding: '0.75rem', background: 'rgba(255, 255, 255, 0.03)', borderRadius: '8px' }}>
                <div style={{ color: '#34D399', fontWeight: 800, fontSize: '1.15rem' }}>100% GST Credit</div>
                <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Official invoices with buyer GSTIN</div>
              </div>
              <div style={{ padding: '0.75rem', background: 'rgba(255, 255, 255, 0.03)', borderRadius: '8px' }}>
                <div style={{ color: '#FBBF24', fontWeight: 800, fontSize: '1.15rem' }}>Net 30 Terms</div>
                <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Approved credit lines against PO</div>
              </div>
              <div style={{ padding: '0.75rem', background: 'rgba(255, 255, 255, 0.03)', borderRadius: '8px' }}>
                <div style={{ color: '#C084FC', fontWeight: 800, fontSize: '1.15rem' }}>Key Account Mgr</div>
                <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Dedicated single point of contact</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Institutional Client Segments */}
      <section style={{ padding: '4.5rem 0', borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}>
        <div className="container">
          <div style={{ textAlign: 'center', maxWidth: '650px', margin: '0 auto 3rem' }}>
            <span
              style={{
                color: '#60A5FA',
                fontSize: '0.8rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Who We Serve
            </span>
            <h2 style={{ fontSize: '2.1rem', fontWeight: 800, color: '#FFFFFF', marginTop: '0.35rem' }}>
              Tailored Solutions for Every Sector
            </h2>
          </div>

          <div
            className="grid"
            style={{
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
              gap: '1.5rem',
            }}
          >
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.75rem',
              }}
            >
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '10px',
                  background: 'rgba(37, 99, 235, 0.2)',
                  color: '#60A5FA',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <Building2 size={22} />
              </div>
              <h4 style={{ color: '#FFFFFF', fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Corporate Offices & IT
              </h4>
              <p style={{ color: '#94A3B8', fontSize: '0.82rem', lineHeight: '1.6' }}>
                Eco-friendly printing paper reams, executive notebooks, document files, letterheads, and customized corporate stationery.
              </p>
            </div>

            <div
              style={{
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.75rem',
              }}
            >
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '10px',
                  background: 'rgba(16, 185, 129, 0.2)',
                  color: '#34D399',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <Award size={22} />
              </div>
              <h4 style={{ color: '#FFFFFF', fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Schools, Colleges & EdTech
              </h4>
              <p style={{ color: '#94A3B8', fontSize: '0.82rem', lineHeight: '1.6' }}>
                Annual bulk exam answer booklets, project paper, student notebooks, laboratory record sheets, and sustainable classroom supplies.
              </p>
            </div>

            <div
              style={{
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.75rem',
              }}
            >
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '10px',
                  background: 'rgba(245, 158, 11, 0.2)',
                  color: '#FBBF24',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <Layers size={22} />
              </div>
              <h4 style={{ color: '#FFFFFF', fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Co-Working & Real Estate
              </h4>
              <p style={{ color: '#94A3B8', fontSize: '0.82rem', lineHeight: '1.6' }}>
                High-capacity eco-paper reams, branded onboarding hampers, sustainable desk caddies, and recycled kraft presentation folders.
              </p>
            </div>

            <div
              style={{
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.75rem',
              }}
            >
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '10px',
                  background: 'rgba(147, 51, 234, 0.2)',
                  color: '#C084FC',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <Users size={22} />
              </div>
              <h4 style={{ color: '#FFFFFF', fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Bulk Resellers & Distributors
              </h4>
              <p style={{ color: '#94A3B8', fontSize: '0.82rem', lineHeight: '1.6' }}>
                Tiered distribution discounts, neutral drop-shipping options, high margins, and priority inventory allocation.
              </p>
            </div>
          </div>

          {/* Government & Public Procurement via GeM / ONDC */}
          <div
            style={{
              marginTop: '2.5rem',
              background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95) 0%, rgba(30, 58, 138, 0.25) 100%)',
              border: '1px solid rgba(56, 189, 248, 0.25)',
              borderRadius: 'var(--radius-xl)',
              padding: '2rem 2.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '2rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ maxWidth: '620px' }}>
              <span className="badge badge-blue" style={{ marginBottom: '0.65rem', fontSize: '0.72rem' }}>
                Government & Public Procurement
              </span>
              <h3 style={{ color: '#FFFFFF', fontSize: '1.4rem', fontWeight: 800, marginBottom: '0.5rem' }}>
                Direct Procurement via GeM Portal & ONDC Network
              </h3>
              <p style={{ color: '#94A3B8', fontSize: '0.88rem', lineHeight: '1.6', margin: 0 }}>
                Kogniti Minds is an onboarded manufacturer on <strong>Government e-Marketplace (GeM)</strong> and the <strong>Open Network for Digital Commerce (ONDC)</strong>. Government departments, PSUs, defense, and public educational institutions can order tree-free agro-paper reams directly compliant with GFR 2017 guidelines.
              </p>
            </div>
            <div style={{ flexShrink: 0, textAlign: 'center' }}>
              <div style={{ fontSize: '0.8rem', color: '#CBD5E1', fontWeight: 600, marginBottom: '0.6rem' }}>
                Official Verified Portals
              </div>
              <div className="official-platform-card" style={{ padding: '8px 16px' }}>
                <img
                  src="/available-on-hero.png"
                  alt="Available on GeM (Government e-Marketplace) and ONDC (Open Network for Digital Commerce)"
                  className="official-platform-banner-img"
                  style={{ height: '48px' }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Featured Wholesale Catalog Preview */}
      <section style={{ padding: '4.5rem 0' }}>
        <div className="container">
          <div className="flex items-center justify-between gap-4" style={{ marginBottom: '2.5rem' }}>
            <div>
              <span style={{ color: '#FBBF24', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase' }}>
                Wholesale Showcase
              </span>
              <h2 style={{ fontSize: '2rem', fontWeight: 800, color: '#FFFFFF', marginTop: '0.25rem' }}>
                Sustainable Paper & Supplies Ready for Bulk Dispatch
              </h2>
            </div>

            <button
              onClick={() => setB2bTab('catalog')}
              className="btn btn-outline-darkbg hide-on-mobile"
              style={{
                borderRadius: 'var(--radius-full)',
              }}
            >
              Full Wholesale Catalog <ArrowRight size={16} />
            </button>
          </div>

          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: '1.5rem' }}>
            {products.slice(0, 4).map((p) => (
              <div
                key={p.id}
                onClick={() => onOpenProduct(p)}
                style={{
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '1.25rem',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div
                  style={{
                    aspectRatio: '1 / 1',
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                    backgroundColor: '#1E293B',
                    marginBottom: '1rem',
                  }}
                >
                  <img src={p.images[0]} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>

                <span style={{ fontSize: '0.72rem', color: '#60A5FA', fontWeight: 700, marginBottom: '0.3rem' }}>
                  {p.category}
                </span>
                <h4 style={{ color: '#FFFFFF', fontSize: '1rem', fontWeight: 700, marginBottom: '0.5rem', lineHeight: '1.3' }}>
                  {p.name}
                </h4>

                <div style={{ marginTop: 'auto', paddingTop: '0.75rem', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
                  {isApproved ? (
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span style={{ fontSize: '1.2rem', fontWeight: 800, color: '#38BDF8' }}>
                          ₹{p.b2bWholesalePrice.toLocaleString('en-IN')}*
                        </span>
                        <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>/ unit (excl. GST)*</span>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#FBBF24', marginTop: '0.2rem' }}>
                        MOQ: {p.b2bMoq} units • Slabs up to {p.b2bDiscountSlabs[p.b2bDiscountSlabs.length - 1]?.discountPercent}% off*
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.8rem', color: '#CBD5E1', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Lock size={13} className="text-amber-400" />
                      <span>Wholesale Pricing Locked</span>
                    </div>
                  )}

                  <div className="flex gap-2" style={{ marginTop: '0.75rem' }}>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setB2bTab('rfq');
                      }}
                      className="btn btn-amber btn-sm flex-1"
                      style={{ fontSize: '0.78rem' }}
                    >
                      Request Quote
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenProduct(p);
                      }}
                      className="btn btn-sm"
                      style={{
                        background: 'rgba(255, 255, 255, 0.1)',
                        color: '#FFF',
                        fontSize: '0.78rem',
                      }}
                    >
                      Specs
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Illustrative Wholesale Pricing Notice */}
          <div
            style={{
              marginTop: '2rem',
              padding: '1.1rem 1.25rem',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '12px',
              fontSize: '0.76rem',
              color: '#94A3B8',
              lineHeight: 1.5,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.35rem',
            }}
          >
            <div>
              <strong style={{ color: '#FCD34D' }}>* Illustrative Wholesale Pricing Notice:</strong> All amounts, wholesale prices, discount slabs, and tax benefits displayed are illustrative examples only and are not final prices. Actual pricing will depend on the final quotation, order quantity, applicable taxes, logistics, and approved commercial offers.
            </div>
            <div style={{ fontWeight: 600, color: '#38BDF8' }}>
              *Terms and Conditions Apply
            </div>
          </div>
        </div>
      </section>

      {/* 4. Verification Workflow Infographic */}
      <section style={{ padding: '4rem 0 6rem', background: '#0F172A', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
        <div className="container">
          <div style={{ textAlign: 'center', maxWidth: '600px', margin: '0 auto 3rem' }}>
            <span style={{ color: '#34D399', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase' }}>
              Simple 3-Step Onboarding
            </span>
            <h2 style={{ fontSize: '2rem', fontWeight: 800, color: '#FFFFFF', marginTop: '0.25rem' }}>
              How Institutional Accounts Work
            </h2>
          </div>

          <div
            className="grid"
            style={{
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
              gap: '2rem',
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  background: 'rgba(37, 99, 235, 0.2)',
                  color: '#60A5FA',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem',
                  fontSize: '1.25rem',
                  fontWeight: 800,
                  border: '1px solid rgba(37, 99, 235, 0.4)',
                }}
              >
                1
              </div>
              <h4 style={{ color: '#FFFFFF', fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                Register with GSTIN
              </h4>
              <p style={{ color: '#94A3B8', fontSize: '0.85rem', lineHeight: '1.5' }}>
                Provide your 15-digit GST number, organization name, and authorized contact details.
              </p>
            </div>

            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  background: 'rgba(245, 158, 11, 0.2)',
                  color: '#FBBF24',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem',
                  fontSize: '1.25rem',
                  fontWeight: 800,
                  border: '1px solid rgba(245, 158, 11, 0.4)',
                }}
              >
                2
              </div>
              <h4 style={{ color: '#FFFFFF', fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                24-Hour Desk Verification
              </h4>
              <p style={{ color: '#94A3B8', fontSize: '0.85rem', lineHeight: '1.5' }}>
                Our corporate team verifies GST active status and assigns your dedicated Key Account Manager.
              </p>
            </div>

            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  background: 'rgba(16, 185, 129, 0.2)',
                  color: '#34D399',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem',
                  fontSize: '1.25rem',
                  fontWeight: 800,
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                }}
              >
                3
              </div>
              <h4 style={{ color: '#FFFFFF', fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                Direct Manufacturer Pricing & Slabs
              </h4>
              <p style={{ color: '#94A3B8', fontSize: '0.85rem', lineHeight: '1.5' }}>
                Unlock direct manufacturer pricing, wholesale volume discounts, submit RFQs, upload POs, and claim 100% GST Input Tax Credit.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Company Certifications & Statutory Compliance Section */}
      {displayCertifications.length > 0 && (
        <section
          style={{
            padding: '5rem 0 5.5rem',
            background: '#090D16',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          <div className="container">
            <div className="flex items-center justify-between gap-4 flex-wrap" style={{ marginBottom: '2.5rem' }}>
              <div>
                <span
                  style={{
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#34D399',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    padding: '0.2rem 0.65rem',
                    borderRadius: '6px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    marginBottom: '0.4rem',
                  }}
                >
                  <ShieldCheck size={13} className="text-emerald-400" /> Compliance & Statutory Accreditations
                </span>
                <h2 style={{ fontSize: '2.1rem', fontWeight: 900, color: '#FFFFFF', letterSpacing: '-0.02em' }}>
                  Enterprise Certifications & Approvals
                </h2>
                <p style={{ color: '#94A3B8', fontSize: '0.95rem', marginTop: '0.3rem' }}>
                  Audited ISO 9001/14001, GeM Registered Vendor, DPIIT Startup India, and UPPCB clean pollution consents.
                </p>
              </div>

              <button
                onClick={() => setB2bTab('certifications')}
                className="btn btn-outline-darkbg"
                style={{
                  borderRadius: '9999px',
                  fontWeight: 700,
                }}
              >
                View All Certifications <ArrowRight size={16} />
              </button>
            </div>

            <div
              className="grid"
              style={{
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
                gap: '2rem',
              }}
            >
              {displayCertifications.map((cert) => {
                const isPdf = cert.fileType === 'application/pdf';

                return (
                  <div
                    key={cert.id}
                    onClick={() => {
                      if (onOpenCertificate) onOpenCertificate(cert);
                      else setB2bTab('certifications');
                    }}
                    style={{
                      background: '#0F172A',
                      borderRadius: '16px',
                      overflow: 'hidden',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)',
                      transition: 'all 0.25s ease',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateY(-4px)';
                      e.currentTarget.style.borderColor = 'rgba(16, 185, 129, 0.4)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.1)';
                    }}
                  >
                    <div style={{ position: 'relative', height: '180px', overflow: 'hidden', background: isPdf ? 'rgba(239, 68, 68, 0.08)' : '#1E293B', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {isPdf ? (
                        <div style={{ textAlign: 'center', padding: '1rem' }}>
                          <div
                            style={{
                              width: '52px',
                              height: '52px',
                              borderRadius: '12px',
                              backgroundColor: 'rgba(239, 68, 68, 0.15)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              margin: '0 auto 0.4rem',
                            }}
                          >
                            <FileText size={28} style={{ color: '#F87171' }} />
                          </div>
                          <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#FCA5A5' }}>
                            Official Document (PDF)
                          </div>
                        </div>
                      ) : (
                        <img
                          src={cert.fileUrl}
                          alt={cert.name}
                          loading="lazy"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      )}
                      <div
                        style={{
                          position: 'absolute',
                          top: '12px',
                          left: '12px',
                          background: 'rgba(0, 0, 0, 0.8)',
                          color: '#34D399',
                          padding: '0.2rem 0.65rem',
                          borderRadius: '6px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          border: '1px solid rgba(52, 211, 153, 0.3)',
                        }}
                      >
                        {cert.category}
                      </div>
                    </div>

                    <div style={{ padding: '1.4rem', flex: '1 0 auto', display: 'flex', flexDirection: 'column' }}>
                      <div style={{ fontSize: '0.76rem', color: '#94A3B8', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <Building2 size={13} className="text-emerald-400" />
                        <span style={{ maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {cert.issuingAuthority}
                        </span>
                      </div>

                      <h3
                        style={{
                          fontSize: '1.08rem',
                          fontWeight: 800,
                          color: '#FFFFFF',
                          lineHeight: 1.35,
                          marginBottom: '0.45rem',
                        }}
                      >
                        {cert.name}
                      </h3>

                      <p
                        style={{
                          fontSize: '0.84rem',
                          color: '#94A3B8',
                          lineHeight: 1.55,
                          marginBottom: '1rem',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {cert.shortDescription}
                      </p>

                      <div
                        style={{
                          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                          paddingTop: '0.85rem',
                          marginTop: 'auto',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#34D399', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          Inspect Credential <ArrowRight size={13} />
                        </span>
                        <span style={{ fontSize: '0.72rem', color: '#60A5FA', fontWeight: 700 }}>
                          {cert.noExpiry ? 'Permanent' : `Valid: ${cert.expiryDate}`}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 7. Enterprise Milestones & Stories Section */}
      {displayStories.length > 0 && (
        <section
          style={{
            padding: '5rem 0 5.5rem',
            background: '#0B1120',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          <div className="container">
            <div className="flex items-center justify-between gap-4 flex-wrap" style={{ marginBottom: '2.5rem' }}>
              <div>
                <span
                  style={{
                    background: 'rgba(217, 119, 6, 0.15)',
                    color: '#FBBF24',
                    border: '1px solid rgba(217, 119, 6, 0.3)',
                    padding: '0.2rem 0.65rem',
                    borderRadius: '6px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    marginBottom: '0.4rem',
                  }}
                >
                  <Sparkles size={13} className="text-amber-400" /> Enterprise Impact
                </span>
                <h2 style={{ fontSize: '2.1rem', fontWeight: 900, color: '#FFFFFF', letterSpacing: '-0.02em' }}>
                  Company Milestones & ESG Success Stories
                </h2>
                <p style={{ color: '#94A3B8', fontSize: '0.95rem', marginTop: '0.3rem' }}>
                  Explore how our agro-paper manufacturing transforms commercial supply chains and supports enterprise ESG goals.
                </p>
              </div>

              <button
                onClick={() => setB2bTab('stories')}
                className="btn btn-outline-darkbg"
                style={{
                  borderRadius: '9999px',
                  fontWeight: 700,
                }}
              >
                View All Case Studies <ArrowRight size={16} />
              </button>
            </div>

            <div
              className="grid"
              style={{
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
                gap: '2rem',
              }}
            >
              {displayStories.map((story) => (
                <article
                  key={story.id}
                  onClick={() => {
                    if (onOpenStory) onOpenStory(story);
                    else setB2bTab('stories');
                  }}
                  style={{
                    background: '#1E293B',
                    borderRadius: '16px',
                    overflow: 'hidden',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.3)',
                    transition: 'all 0.25s ease',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.borderColor = 'rgba(217, 119, 6, 0.5)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.1)';
                  }}
                >
                  <div style={{ position: 'relative', height: '210px', overflow: 'hidden', background: '#0F172A' }}>
                    <img
                      src={story.imageUrl}
                      alt={story.imageAlt || story.title}
                      loading="lazy"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        top: '12px',
                        left: '12px',
                        background: 'rgba(10, 15, 29, 0.88)',
                        color: '#FCD34D',
                        padding: '0.2rem 0.65rem',
                        borderRadius: '6px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        border: '1px solid rgba(252, 211, 77, 0.3)',
                      }}
                    >
                      {story.category}
                    </div>
                  </div>

                  <div style={{ padding: '1.5rem', flex: '1 0 auto', display: 'flex', flexDirection: 'column' }}>
                    <h3
                      style={{
                        fontSize: '1.12rem',
                        fontWeight: 800,
                        color: '#FFFFFF',
                        lineHeight: 1.35,
                        marginBottom: '0.5rem',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {story.title}
                    </h3>
                    <p
                      style={{
                        fontSize: '0.86rem',
                        color: '#94A3B8',
                        lineHeight: 1.55,
                        marginBottom: '1.25rem',
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        flex: '1 0 auto',
                      }}
                    >
                      {story.shortDescription}
                    </p>
                    <div
                      style={{
                        borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                        paddingTop: '0.85rem',
                        marginTop: 'auto',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#60A5FA', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        Read Case Study <ArrowRight size={14} />
                      </span>
                      <span style={{ fontSize: '0.72rem', color: '#64748B' }}>
                        {new Date(story.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
