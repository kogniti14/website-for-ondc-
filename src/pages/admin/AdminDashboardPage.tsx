import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart3,
  Package,
  ShoppingCart,
  Users,
  Building2,
  FileText,
  Tag,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  Edit,
  Truck,
  TrendingUp,
  ShieldCheck,
  Clock,
  Send,
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  UserCheck,
  UserX,
  Shield,
  FolderTree,
  KeyRound,
  Copy,
  Check,
  Search,
  Image as ImageIcon,
  CreditCard,
  RefreshCw,
  Percent,
  Calendar,
  Filter,
  X,
  Phone,
  MessageSquare,
  Mail,
  Sparkles,
  Award,
  Layers,
  Globe,
  Download,
  ExternalLink,
  RotateCcw,
  BookMarked,
  Wrench,
  Store,
  Activity,
} from 'lucide-react';
import { Product, B2COrder, B2BOrder, B2BBusiness, B2BQuotation, Coupon, AdminUser, AdminPermissions, Category, B2CUser, SiteMedia, HeroShowcaseItem, B2BOrderItemSummary, OrderItemSummary, B2BQuotationItem, B2BPaymentRecord, B2CAddress, B2BDocumentType, B2BDocumentAttachment, MaintenanceSettings } from '../../types';
import { storageService } from '../../services/storageService';
import { dataSyncBus } from '../../services/dataSyncBus';
import { useAuth } from '../../context/AuthContext';
import { OrderInvoiceModal } from '../../components/common/OrderInvoiceModal';
import { QuotationModal } from '../../components/b2b/QuotationModal';
import { isFirebaseConfigured } from '../../services/firebase';
import { ImageUpload } from '../../components/common/ImageUpload';
import { razorpayService, RazorpayConfig, RazorpayTransactionRecord } from '../../services/razorpayService';
import { RazorpayCheckoutModal } from '../../components/payment/RazorpayCheckoutModal';
import { GalleryManagement } from '../../components/admin/GalleryManagement';
import { CertificationManagement } from '../../components/admin/CertificationManagement';
import { CategoryManager } from '../../components/admin/CategoryManager';
import { AdminNavSlider } from '../../components/admin/AdminNavSlider';
import { PolicyManagement } from '../../components/admin/PolicyManagement';
import { BulkActionBar } from '../../components/admin/BulkActionBar';
import { WHATSAPP_NUMBER } from '../../config/whatsappConfig';
import { OndcManagement } from '../../components/admin/OndcManagement';
import { CancellationManagement } from '../../components/admin/CancellationManagement';
import { TestimonialManagement } from '../../components/admin/TestimonialManagement';
import { CompanyMasterManagement } from '../../components/admin/CompanyMasterManagement';
import { EbookManagement } from '../../components/admin/EbookManagement';
import { ErpManagement } from '../../components/admin/ErpManagement';
import { SupportTicketManagement } from '../../components/admin/SupportTicketManagement';
import { OrderAlertSettingsPanel } from '../../components/admin/OrderAlertSettingsPanel';
import { ShipmozoSettingsPanel } from '../../components/admin/ShipmozoSettingsPanel';
import { LiveTrafficPanel } from '../../components/admin/LiveTrafficPanel';
import { liveTrafficService, LiveTrafficSnapshot } from '../../services/liveTrafficService';
import { shipmozoService } from '../../services/shipmozoService';
import { supportTicketService } from '../../services/supportTicketService';
import { NumericInput } from '../../components/common/NumericInput';
import { certificationService } from '../../services/certificationService';
import { testimonialService } from '../../services/testimonialService';
import { galleryService } from '../../services/galleryService';
import { getProductionApiUrl } from '../../services/apiConfig';
import {
  AdminPublishHeaderBar,
  AdminSectionSaveBar,
  AdminPublishSummaryModal,
  PublishSummaryData,
} from '../../components/admin/AdminPublishWorkflow';
import { OndcNetworkModal } from '../../components/common/OndcNetworkModal';

interface AdminDashboardPageProps {
  products: Product[];
  categories: Category[];
  b2cUsers: B2CUser[];
  b2cOrders: B2COrder[];
  b2bOrders: B2BOrder[];
  businesses: B2BBusiness[];
  quotations: B2BQuotation[];
  coupons: Coupon[];
  onRefresh: () => void;
  onExitAdmin: () => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  products,
  categories,
  b2cUsers,
  b2cOrders,
  b2bOrders,
  businesses,
  quotations,
  coupons,
  onRefresh,
  onExitAdmin,
}) => {
  const { currentAdminUser, isSuperAdmin, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<
    'overview' | 'live_traffic' | 'products' | 'ebooks' | 'offline_stores' | 'support_tickets' | 'order_alerts' | 'shipmozo' | 'categories' | 'b2c_orders' | 'b2b_orders' | 'verification' | 'rfqs' | 'coupons' | 'approvals' | 'credentials' | 'media' | 'razorpay' | 'gallery' | 'gallery_categories' | 'certifications' | 'cert_categories' | 'policies' | 'ondc' | 'testimonials' | 'company_master' | 'cancellations' | 'maintenance'
  >(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase();
      if (p.startsWith('/admin/live-traffic')) return 'live_traffic';
      if (p.startsWith('/admin/ondc')) return 'ondc';
      if (p.startsWith('/admin/ebooks')) return 'ebooks';
      if (p.startsWith('/admin/stores')) return 'offline_stores';
      if (p.startsWith('/admin/support')) return 'support_tickets';
      if (p.startsWith('/admin/alerts')) return 'order_alerts';
      if (p.startsWith('/admin/shipmozo')) return 'shipmozo';
      if (p.startsWith('/admin/maintenance')) return 'maintenance';
      if (p.startsWith('/admin/company-master') || p.startsWith('/admin/company_master')) return 'company_master';
      if (p.startsWith('/admin/cancellations')) return 'cancellations';
      if (p.startsWith('/admin/products')) return 'products';
      if (window.location.hash === '#ondc') return 'ondc';
    }
    return 'overview';
  });

  useEffect(() => {
    const handlePopState = () => {
      if (typeof window !== 'undefined') {
        const p = window.location.pathname.toLowerCase();
        if (p.startsWith('/admin/live-traffic')) {
          setActiveTab('live_traffic');
        } else if (p.startsWith('/admin/ondc')) {
          setActiveTab('ondc');
        } else if (p.startsWith('/admin/company-master') || p.startsWith('/admin/company_master')) {
          setActiveTab('company_master');
        } else if (p.startsWith('/admin/cancellations')) {
          setActiveTab('cancellations');
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Superadmin ONDC Live Node Diagnostic Modal State & Tab Guard
  const [showOndcNodeModal, setShowOndcNodeModal] = useState(false);

  useEffect(() => {
    if (activeTab === 'ondc' && !isSuperAdmin) {
      setActiveTab('overview');
    }
  }, [activeTab, isSuperAdmin]);

  // Live Website Traffic (Admin-Only Shopify-Style Live View)
  const [liveTrafficSnapshot, setLiveTrafficSnapshot] = useState<LiveTrafficSnapshot | null>(null);
  const [liveTrafficLoading, setLiveTrafficLoading] = useState(false);
  const [liveTrafficError, setLiveTrafficError] = useState<string | null>(null);
  const [liveTrafficAutoRefresh, setLiveTrafficAutoRefresh] = useState(true);

  const fetchLiveTrafficSnapshot = async (showSpinner = false) => {
    if (showSpinner) setLiveTrafficLoading(true);
    try {
      const snap = await liveTrafficService.getAdminLiveSnapshot();
      setLiveTrafficSnapshot(snap);
      setLiveTrafficError(null);
    } catch (err: any) {
      setLiveTrafficError(err?.message || 'Unable to fetch live traffic.');
    } finally {
      if (showSpinner) setLiveTrafficLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveTrafficSnapshot(true);
    if (!liveTrafficAutoRefresh) return;
    const intervalMs = activeTab === 'live_traffic' ? 2000 : 4000;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      fetchLiveTrafficSnapshot(false);
    }, intervalMs);
    const onFocus = () => fetchLiveTrafficSnapshot(false);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [activeTab, liveTrafficAutoRefresh]);

  // Global Real-Time Admin Synchronization (Orders, Users, B2B Approvals, RFQs, Tickets, Payments)
  useEffect(() => {
    const syncAdminCollections = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      storageService.hydrateFromServer(true).then(() => {
        onRefresh();
        setRazorpayTransactions(razorpayService.getTransactions());
      }).catch(() => {});
      supportTicketService.listTicketsForAdmin().catch(() => {});
    };

    const timer = window.setInterval(syncAdminCollections, 8000);
    window.addEventListener('focus', syncAdminCollections);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncAdminCollections);
    };
  }, []);

  // Website Maintenance Mode State
  const [maintenanceConfig, setMaintenanceConfig] = useState<MaintenanceSettings>(() =>
    storageService.getMaintenanceMode()
  );
  const [maintenanceBusy, setMaintenanceBusy] = useState(false);

  // Live Unresolved Support Tickets Count
  const [openTicketsCount, setOpenTicketsCount] = useState<number>(() => {
    const cached = supportTicketService.getCachedTickets();
    return cached.filter((t) => t.status === 'open' || t.status === 'in_progress' || t.status === 'on_hold').length;
  });

  useEffect(() => {
    const unsub = dataSyncBus.subscribe('settings', () => {
      setMaintenanceConfig(storageService.getMaintenanceMode());
    });
    const unsubTickets = dataSyncBus.subscribe('support_tickets', (list: any[]) => {
      if (Array.isArray(list)) {
        setOpenTicketsCount(list.filter((t) => t.status === 'open' || t.status === 'in_progress' || t.status === 'on_hold').length);
      }
    });
    supportTicketService.listTicketsForAdmin().catch(() => {});
    return () => {
      unsub();
      unsubTickets();
    };
  }, []);

  const handleToggleMaintenanceMode = async (enabled: boolean) => {
    setMaintenanceBusy(true);
    try {
      const next = {
        ...maintenanceConfig,
        enabled,
        updatedBy: currentAdminUser?.name || currentAdminUser?.userId || 'Admin',
      };
      const res = await storageService.saveMaintenanceMode(next);
      setMaintenanceConfig(res.maintenance);
      onRefresh();
    } finally {
      setMaintenanceBusy(false);
    }
  };

  const handleSaveMaintenanceSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setMaintenanceBusy(true);
    try {
      const res = await storageService.saveMaintenanceMode({
        ...maintenanceConfig,
        updatedBy: currentAdminUser?.name || currentAdminUser?.userId || 'Admin',
      });
      setMaintenanceConfig(res.maintenance);
      onRefresh();
    } finally {
      setMaintenanceBusy(false);
    }
  };

  // Razorpay Gateway State
  const [razorpayConfig, setRazorpayConfig] = useState<RazorpayConfig>(() => razorpayService.getConfig());
  const [razorpayTransactions, setRazorpayTransactions] = useState<RazorpayTransactionRecord[]>(() => razorpayService.getTransactions());
  const [rzpSavedMsg, setRzpSavedMsg] = useState(false);
  const [rzpSearchQuery, setRzpSearchQuery] = useState('');
  const [showKeySecret, setShowKeySecret] = useState(false);
  const [adminTestCheckoutOpen, setAdminTestCheckoutOpen] = useState(false);
  const [rzpKeySecretInput, setRzpKeySecretInput] = useState('');
  const [rzpWebhookSecretInput, setRzpWebhookSecretInput] = useState('');
  const [rzpServerBusy, setRzpServerBusy] = useState(false);
  const [rzpServerStatus, setRzpServerStatus] = useState<{
    checked?: boolean;
    verified?: boolean;
    message?: string;
    error?: string;
  }>({});

  useEffect(() => {
    if (activeTab === 'razorpay') {
      razorpayService.hydrateConfigFromServer().then((cfg) => {
        setRazorpayConfig(cfg);
      });
    }
  }, [activeTab]);

  const handleSaveRazorpayConfig = () => {
    razorpayService.saveConfig(razorpayConfig);
    setRzpSavedMsg(true);
    setTimeout(() => setRzpSavedMsg(false), 3500);
  };

  const handleTestRazorpayConnection = async () => {
    setRzpServerBusy(true);
    const res = await razorpayService.testServerConnection();
    setRzpServerStatus({
      checked: true,
      verified: Boolean(res.verified),
      message: res.message,
      error: res.error,
    });
    const cfg = await razorpayService.hydrateConfigFromServer();
    setRazorpayConfig(cfg);
    setRzpServerBusy(false);
  };

  const handleSaveRazorpayServerKeys = async () => {
    setRzpServerBusy(true);
    const res = await razorpayService.saveServerKeys({
      keyId: razorpayConfig.keyId,
      keySecret: rzpKeySecretInput.trim() || undefined,
      webhookSecret: rzpWebhookSecretInput.trim() || undefined,
    });
    setRzpServerStatus({
      checked: true,
      verified: Boolean(res.verified),
      message: res.message,
      error: res.error,
    });
    if (res.success) {
      setRzpKeySecretInput('');
      setRzpWebhookSecretInput('');
      const cfg = await razorpayService.hydrateConfigFromServer();
      setRazorpayConfig(cfg);
    }
    setRzpServerBusy(false);
  };

  const refreshRazorpayTransactions = async () => {
    const [cfg, txns] = await Promise.all([
      razorpayService.hydrateConfigFromServer(),
      razorpayService.hydrateTransactionsFromServer(),
    ]);
    setRazorpayConfig(cfg);
    setRazorpayTransactions(txns);
  };

  useEffect(() => {
    refreshRazorpayTransactions();
  }, []);

  // Site Media State
  const [siteMedia, setSiteMedia] = useState<SiteMedia>(() => storageService.getSiteMedia());
  const [mediaSavedMsg, setMediaSavedMsg] = useState(false);
  const [activeShowcaseSlideIdx, setActiveShowcaseSlideIdx] = useState<number>(0);

  const showcaseSlides = useMemo(
    () => storageService.getHeroShowcaseItems(siteMedia, products),
    [siteMedia, products]
  );
  const safeShowcaseIdx = showcaseSlides.length > 0 ? Math.min(activeShowcaseSlideIdx, showcaseSlides.length - 1) : 0;
  const currentShowcaseSlide = showcaseSlides[safeShowcaseIdx];

  const syncSlideZeroMirror = (slides: HeroShowcaseItem[], extra: Partial<SiteMedia> = {}): SiteMedia => {
    const first = slides[0];
    return {
      ...siteMedia,
      ...extra,
      heroShowcaseItems: slides.slice(0, 10),
      ...(first
        ? {
            heroBanner: first.image || siteMedia.heroBanner || '',
            heroBannerAlt: first.alt || first.title || siteMedia.heroBannerAlt,
            heroCardTag: first.tag ?? siteMedia.heroCardTag,
            heroCardTitle: first.title ?? siteMedia.heroCardTitle,
            heroCardSubtitle: first.subtitle ?? siteMedia.heroCardSubtitle,
            heroCardPrice: first.price ?? siteMedia.heroCardPrice,
            heroCardOldPrice: first.oldPrice ?? siteMedia.heroCardOldPrice,
            heroCardDisclaimer: first.disclaimer ?? siteMedia.heroCardDisclaimer,
            heroFloatingBadgeTitle: first.badgeTitle ?? siteMedia.heroFloatingBadgeTitle,
            heroFloatingBadgeSubtitle: first.badgeSubtitle ?? siteMedia.heroFloatingBadgeSubtitle,
          }
        : {}),
    };
  };

  const handleUpdateShowcaseSlide = (idx: number, patch: Partial<HeroShowcaseItem>) => {
    const baseSlides = [...showcaseSlides];
    if (!baseSlides[idx]) return;
    baseSlides[idx] = { ...baseSlides[idx], ...patch };
    setSiteMedia(syncSlideZeroMirror(baseSlides));
  };

  const handleAddShowcaseSlide = () => {
    if (showcaseSlides.length >= 10) return;
    const nextNum = showcaseSlides.length + 1;
    const fallbackProduct = products[nextNum - 1] || products[0];
    const newSlide: HeroShowcaseItem = fallbackProduct
      ? { ...storageService.productToHeroShowcaseItem(fallbackProduct, nextNum), id: `showcase_custom_${Date.now()}` }
      : {
          id: `showcase_custom_${Date.now()}`,
          image: siteMedia.heroBanner || 'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=1200&q=80',
          alt: `Featured Product ${nextNum}`,
          tag: 'Featured Pick',
          title: `Kogniti Product Showcase #${nextNum}`,
          subtitle: '100% Eco-Friendly & GST Input Tax Credit Eligible',
          price: '₹299*',
          oldPrice: '₹399*',
          disclaimer: '*Terms Apply',
          badgeTitle: 'GST Compliant Invoicing',
          badgeSubtitle: 'Automatic 18% Input Tax Benefit',
        };
    const nextSlides = [...showcaseSlides, newSlide].slice(0, 10);
    setSiteMedia(syncSlideZeroMirror(nextSlides));
    setActiveShowcaseSlideIdx(nextSlides.length - 1);
  };

  const handleRemoveShowcaseSlide = (idx: number) => {
    if (showcaseSlides.length <= 1) return;
    const nextSlides = showcaseSlides.filter((_, i) => i !== idx);
    setSiteMedia(syncSlideZeroMirror(nextSlides));
    setActiveShowcaseSlideIdx(Math.max(0, Math.min(idx, nextSlides.length - 1)));
  };

  const handleAutoFillShowcaseFromCatalog = (count = 8) => {
    const picked = [...products]
      .sort((a, b) => {
        const score = (p: Product) => (p.isFeatured ? 4 : 0) + (p.isBestSeller ? 2 : 0) + (p.isNewArrival ? 1 : 0);
        return score(b) - score(a);
      })
      .slice(0, Math.min(10, Math.max(5, count)));
    if (picked.length === 0) return;
    const nextSlides = picked.map((p, i) => storageService.productToHeroShowcaseItem(p, i));
    setSiteMedia(syncSlideZeroMirror(nextSlides));
    setActiveShowcaseSlideIdx(0);
  };

  const handleSaveSiteMedia = async () => {
    await storageService.saveSiteMedia(siteMedia);
    onRefresh();
    setMediaSavedMsg(true);
    setTimeout(() => setMediaSavedMsg(false), 3000);
  };

  // Bulk Selection States across Admin tabs
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [selectedB2COrderIds, setSelectedB2COrderIds] = useState<string[]>([]);
  const [selectedB2BOrderIds, setSelectedB2BOrderIds] = useState<string[]>([]);
  const [selectedBusinessIds, setSelectedBusinessIds] = useState<string[]>([]);
  const [selectedRfqIds, setSelectedRfqIds] = useState<string[]>([]);
  const [selectedCouponIds, setSelectedCouponIds] = useState<string[]>([]);
  const [selectedAdminStaffIds, setSelectedAdminStaffIds] = useState<string[]>([]);
  const [selectedCredIds, setSelectedCredIds] = useState<{ id: string; type: 'admin' | 'b2b' | 'b2c' }[]>([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [bulkFeedbackMsg, setBulkFeedbackMsg] = useState<string | null>(null);

  // Staging & Live Publication Workflow State
  const [stagedSections, setStagedSections] = useState<Set<string>>(new Set());
  const [isPublishingAll, setIsPublishingAll] = useState(false);
  const [publishModalData, setPublishModalData] = useState<PublishSummaryData | null>(null);
  const [sectionSaveFeedback, setSectionSaveFeedback] = useState<
    Record<string, { type: 'success' | 'error'; message: string } | null>
  >({});

  const stageSection = (secKey: string) => {
    setStagedSections((prev) => new Set([...prev, secKey]));
  };

  const setFeedback = (secKey: string, type: 'success' | 'error', message: string) => {
    setSectionSaveFeedback((prev) => ({ ...prev, [secKey]: { type, message } }));
    setTimeout(() => {
      setSectionSaveFeedback((prev) => ({ ...prev, [secKey]: null }));
    }, 4500);
  };

  // Section-level explicit save handlers
  const handleSaveProductsSection = async () => {
    try {
      await storageService.saveProducts(products);
      stageSection('products');
      setFeedback('products', 'success', `Products catalog (${products.length} items) published live to production successfully!`);
    } catch (err: any) {
      setFeedback('products', 'error', err?.message || 'Failed to save products section.');
    }
  };

  const handleSaveCategoriesSection = async () => {
    try {
      await storageService.saveCategories(categories);
      stageSection('categories');
      setFeedback('categories', 'success', `Categories (${categories.length} categories) published live to production successfully!`);
    } catch (err: any) {
      setFeedback('categories', 'error', err?.message || 'Failed to save categories section.');
    }
  };

  const handleSaveMediaSection = async () => {
    try {
      await storageService.saveSiteMedia(siteMedia);
      stageSection('media');
      setFeedback('media', 'success', 'Storefront banners and promotional media published live to production successfully!');
      onRefresh();
    } catch (err: any) {
      setFeedback('media', 'error', err?.message || 'Failed to save media assets.');
    }
  };

  const handleSaveCouponsSection = async () => {
    try {
      await storageService.saveCoupons(coupons);
      stageSection('coupons');
      setFeedback('coupons', 'success', `Promotions & coupons (${coupons.length} coupons) published live to production successfully!`);
    } catch (err: any) {
      setFeedback('coupons', 'error', err?.message || 'Failed to save coupons section.');
    }
  };

  const handleSaveRazorpaySection = async () => {
    try {
      razorpayService.saveConfig(razorpayConfig);
      stageSection('razorpay');
      setFeedback('razorpay', 'success', 'Razorpay Gateway credentials and preferences published live to production successfully!');
    } catch (err: any) {
      setFeedback('razorpay', 'error', err?.message || 'Failed to save Razorpay configuration.');
    }
  };

  const handleSaveCertificationsSection = async () => {
    try {
      const res = await certificationService.publishAllToLive();
      stageSection('certifications');
      setFeedback('certifications', 'success', `Certifications (${res.certsCount} documents) published live to production successfully!`);
    } catch (err: any) {
      setFeedback('certifications', 'error', err?.message || 'Failed to save certifications.');
    }
  };

  const handleSaveTestimonialsSection = async () => {
    try {
      const res = await testimonialService.publishAllToLive();
      stageSection('testimonials');
      setFeedback('testimonials', 'success', `Client Testimonials (${res.count} reviews) published live to production successfully!`);
    } catch (err: any) {
      setFeedback('testimonials', 'error', err?.message || 'Failed to save testimonials.');
    }
  };

  const handleSaveGallerySection = async () => {
    try {
      const res = await galleryService.publishAllToLive();
      stageSection('gallery');
      setFeedback('gallery', 'success', `Stories & Gallery (${res.storiesCount} stories) published live to production successfully!`);
    } catch (err: any) {
      setFeedback('gallery', 'error', err?.message || 'Failed to save gallery.');
    }
  };

  const handleSavePoliciesSection = async () => {
    try {
      stageSection('policies');
      setFeedback('policies', 'success', 'Statutory policies and revision logs published live to production successfully!');
    } catch (err: any) {
      setFeedback('policies', 'error', err?.message || 'Failed to save policies.');
    }
  };

  const handleSaveOndcSection = async () => {
    try {
      stageSection('ondc');
      setFeedback('ondc', 'success', 'ONDC network configurations staged for final live sync!');
    } catch (err: any) {
      setFeedback('ondc', 'error', err?.message || 'Failed to save ONDC settings.');
    }
  };

  // Global Final Save & Publish to Live Production
  const handleFinalPublishToLive = async () => {
    setIsPublishingAll(true);
    try {
      // 1. Sync primary storage: products, categories, coupons, site_media, settings
      const mainResult = await storageService.publishAllToLiveProduction();

      // 2. Sync certifications
      const certResult = await certificationService.publishAllToLive();

      // 3. Sync testimonials
      const testResult = await testimonialService.publishAllToLive();

      // 4. Sync gallery
      const gallResult = await galleryService.publishAllToLive();

      // Combined details manifest
      const details = [
        ...mainResult.details,
        { label: 'Company Certifications', count: `${certResult.certsCount} certificates` },
        { label: 'Client Testimonials', count: `${testResult.count} testimonials` },
        { label: 'Stories & Gallery', count: `${gallResult.storiesCount} stories` },
      ];

      // Staged sections synced
      const synced = Array.from(stagedSections);
      setStagedSections(new Set());

      // Open summary modal
      setPublishModalData({
        isOpen: true,
        publishedAt: mainResult.timestamp || new Date().toISOString(),
        syncedSections: synced.length > 0 ? synced : ['All Production Entities'],
        details,
      });

      onRefresh();
    } catch (err: any) {
      alert(`Final Save & Publish encountered an issue: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsPublishingAll(false);
    }
  };

  const handleDiscardStaged = () => {
    if (window.confirm('Discard all staged local changes and reload authoritative state from production?')) {
      setStagedSections(new Set());
      setSectionSaveFeedback({});
      onRefresh();
    }
  };

  // B2B KYC Review and Document Management States (Section 28-32, 34)
  const [selectedBizForKycReview, setSelectedBizForKycReview] = useState<B2BBusiness | null>(null);
  const [adminPreviewDoc, setAdminPreviewDoc] = useState<{ name: string; url: string; fileType?: string } | null>(null);
  const [docActionModal, setDocActionModal] = useState<{
    docType: B2BDocumentType;
    docLabel: string;
    action: 'approve' | 'reject' | 'request_resubmission';
    reason: string;
  } | null>(null);
  const [isReplacingKycDoc, setIsReplacingKycDoc] = useState(false);
  const [replacingDocType, setReplacingDocType] = useState<B2BDocumentType | null>(null);
  const [b2bKycMessage, setB2bKycMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewStatus, setReviewStatus] = useState<NonNullable<B2BBusiness['verificationStatus']>>('pending');
  const [reviewAccountStatus, setReviewAccountStatus] = useState<B2BBusiness['status']>('pending');

  // Real-time synchronization subscription for Admin Dashboard
  useEffect(() => {
    const unsubBiz = dataSyncBus.subscribe('b2b_businesses', (list: B2BBusiness[]) => {
      setSelectedBizForKycReview((current) => {
        if (!current) return null;
        return list.find((b) => b.id === current.id) || current;
      });
      onRefresh();
    });
    const unsubOrders = dataSyncBus.subscribe('orders_updated', () => {
      onRefresh();
    });
    const unsubSiteMedia = dataSyncBus.subscribe('site_media', (media: SiteMedia) => {
      if (media && typeof media === 'object') {
        setSiteMedia(storageService.getSiteMedia());
      }
    });
    return () => {
      unsubBiz();
      unsubOrders();
      unsubSiteMedia();
    };
  }, [onRefresh]);

  const KYC_STATUTORY_DOCS: Array<{
    type: B2BDocumentType;
    label: string;
    code: string;
    description: string;
  }> = [
    { type: 'gst_certificate', label: 'GST Certificate', code: 'GST REG-06', description: 'Mandatory Government GST Registration Certificate' },
    { type: 'msme_certificate', label: 'MSME / Udyam Certificate', code: 'UDYAM', description: 'Udyam Registration Certificate issued by Ministry of MSME' },
    { type: 'moa', label: 'MOA — Memorandum of Association', code: 'MOA', description: 'Constitutional Charter defining company objects & scope' },
    { type: 'aoa', label: 'AOA — Articles of Association', code: 'AOA', description: 'Corporate Bylaws governing management & operations' },
    { type: 'coi', label: 'COI — Certificate of Incorporation', code: 'COI', description: 'Certificate of Incorporation issued by Registrar of Companies' },
  ];

  const getDocForBusiness = (biz: B2BBusiness, docType: B2BDocumentType) => {
    if (Array.isArray(biz.kycDocuments)) {
      const found = (biz.kycDocuments as any[]).find((d: any) => d.type === docType || d.documentType === docType);
      if (found) return found;
    } else if (biz.kycDocuments && typeof biz.kycDocuments === 'object') {
      const map: Record<string, string> = {
        gst_certificate: 'gstCertificate',
        msme_certificate: 'msmeCertificate',
        moa: 'moaDocument',
        aoa: 'aoaDocument',
        coi: 'coiDocument',
      };
      const key = map[docType];
      if (key && (biz.kycDocuments as any)[key]) {
        return (biz.kycDocuments as any)[key];
      }
    }
    if (Array.isArray(biz.documents)) {
      const found = biz.documents.find((d: any) =>
        d.documentType === docType ||
        (d.type && d.type.toLowerCase().includes(docType.replace('_', ' '))) ||
        (d.name && d.name.toLowerCase().includes(docType.split('_')[0]))
      );
      if (found) {
        return {
          name: found.type || found.name,
          originalFilename: found.originalFileName || found.name,
          documentUrl: found.fileUrl || found.url || '',
          mimeType: found.type === 'pdf' ? 'application/pdf' : 'image/jpeg',
          fileType: found.type === 'pdf' ? 'application/pdf' : 'image/jpeg',
          uploadedAt: found.uploadedAt,
          updatedAt: found.updatedAt,
          fileSize: found.fileSize || 0,
          status: found.status || 'pending',
          version: found.version || 1,
          rejectionReason: found.rejectionReason,
          resubmissionReason: found.resubmissionReason,
          reviewedBy: found.reviewedBy,
          reviewedAt: found.reviewedAt,
        };
      }
    }
    return null;
  };

  const getKycAttachmentCount = (biz: B2BBusiness) => {
    let count = 0;
    for (const doc of KYC_STATUTORY_DOCS) {
      if (getDocForBusiness(biz, doc.type)) {
        count++;
      }
    }
    return count;
  };

  const handleOpenKycReview = (biz: B2BBusiness) => {
    setSelectedBizForKycReview(biz);
    setReviewStatus(biz.verificationStatus || 'pending');
    setReviewAccountStatus(biz.status);
    setReviewNotes(biz.statusReason || '');
    setB2bKycMessage(null);
  };

  const handleSaveKycStatus = async () => {
    if (!selectedBizForKycReview) return;
    storageService.updateB2BVerificationStatus(
      selectedBizForKycReview.id,
      reviewStatus,
      reviewAccountStatus,
      reviewNotes.trim() || undefined
    );
    setSelectedBizForKycReview((prev) =>
      prev
        ? {
            ...prev,
            verificationStatus: reviewStatus,
            status: reviewAccountStatus,
            statusReason: reviewNotes.trim() || prev.statusReason,
            approvedAt: reviewAccountStatus === 'approved' ? new Date().toISOString() : prev.approvedAt,
          }
        : null
    );
    setB2bKycMessage({
      type: 'success',
      text: `B2B Account & KYC verification status updated to "${reviewStatus.toUpperCase().replace('_', ' ')}" (Account: ${reviewAccountStatus.toUpperCase()}). Synchronized with database.`,
    });
    onRefresh();
    setTimeout(() => setB2bKycMessage(null), 5000);
  };

  const handleConfirmDocAction = async () => {
    if (!docActionModal || !selectedBizForKycReview) return;
    const { docType, docLabel, action, reason } = docActionModal;
    const now = new Date().toISOString();
    const adminName = currentAdminUser?.name || 'Super Admin';

    let newStatus: 'verified' | 'rejected' | 'requires_resubmission' = 'verified';
    const metadata: any = {
      reviewedBy: adminName,
      reviewedAt: now,
    };

    if (action === 'approve') {
      newStatus = 'verified';
    } else if (action === 'reject') {
      newStatus = 'rejected';
      metadata.rejectionReason = reason.trim() || 'Uploaded document does not satisfy statutory compliance requirements.';
    } else if (action === 'request_resubmission') {
      newStatus = 'requires_resubmission';
      metadata.resubmissionReason = reason.trim() || 'Please re-upload a clear, valid official copy of this statutory certificate.';
    }

    await storageService.updateB2BDocumentStatus(selectedBizForKycReview.id, docType, newStatus, metadata);

    const updatedBusinesses = storageService.getB2BBusinesses();
    const updatedBiz = updatedBusinesses.find((b) => b.id === selectedBizForKycReview.id);
    if (updatedBiz) {
      setSelectedBizForKycReview(updatedBiz);
    }
    onRefresh();

    const actionText =
      action === 'approve'
        ? 'APPROVED'
        : action === 'reject'
        ? 'REJECTED'
        : 'marked as RESUBMISSION REQUIRED';

    setB2bKycMessage({
      type: 'success',
      text: `${docLabel} has been successfully ${actionText}. Database record persisted.`,
    });
    setTimeout(() => setB2bKycMessage(null), 5000);
    setDocActionModal(null);
  };

  const handleReplaceKycDocument = async (docType: B2BDocumentType, file: File) => {
    if (!selectedBizForKycReview) return;
    setIsReplacingKycDoc(true);
    setReplacingDocType(docType);
    setB2bKycMessage(null);

    try {
      let finalUrl = '';
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'b2b_documents');

      try {
        const uploadUrl = getProductionApiUrl('/api/upload.php');
        const uploadRes = await fetch(uploadUrl, {
          method: 'POST',
          headers: {
            'X-Requested-With': 'XMLHttpRequest',
            Authorization: 'Bearer super_admin',
            'X-Admin-Role': 'super_admin',
          },
          body: formData,
        });
        if (uploadRes.ok) {
          const data = await uploadRes.json();
          if (data.url || data.fileUrl) finalUrl = data.url || data.fileUrl;
        }
      } catch (uploadErr) {
        console.warn('Server file upload failed, falling back to base64 reader:', uploadErr);
      }

      if (!finalUrl) {
        finalUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }

      const versionedUrl = finalUrl.startsWith('data:')
        ? finalUrl
        : `${finalUrl.split('?')[0]}?v=${Date.now()}`;

      const existingDoc = getDocForBusiness(selectedBizForKycReview, docType);
      const nextVersion = ((existingDoc?.version as number) || 1) + 1;

      const docConfig = KYC_STATUTORY_DOCS.find((d) => d.type === docType);
      const docLabel = docConfig?.label || docType;

      const attachment: B2BDocumentAttachment = {
        documentType: docType,
        originalFilename: file.name,
        storedPath: finalUrl.split('?')[0],
        documentUrl: versionedUrl,
        fileUrl: versionedUrl,
        uploadedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        fileSize: file.size,
        mimeType: file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
        fileType: file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
        verificationStatus: 'under_review',
        status: 'under_review', // Resets to PENDING REVIEW per Req 54
        version: nextVersion,
        name: docLabel,
        lastAction: 'replace',
        lastActionAt: new Date().toISOString(),
      };

      storageService.updateB2BDocument(selectedBizForKycReview.id, docType, attachment);

      const updatedBusinesses = storageService.getB2BBusinesses();
      const updatedBiz = updatedBusinesses.find((b) => b.id === selectedBizForKycReview.id);
      if (updatedBiz) {
        setSelectedBizForKycReview(updatedBiz);
      }

      onRefresh();
      setB2bKycMessage({
        type: 'success',
        text: `${docLabel} replaced successfully (Version ${nextVersion}). Status reset to Pending Review. Fresh file synchronized to database.`,
      });
      setTimeout(() => setB2bKycMessage(null), 5000);
    } catch (err: any) {
      setB2bKycMessage({
        type: 'error',
        text: `Failed to replace document: ${err.message || 'Unknown upload error'}`,
      });
    } finally {
      setIsReplacingKycDoc(false);
      setReplacingDocType(null);
    }
  };

  const handleDownloadDoc = (url: string, filename: string) => {
    if (!url) return;
    let cleanUrl = url;
    if (!cleanUrl.startsWith('http') && !cleanUrl.startsWith('/') && !cleanUrl.startsWith('data:') && !cleanUrl.startsWith('blob:')) {
      cleanUrl = '/' + cleanUrl;
    }
    const a = document.createElement('a');
    a.href = cleanUrl;
    a.download = filename || 'b2b-document';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Safe displayable preview data (converts base64 PDF into blob URL so Chrome/Safari never display blank)
  const previewData = useMemo(() => {
    if (!adminPreviewDoc || !adminPreviewDoc.url) return null;
    const raw = adminPreviewDoc.url;
    const isPdf = raw.includes('.pdf') || (adminPreviewDoc.fileType && adminPreviewDoc.fileType.includes('pdf')) || raw.startsWith('data:application/pdf');

    if (raw.startsWith('data:application/pdf') || (raw.startsWith('data:') && isPdf)) {
      try {
        const parts = raw.split(',');
        const mime = parts[0].match(/:(.*?);/)?.[1] || 'application/pdf';
        const binary = atob(parts[1]);
        const array = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          array[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([array], { type: mime });
        const blobUrl = URL.createObjectURL(blob);
        return {
          displayUrl: blobUrl,
          downloadUrl: blobUrl,
          isPdf: true,
          isBlob: true,
        };
      } catch (e) {
        console.error('Error parsing base64 PDF:', e);
      }
    }

    let cleanUrl = raw;
    if (!cleanUrl.startsWith('http') && !cleanUrl.startsWith('/') && !cleanUrl.startsWith('data:')) {
      cleanUrl = '/' + cleanUrl;
    }
    if (cleanUrl.startsWith('/') && !cleanUrl.startsWith('//')) {
      cleanUrl = getProductionApiUrl(cleanUrl);
    }

    return {
      displayUrl: cleanUrl,
      downloadUrl: cleanUrl,
      isPdf,
      isBlob: false,
    };
  }, [adminPreviewDoc]);

  useEffect(() => {
    return () => {
      if (previewData && previewData.isBlob && previewData.displayUrl) {
        URL.revokeObjectURL(previewData.displayUrl);
      }
    };
  }, [previewData]);

  // Clear selections when switching tabs
  useEffect(() => {
    setSelectedProductIds([]);
    setSelectedCategoryIds([]);
    setSelectedB2COrderIds([]);
    setSelectedB2BOrderIds([]);
    setSelectedBusinessIds([]);
    setSelectedRfqIds([]);
    setSelectedCouponIds([]);
    setSelectedAdminStaffIds([]);
    setSelectedCredIds([]);
  }, [activeTab]);

  // Bulk Delete Execution Handlers
  const handleBulkDeleteProducts = async () => {
    if (selectedProductIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const count = await storageService.deleteMultipleProducts(selectedProductIds);
      setSelectedProductIds([]);
      stageSection('products');
      onRefresh();
      setBulkFeedbackMsg(`Successfully deleted ${count} product${count === 1 ? '' : 's'}.`);
      setTimeout(() => setBulkFeedbackMsg(null), 4000);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleBulkDeleteProductCategories = async () => {
    if (selectedCategoryIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const { deletedCount, protectedSkipped } = await storageService.deleteMultipleCategories(selectedCategoryIds);
      setSelectedCategoryIds([]);
      stageSection('categories');
      onRefresh();
      let msg = `Successfully deleted ${deletedCount} categor${deletedCount === 1 ? 'y' : 'ies'}.`;
      if (protectedSkipped > 0) {
        msg += ` (${protectedSkipped} category skipped because it has assigned products or is protected)`;
      }
      setCategoryMsg(msg);
      setTimeout(() => setCategoryMsg(null), 4000);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleBulkDeleteB2COrders = async () => {
    if (selectedB2COrderIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const count = storageService.deleteMultipleB2COrders(selectedB2COrderIds);
      setSelectedB2COrderIds([]);
      onRefresh();
      setOrderSuccessMsg(`Successfully deleted ${count} retail order${count === 1 ? '' : 's'}.`);
      setTimeout(() => setOrderSuccessMsg(null), 4000);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleDeleteSingleB2COrder = (id: string) => {
    if (confirm('Are you sure you want to delete this retail order? This action cannot be undone.')) {
      storageService.deleteB2COrder(id);
      setSelectedB2COrderIds((prev) => prev.filter((item) => item !== id));
      onRefresh();
      setOrderSuccessMsg('Retail order deleted successfully.');
      setTimeout(() => setOrderSuccessMsg(null), 3500);
    }
  };

  const handleBulkDeleteB2BOrders = async () => {
    if (selectedB2BOrderIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const count = storageService.deleteMultipleB2BOrders(selectedB2BOrderIds);
      setSelectedB2BOrderIds([]);
      onRefresh();
      setOrderSuccessMsg(`Successfully deleted ${count} B2B order${count === 1 ? '' : 's'}.`);
      setTimeout(() => setOrderSuccessMsg(null), 4000);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleDeleteSingleB2BOrder = (id: string) => {
    if (confirm('Are you sure you want to delete this B2B order? This action cannot be undone.')) {
      storageService.deleteB2BOrder(id);
      setSelectedB2BOrderIds((prev) => prev.filter((item) => item !== id));
      onRefresh();
      setOrderSuccessMsg('B2B order deleted successfully.');
      setTimeout(() => setOrderSuccessMsg(null), 3500);
    }
  };

  const handleBulkDeleteBusinesses = async () => {
    if (selectedBusinessIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const count = storageService.deleteMultipleB2BBusinesses(selectedBusinessIds);
      setSelectedBusinessIds([]);
      onRefresh();
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleDeleteSingleBusiness = (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete "${name}"? This action cannot be undone.`)) {
      storageService.deleteB2BBusiness(id);
      setSelectedBusinessIds((prev) => prev.filter((item) => item !== id));
      onRefresh();
    }
  };

  const handleBulkDeleteQuotations = async () => {
    if (selectedRfqIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const count = storageService.deleteMultipleB2BQuotations(selectedRfqIds);
      setSelectedRfqIds([]);
      onRefresh();
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleBulkDeleteCoupons = async () => {
    if (selectedCouponIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const count = await storageService.deleteMultipleCoupons(selectedCouponIds);
      setSelectedCouponIds([]);
      stageSection('coupons');
      onRefresh();
      setCouponSuccessMsg(`Successfully deleted ${count} coupon${count === 1 ? '' : 's'}.`);
      setTimeout(() => setCouponSuccessMsg(null), 4000);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleBulkDeleteAdminStaff = async () => {
    if (selectedAdminStaffIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const { deletedCount, protectedSkipped } = storageService.deleteMultipleAdminUsers(selectedAdminStaffIds);
      setSelectedAdminStaffIds([]);
      refreshAdminUsers();
      onRefresh();
      let msg = `Successfully deleted ${deletedCount} staff record${deletedCount === 1 ? '' : 's'}.`;
      if (protectedSkipped > 0) {
        msg += ` (${protectedSkipped} Super Admin account protected and retained)`;
      }
      setAdminSuccessMsg(msg);
      setTimeout(() => setAdminSuccessMsg(null), 5000);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleDeleteSingleAdminUser = (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete staff account "${name}"? This action cannot be undone.`)) {
      const res = storageService.deleteAdminUser(id);
      if (res.success) {
        refreshAdminUsers();
        onRefresh();
        setAdminSuccessMsg(res.message);
        setTimeout(() => setAdminSuccessMsg(null), 4000);
      } else {
        alert(res.message);
      }
    }
  };

  const handleDeleteSingleB2CUser = (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete customer account "${name}"? This action cannot be undone.`)) {
      storageService.deleteB2CUser(id);
      setSelectedCredIds((prev) => prev.filter((c) => !(c.id === id && c.type === 'b2c')));
      onRefresh();
      setCredSuccessMsg(`Successfully deleted customer account "${name}".`);
      setTimeout(() => setCredSuccessMsg(null), 4000);
    }
  };

  const handleBulkDeleteCredentials = async () => {
    if (selectedCredIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const adminIds = selectedCredIds.filter((c) => c.type === 'admin').map((c) => c.id);
      const b2bIds = selectedCredIds.filter((c) => c.type === 'b2b').map((c) => c.id);
      const b2cIds = selectedCredIds.filter((c) => c.type === 'b2c').map((c) => c.id);

      let totalDeleted = 0;
      if (adminIds.length > 0) {
        const res = storageService.deleteMultipleAdminUsers(adminIds);
        totalDeleted += res.deletedCount;
      }
      if (b2bIds.length > 0) {
        totalDeleted += storageService.deleteMultipleB2BBusinesses(b2bIds);
      }
      if (b2cIds.length > 0) {
        totalDeleted += storageService.deleteMultipleB2CUsers(b2cIds);
      }

      setSelectedCredIds([]);
      refreshAdminUsers();
      onRefresh();
      setCredSuccessMsg(`Successfully deleted ${totalDeleted} account record${totalDeleted === 1 ? '' : 's'}.`);
      setTimeout(() => setCredSuccessMsg(null), 4000);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // Admin Users & Super Admin Approvals State
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>(() => storageService.getAdminUsers());
  const [adminSuccessMsg, setAdminSuccessMsg] = useState<string | null>(null);

  const refreshAdminUsers = () => {
    setAdminUsers(storageService.getAdminUsers());
  };

  const handleApproveAdmin = (adminId: string) => {
    storageService.updateAdminStatus(
      adminId,
      'approved',
      undefined,
      currentAdminUser?.userId || 'superadmin'
    );
    refreshAdminUsers();
    setAdminSuccessMsg('Admin staff authorization granted successfully! Account is now active.');
    setTimeout(() => setAdminSuccessMsg(null), 5000);
    onRefresh();
  };

  const handleRejectAdmin = (adminId: string) => {
    const reason = prompt(
      'Enter rejection justification for applicant records:',
      'Corporate verification criteria not met'
    ) || 'Application declined by Super Admin';
    storageService.updateAdminStatus(
      adminId,
      'rejected',
      reason,
      currentAdminUser?.userId || 'superadmin'
    );
    refreshAdminUsers();
    setAdminSuccessMsg('Staff registration request was rejected.');
    setTimeout(() => setAdminSuccessMsg(null), 5000);
    onRefresh();
  };

  // Product Edit / Add State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showProductModal, setShowProductModal] = useState(false);
  const [selectedAdminQuotation, setSelectedAdminQuotation] = useState<B2BQuotation | null>(null);

  // Category Management State
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [categoryOriginalName, setCategoryOriginalName] = useState<string | null>(null);
  const [categoryForm, setCategoryForm] = useState<{
    id: string;
    name: string;
    description: string;
    image: string;
    icon: string;
    isNew: boolean;
  }>({
    id: '',
    name: '',
    description: '',
    image: '',
    icon: '📦',
    isNew: false,
  });
  const [categoryMsg, setCategoryMsg] = useState<string | null>(null);

  const handleOpenAddCategory = () => {
    setCategoryForm({
      id: '',
      name: '',
      description: '',
      image: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80',
      icon: '📦',
      isNew: true,
    });
    setCategoryOriginalName(null);
    setShowCategoryModal(true);
  };

  const handleOpenEditCategory = (cat: Category) => {
    setCategoryForm({
      id: cat.id,
      name: cat.name,
      description: cat.description || '',
      image: cat.image || '',
      icon: cat.icon || '📦',
      isNew: false,
    });
    setCategoryOriginalName(cat.name);
    setShowCategoryModal(true);
  };

  const handleSaveCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) return;

    const slugId = categoryForm.id.trim()
      ? categoryForm.id.trim().toLowerCase().replace(/\s+/g, '-')
      : categoryForm.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const catToSave: Category = {
      id: slugId,
      name: categoryForm.name.trim(),
      description: categoryForm.description.trim(),
      image: categoryForm.image.trim(),
      icon: categoryForm.icon.trim() || '📦',
    };

    await storageService.saveCategory(catToSave, categoryForm.isNew ? undefined : categoryOriginalName || undefined);
    stageSection('categories');
    onRefresh();
    setShowCategoryModal(false);
    setCategoryMsg(
      categoryForm.isNew
        ? `Category "${catToSave.name}" created successfully!`
        : `Category "${catToSave.name}" updated successfully! Assigned products synchronized.`
    );
    setTimeout(() => setCategoryMsg(null), 5000);
  };

  const handleDeleteCategory = async (cat: Category) => {
    const assignedCount = products.filter((p) => p.category === cat.name).length;
    const confirmMsg = assignedCount > 0
      ? `Warning: Category "${cat.name}" has ${assignedCount} product(s) linked to it. Are you sure you want to delete it?`
      : `Are you sure you want to delete category "${cat.name}"?`;

    if (window.confirm(confirmMsg)) {
      await storageService.deleteCategory(cat.id);
      stageSection('categories');
      onRefresh();
      setCategoryMsg(`Category "${cat.name}" deleted successfully.`);
      setTimeout(() => setCategoryMsg(null), 4000);
    }
  };

  // Selected Order for Official Tax Invoice (B2C and B2B)
  const [selectedOrderForInvoice, setSelectedOrderForInvoice] = useState<{
    order: B2COrder | B2BOrder;
    isB2B: boolean;
  } | null>(null);

  // B2B Offline Payment Management State
  const [showOfflinePaymentModal, setShowOfflinePaymentModal] = useState(false);
  const [orderForOfflinePayment, setOrderForOfflinePayment] = useState<B2BOrder | null>(null);
  const [offlinePaymentAmount, setOfflinePaymentAmount] = useState<number>(0);
  const [offlinePaymentDate, setOfflinePaymentDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [offlinePaymentMode, setOfflinePaymentMode] = useState<string>('bank_transfer');
  const [offlinePaymentRef, setOfflinePaymentRef] = useState<string>('');
  const [offlinePaymentChequeNo, setOfflinePaymentChequeNo] = useState<string>('');
  const [offlinePaymentBank, setOfflinePaymentBank] = useState<string>('');
  const [offlinePaymentNotes, setOfflinePaymentNotes] = useState<string>('');

  const handleOpenOfflinePayment = (order: B2BOrder) => {
    if (!order.source || order.source === 'web') {
      alert('Payment Rule Notice: For automated website orders (B2C/B2B), payments are processed directly through the integrated Razorpay online gateway. Manual recording or altering payment modes for website orders is disabled to preserve statutory tax and audit integrity.');
      return;
    }
    setOrderForOfflinePayment(order);
    const due = order.amountDue !== undefined ? order.amountDue : (order.paymentStatus === 'paid' ? 0 : order.grandTotal);
    setOfflinePaymentAmount(due > 0 ? due : order.grandTotal);
    setOfflinePaymentDate(new Date().toISOString().split('T')[0]);
    setOfflinePaymentMode(order.paymentMode || 'bank_transfer');
    setOfflinePaymentRef('');
    setOfflinePaymentChequeNo('');
    setOfflinePaymentBank('');
    setOfflinePaymentNotes('');
    setShowOfflinePaymentModal(true);
  };

  const handleSaveOfflinePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderForOfflinePayment) return;
    if (offlinePaymentAmount <= 0) {
      alert('Please enter a valid payment amount greater than 0.');
      return;
    }

    const updated = storageService.recordB2BOfflinePayment(
      orderForOfflinePayment.id,
      {
        amount: Number(offlinePaymentAmount),
        paymentDate: offlinePaymentDate,
        paymentMode: offlinePaymentMode as any,
        transactionRef: offlinePaymentRef,
        chequeNumber: offlinePaymentChequeNo,
        bankName: offlinePaymentBank,
        notes: offlinePaymentNotes,
      },
      currentAdminUser?.name || 'Super Admin'
    );

    if (updated) {
      if (selectedOrderForInspection && selectedOrderForInspection.order.id === updated.id) {
        setSelectedOrderForInspection({ type: 'b2b', order: updated });
      }
      onRefresh();
      setShowOfflinePaymentModal(false);
      setOrderForOfflinePayment(null);
      alert(`Payment of ₹${offlinePaymentAmount.toLocaleString('en-IN')} successfully logged! New Status: ${updated.paymentStatus.toUpperCase()} (Remaining Due: ₹${(updated.amountDue || 0).toLocaleString('en-IN')})`);
    }
  };

  // B2B Manual Quotation Management State
  const [showManualQuoteModal, setShowManualQuoteModal] = useState(false);
  const [quoteBusinessName, setQuoteBusinessName] = useState('');
  const [quoteContactPerson, setQuoteContactPerson] = useState('');
  const [quoteContactPhone, setQuoteContactPhone] = useState('');
  const [quoteContactEmail, setQuoteContactEmail] = useState('');
  const [quoteGstin, setQuoteGstin] = useState('');
  const [quoteBillingStreet, setQuoteBillingStreet] = useState('');
  const [quoteBillingCity, setQuoteBillingCity] = useState('');
  const [quoteBillingState, setQuoteBillingState] = useState('');
  const [quoteBillingPincode, setQuoteBillingPincode] = useState('');
  const [quoteShippingSameAsBilling, setQuoteShippingSameAsBilling] = useState(true);
  const [quoteShippingStreet, setQuoteShippingStreet] = useState('');
  const [quoteShippingCity, setQuoteShippingCity] = useState('');
  const [quoteShippingState, setQuoteShippingState] = useState('');
  const [quoteShippingPincode, setQuoteShippingPincode] = useState('');

  interface ManualQuoteLineItem {
    productId?: string;
    productName: string;
    sku: string;
    hsn: string;
    quantity: number;
    unitPrice: number;
    discountPercent: number;
  }
  const [quoteLineItems, setQuoteLineItems] = useState<ManualQuoteLineItem[]>([
    {
      productId: products[0]?.id || '',
      productName: products[0]?.name || 'Interactive Flat Panel 75 Inch 4K',
      sku: products[0]?.sku || 'KM-IFP-75-PRO',
      hsn: products[0]?.hsn || '8471',
      quantity: 5,
      unitPrice: products[0]?.b2bWholesalePrice || 85000,
      discountPercent: 0,
    },
  ]);
  const [quoteShippingFee, setQuoteShippingFee] = useState<number>(0);
  const [quotePaymentTerms, setQuotePaymentTerms] = useState<string>('Prepaid');
  const [quoteDeliveryTerms, setQuoteDeliveryTerms] = useState<string>('Ex-Warehouse Noida / Doorstep Delivery within 5-7 business days');
  const [quoteProposalNotes, setQuoteProposalNotes] = useState<string>('Official Institutional Proposal valid for 30 calendar days. 18% GST input tax credit applicable under Section 31.');
  const [quoteProposalValidDays, setQuoteProposalValidDays] = useState<number>(30);

  const handleOpenManualQuoteModal = () => {
    setQuoteBusinessName('');
    setQuoteContactPerson('');
    setQuoteContactPhone('');
    setQuoteContactEmail('');
    setQuoteGstin('');
    setQuoteBillingStreet('');
    setQuoteBillingCity('Noida');
    setQuoteBillingState('Uttar Pradesh');
    setQuoteBillingPincode('201306');
    setQuoteShippingSameAsBilling(true);
    setQuoteShippingStreet('');
    setQuoteShippingCity('Noida');
    setQuoteShippingState('Uttar Pradesh');
    setQuoteShippingPincode('201306');
    setQuoteLineItems([
      {
        productId: products[0]?.id || '',
        productName: products[0]?.name || 'Interactive Flat Panel 75 Inch 4K',
        sku: products[0]?.sku || 'KM-IFP-75-PRO',
        hsn: products[0]?.hsn || '8471',
        quantity: 5,
        unitPrice: products[0]?.b2bWholesalePrice || 85000,
        discountPercent: 0,
      },
    ]);
    setQuoteShippingFee(0);
    setQuotePaymentTerms('Prepaid');
    setQuoteDeliveryTerms('Ex-Warehouse Noida / Doorstep Delivery within 5-7 business days');
    setQuoteProposalNotes('Official Institutional Proposal valid for 30 calendar days. 18% GST input tax credit applicable under Section 31.');
    setQuoteProposalValidDays(30);
    setShowManualQuoteModal(true);
  };

  const handleSaveManualQuotation = (andConvert: boolean = false) => {
    if (!quoteBusinessName.trim() || !quoteContactPerson.trim() || !quoteContactPhone.trim()) {
      alert('Please fill in required business and contact details (Company Name, Contact Person, Mobile).');
      return;
    }
    if (quoteLineItems.length === 0) {
      alert('Please add at least one line item to the quotation.');
      return;
    }

    let totalTaxable = 0;
    const processedItems: B2BQuotationItem[] = quoteLineItems.map((item) => {
      const taxable = Math.round(item.quantity * item.unitPrice * (1 - item.discountPercent / 100) * 100) / 100;
      const gst = Math.round(taxable * 0.18 * 100) / 100;
      const total = taxable + gst;
      totalTaxable += taxable;
      return {
        productId: item.productId || `prod_${Date.now()}`,
        productName: item.productName,
        sku: item.sku,
        hsn: item.hsn,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discountPercent,
        discountPercent: item.discountPercent,
        taxableAmount: taxable,
        taxableValue: taxable,
        gstRate: 18,
        gstAmount: gst,
        total,
      };
    });

    const totalGst = Math.round(totalTaxable * 0.18 * 100) / 100;
    const grandTotal = totalTaxable + totalGst + (Number(quoteShippingFee) || 0);
    const validUntilDate = new Date();
    validUntilDate.setDate(validUntilDate.getDate() + (Number(quoteProposalValidDays) || 30));

    const billingAddress: B2CAddress = {
      id: `addr_bill_${Date.now()}`,
      fullName: quoteContactPerson || quoteBusinessName,
      phone: quoteContactPhone || WHATSAPP_NUMBER,
      street: quoteBillingStreet || 'Commercial Hub',
      city: quoteBillingCity || 'Noida',
      state: quoteBillingState || 'Uttar Pradesh',
      pincode: quoteBillingPincode || '201306',
      addressType: 'work',
    };

    const shippingAddress: B2CAddress = quoteShippingSameAsBilling
      ? { ...billingAddress, id: `addr_ship_${Date.now()}` }
      : {
          id: `addr_ship_${Date.now()}`,
          fullName: quoteContactPerson || quoteBusinessName,
          phone: quoteContactPhone || WHATSAPP_NUMBER,
          street: quoteShippingStreet || quoteBillingStreet || 'Commercial Hub',
          city: quoteShippingCity || quoteBillingCity || 'Noida',
          state: quoteShippingState || quoteBillingState || 'Uttar Pradesh',
          pincode: quoteShippingPincode || quoteBillingPincode || '201306',
          addressType: 'work',
        };

    const newQuotation: B2BQuotation = {
      id: `quote_${Date.now()}`,
      businessId: `biz_${Date.now()}`,
      businessName: quoteBusinessName,
      contactPerson: quoteContactPerson,
      email: quoteContactEmail,
      phone: quoteContactPhone,
      gstin: quoteGstin ? quoteGstin.trim().toUpperCase() : undefined,
      rfqNumber: `RFQ-MAN-${Math.floor(100000 + Math.random() * 900000)}`,
      productId: processedItems[0]?.productId || '',
      productName: processedItems.length === 1 ? processedItems[0].productName : `${processedItems[0].productName} + ${processedItems.length - 1} more items`,
      sku: processedItems[0]?.sku || 'VARIOUS',
      requestedQty: processedItems.reduce((acc, i) => acc + i.quantity, 0),
      targetUnitPrice: processedItems[0]?.unitPrice || 0,
      deliveryPincode: shippingAddress.pincode,
      requiredByDate: validUntilDate.toISOString().split('T')[0],
      specialRequirements: quoteProposalNotes,
      status: 'quoted',
      createdAt: new Date().toISOString(),
      items: processedItems,
      billingAddress,
      shippingAddress,
      deliveryTerms: quoteDeliveryTerms,
      paymentTerms: quotePaymentTerms,
      adminQuotation: {
        quotedUnitPrice: processedItems[0]?.unitPrice || 0,
        totalTaxable,
        gstAmount: totalGst,
        shippingCharges: Number(quoteShippingFee) || 0,
        grandTotal,
        validUntil: validUntilDate.toISOString().split('T')[0],
        adminNotes: quoteProposalNotes,
        quotedAt: new Date().toISOString(),
      },
    };

    storageService.saveB2BQuotation(newQuotation);

    if (andConvert) {
      const convertedOrder = storageService.convertQuotationToB2BOrder(
        newQuotation.id,
        currentAdminUser?.name || 'Super Admin'
      );
      setShowManualQuoteModal(false);
      onRefresh();
      alert(`Manual B2B Quotation created and converted directly to Confirmed B2B Order #${convertedOrder?.orderNumber}! Statutory Tax Invoice is now generated.`);
    } else {
      setShowManualQuoteModal(false);
      onRefresh();
      alert(`Manual B2B Quotation ${newQuotation.rfqNumber} published successfully for ${quoteBusinessName}!`);
    }
  };

  const handleLineItemProductChange = (index: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const updated = [...quoteLineItems];
    updated[index] = {
      ...updated[index],
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      hsn: prod.hsn || '8471',
      unitPrice: prod.b2bWholesalePrice,
    };
    setQuoteLineItems(updated);
  };

  const handleAddLineItem = () => {
    const firstProd = products[0];
    setQuoteLineItems([
      ...quoteLineItems,
      {
        productId: firstProd?.id || '',
        productName: firstProd?.name || 'Interactive Flat Panel 75 Inch 4K',
        sku: firstProd?.sku || 'KM-IFP-75-PRO',
        hsn: firstProd?.hsn || '8471',
        quantity: 1,
        unitPrice: firstProd?.b2bWholesalePrice || 85000,
        discountPercent: 0,
      },
    ]);
  };

  const handleRemoveLineItem = (index: number) => {
    if (quoteLineItems.length <= 1) {
      alert('At least one line item is required.');
      return;
    }
    setQuoteLineItems(quoteLineItems.filter((_, i) => i !== index));
  };

  const handleConvertQuotationToOrder = (quotationId: string) => {
    if (window.confirm('Are you sure you want to convert this Quotation directly into a Confirmed B2B Order?')) {
      const ord = storageService.convertQuotationToB2BOrder(quotationId, currentAdminUser?.name || 'Super Admin');
      if (ord) {
        onRefresh();
        alert(`Quotation successfully converted to Confirmed B2B Order #${ord.orderNumber}! Statutory Tax Invoice is now available.`);
      } else {
        alert('Could not convert quotation. Please check if the quotation exists.');
      }
    }
  };

  const handleDeleteQuotation = (quotationId: string, rfqNum: string) => {
    if (window.confirm(`Delete quotation ${rfqNum}? This action cannot be undone.`)) {
      storageService.deleteB2BQuotation(quotationId);
      onRefresh();
    }
  };

  // Manual B2B Order Management State (Phone, WhatsApp, Email, Sales Rep, Direct/Offline)
  const [showManualOrderModal, setShowManualOrderModal] = useState(false);
  const [manualOrderSource, setManualOrderSource] = useState<'phone' | 'whatsapp' | 'email' | 'sales_rep' | 'direct_offline' | 'other'>('phone');
  const [manualOrderExistingBizId, setManualOrderExistingBizId] = useState<string>('new');
  const [manualOrderBizName, setManualOrderBizName] = useState('');
  const [manualOrderContactPerson, setManualOrderContactPerson] = useState('');
  const [manualOrderMobile, setManualOrderMobile] = useState('');
  const [manualOrderEmail, setManualOrderEmail] = useState('');
  const [manualOrderGstin, setManualOrderGstin] = useState('');
  const [manualOrderBillingStreet, setManualOrderBillingStreet] = useState('');
  const [manualOrderBillingCity, setManualOrderBillingCity] = useState('Noida');
  const [manualOrderBillingState, setManualOrderBillingState] = useState('Uttar Pradesh');
  const [manualOrderBillingPincode, setManualOrderBillingPincode] = useState('201306');
  const [manualOrderShippingSame, setManualOrderShippingSame] = useState(true);
  const [manualOrderShippingStreet, setManualOrderShippingStreet] = useState('');
  const [manualOrderShippingCity, setManualOrderShippingCity] = useState('Noida');
  const [manualOrderShippingState, setManualOrderShippingState] = useState('Uttar Pradesh');
  const [manualOrderShippingPincode, setManualOrderShippingPincode] = useState('201306');
  
  interface ManualOrderLineItem {
    productId?: string;
    productName: string;
    sku: string;
    hsn: string;
    quantity: number;
    unitPrice: number;
    discountPercent: number;
  }
  const [manualOrderLineItems, setManualOrderLineItems] = useState<ManualOrderLineItem[]>([
    {
      productId: products[0]?.id || '',
      productName: products[0]?.name || 'Interactive Flat Panel 75 Inch 4K',
      sku: products[0]?.sku || 'KM-IFP-75-PRO',
      hsn: products[0]?.hsn || '8471',
      quantity: 2,
      unitPrice: products[0]?.b2bWholesalePrice || 85000,
      discountPercent: 0,
    },
  ]);
  const [manualOrderShippingFee, setManualOrderShippingFee] = useState<number>(0);
  const [manualOrderPaymentTerms, setManualOrderPaymentTerms] = useState<string>('Net 30');
  const [manualOrderPaymentMode, setManualOrderPaymentMode] = useState<string>('bank_transfer');
  const [manualOrderPaymentStatus, setManualOrderPaymentStatus] = useState<'paid' | 'partially_paid' | 'payment_due'>('payment_due');
  const [manualOrderUpfrontPaid, setManualOrderUpfrontPaid] = useState<number>(0);
  const [manualOrderTxnRef, setManualOrderTxnRef] = useState<string>('');
  const [manualOrderBankName, setManualOrderBankName] = useState<string>('');
  const [manualOrderRemarks, setManualOrderRemarks] = useState<string>('');

  const handleOpenManualOrderModal = () => {
    setManualOrderSource('phone');
    setManualOrderExistingBizId('new');
    setManualOrderBizName('');
    setManualOrderContactPerson('');
    setManualOrderMobile('');
    setManualOrderEmail('');
    setManualOrderGstin('');
    setManualOrderBillingStreet('');
    setManualOrderBillingCity('Noida');
    setManualOrderBillingState('Uttar Pradesh');
    setManualOrderBillingPincode('201306');
    setManualOrderShippingSame(true);
    setManualOrderShippingStreet('');
    setManualOrderShippingCity('Noida');
    setManualOrderShippingState('Uttar Pradesh');
    setManualOrderShippingPincode('201306');
    const firstP = products[0];
    setManualOrderLineItems([
      {
        productId: firstP?.id || '',
        productName: firstP?.name || 'Interactive Flat Panel 75 Inch 4K',
        sku: firstP?.sku || 'KM-IFP-75-PRO',
        hsn: firstP?.hsn || '8471',
        quantity: 2,
        unitPrice: firstP?.b2bWholesalePrice || 85000,
        discountPercent: 0,
      },
    ]);
    setManualOrderShippingFee(0);
    setManualOrderPaymentTerms('Net 30');
    setManualOrderPaymentMode('bank_transfer');
    setManualOrderPaymentStatus('payment_due');
    setManualOrderUpfrontPaid(0);
    setManualOrderTxnRef('');
    setManualOrderBankName('');
    setManualOrderRemarks('');
    setShowManualOrderModal(true);
  };

  const handleSelectManualOrderBusiness = (bizId: string) => {
    setManualOrderExistingBizId(bizId);
    if (bizId === 'new') {
      setManualOrderBizName('');
      setManualOrderContactPerson('');
      setManualOrderMobile('');
      setManualOrderEmail('');
      setManualOrderGstin('');
    } else {
      const b = businesses.find((x) => x.id === bizId);
      if (b) {
        setManualOrderBizName(b.companyName || b.legalName || '');
        setManualOrderContactPerson(b.contactPerson || '');
        setManualOrderMobile(b.mobile || '');
        setManualOrderEmail(b.businessEmail || '');
        setManualOrderGstin(b.gstin || '');
      }
    }
  };

  const handleManualOrderProductChange = (index: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const updated = [...manualOrderLineItems];
    updated[index] = {
      ...updated[index],
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      hsn: prod.hsn || '8471',
      unitPrice: prod.b2bWholesalePrice,
    };
    setManualOrderLineItems(updated);
  };

  const handleAddManualOrderLineItem = () => {
    const firstP = products[0];
    setManualOrderLineItems([
      ...manualOrderLineItems,
      {
        productId: firstP?.id || '',
        productName: firstP?.name || 'Copier Paper',
        sku: firstP?.sku || 'KM-PAPER',
        hsn: firstP?.hsn || '4802',
        quantity: 1,
        unitPrice: firstP?.b2bWholesalePrice || 1000,
        discountPercent: 0,
      },
    ]);
  };

  const handleRemoveManualOrderLineItem = (index: number) => {
    if (manualOrderLineItems.length <= 1) {
      alert('At least one line item is required.');
      return;
    }
    setManualOrderLineItems(manualOrderLineItems.filter((_, i) => i !== index));
  };

  const handleSaveManualB2BOrder = (isConfirm: boolean) => {
    if (!manualOrderBizName.trim() || !manualOrderContactPerson.trim() || !manualOrderMobile.trim()) {
      alert('Please fill in required business details: Company Name, Contact Person, and Mobile Number.');
      return;
    }
    if (manualOrderLineItems.length === 0) {
      alert('Please add at least one line item to the order.');
      return;
    }

    const billingAddress: B2CAddress = {
      id: `addr_b_${Date.now()}`,
      fullName: manualOrderContactPerson,
      phone: manualOrderMobile,
      street: manualOrderBillingStreet || 'Commercial Address',
      city: manualOrderBillingCity || 'Noida',
      state: manualOrderBillingState || 'Uttar Pradesh',
      pincode: manualOrderBillingPincode || '201306',
      addressType: 'work',
    };

    const shippingAddress: B2CAddress = manualOrderShippingSame
      ? billingAddress
      : {
          id: `addr_s_${Date.now()}`,
          fullName: manualOrderContactPerson,
          phone: manualOrderMobile,
          street: manualOrderShippingStreet || 'Commercial Delivery Address',
          city: manualOrderShippingCity || 'Noida',
          state: manualOrderShippingState || 'Uttar Pradesh',
          pincode: manualOrderShippingPincode || '201306',
          addressType: 'work',
        };

    const createdOrder = storageService.createManualB2BOrder(
      {
        source: manualOrderSource,
        businessId: manualOrderExistingBizId !== 'new' ? manualOrderExistingBizId : undefined,
        businessName: manualOrderBizName.trim(),
        contactPerson: manualOrderContactPerson.trim(),
        email: manualOrderEmail.trim(),
        mobile: manualOrderMobile.trim(),
        gstin: manualOrderGstin ? manualOrderGstin.trim().toUpperCase() : undefined,
        billingAddress,
        shippingAddress,
        items: manualOrderLineItems.map((it) => ({
          productId: it.productId,
          productName: it.productName,
          sku: it.sku,
          hsn: it.hsn || '8471',
          quantity: Number(it.quantity) || 1,
          unitPrice: Number(it.unitPrice) || 0,
          discountPercent: Number(it.discountPercent) || 0,
          gstRate: 18,
        })),
        shippingFee: Number(manualOrderShippingFee) || 0,
        paymentTerms: manualOrderPaymentTerms,
        paymentMode: manualOrderPaymentMode,
        paymentStatus: manualOrderPaymentStatus,
        upfrontAmountPaid: Number(manualOrderUpfrontPaid) || 0,
        transactionReference: manualOrderTxnRef.trim(),
        bankName: manualOrderBankName.trim(),
        internalRemarks: manualOrderRemarks.trim(),
        orderStatus: isConfirm ? 'confirmed' : 'placed',
      },
      currentAdminUser?.name || 'Super Admin'
    );

    setShowManualOrderModal(false);
    onRefresh();
    alert(`Manual B2B Order #${createdOrder.orderNumber} created successfully via ${manualOrderSource.toUpperCase()}! ${isConfirm ? 'Order is Confirmed and Statutory Tax Invoice is available.' : 'Order saved as Draft (Awaiting Confirmation).'}`);
  };

  // Revise & Send Quotation State
  const [showReviseQuoteModal, setShowReviseQuoteModal] = useState(false);
  const [activeQuoteForRevision, setActiveQuoteForRevision] = useState<B2BQuotation | null>(null);
  const [reviseQuoteItems, setReviseQuoteItems] = useState<ManualQuoteLineItem[]>([]);
  const [reviseShippingCharges, setReviseShippingCharges] = useState<number>(0);
  const [revisePaymentTerms, setRevisePaymentTerms] = useState<string>('Prepaid');
  const [reviseDeliveryTerms, setReviseDeliveryTerms] = useState<string>('Ex-Warehouse Noida / Doorstep Delivery within 5-7 business days');
  const [reviseValidUntil, setReviseValidUntil] = useState<string>('');
  const [reviseAdminNotes, setReviseAdminNotes] = useState<string>('');

  const handleOpenReviseQuoteModal = (quote: B2BQuotation) => {
    setActiveQuoteForRevision(quote);
    if (quote.items && quote.items.length > 0) {
      setReviseQuoteItems(
        quote.items.map((it) => ({
          productId: it.productId,
          productName: it.productName,
          sku: it.sku || 'SKU',
          hsn: it.hsn || '8471',
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          discountPercent: it.discountPercent || it.discount || 0,
        }))
      );
    } else {
      const prod = products.find((p) => p.id === quote.productId);
      setReviseQuoteItems([
        {
          productId: quote.productId || prod?.id || '',
          productName: quote.productName || prod?.name || 'Institutional Custom Batch',
          sku: quote.sku || prod?.sku || 'KM-INST-BATCH',
          hsn: prod?.hsn || '8471',
          quantity: quote.requestedQty || 5,
          unitPrice: quote.adminQuotation?.quotedUnitPrice || quote.targetUnitPrice || prod?.b2bWholesalePrice || 50000,
          discountPercent: 0,
        },
      ]);
    }
    setReviseShippingCharges(quote.shippingCharges !== undefined ? quote.shippingCharges : (quote.adminQuotation?.shippingCharges || 0));
    setRevisePaymentTerms(quote.paymentTerms || 'Prepaid');
    setReviseDeliveryTerms(quote.deliveryTerms || 'Ex-Warehouse Noida / Doorstep Delivery within 5-7 business days');
    setReviseValidUntil(quote.adminQuotation?.validUntil || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
    setReviseAdminNotes(quote.adminQuotation?.adminNotes || quote.notes || 'Revised commercial terms with 18% GST input tax credit.');
    setShowReviseQuoteModal(true);
  };

  const handleReviseQuoteProductChange = (index: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const updated = [...reviseQuoteItems];
    updated[index] = {
      ...updated[index],
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      hsn: prod.hsn || '8471',
      unitPrice: prod.b2bWholesalePrice,
    };
    setReviseQuoteItems(updated);
  };

  const handleAddReviseQuoteItem = () => {
    const firstP = products[0];
    setReviseQuoteItems([
      ...reviseQuoteItems,
      {
        productId: firstP?.id || '',
        productName: firstP?.name || 'Interactive Flat Panel 75 Inch 4K',
        sku: firstP?.sku || 'KM-IFP-75-PRO',
        hsn: firstP?.hsn || '8471',
        quantity: 1,
        unitPrice: firstP?.b2bWholesalePrice || 85000,
        discountPercent: 0,
      },
    ]);
  };

  const handleRemoveReviseQuoteItem = (index: number) => {
    if (reviseQuoteItems.length <= 1) {
      alert('At least one line item is required.');
      return;
    }
    setReviseQuoteItems(reviseQuoteItems.filter((_, i) => i !== index));
  };

  const handleSaveRevisedQuotation = () => {
    if (!activeQuoteForRevision) return;
    if (reviseQuoteItems.length === 0) {
      alert('At least one line item is required in the quotation.');
      return;
    }

    const processedItems: B2BQuotationItem[] = reviseQuoteItems.map((it) => {
      const disc = it.discountPercent || 0;
      const effRate = Math.round(it.unitPrice * (1 - disc / 100));
      const lineTaxable = effRate * it.quantity;
      const gstAmt = Math.round(lineTaxable * 0.18 * 100) / 100;
      return {
        productId: it.productId,
        productName: it.productName,
        sku: it.sku,
        hsn: it.hsn || '8471',
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        discountPercent: disc,
        gstRate: 18,
        taxableAmount: lineTaxable,
        taxableValue: lineTaxable,
        gstAmount: gstAmt,
        total: lineTaxable + gstAmt,
      };
    });

    storageService.reviseB2BQuotation(
      activeQuoteForRevision.id,
      {
        items: processedItems,
        shippingCharges: Number(reviseShippingCharges) || 0,
        paymentTerms: revisePaymentTerms,
        deliveryTerms: reviseDeliveryTerms,
        validUntil: reviseValidUntil,
        adminNotes: reviseAdminNotes,
      },
      currentAdminUser?.name || 'Super Admin'
    );

    setShowReviseQuoteModal(false);
    onRefresh();
    alert(`Revised Quotation ${activeQuoteForRevision.rfqNumber} sent to client successfully! Status updated to "Revised Quotation Sent".`);
  };

  // Super Admin Self Password Change State
  const [showChangeSuperAdminPasswordModal, setShowChangeSuperAdminPasswordModal] = useState(false);
  const [superAdminCurrentPassword, setSuperAdminCurrentPassword] = useState('');
  const [superAdminNewPassword, setSuperAdminNewPassword] = useState('');
  const [superAdminConfirmPassword, setSuperAdminConfirmPassword] = useState('');
  const [superAdminPassError, setSuperAdminPassError] = useState<string | null>(null);
  const [superAdminPassSuccess, setSuperAdminPassSuccess] = useState<string | null>(null);

  // User Credentials Hub State
  const [credFilter, setCredFilter] = useState<'all' | 'admin' | 'b2b' | 'b2c'>('all');
  const [credSearch, setCredSearch] = useState('');
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [credSuccessMsg, setCredSuccessMsg] = useState<string | null>(null);

  const selectableCredAdmins = (credFilter === 'all' || credFilter === 'admin')
    ? adminUsers.filter((u) => {
        if (u.role === 'super_admin' || u.id === 'adm_super_01' || u.userId === 'kogniti14') return false;
        if (!credSearch.trim()) return true;
        const q = credSearch.toLowerCase();
        return u.name.toLowerCase().includes(q) || u.userId.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      })
    : [];

  const selectableCredB2B = (credFilter === 'all' || credFilter === 'b2b')
    ? businesses.filter((b) => {
        if (!credSearch.trim()) return true;
        const q = credSearch.toLowerCase();
        return b.companyName.toLowerCase().includes(q) || b.businessEmail.toLowerCase().includes(q) || b.mobile.includes(q) || b.gstin.toLowerCase().includes(q);
      })
    : [];

  const selectableCredB2C = (credFilter === 'all' || credFilter === 'b2c')
    ? b2cUsers.filter((c) => {
        if (!credSearch.trim()) return true;
        const q = credSearch.toLowerCase();
        return c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || c.phone.includes(q);
      })
    : [];

  const allSelectableCreds = [
    ...selectableCredAdmins.map((u) => ({ id: u.id, type: 'admin' as const })),
    ...selectableCredB2B.map((b) => ({ id: b.id, type: 'b2b' as const })),
    ...selectableCredB2C.map((c) => ({ id: c.id, type: 'b2c' as const })),
  ];

  // Edit Credentials Modal State
  const [showEditCredModal, setShowEditCredModal] = useState(false);
  const [editingCredTarget, setEditingCredTarget] = useState<{
    type: 'admin' | 'b2b' | 'b2c';
    id: string;
    name: string;
    identifier: string;
    secondaryIdentifier: string;
    currentPassword?: string;
  } | null>(null);
  const [editCredForm, setEditCredForm] = useState({
    name: '',
    identifier: '',
    secondaryIdentifier: '',
    newPassword: '',
  });

  // OTP Reset Modal State
  const [showOtpResetModal, setShowOtpResetModal] = useState(false);
  const [otpResetTarget, setOtpResetTarget] = useState<{
    type: 'admin' | 'b2b' | 'b2c';
    id: string;
    name: string;
    identifier: string;
  } | null>(null);
  const [generatedOtpInfo, setGeneratedOtpInfo] = useState<{
    otp: string;
    expiresAt: string;
    targetIdentifier: string;
    message?: string;
  } | null>(null);
  const [isResendingAdminOtp, setIsResendingAdminOtp] = useState(false);
  const [otpResetForm, setOtpResetForm] = useState({
    inputOtp: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [otpResetMsg, setOtpResetMsg] = useState<{ success: boolean; text: string } | null>(null);

  const handleTogglePasswordReveal = (id: string) => {
    setRevealedPasswords((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyPassword = (id: string, pass: string) => {
    navigator.clipboard.writeText(pass);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleOpenEditCred = (
    type: 'admin' | 'b2b' | 'b2c',
    id: string,
    name: string,
    identifier: string,
    secondaryIdentifier: string,
    currentPassword?: string
  ) => {
    setEditingCredTarget({ type, id, name, identifier, secondaryIdentifier, currentPassword });
    setEditCredForm({
      name,
      identifier,
      secondaryIdentifier,
      newPassword: currentPassword || '',
    });
    setShowEditCredModal(true);
  };

  const handleSaveCredSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCredTarget) return;

    if (editingCredTarget.type === 'admin') {
      storageService.updateAdminCredentials(
        editingCredTarget.id,
        editCredForm.identifier,
        editCredForm.secondaryIdentifier,
        editCredForm.newPassword
      );
      setAdminUsers(storageService.getAdminUsers());
    } else if (editingCredTarget.type === 'b2c') {
      storageService.updateB2CCredentials(
        editingCredTarget.id,
        editCredForm.identifier,
        editCredForm.secondaryIdentifier,
        editCredForm.newPassword,
        editCredForm.name
      );
    } else if (editingCredTarget.type === 'b2b') {
      storageService.updateB2BCredentials(
        editingCredTarget.id,
        editCredForm.identifier,
        editCredForm.secondaryIdentifier,
        editCredForm.newPassword,
        editCredForm.name
      );
    }

    onRefresh();
    setShowEditCredModal(false);
    setCredSuccessMsg(`Credentials for "${editCredForm.name}" were successfully updated!`);
    setTimeout(() => setCredSuccessMsg(null), 5000);
  };

  const handleOpenOtpReset = async (
    type: 'admin' | 'b2b' | 'b2c',
    id: string,
    name: string,
    identifier: string
  ) => {
    setOtpResetTarget({ type, id, name, identifier });
    const otpRes = await storageService.generatePasswordResetOtp(identifier, type);
    setGeneratedOtpInfo(otpRes);
    setOtpResetForm({ inputOtp: '', newPassword: '', confirmPassword: '' });
    setOtpResetMsg(null);
    setShowOtpResetModal(true);
  };

  const handleResendAdminOtp = async () => {
    if (!otpResetTarget) return;
    setIsResendingAdminOtp(true);
    try {
      const otpRes = await storageService.generatePasswordResetOtp(
        otpResetTarget.identifier,
        otpResetTarget.type
      );
      setGeneratedOtpInfo(otpRes);
      setOtpResetMsg({
        success: true,
        text: `Fresh verification code dispatched to ${otpResetTarget.identifier}. Please check the inbox.`,
      });
    } catch {
      setOtpResetMsg({
        success: false,
        text: 'Failed to dispatch verification email. Please try again.',
      });
    } finally {
      setIsResendingAdminOtp(false);
    }
  };

  const handleExecuteOtpReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpResetTarget) return;
    if (!otpResetForm.newPassword || otpResetForm.newPassword.length < 6) {
      setOtpResetMsg({ success: false, text: 'Password must be at least 6 characters long.' });
      return;
    }
    if (otpResetForm.newPassword !== otpResetForm.confirmPassword) {
      setOtpResetMsg({ success: false, text: 'New passwords do not match.' });
      return;
    }

    const res = storageService.resetPasswordWithOtp(
      otpResetTarget.identifier,
      otpResetForm.inputOtp,
      otpResetForm.newPassword
    );

    if (res.success) {
      onRefresh();
      setAdminUsers(storageService.getAdminUsers());
      setOtpResetMsg({ success: true, text: res.message });
      setTimeout(() => {
        setShowOtpResetModal(false);
        setCredSuccessMsg(res.message);
        setTimeout(() => setCredSuccessMsg(null), 5000);
      }, 1500);
    } else {
      setOtpResetMsg({ success: false, text: res.message });
    }
  };

  const handleSuperAdminChangePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSuperAdminPassError(null);
    setSuperAdminPassSuccess(null);

    if (superAdminNewPassword.length < 6) {
      setSuperAdminPassError('New password must be at least 6 characters long.');
      return;
    }
    if (superAdminNewPassword !== superAdminConfirmPassword) {
      setSuperAdminPassError('Passwords do not match.');
      return;
    }

    const res = storageService.changeSuperAdminPassword(
      superAdminCurrentPassword,
      superAdminNewPassword
    );

    if (res.success) {
      setSuperAdminPassSuccess(res.message);
      setAdminUsers(storageService.getAdminUsers());
      onRefresh();
      setTimeout(() => {
        setShowChangeSuperAdminPasswordModal(false);
      }, 1800);
    } else {
      setSuperAdminPassError(res.message);
    }
  };

  // RFQ Response Modal
  const [activeRfqForQuote, setActiveRfqForQuote] = useState<B2BQuotation | null>(null);
  const [quotePrice, setQuotePrice] = useState<number>(0);
  const [quoteValidDate, setQuoteValidDate] = useState<string>('2026-10-15');
  const [quoteNotes, setQuoteNotes] = useState<string>('Standard commercial quotation with 18% GST and priority dispatch.');

  // Coupon Management State
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [couponFilter, setCouponFilter] = useState<'all' | 'active' | 'inactive' | 'expired'>('all');
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [couponDescriptionInput, setCouponDescriptionInput] = useState('');
  const [couponTypeInput, setCouponTypeInput] = useState<'percent' | 'flat'>('percent');
  const [couponValueInput, setCouponValueInput] = useState<number>(10);
  const [couponMinOrderInput, setCouponMinOrderInput] = useState<number>(500);
  const [couponMaxDiscountInput, setCouponMaxDiscountInput] = useState<string>('');
  const [couponStartDateInput, setCouponStartDateInput] = useState<string>('');
  const [couponExpiryDateInput, setCouponExpiryDateInput] = useState<string>('');
  const [couponUsageLimitInput, setCouponUsageLimitInput] = useState<string>('');
  const [couponIsActiveInput, setCouponIsActiveInput] = useState<boolean>(true);
  const [couponSuccessMsg, setCouponSuccessMsg] = useState<string | null>(null);

  // Separate B2C & B2B Order Management State
  const [b2cStatusFilter, setB2cStatusFilter] = useState<string>('all');
  const [b2cSearchQuery, setB2cSearchQuery] = useState('');

  const [b2bStatusFilter, setB2bStatusFilter] = useState<string>('all');
  const [b2bPaymentStatusFilter, setB2bPaymentStatusFilter] = useState<string>('all');
  const [b2bSourceFilter, setB2bSourceFilter] = useState<string>('all');
  const [b2bSearchQuery, setB2bSearchQuery] = useState('');
  const [selectedOrderForInspection, setSelectedOrderForInspection] = useState<
    { type: 'b2c'; order: B2COrder } | { type: 'b2b'; order: B2BOrder } | null
  >(null);
  const [orderRejectionModal, setOrderRejectionModal] = useState<
    { type: 'b2c' | 'b2b'; id: string; orderNumber: string } | null
  >(null);
  const [orderRejectionReason, setOrderRejectionReason] = useState('');
  const [orderSuccessMsg, setOrderSuccessMsg] = useState<string | null>(null);

  // Role-based permissions
  const canManageCoupons =
    isSuperAdmin ||
    currentAdminUser?.role === 'super_admin' ||
    currentAdminUser?.userId === 'kogniti14' ||
    Boolean(currentAdminUser?.permissions?.canManageCoupons);

  const canConfirmOrders =
    isSuperAdmin ||
    currentAdminUser?.role === 'super_admin' ||
    currentAdminUser?.userId === 'kogniti14' ||
    Boolean(currentAdminUser?.permissions?.canConfirmOrders) ||
    currentAdminUser?.role === 'operations_admin';

  const canRejectOrders =
    isSuperAdmin ||
    currentAdminUser?.role === 'super_admin' ||
    currentAdminUser?.userId === 'kogniti14' ||
    Boolean(currentAdminUser?.permissions?.canRejectOrders) ||
    currentAdminUser?.role === 'operations_admin';

  // Calculations for KPI cards
  const b2cRevenue = b2cOrders.reduce((sum, o) => sum + o.total, 0);
  const b2bRevenue = b2bOrders.reduce((sum, o) => sum + o.grandTotal, 0);
  const totalRevenue = b2cRevenue + b2bRevenue;
  const pendingApprovals = businesses.filter((b) => b.status === 'pending').length;
  const pendingRfqs = quotations.filter((q) => q.status === 'submitted').length;
  const pendingAdminRequests = adminUsers.filter((u) => u.status === 'pending').length;

  const handleApproveBusiness = (bizId: string) => {
    storageService.updateBusinessStatus(bizId, 'approved');
    onRefresh();
  };

  const handleRejectBusiness = (bizId: string) => {
    storageService.updateBusinessStatus(bizId, 'rejected', 'Verification failed: Incomplete documents');
    onRefresh();
  };

  const handleUpdateB2COrderStatus = async (orderId: string, newStatus: any) => {
    await storageService.updateB2COrderStatus(orderId, newStatus);
    onRefresh();
  };

  const handleUpdateB2BOrderStatus = async (orderId: string, newStatus: any) => {
    await storageService.updateB2BOrderStatus(orderId, newStatus);
    onRefresh();
  };

  const handleSubmitAdminQuote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRfqForQuote) return;

    const qty = activeRfqForQuote.requestedQty || (activeRfqForQuote.items ? activeRfqForQuote.items.reduce((acc, it) => acc + it.quantity, 0) : 1);
    const totalTaxable = quotePrice * qty;
    const gstAmount = Math.round(totalTaxable * 0.18 * 100) / 100;
    const grandTotal = totalTaxable + gstAmount;

    activeRfqForQuote.adminQuotation = {
      quotedUnitPrice: quotePrice,
      totalTaxable,
      gstAmount,
      shippingCharges: 0,
      grandTotal,
      validUntil: quoteValidDate,
      adminNotes: quoteNotes,
      quotedAt: new Date().toISOString(),
    };
    activeRfqForQuote.status = 'quoted';

    storageService.saveB2BQuotation(activeRfqForQuote);
    setActiveRfqForQuote(null);
    onRefresh();
    alert(`Commercial proposal published to client ${activeRfqForQuote.businessName}!`);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    await storageService.saveProduct(editingProduct);
    stageSection('products');
    setShowProductModal(false);
    setEditingProduct(null);
    onRefresh();
  };

  const handleDeleteProduct = async (id: string) => {
    if (confirm('Are you sure you want to remove this product from the catalog?')) {
      await storageService.deleteProduct(id);
      stageSection('products');
      onRefresh();
    }
  };

  const handleOpenCreateCoupon = () => {
    setEditingCoupon(null);
    setCouponCodeInput('');
    setCouponDescriptionInput('');
    setCouponTypeInput('percent');
    setCouponValueInput(10);
    setCouponMinOrderInput(500);
    setCouponMaxDiscountInput('');
    setCouponStartDateInput(new Date().toISOString().slice(0, 10));
    setCouponExpiryDateInput('');
    setCouponUsageLimitInput('');
    setCouponIsActiveInput(true);
    setShowCouponModal(true);
  };

  const handleOpenEditCoupon = (c: Coupon) => {
    setEditingCoupon(c);
    setCouponCodeInput(c.code);
    setCouponDescriptionInput(c.description || '');
    setCouponTypeInput(c.discountType);
    setCouponValueInput(c.value);
    setCouponMinOrderInput(c.minOrderValue);
    setCouponMaxDiscountInput(c.maxDiscountAmount ? String(c.maxDiscountAmount) : '');
    setCouponStartDateInput(c.startDate ? c.startDate.slice(0, 10) : '');
    setCouponExpiryDateInput(c.expiryDate ? c.expiryDate.slice(0, 10) : '');
    setCouponUsageLimitInput(c.usageLimit ? String(c.usageLimit) : '');
    setCouponIsActiveInput(c.isActive !== false);
    setShowCouponModal(true);
  };

  const handleSaveCouponSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCodeInput.trim()) return;

    const cleanCode = couponCodeInput.trim().toUpperCase();
    const couponData: Coupon = {
      id: editingCoupon?.id || `cpn_${Date.now()}`,
      code: cleanCode,
      description:
        couponDescriptionInput.trim() ||
        `${couponTypeInput === 'percent' ? `${couponValueInput}%` : `₹${couponValueInput}`} off on orders above ₹${couponMinOrderInput}`,
      discountType: couponTypeInput,
      value: Number(couponValueInput),
      minOrderValue: Number(couponMinOrderInput),
      maxDiscountAmount: couponMaxDiscountInput ? Number(couponMaxDiscountInput) : undefined,
      startDate: couponStartDateInput ? couponStartDateInput : undefined,
      expiryDate: couponExpiryDateInput ? couponExpiryDateInput : undefined,
      usageLimit: couponUsageLimitInput ? Number(couponUsageLimitInput) : undefined,
      usageCount: editingCoupon?.usageCount || 0,
      isActive: couponIsActiveInput,
      createdAt: editingCoupon?.createdAt || new Date().toISOString(),
      createdBy: currentAdminUser?.name || 'Super Admin',
    };

    await storageService.saveCoupon(couponData);
    stageSection('coupons');
    setShowCouponModal(false);
    onRefresh();
    setCouponSuccessMsg(`Coupon '${cleanCode}' ${editingCoupon ? 'updated' : 'created'} successfully!`);
    setTimeout(() => setCouponSuccessMsg(null), 3500);
  };

  const handleDeleteCoupon = async (idOrCode: string) => {
    if (confirm('Are you sure you want to permanently remove this coupon?')) {
      await storageService.deleteCoupon(idOrCode);
      stageSection('coupons');
      onRefresh();
      setCouponSuccessMsg('Coupon deleted successfully.');
      setTimeout(() => setCouponSuccessMsg(null), 3500);
    }
  };

  const handleToggleCoupon = async (idOrCode: string) => {
    await storageService.toggleCouponStatus(idOrCode);
    onRefresh();
  };

  const handleConfirmOrder = async (type: 'b2c' | 'b2b', id: string) => {
    const adminName = currentAdminUser?.name || 'Operations Lead';
    if (type === 'b2c') {
      const updated = await storageService.confirmB2COrder(id, adminName);
      if (selectedOrderForInspection && selectedOrderForInspection.order.id === id && updated) {
        setSelectedOrderForInspection({ type: 'b2c', order: updated });
      }
    } else {
      const updated = await storageService.confirmB2BOrder(id, adminName);
      if (selectedOrderForInspection && selectedOrderForInspection.order.id === id && updated) {
        setSelectedOrderForInspection({ type: 'b2b', order: updated });
      }
    }
    onRefresh();
    setOrderSuccessMsg('Order confirmed successfully! Customer portal status updated to "Order Confirmed".');
    setTimeout(() => setOrderSuccessMsg(null), 4000);
  };

  const handleOpenRejectOrderModal = (type: 'b2c' | 'b2b', id: string, orderNumber: string) => {
    setOrderRejectionModal({ type, id, orderNumber });
    setOrderRejectionReason('Verification criteria not met / Address unserviceable');
  };

  const handleConfirmOrderRejection = async () => {
    if (!orderRejectionModal) return;
    const adminName = currentAdminUser?.name || 'Operations Lead';
    if (orderRejectionModal.type === 'b2c') {
      const updated = await storageService.rejectB2COrder(orderRejectionModal.id, adminName, orderRejectionReason);
      if (selectedOrderForInspection && selectedOrderForInspection.order.id === orderRejectionModal.id && updated) {
        setSelectedOrderForInspection({ type: 'b2c', order: updated });
      }
    } else {
      const updated = await storageService.rejectB2BOrder(orderRejectionModal.id, adminName, orderRejectionReason);
      if (selectedOrderForInspection && selectedOrderForInspection.order.id === orderRejectionModal.id && updated) {
        setSelectedOrderForInspection({ type: 'b2b', order: updated });
      }
    }
    setOrderRejectionModal(null);
    setOrderRejectionReason('');
    onRefresh();
    setOrderSuccessMsg('Order rejected. Customer portal status updated to "Order Rejected".');
    setTimeout(() => setOrderSuccessMsg(null), 4000);
  };

  const handleToggleStaffPermission = (
    staffId: string,
    permKey: keyof AdminPermissions
  ) => {
    const staff = adminUsers.find((u) => u.id === staffId);
    if (!staff) return;
    const currentPerms: AdminPermissions = staff.permissions || {};
    staff.permissions = {
      ...currentPerms,
      [permKey]: !currentPerms[permKey],
    };
    storageService.saveAdminUser(staff);
    refreshAdminUsers();
  };

  // Separate Filtered B2C Retail Orders
  const filteredB2COrders = b2cOrders.filter((o) => {
    if (b2cStatusFilter !== 'all' && o.orderStatus !== b2cStatusFilter) return false;
    if (b2cSearchQuery.trim()) {
      const q = b2cSearchQuery.toLowerCase();
      const matchNum = o.orderNumber.toLowerCase().includes(q);
      const matchCust = o.customerName.toLowerCase().includes(q);
      const matchEmail = (o.customerEmail || '').toLowerCase().includes(q);
      const matchPhone = (o.customerPhone || o.shippingAddress?.phone || '').toLowerCase().includes(q);
      if (!matchNum && !matchCust && !matchEmail && !matchPhone) return false;
    }
    return true;
  });

  // Separate Filtered B2B Institutional Orders
  const filteredB2BOrders = b2bOrders.filter((o) => {
    if (b2bStatusFilter !== 'all' && o.orderStatus !== b2bStatusFilter) return false;
    if (b2bPaymentStatusFilter !== 'all' && o.paymentStatus !== b2bPaymentStatusFilter) return false;
    if (b2bSourceFilter !== 'all') {
      const src = o.source || 'web';
      if (src !== b2bSourceFilter) return false;
    }
    if (b2bSearchQuery.trim()) {
      const q = b2bSearchQuery.toLowerCase();
      const matchNum = o.orderNumber.toLowerCase().includes(q);
      const matchPo = (o.poNumber || '').toLowerCase().includes(q);
      const matchBiz = o.businessName.toLowerCase().includes(q);
      const matchGstin = (o.gstin || '').toLowerCase().includes(q);
      const matchPhone = (o.billingAddress?.phone || o.shippingAddress?.phone || '').toLowerCase().includes(q);
      if (!matchNum && !matchPo && !matchBiz && !matchGstin && !matchPhone) return false;
    }
    return true;
  });

  const filteredCoupons = coupons.filter((c) => {
    const isExpired = c.expiryDate ? new Date(c.expiryDate).getTime() < Date.now() : false;
    const isInactive = c.isActive === false;
    if (couponFilter === 'active') return !isInactive && !isExpired;
    if (couponFilter === 'inactive') return isInactive;
    if (couponFilter === 'expired') return isExpired;
    return true;
  });

  return (
    <div style={{ backgroundColor: '#F8FAFC', minHeight: '100vh', paddingBottom: '6rem' }}>
      {/* Admin Top Header */}
      <header
        style={{
          background: '#0F172A',
          color: '#FFFFFF',
          padding: '1rem 1.5rem',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
        }}
      >
        <div className="container flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              style={{
                height: '42px',
                borderRadius: '10px',
                background: '#FFFFFF',
                padding: '4px 8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
              }}
            >
              <img
                src="/logo.png"
                alt="Kogniti Minds"
                style={{ height: '34px', width: 'auto', objectFit: 'contain' }}
              />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.15rem' }}>
                Kogniti Minds Admin Control Center
              </div>
              <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>
                Enterprise ERP & Dual Commerce Orchestration
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hide-on-mobile">
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#FFFFFF' }}>
                {currentAdminUser?.name || 'Shaurya Kashyap'}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>
                User ID: <span style={{ color: '#C084FC', fontWeight: 600 }}>@{currentAdminUser?.userId || 'kogniti14'}</span> ({currentAdminUser?.department || 'Founder & CEO Kogniti Minds Private Limited'})
              </div>
            </div>

            <span
              className={`badge ${isSuperAdmin ? 'badge-purple' : 'badge-blue'}`}
              style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }}
            >
              {isSuperAdmin
                ? '👑 Super Admin'
                : currentAdminUser?.role === 'operations_admin'
                ? '📦 Operations Admin'
                : currentAdminUser?.role === 'catalog_manager'
                ? '🏷️ Catalog Manager'
                : 'Staff Admin'}
            </span>

            {isSuperAdmin && (
              <button
                onClick={() => setShowOndcNodeModal(true)}
                className="btn btn-sm"
                style={{
                  background: 'rgba(32, 196, 232, 0.15)',
                  color: '#20C4E8',
                  border: '1px solid rgba(32, 196, 232, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  borderRadius: '8px',
                  padding: '0.35rem 0.75rem',
                }}
                title="View Live ONDC Node Diagnostic Status"
              >
                🌐 ONDC Live Node Status
              </button>
            )}

            {isSuperAdmin && (
              <button
                onClick={() => {
                  setSuperAdminCurrentPassword('');
                  setSuperAdminNewPassword('');
                  setSuperAdminConfirmPassword('');
                  setSuperAdminPassError(null);
                  setSuperAdminPassSuccess(null);
                  setShowChangeSuperAdminPasswordModal(true);
                }}
                className="btn btn-sm"
                style={{
                  background: 'rgba(147, 51, 234, 0.25)',
                  color: '#E9D5FF',
                  border: '1px solid rgba(147, 51, 234, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <KeyRound size={14} /> Change My Password
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('live_traffic')}
              className="btn btn-sm"
              style={{
                background: 'rgba(16, 185, 129, 0.16)',
                color: '#6EE7B7',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontWeight: 700,
              }}
              title="Open Shopify-Style Live Website Traffic View"
            >
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '999px',
                  background: '#10B981',
                  display: 'inline-block',
                  boxShadow: '0 0 8px #10B981',
                }}
              />
              Live Traffic: {liveTrafficSnapshot?.visitorsRightNow ?? 0}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('maintenance')}
              className="btn btn-sm"
              style={{
                background: maintenanceConfig.enabled ? 'rgba(245, 158, 11, 0.25)' : 'rgba(16, 185, 129, 0.2)',
                color: maintenanceConfig.enabled ? '#FDE68A' : '#A7F3D0',
                border: `1px solid ${maintenanceConfig.enabled ? 'rgba(245, 158, 11, 0.45)' : 'rgba(16, 185, 129, 0.4)'}`,
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontWeight: 700,
              }}
              title="Toggle Website Under Maintenance Mode"
            >
              <Wrench size={14} />
              {maintenanceConfig.enabled ? 'Maintenance: ON' : 'Site Status: LIVE'}
            </button>

            <button
              onClick={onExitAdmin}
              className="btn btn-outline-darkbg btn-sm"
            >
              Exit to Store
            </button>

            <button
              onClick={() => {
                logout();
                onExitAdmin();
              }}
              className="btn btn-sm"
              style={{
                background: 'rgba(239, 68, 68, 0.2)',
                color: '#FCA5A5',
                border: '1px solid rgba(239, 68, 68, 0.3)',
              }}
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Sticky Global Publication Bar for Live Database & Website Sync */}
      <AdminPublishHeaderBar
        stagedSections={stagedSections}
        isPublishing={isPublishingAll}
        onFinalPublish={handleFinalPublishToLive}
        onDiscardStaged={handleDiscardStaged}
        onForceSyncAll={handleFinalPublishToLive}
      />

      {/* Main Admin Sub-Navigation with Responsive Horizontal Slider */}
      <div style={{ background: '#FFFFFF', borderBottom: '1px solid var(--border-color)', padding: '0.5rem 0' }}>
        <div className="container" style={{ position: 'relative' }}>
          <AdminNavSlider activeTab={activeTab}>
            <button
              onClick={() => setActiveTab('overview')}
              data-tab="overview"
              data-active={activeTab === 'overview'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'overview' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'overview' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'overview' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'overview' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <BarChart3 size={16} /> Overview
            </button>
            <button
              onClick={() => setActiveTab('live_traffic')}
              data-tab="live_traffic"
              data-active={activeTab === 'live_traffic'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'live_traffic' ? '#059669' : 'var(--slate-600)',
                borderBottom: activeTab === 'live_traffic' ? '2px solid #059669' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'live_traffic' ? 800 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'live_traffic' ? '#059669' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Activity size={16} style={{ color: '#059669' }} /> Live Traffic
              <span
                style={{
                  backgroundColor: '#DCFCE7',
                  color: '#15803D',
                  fontSize: '0.64rem',
                  fontWeight: 800,
                  padding: '0.12rem 0.45rem',
                  borderRadius: '999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                }}
              >
                <span style={{ width: '6px', height: '6px', borderRadius: '999px', background: '#16A34A', display: 'inline-block' }} />
                {liveTrafficSnapshot?.visitorsRightNow ?? 0} Live
              </span>
            </button>
            <button
              onClick={() => setActiveTab('products')}
              data-tab="products"
              data-active={activeTab === 'products'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'products' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'products' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'products' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'products' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Package size={16} /> Products ({products.length})
            </button>
            <button
              onClick={() => setActiveTab('ebooks')}
              data-tab="ebooks"
              data-active={activeTab === 'ebooks'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'ebooks' ? '#5B2C48' : 'var(--slate-600)',
                borderBottom: activeTab === 'ebooks' ? '2px solid #5B2C48' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'ebooks' ? 800 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'ebooks' ? '#5B2C48' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <BookMarked size={16} style={{ color: '#5B2C48' }} /> E-Books &amp; Digital
              <span
                style={{
                  backgroundColor: '#FAF5F8',
                  color: '#5B2C48',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                  border: '1px solid rgba(91,44,72,0.2)',
                }}
              >
                PDF Store
              </span>
            </button>
            <button
              onClick={() => setActiveTab('offline_stores')}
              data-tab="offline_stores"
              data-active={activeTab === 'offline_stores'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'offline_stores' ? '#0B2348' : 'var(--slate-600)',
                borderBottom: activeTab === 'offline_stores' ? '2px solid #0B2348' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'offline_stores' ? 800 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'offline_stores' ? '#0B2348' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Store size={16} style={{ color: '#0B2348' }} /> Offline Store ERP
              <span
                style={{
                  backgroundColor: '#E0F2FE',
                  color: '#0369A1',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                Multi-Tenant
              </span>
            </button>
            <button
              onClick={() => setActiveTab('categories')}
              data-tab="categories"
              data-active={activeTab === 'categories'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'categories' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'categories' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'categories' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'categories' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <FolderTree size={16} /> Categories ({categories.length})
            </button>
            <button
              onClick={() => setActiveTab('b2c_orders')}
              data-tab="b2c_orders"
              data-active={activeTab === 'b2c_orders'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'b2c_orders' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'b2c_orders' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'b2c_orders' ? 700 : 500,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'b2c_orders' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <ShoppingCart size={16} /> B2C Orders ({b2cOrders.length})
            </button>
            <button
              onClick={() => setActiveTab('b2b_orders')}
              data-tab="b2b_orders"
              data-active={activeTab === 'b2b_orders'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'b2b_orders' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'b2b_orders' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'b2b_orders' ? 700 : 500,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'b2b_orders' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Building2 size={16} /> B2B Orders ({b2bOrders.length})
            </button>
            <button
              onClick={() => setActiveTab('rfqs')}
              data-tab="rfqs"
              data-active={activeTab === 'rfqs'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'rfqs' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'rfqs' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'rfqs' ? 700 : 500,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'rfqs' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <FileText size={16} /> Quotations ({quotations.length}) {pendingRfqs > 0 && <span className="badge badge-blue" style={{ fontSize: '0.65rem' }}>{pendingRfqs}</span>}
            </button>
            <button
              onClick={() => setActiveTab('verification')}
              data-tab="verification"
              data-active={activeTab === 'verification'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'verification' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'verification' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'verification' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'verification' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <ShieldCheck size={16} /> B2B Verification {pendingApprovals > 0 && <span className="badge badge-amber" style={{ fontSize: '0.65rem' }}>{pendingApprovals}</span>}
            </button>
            <button
              onClick={() => setActiveTab('coupons')}
              data-tab="coupons"
              data-active={activeTab === 'coupons'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'coupons' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'coupons' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'coupons' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'coupons' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Tag size={16} /> Coupons & Marketing
            </button>
            <button
              onClick={() => setActiveTab('approvals')}
              data-tab="approvals"
              data-active={activeTab === 'approvals'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'approvals' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'approvals' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'approvals' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'approvals' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <ShieldCheck size={16} /> Staff & Approvals {pendingAdminRequests > 0 && <span className="badge badge-amber" style={{ fontSize: '0.65rem' }}>{pendingAdminRequests}</span>}
            </button>
            <button
              onClick={() => setActiveTab('cancellations')}
              data-tab="cancellations"
              data-active={activeTab === 'cancellations'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'cancellations' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'cancellations' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'cancellations' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'cancellations' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <RotateCcw size={16} /> Cancellation Requests{' '}
              {storageService.getCancellationRequests().filter((r) => r.status === 'pending_admin_approval' || r.status === 'pending_super_admin_approval').length > 0 && (
                <span className="badge badge-amber" style={{ fontSize: '0.65rem' }}>
                  {storageService.getCancellationRequests().filter((r) => r.status === 'pending_admin_approval' || r.status === 'pending_super_admin_approval').length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('credentials')}
              data-tab="credentials"
              data-active={activeTab === 'credentials'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'credentials' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'credentials' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'credentials' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'credentials' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <KeyRound size={16} /> User Credentials ({adminUsers.length + businesses.length + b2cUsers.length})
              {isSuperAdmin && <span className="badge badge-purple" style={{ fontSize: '0.65rem' }}>👑 Master Rights</span>}
            </button>
            <button
              onClick={() => setActiveTab('media')}
              data-tab="media"
              data-active={activeTab === 'media'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'media' ? 'var(--primary)' : 'var(--slate-600)',
                borderBottom: activeTab === 'media' ? '2px solid var(--primary)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'media' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'media' ? 'var(--primary)' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <ImageIcon size={16} /> Storefront Banners & Media
            </button>
            <button
              onClick={() => setActiveTab('gallery')}
              data-tab="gallery"
              data-active={activeTab === 'gallery'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'gallery' ? '#10B981' : 'var(--slate-600)',
                borderBottom: activeTab === 'gallery' ? '2px solid #10B981' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'gallery' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'gallery' ? '#10B981' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Sparkles size={16} style={{ color: '#10B981' }} /> Image Gallery & Stories
              <span
                style={{
                  backgroundColor: '#DCFCE7',
                  color: '#15803D',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                CMS
              </span>
            </button>
            <button
              onClick={() => setActiveTab('gallery_categories')}
              data-tab="gallery_categories"
              data-active={activeTab === 'gallery_categories'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'gallery_categories' ? '#10B981' : 'var(--slate-600)',
                borderBottom: activeTab === 'gallery_categories' ? '2px solid #10B981' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'gallery_categories' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'gallery_categories' ? '#10B981' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <FolderTree size={16} style={{ color: '#10B981' }} /> Story Categories
              <span
                style={{
                  backgroundColor: '#DCFCE7',
                  color: '#15803D',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                {isSuperAdmin ? '👑 Super Admin' : 'Admin'}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('certifications')}
              data-tab="certifications"
              data-active={activeTab === 'certifications'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'certifications' ? '#0D9488' : 'var(--slate-600)',
                borderBottom: activeTab === 'certifications' ? '2px solid #0D9488' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'certifications' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'certifications' ? '#0D9488' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Award size={16} style={{ color: '#0D9488' }} /> Official Certifications
              <span
                style={{
                  backgroundColor: '#CCFBF1',
                  color: '#0F766E',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                CMS
              </span>
            </button>
            <button
              onClick={() => setActiveTab('cert_categories')}
              data-tab="cert_categories"
              data-active={activeTab === 'cert_categories'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'cert_categories' ? '#0D9488' : 'var(--slate-600)',
                borderBottom: activeTab === 'cert_categories' ? '2px solid #0D9488' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'cert_categories' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'cert_categories' ? '#0D9488' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Layers size={16} style={{ color: '#0D9488' }} /> Cert Categories
              <span
                style={{
                  backgroundColor: '#CCFBF1',
                  color: '#0F766E',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                {isSuperAdmin ? '👑 Super Admin' : 'Admin'}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('testimonials')}
              data-tab="testimonials"
              data-active={activeTab === 'testimonials'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'testimonials' ? '#D97706' : 'var(--slate-600)',
                borderBottom: activeTab === 'testimonials' ? '2px solid #D97706' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'testimonials' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'testimonials' ? '#D97706' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <MessageSquare size={16} style={{ color: '#D97706' }} /> Client Testimonials
              <span
                style={{
                  backgroundColor: '#FEF3C7',
                  color: '#92400E',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                Carousel
              </span>
            </button>
            <button
              onClick={() => setActiveTab('razorpay')}
              data-tab="razorpay"
              data-active={activeTab === 'razorpay'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'razorpay' ? '#0284C7' : 'var(--slate-600)',
                borderBottom: activeTab === 'razorpay' ? '2px solid #0284C7' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'razorpay' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'razorpay' ? '#0284C7' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <CreditCard size={16} /> Razorpay Gateway ({razorpayTransactions.length})
              <span
                style={{
                  backgroundColor: razorpayConfig.mode === 'live' ? '#DCFCE7' : '#FEF3C7',
                  color: razorpayConfig.mode === 'live' ? '#15803D' : '#B45309',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                {razorpayConfig.mode}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('policies')}
              data-tab="policies"
              data-active={activeTab === 'policies'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'policies' ? '#059669' : 'var(--slate-600)',
                borderBottom: activeTab === 'policies' ? '2px solid #059669' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'policies' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'policies' ? '#059669' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <FileText size={16} /> Legal Policies & Notifications
              <span
                style={{
                  backgroundColor: '#ECFDF5',
                  color: '#065F46',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                Statutory
              </span>
            </button>
            {isSuperAdmin && (
              <button
                onClick={() => setActiveTab('ondc')}
                data-tab="ondc"
                data-active={activeTab === 'ondc'}
                className="admin-nav-item"
                style={{
                  padding: '0.5rem 0.2rem',
                  color: activeTab === 'ondc' ? '#2563EB' : 'var(--slate-600)',
                  borderBottom: activeTab === 'ondc' ? '2px solid #2563EB' : '2px solid transparent',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '0.9rem',
                  fontWeight: activeTab === 'ondc' ? 700 : 600,
                  background: 'transparent',
                  border: 'none',
                  borderBottomStyle: 'solid',
                  borderBottomWidth: '2px',
                  borderBottomColor: activeTab === 'ondc' ? '#2563EB' : 'transparent',
                  cursor: 'pointer',
                }}
              >
                <Globe size={16} style={{ color: '#2563EB' }} /> ONDC Console
                <span
                  style={{
                    backgroundColor: '#DBEAFE',
                    color: '#1E40AF',
                    fontSize: '0.62rem',
                    fontWeight: 800,
                    padding: '0.1rem 0.4rem',
                    borderRadius: '4px',
                    textTransform: 'uppercase',
                  }}
                >
                  ONDC:RETeB2B
                </span>
              </button>
            )}
            <button
              onClick={() => setActiveTab('company_master')}
              data-tab="company_master"
              data-active={activeTab === 'company_master'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'company_master' ? '#0F172A' : 'var(--slate-600)',
                borderBottom: activeTab === 'company_master' ? '2px solid #0F172A' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'company_master' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'company_master' ? '#0F172A' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Building2 size={16} style={{ color: '#0F172A' }} /> Company Master
              <span
                style={{
                  backgroundColor: '#ECFDF5',
                  color: '#065F46',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                Statutory
              </span>
            </button>
            <button
              onClick={() => setActiveTab('support_tickets')}
              data-tab="support_tickets"
              data-active={activeTab === 'support_tickets'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'support_tickets' ? '#0284C7' : 'var(--slate-600)',
                borderBottom: activeTab === 'support_tickets' ? '2px solid #0284C7' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'support_tickets' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'support_tickets' ? '#0284C7' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <MessageSquare size={16} /> Support Tickets
              <span
                style={{
                  backgroundColor: openTicketsCount > 0 ? '#FEF3C7' : '#E0F2FE',
                  color: openTicketsCount > 0 ? '#B45309' : '#0369A1',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                {openTicketsCount > 0 ? `${openTicketsCount} Open` : 'Helpdesk'}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('order_alerts')}
              data-tab="order_alerts"
              data-active={activeTab === 'order_alerts'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'order_alerts' ? '#059669' : 'var(--slate-600)',
                borderBottom: activeTab === 'order_alerts' ? '2px solid #059669' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'order_alerts' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'order_alerts' ? '#059669' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Mail size={16} /> Order Alerts
              <span
                style={{
                  backgroundColor: '#DCFCE7',
                  color: '#15803D',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                Email &amp; WA
              </span>
            </button>
            <button
              onClick={() => setActiveTab('shipmozo')}
              data-tab="shipmozo"
              data-active={activeTab === 'shipmozo'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'shipmozo' ? '#0284C7' : 'var(--slate-600)',
                borderBottom: activeTab === 'shipmozo' ? '2px solid #0284C7' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'shipmozo' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'shipmozo' ? '#0284C7' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Truck size={16} /> Shipmozo Logistics
              <span
                style={{
                  backgroundColor: '#E0F2FE',
                  color: '#0369A1',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                Live API
              </span>
            </button>
            <button
              onClick={() => setActiveTab('maintenance')}
              data-tab="maintenance"
              data-active={activeTab === 'maintenance'}
              className="admin-nav-item"
              style={{
                padding: '0.5rem 0.2rem',
                color: activeTab === 'maintenance' ? '#B45309' : 'var(--slate-600)',
                borderBottom: activeTab === 'maintenance' ? '2px solid #B45309' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.9rem',
                fontWeight: activeTab === 'maintenance' ? 700 : 600,
                background: 'transparent',
                border: 'none',
                borderBottomStyle: 'solid',
                borderBottomWidth: '2px',
                borderBottomColor: activeTab === 'maintenance' ? '#B45309' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <Wrench size={16} style={{ color: maintenanceConfig.enabled ? '#D97706' : '#475569' }} />
              Maintenance Mode
              <span
                style={{
                  backgroundColor: maintenanceConfig.enabled ? '#FEF3C7' : '#ECFDF5',
                  color: maintenanceConfig.enabled ? '#92400E' : '#065F46',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                {maintenanceConfig.enabled ? 'ON' : 'LIVE'}
              </span>
            </button>
          </AdminNavSlider>
        </div>
      </div>

      {/* Main Admin Content Container */}
      <div className="container" style={{ padding: '2.5rem 1.25rem' }}>
        {/* Banner Alert if any action was performed */}
        {adminSuccessMsg && (
          <div
            style={{
              padding: '1rem 1.25rem',
              background: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid #10B981',
              borderRadius: '10px',
              color: '#065F46',
              marginBottom: '1.5rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              fontWeight: 600,
              fontSize: '0.9rem',
            }}
          >
            <CheckCircle2 size={18} className="text-emerald-600" />
            {adminSuccessMsg}
          </div>
        )}

        {/* Live Website Traffic (Admin-Only Shopify-Style Live View) */}
        {activeTab === 'live_traffic' && (
          <LiveTrafficPanel
            snapshot={liveTrafficSnapshot}
            loading={liveTrafficLoading}
            error={liveTrafficError}
            autoRefresh={liveTrafficAutoRefresh}
            onToggleAutoRefresh={() => setLiveTrafficAutoRefresh((v) => !v)}
            onRefreshNow={() => fetchLiveTrafficSnapshot(true)}
          />
        )}

        {/* E-Books & Digital Publications Tab */}
        {activeTab === 'ebooks' && <EbookManagement />}

        {/* Multi-Store Offline Store Management & Business ERP Control Panel */}
        {activeTab === 'offline_stores' && <ErpManagement />}

        {/* Customer Support Tickets & Complaints Desk */}
        {activeTab === 'support_tickets' && (
          <SupportTicketManagement
            currentAdminName={currentAdminUser?.name || currentAdminUser?.userId || 'Admin Support Desk'}
          />
        )}

        {/* Real-Time Order & E-Book Sale Alerts (Email + WhatsApp) */}
        {activeTab === 'order_alerts' && (
          <OrderAlertSettingsPanel
            currentAdminName={currentAdminUser?.name || currentAdminUser?.userId || 'Admin'}
          />
        )}

        {/* Shipmozo Logistics & Tracking Center */}
        {activeTab === 'shipmozo' && (
          <ShipmozoSettingsPanel
            currentAdminName={currentAdminUser?.name || currentAdminUser?.userId || 'Admin'}
          />
        )}

        {/* Website Maintenance Mode Tab */}
        {activeTab === 'maintenance' && (
          <div style={{ maxWidth: '780px' }}>
            <div
              className="card"
              style={{
                padding: '1.75rem',
                background: '#FFFFFF',
                borderRadius: '16px',
                border: `2px solid ${maintenanceConfig.enabled ? '#F59E0B' : '#E2E8F0'}`,
              }}
            >
              <div className="flex items-center justify-between flex-wrap gap-3" style={{ marginBottom: '1.25rem' }}>
                <div className="flex items-center gap-3">
                  <div
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '12px',
                      background: maintenanceConfig.enabled ? '#FEF3C7' : '#DCFCE7',
                      color: maintenanceConfig.enabled ? '#B45309' : '#15803D',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Wrench size={24} />
                  </div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#0F172A' }}>
                      Website Maintenance Mode Control
                    </h2>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: '#64748B' }}>
                      Instantly lock the public storefront during maintenance so only Admin Login remains accessible across all devices.
                    </p>
                  </div>
                </div>

                <span
                  className="badge"
                  style={{
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    padding: '0.35rem 0.85rem',
                    background: maintenanceConfig.enabled ? '#FEF3C7' : '#DCFCE7',
                    color: maintenanceConfig.enabled ? '#92400E' : '#166534',
                    border: `1px solid ${maintenanceConfig.enabled ? '#FCD34D' : '#86EFAC'}`,
                  }}
                >
                  {maintenanceConfig.enabled ? 'MAINTENANCE ON (LOCKED)' : 'SITE IS LIVE'}
                </span>
              </div>

              <div
                style={{
                  background: maintenanceConfig.enabled ? '#FFFBEB' : '#F8FAFC',
                  border: `1px solid ${maintenanceConfig.enabled ? '#FDE68A' : '#E2E8F0'}`,
                  borderRadius: '12px',
                  padding: '1rem 1.25rem',
                  marginBottom: '1.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '1rem',
                }}
              >
                <div style={{ fontSize: '0.85rem', color: '#334155', maxWidth: '470px', lineHeight: 1.5 }}>
                  {maintenanceConfig.enabled ? (
                    <>
                      <strong>Under Maintenance Active:</strong> Public visitors see the Maintenance screen. Customer Login, Sign Up, B2B Login, E-Books, and Checkout are disabled. Only existing Admin Login works.
                    </>
                  ) : (
                    <>
                      <strong>Normal Operation:</strong> Customers, businesses, and E-Book buyers can browse and log in normally. Click the button to switch on Maintenance Mode immediately.
                    </>
                  )}
                </div>

                <button
                  type="button"
                  disabled={maintenanceBusy}
                  onClick={() => handleToggleMaintenanceMode(!maintenanceConfig.enabled)}
                  className="btn"
                  style={{
                    background: maintenanceConfig.enabled ? '#16A34A' : '#D97706',
                    color: '#FFFFFF',
                    border: 'none',
                    fontWeight: 800,
                    padding: '0.7rem 1.35rem',
                    borderRadius: '10px',
                  }}
                >
                  {maintenanceBusy
                    ? 'Updating Live Status...'
                    : maintenanceConfig.enabled
                    ? 'Turn OFF Maintenance Mode (Go Live)'
                    : 'Turn ON Maintenance Mode'}
                </button>
              </div>

              <form onSubmit={handleSaveMaintenanceSettings}>
                <div className="form-group" style={{ marginBottom: '1rem' }}>
                  <label className="form-label">Maintenance Screen Heading</label>
                  <input
                    type="text"
                    className="form-input"
                    value={maintenanceConfig.title}
                    onChange={(e) => setMaintenanceConfig({ ...maintenanceConfig, title: e.target.value })}
                    placeholder="Website is Under Maintenance"
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '1rem' }}>
                  <label className="form-label">Message Displayed to Visitors</label>
                  <textarea
                    className="form-input"
                    rows={3}
                    value={maintenanceConfig.message}
                    onChange={(e) => setMaintenanceConfig({ ...maintenanceConfig, message: e.target.value })}
                    placeholder="We are currently performing scheduled upgrades and improvements..."
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                  <label className="form-label">Estimated Resume Time (Optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    value={maintenanceConfig.estimatedReturn || ''}
                    onChange={(e) => setMaintenanceConfig({ ...maintenanceConfig, estimatedReturn: e.target.value })}
                    placeholder="e.g. Today at 2:00 PM IST"
                  />
                </div>

                <div className="flex items-center justify-between flex-wrap gap-3">
                  <span style={{ fontSize: '0.76rem', color: '#64748B' }}>
                    {maintenanceConfig.updatedAt
                      ? `Last updated: ${new Date(maintenanceConfig.updatedAt).toLocaleString('en-IN')} (${maintenanceConfig.updatedBy || 'Admin'})`
                      : 'Changes sync immediately to live Hostinger & Firebase.'}
                  </span>
                  <button
                    type="submit"
                    disabled={maintenanceBusy}
                    className="btn btn-primary"
                    style={{ fontWeight: 700, padding: '0.65rem 1.4rem', borderRadius: '9px' }}
                  >
                    {maintenanceBusy ? 'Saving...' : 'Save Notice & Sync Live'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 1. Overview Tab */}
        {activeTab === 'overview' && (
          <div>
            {/* Quick Maintenance Mode Control Card */}
            <div
              className="card"
              style={{
                padding: '1.25rem 1.5rem',
                marginBottom: '1.75rem',
                background: maintenanceConfig.enabled ? '#FFFBEB' : '#F8FAFC',
                border: `1.5px solid ${maintenanceConfig.enabled ? '#F59E0B' : '#E2E8F0'}`,
                borderRadius: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '12px',
                    background: maintenanceConfig.enabled ? '#FEF3C7' : '#DCFCE7',
                    color: maintenanceConfig.enabled ? '#B45309' : '#15803D',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Wrench size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.98rem', fontWeight: 800, color: '#0F172A' }}>
                    Website Status:{' '}
                    <span style={{ color: maintenanceConfig.enabled ? '#B45309' : '#15803D' }}>
                      {maintenanceConfig.enabled ? 'UNDER MAINTENANCE (Admin Only)' : 'LIVE (Open to Public)'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '0.15rem' }}>
                    {maintenanceConfig.enabled
                      ? 'Public website, customer login & B2B login are paused. Only existing Admin Login is enabled.'
                      : 'All visitors can browse & log in. Turn ON Maintenance Mode while updating the website.'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={maintenanceBusy}
                  onClick={() => handleToggleMaintenanceMode(!maintenanceConfig.enabled)}
                  className="btn btn-sm"
                  style={{
                    background: maintenanceConfig.enabled ? '#16A34A' : '#D97706',
                    color: '#FFFFFF',
                    border: 'none',
                    fontWeight: 800,
                    padding: '0.55rem 1.15rem',
                    borderRadius: '8px',
                  }}
                >
                  {maintenanceBusy
                    ? 'Syncing...'
                    : maintenanceConfig.enabled
                    ? 'Turn OFF Maintenance (Go Live)'
                    : 'Turn ON Maintenance Mode'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('maintenance')}
                  className="btn btn-outline btn-sm"
                  style={{ borderRadius: '8px', fontWeight: 700 }}
                >
                  Customize Notice
                </button>
              </div>
            </div>

            {/* Shopify-Style Live Website Traffic Summary Card (Admin Only) */}
            <div
              className="card"
              style={{
                padding: '1.25rem 1.5rem',
                marginBottom: '1.75rem',
                background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
                border: '1px solid #334155',
                borderRadius: '14px',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '12px',
                    background: 'rgba(16, 185, 129, 0.16)',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    color: '#34D399',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Activity size={24} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap" style={{ fontSize: '1rem', fontWeight: 800 }}>
                    <span>Live Visitors Right Now:</span>
                    <span style={{ fontSize: '1.35rem', color: '#34D399' }}>
                      {liveTrafficSnapshot?.visitorsRightNow ?? 0}
                    </span>
                    <span
                      style={{
                        background: 'rgba(16, 185, 129, 0.2)',
                        color: '#6EE7B7',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.15rem 0.5rem',
                        borderRadius: '999px',
                      }}
                    >
                      ● {liveTrafficSnapshot?.activeLast60s ?? 0} active in last 60s
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#CBD5E1', marginTop: '0.2rem' }}>
                    Carts: <strong>{liveTrafficSnapshot?.activeCarts ?? 0}</strong> · In Checkout:{' '}
                    <strong>{liveTrafficSnapshot?.activeCheckouts ?? 0}</strong> · Views Today:{' '}
                    <strong>{liveTrafficSnapshot?.todayPageViews ?? 0}</strong> · Unique Today:{' '}
                    <strong>{liveTrafficSnapshot?.todayUniqueVisitors ?? 0}</strong>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('live_traffic')}
                className="btn btn-sm"
                style={{
                  background: '#10B981',
                  color: '#062E22',
                  border: 'none',
                  fontWeight: 800,
                  padding: '0.6rem 1.2rem',
                  borderRadius: '9px',
                }}
              >
                Open Live View →
              </button>
            </div>

            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem', marginBottom: '2.5rem' }}>
              <div className="card" style={{ padding: '1.5rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)', fontWeight: 600 }}>Total Platform Revenue</div>
                <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--slate-900)', margin: '0.3rem 0' }}>
                  ₹{totalRevenue.toLocaleString('en-IN')}
                </div>
                <div className="flex items-center gap-1 text-emerald-600 font-semibold" style={{ fontSize: '0.78rem' }}>
                  <TrendingUp size={14} /> +28.4% month-over-month
                </div>
              </div>

              <div className="card" style={{ padding: '1.5rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)', fontWeight: 600 }}>B2B Enterprise Volume</div>
                <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--primary)', margin: '0.3rem 0' }}>
                  ₹{b2bRevenue.toLocaleString('en-IN')}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                  {Math.round((b2bRevenue / (totalRevenue || 1)) * 100)}% of total turnover
                </div>
              </div>

              <div className="card" style={{ padding: '1.5rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)', fontWeight: 600 }}>B2C Consumer Volume</div>
                <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#10B981', margin: '0.3rem 0' }}>
                  ₹{b2cRevenue.toLocaleString('en-IN')}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                  {b2cOrders.length} Individual transactions
                </div>
              </div>

              <div className="card" style={{ padding: '1.5rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)', fontWeight: 600 }}>Pending Action Items</div>
                <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#D97706', margin: '0.3rem 0' }}>
                  {pendingApprovals + pendingRfqs + pendingAdminRequests}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                  {pendingAdminRequests} Staff, {pendingApprovals} B2B, {pendingRfqs} RFQs
                </div>
              </div>
            </div>

            {/* Quick Actions Grid */}
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
              {/* Recent B2C Orders */}
              <div className="card" style={{ padding: '1.5rem', background: '#FFFFFF' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem' }}>
                  Recent Consumer (B2C) Orders
                </h3>
                <div className="flex flex-col gap-3">
                  {b2cOrders.slice(0, 3).map((o) => (
                    <div key={o.id} className="flex justify-between items-center" style={{ padding: '0.75rem', background: 'var(--slate-50)', borderRadius: '8px' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{o.orderNumber}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)' }}>{o.customerName} • {o.items.length} items</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>₹{o.total.toLocaleString('en-IN')}</div>
                        <span className="badge badge-blue" style={{ fontSize: '0.65rem' }}>{o.orderStatus}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent B2B Orders */}
              <div className="card" style={{ padding: '1.5rem', background: '#FFFFFF' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem' }}>
                  Recent Institutional (B2B) Orders
                </h3>
                <div className="flex flex-col gap-3">
                  {b2bOrders.slice(0, 3).map((o) => (
                    <div key={o.id} className="flex justify-between items-center" style={{ padding: '0.75rem', background: 'var(--slate-50)', borderRadius: '8px' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{o.orderNumber} ({o.poNumber})</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)' }}>{o.businessName}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--primary)' }}>₹{o.grandTotal.toLocaleString('en-IN')}</div>
                        <span className="badge badge-amber" style={{ fontSize: '0.65rem' }}>{o.paymentTerms}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. Products Tab */}
        {activeTab === 'products' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="products"
              sectionTitle="Products Catalog"
              subtitle="Configure eco-friendly paper items, pricing tiers, B2B wholesale slabs, and real-time inventory"
              isStaged={stagedSections.has('products')}
              itemCount={products.length}
              onSaveSection={handleSaveProductsSection}
              feedbackMessage={sectionSaveFeedback['products']}
              primaryAction={
                <button
                  onClick={() => {
                    setEditingProduct({
                      id: `km-new-${Date.now()}`,
                      name: '',
                      tagline: '',
                      sku: 'KM-PAP-',
                      hsn: '48025610',
                      category: categories[0]?.name || 'Sustainable & Agri-Waste-Based Paper',
                      b2cMrp: 499,
                      b2cPrice: 349,
                      b2bWholesalePrice: 240,
                      b2bMoq: 10,
                      b2bDiscountSlabs: [{ minQty: 10, maxQty: 49, discountPercent: 0, label: 'Base' }],
                      gstRate: 18,
                      stock: 2400,
                      stockQuantity: 2400,
                      stockStatus: 'in_stock',
                      stockStatusMode: 'manual',
                      lowStockThreshold: 50,
                      rating: 4.8,
                      reviewCount: 1,
                      images: ['https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=800&q=80'],
                      shortDescription: '',
                      description: '',
                      specifications: {},
                      features: [],
                      dimensions: '',
                      weight: '',
                      warranty: '2 Years Manufacturer Warranty',
                      leadTimeDays: 3,
                    });
                    setShowProductModal(true);
                  }}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <Plus size={15} /> Add New Product
                </button>
              }
            />

            {bulkFeedbackMsg && (
              <div
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  color: '#065F46',
                  padding: '0.75rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '1.25rem',
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <CheckCircle2 size={16} />
                <span>{bulkFeedbackMsg}</span>
              </div>
            )}

            <div className="card table-responsive-wrapper" style={{ padding: 0, overflowX: 'auto', background: '#FFFFFF' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', minWidth: '700px' }}>
                <thead>
                  <tr style={{ background: 'var(--slate-50)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                    <th style={{ padding: '0.75rem 0.6rem', width: '44px', textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                        checked={products.length > 0 && selectedProductIds.length === products.length}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedProductIds(products.map((p) => p.id));
                          } else {
                            setSelectedProductIds([]);
                          }
                        }}
                        title="Select All Products"
                      />
                    </th>
                    <th style={{ padding: '0.75rem 1rem' }}>Product</th>
                    <th style={{ padding: '0.75rem 1rem' }}>Category</th>
                    <th style={{ padding: '0.75rem 1rem' }}>B2C Price</th>
                    <th style={{ padding: '0.75rem 1rem' }}>B2B Wholesale</th>
                    <th style={{ padding: '0.75rem 1rem' }}>MOQ</th>
                    <th style={{ padding: '0.75rem 1rem' }}>Stock</th>
                    <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr
                      key={p.id}
                      style={{
                        borderBottom: '1px solid var(--border-color)',
                        backgroundColor: selectedProductIds.includes(p.id) ? 'rgba(147, 51, 234, 0.04)' : undefined,
                      }}
                    >
                      <td style={{ padding: '0.75rem 0.6rem', width: '44px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                          checked={selectedProductIds.includes(p.id)}
                          onChange={() => {
                            setSelectedProductIds((prev) =>
                              prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                            );
                          }}
                        />
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <div className="flex items-center gap-3">
                          <img src={p.images[0]} alt="" style={{ width: '40px', height: '40px', borderRadius: '6px', objectFit: 'cover' }} />
                          <div>
                            <strong style={{ color: 'var(--slate-900)' }}>{p.name}</strong>
                            <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)' }}>SKU: {p.sku} | HSN: {p.hsn}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }}>{p.category}</td>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>₹{p.b2cPrice.toLocaleString('en-IN')}</td>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: 'var(--primary)' }}>₹{p.b2bWholesalePrice.toLocaleString('en-IN')}</td>
                      <td style={{ padding: '0.75rem 1rem' }}>{p.b2bMoq} Units</td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          <span
                            className={`badge ${
                              (p.stockStatus || 'in_stock') === 'in_stock'
                                ? 'badge-green'
                                : (p.stockStatus || 'in_stock') === 'limited_stock'
                                ? 'badge-amber'
                                : 'badge-red'
                            }`}
                            style={{ fontWeight: 700, fontSize: '0.75rem', whiteSpace: 'nowrap' }}
                          >
                            {(p.stockStatus || 'in_stock') === 'in_stock'
                              ? `In Stock (${p.stock} units ready)`
                              : (p.stockStatus || 'in_stock') === 'limited_stock'
                              ? `Limited Stock (${p.stock} units)`
                              : `Out of Stock (${p.stock} units)`}
                          </span>
                          <span style={{ fontSize: '0.68rem', color: 'var(--slate-500)' }}>
                            Mode: {(p.stockStatusMode || 'manual').toUpperCase()}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => {
                              setEditingProduct(p);
                              setShowProductModal(true);
                            }}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '0.3rem 0.6rem' }}
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(p.id)}
                            className="btn btn-outline btn-sm"
                            style={{ padding: '0.3rem 0.6rem', color: 'var(--rose-600)' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <BulkActionBar
              selectedCount={selectedProductIds.length}
              totalCount={products.length}
              itemLabel="products"
              onSelectAll={() => setSelectedProductIds(products.map((p) => p.id))}
              onDeselectAll={() => setSelectedProductIds([])}
              onConfirmDelete={handleBulkDeleteProducts}
              isDeleting={isBulkDeleting}
            />
          </div>
        )}

        {/* 2b. Categories Tab */}
        {activeTab === 'categories' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="categories"
              sectionTitle="Categories & Taxonomy"
              subtitle="Organize store catalog hierarchy, banner images, and dynamic storefront filters"
              isStaged={stagedSections.has('categories')}
              itemCount={categories.length}
              onSaveSection={handleSaveCategoriesSection}
              feedbackMessage={sectionSaveFeedback['categories']}
              primaryAction={
                <button
                  onClick={handleOpenAddCategory}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <Plus size={15} /> Add New Category
                </button>
              }
            />

            {categoryMsg && (
              <div
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  color: '#065F46',
                  padding: '0.75rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '1.25rem',
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <CheckCircle2 size={16} />
                <span>{categoryMsg}</span>
              </div>
            )}

            {/* Select All / Deselect Toolbar */}
            <div
              className="card"
              style={{
                padding: '0.65rem 1rem',
                background: '#FFFFFF',
                marginBottom: '1.25rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem',
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  checked={categories.length > 0 && selectedCategoryIds.length === categories.length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedCategoryIds(categories.map((c) => c.id));
                    } else {
                      setSelectedCategoryIds([]);
                    }
                  }}
                />
                <span>Select All Categories ({categories.length})</span>
              </label>
              {selectedCategoryIds.length > 0 && (
                <span style={{ fontSize: '0.82rem', color: 'var(--primary)', fontWeight: 700 }}>
                  {selectedCategoryIds.length} of {categories.length} selected
                </span>
              )}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
                gap: '1.25rem',
              }}
            >
              {categories.map((cat) => {
                const productCount = products.filter((p) => p.category === cat.name).length;
                return (
                  <div
                    key={cat.id}
                    className="card"
                    style={{
                      padding: 0,
                      overflow: 'hidden',
                      background: '#FFFFFF',
                      display: 'flex',
                      flexDirection: 'column',
                      borderRadius: 'var(--radius-lg)',
                      border: selectedCategoryIds.includes(cat.id) ? '2px solid var(--primary)' : '1px solid var(--border-color)',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    {/* Card Banner */}
                    <div
                      style={{
                        height: '130px',
                        backgroundImage: `linear-gradient(to top, rgba(15, 23, 42, 0.8) 0%, rgba(15, 23, 42, 0.25) 100%), url(${cat.image || 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80'})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        position: 'relative',
                        padding: '1rem',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div className="flex justify-between items-start">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <input
                            type="checkbox"
                            style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--primary)' }}
                            checked={selectedCategoryIds.includes(cat.id)}
                            onChange={() => {
                              setSelectedCategoryIds((prev) =>
                                prev.includes(cat.id) ? prev.filter((id) => id !== cat.id) : [...prev, cat.id]
                              );
                            }}
                            title={`Select ${cat.name}`}
                          />
                          <span
                            style={{
                              background: 'rgba(255, 255, 255, 0.25)',
                              backdropFilter: 'blur(6px)',
                              color: '#FFFFFF',
                              fontSize: '1.2rem',
                              padding: '0.2rem 0.5rem',
                              borderRadius: '6px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {cat.icon || '📁'}
                          </span>
                        </div>
                        <span
                          style={{
                            background: 'rgba(15, 23, 42, 0.7)',
                            backdropFilter: 'blur(4px)',
                            color: '#CBD5E1',
                            fontSize: '0.72rem',
                            fontFamily: 'monospace',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            border: '1px solid rgba(255, 255, 255, 0.1)',
                          }}
                        >
                          ID: {cat.id}
                        </span>
                      </div>

                      <div className="flex justify-between items-end">
                        {productCount === 0 ? (
                          <span
                            style={{
                              background: '#D97706',
                              color: '#FFFFFF',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              padding: '0.2rem 0.65rem',
                              borderRadius: '9999px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                            }}
                          >
                            ✨ Coming Soon (0 Products)
                          </span>
                        ) : (
                          <span
                            style={{
                              background: 'rgba(99, 102, 241, 0.9)',
                              color: '#FFFFFF',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              padding: '0.2rem 0.6rem',
                              borderRadius: '9999px',
                            }}
                          >
                            {productCount} {productCount === 1 ? 'Product' : 'Products'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Content */}
                    <div style={{ padding: '1.25rem', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--slate-900)', marginBottom: '0.4rem' }}>
                          {cat.name}
                        </h3>
                        <p style={{ fontSize: '0.82rem', color: 'var(--slate-500)', lineHeight: 1.4, marginBottom: '1rem' }}>
                          {cat.description || 'No description provided.'}
                        </p>
                      </div>

                      {/* Actions */}
                      <div
                        className="flex items-center justify-between"
                        style={{
                          paddingTop: '0.75rem',
                          borderTop: '1px solid var(--border-color)',
                          gap: '0.5rem',
                        }}
                      >
                        {productCount === 0 && (
                          <button
                            onClick={() => {
                              setEditingProduct({
                                id: `prod_${Date.now()}`,
                                name: '',
                                tagline: '',
                                sku: `KM-${cat.name.replace(/[^A-Za-z]/g, '').substring(0, 4).toUpperCase()}-01`,
                                hsn: '4802',
                                category: cat.name,
                                b2cMrp: 499,
                                b2cPrice: 349,
                                b2bWholesalePrice: 249,
                                b2bMoq: 20,
                                b2bDiscountSlabs: [
                                  { minQty: 20, maxQty: 50, discountPercent: 5, label: '5% Tier 1' },
                                  { minQty: 51, discountPercent: 12, label: '12% Tier 2' },
                                ],
                                gstRate: 18,
                                stock: 100,
                                rating: 4.8,
                                reviewCount: 1,
                                images: [],
                                shortDescription: '',
                                description: '',
                                specifications: {},
                                features: [],
                                dimensions: '',
                                weight: '',
                                warranty: '1 Year Warranty',
                                leadTimeDays: 3,
                              });
                              setShowProductModal(true);
                            }}
                            className="btn btn-primary btn-sm"
                            style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem', whiteSpace: 'nowrap' }}
                            title="Add first product to launch this category live"
                          >
                            <Plus size={13} /> Add Product
                          </button>
                        )}
                        <button
                          onClick={() => handleOpenEditCategory(cat)}
                          className="btn btn-outline btn-sm"
                          style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
                        >
                          <Edit size={14} /> Edit Category
                        </button>
                        <button
                          onClick={() => handleDeleteCategory(cat)}
                          className="btn btn-sm"
                          style={{
                            background: 'rgba(239, 68, 68, 0.1)',
                            color: 'var(--danger)',
                            border: '1px solid rgba(239, 68, 68, 0.2)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '0.4rem 0.6rem',
                          }}
                          title="Delete Category"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <BulkActionBar
              selectedCount={selectedCategoryIds.length}
              totalCount={categories.length}
              itemLabel="categories"
              onSelectAll={() => setSelectedCategoryIds(categories.map((c) => c.id))}
              onDeselectAll={() => setSelectedCategoryIds([])}
              onConfirmDelete={handleBulkDeleteProductCategories}
              isDeleting={isBulkDeleting}
            />
          </div>
        )}

        {/* 3A. B2C Orders Tab (Retail Only) */}
        {activeTab === 'b2c_orders' && (
          <div>
            <div className="flex justify-between items-center flex-wrap gap-3" style={{ marginBottom: '1.5rem' }}>
              <div>
                <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  Retail Order Governance (B2C)
                </h2>
                <p style={{ fontSize: '0.85rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  Manage orders placed by retail consumer customers, track dispatch, verify online payment statuses, and issue Section 31 Retail Tax Invoices.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="badge badge-green"
                  style={{
                    fontSize: '0.78rem',
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#059669',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    fontWeight: 700,
                  }}
                  title="All retail B2C consumer orders confirm automatically without manual admin approval"
                >
                  ⚡ Auto-Confirmation Active (Zero Approval Delay)
                </span>
                <span className="badge badge-green" style={{ fontSize: '0.78rem' }}>
                  🟢 {b2cOrders.filter((o) => o.orderStatus === 'confirmed').length} Confirmed
                </span>
                <span className="badge badge-blue" style={{ fontSize: '0.78rem' }}>
                  🚚 {b2cOrders.filter((o) => ['shipped', 'delivered'].includes(o.orderStatus)).length} Shipped / Delivered
                </span>
              </div>
            </div>

            {orderSuccessMsg && (
              <div
                style={{
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  color: '#065F46',
                  padding: '0.75rem 1rem',
                  borderRadius: '8px',
                  marginBottom: '1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontWeight: 600,
                  fontSize: '0.88rem',
                }}
              >
                <CheckCircle2 size={18} /> {orderSuccessMsg}
              </div>
            )}

            {/* B2C Filter & Search Bar */}
            <div
              className="card"
              style={{
                padding: '1rem 1.25rem',
                background: '#FFFFFF',
                marginBottom: '1.5rem',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '1rem',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--slate-600)', marginRight: '0.25rem' }}>
                  Order Status:
                </div>
                <select
                  value={b2cStatusFilter}
                  onChange={(e) => setB2cStatusFilter(e.target.value)}
                  className="form-select"
                  style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem', width: 'auto' }}
                >
                  <option value="all">All Statuses ({b2cOrders.length})</option>
                  <option value="placed">🟡 Placed ({b2cOrders.filter((o) => o.orderStatus === 'placed').length})</option>
                  <option value="confirmed">🟢 Confirmed ({b2cOrders.filter((o) => o.orderStatus === 'confirmed').length})</option>
                  <option value="processing">🔵 Processing ({b2cOrders.filter((o) => o.orderStatus === 'processing').length})</option>
                  <option value="packed">📦 Packed ({b2cOrders.filter((o) => o.orderStatus === 'packed').length})</option>
                  <option value="shipped">🚚 Shipped ({b2cOrders.filter((o) => o.orderStatus === 'shipped').length})</option>
                  <option value="delivered">🏁 Delivered ({b2cOrders.filter((o) => o.orderStatus === 'delivered').length})</option>
                  <option value="rejected">🔴 Rejected ({b2cOrders.filter((o) => o.orderStatus === 'rejected').length})</option>
                </select>
              </div>

              <div style={{ position: 'relative', minWidth: '260px', flex: '1 1 260px', maxWidth: '400px' }}>
                <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--slate-400)' }} />
                <input
                  type="text"
                  placeholder="Search by Order #, customer name, phone, email..."
                  value={b2cSearchQuery}
                  onChange={(e) => setB2cSearchQuery(e.target.value)}
                  className="form-input"
                  style={{ paddingLeft: '2.2rem', fontSize: '0.82rem', paddingBlock: '0.4rem' }}
                />
              </div>
            </div>

            {/* B2C Orders Table */}
            <div className="card" style={{ padding: 0, overflowX: 'auto', background: '#FFFFFF' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: 'var(--slate-50)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                    <th style={{ padding: '0.85rem 0.6rem', width: '44px', textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                        checked={filteredB2COrders.length > 0 && selectedB2COrderIds.length === filteredB2COrders.length}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedB2COrderIds(filteredB2COrders.map((o) => o.id));
                          } else {
                            setSelectedB2COrderIds([]);
                          }
                        }}
                        title="Select All Retail Orders"
                      />
                    </th>
                    <th style={{ padding: '0.85rem 1rem' }}>Order Ref & Date</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Customer & Contact</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Destination</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Items</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Amount</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Payment</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Order Status</th>
                    <th style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>Review & Confirmation</th>
                    <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredB2COrders.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ padding: '3rem 1rem', textAlign: 'center', color: 'var(--slate-400)' }}>
                        <ShoppingCart size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--slate-700)' }}>
                          No Retail Orders Found
                        </div>
                        <p style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                          No retail B2C orders match the current filter or search criteria.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredB2COrders.map((o) => (
                      <tr
                        key={o.id}
                        style={{
                          borderBottom: '1px solid var(--border-color)',
                          background: selectedB2COrderIds.includes(o.id)
                            ? 'rgba(147, 51, 234, 0.04)'
                            : o.orderStatus === 'placed'
                            ? 'rgba(245, 158, 11, 0.03)'
                            : 'transparent',
                        }}
                      >
                        <td style={{ padding: '0.85rem 0.6rem', width: '44px', textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                            checked={selectedB2COrderIds.includes(o.id)}
                            onChange={() => {
                              setSelectedB2COrderIds((prev) =>
                                prev.includes(o.id) ? prev.filter((id) => id !== o.id) : [...prev, o.id]
                              );
                            }}
                          />
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: 800, color: 'var(--slate-900)' }}>{o.orderNumber}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>
                            {new Date(o.createdAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: 700, color: 'var(--slate-900)' }}>{o.customerName}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)' }}>
                            {o.customerPhone || o.shippingAddress?.phone || 'No phone'}
                          </div>
                          {o.customerEmail && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--slate-400)' }}>{o.customerEmail}</div>
                          )}
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontSize: '0.78rem', color: 'var(--slate-700)' }}>
                            {o.shippingAddress?.city || 'Noida'}, {o.shippingAddress?.pincode || '201306'}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--slate-400)' }}>
                            {o.shippingAddress?.state || 'Uttar Pradesh'}
                          </div>
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: 600 }}>{o.items.reduce((s, i) => s + i.quantity, 0)} Units</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>
                            {o.items.length} unique SKU{o.items.length !== 1 ? 's' : ''}
                          </div>
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontWeight: 800, color: 'var(--slate-900)', fontSize: '0.92rem' }}>
                            ₹{o.total.toLocaleString('en-IN')}
                          </div>
                          {o.discount > 0 && (
                            <div style={{ fontSize: '0.68rem', color: '#10B981', fontWeight: 600 }}>
                              Saved ₹{o.discount.toLocaleString('en-IN')}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase' }}>
                            {o.paymentMethod}
                          </div>
                          <span
                            className={`badge ${
                              o.paymentStatus === 'paid'
                                ? 'badge-green'
                                : o.paymentStatus === 'pending'
                                ? 'badge-amber'
                                : 'badge-red'
                            }`}
                            style={{ fontSize: '0.65rem' }}
                          >
                            {o.paymentStatus.toUpperCase()}
                          </span>
                        </td>
                        <td style={{ padding: '0.85rem 1rem' }}>
                          <span
                            className={`badge ${
                              o.orderStatus === 'placed'
                                ? 'badge-amber'
                                : o.orderStatus === 'confirmed'
                                ? 'badge-green'
                                : o.orderStatus === 'delivered'
                                ? 'badge-green'
                                : o.orderStatus === 'rejected'
                                ? 'badge-red'
                                : 'badge-blue'
                            }`}
                            style={{ fontSize: '0.72rem', fontWeight: 700 }}
                          >
                            {o.orderStatus.replace('_', ' ').toUpperCase()}
                          </span>
                        </td>
                        <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                          <div className="flex items-center justify-center gap-1.5">
                            {canConfirmOrders && o.orderStatus !== 'confirmed' && o.orderStatus !== 'delivered' && (
                              <button
                                onClick={() => handleConfirmOrder('b2c', o.id)}
                                className="btn btn-sm"
                                style={{
                                  background: 'rgba(16, 185, 129, 0.12)',
                                  color: '#059669',
                                  border: '1px solid rgba(16, 185, 129, 0.3)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  padding: '0.35rem 0.65rem',
                                }}
                                title="Confirm this retail order and unlock official invoice"
                              >
                                <CheckCircle2 size={13} /> Confirm
                              </button>
                            )}

                            {canRejectOrders && o.orderStatus !== 'rejected' && o.orderStatus !== 'delivered' && (
                              <button
                                onClick={() => handleOpenRejectOrderModal('b2c', o.id, o.orderNumber)}
                                className="btn btn-sm"
                                style={{
                                  background: 'rgba(239, 68, 68, 0.1)',
                                  color: '#DC2626',
                                  border: '1px solid rgba(239, 68, 68, 0.3)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  padding: '0.35rem 0.65rem',
                                }}
                                title="Reject order"
                              >
                                <XCircle size={13} /> Reject
                              </button>
                            )}

                            {o.orderStatus === 'confirmed' && (
                              <span
                                style={{
                                  fontSize: '0.72rem',
                                  color: '#059669',
                                  fontWeight: 700,
                                  background: 'rgba(16, 185, 129, 0.12)',
                                  padding: '0.2rem 0.5rem',
                                  borderRadius: '4px',
                                  border: '1px solid rgba(16, 185, 129, 0.25)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                }}
                                title="Auto-confirmed direct B2C consumer order (Instant approval)"
                              >
                                ⚡ Auto-Confirmed (Direct B2C)
                              </span>
                            )}
                            {o.orderStatus === 'rejected' && (
                              <span style={{ fontSize: '0.75rem', color: '#DC2626', fontWeight: 600 }}>
                                ✕ Declined
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setSelectedOrderForInspection({ type: 'b2c', order: o })}
                              className="btn btn-sm"
                              style={{
                                background: 'var(--slate-100)',
                                color: 'var(--slate-800)',
                                border: '1px solid var(--border-color)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                padding: '0.35rem 0.65rem',
                              }}
                              title="Inspect Full Retail Order Details"
                            >
                              <Eye size={13} /> Inspect
                            </button>

                            {o.orderStatus === 'placed' ? (
                              <span
                                style={{
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  color: '#92400e',
                                  background: '#fef3c7',
                                  border: '1px solid #fde68a',
                                  borderRadius: '4px',
                                  padding: '0.3rem 0.5rem',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                }}
                                title="Official Statutory Tax Invoice generated upon order confirmation"
                              >
                                🔒 Invoice on Confirmation
                              </span>
                            ) : o.orderStatus === 'rejected' ? (
                              <span
                                style={{
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  color: '#991b1b',
                                  background: '#fef2f2',
                                  border: '1px solid #fecaca',
                                  borderRadius: '4px',
                                  padding: '0.3rem 0.5rem',
                                }}
                              >
                                🚫 Rejected
                              </span>
                            ) : (
                              <button
                                onClick={() => setSelectedOrderForInvoice({ order: o, isB2B: false })}
                                className="btn btn-sm"
                                style={{
                                  background: 'rgba(2, 132, 199, 0.1)',
                                  color: '#0284C7',
                                  border: '1px solid rgba(2, 132, 199, 0.3)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  padding: '0.35rem 0.65rem',
                                }}
                                title="View Statutory Section 31 Tax Invoice"
                              >
                                <FileText size={13} /> Tax Invoice
                              </button>
                            )}

                            <button
                              onClick={() => handleDeleteSingleB2COrder(o.id)}
                              className="btn btn-sm btn-outline"
                              style={{
                                color: '#DC2626',
                                borderColor: '#FCA5A5',
                                padding: '0.35rem 0.5rem',
                              }}
                              title="Delete Order"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <BulkActionBar
              selectedCount={selectedB2COrderIds.length}
              totalCount={filteredB2COrders.length}
              itemLabel="retail orders"
              onSelectAll={() => setSelectedB2COrderIds(filteredB2COrders.map((o) => o.id))}
              onDeselectAll={() => setSelectedB2COrderIds([])}
              onConfirmDelete={handleBulkDeleteB2COrders}
              isDeleting={isBulkDeleting}
            />
          </div>
        )}

        {/* 3B. B2B Orders Tab (Institutional / Bulk Only) */}
        {activeTab === 'b2b_orders' && (
          <div>
            <div className="flex justify-between items-center flex-wrap gap-3" style={{ marginBottom: '1.5rem' }}>
              <div>
                <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  Enterprise & Institutional B2B Orders
                </h2>
                <p style={{ fontSize: '0.85rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  Manage corporate, institutional, and bulk procurement orders. Track offline payments (NEFT/RTGS/Cheque), record multi-channel orders (Phone, WhatsApp, Sales Rep), and generate Section 31 Tax Invoices.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleOpenManualOrderModal}
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
                >
                  <Plus size={16} /> Create Manual B2B Order
                </button>
              </div>
            </div>

            {/* KPI Metric Summary Row */}
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
              <div className="card" style={{ padding: '1.1rem 1.25rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', fontWeight: 600 }}>Total B2B Orders</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--slate-900)', marginTop: '0.2rem' }}>
                  {b2bOrders.length}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', marginTop: '0.1rem' }}>
                  Institutional & Wholesale Volume
                </div>
              </div>

              <div className="card" style={{ padding: '1.1rem 1.25rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', fontWeight: 600 }}>Confirmed Orders</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#059669', marginTop: '0.2rem' }}>
                  {b2bOrders.filter((o) => o.orderStatus === 'confirmed').length}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#059669', marginTop: '0.1rem' }}>
                  Tax Invoices Released
                </div>
              </div>

              <div className="card" style={{ padding: '1.1rem 1.25rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', fontWeight: 600 }}>Awaiting Confirmation</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#D97706', marginTop: '0.2rem' }}>
                  {b2bOrders.filter((o) => o.orderStatus === 'placed').length}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#D97706', marginTop: '0.1rem' }}>
                  Requires Super Admin PO Verification
                </div>
              </div>

              <div className="card" style={{ padding: '1.1rem 1.25rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', fontWeight: 600 }}>Total Receivables Due</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#DC2626', marginTop: '0.2rem' }}>
                  ₹{b2bOrders.reduce((sum, o) => sum + (o.amountDue !== undefined ? o.amountDue : (o.paymentStatus === 'paid' ? 0 : o.grandTotal)), 0).toLocaleString('en-IN')}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#DC2626', marginTop: '0.1rem' }}>
                  Pending Offline / Credit Settlement
                </div>
              </div>
            </div>

            {orderSuccessMsg && (
              <div
                style={{
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  color: '#065F46',
                  padding: '0.75rem 1rem',
                  borderRadius: '8px',
                  marginBottom: '1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontWeight: 600,
                  fontSize: '0.88rem',
                }}
              >
                <CheckCircle2 size={18} /> {orderSuccessMsg}
              </div>
            )}

            {/* B2B Filter & Search Bar */}
            <div
              className="card"
              style={{
                padding: '1rem 1.25rem',
                background: '#FFFFFF',
                marginBottom: '1.5rem',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '1rem',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--slate-600)' }}>Status:</div>
                <select
                  value={b2bStatusFilter}
                  onChange={(e) => setB2bStatusFilter(e.target.value)}
                  className="form-select"
                  style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem', width: 'auto' }}
                >
                  <option value="all">All Statuses ({b2bOrders.length})</option>
                  <option value="placed">🟡 Placed ({b2bOrders.filter((o) => o.orderStatus === 'placed').length})</option>
                  <option value="confirmed">🟢 Confirmed ({b2bOrders.filter((o) => o.orderStatus === 'confirmed').length})</option>
                  <option value="processing">🔵 Processing ({b2bOrders.filter((o) => o.orderStatus === 'processing').length})</option>
                  <option value="shipped">🚚 Shipped ({b2bOrders.filter((o) => o.orderStatus === 'shipped').length})</option>
                  <option value="delivered">🏁 Delivered ({b2bOrders.filter((o) => o.orderStatus === 'delivered').length})</option>
                  <option value="rejected">🔴 Rejected ({b2bOrders.filter((o) => o.orderStatus === 'rejected').length})</option>
                </select>

                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--slate-600)', marginLeft: '0.5rem' }}>Payment:</div>
                <select
                  value={b2bPaymentStatusFilter}
                  onChange={(e) => setB2bPaymentStatusFilter(e.target.value)}
                  className="form-select"
                  style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem', width: 'auto' }}
                >
                  <option value="all">All Payments</option>
                  <option value="paid">🟢 Paid Full</option>
                  <option value="partially_paid">🟡 Partially Paid</option>
                  <option value="payment_due">🔴 Payment Due</option>
                </select>

                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--slate-600)', marginLeft: '0.5rem' }}>Source:</div>
                <select
                  value={b2bSourceFilter}
                  onChange={(e) => setB2bSourceFilter(e.target.value)}
                  className="form-select"
                  style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem', width: 'auto' }}
                >
                  <option value="all">All Channels</option>
                  <option value="phone">📞 Phone Call</option>
                  <option value="whatsapp">💬 WhatsApp</option>
                  <option value="email">✉️ Email</option>
                  <option value="sales_rep">👔 Sales Representative</option>
                  <option value="direct_offline">🏬 Direct / Offline</option>
                  <option value="web">🌐 Web Portal</option>
                </select>
              </div>

              <div style={{ position: 'relative', minWidth: '260px', flex: '1 1 260px', maxWidth: '400px' }}>
                <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--slate-400)' }} />
                <input
                  type="text"
                  placeholder="Search by Order #, PO #, Business, GSTIN..."
                  value={b2bSearchQuery}
                  onChange={(e) => setB2bSearchQuery(e.target.value)}
                  className="form-input"
                  style={{ paddingLeft: '2.2rem', fontSize: '0.82rem', paddingBlock: '0.4rem' }}
                />
              </div>
            </div>

            {/* B2B Orders Table */}
            <div className="card" style={{ padding: 0, overflowX: 'auto', background: '#FFFFFF' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: 'var(--slate-50)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                    <th style={{ padding: '0.85rem 0.6rem', width: '44px', textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                        checked={filteredB2BOrders.length > 0 && selectedB2BOrderIds.length === filteredB2BOrders.length}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedB2BOrderIds(filteredB2BOrders.map((o) => o.id));
                          } else {
                            setSelectedB2BOrderIds([]);
                          }
                        }}
                        title="Select All B2B Orders"
                      />
                    </th>
                    <th style={{ padding: '0.85rem 1rem' }}>Order Ref & PO</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Business Entity & GSTIN</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Order Channel</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Line Items</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Grand Total (18% GST)</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Payment Status & Balance</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Order Status</th>
                    <th style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>PO Verification</th>
                    <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredB2BOrders.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ padding: '3rem 1rem', textAlign: 'center', color: 'var(--slate-400)' }}>
                        <Building2 size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--slate-700)' }}>
                          No Institutional B2B Orders Found
                        </div>
                        <p style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                          No business orders match the filter or search criteria.
                        </p>
                        <button onClick={handleOpenManualOrderModal} className="btn btn-primary btn-sm" style={{ marginTop: '0.75rem' }}>
                          <Plus size={14} /> Create New Manual B2B Order
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filteredB2BOrders.map((o) => {
                      const amountPaid = Number(o.amountPaid || (o.paymentStatus === 'paid' ? o.grandTotal : 0));
                      const amountDue = o.amountDue !== undefined ? o.amountDue : Math.max(0, o.grandTotal - amountPaid);
                      const sourceLabel =
                        o.source === 'phone'
                          ? '📞 Phone Call'
                          : o.source === 'whatsapp'
                          ? '💬 WhatsApp'
                          : o.source === 'email'
                          ? '✉️ Email'
                          : o.source === 'sales_rep'
                          ? '👔 Sales Rep'
                          : o.source === 'direct_offline'
                          ? '🏬 Direct Offline'
                          : '🌐 Web Order';

                      return (
                        <tr
                          key={o.id}
                          style={{
                            borderBottom: '1px solid var(--border-color)',
                            background: selectedB2BOrderIds.includes(o.id)
                              ? 'rgba(147, 51, 234, 0.04)'
                              : o.orderStatus === 'placed'
                              ? 'rgba(245, 158, 11, 0.03)'
                              : 'transparent',
                          }}
                        >
                          <td style={{ padding: '0.85rem 0.6rem', width: '44px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                              checked={selectedB2BOrderIds.includes(o.id)}
                              onChange={() => {
                                setSelectedB2BOrderIds((prev) =>
                                  prev.includes(o.id) ? prev.filter((id) => id !== o.id) : [...prev, o.id]
                                );
                              }}
                            />
                          </td>
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ fontWeight: 800, color: 'var(--slate-900)' }}>{o.orderNumber}</div>
                            <div style={{ fontSize: '0.75rem', color: '#0284C7', fontWeight: 700 }}>
                              PO: {o.poNumber || 'N/A'}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--slate-400)' }}>
                              {new Date(o.createdAt).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </div>
                          </td>

                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ fontWeight: 800, color: 'var(--slate-900)' }}>{o.businessName}</div>
                            {o.gstin && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--primary)', fontWeight: 700 }}>
                                GSTIN: {o.gstin}
                              </div>
                            )}
                            <div style={{ fontSize: '0.7rem', color: 'var(--slate-500)' }}>
                              {o.billingAddress?.fullName || 'Business Desk'} • {o.billingAddress?.phone || 'N/A'}
                            </div>
                          </td>

                          <td style={{ padding: '0.85rem 1rem' }}>
                            <span
                              className="badge"
                              style={{
                                background:
                                  o.source === 'whatsapp'
                                    ? 'rgba(16, 185, 129, 0.15)'
                                    : o.source === 'phone'
                                    ? 'rgba(2, 132, 199, 0.15)'
                                    : 'rgba(241, 245, 249, 1)',
                                color:
                                  o.source === 'whatsapp'
                                    ? '#065F46'
                                    : o.source === 'phone'
                                    ? '#0369A1'
                                    : 'var(--slate-700)',
                                fontWeight: 700,
                                fontSize: '0.72rem',
                              }}
                            >
                              {sourceLabel}
                            </span>
                          </td>

                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ fontWeight: 600 }}>{o.items.reduce((s, i) => s + i.quantity, 0)} Units</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)', maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {o.items[0]?.productName} {o.items.length > 1 ? `+ ${o.items.length - 1} more` : ''}
                            </div>
                          </td>

                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ fontWeight: 800, color: 'var(--slate-900)', fontSize: '0.95rem' }}>
                              ₹{o.grandTotal.toLocaleString('en-IN')}
                            </div>
                            <div style={{ fontSize: '0.68rem', color: '#0284C7' }}>
                              GST (18%): ₹{o.totalGst.toLocaleString('en-IN')}
                            </div>
                          </td>

                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div className="flex items-center gap-1" style={{ marginBottom: '0.2rem' }}>
                              <span
                                className={`badge ${
                                  o.paymentStatus === 'paid'
                                    ? 'badge-green'
                                    : o.paymentStatus === 'partially_paid'
                                    ? 'badge-amber'
                                    : 'badge-red'
                                }`}
                                style={{ fontSize: '0.68rem', fontWeight: 700 }}
                              >
                                {o.paymentStatus.replace('_', ' ').toUpperCase()}
                              </span>
                              <span style={{ fontSize: '0.7rem', color: 'var(--slate-500)', textTransform: 'uppercase' }}>
                                • {(o.paymentMode || o.paymentTerms || 'Bank Transfer').replace('_', ' ')}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.7rem', color: '#059669' }}>
                              Paid: <strong>₹{amountPaid.toLocaleString('en-IN')}</strong>
                            </div>
                            {amountDue > 0 ? (
                              <div style={{ fontSize: '0.7rem', color: '#DC2626', fontWeight: 700 }}>
                                Due: ₹{amountDue.toLocaleString('en-IN')}
                              </div>
                            ) : (
                              <div style={{ fontSize: '0.68rem', color: '#059669', fontWeight: 700 }}>
                                Fully Settled ✓
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '0.85rem 1rem' }}>
                            <span
                              className={`badge ${
                                o.orderStatus === 'placed'
                                  ? 'badge-amber'
                                  : o.orderStatus === 'confirmed'
                                  ? 'badge-green'
                                  : o.orderStatus === 'delivered'
                                  ? 'badge-green'
                                  : o.orderStatus === 'rejected'
                                  ? 'badge-red'
                                  : 'badge-blue'
                              }`}
                              style={{ fontSize: '0.72rem', fontWeight: 700 }}
                            >
                              {o.orderStatus.replace('_', ' ').toUpperCase()}
                            </span>
                          </td>

                          <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                            <div className="flex items-center justify-center gap-1.5">
                              {canConfirmOrders && o.orderStatus !== 'confirmed' && o.orderStatus !== 'delivered' && (
                                <button
                                  onClick={() => handleConfirmOrder('b2b', o.id)}
                                  className="btn btn-sm"
                                  style={{
                                    background: 'rgba(16, 185, 129, 0.12)',
                                    color: '#059669',
                                    border: '1px solid rgba(16, 185, 129, 0.3)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.3rem',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    padding: '0.35rem 0.65rem',
                                  }}
                                  title="Confirm PO and generate official tax invoice"
                                >
                                  <CheckCircle2 size={13} /> Confirm
                                </button>
                              )}

                              {canRejectOrders && o.orderStatus !== 'rejected' && o.orderStatus !== 'delivered' && (
                                <button
                                  onClick={() => handleOpenRejectOrderModal('b2b', o.id, o.orderNumber)}
                                  className="btn btn-sm"
                                  style={{
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    color: '#DC2626',
                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.3rem',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    padding: '0.35rem 0.65rem',
                                  }}
                                  title="Reject PO"
                                >
                                  <XCircle size={13} /> Reject
                                </button>
                              )}

                              {o.orderStatus === 'confirmed' && (
                                <span style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 600 }}>
                                  ✓ Verified
                                </span>
                              )}
                              {o.orderStatus === 'rejected' && (
                                <span style={{ fontSize: '0.75rem', color: '#DC2626', fontWeight: 600 }}>
                                  ✕ Declined
                                </span>
                              )}
                            </div>
                          </td>

                          <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Record Offline Payment Button (Restricted to Manual Orders Only) */}
                              {o.source && o.source !== 'web' ? (
                                <button
                                  onClick={() => handleOpenOfflinePayment(o)}
                                  className="btn btn-sm"
                                  style={{
                                    background: 'rgba(16, 185, 129, 0.1)',
                                    color: '#059669',
                                    border: '1px solid rgba(16, 185, 129, 0.3)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.3rem',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    padding: '0.35rem 0.65rem',
                                  }}
                                  title="Record Manual Offline Payment (Bank Transfer / NEFT / Cheque / Cash)"
                                >
                                  <CreditCard size={13} /> Record Payment
                                </button>
                              ) : (
                                <span
                                  className="badge"
                                  style={{
                                    background: 'rgba(59, 130, 246, 0.1)',
                                    color: '#2563EB',
                                    border: '1px solid rgba(59, 130, 246, 0.3)',
                                    fontSize: '0.7rem',
                                    padding: '0.35rem 0.65rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.3rem',
                                    fontWeight: 700,
                                  }}
                                  title="Automated Website Order: Processed via Razorpay Gateway. Manual alteration disabled."
                                >
                                  <Lock size={11} /> Razorpay Online
                                </span>
                              )}

                              <button
                                onClick={() => setSelectedOrderForInspection({ type: 'b2b', order: o })}
                                className="btn btn-sm"
                                style={{
                                  background: 'var(--slate-100)',
                                  color: 'var(--slate-800)',
                                  border: '1px solid var(--border-color)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  padding: '0.35rem 0.65rem',
                                }}
                                title="Inspect Full B2B Order Details"
                              >
                                <Eye size={13} /> Inspect
                              </button>

                              {o.orderStatus === 'placed' ? (
                                <span
                                  style={{
                                    fontSize: '0.72rem',
                                    fontWeight: 600,
                                    color: '#92400e',
                                    background: '#fef3c7',
                                    border: '1px solid #fde68a',
                                    borderRadius: '4px',
                                    padding: '0.3rem 0.5rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem',
                                  }}
                                  title="Official Statutory Tax Invoice generated upon order confirmation"
                                >
                                  🔒 Invoice Pending
                                </span>
                              ) : o.orderStatus === 'rejected' ? (
                                <span
                                  style={{
                                    fontSize: '0.72rem',
                                    fontWeight: 600,
                                    color: '#991b1b',
                                    background: '#fef2f2',
                                    border: '1px solid #fecaca',
                                    borderRadius: '4px',
                                    padding: '0.3rem 0.5rem',
                                  }}
                                >
                                  🚫 Rejected
                                </span>
                              ) : (
                                <button
                                  onClick={() => setSelectedOrderForInvoice({ order: o, isB2B: true })}
                                  className="btn btn-sm"
                                  style={{
                                    background: 'rgba(2, 132, 199, 0.1)',
                                    color: '#0284C7',
                                    border: '1px solid rgba(2, 132, 199, 0.3)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.3rem',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    padding: '0.35rem 0.65rem',
                                  }}
                                  title="View Official Statutory Section 31 B2B Tax Invoice"
                                >
                                  <FileText size={13} /> Tax Invoice
                                </button>
                              )}

                              <button
                                onClick={() => handleDeleteSingleB2BOrder(o.id)}
                                className="btn btn-sm btn-outline"
                                style={{
                                  color: '#DC2626',
                                  borderColor: '#FCA5A5',
                                  padding: '0.35rem 0.5rem',
                                }}
                                title="Delete B2B Order"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <BulkActionBar
              selectedCount={selectedB2BOrderIds.length}
              totalCount={filteredB2BOrders.length}
              itemLabel="B2B orders"
              onSelectAll={() => setSelectedB2BOrderIds(filteredB2BOrders.map((o) => o.id))}
              onDeselectAll={() => setSelectedB2BOrderIds([])}
              onConfirmDelete={handleBulkDeleteB2BOrders}
              isDeleting={isBulkDeleting}
            />
          </div>
        )}

        {/* 4. B2B Verification Tab */}
        {activeTab === 'verification' && (
          <div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '1.5rem' }}>
              B2B Business Compliance & GST Verification
            </h2>

            {/* Select All Toolbar */}
            <div
              className="card"
              style={{
                padding: '0.65rem 1rem',
                background: '#FFFFFF',
                marginBottom: '1.25rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem',
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  checked={businesses.length > 0 && selectedBusinessIds.length === businesses.length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedBusinessIds(businesses.map((b) => b.id));
                    } else {
                      setSelectedBusinessIds([]);
                    }
                  }}
                />
                <span>Select All Businesses ({businesses.length})</span>
              </label>
              {selectedBusinessIds.length > 0 && (
                <span style={{ fontSize: '0.82rem', color: 'var(--primary)', fontWeight: 700 }}>
                  {selectedBusinessIds.length} of {businesses.length} selected
                </span>
              )}
            </div>

            <div className="flex flex-col gap-3">
              {businesses.map((biz) => (
                <div
                  key={biz.id}
                  className="card"
                  style={{
                    padding: '1.5rem',
                    background: '#FFFFFF',
                    border: selectedBusinessIds.includes(biz.id) ? '2px solid var(--primary)' : '1px solid var(--border-color)',
                  }}
                >
                  <div className="flex justify-between items-center flex-wrap gap-2" style={{ marginBottom: '1rem' }}>
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--primary)' }}
                        checked={selectedBusinessIds.includes(biz.id)}
                        onChange={() => {
                          setSelectedBusinessIds((prev) =>
                            prev.includes(biz.id) ? prev.filter((id) => id !== biz.id) : [...prev, biz.id]
                          );
                        }}
                      />
                      <div
                        style={{
                          width: '42px',
                          height: '42px',
                          borderRadius: '8px',
                          background: 'var(--slate-100)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Building2 size={20} className="text-slate-700" />
                      </div>
                      <div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>{biz.companyName}</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>
                          GSTIN: <strong style={{ color: 'var(--primary)' }}>{biz.gstin}</strong> • PAN: {biz.pan} • Sector: {biz.businessType}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {/* KYC Statutory Count Badge */}
                      {(() => {
                        const kycCount = getKycAttachmentCount(biz);
                        return (
                          <span
                            className={`badge ${kycCount === 5 ? 'badge-green' : 'badge-amber'}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem' }}
                          >
                            <ShieldCheck size={12} /> {kycCount}/5 KYC Docs
                          </span>
                        );
                      })()}

                      {/* Verification Status Badge */}
                      {biz.verificationStatus && (
                        <span
                          className={`badge ${
                            biz.verificationStatus === 'verified'
                              ? 'badge-green'
                              : biz.verificationStatus === 'requires_resubmission'
                              ? 'badge-amber'
                              : biz.verificationStatus === 'rejected'
                              ? 'badge-rose'
                              : 'badge-blue'
                          }`}
                          style={{ fontSize: '0.72rem' }}
                        >
                          {biz.verificationStatus.toUpperCase().replace('_', ' ')}
                        </span>
                      )}

                      {/* Account Status Badge */}
                      <span
                        className={`badge ${
                          biz.status === 'approved'
                            ? 'badge-green'
                            : biz.status === 'pending'
                            ? 'badge-amber'
                            : 'badge-dark'
                        }`}
                      >
                        {biz.status.toUpperCase()}
                      </span>

                      <button
                        onClick={() => handleDeleteSingleBusiness(biz.id, biz.companyName)}
                        className="btn btn-sm btn-outline"
                        style={{ color: '#DC2626', borderColor: '#FCA5A5', padding: '0.35rem 0.5rem' }}
                        title="Delete Business Application"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', fontSize: '0.82rem', marginBottom: '1rem' }}>
                    <div>
                      <span style={{ color: 'var(--slate-400)' }}>Contact Person:</span>
                      <div style={{ fontWeight: 600 }}>{biz.contactPerson} {biz.designation ? `(${biz.designation})` : ''}</div>
                      <div>{biz.businessEmail} • {biz.mobile}</div>
                    </div>
                    <div>
                      <span style={{ color: 'var(--slate-400)' }}>Registered Location:</span>
                      <div style={{ fontWeight: 600 }}>{biz.billingAddress.city}, {biz.billingAddress.state}</div>
                      <div style={{ color: 'var(--slate-500)' }}>PIN: {biz.billingAddress.pincode}</div>
                    </div>
                    <div>
                      <span style={{ color: 'var(--slate-400)' }}>KYC Compliance & Documents:</span>
                      <div style={{ fontWeight: 700, color: getKycAttachmentCount(biz) === 5 ? '#059669' : '#D97706' }}>
                        {getKycAttachmentCount(biz)}/5 Statutory Documents
                      </div>
                      <div style={{ color: 'var(--slate-500)', fontSize: '0.75rem' }}>
                        {biz.documents.length} Total Attachment(s)
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 flex-wrap items-center" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.85rem' }}>
                    <button
                      onClick={() => handleOpenKycReview(biz)}
                      className="btn btn-sm btn-primary"
                      style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
                    >
                      <FileText size={14} /> Review KYC & Business Documents ({getKycAttachmentCount(biz)}/5)
                    </button>

                    {biz.status === 'pending' && (
                      <>
                        <button
                          onClick={() => handleApproveBusiness(biz.id)}
                          className="btn btn-sm btn-outline"
                          style={{ color: 'var(--emerald-600)', borderColor: 'var(--emerald-300)' }}
                        >
                          <CheckCircle2 size={14} /> Quick Approve
                        </button>
                        <button
                          onClick={() => handleRejectBusiness(biz.id)}
                          className="btn btn-sm btn-outline"
                          style={{ color: 'var(--rose-600)', borderColor: 'var(--rose-300)' }}
                        >
                          <XCircle size={14} /> Reject Application
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <BulkActionBar
              selectedCount={selectedBusinessIds.length}
              totalCount={businesses.length}
              itemLabel="business accounts"
              onSelectAll={() => setSelectedBusinessIds(businesses.map((b) => b.id))}
              onDeselectAll={() => setSelectedBusinessIds([])}
              onConfirmDelete={handleBulkDeleteBusinesses}
              isDeleting={isBulkDeleting}
            />
          </div>
        )}

        {/* 5. RFQs Desk Tab */}
        {activeTab === 'rfqs' && (
          <div>
            <div className="flex justify-between items-center flex-wrap gap-3" style={{ marginBottom: '1.5rem' }}>
              <div>
                <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  B2B Quotations & Proposals Desk
                </h2>
                <p style={{ fontSize: '0.85rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  Create manual institutional proposals, configure line items with 18% GST, manage RFQs, and convert accepted quotations directly into confirmed B2B orders.
                </p>
              </div>

              <button
                onClick={handleOpenManualQuoteModal}
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
              >
                <Plus size={16} /> Create Manual B2B Quotation
              </button>
            </div>

            {/* Select All Toolbar */}
            <div
              className="card"
              style={{
                padding: '0.65rem 1rem',
                background: '#FFFFFF',
                marginBottom: '1.25rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem',
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  checked={quotations.length > 0 && selectedRfqIds.length === quotations.length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedRfqIds(quotations.map((q) => q.id));
                    } else {
                      setSelectedRfqIds([]);
                    }
                  }}
                />
                <span>Select All Quotations ({quotations.length})</span>
              </label>
              {selectedRfqIds.length > 0 && (
                <span style={{ fontSize: '0.82rem', color: 'var(--primary)', fontWeight: 700 }}>
                  {selectedRfqIds.length} of {quotations.length} selected
                </span>
              )}
            </div>

            {quotations.length === 0 ? (
              <div className="card" style={{ padding: '3rem 1.5rem', textAlign: 'center', background: '#FFFFFF' }}>
                <p style={{ color: 'var(--slate-500)', marginBottom: '1rem' }}>No quotations or RFQs logged yet.</p>
                <button onClick={handleOpenManualQuoteModal} className="btn btn-primary btn-sm">
                  <Plus size={14} /> Create First B2B Quotation
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {quotations.map((q) => (
                  <div
                    key={q.id}
                    className="card"
                    style={{
                      padding: '1.5rem',
                      background: '#FFFFFF',
                      border: selectedRfqIds.includes(q.id) ? '2px solid var(--primary)' : '1px solid var(--border-color)',
                    }}
                  >
                    <div className="flex justify-between items-center flex-wrap gap-2" style={{ marginBottom: '1rem' }}>
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          style={{ width: '18px', height: '18px', cursor: 'pointer', marginTop: '3px', accentColor: 'var(--primary)' }}
                          checked={selectedRfqIds.includes(q.id)}
                          onChange={() => {
                            setSelectedRfqIds((prev) =>
                              prev.includes(q.id) ? prev.filter((id) => id !== q.id) : [...prev, q.id]
                            );
                          }}
                        />
                        <div>
                          <strong style={{ fontSize: '1.05rem', color: 'var(--slate-900)' }}>{q.rfqNumber}</strong>
                          <span style={{ fontSize: '0.85rem', color: 'var(--slate-600)', marginLeft: '0.5rem', fontWeight: 600 }}>
                            Client: {q.businessName} ({q.contactPerson})
                          </span>
                          {q.gstin && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--primary)', marginLeft: '0.5rem', fontWeight: 700 }}>
                              GSTIN: {q.gstin}
                            </span>
                          )}
                          <div style={{ fontSize: '0.75rem', color: 'var(--slate-400)', marginTop: '0.15rem' }}>
                            Phone: {q.phone || 'N/A'} | Email: {q.email || 'N/A'} | Created: {q.createdAt ? new Date(q.createdAt).toLocaleDateString('en-IN') : (q.submittedAt ? new Date(q.submittedAt).toLocaleDateString('en-IN') : 'N/A')}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {q.status === 'converted_to_order' ? (
                          <span className="badge badge-green" style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                            ✅ CONVERTED TO ORDER ({q.convertedOrderId})
                          </span>
                        ) : q.status === 'revised_quoted' ? (
                          <span className="badge" style={{ fontSize: '0.75rem', fontWeight: 700, background: '#F3E8FF', color: '#7E22CE', border: '1px solid #D8B4FE' }}>
                            🔄 REVISED QUOTATION SENT
                          </span>
                        ) : q.status === 'revision_requested' ? (
                          <span className="badge" style={{ fontSize: '0.75rem', fontWeight: 700, background: '#FEF3C7', color: '#B45309', border: '1px solid #FCD34D' }}>
                            ⚠️ REVISION REQUESTED
                          </span>
                        ) : q.status === 'quoted' ? (
                          <span className="badge badge-blue" style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                            PROPOSAL ISSUED
                          </span>
                        ) : q.status === 'accepted' ? (
                          <span className="badge badge-green" style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                            ACCEPTED BY CLIENT
                          </span>
                        ) : q.status === 'under_review' ? (
                          <span className="badge badge-amber" style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                            UNDER REVIEW
                          </span>
                        ) : q.status === 'draft' ? (
                          <span className="badge" style={{ fontSize: '0.75rem', fontWeight: 700, background: '#F1F5F9', color: '#475569' }}>
                            DRAFT
                          </span>
                        ) : (
                          <span className="badge badge-amber" style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                            {q.status.replace('_', ' ').toUpperCase()}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Revision Tracker Pill */}
                    {q.revisions && q.revisions.length > 0 && (
                      <div style={{ fontSize: '0.75rem', color: '#7E22CE', fontWeight: 600, marginBottom: '0.75rem', background: '#FAF5FF', padding: '0.35rem 0.75rem', borderRadius: '6px', border: '1px dashed #D8B4FE', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span>🔄</span>
                        <span>
                          {q.revisions.length} Revision{q.revisions.length > 1 ? 's' : ''} logged • Last updated: {new Date(q.revisions[q.revisions.length - 1].revisedAt || '').toLocaleDateString('en-IN')}
                        </span>
                      </div>
                    )}

                    {/* Line Items Table */}
                    <div style={{ overflowX: 'auto', marginBottom: '1rem', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                        <thead>
                          <tr style={{ background: 'var(--slate-50)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                            <th style={{ padding: '0.5rem 0.75rem' }}>Item Description</th>
                            <th style={{ padding: '0.5rem 0.75rem' }}>HSN</th>
                            <th style={{ padding: '0.5rem 0.75rem' }}>Qty</th>
                            <th style={{ padding: '0.5rem 0.75rem' }}>Unit Rate</th>
                            <th style={{ padding: '0.5rem 0.75rem' }}>Discount</th>
                            <th style={{ padding: '0.5rem 0.75rem' }}>Taxable Amt</th>
                            <th style={{ padding: '0.5rem 0.75rem' }}>18% GST</th>
                            <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(q.items || []).map((item, idx) => {
                            const itemUnitPrice = (item as any).targetUnitPrice ?? item.unitPrice ?? 0;
                            const discRate = item.discountPercent ? itemUnitPrice * (1 - item.discountPercent / 100) : itemUnitPrice;
                            const taxable = discRate * item.quantity;
                            const gst = taxable * ((item.gstRate || 18) / 100);
                            const total = taxable + gst;
                            return (
                              <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                                <td style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>{item.productName}</td>
                                <td style={{ padding: '0.5rem 0.75rem', color: 'var(--slate-500)' }}>{(item as any).hsnCode || item.hsn || '4802'}</td>
                                <td style={{ padding: '0.5rem 0.75rem' }}>{item.quantity} Units</td>
                                <td style={{ padding: '0.5rem 0.75rem' }}>₹{itemUnitPrice.toLocaleString('en-IN')}</td>
                                <td style={{ padding: '0.5rem 0.75rem', color: item.discountPercent ? '#059669' : 'var(--slate-400)' }}>
                                  {item.discountPercent ? `${item.discountPercent}%` : '-'}
                                </td>
                                <td style={{ padding: '0.5rem 0.75rem' }}>₹{Math.round(taxable).toLocaleString('en-IN')}</td>
                                <td style={{ padding: '0.5rem 0.75rem', color: '#D97706' }}>₹{Math.round(gst).toLocaleString('en-IN')}</td>
                                <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', fontWeight: 700 }}>₹{Math.round(total).toLocaleString('en-IN')}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Financial Summary */}
                    {q.adminQuotation && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1.5rem', fontSize: '0.85rem', marginBottom: '0.75rem', padding: '0.75rem', background: 'var(--slate-50)', borderRadius: '8px' }}>
                        <div>
                          <span style={{ color: 'var(--slate-500)' }}>Taxable Subtotal: </span>
                          <strong>₹{(q.adminQuotation.totalTaxable ?? (q.adminQuotation as any).subtotal ?? 0).toLocaleString('en-IN')}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--slate-500)' }}>18% Total GST: </span>
                          <strong style={{ color: '#D97706' }}>₹{q.adminQuotation.gstAmount.toLocaleString('en-IN')}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--slate-500)' }}>Freight / Shipping: </span>
                          <strong>{q.adminQuotation.shippingCharges ? `₹${q.adminQuotation.shippingCharges.toLocaleString('en-IN')}` : 'FREE'}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--slate-500)' }}>Quotation Grand Total: </span>
                          <strong style={{ color: '#059669', fontSize: '1rem' }}>₹{q.adminQuotation.grandTotal.toLocaleString('en-IN')}</strong>
                        </div>
                      </div>
                    )}

                    <div className="flex justify-between items-center flex-wrap gap-2" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.85rem' }}>
                      <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)', maxWidth: '500px' }}>
                        {q.specialRequirements ? `Customer Req: "${q.specialRequirements}"` : (q.notes ? `Terms: ${q.notes}` : 'Standard commercial terms apply.')}
                        {q.paymentTerms && <div style={{ fontSize: '0.72rem', color: '#0284C7', marginTop: '0.15rem' }}>Terms: {q.paymentTerms} • Delivery: {q.deliveryTerms || 'Doorstep Delivery'}</div>}
                      </div>

                      <div className="flex items-center gap-2">
                        {/* View Quotation (PDF) Corporate Document */}
                        <button
                          onClick={() => setSelectedAdminQuotation(q)}
                          className="btn btn-sm"
                          style={{
                            background: '#0284C7',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            fontWeight: 700,
                          }}
                          title="View, Print or Download Official Corporate Quotation (PDF)"
                        >
                          <FileText size={13} /> View Quotation (PDF)
                        </button>

                        {/* Revise Quotation Button */}
                        {q.status !== 'converted_to_order' && (
                          <button
                            onClick={() => handleOpenReviseQuoteModal(q)}
                            className="btn btn-sm"
                            style={{
                              background: '#7E22CE',
                              color: '#FFFFFF',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              fontWeight: 700,
                            }}
                            title="Revise quantities, pricing, discounts, 18% GST, freight, and terms before sending to client"
                          >
                            <Edit size={13} /> Revise Quotation
                          </button>
                        )}

                        {/* Convert to B2B Order Button */}
                        {q.status !== 'converted_to_order' && (
                          <button
                            onClick={() => handleConvertQuotationToOrder(q.id)}
                            className="btn btn-sm"
                            style={{
                              background: '#059669',
                              color: '#FFFFFF',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              fontWeight: 700,
                            }}
                            title="Convert this quotation directly into a confirmed B2B order"
                          >
                            ⚡ Convert to B2B Order
                          </button>
                        )}

                        <button
                          onClick={() => handleDeleteQuotation(q.id, q.rfqNumber)}
                          className="btn btn-secondary btn-sm"
                          style={{ color: '#DC2626', borderColor: '#DC2626' }}
                          title="Delete Quotation"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <BulkActionBar
              selectedCount={selectedRfqIds.length}
              totalCount={quotations.length}
              itemLabel="quotations"
              onSelectAll={() => setSelectedRfqIds(quotations.map((q) => q.id))}
              onDeselectAll={() => setSelectedRfqIds([])}
              onConfirmDelete={handleBulkDeleteQuotations}
              isDeleting={isBulkDeleting}
            />
          </div>
        )}

        {/* 6. Coupons & Marketing Tab */}
        {activeTab === 'coupons' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="coupons"
              sectionTitle="Promotions & Coupons"
              subtitle="Configure discount codes, percentage caps, order minimums, and validity schedules"
              isStaged={stagedSections.has('coupons')}
              itemCount={coupons.length}
              onSaveSection={handleSaveCouponsSection}
              feedbackMessage={sectionSaveFeedback['coupons']}
              primaryAction={
                canManageCoupons ? (
                  <button
                    onClick={handleOpenCreateCoupon}
                    className="btn btn-primary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    <Plus size={15} /> Create New Coupon
                  </button>
                ) : undefined
              }
            />

            {couponSuccessMsg && (
              <div
                style={{
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  color: '#065F46',
                  padding: '0.75rem 1rem',
                  borderRadius: '8px',
                  marginBottom: '1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontWeight: 600,
                  fontSize: '0.88rem',
                }}
              >
                <CheckCircle2 size={18} /> {couponSuccessMsg}
              </div>
            )}

            {/* Metrics */}
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
              <div className="card" style={{ padding: '1.25rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)', fontWeight: 600 }}>Total Configured Coupons</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--slate-900)', margin: '0.2rem 0' }}>
                  {coupons.length}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>Promotions across system</div>
              </div>

              <div className="card" style={{ padding: '1.25rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)', fontWeight: 600 }}>Active Coupons</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#10B981', margin: '0.2rem 0' }}>
                  {coupons.filter((c) => c.isActive !== false && (!c.expiryDate || new Date(c.expiryDate).getTime() >= Date.now())).length}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>Live & eligible at checkout</div>
              </div>

              <div className="card" style={{ padding: '1.25rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)', fontWeight: 600 }}>Total Redemptions</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#2563EB', margin: '0.2rem 0' }}>
                  {coupons.reduce((sum, c) => sum + (c.usageCount || 0), 0)}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>Customer checkout applications</div>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="card" style={{ padding: '0.75rem 1.25rem', background: '#FFFFFF', marginBottom: '1.5rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--slate-600)', marginRight: '0.5rem' }}>
                Filter:
              </div>
              {(['all', 'active', 'inactive', 'expired'] as const).map((filterMode) => (
                <button
                  key={filterMode}
                  onClick={() => setCouponFilter(filterMode)}
                  className="btn btn-sm"
                  style={{
                    background: couponFilter === filterMode ? 'var(--primary)' : 'var(--slate-100)',
                    color: couponFilter === filterMode ? '#FFF' : 'var(--slate-700)',
                    border: 'none',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    textTransform: 'capitalize',
                  }}
                >
                  {filterMode}
                </button>
              ))}
            </div>

            {/* Select All Toolbar */}
            <div
              className="card"
              style={{
                padding: '0.65rem 1rem',
                background: '#FFFFFF',
                marginBottom: '1.25rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem',
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  checked={filteredCoupons.length > 0 && selectedCouponIds.length === filteredCoupons.length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedCouponIds(filteredCoupons.map((c) => c.id || c.code));
                    } else {
                      setSelectedCouponIds([]);
                    }
                  }}
                />
                <span>Select All Coupons ({filteredCoupons.length})</span>
              </label>
              {selectedCouponIds.length > 0 && (
                <span style={{ fontSize: '0.82rem', color: 'var(--primary)', fontWeight: 700 }}>
                  {selectedCouponIds.length} of {filteredCoupons.length} selected
                </span>
              )}
            </div>

            {/* Coupons List / Cards */}
            {filteredCoupons.length === 0 ? (
              <div
                className="card"
                style={{
                  padding: '3.5rem 1.5rem',
                  textAlign: 'center',
                  background: '#FFFFFF',
                  color: 'var(--slate-500)',
                }}
              >
                <Tag size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
                <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--slate-800)' }}>
                  No Coupons Found
                </div>
                <p style={{ fontSize: '0.82rem', marginTop: '0.25rem' }}>
                  {coupons.length === 0
                    ? 'No promotional coupons have been created yet. Click "+ Create New Coupon" to configure your first discount code.'
                    : 'No coupons match the selected filter.'}
                </p>
                {canManageCoupons && (
                  <button
                    onClick={handleOpenCreateCoupon}
                    className="btn btn-primary btn-sm"
                    style={{ marginTop: '1rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                  >
                    <Plus size={14} /> Create Coupon
                  </button>
                )}
              </div>
            ) : (
              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.25rem' }}>
                {filteredCoupons.map((c) => {
                  const isExpired = c.expiryDate ? new Date(c.expiryDate).getTime() < Date.now() : false;
                  const isInactive = c.isActive === false;
                  const isSelected = selectedCouponIds.includes(c.id || c.code);

                  return (
                    <div
                      key={c.id || c.code}
                      className="card"
                      style={{
                        padding: '1.25rem',
                        background: '#FFFFFF',
                        border: isSelected
                          ? '2px solid var(--primary)'
                          : isExpired
                          ? '1px solid var(--border-color)'
                          : isInactive
                          ? '1px dashed var(--slate-300)'
                          : '1px solid rgba(16, 185, 129, 0.3)',
                        borderRadius: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        <div className="flex justify-between items-start" style={{ marginBottom: '0.75rem' }}>
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--primary)' }}
                              checked={isSelected}
                              onChange={() => {
                                const key = c.id || c.code;
                                setSelectedCouponIds((prev) =>
                                  prev.includes(key) ? prev.filter((id) => id !== key) : [...prev, key]
                                );
                              }}
                            />
                            <span
                              style={{
                                background: 'var(--slate-900)',
                                color: '#FFFFFF',
                                fontWeight: 800,
                                fontSize: '0.95rem',
                                padding: '0.3rem 0.75rem',
                                borderRadius: '6px',
                                letterSpacing: '0.05em',
                                fontFamily: 'monospace',
                              }}
                            >
                              {c.code}
                            </span>
                          </div>

                          <div>
                            {isExpired ? (
                              <span className="badge badge-red" style={{ fontSize: '0.7rem' }}>
                                EXPIRED
                              </span>
                            ) : isInactive ? (
                              <span className="badge badge-amber" style={{ fontSize: '0.7rem' }}>
                                DISABLED
                              </span>
                            ) : (
                              <span className="badge badge-green" style={{ fontSize: '0.7rem' }}>
                                ACTIVE
                              </span>
                            )}
                          </div>
                        </div>

                        <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--primary)', marginBottom: '0.25rem' }}>
                          {c.discountType === 'percent' ? `${c.value}% OFF` : `₹${c.value} FLAT OFF`}
                          {c.maxDiscountAmount && c.discountType === 'percent' && (
                            <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)', fontWeight: 500, marginLeft: '0.4rem' }}>
                              (Capped at ₹{c.maxDiscountAmount})
                            </span>
                          )}
                        </div>

                        <p style={{ fontSize: '0.82rem', color: 'var(--slate-600)', marginBottom: '0.75rem', minHeight: '36px' }}>
                          {c.description || 'Promotional coupon applicable on qualified order totals.'}
                        </p>

                        <div
                          style={{
                            background: 'var(--slate-50)',
                            borderRadius: '8px',
                            padding: '0.6rem 0.75rem',
                            fontSize: '0.75rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.25rem',
                            marginBottom: '1rem',
                          }}
                        >
                          <div className="flex justify-between">
                            <span style={{ color: 'var(--slate-500)' }}>Min Cart Value:</span>
                            <strong>₹{c.minOrderValue.toLocaleString('en-IN')}</strong>
                          </div>
                          <div className="flex justify-between">
                            <span style={{ color: 'var(--slate-500)' }}>Validity:</span>
                            <span>
                              {c.startDate ? new Date(c.startDate).toLocaleDateString('en-IN') : 'Anytime'} →{' '}
                              {c.expiryDate ? new Date(c.expiryDate).toLocaleDateString('en-IN') : 'No Expiry'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span style={{ color: 'var(--slate-500)' }}>Redemptions:</span>
                            <span>
                              <strong>{c.usageCount || 0}</strong>
                              {c.usageLimit ? ` / ${c.usageLimit} limit` : ' (Unlimited)'}
                            </span>
                          </div>
                          {c.createdBy && (
                            <div className="flex justify-between">
                              <span style={{ color: 'var(--slate-500)' }}>Created By:</span>
                              <span style={{ color: 'var(--slate-700)' }}>{c.createdBy}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Controls */}
                      {canManageCoupons && (
                        <div
                          className="flex justify-between items-center"
                          style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}
                        >
                          <button
                            onClick={() => handleToggleCoupon(c.id || c.code)}
                            className="btn btn-sm"
                            style={{
                              background: c.isActive !== false ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                              color: c.isActive !== false ? '#DC2626' : '#059669',
                              border: 'none',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                            }}
                          >
                            {c.isActive !== false ? 'Disable' : 'Enable'}
                          </button>

                          <div className="flex gap-2">
                            <button
                              onClick={() => handleOpenEditCoupon(c)}
                              className="btn btn-secondary btn-sm"
                              style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem' }}
                            >
                              <Edit size={13} /> Edit
                            </button>
                            <button
                              onClick={() => handleDeleteCoupon(c.id || c.code)}
                              className="btn btn-sm"
                              style={{
                                background: 'rgba(239, 68, 68, 0.1)',
                                color: 'var(--danger)',
                                border: '1px solid rgba(239, 68, 68, 0.2)',
                                display: 'flex',
                                alignItems: 'center',
                                padding: '0.3rem 0.5rem',
                              }}
                              title="Delete Coupon"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <BulkActionBar
              selectedCount={selectedCouponIds.length}
              totalCount={filteredCoupons.length}
              itemLabel="coupons"
              onSelectAll={() => setSelectedCouponIds(filteredCoupons.map((c) => c.id || c.code))}
              onDeselectAll={() => setSelectedCouponIds([])}
              onConfirmDelete={handleBulkDeleteCoupons}
              isDeleting={isBulkDeleting}
            />
          </div>
        )}

        {/* 7. Staff Governance & Super Admin Approvals Tab */}
        {activeTab === 'approvals' && (
          <div>
            <div className="flex justify-between items-center" style={{ marginBottom: '1.5rem' }}>
              <div>
                <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  Admin Staff Governance & Approvals
                </h2>
                <p style={{ fontSize: '0.85rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  Super Admin approval workflow for staff registration requests and security access control
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className={`badge ${isSuperAdmin ? 'badge-purple' : 'badge-blue'}`} style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}>
                  {isSuperAdmin ? '👑 Super Admin Authority Active' : 'Staff View'}
                </span>
              </div>
            </div>

            {/* Governance Authority Banner */}
            <div
              style={{
                background: isSuperAdmin
                  ? 'linear-gradient(135deg, rgba(147, 51, 234, 0.1) 0%, rgba(30, 41, 59, 0.05) 100%)'
                  : 'rgba(245, 158, 11, 0.1)',
                border: isSuperAdmin ? '1px solid rgba(147, 51, 234, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)',
                borderRadius: '12px',
                padding: '1.25rem',
                marginBottom: '2rem',
                display: 'flex',
                gap: '1rem',
                alignItems: 'flex-start',
              }}
            >
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '8px',
                  background: isSuperAdmin ? 'var(--primary)' : '#F59E0B',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                  flexShrink: 0,
                }}
              >
                {isSuperAdmin ? <ShieldCheck size={22} /> : <Lock size={22} />}
              </div>
              <div style={{ fontSize: '0.88rem', lineHeight: '1.5' }}>
                <div style={{ fontWeight: 800, color: 'var(--slate-900)', fontSize: '0.95rem', marginBottom: '0.2rem' }}>
                  {isSuperAdmin
                    ? 'Super Admin Approval Desk is Active'
                    : 'Restricted Governance Privilege Notice'}
                </div>
                <div style={{ color: 'var(--slate-600)' }}>
                  {isSuperAdmin
                    ? 'As the Super Admin, you have supreme authority to review incoming staff registration requests, verify departmental credentials, and grant operational portal access.'
                    : 'Only the Super Admin (@superadmin) holds authorization rights to approve or reject new administrative personnel. You can view the roster below.'}
                </div>
              </div>
            </div>

            {/* Metrics */}
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
              <div className="card" style={{ padding: '1.25rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)', fontWeight: 600 }}>Total Registered Staff</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--slate-900)', margin: '0.2rem 0' }}>
                  {adminUsers.length}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>System personnel database</div>
              </div>

              <div className="card" style={{ padding: '1.25rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)', fontWeight: 600 }}>Active & Approved Admins</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#10B981', margin: '0.2rem 0' }}>
                  {adminUsers.filter((u) => u.status === 'approved').length}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>Authorized to access console</div>
              </div>

              <div className="card" style={{ padding: '1.25rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)', fontWeight: 600 }}>Pending Super Admin Approval</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#D97706', margin: '0.2rem 0' }}>
                  {pendingAdminRequests}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>
                  {pendingAdminRequests > 0 ? 'Requires immediate review' : 'All requests processed'}
                </div>
              </div>

              <div className="card" style={{ padding: '1.25rem', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)', fontWeight: 600 }}>Rejected / Suspended</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#EF4444', margin: '0.2rem 0' }}>
                  {adminUsers.filter((u) => u.status === 'rejected').length}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>Denied authorization</div>
              </div>
            </div>

            {/* 1. Pending Approvals Section */}
            <div style={{ marginBottom: '2.5rem' }}>
              <div className="flex items-center justify-between" style={{ marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--slate-900)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Clock size={20} className="text-amber-500" />
                  Pending Staff Authorization Requests ({pendingAdminRequests})
                </h3>
                {pendingAdminRequests > 0 && (
                  <span className="badge badge-amber" style={{ fontSize: '0.75rem' }}>
                    Super Admin Action Required
                  </span>
                )}
              </div>

              {pendingAdminRequests === 0 ? (
                <div
                  className="card"
                  style={{
                    padding: '2.5rem 1.5rem',
                    textAlign: 'center',
                    background: '#FFFFFF',
                    color: 'var(--slate-500)',
                  }}
                >
                  <CheckCircle2 size={36} className="text-emerald-500" style={{ margin: '0 auto 0.75rem' }} />
                  <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--slate-800)' }}>
                    No Pending Staff Requests
                  </div>
                  <p style={{ fontSize: '0.82rem', marginTop: '0.25rem' }}>
                    All administrative staff registrations have been reviewed. New registration requests will appear here for Super Admin approval.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {adminUsers
                    .filter((u) => u.status === 'pending')
                    .map((applicant) => (
                      <div
                        key={applicant.id}
                        className="card"
                        style={{
                          padding: '1.5rem',
                          background: '#FFFFFF',
                          border: '1.5px solid #F59E0B',
                          borderRadius: '12px',
                          boxShadow: '0 4px 15px rgba(245, 158, 11, 0.08)',
                        }}
                      >
                        <div className="flex justify-between items-start flex-wrap gap-3" style={{ marginBottom: '1rem' }}>
                          <div>
                            <div className="flex items-center gap-2">
                              <span style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                                {applicant.name}
                              </span>
                              <span style={{ fontSize: '0.82rem', color: '#9333EA', fontWeight: 700, background: 'rgba(147, 51, 234, 0.1)', padding: '0.15rem 0.5rem', borderRadius: '6px' }}>
                                @{applicant.userId}
                              </span>
                              <span className="badge badge-amber" style={{ fontSize: '0.72rem' }}>
                                PENDING APPROVAL
                              </span>
                            </div>
                            <div style={{ fontSize: '0.82rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                              Work Email: <span style={{ color: 'var(--slate-700)', fontWeight: 600 }}>{applicant.email}</span>
                            </div>
                          </div>

                          <div style={{ fontSize: '0.78rem', color: 'var(--slate-400)', textAlign: 'right' }}>
                            Applied on: {new Date(applicant.registeredAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>

                        <div
                          className="grid"
                          style={{
                            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                            gap: '1rem',
                            padding: '1rem',
                            background: 'var(--slate-50)',
                            borderRadius: '8px',
                            fontSize: '0.82rem',
                            marginBottom: '1.25rem',
                          }}
                        >
                          <div>
                            <span style={{ color: 'var(--slate-500)', display: 'block', fontSize: '0.72rem' }}>
                              Department
                            </span>
                            <strong style={{ color: 'var(--slate-800)' }}>{applicant.department}</strong>
                          </div>

                          <div>
                            <span style={{ color: 'var(--slate-500)', display: 'block', fontSize: '0.72rem' }}>
                              Requested Security Role
                            </span>
                            <strong style={{ color: 'var(--slate-800)', textTransform: 'capitalize' }}>
                              {applicant.role.replace('_', ' ')}
                            </strong>
                          </div>

                          <div>
                            <span style={{ color: 'var(--slate-500)', display: 'block', fontSize: '0.72rem' }}>
                              Access Level
                            </span>
                            <strong style={{ color: '#2563EB' }}>
                              {applicant.role === 'catalog_manager' ? 'Catalog, Products & Slabbing' : 'Fulfillment, Orders & Dispatch'}
                            </strong>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex justify-between items-center flex-wrap gap-3" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
                          <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                            🛡️ Super Admin authorization will enable this user to log in with password.
                          </div>

                          <div className="flex gap-2">
                            <button
                              onClick={() => handleRejectAdmin(applicant.id)}
                              className="btn btn-outline-b2b btn-sm"
                              style={{ color: '#EF4444', borderColor: '#FCA5A5' }}
                            >
                              <UserX size={15} /> Reject Request
                            </button>
                            <button
                              onClick={() => handleApproveAdmin(applicant.id)}
                              className="btn btn-primary btn-sm"
                              style={{ background: '#10B981', borderColor: '#10B981' }}
                            >
                              <UserCheck size={15} /> Approve Staff Access
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* 2. Authorized Staff Directory */}
            <div>
              <div className="flex items-center justify-between" style={{ marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--slate-900)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <ShieldCheck size={20} className="text-emerald-600" />
                  Authorized Administrative Personnel ({adminUsers.filter((u) => u.status === 'approved').length})
                </h3>
              </div>

              <div className="card" style={{ background: '#FFFFFF', padding: '0', overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--slate-50)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                        <th style={{ padding: '0.85rem 0.6rem', width: '44px', textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                            checked={
                              adminUsers.filter((u) => u.role !== 'super_admin' && u.id !== 'adm_super_01' && u.userId !== 'kogniti14').length > 0 &&
                              selectedAdminStaffIds.length === adminUsers.filter((u) => u.role !== 'super_admin' && u.id !== 'adm_super_01' && u.userId !== 'kogniti14').length
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedAdminStaffIds(
                                  adminUsers
                                    .filter((u) => u.role !== 'super_admin' && u.id !== 'adm_super_01' && u.userId !== 'kogniti14')
                                    .map((u) => u.id)
                                );
                              } else {
                                setSelectedAdminStaffIds([]);
                              }
                            }}
                            title="Select All Eligible Staff"
                          />
                        </th>
                        <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>Administrator</th>
                        <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>User ID</th>
                        <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>Department</th>
                        <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>Role</th>
                        <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>Operational Permissions</th>
                        <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>Approval Status</th>
                        <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>Authorized By</th>
                        <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adminUsers
                        .filter((u) => u.status === 'approved')
                        .map((staff) => {
                          const isSuperAdminStaff = staff.role === 'super_admin' || staff.id === 'adm_super_01' || staff.userId === 'kogniti14';
                          return (
                            <tr key={staff.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '0.85rem 0.6rem', width: '44px', textAlign: 'center' }}>
                                {isSuperAdminStaff ? (
                                  <span title="Master Super Admin (Protected)" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#9333EA' }}>
                                    <Shield size={16} />
                                  </span>
                                ) : (
                                  <input
                                    type="checkbox"
                                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                                    checked={selectedAdminStaffIds.includes(staff.id)}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedAdminStaffIds((prev) => [...prev, staff.id]);
                                      } else {
                                        setSelectedAdminStaffIds((prev) => prev.filter((id) => id !== staff.id));
                                      }
                                    }}
                                  />
                                )}
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <div style={{ fontWeight: 700, color: 'var(--slate-900)' }}>{staff.name}</div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)' }}>{staff.email}</div>
                              </td>
                            <td style={{ padding: '0.85rem 1rem' }}>
                              <code style={{ background: 'var(--slate-100)', padding: '0.15rem 0.4rem', borderRadius: '4px', fontWeight: 600 }}>
                                @{staff.userId}
                              </code>
                            </td>
                            <td style={{ padding: '0.85rem 1rem', color: 'var(--slate-700)' }}>
                              {staff.department}
                            </td>
                            <td style={{ padding: '0.85rem 1rem' }}>
                              <span
                                className={`badge ${staff.role === 'super_admin' ? 'badge-purple' : 'badge-blue'}`}
                                style={{ fontSize: '0.72rem' }}
                              >
                                {staff.role === 'super_admin' ? '👑 Super Admin' : staff.role.replace('_', ' ')}
                              </span>
                            </td>
                            <td style={{ padding: '0.85rem 1rem' }}>
                              {staff.role === 'super_admin' ? (
                                <span style={{ fontSize: '0.75rem', color: '#9333EA', fontWeight: 700 }}>
                                  👑 Root (Unrestricted)
                                </span>
                              ) : (
                                <div className="flex flex-col gap-1.5" style={{ fontSize: '0.72rem' }}>
                                  <label
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.4rem',
                                      cursor: isSuperAdmin ? 'pointer' : 'default',
                                      fontWeight: staff.permissions?.canManageCoupons ? 700 : 500,
                                      color: staff.permissions?.canManageCoupons ? '#059669' : 'var(--slate-500)',
                                    }}
                                    onClick={() => isSuperAdmin && handleToggleStaffPermission(staff.id, 'canManageCoupons')}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(staff.permissions?.canManageCoupons)}
                                      disabled={!isSuperAdmin}
                                      readOnly
                                      style={{ cursor: isSuperAdmin ? 'pointer' : 'default' }}
                                    />
                                    Manage Coupons
                                  </label>

                                  <label
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.4rem',
                                      cursor: isSuperAdmin ? 'pointer' : 'default',
                                      fontWeight: staff.permissions?.canConfirmOrders ? 700 : 500,
                                      color: staff.permissions?.canConfirmOrders ? '#059669' : 'var(--slate-500)',
                                    }}
                                    onClick={() => isSuperAdmin && handleToggleStaffPermission(staff.id, 'canConfirmOrders')}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(staff.permissions?.canConfirmOrders)}
                                      disabled={!isSuperAdmin}
                                      readOnly
                                      style={{ cursor: isSuperAdmin ? 'pointer' : 'default' }}
                                    />
                                    Confirm Orders
                                  </label>

                                  <label
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.4rem',
                                      cursor: isSuperAdmin ? 'pointer' : 'default',
                                      fontWeight: staff.permissions?.canRejectOrders ? 700 : 500,
                                      color: staff.permissions?.canRejectOrders ? '#DC2626' : 'var(--slate-500)',
                                    }}
                                    onClick={() => isSuperAdmin && handleToggleStaffPermission(staff.id, 'canRejectOrders')}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(staff.permissions?.canRejectOrders)}
                                      disabled={!isSuperAdmin}
                                      readOnly
                                      style={{ cursor: isSuperAdmin ? 'pointer' : 'default' }}
                                    />
                                    Reject Orders
                                  </label>

                                  <div style={{ height: '1px', backgroundColor: 'var(--slate-200)', margin: '0.2rem 0' }} />

                                  <label
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.4rem',
                                      cursor: isSuperAdmin ? 'pointer' : 'default',
                                      fontWeight: staff.permissions?.canManageStories ? 700 : 500,
                                      color: staff.permissions?.canManageStories ? '#059669' : 'var(--slate-500)',
                                    }}
                                    onClick={() => isSuperAdmin && handleToggleStaffPermission(staff.id, 'canManageStories')}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(staff.permissions?.canManageStories)}
                                      disabled={!isSuperAdmin}
                                      readOnly
                                      style={{ cursor: isSuperAdmin ? 'pointer' : 'default' }}
                                    />
                                    Stories (Image/PDF)
                                  </label>

                                  <label
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.4rem',
                                      cursor: isSuperAdmin ? 'pointer' : 'default',
                                      fontWeight: staff.permissions?.canUploadCertifications ? 700 : 500,
                                      color: staff.permissions?.canUploadCertifications ? '#059669' : 'var(--slate-500)',
                                    }}
                                    onClick={() => isSuperAdmin && handleToggleStaffPermission(staff.id, 'canUploadCertifications')}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(staff.permissions?.canUploadCertifications)}
                                      disabled={!isSuperAdmin}
                                      readOnly
                                      style={{ cursor: isSuperAdmin ? 'pointer' : 'default' }}
                                    />
                                    Upload Certifications
                                  </label>

                                  <label
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.4rem',
                                      cursor: isSuperAdmin ? 'pointer' : 'default',
                                      fontWeight: staff.permissions?.canEditCertifications ? 700 : 500,
                                      color: staff.permissions?.canEditCertifications ? '#0284C7' : 'var(--slate-500)',
                                    }}
                                    onClick={() => isSuperAdmin && handleToggleStaffPermission(staff.id, 'canEditCertifications')}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(staff.permissions?.canEditCertifications)}
                                      disabled={!isSuperAdmin}
                                      readOnly
                                      style={{ cursor: isSuperAdmin ? 'pointer' : 'default' }}
                                    />
                                    Edit Certifications
                                  </label>

                                  <label
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.4rem',
                                      cursor: isSuperAdmin ? 'pointer' : 'default',
                                      fontWeight: staff.permissions?.canDeleteCertifications ? 700 : 500,
                                      color: staff.permissions?.canDeleteCertifications ? '#DC2626' : 'var(--slate-500)',
                                    }}
                                    onClick={() => isSuperAdmin && handleToggleStaffPermission(staff.id, 'canDeleteCertifications')}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(staff.permissions?.canDeleteCertifications)}
                                      disabled={!isSuperAdmin}
                                      readOnly
                                      style={{ cursor: isSuperAdmin ? 'pointer' : 'default' }}
                                    />
                                    Delete Certifications
                                  </label>
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '0.85rem 1rem' }}>
                              <span className="badge badge-green" style={{ fontSize: '0.72rem' }}>
                                ✓ ACTIVE & APPROVED
                              </span>
                            </td>
                            <td style={{ padding: '0.85rem 1rem', fontSize: '0.75rem', color: 'var(--slate-500)' }}>
                              {staff.role === 'super_admin' ? (
                                <strong style={{ color: '#9333EA' }}>Permanent Root</strong>
                              ) : (
                                <div>
                                  By: <strong>@{staff.approvedBy || 'superadmin'}</strong>
                                  <div style={{ color: 'var(--slate-400)' }}>
                                    {staff.approvedAt ? new Date(staff.approvedAt).toLocaleDateString('en-IN') : 'Verified'}
                                  </div>
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                              {isSuperAdminStaff ? (
                                <span style={{ fontSize: '0.75rem', color: '#9333EA', fontWeight: 600 }}>Root Account</span>
                              ) : (
                                <button
                                  onClick={() => handleDeleteSingleAdminUser(staff.id, staff.name)}
                                  disabled={isBulkDeleting}
                                  style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#DC2626',
                                    cursor: 'pointer',
                                    padding: '0.35rem',
                                    borderRadius: '4px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    transition: 'all 0.15s ease',
                                  }}
                                  title={`Delete staff user ${staff.name}`}
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <BulkActionBar
                selectedCount={selectedAdminStaffIds.length}
                totalCount={adminUsers.filter((u) => u.status === 'approved' && u.role !== 'super_admin' && u.id !== 'adm_super_01' && u.userId !== 'kogniti14').length}
                onSelectAll={() => {
                  setSelectedAdminStaffIds(
                    adminUsers
                      .filter((u) => u.status === 'approved' && u.role !== 'super_admin' && u.id !== 'adm_super_01' && u.userId !== 'kogniti14')
                      .map((u) => u.id)
                  );
                }}
                onDeselectAll={() => setSelectedAdminStaffIds([])}
                onBulkDelete={handleBulkDeleteAdminStaff}
                isProcessing={isBulkDeleting}
                label="staff members"
              />
            </div>
          </div>
        )}

        {/* 7b. Order Cancellation Management Tab (Dual-tier B2B & B2C Review) */}
        {activeTab === 'cancellations' && (
          <CancellationManagement
            isSuperAdmin={isSuperAdmin}
            currentAdminUser={currentAdminUser}
            b2cOrders={b2cOrders}
            b2bOrders={b2bOrders}
            onRefresh={onRefresh}
          />
        )}

        {/* 8. User Credentials & Master Security Hub Tab */}
        {activeTab === 'credentials' && (
          <div>
            {/* Header */}
            <div className="flex justify-between items-center flex-wrap gap-4" style={{ marginBottom: '1.5rem' }}>
              <div>
                <div className="flex items-center gap-2">
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '8px',
                      background: 'linear-gradient(135deg, #9333EA 0%, #7E22CE 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#FFF',
                    }}
                  >
                    <KeyRound size={20} />
                  </div>
                  <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                    Enterprise Credential Control & Master Security Hub
                  </h2>
                </div>
                <p style={{ color: 'var(--slate-500)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
                  Super Admin authorization center: inspect cleartext credentials, edit user identifiers, directly override passwords, and trigger verified OTP resets across all system accounts.
                </p>
              </div>

              {isSuperAdmin && (
                <button
                  onClick={() => {
                    setSuperAdminCurrentPassword('');
                    setSuperAdminNewPassword('');
                    setSuperAdminConfirmPassword('');
                    setSuperAdminPassError(null);
                    setSuperAdminPassSuccess(null);
                    setShowChangeSuperAdminPasswordModal(true);
                  }}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <Lock size={15} /> Change Super Admin Password
                </button>
              )}
            </div>

            {/* Notification Banner if action performed */}
            {credSuccessMsg && (
              <div
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  color: '#065F46',
                  padding: '0.85rem 1.25rem',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '1.5rem',
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                }}
              >
                <CheckCircle2 size={18} className="text-emerald-600" />
                <strong>{credSuccessMsg}</strong>
              </div>
            )}

            {/* Firebase Live Auth Status Banner */}
            <div
              style={{
                background: isFirebaseConfigured() ? 'rgba(16, 185, 129, 0.08)' : 'rgba(59, 130, 246, 0.08)',
                border: isFirebaseConfigured() ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(59, 130, 246, 0.25)',
                borderRadius: 'var(--radius-md)',
                padding: '0.85rem 1.25rem',
                marginBottom: '1.25rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem',
              }}
            >
              <div className="flex items-center gap-2.5">
                <ShieldCheck size={20} style={{ color: isFirebaseConfigured() ? '#10B981' : '#F59E0B' }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--slate-800)' }}>
                    Firebase Authentication Engine: {isFirebaseConfigured() ? '⚡ Production Live Mode' : '⚙️ Environment Setup Required'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)' }}>
                    {isFirebaseConfigured()
                      ? 'Connected to Google Firebase Cloud Auth. Email/Password, Google Sign-In popups, and secure resets active.'
                      : 'Provide your Firebase project credentials in .env (VITE_FIREBASE_API_KEY, etc.) to activate live cloud auth.'}
                  </div>
                </div>
              </div>
              <span
                className={`badge ${isFirebaseConfigured() ? 'badge-green' : 'badge-amber'}`}
                style={{ fontSize: '0.72rem', padding: '0.3rem 0.6rem' }}
              >
                {isFirebaseConfigured() ? 'Firebase 12.19.0 Live' : 'Keys Pending in .env'}
              </span>
            </div>

            {/* Super Admin Rights Notice Card */}
            <div
              className="card"
              style={{
                marginBottom: '1.5rem',
                padding: '1.25rem',
                background: 'linear-gradient(135deg, rgba(147, 51, 234, 0.08) 0%, rgba(79, 70, 229, 0.05) 100%)',
                border: '1px solid rgba(147, 51, 234, 0.25)',
                display: 'flex',
                alignItems: 'center',
                gap: '1rem',
              }}
            >
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #9333EA 0%, #7E22CE 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFF',
                  flexShrink: 0,
                }}
              >
                <Shield size={22} />
              </div>
              <div style={{ flex: 1, fontSize: '0.85rem', color: 'var(--slate-700)' }}>
                <strong style={{ color: '#9333EA', fontSize: '0.92rem' }}>
                  {isSuperAdmin ? 'Elevated Governance Privilege Enabled' : 'Auditor / Staff Visibility Mode'}
                </strong>
                <div style={{ marginTop: '0.2rem', color: 'var(--slate-600)' }}>
                  {isSuperAdmin
                    ? 'You have complete visibility rights to reveal passwords, reassign login IDs, and perform cryptographic password resets on any administrative staff member, corporate B2B procurement account, or retail customer.'
                    : 'Credential modification and cleartext disclosure rights are restricted to the Super Admin (@superadmin).'}
                </div>
              </div>
            </div>

            {/* Filters & Search Toolbar */}
            <div
              className="flex justify-between items-center flex-wrap gap-3"
              style={{ marginBottom: '1.25rem' }}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setCredFilter('all')}
                  className={`btn btn-sm ${credFilter === 'all' ? 'btn-primary' : 'btn-outline'}`}
                  style={{ borderRadius: 'var(--radius-full)' }}
                >
                  All Accounts ({adminUsers.length + businesses.length + b2cUsers.length})
                </button>
                <button
                  onClick={() => setCredFilter('admin')}
                  className={`btn btn-sm ${credFilter === 'admin' ? 'btn-primary' : 'btn-outline'}`}
                  style={{ borderRadius: 'var(--radius-full)' }}
                >
                  🛡️ Admin Staff ({adminUsers.length})
                </button>
                <button
                  onClick={() => setCredFilter('b2b')}
                  className={`btn btn-sm ${credFilter === 'b2b' ? 'btn-primary' : 'btn-outline'}`}
                  style={{ borderRadius: 'var(--radius-full)' }}
                >
                  🏢 B2B Corporate ({businesses.length})
                </button>
                <button
                  onClick={() => setCredFilter('b2c')}
                  className={`btn btn-sm ${credFilter === 'b2c' ? 'btn-primary' : 'btn-outline'}`}
                  style={{ borderRadius: 'var(--radius-full)' }}
                >
                  🛍️ B2C Customers ({b2cUsers.length})
                </button>
              </div>

              <div style={{ position: 'relative', width: '280px' }}>
                <Search
                  size={16}
                  style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--slate-400)' }}
                />
                <input
                  type="text"
                  placeholder="Search user, ID, email..."
                  value={credSearch}
                  onChange={(e) => setCredSearch(e.target.value)}
                  className="form-input"
                  style={{ paddingLeft: '36px', height: '36px', fontSize: '0.85rem' }}
                />
              </div>
            </div>

            {/* Consolidated User Credentials Table */}
            <div className="card" style={{ padding: 0, overflow: 'hidden', background: '#FFFFFF' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr
                      style={{
                        background: 'var(--slate-50)',
                        borderBottom: '1px solid var(--border-color)',
                        textAlign: 'left',
                      }}
                    >
                      <th style={{ padding: '0.85rem 0.6rem', width: '44px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                          checked={
                            allSelectableCreds.length > 0 &&
                            selectedCredIds.length === allSelectableCreds.length
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedCredIds(allSelectableCreds);
                            } else {
                              setSelectedCredIds([]);
                            }
                          }}
                          title="Select All Accounts"
                        />
                      </th>
                      <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>
                        User / Entity
                      </th>
                      <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>
                        Account Type
                      </th>
                      <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>
                        Primary Login ID / Identifier
                      </th>
                      <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>
                        Password (Show / Hide Rights)
                      </th>
                      <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700 }}>
                        Status
                      </th>
                      <th style={{ padding: '0.85rem 1rem', color: 'var(--slate-600)', fontWeight: 700, textAlign: 'right' }}>
                        Super Admin Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* 1. Admins */}
                    {(credFilter === 'all' || credFilter === 'admin') &&
                      adminUsers
                        .filter((u) => {
                          if (!credSearch.trim()) return true;
                          const q = credSearch.toLowerCase();
                          return (
                            u.name.toLowerCase().includes(q) ||
                            u.userId.toLowerCase().includes(q) ||
                            u.email.toLowerCase().includes(q)
                          );
                        })
                        .map((u) => {
                          const isRevealed = !!revealedPasswords[`admin_${u.id}`];
                          const pwd = u.password || 'AdminOps@123';
                          const isSuperAdminUser = u.role === 'super_admin' || u.id === 'adm_super_01' || u.userId === 'kogniti14';
                          return (
                            <tr key={`admin_${u.id}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '0.85rem 0.6rem', width: '44px', textAlign: 'center' }}>
                                {isSuperAdminUser ? (
                                  <span title="Master Super Admin (Protected)" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#9333EA' }}>
                                    <Shield size={16} />
                                  </span>
                                ) : (
                                  <input
                                    type="checkbox"
                                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                                    checked={selectedCredIds.some((c) => c.id === u.id && c.type === 'admin')}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedCredIds((prev) => [...prev, { id: u.id, type: 'admin' }]);
                                      } else {
                                        setSelectedCredIds((prev) => prev.filter((c) => !(c.id === u.id && c.type === 'admin')));
                                      }
                                    }}
                                  />
                                )}
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <div style={{ fontWeight: 700, color: 'var(--slate-900)' }}>{u.name}</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>
                                  Dept: {u.department}
                                </div>
                                {u.firebaseUid && (
                                  <div style={{ fontSize: '0.68rem', color: '#9333EA', marginTop: '0.2rem' }}>
                                    🔥 Firebase UID: <code style={{ fontSize: '0.65rem' }}>{u.firebaseUid.slice(0, 10)}...</code>
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <span
                                  className={`badge ${u.role === 'super_admin' ? 'badge-purple' : 'badge-blue'}`}
                                  style={{ fontSize: '0.72rem' }}
                                >
                                  {u.role === 'super_admin' ? '👑 Super Admin' : u.role.replace('_', ' ')}
                                </span>
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <code
                                  style={{
                                    background: 'var(--slate-100)',
                                    padding: '0.2rem 0.5rem',
                                    borderRadius: '4px',
                                    fontWeight: 700,
                                    color: '#9333EA',
                                  }}
                                >
                                  @{u.userId}
                                </code>
                                <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', marginTop: '0.15rem' }}>
                                  {u.email}
                                </div>
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <div className="flex items-center gap-2">
                                  {isRevealed ? (
                                    <span
                                      style={{
                                        fontFamily: 'monospace',
                                        fontSize: '0.85rem',
                                        fontWeight: 700,
                                        color: '#047857',
                                        background: '#D1FAE5',
                                        padding: '0.2rem 0.5rem',
                                        borderRadius: '4px',
                                      }}
                                    >
                                      {pwd}
                                    </span>
                                  ) : (
                                    <span
                                      style={{
                                        letterSpacing: '2px',
                                        color: 'var(--slate-400)',
                                        fontSize: '0.9rem',
                                      }}
                                    >
                                      ••••••••••••
                                    </span>
                                  )}

                                  <button
                                    onClick={() => handleTogglePasswordReveal(`admin_${u.id}`)}
                                    className="btn btn-sm"
                                    style={{
                                      padding: '0.25rem 0.5rem',
                                      background: 'var(--slate-100)',
                                      color: 'var(--slate-600)',
                                    }}
                                    title={isRevealed ? 'Hide Password' : 'Show Password'}
                                  >
                                    {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                                  </button>

                                  {isRevealed && (
                                    <button
                                      onClick={() => handleCopyPassword(`admin_${u.id}`, pwd)}
                                      className="btn btn-sm"
                                      style={{
                                        padding: '0.25rem 0.5rem',
                                        background: copiedId === `admin_${u.id}` ? '#D1FAE5' : 'var(--slate-100)',
                                        color: copiedId === `admin_${u.id}` ? '#047857' : 'var(--slate-600)',
                                      }}
                                      title="Copy Password"
                                    >
                                      {copiedId === `admin_${u.id}` ? <Check size={13} /> : <Copy size={13} />}
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <span
                                  className={`badge ${
                                    u.status === 'approved'
                                      ? 'badge-green'
                                      : u.status === 'pending'
                                      ? 'badge-amber'
                                      : 'badge-dark'
                                  }`}
                                  style={{ fontSize: '0.7rem' }}
                                >
                                  {u.status.toUpperCase()}
                                </span>
                              </td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() =>
                                      handleOpenEditCred(
                                        'admin',
                                        u.id,
                                        u.name,
                                        u.userId,
                                        u.email,
                                        u.password
                                      )
                                    }
                                    className="btn btn-sm btn-outline"
                                    style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem' }}
                                  >
                                    Edit ID / Pass
                                  </button>
                                  <button
                                    onClick={() => handleOpenOtpReset('admin', u.id, u.name, u.userId)}
                                    className="btn btn-sm"
                                    style={{
                                      fontSize: '0.75rem',
                                      padding: '0.35rem 0.65rem',
                                      background: 'rgba(147, 51, 234, 0.1)',
                                      color: '#9333EA',
                                      border: '1px solid rgba(147, 51, 234, 0.25)',
                                    }}
                                  >
                                    Reset via OTP
                                  </button>
                                  {!isSuperAdminUser && (
                                    <button
                                      onClick={() => handleDeleteSingleAdminUser(u.id, u.name)}
                                      disabled={isBulkDeleting}
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: '#DC2626',
                                        cursor: 'pointer',
                                        padding: '0.35rem',
                                        borderRadius: '4px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                      }}
                                      title={`Delete admin account ${u.name}`}
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}

                    {/* 2. B2B Businesses */}
                    {(credFilter === 'all' || credFilter === 'b2b') &&
                      businesses
                        .filter((b) => {
                          if (!credSearch.trim()) return true;
                          const q = credSearch.toLowerCase();
                          return (
                            b.companyName.toLowerCase().includes(q) ||
                            b.businessEmail.toLowerCase().includes(q) ||
                            b.mobile.includes(q) ||
                            b.gstin.toLowerCase().includes(q)
                          );
                        })
                        .map((b) => {
                          const isRevealed = !!revealedPasswords[`b2b_${b.id}`];
                          const hasStoredPwd = !!b.password;
                          const pwd = b.password || (b.firebaseUid ? 'Firebase Auth Managed' : 'Corporate OTP Managed');
                          return (
                            <tr key={`b2b_${b.id}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '0.85rem 0.6rem', width: '44px', textAlign: 'center' }}>
                                <input
                                  type="checkbox"
                                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                                  checked={selectedCredIds.some((c) => c.id === b.id && c.type === 'b2b')}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedCredIds((prev) => [...prev, { id: b.id, type: 'b2b' }]);
                                    } else {
                                      setSelectedCredIds((prev) => prev.filter((c) => !(c.id === b.id && c.type === 'b2b')));
                                    }
                                  }}
                                />
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <div style={{ fontWeight: 700, color: 'var(--slate-900)' }}>{b.companyName}</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>
                                  Contact: {b.contactPerson} ({b.businessType})
                                </div>
                                {b.firebaseUid && (
                                  <div style={{ fontSize: '0.68rem', color: '#D97706', marginTop: '0.2rem' }}>
                                    🔥 {b.authProvider === 'firebase_google' ? 'Google Auth' : 'Firebase'}: <code style={{ fontSize: '0.65rem' }}>{b.firebaseUid.slice(0, 10)}...</code>
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <span className="badge badge-amber" style={{ fontSize: '0.72rem' }}>
                                  🏢 B2B Corporate Entity
                                </span>
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <div style={{ fontWeight: 700, color: 'var(--slate-800)' }}>{b.businessEmail}</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', marginTop: '0.15rem' }}>
                                  Mobile: {b.mobile} • GSTIN: {b.gstin}
                                </div>
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <div className="flex items-center gap-2">
                                  {isRevealed ? (
                                    <span
                                      style={{
                                        fontFamily: 'monospace',
                                        fontSize: '0.82rem',
                                        fontWeight: 700,
                                        color: hasStoredPwd ? '#047857' : '#D97706',
                                        background: hasStoredPwd ? '#D1FAE5' : '#FEF3C7',
                                        padding: '0.2rem 0.5rem',
                                        borderRadius: '4px',
                                      }}
                                    >
                                      {pwd}
                                    </span>
                                  ) : (
                                    <span
                                      style={{
                                        letterSpacing: '2px',
                                        color: 'var(--slate-400)',
                                        fontSize: '0.9rem',
                                      }}
                                    >
                                      ••••••••••••
                                    </span>
                                  )}

                                  <button
                                    onClick={() => handleTogglePasswordReveal(`b2b_${b.id}`)}
                                    className="btn btn-sm"
                                    style={{
                                      padding: '0.25rem 0.5rem',
                                      background: 'var(--slate-100)',
                                      color: 'var(--slate-600)',
                                    }}
                                    title={isRevealed ? 'Hide Password' : 'Show Password'}
                                  >
                                    {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                                  </button>

                                  {isRevealed && hasStoredPwd && (
                                    <button
                                      onClick={() => handleCopyPassword(`b2b_${b.id}`, pwd)}
                                      className="btn btn-sm"
                                      style={{
                                        padding: '0.25rem 0.5rem',
                                        background: copiedId === `b2b_${b.id}` ? '#D1FAE5' : 'var(--slate-100)',
                                        color: copiedId === `b2b_${b.id}` ? '#047857' : 'var(--slate-600)',
                                      }}
                                      title="Copy Password"
                                    >
                                      {copiedId === `b2b_${b.id}` ? <Check size={13} /> : <Copy size={13} />}
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <span
                                  className={`badge ${
                                    b.status === 'approved'
                                      ? 'badge-green'
                                      : b.status === 'pending'
                                      ? 'badge-amber'
                                      : 'badge-dark'
                                  }`}
                                  style={{ fontSize: '0.7rem' }}
                                >
                                  {b.status.toUpperCase()}
                                </span>
                              </td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() =>
                                      handleOpenEditCred(
                                        'b2b',
                                        b.id,
                                        b.companyName,
                                        b.businessEmail,
                                        b.mobile,
                                        b.password
                                      )
                                    }
                                    className="btn btn-sm btn-outline"
                                    style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem' }}
                                  >
                                    Edit ID / Pass
                                  </button>
                                  <button
                                    onClick={() =>
                                      handleOpenOtpReset('b2b', b.id, b.companyName, b.businessEmail)
                                    }
                                    className="btn btn-sm"
                                    style={{
                                      fontSize: '0.75rem',
                                      padding: '0.35rem 0.65rem',
                                      background: 'rgba(217, 119, 6, 0.1)',
                                      color: '#D97706',
                                      border: '1px solid rgba(217, 119, 6, 0.25)',
                                    }}
                                  >
                                    Reset via OTP
                                  </button>
                                  <button
                                    onClick={() => handleDeleteSingleBusiness(b.id, b.companyName)}
                                    disabled={isBulkDeleting}
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      color: '#DC2626',
                                      cursor: 'pointer',
                                      padding: '0.35rem',
                                      borderRadius: '4px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                    }}
                                    title={`Delete business account ${b.companyName}`}
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}

                    {/* 3. B2C Customers */}
                    {(credFilter === 'all' || credFilter === 'b2c') &&
                      b2cUsers
                        .filter((c) => {
                          if (!credSearch.trim()) return true;
                          const q = credSearch.toLowerCase();
                          return (
                            c.name.toLowerCase().includes(q) ||
                            c.email.toLowerCase().includes(q) ||
                            c.phone.includes(q)
                          );
                        })
                        .map((c) => {
                          const isRevealed = !!revealedPasswords[`b2c_${c.id}`];
                          const hasStoredPwd = !!c.password;
                          const pwd = c.password || (c.firebaseUid ? 'Firebase Auth Managed' : 'Email OTP Managed');
                          return (
                            <tr key={`b2c_${c.id}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '0.85rem 0.6rem', width: '44px', textAlign: 'center' }}>
                                <input
                                  type="checkbox"
                                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                                  checked={selectedCredIds.some((sel) => sel.id === c.id && sel.type === 'b2c')}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedCredIds((prev) => [...prev, { id: c.id, type: 'b2c' }]);
                                    } else {
                                      setSelectedCredIds((prev) => prev.filter((sel) => !(sel.id === c.id && sel.type === 'b2c')));
                                    }
                                  }}
                                />
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <div style={{ fontWeight: 700, color: 'var(--slate-900)' }}>{c.name}</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>
                                  Member since: {new Date(c.createdAt).toLocaleDateString('en-IN')}
                                </div>
                                {c.firebaseUid && (
                                  <div style={{ fontSize: '0.68rem', color: '#10B981', marginTop: '0.2rem' }}>
                                    🔥 {c.authProvider === 'firebase_google' ? 'Google Auth' : 'Firebase'}: <code style={{ fontSize: '0.65rem' }}>{c.firebaseUid.slice(0, 10)}...</code>
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <span className="badge badge-blue" style={{ fontSize: '0.72rem' }}>
                                  🛍️ B2C Customer
                                </span>
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <div style={{ fontWeight: 700, color: 'var(--slate-800)' }}>{c.email}</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', marginTop: '0.15rem' }}>
                                  Phone: {c.phone}
                                </div>
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <div className="flex items-center gap-2">
                                  {isRevealed ? (
                                    <span
                                      style={{
                                        fontFamily: 'monospace',
                                        fontSize: '0.82rem',
                                        fontWeight: 700,
                                        color: hasStoredPwd ? '#047857' : '#2563EB',
                                        background: hasStoredPwd ? '#D1FAE5' : '#DBEAFE',
                                        padding: '0.2rem 0.5rem',
                                        borderRadius: '4px',
                                      }}
                                    >
                                      {pwd}
                                    </span>
                                  ) : (
                                    <span
                                      style={{
                                        letterSpacing: '2px',
                                        color: 'var(--slate-400)',
                                        fontSize: '0.9rem',
                                      }}
                                    >
                                      ••••••••••••
                                    </span>
                                  )}

                                  <button
                                    onClick={() => handleTogglePasswordReveal(`b2c_${c.id}`)}
                                    className="btn btn-sm"
                                    style={{
                                      padding: '0.25rem 0.5rem',
                                      background: 'var(--slate-100)',
                                      color: 'var(--slate-600)',
                                    }}
                                    title={isRevealed ? 'Hide Password' : 'Show Password'}
                                  >
                                    {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                                  </button>

                                  {isRevealed && hasStoredPwd && (
                                    <button
                                      onClick={() => handleCopyPassword(`b2c_${c.id}`, pwd)}
                                      className="btn btn-sm"
                                      style={{
                                        padding: '0.25rem 0.5rem',
                                        background: copiedId === `b2c_${c.id}` ? '#D1FAE5' : 'var(--slate-100)',
                                        color: copiedId === `b2c_${c.id}` ? '#047857' : 'var(--slate-600)',
                                      }}
                                      title="Copy Password"
                                    >
                                      {copiedId === `b2c_${c.id}` ? <Check size={13} /> : <Copy size={13} />}
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <span className="badge badge-green" style={{ fontSize: '0.7rem' }}>
                                  ACTIVE
                                </span>
                              </td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() =>
                                      handleOpenEditCred(
                                        'b2c',
                                        c.id,
                                        c.name,
                                        c.email,
                                        c.phone,
                                        c.password
                                      )
                                    }
                                    className="btn btn-sm btn-outline"
                                    style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem' }}
                                  >
                                    Edit ID / Pass
                                  </button>
                                  <button
                                    onClick={() => handleOpenOtpReset('b2c', c.id, c.name, c.email)}
                                    className="btn btn-sm"
                                    style={{
                                      fontSize: '0.75rem',
                                      padding: '0.35rem 0.65rem',
                                      background: 'rgba(2, 132, 199, 0.1)',
                                      color: '#0284C7',
                                      border: '1px solid rgba(2, 132, 199, 0.25)',
                                    }}
                                  >
                                    Reset via OTP
                                  </button>
                                  <button
                                    onClick={() => handleDeleteSingleB2CUser(c.id, c.name)}
                                    disabled={isBulkDeleting}
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      color: '#DC2626',
                                      cursor: 'pointer',
                                      padding: '0.35rem',
                                      borderRadius: '4px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                    }}
                                    title={`Delete customer account ${c.name}`}
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                  </tbody>
                </table>
              </div>
            </div>

            <BulkActionBar
              selectedCount={selectedCredIds.length}
              totalCount={allSelectableCreds.length}
              onSelectAll={() => setSelectedCredIds(allSelectableCreds)}
              onDeselectAll={() => setSelectedCredIds([])}
              onBulkDelete={handleBulkDeleteCredentials}
              isProcessing={isBulkDeleting}
              label="account records"
            />
          </div>
        )}

        {/* Storefront Banners & Media Tab */}
        {activeTab === 'media' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="media"
              sectionTitle="Storefront Banners & Media"
              subtitle="Upload high-resolution promotional banners, hero graphics, and official platform logos directly from your device"
              isStaged={stagedSections.has('media')}
              onSaveSection={handleSaveMediaSection}
              feedbackMessage={sectionSaveFeedback['media']}
            />

            <div
              className="grid"
              style={{
                gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
                gap: '1.5rem',
              }}
            >
              {/* Homepage Hero Visual Banner & Editable Showcase Card */}
              <div
                className="card"
                style={{
                  background: '#FFFFFF',
                  padding: '1.5rem',
                  borderRadius: 'var(--radius-lg)',
                  gridColumn: '1 / -1',
                  border: '1px solid var(--slate-200)',
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-4" style={{ marginBottom: '1.25rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '0.35rem', color: 'var(--slate-900)' }}>
                      1. Homepage 5-Second Multi-Product Showcase Carousel (5–10 Products)
                    </h3>
                    <p style={{ fontSize: '0.84rem', color: 'var(--slate-500)', margin: 0 }}>
                      Showcase 5 to 10 products on the Homepage Hero that automatically rotate every <strong>{((siteMedia.heroShowcaseIntervalMs ?? 5000) / 1000).toFixed(0)} seconds</strong> with product image, badge, pricing, and GST benefits.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleAutoFillShowcaseFromCatalog(8)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                    >
                      <Sparkles size={14} /> Auto-Fill 8 Catalog Products
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        const resetMedia: SiteMedia = {
                          ...siteMedia,
                          heroBannerAlt: 'Kogniti Minds Flagship Sustainable Agro-Waste Paper',
                          heroFloatingBadgeVisible: true,
                          heroFloatingBadgeTitle: 'GST Compliant Invoicing',
                          heroFloatingBadgeSubtitle: 'Automatic 18% Input Tax Benefit',
                          heroCardTag: 'Best Seller Ream',
                          heroCardTitle: 'Kogniti AgroPrint 75 GSM Sustainable Paper',
                          heroCardSubtitle: '100% Tree-Free Indian Agricultural Residue Paper',
                          heroCardPrice: '₹289*',
                          heroCardOldPrice: '₹399*',
                          heroCardDisclaimer: '*Terms Apply',
                          heroShowcaseItems: undefined,
                          heroShowcaseIntervalMs: 5000,
                        };
                        setSiteMedia(resetMedia);
                        setActiveShowcaseSlideIdx(0);
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                    >
                      <RotateCcw size={14} /> Reset Defaults
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        const finalMedia = syncSlideZeroMirror(showcaseSlides, {
                          heroShowcaseIntervalMs: siteMedia.heroShowcaseIntervalMs ?? 5000,
                        });
                        setSiteMedia(finalMedia);
                        await storageService.saveSiteMedia(finalMedia);
                        stageSection('media');
                        setFeedback('media', 'success', `Hero 5-second showcase (${showcaseSlides.length} products) published live to production!`);
                        onRefresh();
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
                    >
                      <CheckCircle2 size={14} /> Save & Publish Showcase Live
                    </button>
                  </div>
                </div>

                {/* Slide Selector Strip (1..10 Products) + Rotation Timer */}
                <div
                  style={{
                    background: 'var(--slate-50)',
                    border: '1px solid var(--slate-200)',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.85rem 1rem',
                    marginBottom: '1.25rem',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                  }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--slate-700)', marginRight: '0.25rem' }}>
                      Slides ({showcaseSlides.length}/10):
                    </span>
                    {showcaseSlides.map((s, idx) => (
                      <button
                        key={s.id || idx}
                        type="button"
                        onClick={() => setActiveShowcaseSlideIdx(idx)}
                        style={{
                          padding: '0.35rem 0.7rem',
                          borderRadius: '999px',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          border: idx === safeShowcaseIdx ? '1.5px solid #2563EB' : '1px solid var(--slate-300)',
                          background: idx === safeShowcaseIdx ? '#EFF6FF' : '#FFFFFF',
                          color: idx === safeShowcaseIdx ? '#1D4ED8' : 'var(--slate-700)',
                          maxWidth: '170px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={s.title}
                      >
                        #{idx + 1} {s.title ? s.title.split(' ').slice(0, 2).join(' ') : 'Product'}
                      </button>
                    ))}
                    {showcaseSlides.length < 10 && (
                      <button
                        type="button"
                        onClick={handleAddShowcaseSlide}
                        className="btn btn-outline btn-sm"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', borderRadius: '999px' }}
                      >
                        <Plus size={13} /> Add Product ({showcaseSlides.length}/10)
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--slate-600)' }}>
                      Auto-Switch Speed:
                    </label>
                    <select
                      className="form-input"
                      style={{ width: 'auto', padding: '0.3rem 0.65rem', fontSize: '0.78rem' }}
                      value={siteMedia.heroShowcaseIntervalMs ?? 5000}
                      onChange={(e) => setSiteMedia({ ...siteMedia, heroShowcaseIntervalMs: Number(e.target.value) })}
                    >
                      <option value={4000}>Every 4 Seconds</option>
                      <option value={5000}>Every 5 Seconds (Default)</option>
                      <option value={6000}>Every 6 Seconds</option>
                      <option value={8000}>Every 8 Seconds</option>
                    </select>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
                    gap: '1.5rem',
                    alignItems: 'start',
                  }}
                >
                  {/* Left: Editable Form Controls for Active Slide */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {/* Link / Auto-fill from Catalog Product */}
                    <div
                      style={{
                        background: '#EFF6FF',
                        border: '1px solid #BFDBFE',
                        borderRadius: 'var(--radius-md)',
                        padding: '0.85rem 1rem',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.6rem',
                      }}
                    >
                      <div style={{ flex: '1 1 220px' }}>
                        <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#1E40AF', marginBottom: '0.25rem' }}>
                          Quick-Load Catalog Product into Slide #{safeShowcaseIdx + 1}
                        </label>
                        <select
                          className="form-input"
                          value={currentShowcaseSlide?.productId || ''}
                          onChange={(e) => {
                            const prod = products.find((p) => p.id === e.target.value);
                            if (!prod) {
                              handleUpdateShowcaseSlide(safeShowcaseIdx, { productId: undefined });
                              return;
                            }
                            const mapped = storageService.productToHeroShowcaseItem(prod, safeShowcaseIdx);
                            handleUpdateShowcaseSlide(safeShowcaseIdx, {
                              ...mapped,
                              id: currentShowcaseSlide?.id || mapped.id,
                            });
                          }}
                        >
                          <option value="">-- Select Catalog Product to Auto-Fill --</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} (₹{p.b2cPrice})
                            </option>
                          ))}
                        </select>
                      </div>
                      {showcaseSlides.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveShowcaseSlide(safeShowcaseIdx)}
                          className="btn btn-outline btn-sm"
                          style={{ color: '#DC2626', borderColor: '#FCA5A5', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', marginTop: '1.1rem' }}
                        >
                          <Trash2 size={13} /> Remove Slide #{safeShowcaseIdx + 1}
                        </button>
                      )}
                    </div>

                    <ImageUpload
                      label={`Slide #${safeShowcaseIdx + 1} Showcase Image`}
                      helperText="Recommended 1200x800px. JPG, PNG, or WebP."
                      aspectRatio="banner"
                      folder="media"
                      value={currentShowcaseSlide?.image || ''}
                      onChange={(val) => {
                        const img = typeof val === 'string' ? val : val[0] || '';
                        handleUpdateShowcaseSlide(safeShowcaseIdx, { image: img });
                      }}
                    />

                    {/* Top-Left Floating Stat Badge Controls */}
                    <div
                      style={{
                        background: 'var(--slate-50)',
                        border: '1px solid var(--slate-200)',
                        borderRadius: 'var(--radius-md)',
                        padding: '1rem',
                      }}
                    >
                      <div className="flex items-center justify-between" style={{ marginBottom: '0.75rem' }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--slate-800)' }}>
                          Slide #{safeShowcaseIdx + 1} Top-Left Floating Highlight Badge
                        </span>
                        <label
                          className="flex items-center gap-2"
                          style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--slate-700)', cursor: 'pointer' }}
                        >
                          <input
                            type="checkbox"
                            checked={siteMedia.heroFloatingBadgeVisible !== false}
                            onChange={(e) =>
                              setSiteMedia({ ...siteMedia, heroFloatingBadgeVisible: e.target.checked })
                            }
                          />
                          Show Badge
                        </label>
                      </div>
                      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--slate-600)', marginBottom: '0.25rem' }}>
                            Floating Badge Title
                          </label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="GST Compliant Invoicing"
                            value={currentShowcaseSlide?.badgeTitle ?? ''}
                            onChange={(e) => handleUpdateShowcaseSlide(safeShowcaseIdx, { badgeTitle: e.target.value })}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--slate-600)', marginBottom: '0.25rem' }}>
                            Floating Badge Subtitle
                          </label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="Automatic 18% Input Tax Benefit"
                            value={currentShowcaseSlide?.badgeSubtitle ?? ''}
                            onChange={(e) => handleUpdateShowcaseSlide(safeShowcaseIdx, { badgeSubtitle: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Bottom Card Overlay Controls */}
                    <div
                      style={{
                        background: 'var(--slate-50)',
                        border: '1px solid var(--slate-200)',
                        borderRadius: 'var(--radius-md)',
                        padding: '1rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.75rem',
                      }}
                    >
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--slate-800)' }}>
                        Slide #{safeShowcaseIdx + 1} Text & Pricing Details
                      </span>

                      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--slate-600)', marginBottom: '0.25rem' }}>
                            Yellow Highlight Tag Pill
                          </label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="Best Seller Ream"
                            value={currentShowcaseSlide?.tag ?? ''}
                            onChange={(e) => handleUpdateShowcaseSlide(safeShowcaseIdx, { tag: e.target.value })}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--slate-600)', marginBottom: '0.25rem' }}>
                            Image Alt Text (SEO)
                          </label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="Kogniti Minds Featured Product"
                            value={currentShowcaseSlide?.alt ?? ''}
                            onChange={(e) => handleUpdateShowcaseSlide(safeShowcaseIdx, { alt: e.target.value })}
                          />
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--slate-600)', marginBottom: '0.25rem' }}>
                          Product Showcase Title
                        </label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Kogniti AgroPrint 75 GSM Sustainable Paper"
                          value={currentShowcaseSlide?.title ?? ''}
                          onChange={(e) => handleUpdateShowcaseSlide(safeShowcaseIdx, { title: e.target.value })}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--slate-600)', marginBottom: '0.25rem' }}>
                          Product Details / Subtitle
                        </label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="100% Tree-Free Indian Agricultural Residue Paper"
                          value={currentShowcaseSlide?.subtitle ?? ''}
                          onChange={(e) => handleUpdateShowcaseSlide(safeShowcaseIdx, { subtitle: e.target.value })}
                        />
                      </div>

                      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--slate-600)', marginBottom: '0.25rem' }}>
                            Selling Price
                          </label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="₹289*"
                            value={currentShowcaseSlide?.price ?? ''}
                            onChange={(e) => handleUpdateShowcaseSlide(safeShowcaseIdx, { price: e.target.value })}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--slate-600)', marginBottom: '0.25rem' }}>
                            Original / MRP Price
                          </label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="₹399*"
                            value={currentShowcaseSlide?.oldPrice ?? ''}
                            onChange={(e) => handleUpdateShowcaseSlide(safeShowcaseIdx, { oldPrice: e.target.value })}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--slate-600)', marginBottom: '0.25rem' }}>
                            Bottom Note / B2B Rate
                          </label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="*Terms Apply"
                            value={currentShowcaseSlide?.disclaimer ?? ''}
                            onChange={(e) => handleUpdateShowcaseSlide(safeShowcaseIdx, { disclaimer: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Live Homepage Card Preview */}
                  <div
                    style={{
                      background: 'linear-gradient(145deg, #09122B 0%, #111F45 100%)',
                      borderRadius: 'var(--radius-xl)',
                      padding: '2.25rem 1.75rem 1.75rem',
                      border: '1px solid rgba(255,255,255,0.1)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '1.25rem',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.08em',
                          color: '#94A3B8',
                        }}
                      >
                        Live Showcase Preview (Slide {safeShowcaseIdx + 1} / {showcaseSlides.length})
                      </span>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          type="button"
                          onClick={() => setActiveShowcaseSlideIdx((safeShowcaseIdx - 1 + showcaseSlides.length) % showcaseSlides.length)}
                          style={{ padding: '0.25rem 0.55rem', borderRadius: '6px', background: 'rgba(255,255,255,0.1)', color: '#FFFFFF', fontSize: '0.72rem', fontWeight: 700 }}
                        >
                          ◀ Prev
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveShowcaseSlideIdx((safeShowcaseIdx + 1) % showcaseSlides.length)}
                          style={{ padding: '0.25rem 0.55rem', borderRadius: '6px', background: 'rgba(255,255,255,0.1)', color: '#FFFFFF', fontSize: '0.72rem', fontWeight: 700 }}
                        >
                          Next ▶
                        </button>
                      </div>
                    </div>
                    <div style={{ position: 'relative' }}>
                      <div
                        style={{
                          position: 'relative',
                          borderRadius: '18px',
                          overflow: 'hidden',
                          border: '1px solid rgba(255, 255, 255, 0.14)',
                          boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
                          background: '#1E293B',
                        }}
                      >
                        <img
                          src={
                            currentShowcaseSlide?.image ||
                            siteMedia.heroBanner ||
                            'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=1200&q=80'
                          }
                          alt={currentShowcaseSlide?.alt || 'Hero Preview'}
                          style={{ width: '100%', height: '275px', objectFit: 'cover', display: 'block' }}
                        />
                        <div
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            background: 'linear-gradient(to top, rgba(10, 15, 29, 0.96) 0%, rgba(10, 15, 29, 0) 100%)',
                            padding: '2rem 1.25rem 1rem',
                          }}
                        >
                          <div className="flex items-end justify-between" style={{ gap: '0.75rem' }}>
                            <div>
                              {(currentShowcaseSlide?.tag ?? '').trim() !== '' && (
                                <span className="badge badge-amber" style={{ fontSize: '0.66rem', marginBottom: '0.3rem', display: 'inline-block' }}>
                                  {currentShowcaseSlide?.tag}
                                </span>
                              )}
                              {(currentShowcaseSlide?.title ?? '').trim() !== '' && (
                                <div style={{ color: '#FFFFFF', fontSize: '1rem', fontWeight: 700, lineHeight: 1.25 }}>
                                  {currentShowcaseSlide?.title}
                                </div>
                              )}
                              {(currentShowcaseSlide?.subtitle ?? '').trim() !== '' && (
                                <div style={{ color: '#CBD5E1', fontSize: '0.76rem', marginTop: '0.15rem' }}>
                                  {currentShowcaseSlide?.subtitle}
                                </div>
                              )}
                            </div>
                            <div style={{ textAlign: 'right', flexShrink: 0 }}>
                              {(currentShowcaseSlide?.price ?? '').trim() !== '' && (
                                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#38BDF8' }}>
                                  {currentShowcaseSlide?.price}
                                </div>
                              )}
                              {(currentShowcaseSlide?.oldPrice ?? '').trim() !== '' && (
                                <div style={{ fontSize: '0.72rem', color: '#94A3B8', textDecoration: 'line-through' }}>
                                  {currentShowcaseSlide?.oldPrice}
                                </div>
                              )}
                              {(currentShowcaseSlide?.disclaimer ?? '').trim() !== '' && (
                                <div style={{ fontSize: '0.6rem', color: '#94A3B8', marginTop: '2px' }}>
                                  {currentShowcaseSlide?.disclaimer}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {siteMedia.heroFloatingBadgeVisible !== false && (
                        <div
                          style={{
                            position: 'absolute',
                            top: '-14px',
                            left: '-10px',
                            background: 'rgba(15, 23, 42, 0.94)',
                            border: '1px solid rgba(255, 255, 255, 0.16)',
                            borderRadius: '14px',
                            padding: '0.65rem 0.9rem',
                            boxShadow: '0 10px 25px rgba(0,0,0,0.35)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                          }}
                        >
                          <div
                            style={{
                              width: '32px',
                              height: '32px',
                              borderRadius: '50%',
                              background: 'rgba(16, 185, 129, 0.2)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#34D399',
                              flexShrink: 0,
                            }}
                          >
                            <CheckCircle2 size={16} />
                          </div>
                          <div>
                            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#FFFFFF' }}>
                              {currentShowcaseSlide?.badgeTitle || siteMedia.heroFloatingBadgeTitle || 'GST Compliant Invoicing'}
                            </div>
                            <div style={{ fontSize: '0.68rem', color: '#94A3B8' }}>
                              {currentShowcaseSlide?.badgeSubtitle || siteMedia.heroFloatingBadgeSubtitle || 'Automatic 18% Input Tax Benefit'}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                    <p style={{ fontSize: '0.74rem', color: '#94A3B8', marginTop: '1rem', marginBottom: 0 }}>
                      Tip: Configure <strong>5 to 10 products</strong> using the slide tabs above or click <strong>Auto-Fill 8 Catalog Products</strong>, then click <strong>Save & Publish Showcase Live</strong>.
                    </p>
                  </div>
                </div>
              </div>

              {/* Brand Value Assurance Banner */}
              <div className="card" style={{ background: '#FFFFFF', padding: '1.5rem', borderRadius: 'var(--radius-lg)' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  2. Brand Value Assurance Banner
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--slate-500)', marginBottom: '1.25rem' }}>
                  Horizontal banner highlighting pan-India delivery, GST invoicing, and institutional pricing.
                </p>
                <ImageUpload
                  label="Assurance Banner Image"
                  helperText="Recommended 1200x320px. JPG, PNG, or WebP."
                  aspectRatio="banner"
                  folder="media"
                  value={siteMedia.assuranceBanner || ''}
                  onChange={(val) => {
                    const img = typeof val === 'string' ? val : val[0] || '';
                    setSiteMedia({ ...siteMedia, assuranceBanner: img });
                  }}
                />
              </div>

              {/* Official Brand Logo */}
              <div className="card" style={{ background: '#FFFFFF', padding: '1.5rem', borderRadius: 'var(--radius-lg)' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  3. Official Platform Brand Logo
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--slate-500)', marginBottom: '1.25rem' }}>
                  Transparent PNG / SVG logo displayed on top navigations, invoice printouts, and footers.
                </p>
                <ImageUpload
                  label="Brand Logo"
                  helperText="Recommended transparent PNG or WebP. Square or 4:3 proportion."
                  aspectRatio="square"
                  folder="media"
                  value={siteMedia.logo || ''}
                  onChange={(val) => {
                    const img = typeof val === 'string' ? val : val[0] || '';
                    setSiteMedia({ ...siteMedia, logo: img });
                  }}
                />
              </div>

              {/* GeM & ONDC Platform Logos */}
              <div className="card" style={{ background: '#FFFFFF', padding: '1.5rem', borderRadius: 'var(--radius-lg)' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  4. GeM & ONDC Accreditations
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--slate-500)', marginBottom: '1.25rem' }}>
                  Official trust badge images shown in "Available On" hero blocks and portal footers.
                </p>
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <ImageUpload
                    label="GeM Logo"
                    helperText="GeM emblem"
                    aspectRatio="square"
                    folder="media"
                    value={siteMedia.gemLogo || ''}
                    onChange={(val) => {
                      const img = typeof val === 'string' ? val : val[0] || '';
                      setSiteMedia({ ...siteMedia, gemLogo: img });
                    }}
                  />
                  <ImageUpload
                    label="ONDC Logo"
                    helperText="ONDC emblem"
                    aspectRatio="square"
                    folder="media"
                    value={siteMedia.ondcLogo || ''}
                    onChange={(val) => {
                      const img = typeof val === 'string' ? val : val[0] || '';
                      setSiteMedia({ ...siteMedia, ondcLogo: img });
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Razorpay Payment Gateway & Live Transactions Ledger Tab */}
        {activeTab === 'razorpay' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="razorpay"
              sectionTitle="Razorpay Payment Gateway"
              subtitle="Manage merchant API credentials, toggle live vs sandbox test environment, customize checkout themes, and review real-time settlements"
              isStaged={stagedSections.has('razorpay')}
              onSaveSection={handleSaveRazorpaySection}
              feedbackMessage={sectionSaveFeedback['razorpay']}
              primaryAction={
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={rzpServerBusy}
                    onClick={handleTestRazorpayConnection}
                    className="btn btn-outline btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}
                  >
                    <Shield size={14} /> {rzpServerBusy ? 'Checking Server...' : 'Test Live Server Connection'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await razorpayService.openOfficialCheckout({
                        amount: 10,
                        orderNumber: `KM-TEST-${Math.floor(1000 + Math.random() * 9000)}`,
                        customerName: 'Admin Portal Diagnostic',
                        customerEmail: 'admin@kognitiminds.com',
                        customerPhone: WHATSAPP_NUMBER,
                        description: 'Admin Razorpay Gateway Verification (INR 10)',
                        isB2B: false,
                        onSuccess: (resp) => {
                          refreshRazorpayTransactions();
                          alert(`Verified Razorpay transaction! Payment ID: ${resp.razorpay_payment_id}`);
                        },
                        onError: (err) => alert(err),
                      });
                    }}
                    className="btn btn-outline btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}
                  >
                    <CreditCard size={14} /> Launch Live Razorpay Test
                  </button>
                  <button
                    type="button"
                    onClick={refreshRazorpayTransactions}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}
                  >
                    <RefreshCw size={14} /> Refresh Ledger
                  </button>
                </div>
              }
            />

            {/* Razorpay Gateway Analytics KPIs */}
            <div
              className="grid"
              style={{
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '1.25rem',
                marginBottom: '2rem',
              }}
            >
              <div className="card" style={{ padding: '1.25rem', borderRadius: 'var(--radius-lg)', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', textTransform: 'uppercase', fontWeight: 600 }}>
                  Total Captured Revenue
                </div>
                <div style={{ fontSize: '1.6rem', fontWeight: 900, color: 'var(--primary)', marginTop: '0.25rem' }}>
                  ₹{razorpayTransactions.reduce((acc, t) => acc + (t.status === 'captured' ? t.amount : 0), 0).toLocaleString('en-IN')}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#16A34A', marginTop: '0.2rem', fontWeight: 600 }}>
                  ✓ 100% Settled & Reconciled
                </div>
              </div>

              <div className="card" style={{ padding: '1.25rem', borderRadius: 'var(--radius-lg)', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', textTransform: 'uppercase', fontWeight: 600 }}>
                  Settled Transactions
                </div>
                <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#0F172A', marginTop: '0.25rem' }}>
                  {razorpayTransactions.length}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  B2C Consumer & B2B Procurement
                </div>
              </div>

              <div className="card" style={{ padding: '1.25rem', borderRadius: 'var(--radius-lg)', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', textTransform: 'uppercase', fontWeight: 600 }}>
                  Gateway Environment
                </div>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.25rem', color: razorpayConfig.mode === 'live' ? '#16A34A' : '#D97706' }}>
                  {razorpayConfig.mode === 'live' ? '🟢 LIVE PRODUCTION' : '🟡 SANDBOX TEST'}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  Active Key: <code>{razorpayConfig.keyId.slice(0, 14)}...</code>
                </div>
              </div>

              <div className="card" style={{ padding: '1.25rem', borderRadius: 'var(--radius-lg)', background: '#FFFFFF' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', textTransform: 'uppercase', fontWeight: 600 }}>
                  Instruments Online
                </div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0F172A', marginTop: '0.25rem' }}>
                  UPI, Cards, NetBanking, NEFT
                </div>
                <div style={{ fontSize: '0.75rem', color: '#0284C7', marginTop: '0.2rem', fontWeight: 600 }}>
                  Instant Automated Settlement
                </div>
              </div>
            </div>

            {/* Split Grid: Settings Form & Transaction History */}
            <div
              className="grid"
              style={{
                gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
                gap: '1.75rem',
                marginBottom: '2rem',
                alignItems: 'start',
              }}
            >
              {/* Configuration Form Card */}
              <div className="card" style={{ padding: '1.75rem', borderRadius: 'var(--radius-lg)', background: '#FFFFFF' }}>
                <div className="flex items-center gap-2" style={{ marginBottom: '1.25rem' }}>
                  <ShieldCheck size={20} className="text-sky-600" />
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800 }}>Razorpay API Credentials & Settings</h3>
                </div>

                <div className="form-group">
                  <label className="form-label">Gateway Environment Mode</label>
                  <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <button
                      type="button"
                      onClick={() => setRazorpayConfig({ ...razorpayConfig, mode: 'test' })}
                      style={{
                        padding: '0.75rem',
                        borderRadius: '8px',
                        border: razorpayConfig.mode === 'test' ? '2px solid #D97706' : '1px solid #CBD5E1',
                        background: razorpayConfig.mode === 'test' ? '#FEF3C7' : '#FFFFFF',
                        color: razorpayConfig.mode === 'test' ? '#92400E' : '#475569',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                        textAlign: 'center',
                      }}
                    >
                      🟡 Test Mode (Sandbox)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRazorpayConfig({ ...razorpayConfig, mode: 'live' })}
                      style={{
                        padding: '0.75rem',
                        borderRadius: '8px',
                        border: razorpayConfig.mode === 'live' ? '2px solid #16A34A' : '1px solid #CBD5E1',
                        background: razorpayConfig.mode === 'live' ? '#DCFCE7' : '#FFFFFF',
                        color: razorpayConfig.mode === 'live' ? '#15803D' : '#475569',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                        textAlign: 'center',
                      }}
                    >
                      🟢 Live Production
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Razorpay Key ID *</label>
                  <input
                    type="text"
                    value={razorpayConfig.keyId}
                    onChange={(e) => setRazorpayConfig({ ...razorpayConfig, keyId: e.target.value.trim() })}
                    placeholder="rzp_test_... or rzp_live_..."
                    className="form-input"
                    style={{ fontFamily: 'monospace', fontSize: '0.88rem' }}
                    required
                  />
                  <span style={{ fontSize: '0.72rem', color: 'var(--slate-400)' }}>
                    Provided in your Razorpay Dashboard &gt; Settings &gt; API Keys
                  </span>
                </div>

                <div
                  className="form-group"
                  style={{
                    background: razorpayConfig.configured ? '#f0fdf4' : '#fffbeb',
                    border: `1px solid ${razorpayConfig.configured ? '#bbf7d0' : '#fde68a'}`,
                    borderRadius: '8px',
                    padding: '12px 14px',
                  }}
                >
                  <div className="flex items-center justify-between" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                    <label className="form-label" style={{ marginBottom: 0, display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
                      <Lock size={14} style={{ color: razorpayConfig.configured ? '#047857' : '#b45309' }} />
                      Razorpay Server Credentials (Key Secret &amp; Webhook Secret)
                    </label>
                    <span
                      className="badge"
                      style={{
                        fontSize: '0.72rem',
                        background: razorpayConfig.configured ? '#dcfce7' : '#fef3c7',
                        color: razorpayConfig.configured ? '#166534' : '#92400e',
                        border: `1px solid ${razorpayConfig.configured ? '#86efac' : '#fcd34d'}`,
                      }}
                    >
                      {razorpayConfig.configured
                        ? `Connected on Server (${razorpayConfig.keySource || 'env'})`
                        : 'Needs Server Secret'}
                    </span>
                  </div>
                  <p style={{ margin: '6px 0 10px', fontSize: '0.75rem', color: 'var(--slate-600)', lineHeight: '1.4' }}>
                    Stored exclusively in Hostinger server environment (<code style={{ fontFamily: 'monospace', background: '#e2e8f0', padding: '1px 4px', borderRadius: '3px' }}>RAZORPAY_KEY_SECRET</code>) or protected server vault — never exposed to browsers or localStorage. Webhook Secret status:{' '}
                    <strong>{razorpayConfig.webhookConfigured ? 'Configured' : 'Not Set'}</strong>.
                  </p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <input
                      type={showKeySecret ? 'text' : 'password'}
                      value={rzpKeySecretInput}
                      onChange={(e) => setRzpKeySecretInput(e.target.value)}
                      placeholder={razorpayConfig.configured ? 'Enter new Key Secret only to rotate/update' : 'Paste RAZORPAY_KEY_SECRET to verify & activate on server'}
                      className="form-input"
                      autoComplete="new-password"
                      style={{ fontFamily: 'monospace', fontSize: '0.82rem', background: '#fff' }}
                    />
                    <input
                      type={showKeySecret ? 'text' : 'password'}
                      value={rzpWebhookSecretInput}
                      onChange={(e) => setRzpWebhookSecretInput(e.target.value)}
                      placeholder={razorpayConfig.webhookConfigured ? 'Enter new RAZORPAY_WEBHOOK_SECRET only to update' : 'Optional: Paste RAZORPAY_WEBHOOK_SECRET from Razorpay Webhooks'}
                      className="form-input"
                      autoComplete="new-password"
                      style={{ fontFamily: 'monospace', fontSize: '0.82rem', background: '#fff' }}
                    />
                    <div className="flex items-center justify-between" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                      <label className="flex items-center gap-1.5 cursor-pointer" style={{ fontSize: '0.74rem', color: 'var(--slate-600)' }}>
                        <input type="checkbox" checked={showKeySecret} onChange={(e) => setShowKeySecret(e.target.checked)} />
                        <span>Show typed secret</span>
                      </label>
                      <button
                        type="button"
                        disabled={rzpServerBusy}
                        onClick={handleSaveRazorpayServerKeys}
                        className="btn btn-primary btn-sm"
                        style={{ fontSize: '0.78rem', fontWeight: 700 }}
                      >
                        {rzpServerBusy ? 'Verifying with Razorpay...' : 'Verify & Save Server Secret'}
                      </button>
                    </div>
                  </div>

                  {rzpServerStatus.checked && (
                    <div
                      style={{
                        marginTop: '0.6rem',
                        padding: '0.45rem 0.65rem',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        background: rzpServerStatus.verified ? '#dcfce7' : '#fee2e2',
                        color: rzpServerStatus.verified ? '#166534' : '#991b1b',
                      }}
                    >
                      {rzpServerStatus.verified
                        ? `✓ ${rzpServerStatus.message || 'Live Razorpay API verified.'}`
                        : `✕ ${rzpServerStatus.error || 'Server Razorpay check failed.'}`}
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Merchant Name Displayed on Checkout</label>
                  <input
                    type="text"
                    value={razorpayConfig.merchantName}
                    onChange={(e) => setRazorpayConfig({ ...razorpayConfig, merchantName: e.target.value })}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Checkout Modal Theme Color</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={razorpayConfig.themeColor}
                      onChange={(e) => setRazorpayConfig({ ...razorpayConfig, themeColor: e.target.value })}
                      style={{ width: '42px', height: '38px', borderRadius: '6px', border: '1px solid #CBD5E1', cursor: 'pointer' }}
                    />
                    <input
                      type="text"
                      value={razorpayConfig.themeColor}
                      onChange={(e) => setRazorpayConfig({ ...razorpayConfig, themeColor: e.target.value })}
                      className="form-input"
                      style={{ fontFamily: 'monospace' }}
                    />
                  </div>
                </div>

                <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border-subtle)' }}>
                  <label className="form-label" style={{ marginBottom: '0.6rem' }}>Enabled Payment Methods</label>
                  <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.6rem', fontSize: '0.82rem' }}>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={razorpayConfig.enabledMethods?.upi ?? true}
                        onChange={(e) =>
                          setRazorpayConfig({
                            ...razorpayConfig,
                            enabledMethods: { ...razorpayConfig.enabledMethods, upi: e.target.checked },
                          })
                        }
                      />
                      <span>UPI (GPay / PhonePe)</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={razorpayConfig.enabledMethods?.card ?? true}
                        onChange={(e) =>
                          setRazorpayConfig({
                            ...razorpayConfig,
                            enabledMethods: { ...razorpayConfig.enabledMethods, card: e.target.checked },
                          })
                        }
                      />
                      <span>Credit / Debit Cards</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={razorpayConfig.enabledMethods?.netbanking ?? true}
                        onChange={(e) =>
                          setRazorpayConfig({
                            ...razorpayConfig,
                            enabledMethods: { ...razorpayConfig.enabledMethods, netbanking: e.target.checked },
                          })
                        }
                      />
                      <span>Net Banking (50+ Banks)</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={razorpayConfig.enabledMethods?.wallet ?? true}
                        onChange={(e) =>
                          setRazorpayConfig({
                            ...razorpayConfig,
                            enabledMethods: { ...razorpayConfig.enabledMethods, wallet: e.target.checked },
                          })
                        }
                      />
                      <span>Wallets (Paytm/CRED)</span>
                    </label>
                  </div>
                </div>

                <div style={{ marginTop: '1.5rem' }}>
                  <button
                    type="button"
                    onClick={handleSaveRazorpayConfig}
                    className="btn btn-primary"
                    style={{ width: '100%', padding: '0.75rem', fontWeight: 700 }}
                  >
                    Save Gateway Configuration
                  </button>
                </div>
              </div>

              {/* Instructions & Help Card */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div
                  className="card"
                  style={{
                    padding: '1.5rem',
                    borderRadius: 'var(--radius-lg)',
                    background: '#0F172A',
                    color: '#FFFFFF',
                    border: '1px solid #1E293B',
                  }}
                >
                  <div className="flex items-center gap-2" style={{ marginBottom: '0.8rem' }}>
                    <Lock size={18} className="text-sky-400" />
                    <h4 style={{ fontSize: '1rem', fontWeight: 800, color: '#FFFFFF' }}>
                      Razorpay Production Verification Checklist
                    </h4>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#94A3B8', lineHeight: '1.6' }}>
                    <p style={{ marginBottom: '0.6rem' }}>
                      To accept live Indian Rupee (INR) payments into Kogniti Minds Private Limited's HDFC Bank Current Account:
                    </p>
                    <ul style={{ paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      <li>Ensure Company KYC is approved on Razorpay Dashboard using CIN <code>U46496UP2024PTC213997</code> & GSTIN <code>09AALCK4750F1ZC</code>.</li>
                      <li>Generate Live API Keys (starting with <code>rzp_live_...</code>) under <strong>Settings &gt; API Keys</strong>.</li>
                      <li>Paste the Live Key ID above and switch environment mode to <strong>🟢 Live Production</strong>.</li>
                      <li>All B2C orders and B2B invoices will automatically capture funds via Razorpay.</li>
                    </ul>
                  </div>
                </div>

                {/* Webhook & Auto-Reconciliation Info */}
                <div
                  className="card"
                  style={{
                    padding: '1.5rem',
                    borderRadius: 'var(--radius-lg)',
                    background: '#F8FAFC',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0F172A', marginBottom: '0.4rem' }}>
                    Automated Webhook & Smart Collect Status
                  </h4>
                  <p style={{ fontSize: '0.8rem', color: '#64748B', lineHeight: '1.5', marginBottom: '0.8rem' }}>
                    Razorpay Smart Collect automatically reconciles virtual account NEFT / RTGS transfers against B2B commercial purchase orders without manual entry.
                  </p>
                  <div style={{ fontSize: '0.78rem', background: '#FFFFFF', padding: '0.75rem', borderRadius: '6px', border: '1px solid #CBD5E1' }}>
                    <div><strong>E-Books &amp; Unified Webhook:</strong> <code>https://www.kognitiminds.com/api/razorpay-webhook</code></div>
                    <div style={{ marginTop: '0.25rem' }}><strong>Payments Webhook:</strong> <code>https://www.kognitiminds.com/api/payment/webhook</code></div>
                    <div style={{ marginTop: '0.25rem' }}><strong>Subscribed Events:</strong> <code>payment.captured</code>, <code>order.paid</code>, <code>payment.failed</code></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Transaction Ledger Table */}
            <div className="card" style={{ padding: '1.75rem', borderRadius: 'var(--radius-lg)', background: '#FFFFFF' }}>
              <div className="flex justify-between items-center flex-wrap gap-3" style={{ marginBottom: '1.25rem' }}>
                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Live Transactions Ledger & Settlement Log</h3>
                  <p style={{ fontSize: '0.8rem', color: 'var(--slate-500)', marginTop: '0.15rem' }}>
                    Audited ledger of all payment attempts, customer names, methods, and bank transaction references
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div style={{ position: 'relative' }}>
                    <Search size={15} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--slate-400)' }} />
                    <input
                      type="text"
                      placeholder="Search payment ID, order #, or customer..."
                      value={rzpSearchQuery}
                      onChange={(e) => setRzpSearchQuery(e.target.value)}
                      className="form-input"
                      style={{ paddingLeft: '2rem', fontSize: '0.82rem', width: '280px' }}
                    />
                  </div>
                </div>
              </div>

              {/* Transactions Table */}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--slate-50)', borderBottom: '2px solid var(--border-color)', textAlign: 'left' }}>
                      <th style={{ padding: '0.75rem' }}>Payment ID</th>
                      <th style={{ padding: '0.75rem' }}>Order Ref</th>
                      <th style={{ padding: '0.75rem' }}>Portal</th>
                      <th style={{ padding: '0.75rem' }}>Customer & Contact</th>
                      <th style={{ padding: '0.75rem', textAlign: 'right' }}>Amount</th>
                      <th style={{ padding: '0.75rem' }}>Method & Bank RRN</th>
                      <th style={{ padding: '0.75rem', textAlign: 'center' }}>Gateway Mode</th>
                      <th style={{ padding: '0.75rem', textAlign: 'center' }}>Status</th>
                      <th style={{ padding: '0.75rem' }}>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {razorpayTransactions
                      .filter((t) => {
                        if (!rzpSearchQuery) return true;
                        const q = rzpSearchQuery.toLowerCase();
                        return (
                          t.paymentId.toLowerCase().includes(q) ||
                          t.orderNumber.toLowerCase().includes(q) ||
                          t.customerName.toLowerCase().includes(q) ||
                          t.customerEmail.toLowerCase().includes(q) ||
                          t.bankRrn.toLowerCase().includes(q)
                        );
                      })
                      .map((t) => (
                        <tr key={t.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.75rem', fontFamily: 'monospace', fontWeight: 700, color: '#0284C7' }}>
                            {t.paymentId}
                          </td>
                          <td style={{ padding: '0.75rem', fontWeight: 600 }}>
                            {t.orderNumber}
                          </td>
                          <td style={{ padding: '0.75rem' }}>
                            <span
                              className={`badge ${t.orderType === 'b2b' ? 'badge-purple' : 'badge-blue'}`}
                              style={{ fontSize: '0.68rem', padding: '0.2rem 0.5rem' }}
                            >
                              {t.orderType.toUpperCase()}
                            </span>
                          </td>
                          <td style={{ padding: '0.75rem' }}>
                            <div style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{t.customerName}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>{t.customerEmail} • {t.customerPhone}</div>
                          </td>
                          <td style={{ padding: '0.75rem', textAlign: 'right', fontWeight: 800, color: 'var(--slate-900)' }}>
                            ₹{t.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '0.75rem' }}>
                            <div style={{ fontWeight: 600 }}>{t.method}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', fontFamily: 'monospace' }}>
                              RRN: {t.bankRrn}
                            </div>
                          </td>
                          <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                            <span
                              style={{
                                backgroundColor: t.gatewayMode === 'live' ? '#DCFCE7' : '#FEF3C7',
                                color: t.gatewayMode === 'live' ? '#15803D' : '#B45309',
                                fontSize: '0.65rem',
                                fontWeight: 800,
                                padding: '0.15rem 0.45rem',
                                borderRadius: '4px',
                                textTransform: 'uppercase',
                              }}
                            >
                              {t.gatewayMode}
                            </span>
                          </td>
                          <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                            <span className="badge badge-green" style={{ fontSize: '0.7rem' }}>
                              <CheckCircle2 size={12} /> CAPTURED
                            </span>
                          </td>
                          <td style={{ padding: '0.75rem', fontSize: '0.76rem', color: 'var(--slate-500)' }}>
                            {new Date(t.createdAt).toLocaleString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Statutory Legal Policies & Automated Customer Notifications */}
        {activeTab === 'policies' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="policies"
              sectionTitle="Statutory Legal Policies"
              subtitle="Govern Terms of Service, Privacy Policy, Shipping, and Cancellation Policies"
              isStaged={stagedSections.has('policies')}
              onSaveSection={handleSavePoliciesSection}
              feedbackMessage={sectionSaveFeedback['policies']}
            />
            <PolicyManagement />
          </div>
        )}

        {/* Centralized Image Gallery & Success Stories CMS */}
        {activeTab === 'gallery' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="gallery"
              sectionTitle="Image Gallery & Stories"
              subtitle="Curate production stories, sustainable mill photographs, and visual assets"
              isStaged={stagedSections.has('gallery')}
              onSaveSection={handleSaveGallerySection}
              feedbackMessage={sectionSaveFeedback['gallery']}
            />
            <GalleryManagement />
          </div>
        )}

        {/* Gallery & Success Story Category Governance */}
        {activeTab === 'gallery_categories' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="gallery_categories"
              sectionTitle="Gallery Categories"
              subtitle="Manage taxonomy and categories for platform image stories"
              isStaged={stagedSections.has('gallery_categories')}
              onSaveSection={handleSaveGallerySection}
              feedbackMessage={sectionSaveFeedback['gallery_categories']}
            />
            <CategoryManager type="gallery" />
          </div>
        )}

        {/* Centralized Certifications & Regulatory Documents CMS */}
        {activeTab === 'certifications' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="certifications"
              sectionTitle="Company Certifications"
              subtitle="Manage ISO, FSC, FDA, and statutory compliance documents for B2B buyers"
              isStaged={stagedSections.has('certifications')}
              onSaveSection={handleSaveCertificationsSection}
              feedbackMessage={sectionSaveFeedback['certifications']}
            />
            <CertificationManagement />
          </div>
        )}

        {/* Company Certification & Regulatory Document Category Governance */}
        {activeTab === 'cert_categories' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="cert_categories"
              sectionTitle="Certification Categories"
              subtitle="Manage classifications and categories for regulatory certificates"
              isStaged={stagedSections.has('cert_categories')}
              onSaveSection={handleSaveCertificationsSection}
              feedbackMessage={sectionSaveFeedback['cert_categories']}
            />
            <CategoryManager type="certification" />
          </div>
        )}

        {/* ONDC:RETeB2B Network Management Console (Strictly Restricted to Super Admin) */}
        {activeTab === 'ondc' && isSuperAdmin && (
          <div>
            <AdminSectionSaveBar
              sectionKey="ondc"
              sectionTitle="ONDC Network Integration"
              subtitle="Monitor Open Network for Digital Commerce transactions, webhooks, and catalog synchronization"
              isStaged={stagedSections.has('ondc')}
              onSaveSection={handleSaveOndcSection}
              feedbackMessage={sectionSaveFeedback['ondc']}
            />
            <OndcManagement />
          </div>
        )}

        {/* Client Trust Testimonial Carousel Management */}
        {activeTab === 'testimonials' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="testimonials"
              sectionTitle="Client Testimonials & Feedback"
              subtitle="Manage verified client reviews and testimonials displayed on the storefront"
              isStaged={stagedSections.has('testimonials')}
              onSaveSection={handleSaveTestimonialsSection}
              feedbackMessage={sectionSaveFeedback['testimonials']}
            />
            <TestimonialManagement onChanged={() => stageSection('testimonials')} />
          </div>
        )}

        {/* Company Master & Statutory Legal Details */}
        {activeTab === 'company_master' && (
          <div>
            <AdminSectionSaveBar
              sectionKey="company_master"
              sectionTitle="Company Master & Statutory Legal Details"
              subtitle="Single source of truth for KOGNITI MINDS PRIVATE LIMITED (CIN, PAN, GSTIN, Address)"
              isStaged={stagedSections.has('company_master')}
              onSaveSection={() => {
                stageSection('company_master');
                setSectionSaveFeedback((prev) => ({
                  ...prev,
                  company_master: { type: 'success', message: 'Company master staged for live synchronization.' },
                }));
              }}
              feedbackMessage={sectionSaveFeedback['company_master']}
            />
            <CompanyMasterManagement
              onSaveSuccess={() => {
                stageSection('company_master');
              }}
            />
          </div>
        )}
      </div>

      {/* RFQ Formulate Modal */}
      {activeRfqForQuote && (
        <div className="modal-overlay" onClick={() => setActiveRfqForQuote(null)}>
          <div className="modal-content" style={{ maxWidth: '520px', padding: '2rem' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '0.5rem' }}>
              Issue Quotation for {activeRfqForQuote.rfqNumber}
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--slate-500)', marginBottom: '1.25rem' }}>
              Client: {activeRfqForQuote.businessName} • Requested {activeRfqForQuote.requestedQty} units
            </p>

            <form onSubmit={handleSubmitAdminQuote}>
              <div className="form-group">
                <label className="form-label">Quoted Unit Rate (₹ Excl. 18% GST)</label>
                <NumericInput
                  value={quotePrice}
                  onValueChange={setQuotePrice}
                  emptyWhenZero
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Quotation Validity Expiry Date</label>
                <input
                  type="date"
                  value={quoteValidDate}
                  onChange={(e) => setQuoteValidDate(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Terms & Proposal Notes</label>
                <textarea
                  rows={3}
                  value={quoteNotes}
                  onChange={(e) => setQuoteNotes(e.target.value)}
                  className="form-textarea"
                />
              </div>

              <div className="flex justify-end gap-3" style={{ marginTop: '1.5rem' }}>
                <button type="button" onClick={() => setActiveRfqForQuote(null)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  <Send size={15} /> Send Quotation to Business
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Edit Modal */}
      {showProductModal && editingProduct && (
        <div className="modal-overlay" onClick={() => setShowProductModal(false)}>
          <div className="modal-content" style={{ maxWidth: '650px', padding: '2rem' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '1.25rem' }}>
              Add / Edit Catalog Product
            </h3>

            <form onSubmit={handleSaveProduct}>
              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Product Name</label>
                  <input
                    type="text"
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                    className="form-input"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">SKU</label>
                  <input
                    type="text"
                    value={editingProduct.sku}
                    onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                    className="form-input"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">HSN Code (GST)</label>
                  <input
                    type="text"
                    value={editingProduct.hsn}
                    onChange={(e) => setEditingProduct({ ...editingProduct, hsn: e.target.value })}
                    className="form-input"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                    className="form-select"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">B2C MRP (₹)</label>
                  <NumericInput
                    value={editingProduct.b2cMrp}
                    onValueChange={(v) => setEditingProduct({ ...editingProduct, b2cMrp: v })}
                    emptyWhenZero
                    className="form-input"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">B2C Sale Price (₹)</label>
                  <NumericInput
                    value={editingProduct.b2cPrice}
                    onValueChange={(v) => setEditingProduct({ ...editingProduct, b2cPrice: v })}
                    emptyWhenZero
                    className="form-input"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">B2B Wholesale Price (₹)</label>
                  <NumericInput
                    value={editingProduct.b2bWholesalePrice}
                    onValueChange={(v) => setEditingProduct({ ...editingProduct, b2bWholesalePrice: v })}
                    emptyWhenZero
                    className="form-input"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">B2B MOQ (Units)</label>
                  <NumericInput
                    min={1}
                    allowDecimal={false}
                    value={editingProduct.b2bMoq}
                    onValueChange={(v) => setEditingProduct({ ...editingProduct, b2bMoq: v })}
                    className="form-input"
                    required
                  />
                </div>

                {/* Stock Status & Inventory Management (Req 65-71, 79) */}
                <div style={{ gridColumn: '1 / -1', background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '1rem', marginTop: '0.25rem' }}>
                  <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#0F172A', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>📦 Product Stock Visibility & Inventory Management</span>
                    <span style={{ fontSize: '0.72rem', background: '#E0F2FE', color: '#0369A1', padding: '2px 8px', borderRadius: '4px', fontWeight: 700 }}>
                      🔒 Internal Admin Data Protected
                    </span>
                  </div>

                  <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 700 }}>Stock Status Mode</label>
                      <div className="flex items-center gap-4" style={{ marginTop: '0.35rem' }}>
                        <label className="flex items-center gap-1.5" style={{ fontSize: '0.85rem', cursor: 'pointer' }}>
                          <input
                            type="radio"
                            name="stockStatusMode"
                            value="manual"
                            checked={(editingProduct.stockStatusMode || 'manual') === 'manual'}
                            onChange={() => setEditingProduct({ ...editingProduct, stockStatusMode: 'manual' })}
                          />
                          <span>Manual Selection</span>
                        </label>
                        <label className="flex items-center gap-1.5" style={{ fontSize: '0.85rem', cursor: 'pointer' }}>
                          <input
                            type="radio"
                            name="stockStatusMode"
                            value="automatic"
                            checked={editingProduct.stockStatusMode === 'automatic'}
                            onChange={() => setEditingProduct({ ...editingProduct, stockStatusMode: 'automatic' })}
                          />
                          <span>Automatic by Inventory</span>
                        </label>
                      </div>
                      <span style={{ fontSize: '0.7rem', color: '#64748B', display: 'block', marginTop: '0.25rem' }}>
                        {editingProduct.stockStatusMode === 'automatic'
                          ? 'System automatically assigns status based on units (>50: In Stock, 1-50: Limited, 0: Out of Stock)'
                          : 'Admin directly controls the customer-facing status regardless of internal quantity'}
                      </span>
                    </div>

                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 700 }}>
                        Customer-Facing Stock Status *
                      </label>
                      <select
                        value={editingProduct.stockStatus || 'in_stock'}
                        onChange={(e) => setEditingProduct({ ...editingProduct, stockStatus: e.target.value as any })}
                        className="form-select"
                        disabled={editingProduct.stockStatusMode === 'automatic'}
                      >
                        <option value="in_stock">In Stock (✓ Customer sees "In Stock")</option>
                        <option value="limited_stock">Limited Stock (⚠ Customer sees "Limited Stock")</option>
                        <option value="out_of_stock">Out of Stock (Customer sees "Out of Stock" & ordering disabled)</option>
                      </select>
                      <span style={{ fontSize: '0.7rem', color: '#64748B', display: 'block', marginTop: '0.25rem' }}>
                        Customers & B2B clients will ONLY see this status — exact numbers are never exposed.
                      </span>
                    </div>

                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 700 }}>
                        Available Inventory Quantity (Units) *
                      </label>
                      <NumericInput
                        min={0}
                        allowDecimal={false}
                        value={editingProduct.stock ?? 2400}
                        onValueChange={(val) => {
                          setEditingProduct({
                            ...editingProduct,
                            stock: Math.max(0, val),
                            stockQuantity: Math.max(0, val),
                          });
                        }}
                        className="form-input"
                        required
                      />
                      <span style={{ fontSize: '0.7rem', color: '#0284C7', display: 'block', marginTop: '0.25rem' }}>
                        🔒 Internal Admin Data: Displayed ONLY to Super Admin & Admin in internal portals.
                      </span>
                    </div>

                    {editingProduct.stockStatusMode === 'automatic' && (
                      <div className="form-group">
                        <label className="form-label" style={{ fontWeight: 700 }}>
                          Low Stock Urgency Threshold (Units)
                        </label>
                        <NumericInput
                          min={1}
                          allowDecimal={false}
                          value={editingProduct.lowStockThreshold ?? 50}
                          onValueChange={(val) =>
                            setEditingProduct({
                              ...editingProduct,
                              lowStockThreshold: Math.max(1, val),
                            })
                          }
                          className="form-input"
                        />
                        <span style={{ fontSize: '0.7rem', color: '#64748B', display: 'block', marginTop: '0.25rem' }}>
                          Inventory at or below this triggers "Limited Stock" status automatically.
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="form-group">
                <ImageUpload
                  label="Product Images (Upload Directly from Device)"
                  helperText="Upload product photos from device (JPG, PNG, WebP). The first image serves as the main catalog cover photo."
                  folder="products"
                  value={editingProduct.images}
                  multiple={true}
                  maxFiles={5}
                  onChange={(val) => {
                    const imgs = Array.isArray(val) ? val.filter(Boolean) : val ? [val] : [];
                    setEditingProduct({ ...editingProduct, images: imgs });
                  }}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Short Description</label>
                <textarea
                  rows={2}
                  value={editingProduct.shortDescription}
                  onChange={(e) => setEditingProduct({ ...editingProduct, shortDescription: e.target.value })}
                  className="form-textarea"
                />
              </div>

              <div className="flex justify-end gap-3" style={{ marginTop: '1.5rem' }}>
                <button type="button" onClick={() => setShowProductModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Product to Catalog
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Category Modal */}
      {showCategoryModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '540px', width: '100%' }}>
            <div className="flex justify-between items-center" style={{ marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  {categoryForm.isNew ? 'Create New Category' : `Edit Category: ${categoryOriginalName}`}
                </h3>
                <p style={{ fontSize: '0.75rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  {categoryForm.isNew
                    ? 'Define a new taxonomy group for the B2C & B2B storefronts.'
                    : 'Changes to category name will automatically synchronize all linked products.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--slate-400)', fontSize: '1.2rem' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCategorySubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Category Name *</label>
                <input
                  type="text"
                  value={categoryForm.name}
                  onChange={(e) => {
                    const newName = e.target.value;
                    setCategoryForm((prev) => ({
                      ...prev,
                      name: newName,
                      id: prev.isNew ? newName.toLowerCase().replace(/[^a-z0-9]+/g, '-') : prev.id,
                    }));
                  }}
                  placeholder="e.g. Sustainable & Agri-Waste-Based Paper, Notebooks"
                  className="form-input"
                  required
                />
              </div>

              <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">Slug / ID *</label>
                  <input
                    type="text"
                    value={categoryForm.id}
                    onChange={(e) => setCategoryForm({ ...categoryForm, id: e.target.value })}
                    placeholder="e.g. notebooks-journals"
                    className="form-input"
                    required
                  />
                  <span style={{ fontSize: '0.7rem', color: 'var(--slate-400)' }}>Used as unique internal key</span>
                </div>
                <div className="form-group">
                  <label className="form-label">Icon / Emoji</label>
                  <input
                    type="text"
                    value={categoryForm.icon}
                    onChange={(e) => setCategoryForm({ ...categoryForm, icon: e.target.value })}
                    placeholder="🪑, 📺, 🤖"
                    className="form-input"
                    style={{ textAlign: 'center', fontSize: '1.1rem' }}
                  />
                  <span style={{ fontSize: '0.7rem', color: 'var(--slate-400)' }}>Emoji or symbol</span>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea
                  rows={2}
                  value={categoryForm.description}
                  onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                  placeholder="Short overview of what products belong in this category..."
                  className="form-textarea"
                />
              </div>

              <div className="form-group">
                <ImageUpload
                  label="Category Cover Banner Image (Upload Directly from Device)"
                  helperText="Upload category card banner or cover photo directly from your device (JPG, PNG, WebP)."
                  folder="categories"
                  value={categoryForm.image}
                  aspectRatio="banner"
                  onChange={(val) => {
                    const img = Array.isArray(val) ? val[0] || '' : val;
                    setCategoryForm({ ...categoryForm, image: img });
                  }}
                />
              </div>

              <div className="flex justify-end gap-3" style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
                <button type="button" onClick={() => setShowCategoryModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {categoryForm.isNew ? 'Create Category' : 'Update Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Official Printable Statutory GST Tax Invoice Modal */}
      {selectedOrderForInvoice && (
        <OrderInvoiceModal
          order={selectedOrderForInvoice.order}
          isB2B={selectedOrderForInvoice.isB2B}
          onClose={() => setSelectedOrderForInvoice(null)}
        />
      )}

      {/* Official Corporate Quotation Modal */}
      {selectedAdminQuotation && (
        <QuotationModal
          quotation={selectedAdminQuotation}
          onClose={() => setSelectedAdminQuotation(null)}
          onAcceptAndConvert={(q) => {
            handleConvertQuotationToOrder(q.id);
            setSelectedAdminQuotation(null);
          }}
        />
      )}

      {/* 1. Change Super Admin Password Modal */}
      {showChangeSuperAdminPasswordModal && (
        <div className="modal-overlay" onClick={() => setShowChangeSuperAdminPasswordModal(false)}>
          <div className="modal-content" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center" style={{ marginBottom: '1.25rem' }}>
              <div className="flex items-center gap-2">
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'linear-gradient(135deg, #9333EA 0%, #7E22CE 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#FFF',
                  }}
                >
                  <Lock size={16} />
                </div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  Change Super Admin Password
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowChangeSuperAdminPasswordModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--slate-400)', fontSize: '1.2rem' }}
              >
                ✕
              </button>
            </div>

            {superAdminPassError && (
              <div
                style={{
                  background: 'var(--rose-50)',
                  border: '1px solid var(--rose-100)',
                  color: 'var(--rose-600)',
                  padding: '0.65rem 0.85rem',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.82rem',
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <AlertCircle size={16} />
                <span>{superAdminPassError}</span>
              </div>
            )}

            {superAdminPassSuccess && (
              <div
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  color: '#065F46',
                  padding: '0.65rem 0.85rem',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.82rem',
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <CheckCircle2 size={16} />
                <span>{superAdminPassSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSuperAdminChangePasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Current Super Admin Password *</label>
                <input
                  type="password"
                  value={superAdminCurrentPassword}
                  onChange={(e) => setSuperAdminCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">New Password * (Min. 6 chars)</label>
                <input
                  type="password"
                  value={superAdminNewPassword}
                  onChange={(e) => setSuperAdminNewPassword(e.target.value)}
                  placeholder="Enter secure new password"
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Confirm New Password *</label>
                <input
                  type="password"
                  value={superAdminConfirmPassword}
                  onChange={(e) => setSuperAdminConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="form-input"
                  required
                />
              </div>

              <div className="flex justify-end gap-3" style={{ marginTop: '0.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
                <button type="button" onClick={() => setShowChangeSuperAdminPasswordModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Update Super Admin Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Edit User Credentials Modal */}
      {showEditCredModal && editingCredTarget && (
        <div className="modal-overlay" onClick={() => setShowEditCredModal(false)}>
          <div className="modal-content" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center" style={{ marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  Edit User ID & Credentials
                </h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  Super Admin direct credential override for {editingCredTarget.name} ({editingCredTarget.type.toUpperCase()})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditCredModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--slate-400)', fontSize: '1.2rem' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCredSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Account / Display Name</label>
                <input
                  type="text"
                  value={editCredForm.name}
                  onChange={(e) => setEditCredForm({ ...editCredForm, name: e.target.value })}
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  {editingCredTarget.type === 'admin' ? 'Administrative User ID *' : 'Primary Login Email *'}
                </label>
                <input
                  type="text"
                  value={editCredForm.identifier}
                  onChange={(e) => setEditCredForm({ ...editCredForm, identifier: e.target.value })}
                  className="form-input"
                  required
                />
                <span style={{ fontSize: '0.72rem', color: 'var(--slate-400)' }}>
                  {editingCredTarget.type === 'admin'
                    ? 'Unique login handle without spaces (e.g. admin_ops)'
                    : 'Registered email used for authentication'}
                </span>
              </div>

              <div className="form-group">
                <label className="form-label">
                  {editingCredTarget.type === 'admin' ? 'Official Work Email *' : 'Contact Mobile / Phone *'}
                </label>
                <input
                  type="text"
                  value={editCredForm.secondaryIdentifier}
                  onChange={(e) => setEditCredForm({ ...editCredForm, secondaryIdentifier: e.target.value })}
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Set New Password (Direct Super Admin Override)</label>
                <input
                  type="text"
                  value={editCredForm.newPassword}
                  onChange={(e) => setEditCredForm({ ...editCredForm, newPassword: e.target.value })}
                  placeholder="Leave as is or enter new password"
                  className="form-input"
                  style={{ fontFamily: 'monospace', fontWeight: 600 }}
                  required
                />
                <span style={{ fontSize: '0.72rem', color: '#047857' }}>
                  ✓ Super Admin has master privilege to set cleartext passwords directly
                </span>
              </div>

              <div className="flex justify-end gap-3" style={{ marginTop: '0.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
                <button type="button" onClick={() => setShowEditCredModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Trigger OTP Password Reset Modal */}
      {showOtpResetModal && otpResetTarget && (
        <div className="modal-overlay" onClick={() => setShowOtpResetModal(false)}>
          <div className="modal-content" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center" style={{ marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  OTP-Authenticated Password Reset
                </h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  Cryptographic OTP verification for {otpResetTarget.name} ({otpResetTarget.identifier})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOtpResetModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--slate-400)', fontSize: '1.2rem' }}
              >
                ✕
              </button>
            </div>

            {/* Production Email OTP Dispatch Notice */}
            {generatedOtpInfo && (
              <div
                style={{
                  background: 'linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 100%)',
                  border: '1.5px solid #10B981',
                  borderRadius: '12px',
                  padding: '1rem',
                  marginBottom: '1.25rem',
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.08)',
                }}
              >
                <div className="flex items-center justify-between" style={{ marginBottom: '0.4rem' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#047857', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Mail size={14} /> Production Email OTP Dispatched
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 600 }}>Valid for 10 minutes</span>
                </div>
                <div style={{ fontSize: '0.84rem', color: '#064E3B', lineHeight: 1.5 }}>
                  A secure 6-digit verification code was generated and emailed to <strong>{generatedOtpInfo.targetIdentifier}</strong>.
                  Please ask the account holder to check their email inbox (and spam folder) and enter the code below.
                </div>
                <div className="flex items-center justify-between" style={{ marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #A7F3D0' }}>
                  <span style={{ fontSize: '0.75rem', color: '#065F46' }}>Didn't receive the email?</span>
                  <button
                    type="button"
                    onClick={handleResendAdminOtp}
                    disabled={isResendingAdminOtp}
                    className="btn btn-sm"
                    style={{
                      background: '#10B981',
                      color: '#FFFFFF',
                      fontSize: '0.75rem',
                      padding: '0.3rem 0.75rem',
                      borderRadius: '6px',
                      border: 'none',
                    }}
                  >
                    {isResendingAdminOtp ? 'Dispatching...' : 'Resend Verification Code'}
                  </button>
                </div>
              </div>
            )}

            {otpResetMsg && (
              <div
                style={{
                  background: otpResetMsg.success ? '#ECFDF5' : 'var(--rose-50)',
                  border: `1px solid ${otpResetMsg.success ? '#A7F3D0' : 'var(--rose-100)'}`,
                  color: otpResetMsg.success ? '#065F46' : 'var(--rose-600)',
                  padding: '0.65rem 0.85rem',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.82rem',
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                {otpResetMsg.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>{otpResetMsg.text}</span>
              </div>
            )}

            <form onSubmit={handleExecuteOtpReset} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">6-Digit Verification OTP *</label>
                <input
                  type="text"
                  maxLength={6}
                  value={otpResetForm.inputOtp}
                  onChange={(e) => setOtpResetForm({ ...otpResetForm, inputOtp: e.target.value.replace(/\D/g, '') })}
                  placeholder="Enter 6-digit verification code"
                  className="form-input"
                  style={{ fontFamily: 'monospace', fontSize: '1.1rem', letterSpacing: '2px', fontWeight: 700 }}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">New Password * (Min. 6 chars)</label>
                <input
                  type="password"
                  value={otpResetForm.newPassword}
                  onChange={(e) => setOtpResetForm({ ...otpResetForm, newPassword: e.target.value })}
                  placeholder="Enter secure new password"
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Confirm New Password *</label>
                <input
                  type="password"
                  value={otpResetForm.confirmPassword}
                  onChange={(e) => setOtpResetForm({ ...otpResetForm, confirmPassword: e.target.value })}
                  placeholder="Re-enter new password"
                  className="form-input"
                  required
                />
              </div>

              <div className="flex justify-end gap-3" style={{ marginTop: '0.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
                <button type="button" onClick={() => setShowOtpResetModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Verify OTP & Reset Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Test Razorpay Checkout Modal */}
      {adminTestCheckoutOpen && (
        <RazorpayCheckoutModal
          isOpen={adminTestCheckoutOpen}
          onClose={() => setAdminTestCheckoutOpen(false)}
          amount={1599}
          orderNumber={`KM-TEST-${Math.floor(1000 + Math.random() * 9000)}`}
          customerName="Admin Portal Tester"
          customerEmail="admin@kognitiminds.com"
          customerPhone={WHATSAPP_NUMBER}
          description="Admin Gateway Diagnostic Test Transaction"
          isB2B={false}
          onSuccess={(response) => {
            refreshRazorpayTransactions();
            alert(`Test payment successful! Captured ID: ${response.razorpay_payment_id}`);
          }}
        />
      )}

      {/* 1. Complete Order Inspection Modal */}
      {selectedOrderForInspection && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1050,
            padding: '1rem',
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: '850px',
              maxHeight: '90vh',
              overflowY: 'auto',
              background: '#FFFFFF',
              borderRadius: '16px',
              padding: '1.75rem',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            }}
          >
            {/* Modal Header */}
            <div className="flex justify-between items-start" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                    Order {selectedOrderForInspection.order.orderNumber}
                  </h3>
                  <span className={`badge ${selectedOrderForInspection.type === 'b2b' ? 'badge-dark' : 'badge-blue'}`} style={{ fontSize: '0.75rem' }}>
                    {selectedOrderForInspection.type === 'b2b' ? 'B2B Institutional' : 'B2C Retail'}
                  </span>
                  {selectedOrderForInspection.order.orderStatus === 'placed' && (
                    <span className="badge badge-amber" style={{ fontSize: '0.75rem' }}>
                      🟡 ORDER PLACED (NEEDS REVIEW)
                    </span>
                  )}
                  {selectedOrderForInspection.order.orderStatus === 'confirmed' && (
                    <span className="badge badge-green" style={{ fontSize: '0.75rem' }}>
                      🟢 ORDER CONFIRMED
                    </span>
                  )}
                  {selectedOrderForInspection.order.orderStatus === 'rejected' && (
                    <span className="badge badge-red" style={{ fontSize: '0.75rem' }}>
                      🔴 ORDER REJECTED
                    </span>
                  )}
                  {['processing', 'packed', 'shipped', 'delivered'].includes(selectedOrderForInspection.order.orderStatus) && (
                    <span className="badge badge-blue" style={{ fontSize: '0.75rem' }}>
                      {selectedOrderForInspection.order.orderStatus.toUpperCase()}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)', marginTop: '0.25rem' }}>
                  Placed on {new Date(selectedOrderForInspection.order.createdAt).toLocaleString('en-IN', {
                    dateStyle: 'full',
                    timeStyle: 'medium',
                  })}
                </div>
              </div>

              <button
                onClick={() => setSelectedOrderForInspection(null)}
                style={{
                  background: 'var(--slate-100)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--slate-600)',
                }}
              >
                ✕
              </button>
            </div>

            {/* Rejection Alert if rejected */}
            {selectedOrderForInspection.order.orderStatus === 'rejected' && (
              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1.5px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: '10px',
                  padding: '1rem',
                  marginBottom: '1.25rem',
                  display: 'flex',
                  gap: '0.75rem',
                  alignItems: 'flex-start',
                }}
              >
                <XCircle size={20} className="text-red-500" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontSize: '0.85rem' }}>
                  <div style={{ fontWeight: 800, color: '#991B1B' }}>Order Rejected by Admin Desk</div>
                  <div style={{ color: '#7F1D1D', marginTop: '0.2rem' }}>
                    Reason: <strong>{selectedOrderForInspection.order.rejectionReason || 'Verification criteria not met.'}</strong>
                  </div>
                  {selectedOrderForInspection.order.rejectedBy && (
                    <div style={{ fontSize: '0.75rem', color: '#991B1B', marginTop: '0.25rem' }}>
                      Declined by: {selectedOrderForInspection.order.rejectedBy} on{' '}
                      {selectedOrderForInspection.order.rejectedAt
                        ? new Date(selectedOrderForInspection.order.rejectedAt).toLocaleString('en-IN')
                        : 'Recorded'}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Confirmation Alert if confirmed */}
            {selectedOrderForInspection.order.orderStatus === 'confirmed' && (
              <div
                style={{
                  background: 'rgba(16, 185, 129, 0.08)',
                  border: '1.5px solid rgba(16, 185, 129, 0.3)',
                  borderRadius: '10px',
                  padding: '0.85rem 1rem',
                  marginBottom: '1.25rem',
                  display: 'flex',
                  gap: '0.75rem',
                  alignItems: 'center',
                }}
              >
                <CheckCircle2 size={18} className="text-emerald-600" />
                <div style={{ fontSize: '0.85rem', color: '#065F46' }}>
                  <strong>Order Confirmed & Approved for Dispatch</strong>
                  {selectedOrderForInspection.order.confirmedBy && (
                    <span> — Confirmed by {selectedOrderForInspection.order.confirmedBy}</span>
                  )}
                </div>
              </div>
            )}

            {/* Customer & Address Details Grid */}
            <div
              className="grid"
              style={{
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '1rem',
                marginBottom: '1.25rem',
              }}
            >
              <div style={{ background: 'var(--slate-50)', padding: '1rem', borderRadius: '10px', fontSize: '0.82rem' }}>
                <div style={{ fontWeight: 700, color: 'var(--slate-900)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Users size={15} /> Customer & Contact Details
                </div>
                <div>
                  <strong>
                    {selectedOrderForInspection.type === 'b2b'
                      ? (selectedOrderForInspection.order as B2BOrder).businessName
                      : (selectedOrderForInspection.order as B2COrder).customerName}
                  </strong>
                </div>
                {selectedOrderForInspection.type === 'b2b' && (
                  <div style={{ color: 'var(--slate-600)', marginTop: '0.2rem' }}>
                    GSTIN: <code>{(selectedOrderForInspection.order as B2BOrder).gstin || 'N/A'}</code>
                  </div>
                )}
                <div style={{ color: 'var(--slate-600)', marginTop: '0.2rem' }}>
                  Email: {selectedOrderForInspection.type === 'b2b'
                    ? (selectedOrderForInspection.order as B2BOrder).businessName + ' Enterprise'
                    : (selectedOrderForInspection.order as B2COrder).customerEmail || 'N/A'}
                </div>
                <div style={{ color: 'var(--slate-600)', marginTop: '0.2rem' }}>
                  Phone: {selectedOrderForInspection.type === 'b2b'
                    ? (selectedOrderForInspection.order as B2BOrder).billingAddress?.phone || 'N/A'
                    : (selectedOrderForInspection.order as B2COrder).customerPhone || (selectedOrderForInspection.order as B2COrder).shippingAddress?.phone || 'N/A'}
                </div>
              </div>

              <div style={{ background: 'var(--slate-50)', padding: '1rem', borderRadius: '10px', fontSize: '0.82rem' }}>
                <div style={{ fontWeight: 700, color: 'var(--slate-900)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Truck size={15} /> Shipping & Delivery Address
                </div>
                {selectedOrderForInspection.type === 'b2b' ? (
                  <div>
                    <div>{(selectedOrderForInspection.order as B2BOrder).shippingAddress?.street}</div>
                    <div>
                      {(selectedOrderForInspection.order as B2BOrder).shippingAddress?.city},{' '}
                      {(selectedOrderForInspection.order as B2BOrder).shippingAddress?.state} -{' '}
                      {(selectedOrderForInspection.order as B2BOrder).shippingAddress?.pincode}
                    </div>
                    <div style={{ color: 'var(--slate-500)', marginTop: '0.2rem' }}>India</div>
                  </div>
                ) : (
                  <div>
                    <div>{(selectedOrderForInspection.order as B2COrder).shippingAddress?.street}</div>
                    <div>
                      {(selectedOrderForInspection.order as B2COrder).shippingAddress?.city},{' '}
                      {(selectedOrderForInspection.order as B2COrder).shippingAddress?.state} -{' '}
                      {(selectedOrderForInspection.order as B2COrder).shippingAddress?.pincode}
                    </div>
                    <div style={{ color: 'var(--slate-500)', marginTop: '0.2rem' }}>India</div>
                  </div>
                )}
              </div>

              <div style={{ background: 'var(--slate-50)', padding: '1rem', borderRadius: '10px', fontSize: '0.82rem' }}>
                <div style={{ fontWeight: 700, color: 'var(--slate-900)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <CreditCard size={15} /> Payment Gateway & Settlement Audit
                  </span>
                  {selectedOrderForInspection.type === 'b2b' && (
                    (selectedOrderForInspection.order as B2BOrder).source &&
                    (selectedOrderForInspection.order as B2BOrder).source !== 'web' ? (
                      <button
                        onClick={() => handleOpenOfflinePayment(selectedOrderForInspection.order as B2BOrder)}
                        className="btn btn-primary btn-sm"
                        style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem', background: '#059669', borderColor: '#059669' }}
                      >
                        💰 Record Payment
                      </button>
                    ) : (
                      <span
                        className="badge"
                        style={{
                          background: 'rgba(59, 130, 246, 0.1)',
                          color: '#2563EB',
                          border: '1px solid rgba(59, 130, 246, 0.3)',
                          fontSize: '0.7rem',
                          padding: '0.2rem 0.5rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                        }}
                        title="Automated Website Order: Processed via Razorpay Gateway. Manual alteration disabled."
                      >
                        <Lock size={11} /> Razorpay Online Gateway
                      </span>
                    )
                  )}
                </div>
                <div className="flex justify-between" style={{ marginBottom: '0.25rem' }}>
                  <span style={{ color: 'var(--slate-500)' }}>Method / Channel:</span>
                  <strong>
                    {selectedOrderForInspection.type === 'b2b'
                      ? ((selectedOrderForInspection.order as B2BOrder).paymentMode
                          ? (selectedOrderForInspection.order as B2BOrder).paymentMode?.replace('_', ' ').toUpperCase()
                          : (selectedOrderForInspection.order as B2BOrder).paymentTerms || 'PREPAID')
                      : (selectedOrderForInspection.order as B2COrder).paymentMethod === 'razorpay'
                      ? 'Razorpay Online'
                      : (selectedOrderForInspection.order as B2COrder).paymentMethod.toUpperCase()}
                  </strong>
                </div>
                <div className="flex justify-between" style={{ marginBottom: '0.25rem' }}>
                  <span style={{ color: 'var(--slate-500)' }}>Payment Status:</span>
                  <span
                    className={`badge ${
                      selectedOrderForInspection.order.paymentStatus === 'paid'
                        ? 'badge-green'
                        : selectedOrderForInspection.order.paymentStatus === 'partially_paid'
                        ? 'badge-blue'
                        : 'badge-amber'
                    }`}
                    style={{ fontSize: '0.7rem' }}
                  >
                    {selectedOrderForInspection.order.paymentStatus.toUpperCase()}
                  </span>
                </div>

                {selectedOrderForInspection.type === 'b2b' && (
                  <div style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-subtle)' }}>
                    <div className="flex justify-between" style={{ marginBottom: '0.2rem' }}>
                      <span style={{ color: 'var(--slate-500)' }}>Order Total:</span>
                      <strong>₹{(selectedOrderForInspection.order as B2BOrder).grandTotal.toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="flex justify-between" style={{ marginBottom: '0.2rem' }}>
                      <span style={{ color: 'var(--slate-500)' }}>Amount Paid:</span>
                      <strong style={{ color: '#059669' }}>
                        ₹{((selectedOrderForInspection.order as B2BOrder).amountPaid || ((selectedOrderForInspection.order as B2BOrder).paymentStatus === 'paid' ? (selectedOrderForInspection.order as B2BOrder).grandTotal : 0)).toLocaleString('en-IN')}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--slate-500)' }}>Remaining Balance Due:</span>
                      <strong style={{ color: ((selectedOrderForInspection.order as B2BOrder).amountDue || 0) > 0 ? '#DC2626' : '#059669' }}>
                        ₹{((selectedOrderForInspection.order as B2BOrder).amountDue !== undefined ? (selectedOrderForInspection.order as B2BOrder).amountDue : ((selectedOrderForInspection.order as B2BOrder).paymentStatus === 'paid' ? 0 : (selectedOrderForInspection.order as B2BOrder).grandTotal))?.toLocaleString('en-IN')}
                      </strong>
                    </div>

                    {(selectedOrderForInspection.order as B2BOrder).paymentRecords && (selectedOrderForInspection.order as B2BOrder).paymentRecords!.length > 0 && (
                      <div style={{ marginTop: '0.5rem', fontSize: '0.72rem', color: 'var(--slate-600)' }}>
                        <strong>Payment History ({(selectedOrderForInspection.order as B2BOrder).paymentRecords!.length} logged):</strong>
                        {(selectedOrderForInspection.order as B2BOrder).paymentRecords!.map((rec, i) => (
                          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.15rem', color: 'var(--slate-500)' }}>
                            <span>• {rec.paymentDate}: ₹{rec.amount.toLocaleString('en-IN')} ({rec.paymentMode.replace('_', ' ').toUpperCase()})</span>
                            <span>{rec.transactionReference || rec.transactionRef || rec.chequeNumber || ''}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {selectedOrderForInspection.order.paymentDetails?.transactionId && (
                  <div style={{ marginTop: '0.4rem', fontSize: '0.75rem', color: 'var(--slate-600)' }}>
                    Payment ID: <code style={{ background: 'var(--slate-200)', padding: '0.1rem 0.3rem', borderRadius: '4px' }}>{selectedOrderForInspection.order.paymentDetails.transactionId}</code>
                  </div>
                )}
              </div>
            </div>

            {/* Products Table */}
            <div className="table-responsive-wrapper" style={{ border: '1px solid var(--border-color)', borderRadius: '10px', overflowX: 'auto', marginBottom: '1.25rem' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', minWidth: '450px' }}>
                <thead>
                  <tr style={{ background: 'var(--slate-50)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                    <th style={{ padding: '0.65rem 0.85rem' }}>Product</th>
                    <th style={{ padding: '0.65rem 0.85rem' }}>Unit Price</th>
                    <th style={{ padding: '0.65rem 0.85rem' }}>Qty</th>
                    <th style={{ padding: '0.65rem 0.85rem', textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedOrderForInspection.order.items.map((item, idx) => {
                    const unitPrice =
                      selectedOrderForInspection.type === 'b2b'
                        ? (item as B2BOrderItemSummary).effectiveUnitPrice || (item as B2BOrderItemSummary).wholesalePrice
                        : (item as OrderItemSummary).unitPrice;

                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.65rem 0.85rem', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          {item.image && (
                            <img
                              src={item.image}
                              alt={item.productName}
                              style={{ width: '36px', height: '36px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-color)' }}
                            />
                          )}
                          <div>
                            <div style={{ fontWeight: 700, color: 'var(--slate-800)' }}>{item.productName}</div>
                            {item.sku && <div style={{ fontSize: '0.72rem', color: 'var(--slate-500)' }}>SKU: {item.sku}</div>}
                          </div>
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem' }}>₹{unitPrice.toLocaleString('en-IN')}</td>
                        <td style={{ padding: '0.65rem 0.85rem', fontWeight: 700 }}>{item.quantity}</td>
                        <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 700 }}>
                          ₹{item.total.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Financial Totals */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1.5rem' }}>
              <div style={{ width: '100%', maxWidth: '320px', fontSize: '0.85rem' }}>
                <div className="flex justify-between" style={{ padding: '0.3rem 0', color: 'var(--slate-600)' }}>
                  <span>Subtotal (Taxable):</span>
                  <span>
                    ₹
                    {(selectedOrderForInspection.type === 'b2b'
                      ? (selectedOrderForInspection.order as B2BOrder).taxableAmount
                      : (selectedOrderForInspection.order as B2COrder).subtotal
                    ).toLocaleString('en-IN')}
                  </span>
                </div>

                {selectedOrderForInspection.type === 'b2c' && (selectedOrderForInspection.order as B2COrder).discount > 0 && (
                  <div className="flex justify-between" style={{ padding: '0.3rem 0', color: '#059669', fontWeight: 600 }}>
                    <span>
                      Coupon Discount {(selectedOrderForInspection.order as B2COrder).couponCode ? `(${(selectedOrderForInspection.order as B2COrder).couponCode})` : ''}:
                    </span>
                    <span>-₹{(selectedOrderForInspection.order as B2COrder).discount.toLocaleString('en-IN')}</span>
                  </div>
                )}

                {selectedOrderForInspection.type === 'b2b' && (selectedOrderForInspection.order as B2BOrder).bulkDiscountTotal > 0 && (
                  <div className="flex justify-between" style={{ padding: '0.3rem 0', color: '#059669', fontWeight: 600 }}>
                    <span>Bulk Tier Discount:</span>
                    <span>-₹{(selectedOrderForInspection.order as B2BOrder).bulkDiscountTotal.toLocaleString('en-IN')}</span>
                  </div>
                )}

                <div className="flex justify-between" style={{ padding: '0.3rem 0', color: 'var(--slate-600)' }}>
                  <span>GST / Tax:</span>
                  <span>
                    ₹
                    {(selectedOrderForInspection.type === 'b2b'
                      ? (selectedOrderForInspection.order as B2BOrder).totalGst
                      : (selectedOrderForInspection.order as B2COrder).gstAmount
                    ).toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex justify-between" style={{ padding: '0.3rem 0', color: 'var(--slate-600)' }}>
                  <span>Shipping Charges:</span>
                  <span>
                    {(selectedOrderForInspection.type === 'b2b'
                      ? (selectedOrderForInspection.order as B2BOrder).shippingFee
                      : (selectedOrderForInspection.order as B2COrder).shippingFee
                    ) === 0 ? (
                      <span style={{ color: '#059669', fontWeight: 600 }}>FREE</span>
                    ) : (
                      `₹${(selectedOrderForInspection.type === 'b2b'
                        ? (selectedOrderForInspection.order as B2BOrder).shippingFee
                        : (selectedOrderForInspection.order as B2COrder).shippingFee
                      ).toLocaleString('en-IN')}`
                    )}
                  </span>
                </div>

                <div
                  className="flex justify-between"
                  style={{
                    padding: '0.6rem 0',
                    borderTop: '1.5px solid var(--border-color)',
                    marginTop: '0.4rem',
                    fontSize: '1.05rem',
                    fontWeight: 800,
                    color: 'var(--slate-900)',
                  }}
                >
                  <span>Grand Total:</span>
                  <span style={{ color: 'var(--primary)' }}>
                    ₹
                    {(selectedOrderForInspection.type === 'b2b'
                      ? (selectedOrderForInspection.order as B2BOrder).grandTotal
                      : (selectedOrderForInspection.order as B2COrder).total
                    ).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div
              className="flex justify-between items-center flex-wrap gap-3"
              style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1.25rem' }}
            >
              <div className="flex items-center gap-2">
                {canConfirmOrders && selectedOrderForInspection.order.orderStatus !== 'confirmed' && selectedOrderForInspection.order.orderStatus !== 'delivered' && (
                  <button
                    onClick={() => handleConfirmOrder(selectedOrderForInspection.type, selectedOrderForInspection.order.id)}
                    className="btn btn-primary"
                    style={{ background: '#059669', borderColor: '#059669', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    <CheckCircle2 size={16} /> Confirm Order
                  </button>
                )}

                {selectedOrderForInspection.order.orderStatus !== 'rejected' && selectedOrderForInspection.order.orderStatus !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ord = selectedOrderForInspection.order;
                      const res = ord.shipmozoOrderId && !ord.shipmozoAwb
                        ? await shipmozoService.assignCourier({
                            shipmozoOrderId: ord.shipmozoOrderId,
                            orderNumber: ord.orderNumber,
                            orderId: ord.id,
                            order: ord,
                          })
                        : await shipmozoService.pushOrder(ord, {
                            orderType: selectedOrderForInspection.type,
                            assignCourier: Boolean(ord.shipmozoOrderId),
                          });
                      if (res.success) {
                        onRefresh();
                        setOrderSuccessMsg(
                          `Shipmozo synced (${res.shipment?.shipmozoOrderId || ord.shipmozoOrderId}${res.shipment?.awbNumber ? ` • AWB: ${res.shipment.awbNumber}` : ''}).`
                        );
                        setTimeout(() => setOrderSuccessMsg(null), 5000);
                      } else {
                        alert(res.error || 'Unable to sync with Shipmozo');
                      }
                    }}
                    className="btn btn-secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderColor: '#0284C7', color: '#0369A1' }}
                  >
                    <Truck size={16} />
                    {selectedOrderForInspection.order.shipmozoOrderId
                      ? selectedOrderForInspection.order.shipmozoAwb
                        ? `AWB: ${selectedOrderForInspection.order.shipmozoAwb}`
                        : `Assign Courier (${selectedOrderForInspection.order.shipmozoOrderId})`
                      : 'Push to Shipmozo'}
                  </button>
                )}

                {canRejectOrders && selectedOrderForInspection.order.orderStatus !== 'rejected' && selectedOrderForInspection.order.orderStatus !== 'delivered' && (
                  <button
                    onClick={() => {
                      handleOpenRejectOrderModal(
                        selectedOrderForInspection.type,
                        selectedOrderForInspection.order.id,
                        selectedOrderForInspection.order.orderNumber
                      );
                    }}
                    className="btn btn-secondary"
                    style={{ color: '#DC2626', borderColor: '#DC2626', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    <XCircle size={16} /> Reject Order
                  </button>
                )}

                {/* View Official Tax Invoice (Confirmation Gated) */}
                {selectedOrderForInspection.order.orderStatus !== 'placed' && selectedOrderForInspection.order.orderStatus !== 'rejected' ? (
                  <button
                    onClick={() => {
                      setSelectedOrderForInvoice({
                        order: selectedOrderForInspection.order,
                        isB2B: selectedOrderForInspection.type === 'b2b',
                      });
                    }}
                    className="btn btn-secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    <FileText size={16} /> View Tax Invoice
                  </button>
                ) : (
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      color: '#92400e',
                      background: '#fef3c7',
                      border: '1px solid #fde68a',
                      borderRadius: '6px',
                      padding: '0.45rem 0.65rem',
                    }}
                  >
                    🔒 Invoice on Confirmation
                  </span>
                )}

                {selectedOrderForInspection.type === 'b2b' && (
                  (selectedOrderForInspection.order as B2BOrder).source &&
                  (selectedOrderForInspection.order as B2BOrder).source !== 'web' ? (
                    <button
                      onClick={() => handleOpenOfflinePayment(selectedOrderForInspection.order as B2BOrder)}
                      className="btn btn-primary"
                      style={{ background: '#0284C7', borderColor: '#0284C7', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                    >
                      <CreditCard size={16} /> Record Offline Payment
                    </button>
                  ) : (
                    <span
                      className="badge"
                      style={{
                        background: 'rgba(59, 130, 246, 0.1)',
                        color: '#2563EB',
                        border: '1px solid rgba(59, 130, 246, 0.3)',
                        padding: '0.5rem 0.85rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        fontWeight: 700,
                        fontSize: '0.8rem',
                      }}
                      title="Automated Website Order: Payments are processed via Razorpay online gateway."
                    >
                      <Lock size={14} /> Razorpay Online Gateway (Manual Alteration Prohibited)
                    </span>
                  )
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedOrderForInspection(null)}
                className="btn btn-secondary"
              >
                Close Inspection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Order Rejection Reason Modal */}
      {orderRejectionModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '1rem',
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: '500px',
              background: '#FFFFFF',
              borderRadius: '16px',
              padding: '1.75rem',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            }}
          >
            <div className="flex items-center gap-2" style={{ marginBottom: '1rem' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: 'rgba(239, 68, 68, 0.12)',
                  color: '#DC2626',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AlertCircle size={20} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  Reject Order {orderRejectionModal.orderNumber}
                </h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                  This will mark the order as Rejected and update the customer tracking status.
                </div>
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">Select Standard Reason</label>
              <select
                onChange={(e) => setOrderRejectionReason(e.target.value)}
                className="form-select"
                defaultValue="Verification criteria not met / Address unserviceable"
              >
                <option value="Verification criteria not met / Address unserviceable">
                  Verification criteria not met / Address unserviceable
                </option>
                <option value="Inventory stock unavailable or discontinued">
                  Inventory stock unavailable or discontinued
                </option>
                <option value="Compliance or GST documentation incomplete">
                  Compliance or GST documentation incomplete
                </option>
                <option value="Customer requested cancellation prior to dispatch">
                  Customer requested cancellation prior to dispatch
                </option>
                <option value="Other administrative grounds">
                  Other administrative grounds
                </option>
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: '1.5rem' }}>
              <label className="form-label">Detailed Notes / Custom Reason</label>
              <textarea
                value={orderRejectionReason}
                onChange={(e) => setOrderRejectionReason(e.target.value)}
                rows={3}
                className="form-textarea"
                placeholder="Specify precise reason for rejecting this order..."
                required
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setOrderRejectionModal(null);
                  setOrderRejectionReason('');
                }}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmOrderRejection}
                className="btn btn-primary"
                style={{ background: '#DC2626', borderColor: '#DC2626' }}
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Create / Edit Coupon Modal */}
      {showCouponModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1060,
            padding: '1rem',
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: '560px',
              maxHeight: '90vh',
              overflowY: 'auto',
              background: '#FFFFFF',
              borderRadius: '16px',
              padding: '1.75rem',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            }}
          >
            <div className="flex justify-between items-center" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                {editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : 'Create New Promotional Coupon'}
              </h3>
              <button
                onClick={() => setShowCouponModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--slate-500)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCouponSubmit}>
              <div className="form-group">
                <label className="form-label">Coupon Code *</label>
                <input
                  type="text"
                  value={couponCodeInput}
                  onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                  placeholder="e.g. FESTIVE20, DIWALI500"
                  className="form-input"
                  style={{ textTransform: 'uppercase', fontFamily: 'monospace', fontWeight: 700 }}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Description / Offer Details</label>
                <input
                  type="text"
                  value={couponDescriptionInput}
                  onChange={(e) => setCouponDescriptionInput(e.target.value)}
                  placeholder="e.g. 20% discount on orders above ₹1,000"
                  className="form-input"
                />
              </div>

              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Discount Type *</label>
                  <select
                    value={couponTypeInput}
                    onChange={(e) => setCouponTypeInput(e.target.value as 'percent' | 'flat')}
                    className="form-select"
                  >
                    <option value="percent">Percentage (% OFF)</option>
                    <option value="flat">Fixed Flat Amount (₹ OFF)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">
                    Discount Value {couponTypeInput === 'percent' ? '(%)' : '(₹)'} *
                  </label>
                  <NumericInput
                    min={1}
                    max={couponTypeInput === 'percent' ? 100 : 100000}
                    emptyWhenZero
                    value={couponValueInput}
                    onValueChange={setCouponValueInput}
                    className="form-input"
                    required
                  />
                </div>
              </div>

              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Min Cart Value (₹) *</label>
                  <NumericInput
                    min={0}
                    emptyWhenZero
                    value={couponMinOrderInput}
                    onValueChange={setCouponMinOrderInput}
                    className="form-input"
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Max Discount Cap (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder={couponTypeInput === 'percent' ? 'Optional cap (e.g. 500)' : 'N/A for flat'}
                    value={couponMaxDiscountInput}
                    onChange={(e) => setCouponMaxDiscountInput(e.target.value)}
                    className="form-input"
                    disabled={couponTypeInput === 'flat'}
                  />
                </div>
              </div>

              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Start Date</label>
                  <input
                    type="date"
                    value={couponStartDateInput}
                    onChange={(e) => setCouponStartDateInput(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Expiry Date</label>
                  <input
                    type="date"
                    value={couponExpiryDateInput}
                    onChange={(e) => setCouponExpiryDateInput(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem', alignItems: 'center' }}>
                <div className="form-group">
                  <label className="form-label">Usage Limit (Total times)</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Unlimited if left empty"
                    value={couponUsageLimitInput}
                    onChange={(e) => setCouponUsageLimitInput(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0, marginTop: '1rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 600, fontSize: '0.88rem' }}>
                    <input
                      type="checkbox"
                      checked={couponIsActiveInput}
                      onChange={(e) => setCouponIsActiveInput(e.target.checked)}
                    />
                    Coupon Active for Checkout
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1.25rem', marginTop: '1.25rem' }}>
                <button
                  type="button"
                  onClick={() => setShowCouponModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingCoupon ? 'Update Coupon' : 'Create & Activate Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record B2B Offline Payment Modal */}
      {showOfflinePaymentModal && orderForOfflinePayment && (
        <div className="modal-overlay" onClick={() => setShowOfflinePaymentModal(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: '540px', padding: '2rem', background: '#FFFFFF' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center" style={{ marginBottom: '1.25rem' }}>
              <div className="flex items-center gap-2.5">
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: 'rgba(2, 132, 199, 0.12)',
                    color: '#0284C7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <CreditCard size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                    Record Offline Payment
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                    Order #{orderForOfflinePayment.orderNumber} • {orderForOfflinePayment.businessName}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOfflinePaymentModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={20} className="text-slate-500" />
              </button>
            </div>

            {/* Financial Overview Card */}
            <div
              style={{
                background: 'var(--slate-50)',
                border: '1px solid var(--border-color)',
                borderRadius: '10px',
                padding: '0.85rem 1rem',
                marginBottom: '1.25rem',
                fontSize: '0.82rem',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: '0.5rem',
                textAlign: 'center',
              }}
            >
              <div>
                <div style={{ color: 'var(--slate-500)', fontSize: '0.72rem' }}>Order Grand Total</div>
                <div style={{ fontWeight: 800, color: 'var(--slate-900)', fontSize: '0.95rem' }}>
                  ₹{orderForOfflinePayment.grandTotal.toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--slate-500)', fontSize: '0.72rem' }}>Already Settled</div>
                <div style={{ fontWeight: 800, color: '#059669', fontSize: '0.95rem' }}>
                  ₹{((orderForOfflinePayment.amountPaid || (orderForOfflinePayment.paymentStatus === 'paid' ? orderForOfflinePayment.grandTotal : 0))).toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--slate-500)', fontSize: '0.72rem' }}>Current Balance Due</div>
                <div
                  style={{
                    fontWeight: 800,
                    color:
                      ((orderForOfflinePayment.amountDue !== undefined
                        ? orderForOfflinePayment.amountDue
                        : (orderForOfflinePayment.paymentStatus === 'paid' ? 0 : orderForOfflinePayment.grandTotal))) > 0
                        ? '#DC2626'
                        : '#059669',
                    fontSize: '0.95rem',
                  }}
                >
                  ₹{((orderForOfflinePayment.amountDue !== undefined
                    ? orderForOfflinePayment.amountDue
                    : (orderForOfflinePayment.paymentStatus === 'paid' ? 0 : orderForOfflinePayment.grandTotal))).toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveOfflinePayment}>
              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Payment Amount Received (₹) *</label>
                  <NumericInput
                    min={1}
                    emptyWhenZero
                    value={offlinePaymentAmount}
                    onValueChange={setOfflinePaymentAmount}
                    className="form-input"
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Payment Settlement Date *</label>
                  <input
                    type="date"
                    value={offlinePaymentDate}
                    onChange={(e) => setOfflinePaymentDate(e.target.value)}
                    className="form-input"
                    required
                  />
                </div>
              </div>

              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Payment Mode / Channel *</label>
                  <select
                    value={offlinePaymentMode}
                    onChange={(e) => setOfflinePaymentMode(e.target.value)}
                    className="form-select"
                    required
                  >
                    <option value="bank_transfer">Bank Transfer / NEFT</option>
                    <option value="rtgs">RTGS</option>
                    <option value="imps">IMPS</option>
                    <option value="cheque">Cheque</option>
                    <option value="razorpay">Online – Razorpay</option>
                    <option value="other">Other / Commercial Credit</option>
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Transaction / UTR Reference No.</label>
                  <input
                    type="text"
                    value={offlinePaymentRef}
                    onChange={(e) => setOfflinePaymentRef(e.target.value)}
                    placeholder="e.g. UTR1234567890"
                    className="form-input"
                  />
                </div>
              </div>

              {offlinePaymentMode === 'cheque' && (
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Cheque Number *</label>
                    <input
                      type="text"
                      value={offlinePaymentChequeNo}
                      onChange={(e) => setOfflinePaymentChequeNo(e.target.value)}
                      placeholder="e.g. CHQ004521"
                      className="form-input"
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Drawee Bank Name</label>
                    <input
                      type="text"
                      value={offlinePaymentBank}
                      onChange={(e) => setOfflinePaymentBank(e.target.value)}
                      placeholder="e.g. HDFC Bank Ltd"
                      className="form-input"
                    />
                  </div>
                </div>
              )}

              {offlinePaymentMode !== 'cheque' && (
                <div className="form-group" style={{ marginBottom: '1rem' }}>
                  <label className="form-label">Remitting Bank Name</label>
                  <input
                    type="text"
                    value={offlinePaymentBank}
                    onChange={(e) => setOfflinePaymentBank(e.target.value)}
                    placeholder="e.g. State Bank of India"
                    className="form-input"
                  />
                </div>
              )}

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Internal Accounting Notes / Remarks</label>
                <textarea
                  rows={2}
                  value={offlinePaymentNotes}
                  onChange={(e) => setOfflinePaymentNotes(e.target.value)}
                  placeholder="e.g. Verified with bank statement by Accounts Desk"
                  className="form-textarea"
                />
              </div>

              <div className="flex justify-end gap-2" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1.25rem' }}>
                <button
                  type="button"
                  onClick={() => setShowOfflinePaymentModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ background: '#0284C7', borderColor: '#0284C7' }}
                >
                  Save Payment & Update Balance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual B2B Quotation Creation Modal */}
      {showManualQuoteModal && (
        <div className="modal-overlay" onClick={() => setShowManualQuoteModal(false)}>
          <div
            className="modal-content"
            style={{
              maxWidth: '920px',
              maxHeight: '92vh',
              overflowY: 'auto',
              padding: '2rem',
              background: '#FFFFFF',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center" style={{ marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
              <div>
                <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  Create Manual B2B Quotation (Institutional Proposal)
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  Generate official institutional proposals with itemized products, 18% GST calculation, and commercial terms.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowManualQuoteModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={22} className="text-slate-500" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveManualQuotation(false);
              }}
            >
              {/* Section 1: Business Details */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem' }}>
                  1. Business & Client Profile
                </div>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Company / Institution Name *</label>
                    <input
                      type="text"
                      value={quoteBusinessName}
                      onChange={(e) => setQuoteBusinessName(e.target.value)}
                      placeholder="e.g. Apex Learning Solutions Pvt Ltd"
                      className="form-input"
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Contact Person *</label>
                    <input
                      type="text"
                      value={quoteContactPerson}
                      onChange={(e) => setQuoteContactPerson(e.target.value)}
                      placeholder="e.g. Vikram Sharma (Procurement Head)"
                      className="form-input"
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Phone / Mobile *</label>
                    <input
                      type="tel"
                      name="admin_quote_mobile"
                      autoComplete="off"
                      value={quoteContactPhone}
                      onChange={(e) => setQuoteContactPhone(e.target.value)}
                      placeholder="Enter 10-digit mobile number"
                      className="form-input"
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Email Address</label>
                    <input
                      type="email"
                      value={quoteContactEmail}
                      onChange={(e) => setQuoteContactEmail(e.target.value)}
                      placeholder="e.g. procurement@apexlearning.in"
                      className="form-input"
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Client GSTIN (15 Digits)</label>
                    <input
                      type="text"
                      value={quoteGstin}
                      onChange={(e) => setQuoteGstin(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                      placeholder="e.g. 07AAACE1234F1Z8"
                      className="form-input"
                      style={{ textTransform: 'uppercase', fontFamily: 'monospace', fontWeight: 600 }}
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Addresses */}
              <div style={{ marginBottom: '1.5rem', background: 'var(--slate-50)', padding: '1rem', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem' }}>
                  2. Billing & Delivery Locations
                </div>
                <div className="grid" style={{ gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Billing Street Address</label>
                    <input
                      type="text"
                      value={quoteBillingStreet}
                      onChange={(e) => setQuoteBillingStreet(e.target.value)}
                      placeholder="Plot No. 42, Tech Zone IV"
                      className="form-input"
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">City</label>
                    <input
                      type="text"
                      value={quoteBillingCity}
                      onChange={(e) => setQuoteBillingCity(e.target.value)}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">State</label>
                    <input
                      type="text"
                      value={quoteBillingState}
                      onChange={(e) => setQuoteBillingState(e.target.value)}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Pincode</label>
                    <input
                      type="text"
                      value={quoteBillingPincode}
                      onChange={(e) => setQuoteBillingPincode(e.target.value)}
                      className="form-input"
                    />
                  </div>
                </div>

                <div style={{ marginTop: '0.5rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={quoteShippingSameAsBilling}
                      onChange={(e) => setQuoteShippingSameAsBilling(e.target.checked)}
                    />
                    Shipping address is identical to Billing address
                  </label>
                </div>

                {!quoteShippingSameAsBilling && (
                  <div className="grid" style={{ gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '0.75rem', marginTop: '0.75rem' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Shipping Street Address</label>
                      <input
                        type="text"
                        value={quoteShippingStreet}
                        onChange={(e) => setQuoteShippingStreet(e.target.value)}
                        placeholder="Warehouse 3, Logistic Park"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Shipping City</label>
                      <input
                        type="text"
                        value={quoteShippingCity}
                        onChange={(e) => setQuoteShippingCity(e.target.value)}
                        className="form-input"
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Shipping State</label>
                      <input
                        type="text"
                        value={quoteShippingState}
                        onChange={(e) => setQuoteShippingState(e.target.value)}
                        className="form-input"
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Shipping Pincode</label>
                      <input
                        type="text"
                        value={quoteShippingPincode}
                        onChange={(e) => setQuoteShippingPincode(e.target.value)}
                        className="form-input"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Section 3: Line Items */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div className="flex justify-between items-center" style={{ marginBottom: '0.75rem' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    3. Quotation Line Items (18% Statutory GST Applied)
                  </div>
                  <button
                    type="button"
                    onClick={handleAddLineItem}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem' }}
                  >
                    <Plus size={14} /> Add Line Item
                  </button>
                </div>

                <div className="table-responsive-wrapper" style={{ border: '1px solid var(--border-color)', borderRadius: '8px', overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', minWidth: '650px' }}>
                    <thead>
                      <tr style={{ background: 'var(--slate-100)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                        <th style={{ padding: '0.6rem 0.75rem' }}>Product Selection</th>
                        <th style={{ padding: '0.6rem 0.5rem', width: '90px' }}>HSN</th>
                        <th style={{ padding: '0.6rem 0.5rem', width: '80px', textAlign: 'center' }}>Qty</th>
                        <th style={{ padding: '0.6rem 0.5rem', width: '120px', textAlign: 'right' }}>Agreed Unit ₹</th>
                        <th style={{ padding: '0.6rem 0.5rem', width: '70px', textAlign: 'center' }}>Disc %</th>
                        <th style={{ padding: '0.6rem 0.5rem', width: '80px', textAlign: 'center' }}>GST Rate</th>
                        <th style={{ padding: '0.6rem 0.75rem', width: '110px', textAlign: 'right' }}>Line Total ₹</th>
                        <th style={{ padding: '0.6rem 0.5rem', width: '40px' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {quoteLineItems.map((item, idx) => {
                        const taxable = Math.round(item.quantity * item.unitPrice * (1 - item.discountPercent / 100) * 100) / 100;
                        const gst = Math.round(taxable * 0.18 * 100) / 100;
                        const lineTotal = taxable + gst;

                        return (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '0.5rem 0.75rem' }}>
                              <select
                                value={item.productId}
                                onChange={(e) => handleLineItemProductChange(idx, e.target.value)}
                                className="form-select"
                                style={{ fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                              >
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} (Wholesale: ₹{(p.b2bWholesalePrice || (p as any).wholesalePrice || 0).toLocaleString('en-IN')})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                              <input
                                type="text"
                                value={item.hsn}
                                onChange={(e) => {
                                  const upd = [...quoteLineItems];
                                  upd[idx].hsn = e.target.value;
                                  setQuoteLineItems(upd);
                                }}
                                className="form-input"
                                style={{ fontSize: '0.78rem', padding: '0.35rem' }}
                              />
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                              <NumericInput
                                min={1}
                                allowDecimal={false}
                                value={item.quantity}
                                onValueChange={(v) => {
                                  const upd = [...quoteLineItems];
                                  upd[idx].quantity = Math.max(0, v);
                                  setQuoteLineItems(upd);
                                }}
                                className="form-input"
                                style={{ fontSize: '0.78rem', padding: '0.35rem', textAlign: 'center' }}
                                required
                              />
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                              <NumericInput
                                min={0}
                                emptyWhenZero
                                value={item.unitPrice}
                                onValueChange={(v) => {
                                  const upd = [...quoteLineItems];
                                  upd[idx].unitPrice = Math.max(0, v);
                                  setQuoteLineItems(upd);
                                }}
                                className="form-input"
                                style={{ fontSize: '0.78rem', padding: '0.35rem', textAlign: 'right' }}
                                required
                              />
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                              <NumericInput
                                min={0}
                                max={100}
                                emptyWhenZero
                                value={item.discountPercent}
                                onValueChange={(v) => {
                                  const upd = [...quoteLineItems];
                                  upd[idx].discountPercent = Math.min(100, Math.max(0, v));
                                  setQuoteLineItems(upd);
                                }}
                                className="form-input"
                                style={{ fontSize: '0.78rem', padding: '0.35rem', textAlign: 'center' }}
                              />
                            </td>
                            <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: 600, color: '#0284C7' }}>
                              18%
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', fontWeight: 700, color: 'var(--slate-900)' }}>
                              ₹{lineTotal.toLocaleString('en-IN')}
                            </td>
                            <td style={{ padding: '0.5rem', textAlign: 'center' }}>
                              {quoteLineItems.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveLineItem(idx)}
                                  style={{ color: '#DC2626', background: 'none', border: 'none', cursor: 'pointer' }}
                                  title="Remove line"
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 4: Commercial & Delivery Terms */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem' }}>
                  4. Commercial Terms & Logistics
                </div>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '0.75rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Payment Terms</label>
                    <select
                      value={quotePaymentTerms}
                      onChange={(e) => setQuotePaymentTerms(e.target.value)}
                      className="form-select"
                    >
                      <option value="Prepaid">100% Advance Prepaid (Online / RTGS)</option>
                      <option value="Net 15">Net 15 Days Commercial Credit</option>
                      <option value="Net 30">Net 30 Days Commercial Credit</option>
                      <option value="Net 45">Net 45 Days Commercial Credit</option>
                      <option value="50% Advance / 50% on Delivery">50% Advance / 50% on Delivery</option>
                      <option value="Custom Commercial Terms">Custom Commercial Terms</option>
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Delivery & Dispatch Terms</label>
                    <input
                      type="text"
                      value={quoteDeliveryTerms}
                      onChange={(e) => setQuoteDeliveryTerms(e.target.value)}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Shipping / Freight Charges (₹)</label>
                    <NumericInput
                      min={0}
                      emptyWhenZero
                      value={quoteShippingFee}
                      onValueChange={setQuoteShippingFee}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Quotation Validity (Days)</label>
                    <NumericInput
                      min={1}
                      allowDecimal={false}
                      value={quoteProposalValidDays}
                      onValueChange={setQuoteProposalValidDays}
                      className="form-input"
                    />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Proposal Notes / Specifications</label>
                  <textarea
                    rows={2}
                    value={quoteProposalNotes}
                    onChange={(e) => setQuoteProposalNotes(e.target.value)}
                    className="form-textarea"
                  />
                </div>
              </div>

              {/* Section 5: Real-time Live Calculation Summary */}
              {(() => {
                const totalTaxable = quoteLineItems.reduce(
                  (acc, it) => acc + (it.quantity * it.unitPrice * (1 - it.discountPercent / 100)),
                  0
                );
                const totalGst = Math.round(totalTaxable * 0.18 * 100) / 100;
                const grandTotal = totalTaxable + totalGst + (Number(quoteShippingFee) || 0);

                return (
                  <div
                    style={{
                      background: 'linear-gradient(135deg, #F8FAFC 0%, #F1F5F9 100%)',
                      border: '1.5px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '1rem 1.5rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '1rem',
                      marginBottom: '1.5rem',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', fontWeight: 600 }}>Total Taxable Value</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--slate-800)' }}>
                        ₹{Math.round(totalTaxable).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.75rem', color: '#0284C7', fontWeight: 600 }}>Statutory GST (18%)</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0284C7' }}>
                        ₹{totalGst.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', fontWeight: 600 }}>Freight / Shipping</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--slate-800)' }}>
                        {quoteShippingFee ? `₹${Number(quoteShippingFee).toLocaleString('en-IN')}` : 'FREE'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', fontWeight: 600 }}>Grand Total (Incl. 18% GST)</div>
                      <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#059669' }}>
                        ₹{Math.round(grandTotal).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Section 6: Action Buttons */}
              <div className="flex justify-between items-center flex-wrap gap-2" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1.25rem' }}>
                <button
                  type="button"
                  onClick={() => setShowManualQuoteModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="btn btn-outline"
                    style={{ fontWeight: 700 }}
                  >
                    Save as Active Quotation
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSaveManualQuotation(true)}
                    className="btn btn-primary"
                    style={{ background: '#059669', borderColor: '#059669', fontWeight: 700 }}
                  >
                    ⚡ Save & Convert to Confirmed B2B Order
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual B2B Order Creation Modal (Phone / WhatsApp / Offline Channels) */}
      {showManualOrderModal && (
        <div className="modal-overlay" onClick={() => setShowManualOrderModal(false)}>
          <div
            className="modal-content"
            style={{
              maxWidth: '960px',
              maxHeight: '92vh',
              overflowY: 'auto',
              padding: '2rem',
              background: '#FFFFFF',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center" style={{ marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
              <div>
                <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  Create Manual B2B Order (Direct Sales & Offline Desk)
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  Record orders placed through Phone Calls, WhatsApp, Email, or Sales Representatives with full GST & partial payment accounting.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowManualOrderModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={22} className="text-slate-500" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveManualB2BOrder(false);
              }}
            >
              {/* Channel & Source Selection */}
              <div style={{ marginBottom: '1.5rem', background: 'var(--slate-50)', padding: '1rem 1.25rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem' }}>
                  1. Order Intake Channel & Source *
                </div>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                  {(
                    [
                      { id: 'phone', label: '📞 Phone Call' },
                      { id: 'whatsapp', label: '💬 WhatsApp' },
                      { id: 'email', label: '✉️ Email' },
                      { id: 'sales_rep', label: '👔 Sales Representative' },
                      { id: 'direct_offline', label: '🏬 Direct / Offline' },
                      { id: 'other', label: '📄 Other' },
                    ] as const
                  ).map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => setManualOrderSource(src.id)}
                      className="btn"
                      style={{
                        background: manualOrderSource === src.id ? 'var(--primary)' : '#FFFFFF',
                        color: manualOrderSource === src.id ? '#FFFFFF' : 'var(--slate-700)',
                        border: manualOrderSource === src.id ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        padding: '0.5rem 0.75rem',
                        justifyContent: 'center',
                      }}
                    >
                      {src.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Section 2: Business & Customer Profile */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div className="flex justify-between items-center" style={{ marginBottom: '0.75rem' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    2. Business & Customer Profile
                  </div>
                  <div className="flex items-center gap-2">
                    <span style={{ fontSize: '0.8rem', color: 'var(--slate-600)', fontWeight: 600 }}>Select Client:</span>
                    <select
                      value={manualOrderExistingBizId}
                      onChange={(e) => handleSelectManualOrderBusiness(e.target.value)}
                      className="form-select"
                      style={{ fontSize: '0.8rem', padding: '0.25rem 0.6rem', width: 'auto' }}
                    >
                      <option value="new">+ Register New Business Record</option>
                      {businesses.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.companyName || b.legalName} ({b.gstin || 'No GSTIN'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Company / Institution Name *</label>
                    <input
                      type="text"
                      value={manualOrderBizName}
                      onChange={(e) => setManualOrderBizName(e.target.value)}
                      placeholder="e.g. Apex Learning Solutions Pvt Ltd"
                      className="form-input"
                      required
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Contact Person Name *</label>
                    <input
                      type="text"
                      value={manualOrderContactPerson}
                      onChange={(e) => setManualOrderContactPerson(e.target.value)}
                      placeholder="e.g. Rajiv Menon"
                      className="form-input"
                      required
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Mobile Number (Login Identifier) *</label>
                    <input
                      type="tel"
                      name="admin_manual_order_mobile"
                      autoComplete="off"
                      value={manualOrderMobile}
                      onChange={(e) => setManualOrderMobile(e.target.value)}
                      placeholder="Enter 10-digit mobile number"
                      className="form-input"
                      required
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Business Email</label>
                    <input
                      type="email"
                      value={manualOrderEmail}
                      onChange={(e) => setManualOrderEmail(e.target.value)}
                      placeholder="e.g. procurement@apex.com"
                      className="form-input"
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Client GSTIN (15 Digits)</label>
                    <input
                      type="text"
                      value={manualOrderGstin}
                      onChange={(e) => setManualOrderGstin(e.target.value.toUpperCase())}
                      placeholder="e.g. 07AAAAA0000A1Z5"
                      maxLength={15}
                      className="form-input"
                      style={{ letterSpacing: '0.05em', fontWeight: 600 }}
                    />
                  </div>
                </div>

                {/* Addresses */}
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '0.75rem' }}>
                  <div style={{ background: 'var(--slate-50)', padding: '0.85rem', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.78rem', color: 'var(--slate-700)', marginBottom: '0.4rem' }}>
                      Billing Address:
                    </div>
                    <input
                      type="text"
                      placeholder="Street / Office Address"
                      value={manualOrderBillingStreet}
                      onChange={(e) => setManualOrderBillingStreet(e.target.value)}
                      className="form-input"
                      style={{ fontSize: '0.8rem', marginBottom: '0.4rem' }}
                    />
                    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem' }}>
                      <input
                        type="text"
                        placeholder="City"
                        value={manualOrderBillingCity}
                        onChange={(e) => setManualOrderBillingCity(e.target.value)}
                        className="form-input"
                        style={{ fontSize: '0.8rem' }}
                      />
                      <input
                        type="text"
                        placeholder="State"
                        value={manualOrderBillingState}
                        onChange={(e) => setManualOrderBillingState(e.target.value)}
                        className="form-input"
                        style={{ fontSize: '0.8rem' }}
                      />
                      <input
                        type="text"
                        placeholder="PIN"
                        value={manualOrderBillingPincode}
                        onChange={(e) => setManualOrderBillingPincode(e.target.value)}
                        className="form-input"
                        style={{ fontSize: '0.8rem' }}
                      />
                    </div>
                  </div>

                  <div style={{ background: 'var(--slate-50)', padding: '0.85rem', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                    <div className="flex justify-between items-center" style={{ marginBottom: '0.4rem' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.78rem', color: 'var(--slate-700)' }}>Shipping Address:</div>
                      <label style={{ fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.25rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={manualOrderShippingSame}
                          onChange={(e) => setManualOrderShippingSame(e.target.checked)}
                        />
                        Same as Billing
                      </label>
                    </div>
                    {!manualOrderShippingSame ? (
                      <>
                        <input
                          type="text"
                          placeholder="Delivery Street / Warehouse Address"
                          value={manualOrderShippingStreet}
                          onChange={(e) => setManualOrderShippingStreet(e.target.value)}
                          className="form-input"
                          style={{ fontSize: '0.8rem', marginBottom: '0.4rem' }}
                        />
                        <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem' }}>
                          <input
                            type="text"
                            placeholder="City"
                            value={manualOrderShippingCity}
                            onChange={(e) => setManualOrderShippingCity(e.target.value)}
                            className="form-input"
                            style={{ fontSize: '0.8rem' }}
                          />
                          <input
                            type="text"
                            placeholder="State"
                            value={manualOrderShippingState}
                            onChange={(e) => setManualOrderShippingState(e.target.value)}
                            className="form-input"
                            style={{ fontSize: '0.8rem' }}
                          />
                          <input
                            type="text"
                            placeholder="PIN"
                            value={manualOrderShippingPincode}
                            onChange={(e) => setManualOrderShippingPincode(e.target.value)}
                            className="form-input"
                            style={{ fontSize: '0.8rem' }}
                          />
                        </div>
                      </>
                    ) : (
                      <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)', fontStyle: 'italic', paddingTop: '0.75rem' }}>
                        ✓ Shipping address matches Billing Address.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Section 3: Line Items Builder */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div className="flex justify-between items-center" style={{ marginBottom: '0.75rem' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    3. Line Items & Commercial Pricing (18% GST Applicable)
                  </div>
                  <button
                    type="button"
                    onClick={handleAddManualOrderLineItem}
                    className="btn btn-sm btn-outline"
                    style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                  >
                    <Plus size={13} /> Add Product Line
                  </button>
                </div>

                <div className="table-responsive-wrapper" style={{ border: '1px solid var(--border-color)', borderRadius: '8px', overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', minWidth: '650px' }}>
                    <thead>
                      <tr style={{ background: 'var(--slate-50)', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ padding: '0.6rem 0.75rem', width: '38%' }}>Product</th>
                        <th style={{ padding: '0.6rem 0.75rem', width: '12%' }}>Quantity</th>
                        <th style={{ padding: '0.6rem 0.75rem', width: '18%' }}>Agreed Rate (₹)</th>
                        <th style={{ padding: '0.6rem 0.75rem', width: '12%' }}>Disc %</th>
                        <th style={{ padding: '0.6rem 0.75rem', width: '14%', textAlign: 'right' }}>Taxable Base</th>
                        <th style={{ padding: '0.6rem 0.75rem', width: '6%', textAlign: 'center' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {manualOrderLineItems.map((item, idx) => {
                        const lineTaxable = Math.round(item.quantity * item.unitPrice * (1 - (item.discountPercent || 0) / 100));
                        return (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '0.5rem 0.75rem' }}>
                              <select
                                value={item.productId}
                                onChange={(e) => handleManualOrderProductChange(idx, e.target.value)}
                                className="form-select"
                                style={{ fontSize: '0.8rem', padding: '0.3rem 0.5rem' }}
                              >
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} (Wholesale: ₹{p.b2bWholesalePrice.toLocaleString('en-IN')})
                                  </option>
                                ))}
                              </select>
                              <div style={{ fontSize: '0.68rem', color: 'var(--slate-400)', marginTop: '0.2rem' }}>
                                SKU: {item.sku} | HSN: {item.hsn}
                              </div>
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem' }}>
                              <NumericInput
                                min={1}
                                allowDecimal={false}
                                value={item.quantity}
                                onValueChange={(val) => {
                                  const updated = [...manualOrderLineItems];
                                  updated[idx].quantity = Math.max(0, val);
                                  setManualOrderLineItems(updated);
                                }}
                                className="form-input"
                                style={{ fontSize: '0.8rem', padding: '0.3rem 0.5rem' }}
                              />
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem' }}>
                              <NumericInput
                                min={0}
                                emptyWhenZero
                                value={item.unitPrice}
                                onValueChange={(val) => {
                                  const updated = [...manualOrderLineItems];
                                  updated[idx].unitPrice = val;
                                  setManualOrderLineItems(updated);
                                }}
                                className="form-input"
                                style={{ fontSize: '0.8rem', padding: '0.3rem 0.5rem' }}
                              />
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem' }}>
                              <NumericInput
                                min={0}
                                max={100}
                                emptyWhenZero
                                value={item.discountPercent}
                                onValueChange={(val) => {
                                  const updated = [...manualOrderLineItems];
                                  updated[idx].discountPercent = Math.min(100, Math.max(0, val));
                                  setManualOrderLineItems(updated);
                                }}
                                className="form-input"
                                style={{ fontSize: '0.8rem', padding: '0.3rem 0.5rem' }}
                              />
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', fontWeight: 700 }}>
                              ₹{lineTaxable.toLocaleString('en-IN')}
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleRemoveManualOrderLineItem(idx)}
                                className="btn btn-secondary btn-sm"
                                style={{ padding: '0.25rem 0.4rem', color: '#DC2626' }}
                                title="Remove line item"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 4: Commercial & Payment Terms */}
              <div style={{ marginBottom: '1.5rem', background: 'var(--slate-50)', padding: '1.25rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem' }}>
                  4. Commercial Payment Terms & Offline Settlement
                </div>

                <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Payment Terms</label>
                    <select
                      value={manualOrderPaymentTerms}
                      onChange={(e) => setManualOrderPaymentTerms(e.target.value)}
                      className="form-select"
                      style={{ fontSize: '0.82rem' }}
                    >
                      <option value="Net 30">Net 30 (Commercial Credit)</option>
                      <option value="Net 15">Net 15</option>
                      <option value="50% Advance, 50% on Delivery">50% Advance, 50% on Delivery</option>
                      <option value="100% Advance (Prepaid)">100% Advance (Prepaid)</option>
                      <option value="Immediate COD / Delivery">Immediate COD / Delivery</option>
                    </select>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Payment Mode *</label>
                    <select
                      value={manualOrderPaymentMode}
                      onChange={(e) => setManualOrderPaymentMode(e.target.value)}
                      className="form-select"
                      style={{ fontSize: '0.82rem' }}
                    >
                      <option value="bank_transfer">Bank Transfer / NEFT</option>
                      <option value="rtgs">RTGS</option>
                      <option value="imps">IMPS</option>
                      <option value="cheque">Cheque</option>
                      <option value="razorpay">Online – Razorpay</option>
                      <option value="cash_offline">Cash / Offline Settlement</option>
                      <option value="other">Other / Corporate Credit</option>
                    </select>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Payment Status *</label>
                    <select
                      value={manualOrderPaymentStatus}
                      onChange={(e) => setManualOrderPaymentStatus(e.target.value as any)}
                      className="form-select"
                      style={{ fontSize: '0.82rem' }}
                    >
                      <option value="payment_due">🔴 Payment Due (Unsettled)</option>
                      <option value="partially_paid">🟡 Partially Paid (Upfront Deposit)</option>
                      <option value="paid">🟢 Paid in Full</option>
                    </select>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Freight / Shipping Charges (₹)</label>
                    <NumericInput
                      min={0}
                      emptyWhenZero
                      value={manualOrderShippingFee}
                      onValueChange={setManualOrderShippingFee}
                      className="form-input"
                      style={{ fontSize: '0.82rem' }}
                    />
                  </div>
                </div>

                {manualOrderPaymentStatus !== 'payment_due' && (
                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginTop: '0.75rem', background: '#FFFFFF', padding: '1rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Amount Paid Upfront (₹) *</label>
                      <NumericInput
                        min={0}
                        emptyWhenZero
                        value={manualOrderUpfrontPaid}
                        onValueChange={setManualOrderUpfrontPaid}
                        placeholder="e.g. 50000"
                        className="form-input"
                        style={{ fontSize: '0.82rem', fontWeight: 700 }}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Transaction / Cheque / UTR Ref</label>
                      <input
                        type="text"
                        value={manualOrderTxnRef}
                        onChange={(e) => setManualOrderTxnRef(e.target.value)}
                        placeholder="e.g. UTR99881122"
                        className="form-input"
                        style={{ fontSize: '0.82rem' }}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Remitting / Drawee Bank</label>
                      <input
                        type="text"
                        value={manualOrderBankName}
                        onChange={(e) => setManualOrderBankName(e.target.value)}
                        placeholder="e.g. State Bank of India"
                        className="form-input"
                        style={{ fontSize: '0.82rem' }}
                      />
                    </div>
                  </div>
                )}

                <div className="form-group" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
                  <label className="form-label">Internal Remarks & Order Notes</label>
                  <textarea
                    rows={2}
                    value={manualOrderRemarks}
                    onChange={(e) => setManualOrderRemarks(e.target.value)}
                    placeholder="e.g. Order finalized via sales representative phone call. Delivery expected next Tuesday."
                    className="form-textarea"
                    style={{ fontSize: '0.82rem' }}
                  />
                </div>
              </div>

              {/* Section 5: Order Financial Summary */}
              {(() => {
                const totalTaxable = manualOrderLineItems.reduce(
                  (sum, it) => sum + Math.round(it.quantity * it.unitPrice * (1 - (it.discountPercent || 0) / 100)),
                  0
                );
                const totalGst = Math.round(totalTaxable * 0.18 * 100) / 100;
                const shipping = Number(manualOrderShippingFee) || 0;
                const grandTotal = totalTaxable + totalGst + shipping;
                const paid = manualOrderPaymentStatus === 'paid' ? grandTotal : (Number(manualOrderUpfrontPaid) || 0);
                const due = Math.max(0, grandTotal - paid);

                return (
                  <div
                    style={{
                      background: 'var(--slate-900)',
                      color: '#FFFFFF',
                      padding: '1.25rem',
                      borderRadius: '8px',
                      marginBottom: '1.5rem',
                    }}
                  >
                    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem', textAlign: 'center' }}>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase' }}>Taxable Subtotal</div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>₹{totalTaxable.toLocaleString('en-IN')}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase' }}>18% GST (CGST+SGST)</div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#38BDF8' }}>₹{totalGst.toLocaleString('en-IN')}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase' }}>Freight / Shipping</div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{shipping > 0 ? `₹${shipping.toLocaleString('en-IN')}` : 'FREE'}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase' }}>Grand Total</div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#34D399' }}>₹{grandTotal.toLocaleString('en-IN')}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase' }}>Remaining Due</div>
                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: due > 0 ? '#F87171' : '#34D399' }}>
                          {due > 0 ? `₹${due.toLocaleString('en-IN')}` : 'PAID IN FULL'}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Action Buttons */}
              <div className="flex justify-between items-center flex-wrap gap-2" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1.25rem' }}>
                <button
                  type="button"
                  onClick={() => setShowManualOrderModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="btn btn-outline"
                    style={{ fontWeight: 700 }}
                  >
                    Save as Draft (Unconfirmed)
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSaveManualB2BOrder(true)}
                    className="btn btn-primary"
                    style={{ background: '#059669', borderColor: '#059669', fontWeight: 700 }}
                  >
                    ⚡ Create & Confirm Order (Instant Invoice)
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Revise & Send Quotation Modal */}
      {showReviseQuoteModal && activeQuoteForRevision && (
        <div className="modal-overlay" onClick={() => setShowReviseQuoteModal(false)}>
          <div
            className="modal-content"
            style={{
              maxWidth: '920px',
              maxHeight: '92vh',
              overflowY: 'auto',
              padding: '2rem',
              background: '#FFFFFF',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center" style={{ marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
              <div>
                <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  Revise & Send Quotation — {activeQuoteForRevision.rfqNumber}
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)', marginTop: '0.2rem' }}>
                  Admin / Super Admin Proposal Review: Adjust products, volume, unit rates, discounts, 18% GST, freight, and commercial terms before issuing to customer.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReviseQuoteModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={22} className="text-slate-500" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveRevisedQuotation();
              }}
            >
              {/* Client & RFQ Original Request Header */}
              <div style={{ marginBottom: '1.25rem', background: '#F8FAFC', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div className="flex justify-between items-center flex-wrap gap-2" style={{ marginBottom: '0.5rem' }}>
                  <div>
                    <strong style={{ fontSize: '1rem', color: 'var(--slate-900)' }}>
                      {activeQuoteForRevision.businessName}
                    </strong>
                    <span style={{ fontSize: '0.85rem', color: 'var(--slate-600)', marginLeft: '0.5rem' }}>
                      ({activeQuoteForRevision.contactPerson} • {activeQuoteForRevision.phone})
                    </span>
                  </div>
                  {activeQuoteForRevision.gstin && (
                    <span className="badge badge-dark" style={{ fontSize: '0.72rem' }}>
                      GSTIN: {activeQuoteForRevision.gstin}
                    </span>
                  )}
                </div>

                {/* Original Customer Request Box */}
                <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '6px', padding: '0.75rem', fontSize: '0.8rem' }}>
                  <div style={{ fontWeight: 700, color: '#1E40AF', marginBottom: '0.25rem' }}>
                    📋 Original Customer Request (RFQ):
                  </div>
                  <div style={{ color: '#1E3A8A' }}>
                    Requested Volume: <strong>{activeQuoteForRevision.requestedQty || activeQuoteForRevision.items?.reduce((s, i) => s + i.quantity, 0) || 1} Units</strong>
                    {activeQuoteForRevision.targetUnitPrice ? ` • Target Unit Price: ₹${activeQuoteForRevision.targetUnitPrice.toLocaleString('en-IN')}` : ''}
                    {activeQuoteForRevision.deliveryPincode ? ` • Delivery PIN: ${activeQuoteForRevision.deliveryPincode}` : ''}
                  </div>
                  {activeQuoteForRevision.specialRequirements && (
                    <div style={{ marginTop: '0.25rem', fontStyle: 'italic', color: '#1E3A8A' }}>
                      "{activeQuoteForRevision.specialRequirements}"
                    </div>
                  )}
                </div>
              </div>

              {/* Line Items Revision */}
              <div style={{ marginBottom: '1.25rem' }}>
                <div className="flex justify-between items-center" style={{ marginBottom: '0.5rem' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase' }}>
                    Revise Products, Quantities & Agreed Unit Pricing
                  </div>
                  <button
                    type="button"
                    onClick={handleAddReviseQuoteItem}
                    className="btn btn-sm btn-outline"
                    style={{ fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    <Plus size={13} /> Add Line Item
                  </button>
                </div>

                <div className="table-responsive-wrapper" style={{ border: '1px solid var(--border-color)', borderRadius: '8px', overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', minWidth: '650px' }}>
                    <thead>
                      <tr style={{ background: 'var(--slate-50)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Product</th>
                        <th style={{ padding: '0.5rem 0.75rem', width: '12%' }}>Quantity</th>
                        <th style={{ padding: '0.5rem 0.75rem', width: '20%' }}>Unit Price (₹)</th>
                        <th style={{ padding: '0.5rem 0.75rem', width: '12%' }}>Disc %</th>
                        <th style={{ padding: '0.5rem 0.75rem', width: '16%', textAlign: 'right' }}>Taxable Total</th>
                        <th style={{ padding: '0.5rem 0.75rem', width: '6%' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {reviseQuoteItems.map((item, idx) => {
                        const taxable = Math.round(item.quantity * item.unitPrice * (1 - (item.discountPercent || 0) / 100));
                        return (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '0.5rem 0.75rem' }}>
                              <select
                                value={item.productId}
                                onChange={(e) => handleReviseQuoteProductChange(idx, e.target.value)}
                                className="form-select"
                                style={{ fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}
                              >
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} (Base Wholesale: ₹{p.b2bWholesalePrice.toLocaleString('en-IN')})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem' }}>
                              <NumericInput
                                min={1}
                                allowDecimal={false}
                                value={item.quantity}
                                onValueChange={(val) => {
                                  const updated = [...reviseQuoteItems];
                                  updated[idx].quantity = Math.max(0, val);
                                  setReviseQuoteItems(updated);
                                }}
                                className="form-input"
                                style={{ fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}
                              />
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem' }}>
                              <NumericInput
                                min={0}
                                emptyWhenZero
                                value={item.unitPrice}
                                onValueChange={(val) => {
                                  const updated = [...reviseQuoteItems];
                                  updated[idx].unitPrice = val;
                                  setReviseQuoteItems(updated);
                                }}
                                className="form-input"
                                style={{ fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}
                              />
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem' }}>
                              <NumericInput
                                min={0}
                                max={100}
                                emptyWhenZero
                                value={item.discountPercent}
                                onValueChange={(val) => {
                                  const updated = [...reviseQuoteItems];
                                  updated[idx].discountPercent = Math.min(100, Math.max(0, val));
                                  setReviseQuoteItems(updated);
                                }}
                                className="form-input"
                                style={{ fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}
                              />
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', fontWeight: 700 }}>
                              ₹{taxable.toLocaleString('en-IN')}
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleRemoveReviseQuoteItem(idx)}
                                className="btn btn-secondary btn-sm"
                                style={{ padding: '0.2rem 0.35rem', color: '#DC2626' }}
                              >
                                <Trash2 size={12} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Commercial Terms */}
              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Freight / Shipping Charges (₹)</label>
                  <NumericInput
                    min={0}
                    emptyWhenZero
                    value={reviseShippingCharges}
                    onValueChange={setReviseShippingCharges}
                    className="form-input"
                    style={{ fontSize: '0.82rem' }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Payment Terms</label>
                  <input
                    type="text"
                    value={revisePaymentTerms}
                    onChange={(e) => setRevisePaymentTerms(e.target.value)}
                    placeholder="e.g. Net 30 Commercial Credit"
                    className="form-input"
                    style={{ fontSize: '0.82rem' }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Delivery Timeline / Terms</label>
                  <input
                    type="text"
                    value={reviseDeliveryTerms}
                    onChange={(e) => setReviseDeliveryTerms(e.target.value)}
                    placeholder="e.g. Doorstep Delivery in 5-7 days"
                    className="form-input"
                    style={{ fontSize: '0.82rem' }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Quotation Validity Until</label>
                  <input
                    type="date"
                    value={reviseValidUntil}
                    onChange={(e) => setReviseValidUntil(e.target.value)}
                    className="form-input"
                    style={{ fontSize: '0.82rem' }}
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Admin Notes / Revision Remarks for Client *</label>
                <textarea
                  rows={2}
                  value={reviseAdminNotes}
                  onChange={(e) => setReviseAdminNotes(e.target.value)}
                  placeholder="e.g. Revised quote with 10% institutional tier discount and free factory dispatch."
                  className="form-textarea"
                  style={{ fontSize: '0.82rem' }}
                  required
                />
              </div>

              {/* Financial Calculation Bar */}
              {(() => {
                const totalTaxable = reviseQuoteItems.reduce(
                  (s, it) => s + Math.round(it.quantity * it.unitPrice * (1 - (it.discountPercent || 0) / 100)),
                  0
                );
                const gst = Math.round(totalTaxable * 0.18 * 100) / 100;
                const shipping = Number(reviseShippingCharges) || 0;
                const grandTotal = totalTaxable + gst + shipping;

                return (
                  <div
                    style={{
                      background: 'var(--slate-900)',
                      color: '#FFFFFF',
                      padding: '1rem',
                      borderRadius: '8px',
                      marginBottom: '1.25rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '1rem',
                    }}
                  >
                    <div>
                      <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>TAXABLE BASE: </span>
                      <strong style={{ fontSize: '1rem' }}>₹{totalTaxable.toLocaleString('en-IN')}</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>18% GST: </span>
                      <strong style={{ fontSize: '1rem', color: '#38BDF8' }}>₹{gst.toLocaleString('en-IN')}</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>FREIGHT: </span>
                      <strong style={{ fontSize: '1rem' }}>{shipping > 0 ? `₹${shipping.toLocaleString('en-IN')}` : 'FREE'}</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>NEW QUOTED TOTAL: </span>
                      <strong style={{ fontSize: '1.2rem', color: '#34D399' }}>₹{grandTotal.toLocaleString('en-IN')}</strong>
                    </div>
                  </div>
                );
              })()}

              <div className="flex justify-between items-center" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
                <button
                  type="button"
                  onClick={() => setShowReviseQuoteModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ background: '#7E22CE', borderColor: '#7E22CE', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
                >
                  <Send size={15} /> Send Revised Quotation to Client
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SUPER ADMIN B2B ACCOUNT DETAILS & KYC REVIEW MODAL (Req 28-32, 34) */}
      {/* ============================================================ */}
      {selectedBizForKycReview && (
        <div
          className="modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
            overflowY: 'auto',
          }}
          onClick={() => setSelectedBizForKycReview(null)}
        >
          <div
            className="modal-content"
            style={{
              background: '#FFFFFF',
              borderRadius: '16px',
              maxWidth: '960px',
              width: '100%',
              maxHeight: '92vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              border: '1px solid var(--slate-200)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              style={{
                padding: '1.25rem 1.75rem',
                borderBottom: '1px solid var(--slate-200)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                position: 'sticky',
                top: 0,
                background: '#FFFFFF',
                zIndex: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #1E40AF 0%, #3B82F6 100%)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Building2 size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--slate-900)', margin: 0 }}>
                    {selectedBizForKycReview.companyName}
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)', marginTop: '2px' }}>
                    B2B Enterprise Account ID: <code style={{ color: 'var(--primary)', fontWeight: 600 }}>{selectedBizForKycReview.id}</code>
                    {selectedBizForKycReview.tradeName && ` • Trade Name: ${selectedBizForKycReview.tradeName}`}
                  </div>
                </div>
              </div>

              <button
                onClick={() => setSelectedBizForKycReview(null)}
                className="btn btn-sm btn-ghost"
                style={{ padding: '0.4rem', borderRadius: '50%', color: 'var(--slate-500)' }}
                title="Close Modal"
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '1.5rem 1.75rem' }}>
              {/* Flash message */}
              {b2bKycMessage && (
                <div
                  style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '8px',
                    marginBottom: '1.25rem',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    background: b2bKycMessage.type === 'success' ? '#ECFDF5' : '#FEF2F2',
                    color: b2bKycMessage.type === 'success' ? '#065F46' : '#991B1B',
                    border: `1px solid ${b2bKycMessage.type === 'success' ? '#A7F3D0' : '#FECACA'}`,
                  }}
                >
                  {b2bKycMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                  <span>{b2bKycMessage.text}</span>
                </div>
              )}

              {/* SECTION 1: B2B ACCOUNT DETAILS / BUSINESS INFORMATION */}
              <div style={{ marginBottom: '1.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  <Building2 size={18} className="text-primary" />
                  <h4 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--slate-800)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    B2B Account Details & Business Information
                  </h4>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '0.75rem',
                    background: 'var(--slate-50)',
                    border: '1px solid var(--slate-200)',
                    borderRadius: '12px',
                    padding: '1.25rem',
                    fontSize: '0.84rem',
                  }}
                >
                  <div>
                    <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Company Legal Name</span>
                    <div style={{ fontWeight: 700, color: 'var(--slate-900)' }}>{selectedBizForKycReview.companyName}</div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Trade / Brand Name</span>
                    <div style={{ fontWeight: 600, color: 'var(--slate-800)' }}>{selectedBizForKycReview.tradeName || '— (Same as legal name)'}</div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Business / Entity Type</span>
                    <div style={{ fontWeight: 600, color: 'var(--slate-800)' }}>{selectedBizForKycReview.businessType}</div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>GSTIN</span>
                    <div style={{ fontWeight: 700, color: 'var(--primary)', fontFamily: 'monospace', letterSpacing: '0.04em' }}>{selectedBizForKycReview.gstin}</div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>PAN Number</span>
                    <div style={{ fontWeight: 700, color: 'var(--slate-800)', fontFamily: 'monospace' }}>{selectedBizForKycReview.pan}</div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Udyam Registration No.</span>
                    <div style={{ fontWeight: 600, color: 'var(--slate-800)', fontFamily: 'monospace' }}>{selectedBizForKycReview.udyamNumber || '— Not provided'}</div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Company CIN (RoC)</span>
                    <div style={{ fontWeight: 600, color: 'var(--slate-800)', fontFamily: 'monospace' }}>{selectedBizForKycReview.cinNumber || '— Not provided'}</div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Contact Person & Role</span>
                    <div style={{ fontWeight: 600, color: 'var(--slate-800)' }}>
                      {selectedBizForKycReview.contactPerson} {selectedBizForKycReview.designation ? `(${selectedBizForKycReview.designation})` : ''}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Corporate Email</span>
                    <div style={{ fontWeight: 600, color: 'var(--slate-800)' }}>{selectedBizForKycReview.businessEmail}</div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Mobile Number</span>
                    <div style={{ fontWeight: 600, color: 'var(--slate-800)' }}>{selectedBizForKycReview.mobile}</div>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Registered / Billing Address</span>
                    <div style={{ fontWeight: 600, color: 'var(--slate-800)' }}>
                      {selectedBizForKycReview.billingAddress.street}, {selectedBizForKycReview.billingAddress.city}, {selectedBizForKycReview.billingAddress.state} - {selectedBizForKycReview.billingAddress.pincode}
                    </div>
                  </div>
                  {selectedBizForKycReview.shippingAddress && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <span style={{ color: 'var(--slate-500)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Shipping / Facility Address</span>
                      <div style={{ fontWeight: 600, color: 'var(--slate-800)' }}>
                        {selectedBizForKycReview.shippingAddress.street}, {selectedBizForKycReview.shippingAddress.city}, {selectedBizForKycReview.shippingAddress.state} - {selectedBizForKycReview.shippingAddress.pincode}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* SECTION 2: KYC / BUSINESS DOCUMENTS (5 Compulsory Attachments) */}
              <div style={{ marginBottom: '1.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ShieldCheck size={18} className="text-emerald-600" />
                    <h4 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--slate-800)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      KYC / Statutory Business Documents
                    </h4>
                  </div>
                  <span
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      padding: '0.25rem 0.65rem',
                      borderRadius: '999px',
                      background: getKycAttachmentCount(selectedBizForKycReview) === 5 ? '#DEF7EC' : '#FEF3C7',
                      color: getKycAttachmentCount(selectedBizForKycReview) === 5 ? '#03543F' : '#92400E',
                    }}
                  >
                    {getKycAttachmentCount(selectedBizForKycReview)} of 5 Statutory Documents Verified
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  {KYC_STATUTORY_DOCS.map((doc) => {
                    const attached = getDocForBusiness(selectedBizForKycReview, doc.type);
                    const fileUrl = attached?.documentUrl || attached?.fileUrl || attached?.url || '';
                    const fileName = attached?.originalFilename || attached?.name || `${doc.label}.pdf`;
                    const isPdf = attached?.mimeType?.includes('pdf') || attached?.fileType?.includes('pdf') || fileUrl.includes('.pdf');
                    const docStatus = attached?.status || attached?.verificationStatus || 'pending';

                    return (
                      <div
                        key={doc.type}
                        style={{
                          border: attached ? '1px solid var(--slate-200)' : '1px dashed #FCA5A5',
                          borderRadius: '10px',
                          padding: '1rem 1.2rem',
                          background: attached ? '#FFFFFF' : '#FEF2F2',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.75rem',
                        }}
                      >
                        {/* Top row: Info & Status */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '0.75rem',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div
                              style={{
                                width: '40px',
                                height: '40px',
                                borderRadius: '8px',
                                background: attached ? '#EFF6FF' : '#FEE2E2',
                                color: attached ? 'var(--primary)' : '#DC2626',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {attached ? <FileText size={20} /> : <AlertCircle size={20} />}
                            </div>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--slate-900)' }}>
                                  {doc.label}
                                </span>
                                <span
                                  style={{
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    background: '#F1F5F9',
                                    color: '#475569',
                                  }}
                                >
                                  {doc.code}
                                </span>
                              </div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', marginTop: '2px' }}>
                                {attached ? (
                                  <>
                                    <span style={{ fontWeight: 600, color: 'var(--slate-700)' }}>{fileName}</span>
                                    {attached.fileSize ? ` • ${(attached.fileSize / 1024).toFixed(1)} KB` : ''}
                                    {attached.uploadedAt ? ` • Uploaded ${new Date(attached.uploadedAt).toLocaleDateString()}` : ''}
                                    {attached.updatedAt && attached.updatedAt !== attached.uploadedAt ? ` • Updated ${new Date(attached.updatedAt).toLocaleDateString()}` : ''}
                                    {attached.version ? ` • v${attached.version}` : ''}
                                  </>
                                ) : (
                                  <span style={{ color: '#DC2626', fontWeight: 600 }}>Missing mandatory document</span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Independent Status Badge (Req 50 & 55) */}
                          <div>
                            {docStatus === 'verified' && (
                              <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '3px 10px', borderRadius: '12px', background: '#DCFCE7', color: '#15803D', border: '1px solid #BBF7D0', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <CheckCircle2 size={13} /> APPROVED
                              </span>
                            )}
                            {docStatus === 'rejected' && (
                              <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '3px 10px', borderRadius: '12px', background: '#FEE2E2', color: '#B91C1C', border: '1px solid #FECACA', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <XCircle size={13} /> REJECTED
                              </span>
                            )}
                            {docStatus === 'requires_resubmission' && (
                              <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '3px 10px', borderRadius: '12px', background: '#F3E8FF', color: '#6B21A8', border: '1px solid #E9D5FF', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <AlertCircle size={13} /> RESUBMISSION REQUIRED
                              </span>
                            )}
                            {docStatus !== 'verified' && docStatus !== 'rejected' && docStatus !== 'requires_resubmission' && (
                              <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '3px 10px', borderRadius: '12px', background: '#FEF3C7', color: '#B45309', border: '1px solid #FDE68A', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <Clock size={13} /> PENDING REVIEW
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Audit Details: Rejection or Resubmission Reason */}
                        {attached?.rejectionReason && (
                          <div style={{ padding: '0.5rem 0.75rem', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '6px', fontSize: '0.75rem', color: '#991B1B' }}>
                            <div style={{ fontWeight: 700 }}>Rejection Reason:</div>
                            <div>"{attached.rejectionReason}"</div>
                            {attached.reviewedBy && (
                              <div style={{ fontSize: '0.7rem', color: '#B91C1C', marginTop: '2px' }}>
                                Reviewed by {attached.reviewedBy} {attached.reviewedAt ? `on ${new Date(attached.reviewedAt).toLocaleString()}` : ''}
                              </div>
                            )}
                          </div>
                        )}

                        {attached?.resubmissionReason && (
                          <div style={{ padding: '0.5rem 0.75rem', background: '#FAF5FF', border: '1px solid #E9D5FF', borderRadius: '6px', fontSize: '0.75rem', color: '#6B21A8' }}>
                            <div style={{ fontWeight: 700 }}>Resubmission Required:</div>
                            <div>"{attached.resubmissionReason}"</div>
                            {attached.reviewedBy && (
                              <div style={{ fontSize: '0.7rem', color: '#7E22CE', marginTop: '2px' }}>
                                Requested by {attached.reviewedBy} {attached.reviewedAt ? `on ${new Date(attached.reviewedAt).toLocaleString()}` : ''}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Actions Row (Req 48) */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.45rem', flexWrap: 'wrap', borderTop: '1px solid var(--slate-100)', paddingTop: '0.65rem' }}>
                          {attached && fileUrl && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setAdminPreviewDoc({
                                    name: `${doc.label} — ${selectedBizForKycReview.companyName}`,
                                    url: fileUrl,
                                    fileType: isPdf ? 'application/pdf' : 'image',
                                  })
                                }
                                className="btn btn-sm btn-outline"
                                style={{ fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.35rem 0.65rem' }}
                              >
                                <Eye size={13} /> View
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadDoc(fileUrl, fileName)}
                                className="btn btn-sm btn-outline"
                                style={{ fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.35rem 0.65rem' }}
                              >
                                <Download size={13} /> Download
                              </button>
                            </>
                          )}

                          {/* Approve Action */}
                          <button
                            type="button"
                            onClick={() => setDocActionModal({ docType: doc.type, docLabel: doc.label, action: 'approve', reason: '' })}
                            className="btn btn-sm"
                            style={{
                              fontSize: '0.76rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              padding: '0.35rem 0.65rem',
                              background: docStatus === 'verified' ? '#F1F5F9' : '#059669',
                              color: docStatus === 'verified' ? '#94A3B8' : '#FFFFFF',
                              border: 'none',
                              cursor: docStatus === 'verified' ? 'default' : 'pointer',
                            }}
                            disabled={docStatus === 'verified'}
                          >
                            <CheckCircle2 size={13} /> {docStatus === 'verified' ? 'Approved' : 'Approve'}
                          </button>

                          {/* Reject Action */}
                          <button
                            type="button"
                            onClick={() => setDocActionModal({ docType: doc.type, docLabel: doc.label, action: 'reject', reason: attached?.rejectionReason || '' })}
                            className="btn btn-sm"
                            style={{
                              fontSize: '0.76rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              padding: '0.35rem 0.65rem',
                              background: '#DC2626',
                              color: '#FFFFFF',
                              border: 'none',
                            }}
                          >
                            <XCircle size={13} /> Reject
                          </button>

                          {/* Request Resubmission Action */}
                          <button
                            type="button"
                            onClick={() => setDocActionModal({ docType: doc.type, docLabel: doc.label, action: 'request_resubmission', reason: attached?.resubmissionReason || '' })}
                            className="btn btn-sm"
                            style={{
                              fontSize: '0.76rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              padding: '0.35rem 0.65rem',
                              background: '#7C3AED',
                              color: '#FFFFFF',
                              border: 'none',
                            }}
                          >
                            <AlertCircle size={13} /> Request Resubmission
                          </button>

                          {/* Replace Document Action */}
                          <label
                            className="btn btn-sm btn-secondary"
                            style={{
                              fontSize: '0.76rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              padding: '0.35rem 0.65rem',
                              cursor: isReplacingKycDoc ? 'not-allowed' : 'pointer',
                              opacity: isReplacingKycDoc && replacingDocType === doc.type ? 0.6 : 1,
                            }}
                          >
                            <RefreshCw size={13} className={isReplacingKycDoc && replacingDocType === doc.type ? 'spin' : ''} />
                            {attached ? 'Replace' : 'Upload'}
                            <input
                              type="file"
                              accept="application/pdf,image/jpeg,image/png,image/webp"
                              style={{ display: 'none' }}
                              disabled={isReplacingKycDoc}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  handleReplaceKycDocument(doc.type, file);
                                  e.target.value = '';
                                }
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* SECTION 3: ACCOUNT STATUS & VERIFICATION GOVERNANCE */}
              <div
                style={{
                  background: 'var(--slate-50)',
                  border: '1px solid var(--slate-200)',
                  borderRadius: '12px',
                  padding: '1.25rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.85rem' }}>
                  <Shield size={18} className="text-primary" />
                  <h4 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--slate-800)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Account Status & Verification Governance
                  </h4>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '1rem',
                    marginBottom: '1rem',
                  }}
                >
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--slate-600)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                      KYC Verification Status
                    </label>
                    <select
                      value={reviewStatus}
                      onChange={(e) => setReviewStatus(e.target.value as any)}
                      className="form-input"
                      style={{ fontSize: '0.85rem', fontWeight: 600 }}
                    >
                      <option value="pending">Pending Review</option>
                      <option value="under_review">Under Review</option>
                      <option value="verified">Verified (Compliant)</option>
                      <option value="requires_resubmission">Requires Resubmission</option>
                      <option value="rejected">Rejected (Non-Compliant)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--slate-600)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                      B2B Portal Account Status
                    </label>
                    <select
                      value={reviewAccountStatus}
                      onChange={(e) => setReviewAccountStatus(e.target.value as any)}
                      className="form-input"
                      style={{ fontSize: '0.85rem', fontWeight: 600 }}
                    >
                      <option value="pending">Pending Approval</option>
                      <option value="approved">Approved (Active Trading)</option>
                      <option value="rejected">Rejected / Disabled</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--slate-600)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                      Application Timestamps
                    </label>
                    <div style={{ fontSize: '0.8rem', color: 'var(--slate-600)', marginTop: '0.4rem' }}>
                      <div>Created: <strong>{new Date(selectedBizForKycReview.createdAt || (selectedBizForKycReview as any).registeredAt || Date.now()).toLocaleString()}</strong></div>
                      {selectedBizForKycReview.approvedAt && (
                        <div>Approved: <strong>{new Date(selectedBizForKycReview.approvedAt).toLocaleString()}</strong></div>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ marginBottom: '1.25rem' }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--slate-600)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                    Compliance Audit Notes / Resubmission Reason
                  </label>
                  <textarea
                    rows={2}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="e.g. All 5 statutory documents verified against MCA & GST portal. Entity approved for institutional procurement."
                    className="form-textarea"
                    style={{ fontSize: '0.85rem' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewStatus('verified');
                        setReviewAccountStatus('approved');
                      }}
                      className="btn btn-sm btn-outline"
                      style={{ color: '#059669', borderColor: '#A7F3D0', fontSize: '0.8rem' }}
                    >
                      <CheckCircle2 size={13} /> Quick Set: Verified & Approved
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewStatus('requires_resubmission');
                        setReviewNotes('Please re-upload a clear copy of the statutory documents for compliance verification.');
                      }}
                      className="btn btn-sm btn-outline"
                      style={{ color: '#D97706', borderColor: '#FDE68A', fontSize: '0.8rem' }}
                    >
                      <Clock size={13} /> Request Resubmission
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedBizForKycReview(null)}
                      className="btn btn-sm btn-secondary"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveKycStatus}
                      className="btn btn-sm btn-primary"
                      style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
                    >
                      <Check size={14} /> Save Verification & Account Status
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* IN-ADMIN B2B DOCUMENT VIEWER MODAL (PDF / IMAGE) (Req 29)  */}
      {/* ============================================================ */}
      {adminPreviewDoc && (
        <div
          className="modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.85)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '1rem',
          }}
          onClick={() => setAdminPreviewDoc(null)}
        >
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '16px',
              maxWidth: '920px',
              width: '100%',
              maxHeight: '94vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Viewer Header */}
            <div
              style={{
                padding: '1rem 1.5rem',
                borderBottom: '1px solid var(--slate-200)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--slate-900)',
                color: '#FFFFFF',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <FileText size={18} style={{ color: '#38BDF8' }} />
                <h4 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: '#FFFFFF' }}>
                  {adminPreviewDoc.name}
                </h4>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => handleDownloadDoc(previewData?.downloadUrl || adminPreviewDoc.url, adminPreviewDoc.name)}
                  className="btn btn-sm btn-outline"
                  style={{ color: '#FFFFFF', borderColor: '#475569', fontSize: '0.75rem', padding: '0.3rem 0.6rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <Download size={13} /> Download
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetUrl = previewData?.displayUrl || adminPreviewDoc.url;
                    window.open(targetUrl, '_blank');
                  }}
                  className="btn btn-sm btn-outline"
                  style={{ color: '#FFFFFF', borderColor: '#475569', fontSize: '0.75rem', padding: '0.3rem 0.6rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <ExternalLink size={13} /> Open in New Tab
                </button>
                <button
                  type="button"
                  onClick={() => setAdminPreviewDoc(null)}
                  className="btn btn-sm btn-ghost"
                  style={{ color: '#94A3B8', padding: '0.3rem' }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Viewer Body */}
            <div
              style={{
                flex: 1,
                minHeight: '450px',
                maxHeight: 'calc(94vh - 80px)',
                background: '#0F172A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'auto',
                padding: '1rem',
              }}
            >
              {previewData?.isPdf ? (
                <div style={{ width: '100%', height: '72vh', display: 'flex', flexDirection: 'column' }}>
                  <iframe
                    src={previewData.displayUrl}
                    title={adminPreviewDoc.name}
                    style={{ width: '100%', flex: 1, border: 'none', borderRadius: '8px', background: '#FFFFFF' }}
                  />
                  <div style={{ padding: '0.6rem 1rem', background: '#1E293B', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderRadius: '0 0 8px 8px' }}>
                    <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>
                      Official Statutory Document • Secure In-Admin Preview
                    </span>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => window.open(previewData.displayUrl, '_blank')}
                        className="btn btn-xs btn-primary"
                        style={{ fontSize: '0.72rem', padding: '0.2rem 0.6rem' }}
                      >
                        <ExternalLink size={12} /> Full Screen
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadDoc(previewData.downloadUrl, adminPreviewDoc.name)}
                        className="btn btn-xs btn-outline"
                        style={{ fontSize: '0.72rem', padding: '0.2rem 0.6rem', color: '#FFFFFF', borderColor: '#64748B' }}
                      >
                        <Download size={12} /> Save PDF
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <img
                  src={previewData?.displayUrl || adminPreviewDoc.url}
                  alt={adminPreviewDoc.name}
                  style={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: '8px' }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* B2B KYC DOCUMENT ACTION CONFIRMATION MODAL (Req 48, 51-53, 56) */}
      {/* ============================================================ */}
      {docActionModal && (
        <div
          className="modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10001,
            padding: '1rem',
          }}
          onClick={() => setDocActionModal(null)}
        >
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '14px',
              maxWidth: '520px',
              width: '100%',
              padding: '1.5rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
              {docActionModal.action === 'approve' && (
                <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#DCFCE7', color: '#15803D', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <CheckCircle2 size={22} />
                </div>
              )}
              {docActionModal.action === 'reject' && (
                <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#FEE2E2', color: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <XCircle size={22} />
                </div>
              )}
              {docActionModal.action === 'request_resubmission' && (
                <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#EDE9FE', color: '#7C3AED', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <AlertCircle size={22} />
                </div>
              )}
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--slate-900)' }}>
                  {docActionModal.action === 'approve' && 'Approve Document'}
                  {docActionModal.action === 'reject' && 'Reject Document'}
                  {docActionModal.action === 'request_resubmission' && 'Request Resubmission'}
                </h3>
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--slate-500)' }}>
                  {docActionModal.docLabel}
                </p>
              </div>
            </div>

            <div style={{ marginBottom: '1.25rem', fontSize: '0.88rem', color: 'var(--slate-600)', lineHeight: 1.5 }}>
              {docActionModal.action === 'approve' && (
                <p style={{ margin: 0 }}>
                  Are you sure you want to approve the <strong>{docActionModal.docLabel}</strong> for <strong>{selectedBizForKycReview?.companyName}</strong>? This marks the statutory document as verified and saves the audit timestamp in persistent storage.
                </p>
              )}
              {docActionModal.action === 'reject' && (
                <div>
                  <p style={{ margin: '0 0 0.5rem 0' }}>
                    Please specify the reason for rejecting <strong>{docActionModal.docLabel}</strong> for <strong>{selectedBizForKycReview?.companyName}</strong>. This rejection will be stored in the document audit record.
                  </p>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--slate-700)', marginBottom: '0.25rem' }}>
                    Rejection Reason
                  </label>
                  <textarea
                    rows={3}
                    className="form-control"
                    placeholder="e.g. Uploaded document is unclear, illegible, or does not match GSTIN..."
                    value={docActionModal.reason}
                    onChange={(e) => setDocActionModal({ ...docActionModal, reason: e.target.value })}
                    style={{ width: '100%', fontSize: '0.85rem' }}
                  />
                </div>
              )}
              {docActionModal.action === 'request_resubmission' && (
                <div>
                  <p style={{ margin: '0 0 0.5rem 0' }}>
                    Request a fresh statutory document upload from <strong>{selectedBizForKycReview?.companyName}</strong>. Please provide clear instructions for the customer:
                  </p>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--slate-700)', marginBottom: '0.25rem' }}>
                    Resubmission Instructions
                  </label>
                  <textarea
                    rows={3}
                    className="form-control"
                    placeholder="e.g. Please re-upload complete pages 1-3 with official stamp & signature visible..."
                    value={docActionModal.reason}
                    onChange={(e) => setDocActionModal({ ...docActionModal, reason: e.target.value })}
                    style={{ width: '100%', fontSize: '0.85rem' }}
                  />
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ fontSize: '0.85rem' }}
                onClick={() => setDocActionModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                style={{
                  fontSize: '0.85rem',
                  background:
                    docActionModal.action === 'approve'
                      ? '#059669'
                      : docActionModal.action === 'reject'
                      ? '#DC2626'
                      : '#7C3AED',
                  color: '#FFFFFF',
                  border: 'none',
                }}
                onClick={handleConfirmDocAction}
              >
                {docActionModal.action === 'approve' && 'Approve Document'}
                {docActionModal.action === 'reject' && 'Confirm Rejection'}
                {docActionModal.action === 'request_resubmission' && 'Send Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Production Publish Summary Modal */}
      <AdminPublishSummaryModal
        data={publishModalData}
        onClose={() => setPublishModalData(null)}
      />

      {/* Superadmin ONDC Live Node Status Diagnostic Modal */}
      {isSuperAdmin && (
        <OndcNetworkModal
          isOpen={showOndcNodeModal}
          onClose={() => setShowOndcNodeModal(false)}
        />
      )}
    </div>
  );
};
