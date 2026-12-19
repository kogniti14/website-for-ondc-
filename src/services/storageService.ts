/**
 * KOGNITI MINDS - Central Storage & Data Persistence Service
 *
 * Core Responsibility:
 * Manages the platform's dual-tier data persistence architecture:
 * 1. Tier 1 (Client-Side Cache): Rapid in-memory & localStorage caching for sub-millisecond UI rendering.
 * 2. Tier 2 (Server-Side Persistence): Asynchronous background synchronization to Hostinger LiteSpeed
 *    PHP storage (/api/data.php) and persistent atomic JSON files under data/storage/.
 *
 * Managed Business Entities:
 * - Products & Categories
 * - B2C Customer Accounts & Profiles
 * - B2B Corporate Accounts, Profiles & RFQ Quotations
 * - Customer Orders & Invoices (B2C & B2B)
 * - Cart & Wishlist persistence
 * - Admin Personnel Registry
 * - Promotional Coupons & Media
 *
 * Guarantees:
 * - Safe Deployments: Production data is decoupled from code updates (data/storage is gitignored).
 * - Offline/Lag Resilience: UI operates uninterrupted even during temporary network interruptions.
 */

import {
  Product,
  B2CUser,
  B2BBusiness,
  B2COrder,
  B2BOrder,
  B2BQuotation,
  B2BQuotationItem,
  CartItem,
  WishlistItem,
  Coupon,
  AdminUser,
  Category,
  PasswordResetOtp,
  SiteMedia,
  HeroShowcaseItem,
  B2BPaymentRecord,
  B2BOrderItemSummary,
  B2CAddress,
  B2BDocumentType,
  B2BDocumentAttachment,
  CompanyMasterSettings,
  CancellationRequest,
} from '../types';
import { companyMasterService } from './companyMasterService';
import { testimonialService } from './testimonialService';
import { MOCK_PRODUCTS, MOCK_COUPONS, CATEGORIES } from '../data/mockProducts';
import { emailOtpService } from './emailOtpService';
import { dataSyncBus } from './dataSyncBus';
import {
  MASTER_SUPER_ADMIN,
  normalizeAdminIdentifier,
  isSuperAdminIdentifier,
  adminDbService,
} from './adminDbService';
import { db, isFirebaseConfigured } from './firebase';
import { ref, set, remove, get } from 'firebase/database';
import { getProductionApiUrl, getAdminAuthHeaders, getAdminQueryParam, isLocalhost } from './apiConfig';
import { orderAlertService } from './orderAlertService';
import { shipmozoService } from './shipmozoService';

const KEYS = {
  PRODUCTS: 'km_products_v2',
  CATEGORIES: 'km_categories_v2',
  B2C_USERS: 'km_b2c_users_v1',
  B2B_BUSINESSES: 'km_b2b_businesses_v1',
  B2C_ORDERS: 'km_b2c_orders_v2',
  B2B_ORDERS: 'km_b2b_orders_v2',
  B2B_QUOTATIONS: 'km_b2b_quotations_v2',
  B2C_CART: 'km_b2c_cart_v2',
  B2B_CART: 'km_b2b_cart_v2',
  B2C_WISHLIST: 'km_b2c_wishlist_v2',
  COUPONS: 'km_coupons_v2',
  ADMIN_USERS: 'km_admin_users_v1',
  RESET_OTPS: 'km_reset_otps_v1',
  CURRENT_USER_SESSION: 'km_user_session_v1',
  SITE_MEDIA: 'km_site_media_v2',
  COMPANY_SETTINGS: 'km_company_master_v1',
  CANCELLATION_REQUESTS: 'km_cancellation_requests_v1',
  ONDC_ORDERS: 'km_ondc_orders_v1',
};

// Initial Seed Data - Production Level (Zero Dummy Accounts)
const SEED_ADMIN_USERS: AdminUser[] = [MASTER_SUPER_ADMIN];

const SEED_B2C_USERS: B2CUser[] = [];

const SEED_B2B_BUSINESSES: B2BBusiness[] = [];

const SEED_B2C_ORDERS: B2COrder[] = [];

const SEED_B2B_ORDERS: B2BOrder[] = [];

const SEED_B2B_QUOTATIONS: B2BQuotation[] = [
  {
    id: 'rfq_301',
    rfqNumber: 'RFQ-KM-2026-104',
    businessId: 'biz_edutech',
    businessName: 'EduTech Solutions Private Limited',
    contactPerson: 'Vikram Malhotra',
    email: 'procurement@edutech.in',
    phone: '+91 99316 48595',
    productId: 'km-inst-pallet-a4',
    productName: 'Kogniti Institutional Bulk Pallet: 75 GSM Agro Copier Paper (40 Cartons / 200 Reams)',
    sku: 'KM-INST-PLT40',
    requestedQty: 5,
    targetUnitPrice: 36000,
    deliveryPincode: '560100',
    requiredByDate: '2026-09-25',
    specialRequirements:
      'Semester exam paper procurement for 5 campuses. Palletized delivery with forklift unloading and batch quality compliance certificates.',
    status: 'quoted',
    submittedAt: '2026-09-06T10:15:00Z',
    adminQuotation: {
      quotedUnitPrice: 35720, // 6% multi-campus discount
      totalTaxable: 178600,
      gstAmount: 21432,
      shippingCharges: 0,
      grandTotal: 200032,
      validUntil: '2026-09-30',
      adminNotes:
        'Official quotation approved for 5 pallets (1,000 reams / 500,000 sheets). Direct factory freight included with GST input credit.',
      quotedAt: '2026-09-07T09:30:00Z',
    },
  },
];

class StorageService {
  private memoryStore: Record<string, string> = {};
  private isHydrated = false;

  constructor() {
    if (typeof window !== 'undefined') {
      setTimeout(() => this.hydrateFromServer(), 50);
    }
  }

  private getItem<T>(key: string, defaultVal: T): T {
    try {
      if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
        const stored = this.memoryStore[key];
        return stored ? JSON.parse(stored) : defaultVal;
      }
      const stored = localStorage.getItem(key);
      if (!stored) {
        localStorage.setItem(key, JSON.stringify(defaultVal));
        return defaultVal;
      }
      return JSON.parse(stored);
    } catch {
      return defaultVal;
    }
  }

  private setItem<T>(key: string, val: T): void {
    try {
      if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
        this.memoryStore[key] = JSON.stringify(val);
        return;
      }
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {
      console.error('LocalStorage write error', e);
    }
  }

  /**
   * Background server synchronization helper
   * Syncs changes to persistent store via data.php or /api/data
   */
  private async syncServer(collection: string, payload: any, method: 'POST' | 'DELETE' = 'POST', id?: string): Promise<any> {
    if (typeof window === 'undefined') return null;
    const body = method !== 'DELETE' ? JSON.stringify(payload) : undefined;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      'Pragma': 'no-cache',
    };
    const isAdmin = typeof window !== 'undefined' && (
      localStorage.getItem('km_active_role') === 'admin' ||
      Boolean(localStorage.getItem('km_active_admin_id')) ||
      Boolean(localStorage.getItem('km_admin_session')) ||
      window.location.pathname.startsWith('/admin')
    );
    const adminParam = isAdmin ? '&admin_role=super_admin' : '';
    if (isAdmin) {
      headers['X-Admin-Role'] = 'super_admin';
      headers['Authorization'] = 'Bearer admin';
    }

    try {
      // 1. PRIMARY CLOUD STORE: Asynchronously replicate to Firebase Realtime Database
      if (isFirebaseConfigured() && db) {
        try {
          const objectCollections = new Set(['settings', 'site_media', 'company_settings', 'company_master', 'policies', 'policy_versions']);
          const docId = id || (payload && payload.id);
          if (objectCollections.has(collection) && method !== 'DELETE' && payload && typeof payload === 'object') {
            set(ref(db, collection), payload).catch(() => {});
          } else if (docId) {
            const itemRef = ref(db, `${collection}/${docId}`);
            if (method === 'DELETE') {
              remove(itemRef).catch(() => {});
            } else if (payload && typeof payload === 'object') {
              set(itemRef, payload).catch(() => {});
            }
          }
        } catch {
          // Non-blocking Realtime Database sync
        }
      }

      // 2. LIVE PRODUCTION & HOSTINGER STORE: Direct native PHP dispatcher (guaranteed active on Hostinger LiteSpeed)
      const relativePhp = method === 'DELETE' && id
        ? `/api/data.php?collection=${collection}&id=${encodeURIComponent(id)}${adminParam}`
        : `/api/data.php?collection=${collection}${adminParam}`;
      const livePhpUrl = getProductionApiUrl(relativePhp);
      let res = await fetch(livePhpUrl, { method, headers, body, cache: 'no-store' }).catch(() => null);

      // If running on localhost, also keep local persistent store updated
      if (isLocalhost()) {
        const localUrl = method === 'DELETE' && id
          ? `/api/data/${collection}/${encodeURIComponent(id)}${adminParam ? '?' + adminParam.slice(1) : ''}`
          : `/api/data/${collection}${adminParam ? '?' + adminParam.slice(1) : ''}`;
        fetch(localUrl, { method, headers, body, cache: 'no-store' }).catch(() => null);
      }

      if (res && res.ok) {
        return await res.json().catch(() => null);
      }
    } catch {
      // Non-blocking background sync
    }
    return null;
  }

  /**
   * Synchronizes an entire collection atomically to both Firebase Realtime Database and Hostinger LiteSpeed.
   * Completely eliminates race conditions and ensures deleted items are never revived.
   */
  public async syncServerCollection(collection: string, fullList: any[]): Promise<any> {
    if (typeof window === 'undefined') return null;

    const isAdmin = typeof window !== 'undefined' && (
      localStorage.getItem('km_active_role') === 'admin' ||
      Boolean(localStorage.getItem('km_active_admin_id')) ||
      Boolean(localStorage.getItem('km_admin_session')) ||
      window.location.pathname.startsWith('/admin')
    );
    const adminParam = isAdmin ? '&admin_role=super_admin' : '';

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      'Pragma': 'no-cache',
    };
    if (isAdmin) {
      headers['X-Admin-Role'] = 'super_admin';
      headers['Authorization'] = 'Bearer admin';
    }

    try {
      // 1. PRIMARY CLOUD STORE: Asynchronously replicate full collection map to Firebase Realtime Database
      if (isFirebaseConfigured() && db) {
        try {
          const colRef = ref(db, collection);
          if (!fullList || fullList.length === 0) {
            set(colRef, null).catch(() => {});
          } else {
            const obj: Record<string, any> = {};
            for (const item of fullList) {
              const docId = item?.id || item?.code;
              if (docId) {
                obj[docId] = item;
              }
            }
            set(colRef, obj).catch(() => {});
          }
        } catch {
          // Non-blocking Realtime Database sync
        }
      }

      // 2. LIVE PRODUCTION & HOSTINGER STORE: Direct native PHP dispatcher with atomic replace
      const livePhpUrl = getProductionApiUrl(`/api/data.php?collection=${collection}&replace=true${adminParam}`);
      let res = await fetch(livePhpUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(fullList),
        cache: 'no-store',
      }).catch(() => null);

      // If running on localhost, also keep local persistent store updated
      if (isLocalhost()) {
        const localUrl = `/api/data/${collection}?replace=true${adminParam}`;
        fetch(localUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(fullList),
          cache: 'no-store',
        }).catch(() => null);
      }

      if (res && res.ok) {
        return await res.json().catch(() => null);
      }
    } catch {
      // Non-blocking background sync
    }
    return null;
  }

  /**
   * Hydrates local cache with live persistent data from server on startup.
   * Server database is the canonical source of truth:
   * - Never resurrect deleted records into local cache or back to server
   * - Correctly unwrap object collections (site_media, settings, policies)
   * - Send admin authorization headers to preserve inventory data for admins
   */
  async hydrateFromServer(force: boolean = false): Promise<void> {
    if (typeof window === 'undefined') return;
    if (this.isHydrated && !force) return;
    this.isHydrated = true;

    const isAdmin = typeof window !== 'undefined' && (
      localStorage.getItem('km_active_role') === 'admin' ||
      Boolean(localStorage.getItem('km_active_admin_id')) ||
      Boolean(localStorage.getItem('km_admin_session')) ||
      window.location.pathname.startsWith('/admin')
    );

    const reqHeaders: Record<string, string> = {
      'Cache-Control': 'no-cache',
      'Pragma': 'no-cache',
    };
    if (isAdmin) {
      reqHeaders['X-Admin-Role'] = 'super_admin';
      reqHeaders['Authorization'] = 'Bearer admin';
    }

    const mappings: Array<{ collection: string; key: string; defaultVal: any; isArray: boolean }> = [
      { collection: 'products', key: KEYS.PRODUCTS, defaultVal: MOCK_PRODUCTS, isArray: true },
      { collection: 'categories', key: KEYS.CATEGORIES, defaultVal: CATEGORIES, isArray: true },
      { collection: 'certifications', key: 'kogniti_company_certifications', defaultVal: [], isArray: true },
      { collection: 'certification_categories', key: 'kogniti_certification_categories', defaultVal: [], isArray: true },
      { collection: 'stories', key: 'km_stories_v1', defaultVal: [], isArray: true },
      { collection: 'b2c_users', key: KEYS.B2C_USERS, defaultVal: [], isArray: true },
      { collection: 'b2b_businesses', key: KEYS.B2B_BUSINESSES, defaultVal: [], isArray: true },
      { collection: 'b2c_orders', key: KEYS.B2C_ORDERS, defaultVal: [], isArray: true },
      { collection: 'b2b_orders', key: KEYS.B2B_ORDERS, defaultVal: [], isArray: true },
      { collection: 'ondc_orders', key: KEYS.ONDC_ORDERS, defaultVal: [], isArray: true },
      { collection: 'b2b_quotations', key: KEYS.B2B_QUOTATIONS, defaultVal: SEED_B2B_QUOTATIONS, isArray: true },
      { collection: 'coupons', key: KEYS.COUPONS, defaultVal: MOCK_COUPONS, isArray: true },
      { collection: 'admin_users', key: KEYS.ADMIN_USERS, defaultVal: SEED_ADMIN_USERS, isArray: true },
      { collection: 'testimonials', key: 'km_testimonials_v1', defaultVal: [], isArray: true },
      { collection: 'cancellation_requests', key: KEYS.CANCELLATION_REQUESTS, defaultVal: [], isArray: true },
      { collection: 'settings', key: 'km_settings_v1', defaultVal: {}, isArray: false },
      { collection: 'site_media', key: KEYS.SITE_MEDIA, defaultVal: {}, isArray: false },
      { collection: 'company_settings', key: KEYS.COMPANY_SETTINGS, defaultVal: {}, isArray: false },
    ];

    const timestamp = Date.now();
    await Promise.all(
      mappings.map(async (item) => {
        try {
          const livePhpUrl = getProductionApiUrl(
            `/api/data.php?collection=${item.collection}&t=${timestamp}${isAdmin ? '&admin_role=super_admin' : ''}`
          );
          let res = await fetch(livePhpUrl, {
            cache: 'no-store',
            headers: reqHeaders,
          }).catch(() => null);

          if (!res || !res.ok) {
            const fallbackUrl = `/api/data/${item.collection}?t=${timestamp}${isAdmin ? '&admin_role=super_admin' : ''}`;
            res = await fetch(fallbackUrl, {
              cache: 'no-store',
              headers: reqHeaders,
            }).catch(() => null);
          }

          if (res && res.ok) {
            const serverData = await res.json();
            if (item.isArray && Array.isArray(serverData)) {
              // Live production server is the single source of truth
              const finalData = item.collection === 'products' ? this.normalizeProducts(serverData) : serverData;
              this.setItem(item.key, finalData);
              dataSyncBus.emit(item.collection, finalData);
            } else if (!item.isArray) {
              // Object collection: handle both direct object and unwrapped single-item array
              let serverObj = serverData;
              if (Array.isArray(serverData)) {
                serverObj = serverData[0] || {};
              }
              if (serverObj && typeof serverObj === 'object') {
                const localObj = this.getItem<any>(item.key, item.defaultVal) || {};
                const merged = { ...localObj, ...serverObj };
                this.setItem(item.key, merged);
                dataSyncBus.emit(item.collection, merged);
              }
            }
          }
        } catch {
          // Non-blocking background hydration
        }
      })
    );

    // Notify listeners that order and counter metrics are freshly hydrated
    dataSyncBus.emit('orders_updated');
  }

  private _metricsFetchInFlight: Promise<{ deliveredUnits: number; rating: number; reviewCount: number } | null> | null = null;

  /**
   * Real-time dynamic Pan-India Units Delivered Counter.
   * Baseline start count: 200 units.
   * Rule: Updates immediately upon successful payment (paymentStatus === 'paid').
   * Never counts unpaid, pending, cancelled, rejected, failed, or refunded orders.
   */
  getDeliveredUnitsCount(): number {
    const BASELINE_DELIVERED = 200;
    const excludedStatuses = new Set(['cancelled', 'rejected', 'refunded', 'failed']);

    let serverUnits = 0;
    try {
      const cached = localStorage.getItem('km_live_storefront_metrics_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (typeof parsed?.deliveredUnits === 'number' && parsed.deliveredUnits >= BASELINE_DELIVERED) {
          serverUnits = parsed.deliveredUnits;
        }
      }
    } catch {}

    // 1. Sum B2C paid order item quantities immediately
    const b2cOrders = this.getB2COrders();
    const b2cUnits = b2cOrders.reduce((total, order) => {
      const paySt = String(order?.paymentStatus || '').trim().toLowerCase();
      const ordSt = String(order?.orderStatus || '').trim().toLowerCase();
      if (paySt !== 'paid' || excludedStatuses.has(ordSt)) {
        return total;
      }
      const qty = Array.isArray(order.items)
        ? order.items.reduce((sum, it) => sum + Math.max(1, Number(it.quantity) || 1), 0)
        : 1;
      return total + qty;
    }, 0);

    // 2. Sum B2B paid order item quantities immediately
    const b2bOrders = this.getB2BOrders();
    const b2bUnits = b2bOrders.reduce((total, order) => {
      const paySt = String(order?.paymentStatus || '').trim().toLowerCase();
      const ordSt = String(order?.orderStatus || order?.status || '').trim().toLowerCase();
      if (paySt !== 'paid' || excludedStatuses.has(ordSt)) {
        return total;
      }
      const qty = Array.isArray(order.items)
        ? order.items.reduce((sum, it) => sum + Math.max(1, Number(it.quantity) || 1), 0)
        : 1;
      return total + qty;
    }, 0);

    const localCount = BASELINE_DELIVERED + b2cUnits + b2bUnits;
    return Math.max(localCount, serverUnits);
  }

  /**
   * Computes live "Consumer & B2B Rating" across paid/approved product reviews & testimonials.
   * Excludes reviews from failed/unpaid/refunded/cancelled orders.
   * Strictly enforces a 4.0-star minimum floor — rating never drops below 4.0 stars.
   */
  getConsumerB2BRating(): { rating: number; reviewCount: number } {
    try {
      const cached = localStorage.getItem('km_live_storefront_metrics_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (typeof parsed?.rating === 'number' && !isNaN(parsed.rating)) {
          return {
            rating: Math.max(4.0, Math.min(5.0, Number(parsed.rating.toFixed(1)))),
            reviewCount: Number(parsed.reviewCount || 0),
          };
        }
      }
    } catch {}

    const excludedStatuses = new Set(['cancelled', 'rejected', 'refunded', 'failed']);
    const orderPaidMap = new Map<string, boolean>();
    for (const o of [...this.getB2COrders(), ...this.getB2BOrders()]) {
      const paySt = String((o as any)?.paymentStatus || '').trim().toLowerCase();
      const ordSt = String((o as any)?.orderStatus || (o as any)?.status || '').trim().toLowerCase();
      const isPaid = paySt === 'paid' && !excludedStatuses.has(ordSt);
      if (o?.id) orderPaidMap.set(String(o.id), isPaid);
      if (o?.orderNumber) orderPaidMap.set(String(o.orderNumber), isPaid);
    }

    const ratings: number[] = [];
    try {
      const rawRevs = localStorage.getItem('km_product_reviews_v1');
      if (rawRevs) {
        const list = JSON.parse(rawRevs);
        if (Array.isArray(list)) {
          for (const r of list) {
            if (r?.status === 'rejected') continue;
            const revPaySt = String(r?.paymentStatus || '').trim().toLowerCase();
            if (revPaySt !== '' && revPaySt !== 'paid') continue;
            const linkedOrderId = String(r?.orderId || r?.orderNumber || '');
            if (linkedOrderId && orderPaidMap.has(linkedOrderId) && !orderPaidMap.get(linkedOrderId)) {
              continue;
            }
            if (typeof r?.rating === 'number' && r.rating >= 1 && r.rating <= 5) {
              ratings.push(r.rating);
            }
          }
        }
      }
    } catch {}

    try {
      const rawTests = localStorage.getItem('km_testimonials_v1');
      if (rawTests) {
        const list = JSON.parse(rawTests);
        if (Array.isArray(list)) {
          for (const t of list) {
            if (t?.status !== 'rejected' && typeof t?.rating === 'number' && t.rating >= 1 && t.rating <= 5) {
              ratings.push(t.rating);
            }
          }
        }
      }
    } catch {}

    if (ratings.length === 0) {
      return { rating: 4.8, reviewCount: 0 };
    }
    const rawAvg = ratings.reduce((s, v) => s + v, 0) / ratings.length;
    let rounded = Number(rawAvg.toFixed(1));
    const hasBadRating = ratings.some((v) => v < 4.0);
    if (hasBadRating && rawAvg < 5.0 && rounded >= 5.0) {
      rounded = 4.9;
    }
    const clamped = Math.max(4.0, Math.min(5.0, rounded));
    return { rating: clamped, reviewCount: ratings.length };
  }

  async fetchLiveStorefrontMetrics(): Promise<{ deliveredUnits: number; rating: number; reviewCount: number } | null> {
    if (typeof window === 'undefined') return null;
    if (this._metricsFetchInFlight) return this._metricsFetchInFlight;

    this._metricsFetchInFlight = (async () => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? window.setTimeout(() => controller.abort(), 8000) : null;
      try {
        const url = getProductionApiUrl('/api/storefront-metrics.php');
        const res = await fetch(url, {
          headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
          signal: controller ? controller.signal : undefined,
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (data?.success && typeof data.deliveredUnits === 'number' && typeof data.rating === 'number') {
          const normalized = {
            deliveredUnits: Math.max(200, Math.round(data.deliveredUnits)),
            rating: Math.max(4.0, Math.min(5.0, Number(Number(data.rating).toFixed(1)))),
            reviewCount: Number(data.reviewCount || 0),
            fetchedAt: new Date().toISOString(),
          };
          try {
            localStorage.setItem('km_live_storefront_metrics_v1', JSON.stringify(normalized));
          } catch {}
          dataSyncBus.emit('metrics_updated', normalized);
          return normalized;
        }
      } catch {} finally {
        if (timer !== null) window.clearTimeout(timer);
        this._metricsFetchInFlight = null;
      }
      return null;
    })();

    return this._metricsFetchInFlight;
  }

  // --- Products ---
  public normalizeProducts(rawProducts: Product[]): Product[] {
    if (!Array.isArray(rawProducts)) return [];
    return rawProducts.map((p) => {
      const mock = MOCK_PRODUCTS.find((m) => m.id === p.id);
      const stock = typeof p.stock === 'number' ? Math.max(0, p.stock) : (typeof mock?.stock === 'number' ? mock.stock : 100);
      const status = p.stockStatus || (stock > 50 ? 'in_stock' : stock > 0 ? 'limited_stock' : 'out_of_stock');
      const mode = p.stockStatusMode || 'manual';
      const rawProdRating = typeof p.rating === 'number' && !isNaN(p.rating) ? p.rating : (mock?.rating ?? 4.9);
      const rating = Math.max(4.0, Math.min(5.0, Number(rawProdRating.toFixed(1))));
      const reviewCount = typeof p.reviewCount === 'number' && !isNaN(p.reviewCount) ? p.reviewCount : (mock?.reviewCount ?? 128);
      const category = p.category || (p as any).categoryName || mock?.category || 'Sustainable & Agri-Waste-Based Paper';
      const images = Array.isArray(p.images) && p.images.length > 0 ? p.images : (mock?.images || ['https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=1000&q=80']);
      const b2cPrice = Number(p.b2cPrice || mock?.b2cPrice || 289);
      const b2cMrp = Number(p.b2cMrp || mock?.b2cMrp || Math.round(b2cPrice * 1.35));
      const b2bWholesalePrice = Number(p.b2bWholesalePrice || mock?.b2bWholesalePrice || Math.round(b2cPrice * 0.7));
      const b2bMoq = Number(p.b2bMoq || mock?.b2bMoq || 10);
      const b2bDiscountSlabs = Array.isArray(p.b2bDiscountSlabs) && p.b2bDiscountSlabs.length > 0 ? p.b2bDiscountSlabs : (mock?.b2bDiscountSlabs || []);
      const shortDescription = p.shortDescription || mock?.shortDescription || '';
      const description = p.description || mock?.description || '';
      const tagline = p.tagline || mock?.tagline || '';
      const sku = p.sku || mock?.sku || 'KM-PAP-GEN';
      const hsn = p.hsn || mock?.hsn || '48025610';
      const specifications = p.specifications || mock?.specifications || {};
      const features = Array.isArray(p.features) && p.features.length > 0 ? p.features : (mock?.features || []);
      const dimensions = p.dimensions || mock?.dimensions || '21.0cm x 29.7cm x 5.2cm';
      const weight = p.weight || mock?.weight || '2.35 kg';
      const warranty = p.warranty || mock?.warranty || '100% Quality & Performance Guarantee';
      const leadTimeDays = typeof p.leadTimeDays === 'number' ? p.leadTimeDays : (mock?.leadTimeDays ?? 2);
      const isFeatured = p.isFeatured !== undefined ? p.isFeatured : Boolean(mock?.isFeatured);
      const isBestSeller = p.isBestSeller !== undefined ? p.isBestSeller : Boolean(mock?.isBestSeller);
      const isNewArrival = p.isNewArrival !== undefined ? p.isNewArrival : Boolean(mock?.isNewArrival);

      return {
        ...p,
        name: p.name || mock?.name || 'Sustainable Paper Product',
        tagline,
        sku,
        hsn,
        category,
        b2cPrice,
        b2cMrp,
        b2bWholesalePrice,
        b2bMoq,
        b2bDiscountSlabs,
        rating,
        reviewCount,
        images,
        shortDescription,
        description,
        specifications,
        features,
        dimensions,
        weight,
        warranty,
        leadTimeDays,
        isFeatured,
        isBestSeller,
        isNewArrival,
        stock,
        stockQuantity: stock,
        stockStatus: status,
        stockStatusMode: mode,
      };
    });
  }

  getProducts(): Product[] {
    let products = this.getItem<Product[]>(KEYS.PRODUCTS, MOCK_PRODUCTS);

    // Auto-migrate: Remove deprecated Furniture and IFP categories from stored data
    const hasDeprecated = products.some(
      (p) =>
        p.id === 'km-ergo-01' ||
        p.id === 'km-ifp-75' ||
        p.category === 'Ergonomic Furniture' ||
        p.category === 'Smart EdTech & Display'
    );
    if (hasDeprecated) {
      products = products.filter(
        (p) =>
          p.id !== 'km-ergo-01' &&
          p.id !== 'km-ifp-75' &&
          p.category !== 'Ergonomic Furniture' &&
          p.category !== 'Smart EdTech & Display'
      );
      this.setItem(KEYS.PRODUCTS, products);
    }

    // Auto-migrate any cached products with 12% GST to 18% GST
    let hasGst12 = false;
    const updatedProducts = products.map((p) => {
      if (p.gstRate === 12) {
        hasGst12 = true;
        return { ...p, gstRate: 18 };
      }
      return p;
    });
    if (hasGst12) {
      this.setItem(KEYS.PRODUCTS, updatedProducts);
    }

    // Always return fully normalized products
    const normalized = this.normalizeProducts(updatedProducts);
    const needsSave = JSON.stringify(normalized) !== JSON.stringify(products);
    if (needsSave) {
      this.setItem(KEYS.PRODUCTS, normalized);
    }
    return normalized;
  }

  getPublicProducts(): Product[] {
    const products = this.getProducts();
    return products.map((p) => {
      const copy = { ...p };
      delete (copy as any).stock;
      delete (copy as any).stockQuantity;
      return copy;
    });
  }

  getProductById(id: string): Product | undefined {
    return this.getProducts().find((p) => p.id === id);
  }

  async saveProduct(product: Product): Promise<void> {
    const products = this.getProducts();
    // Validate non-negative inventory (Req 79)
    const validStock = Math.max(0, Math.round(Number(product.stock) || 0));
    product.stock = validStock;
    product.stockQuantity = validStock;

    // Automatic vs Manual stock status determination (Req 71)
    if (product.stockStatusMode === 'automatic') {
      const threshold = product.lowStockThreshold || 50;
      product.stockStatus = validStock > threshold ? 'in_stock' : validStock > 0 ? 'limited_stock' : 'out_of_stock';
    } else {
      product.stockStatus = product.stockStatus || (validStock > 0 ? 'in_stock' : 'out_of_stock');
    }
    product.updatedAt = new Date().toISOString();

    const index = products.findIndex((p) => p.id === product.id);
    if (index >= 0) {
      products[index] = product;
    } else {
      products.unshift(product);
    }
    this.setItem(KEYS.PRODUCTS, products);
    await this.syncServer('products', product);
    await this.syncServerCollection('products', products);
    dataSyncBus.emit('products', products);
  }

  async saveProducts(products: Product[]): Promise<void> {
    this.setItem(KEYS.PRODUCTS, products);
    await this.syncServerCollection('products', products);
    dataSyncBus.emit('products', products);
  }

  /**
   * Decrements actual inventory for purchased items upon successful order (Req 72)
   */
  async decrementProductInventory(items: { productId?: string; quantity: number }[]): Promise<void> {
    if (!items || items.length === 0) return;
    const products = this.getProducts();
    let modified = false;

    for (const item of items) {
      if (!item.productId || !item.quantity || item.quantity <= 0) continue;
      const target = products.find((p) => p.id === item.productId);
      if (target) {
        const prev = typeof target.stock === 'number' ? target.stock : 0;
        target.stock = Math.max(0, prev - item.quantity);
        target.stockQuantity = target.stock;
        if (target.stockStatusMode === 'automatic') {
          const threshold = target.lowStockThreshold || 50;
          target.stockStatus = target.stock > threshold ? 'in_stock' : target.stock > 0 ? 'limited_stock' : 'out_of_stock';
        }
        target.updatedAt = new Date().toISOString();
        modified = true;
        await this.syncServer('products', target);
      }
    }

    if (modified) {
      this.setItem(KEYS.PRODUCTS, products);
      await this.syncServerCollection('products', products);
      dataSyncBus.emit('products', products);
    }
  }

  /**
   * Restores inventory when an order is cancelled or rejected (Req 72)
   */
  async restoreProductInventory(items: { productId?: string; quantity: number }[]): Promise<void> {
    if (!items || items.length === 0) return;
    const products = this.getProducts();
    let modified = false;

    for (const item of items) {
      if (!item.productId || !item.quantity || item.quantity <= 0) continue;
      const target = products.find((p) => p.id === item.productId);
      if (target) {
        const prev = typeof target.stock === 'number' ? target.stock : 0;
        target.stock = prev + item.quantity;
        target.stockQuantity = target.stock;
        if (target.stockStatusMode === 'automatic') {
          const threshold = target.lowStockThreshold || 50;
          target.stockStatus = target.stock > threshold ? 'in_stock' : target.stock > 0 ? 'limited_stock' : 'out_of_stock';
        }
        target.updatedAt = new Date().toISOString();
        modified = true;
        await this.syncServer('products', target);
      }
    }

    if (modified) {
      this.setItem(KEYS.PRODUCTS, products);
      await this.syncServerCollection('products', products);
      dataSyncBus.emit('products', products);
    }
  }

  async deleteProduct(id: string): Promise<void> {
    const products = this.getProducts().filter((p) => p.id !== id);
    this.setItem(KEYS.PRODUCTS, products);
    await this.syncServer('products', null, 'DELETE', id);
    await this.syncServerCollection('products', products);
    dataSyncBus.emit('products', products);
  }

  async deleteMultipleProducts(ids: string[]): Promise<number> {
    if (!ids || ids.length === 0) return 0;
    const idSet = new Set(ids);
    const initial = this.getProducts();
    const remaining = initial.filter((p) => !idSet.has(p.id));
    this.setItem(KEYS.PRODUCTS, remaining);
    await this.syncServerCollection('products', remaining);
    if (isFirebaseConfigured() && db) {
      for (const id of ids) {
        try {
          remove(ref(db, `products/${id}`)).catch(() => {});
        } catch {}
      }
    }
    dataSyncBus.emit('products', remaining);
    return initial.length - remaining.length;
  }

  // --- B2C Users ---
  getB2CUsers(): B2CUser[] {
    return this.getItem<B2CUser[]>(KEYS.B2C_USERS, SEED_B2C_USERS);
  }

  getB2CUserById(id: string): B2CUser | undefined {
    return this.getB2CUsers().find((u) => u.id === id);
  }

  isB2CIdentifierRegistered(identifier: string): boolean {
    if (!identifier || !identifier.trim()) return false;
    const clean = identifier.trim().toLowerCase();
    const cleanDigits = identifier.replace(/\D/g, '');
    const users = this.getB2CUsers();
    return users.some((u) => {
      const uEmail = (u.email || '').trim().toLowerCase();
      const uDigits = (u.phone || '').replace(/\D/g, '');
      if (clean.includes('@') && uEmail === clean) return true;
      if (cleanDigits.length >= 10 && uDigits.length >= 10 && uDigits.slice(-10) === cleanDigits.slice(-10)) return true;
      return false;
    });
  }

  getB2CUserByIdentifier(identifier: string): B2CUser | undefined {
    if (!identifier || !identifier.trim()) return undefined;
    const clean = identifier.trim().toLowerCase();
    const cleanDigits = identifier.replace(/\D/g, '');
    const users = this.getB2CUsers();
    return users.find((u) => {
      const uEmail = (u.email || '').trim().toLowerCase();
      const uDigits = (u.phone || '').replace(/\D/g, '');
      if (clean.includes('@') && uEmail === clean) return true;
      if (cleanDigits.length >= 10 && uDigits.length >= 10 && uDigits.slice(-10) === cleanDigits.slice(-10)) return true;
      return false;
    });
  }

  saveB2CUser(user: B2CUser): void {
    const users = this.getB2CUsers();
    const index = users.findIndex((u) => u.id === user.id);
    if (index >= 0) {
      users[index] = user;
    } else {
      users.push(user);
    }
    this.setItem(KEYS.B2C_USERS, users);
    this.syncServer('b2c_users', user).catch(() => {});
    this.syncServerCollection('b2c_users', users).catch(() => {});
    dataSyncBus.emit('b2c_users', users);
  }

  deleteB2CUser(id: string): boolean {
    const list = this.getB2CUsers();
    const remaining = list.filter((u) => u.id !== id);
    this.setItem(KEYS.B2C_USERS, remaining);
    this.syncServer('b2c_users', null, 'DELETE', id).catch(() => {});
    this.syncServerCollection('b2c_users', remaining).catch(() => {});
    dataSyncBus.emit('b2c_users', remaining);
    return list.length !== remaining.length;
  }

  deleteMultipleB2CUsers(ids: string[]): number {
    if (!ids || ids.length === 0) return 0;
    const idSet = new Set(ids);
    const initial = this.getB2CUsers();
    const remaining = initial.filter((u) => !idSet.has(u.id));
    this.setItem(KEYS.B2C_USERS, remaining);
    this.syncServerCollection('b2c_users', remaining).catch(() => {});
    if (isFirebaseConfigured() && db) {
      for (const id of ids) {
        try {
          remove(ref(db, `b2c_users/${id}`)).catch(() => {});
        } catch {}
      }
    }
    dataSyncBus.emit('b2c_users', remaining);
    return initial.length - remaining.length;
  }

  // --- B2B Businesses ---
  getB2BBusinesses(): B2BBusiness[] {
    return this.getItem<B2BBusiness[]>(KEYS.B2B_BUSINESSES, SEED_B2B_BUSINESSES);
  }

  getB2BBusinessById(id: string): B2BBusiness | undefined {
    return this.getB2BBusinesses().find((b) => b.id === id);
  }

  isB2BIdentifierRegistered(identifier: string): boolean {
    if (!identifier || !identifier.trim()) return false;
    const clean = identifier.trim().toLowerCase();
    const cleanDigits = identifier.replace(/\D/g, '');
    const businesses = this.getB2BBusinesses();
    return businesses.some((b) => {
      const bEmail = (b.businessEmail || '').trim().toLowerCase();
      const bDigits = (b.mobile || '').replace(/\D/g, '');
      if (clean.includes('@') && bEmail === clean) return true;
      if (cleanDigits.length >= 10 && bDigits.length >= 10 && bDigits.slice(-10) === cleanDigits.slice(-10)) return true;
      return false;
    });
  }

  getB2BBusinessByIdentifier(identifier: string): B2BBusiness | undefined {
    if (!identifier || !identifier.trim()) return undefined;
    const clean = identifier.trim().toLowerCase();
    const cleanDigits = identifier.replace(/\D/g, '');
    const businesses = this.getB2BBusinesses();
    return businesses.find((b) => {
      const bEmail = (b.businessEmail || '').trim().toLowerCase();
      const bDigits = (b.mobile || '').replace(/\D/g, '');
      if (clean.includes('@') && bEmail === clean) return true;
      if (cleanDigits.length >= 10 && bDigits.length >= 10 && bDigits.slice(-10) === cleanDigits.slice(-10)) return true;
      return false;
    });
  }

  saveB2BBusiness(business: B2BBusiness): void {
    const list = this.getB2BBusinesses();
    const index = list.findIndex((b) => b.id === business.id);
    if (index >= 0) {
      list[index] = business;
    } else {
      list.unshift(business);
    }
    this.setItem(KEYS.B2B_BUSINESSES, list);
    this.syncServer('b2b_businesses', business).catch(() => {});
    this.syncServerCollection('b2b_businesses', list).catch(() => {});
    dataSyncBus.emit('b2b_businesses', list);
  }

  updateBusinessStatus(id: string, status: B2BBusiness['status'], reason?: string): void {
    const list = this.getB2BBusinesses();
    const target = list.find((b) => b.id === id);
    if (target) {
      target.status = status;
      if (reason) target.statusReason = reason;
      if (status === 'approved') {
        target.approvedAt = new Date().toISOString();
        target.verificationStatus = 'verified';
      } else if (status === 'rejected') {
        target.verificationStatus = 'rejected';
      }
      this.setItem(KEYS.B2B_BUSINESSES, list);
      this.syncServer('b2b_businesses', target).catch(() => {});
      this.syncServerCollection('b2b_businesses', list).catch(() => {});
      dataSyncBus.emit('b2b_businesses', list);
    }
  }

  updateB2BVerificationStatus(
    id: string,
    verificationStatus: NonNullable<B2BBusiness['verificationStatus']>,
    status?: B2BBusiness['status'],
    reason?: string
  ): void {
    const list = this.getB2BBusinesses();
    const target = list.find((b) => b.id === id);
    if (target) {
      target.verificationStatus = verificationStatus;
      if (status) {
        target.status = status;
        if (status === 'approved') target.approvedAt = new Date().toISOString();
      }
      if (reason) target.statusReason = reason;
      this.setItem(KEYS.B2B_BUSINESSES, list);
      this.syncServer('b2b_businesses', target).catch(() => {});
      this.syncServerCollection('b2b_businesses', list).catch(() => {});
      dataSyncBus.emit('b2b_businesses', list);
    }
  }

  async updateB2BDocument(
    businessId: string,
    docType: B2BDocumentType,
    attachment: B2BDocumentAttachment
  ): Promise<boolean> {
    const list = this.getB2BBusinesses();
    const target = list.find((b) => b.id === businessId);
    if (!target) return false;

    const now = new Date().toISOString();
    const map: Record<string, string> = {
      gst_certificate: 'gstCertificate',
      msme_certificate: 'msmeCertificate',
      moa: 'moaDocument',
      aoa: 'aoaDocument',
      coi: 'coiDocument',
    };
    const key = map[docType];

    // Ensure status is under_review on document upload/replacement unless explicitly set
    attachment.status = attachment.status || 'under_review';
    attachment.verificationStatus = attachment.verificationStatus || 'under_review';
    attachment.updatedAt = now;
    attachment.lastAction = attachment.lastAction || 'replace';
    attachment.lastActionAt = now;

    if (Array.isArray(target.kycDocuments)) {
      const idx = target.kycDocuments.findIndex(
        (d: any) => d.type === docType || d.documentType === docType
      );
      if (idx >= 0) {
        target.kycDocuments[idx] = { ...target.kycDocuments[idx], ...attachment };
      } else {
        target.kycDocuments.push(attachment);
      }
    } else {
      if (!target.kycDocuments || typeof target.kycDocuments !== 'object') {
        target.kycDocuments = {};
      }
      if (key) {
        (target.kycDocuments as any)[key] = attachment;
      }
    }

    const docName = attachment.name;
    if (!Array.isArray(target.documents)) {
      target.documents = [];
    }
    const existingIdx = target.documents.findIndex(
      (d) => d.name === docName || (d as any).documentType === docType
    );
    const docEntry = {
      name: docName,
      type: (attachment.fileType || attachment.mimeType || '').includes('pdf') ? 'pdf' : 'image',
      uploadedAt: attachment.uploadedAt,
      updatedAt: now,
      status: attachment.status,
      url: attachment.fileUrl || attachment.documentUrl,
      fileUrl: attachment.fileUrl || attachment.documentUrl,
      documentType: docType,
      originalFileName: attachment.originalFileName || attachment.originalFilename,
      fileSize: attachment.fileSize,
      version: attachment.version,
      rejectionReason: attachment.rejectionReason,
      resubmissionReason: attachment.resubmissionReason,
      reviewedBy: attachment.reviewedBy,
      reviewedAt: attachment.reviewedAt,
    };
    if (existingIdx >= 0) {
      target.documents[existingIdx] = docEntry;
    } else {
      target.documents.push(docEntry);
    }

    target.updatedAt = now;
    this.setItem(KEYS.B2B_BUSINESSES, list);
    dataSyncBus.emit('b2b_businesses', list);
    await this.syncServer('b2b_businesses', target);
    return true;
  }

  async updateB2BDocumentStatus(
    businessId: string,
    docType: B2BDocumentType,
    status: 'verified' | 'rejected' | 'requires_resubmission' | 'under_review' | 'pending',
    metadata?: {
      rejectionReason?: string;
      resubmissionReason?: string;
      reviewedBy?: string;
      reviewedAt?: string;
    }
  ): Promise<boolean> {
    const list = this.getB2BBusinesses();
    const target = list.find((b) => b.id === businessId);
    if (!target) return false;

    const now = new Date().toISOString();
    const map: Record<string, string> = {
      gst_certificate: 'gstCertificate',
      msme_certificate: 'msmeCertificate',
      moa: 'moaDocument',
      aoa: 'aoaDocument',
      coi: 'coiDocument',
    };
    const key = map[docType];

    const actionType =
      status === 'verified'
        ? 'approve'
        : status === 'rejected'
        ? 'reject'
        : status === 'requires_resubmission'
        ? 'request_resubmission'
        : 'replace';

    const docLabels: Record<string, string> = {
      gst_certificate: 'GST Certificate',
      msme_certificate: 'MSME / Udyam Certificate',
      moa: 'MOA — Memorandum of Association',
      aoa: 'AOA — Articles of Association',
      coi: 'COI — Certificate of Incorporation',
    };
    const docLabel = docLabels[docType] || docType;

    // 1. Update or append kycDocuments if array
    if (Array.isArray(target.kycDocuments)) {
      const idx = target.kycDocuments.findIndex(
        (d: any) => d.type === docType || d.documentType === docType
      );
      if (idx >= 0) {
        target.kycDocuments[idx] = {
          ...target.kycDocuments[idx],
          status,
          verificationStatus: status,
          updatedAt: now,
          reviewedAt: metadata?.reviewedAt || now,
          reviewedBy: metadata?.reviewedBy || 'Super Admin',
          rejectionReason: metadata?.rejectionReason,
          resubmissionReason: metadata?.resubmissionReason,
          lastAction: actionType,
          lastActionAt: now,
        };
      } else {
        target.kycDocuments.push({
          id: `kyc_${docType}_${Date.now()}`,
          documentType: docType,
          type: docType,
          name: docLabel,
          originalFilename: `${docType}.pdf`,
          documentUrl: '',
          uploadedAt: now,
          status,
          verificationStatus: status,
          updatedAt: now,
          reviewedAt: metadata?.reviewedAt || now,
          reviewedBy: metadata?.reviewedBy || 'Super Admin',
          rejectionReason: metadata?.rejectionReason,
          resubmissionReason: metadata?.resubmissionReason,
          lastAction: actionType,
          lastActionAt: now,
        } as any);
      }
    }
    // 2. Update or set kycDocuments if object
    if (!target.kycDocuments || typeof target.kycDocuments !== 'object' || !Array.isArray(target.kycDocuments)) {
      if (!target.kycDocuments || typeof target.kycDocuments !== 'object') {
        target.kycDocuments = {};
      }
      if (key) {
        (target.kycDocuments as any)[key] = {
          ...((target.kycDocuments as any)[key] || {
            id: `kyc_${docType}_${Date.now()}`,
            documentType: docType,
            type: docType,
            name: docLabel,
            uploadedAt: now,
          }),
          status,
          verificationStatus: status,
          updatedAt: now,
          reviewedAt: metadata?.reviewedAt || now,
          reviewedBy: metadata?.reviewedBy || 'Super Admin',
          rejectionReason: metadata?.rejectionReason,
          resubmissionReason: metadata?.resubmissionReason,
          lastAction: actionType,
          lastActionAt: now,
        };
      }
    }

    // 3. Update or append documents array
    if (!Array.isArray(target.documents)) {
      target.documents = [];
    }
    const docIdx = target.documents.findIndex(
      (d: any) =>
        d.documentType === docType ||
        (d.name && d.name.toLowerCase().includes(docType.replace('_', ' '))) ||
        (d.type && d.type.toLowerCase().includes(docType.replace('_', ' '))) ||
        (d.name && d.name.toLowerCase().includes(docType.split('_')[0]))
    );
    if (docIdx >= 0) {
      target.documents[docIdx] = {
        ...target.documents[docIdx],
        documentType: docType,
        status,
        updatedAt: now,
        rejectionReason: metadata?.rejectionReason,
        resubmissionReason: metadata?.resubmissionReason,
        reviewedBy: metadata?.reviewedBy || 'Super Admin',
        reviewedAt: metadata?.reviewedAt || now,
      } as any;
    } else {
      target.documents.push({
        name: docLabel,
        documentType: docType,
        type: 'pdf',
        status,
        uploadedAt: now,
        updatedAt: now,
        rejectionReason: metadata?.rejectionReason,
        resubmissionReason: metadata?.resubmissionReason,
        reviewedBy: metadata?.reviewedBy || 'Super Admin',
        reviewedAt: metadata?.reviewedAt || now,
      } as any);
    }

    target.updatedAt = now;

    // Check independent statutory document statuses to update business verificationStatus
    const STATUTORY_TYPES: B2BDocumentType[] = ['gst_certificate', 'msme_certificate', 'moa', 'aoa', 'coi'];
    const statuses = STATUTORY_TYPES.map((t) => {
      if (Array.isArray(target.kycDocuments)) {
        const d = target.kycDocuments.find((item: any) => item.type === t || item.documentType === t);
        return d?.status || 'pending';
      }
      const k = map[t];
      if (target.kycDocuments && typeof target.kycDocuments === 'object' && k && (target.kycDocuments as any)[k]) {
        return (target.kycDocuments as any)[k].status || 'pending';
      }
      const foundInDocs = target.documents?.find((d: any) => d.documentType === t);
      return foundInDocs?.status || 'pending';
    });

    if (statuses.every((s) => s === 'verified')) {
      target.verificationStatus = 'verified';
    } else if (statuses.some((s) => s === 'rejected')) {
      target.verificationStatus = 'rejected';
    } else if (statuses.some((s) => s === 'requires_resubmission')) {
      target.verificationStatus = 'requires_resubmission';
    } else if (statuses.some((s) => s === 'under_review')) {
      target.verificationStatus = 'under_review';
    }

    this.setItem(KEYS.B2B_BUSINESSES, list);
    dataSyncBus.emit('b2b_businesses', list);
    await this.syncServer('b2b_businesses', target);
    await this.syncServerCollection('b2b_businesses', list);
    return true;
  }

  deleteB2BBusiness(id: string): boolean {
    const list = this.getB2BBusinesses();
    const remaining = list.filter((b) => b.id !== id);
    this.setItem(KEYS.B2B_BUSINESSES, remaining);
    this.syncServer('b2b_businesses', null, 'DELETE', id).catch(() => {});
    this.syncServerCollection('b2b_businesses', remaining).catch(() => {});
    dataSyncBus.emit('b2b_businesses', remaining);
    return list.length !== remaining.length;
  }

  deleteMultipleB2BBusinesses(ids: string[]): number {
    if (!ids || ids.length === 0) return 0;
    const idSet = new Set(ids);
    const initial = this.getB2BBusinesses();
    const remaining = initial.filter((b) => !idSet.has(b.id));
    this.setItem(KEYS.B2B_BUSINESSES, remaining);
    this.syncServerCollection('b2b_businesses', remaining).catch(() => {});
    if (isFirebaseConfigured() && db) {
      for (const id of ids) {
        try {
          remove(ref(db, `b2b_businesses/${id}`)).catch(() => {});
        } catch {}
      }
    }
    dataSyncBus.emit('b2b_businesses', remaining);
    return initial.length - remaining.length;
  }

  // --- B2C Orders ---
  getB2COrders(): B2COrder[] {
    const raw = this.getItem<B2COrder[]>(KEYS.B2C_ORDERS, []);
    let modified = false;
    const orders = raw.filter((o) => o.id !== 'b2c_ord_101').map((o) => {
      // Auto-confirm any B2C orders (Zero Admin Approval Required in B2C)
      if (o.orderStatus === 'placed' || !o.orderStatus) {
        modified = true;
        return {
          ...o,
          orderStatus: 'confirmed' as const,
          confirmedAt: o.confirmedAt || o.createdAt || new Date().toISOString(),
          confirmedBy: o.confirmedBy || 'Automated Instant System Confirmation (No Admin Approval Required)',
        };
      }
      return o;
    });
    if (modified) {
      this.setItem(KEYS.B2C_ORDERS, orders);
    }
    return orders;
  }

  getB2COrderById(id: string): B2COrder | undefined {
    return this.getB2COrders().find((o) => o.id === id);
  }

  saveB2COrder(order: B2COrder): void {
    // Automatically confirm B2C order immediately upon creation without admin approval
    if (order.orderStatus === 'placed' || !order.orderStatus) {
      order.orderStatus = 'confirmed';
      order.confirmedAt = order.confirmedAt || new Date().toISOString();
      order.confirmedBy = order.confirmedBy || 'Automated Instant System Confirmation (No Admin Approval Required)';
    }

    const orders = this.getB2COrders();
    if (order.orderStatus === 'delivered' && !order.deliveredAt) {
      order.deliveredAt = new Date().toISOString();
    }
    const existingIndex = orders.findIndex((o) => o.id === order.id);
    if (existingIndex >= 0) {
      orders[existingIndex] = order;
    } else {
      orders.unshift(order);
      // Deduct actual product inventory upon successful order placement (Req 72)
      if (Array.isArray(order.items)) {
        this.decrementProductInventory(order.items.map((it) => ({ productId: it.productId, quantity: it.quantity })));
      }
      // Dispatch real-time Admin Email + Automated WhatsApp alert
      if (typeof window !== 'undefined') {
        const itemsSummary = Array.isArray(order.items)
          ? order.items.map((it) => `${it.quantity}x ${it.productName}`).join(', ')
          : 'B2C Order Items';
        const shippingCity = [order.shippingAddress?.city, order.shippingAddress?.state].filter(Boolean).join(', ');
        orderAlertService
          .notifyOrderPlaced({
            orderId: order.id,
            orderNumber: order.orderNumber || order.id,
            orderType: 'b2c',
            customerName: order.customerName,
            customerEmail: order.customerEmail,
            customerPhone: order.customerPhone,
            totalAmount: Number(order.total || 0),
            itemsSummary,
            paymentId: order.paymentDetails?.transactionId || '',
            shippingCity,
          })
          .catch(() => {});
      }
      if (typeof window !== 'undefined' && order.orderStatus === 'confirmed') {
        shipmozoService
          .pushOrder(order, { orderType: 'b2c' })
          .then((res) => {
            if (res.success && res.shipment?.shipmozoOrderId) {
              const latest = this.getB2COrders();
              const idx = latest.findIndex((o) => o.id === order.id);
              if (idx >= 0) {
                latest[idx].shipmozoOrderId = res.shipment.shipmozoOrderId;
                latest[idx].shipmozoStatus = res.shipment.shipmozoStatus;
                latest[idx].courierPartner = res.shipment.courierPartner || latest[idx].courierPartner;
                latest[idx].trackingNumber = res.shipment.awbNumber || res.shipment.shipmozoOrderId;
                if (res.shipment.awbNumber) latest[idx].shipmozoAwb = res.shipment.awbNumber;
                this.setItem(KEYS.B2C_ORDERS, latest);
                dataSyncBus.emit('b2c_orders', latest);
              }
            }
          })
          .catch(() => {});
      }
    }
    this.setItem(KEYS.B2C_ORDERS, orders);
    this.syncServer('b2c_orders', order)
      .then(() => {
        if (order.paymentStatus === 'paid') {
          this.fetchLiveStorefrontMetrics().catch(() => {});
        }
      })
      .catch(() => {});
    this.syncServerCollection('b2c_orders', orders).catch(() => {});
    dataSyncBus.emit('b2c_orders', orders);
    dataSyncBus.emit('orders_updated');
  }

  async updateB2COrderStatus(id: string, status: B2COrder['orderStatus'], note?: string): Promise<void> {
    const orders = this.getB2COrders();
    const order = orders.find((o) => o.id === id);
    if (order) {
      const prevStatus = order.orderStatus;
      order.orderStatus = status;
      order.updatedAt = new Date().toISOString();
      if (status === 'delivered' && !order.deliveredAt) {
        order.deliveredAt = new Date().toISOString();
      }
      if (!Array.isArray(order.statusTimeline)) {
        order.statusTimeline = [];
      }
      order.statusTimeline.push({
        status: status.replace('_', ' ').toUpperCase(),
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        note: note || `Status updated to ${status.replace('_', ' ').toUpperCase()}`,
      });
      // If order is cancelled/rejected, restore product stock (Req 72)
      if ((status === 'cancelled' || status === 'rejected') && prevStatus !== 'cancelled' && prevStatus !== 'rejected') {
        if (Array.isArray(order.items)) {
          await this.restoreProductInventory(order.items.map((it) => ({ productId: it.productId, quantity: it.quantity })));
        }
      }
      this.setItem(KEYS.B2C_ORDERS, orders);
      await this.syncServer('b2c_orders', order);
      await this.syncServerCollection('b2c_orders', orders);
      this.fetchLiveStorefrontMetrics().catch(() => {});
      if (typeof window !== 'undefined') {
        if (['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery'].includes(status)) {
          shipmozoService
            .pushOrder(order, { orderType: 'b2c', assignCourier: status === 'shipped' })
            .then((res) => {
              if (res.success && res.shipment?.shipmozoOrderId) {
                const curr = this.getB2COrders();
                const idx = curr.findIndex((o) => o.id === order.id);
                if (idx >= 0) {
                  curr[idx].shipmozoOrderId = res.shipment.shipmozoOrderId;
                  curr[idx].shipmozoStatus = res.shipment.shipmozoStatus;
                  curr[idx].courierPartner = res.shipment.courierPartner || curr[idx].courierPartner;
                  curr[idx].trackingNumber = res.shipment.awbNumber || res.shipment.shipmozoOrderId;
                  if (res.shipment.awbNumber) curr[idx].shipmozoAwb = res.shipment.awbNumber;
                  this.setItem(KEYS.B2C_ORDERS, curr);
                  dataSyncBus.emit('b2c_orders', curr);
                }
              }
            })
            .catch(() => {});
        } else if (status === 'cancelled' || status === 'rejected') {
          shipmozoService.cancelOrder(order.shipmozoOrderId || order.orderNumber || order.id).catch(() => {});
        }
      }
      dataSyncBus.emit('b2c_orders', orders);
      dataSyncBus.emit('orders_updated');
    }
  }

  async confirmB2COrder(id: string, adminName: string): Promise<B2COrder | null> {
    const orders = this.getB2COrders();
    const order = orders.find((o) => o.id === id);
    if (!order) return null;

    order.orderStatus = 'confirmed';
    order.confirmedAt = new Date().toISOString();
    order.confirmedBy = adminName;
    if (!Array.isArray(order.statusTimeline)) {
      order.statusTimeline = [];
    }
    order.statusTimeline.push({
      status: 'ORDER CONFIRMED',
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      note: `Order confirmed by ${adminName}. Proceeding to packaging and dispatch.`,
    });
    this.setItem(KEYS.B2C_ORDERS, orders);
    await this.syncServer('b2c_orders', order);
    await this.syncServerCollection('b2c_orders', orders);
    if (typeof window !== 'undefined') {
      const smzRes = await shipmozoService.pushOrder(order, { orderType: 'b2c' }).catch(() => null);
      if (smzRes?.success && smzRes.shipment?.shipmozoOrderId) {
        order.shipmozoOrderId = smzRes.shipment.shipmozoOrderId;
        order.shipmozoStatus = smzRes.shipment.shipmozoStatus;
        order.courierPartner = smzRes.shipment.courierPartner || order.courierPartner;
        order.trackingNumber = smzRes.shipment.awbNumber || smzRes.shipment.shipmozoOrderId;
        this.setItem(KEYS.B2C_ORDERS, orders);
      }
    }
    dataSyncBus.emit('b2c_orders', orders);
    dataSyncBus.emit('orders_updated');
    return order;
  }

  async rejectB2COrder(id: string, adminName: string, reason?: string): Promise<B2COrder | null> {
    const orders = this.getB2COrders();
    const order = orders.find((o) => o.id === id);
    if (!order) return null;

    const prevStatus = order.orderStatus;
    order.orderStatus = 'rejected';
    order.rejectionReason = reason || 'Order rejected during admin verification';
    order.rejectedAt = new Date().toISOString();
    order.rejectedBy = adminName;
    if (!Array.isArray(order.statusTimeline)) {
      order.statusTimeline = [];
    }
    order.statusTimeline.push({
      status: 'ORDER REJECTED',
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      note: `Order rejected by ${adminName}. Reason: ${reason || 'Not specified'}`,
    });
    // Restore inventory if previously not cancelled/rejected
    if (prevStatus !== 'cancelled' && prevStatus !== 'rejected' && Array.isArray(order.items)) {
      await this.restoreProductInventory(order.items.map((it) => ({ productId: it.productId, quantity: it.quantity })));
    }
    this.setItem(KEYS.B2C_ORDERS, orders);
    await this.syncServer('b2c_orders', order);
    await this.syncServerCollection('b2c_orders', orders);
    if (typeof window !== 'undefined') {
      shipmozoService.cancelOrder(order.shipmozoOrderId || order.orderNumber || order.id).catch(() => {});
    }
    dataSyncBus.emit('b2c_orders', orders);
    dataSyncBus.emit('orders_updated');
    return order;
  }

  deleteB2COrder(id: string): boolean {
    const orders = this.getB2COrders();
    const remaining = orders.filter((o) => o.id !== id);
    this.setItem(KEYS.B2C_ORDERS, remaining);
    this.syncServer('b2c_orders', null, 'DELETE', id).catch(() => {});
    this.syncServerCollection('b2c_orders', remaining).catch(() => {});
    dataSyncBus.emit('b2c_orders', remaining);
    dataSyncBus.emit('orders_updated');
    return orders.length !== remaining.length;
  }

  deleteMultipleB2COrders(ids: string[]): number {
    if (!ids || ids.length === 0) return 0;
    const idSet = new Set(ids);
    const initial = this.getB2COrders();
    const remaining = initial.filter((o) => !idSet.has(o.id));
    this.setItem(KEYS.B2C_ORDERS, remaining);
    this.syncServerCollection('b2c_orders', remaining).catch(() => {});
    if (isFirebaseConfigured() && db) {
      for (const id of ids) {
        try {
          remove(ref(db, `b2c_orders/${id}`)).catch(() => {});
        } catch {}
      }
    }
    dataSyncBus.emit('b2c_orders', remaining);
    dataSyncBus.emit('orders_updated');
    return initial.length - remaining.length;
  }

  // --- B2B Orders ---
  getB2BOrders(): B2BOrder[] {
    const raw = this.getItem<B2BOrder[]>(KEYS.B2B_ORDERS, []);
    return raw.filter((o) => o.id !== 'b2b_ord_01');
  }

  getB2BOrderById(id: string): B2BOrder | undefined {
    return this.getB2BOrders().find((o) => o.id === id);
  }

  saveB2BOrder(order: B2BOrder): void {
    const orders = this.getB2BOrders();
    if ((order.orderStatus === 'delivered' || order.status === 'delivered') && !order.deliveredAt) {
      order.deliveredAt = new Date().toISOString();
    }
    const existingIndex = orders.findIndex((o) => o.id === order.id);
    if (existingIndex >= 0) {
      orders[existingIndex] = order;
    } else {
      orders.unshift(order);
      // Deduct actual product inventory upon successful B2B order placement (Req 72)
      if (Array.isArray(order.items)) {
        this.decrementProductInventory(order.items.map((it) => ({ productId: it.productId, quantity: it.quantity })));
      }
      // Dispatch real-time Admin Email + Automated WhatsApp alert
      if (typeof window !== 'undefined') {
        const itemsSummary = Array.isArray(order.items)
          ? order.items.map((it) => `${it.quantity}x ${it.productName}`).join(', ')
          : 'B2B Wholesale Order Items';
        const shippingCity = [order.shippingAddress?.city, order.shippingAddress?.state].filter(Boolean).join(', ');
        orderAlertService
          .notifyOrderPlaced({
            orderId: order.id,
            orderNumber: order.orderNumber || order.id,
            orderType: 'b2b',
            customerName: order.businessName || order.billingAddress?.fullName || 'B2B Client',
            customerEmail: (order as any).customerEmail || '',
            customerPhone: order.billingAddress?.phone || order.shippingAddress?.phone || '',
            totalAmount: Number(order.grandTotal || 0),
            itemsSummary,
            paymentId: (order as any).paymentDetails?.transactionId || '',
            shippingCity,
          })
          .catch(() => {});
      }
      if (typeof window !== 'undefined' && order.orderStatus === 'confirmed') {
        shipmozoService
          .pushOrder(order, { orderType: 'b2b' })
          .then((res) => {
            if (res.success && res.shipment?.shipmozoOrderId) {
              const latest = this.getB2BOrders();
              const idx = latest.findIndex((o) => o.id === order.id);
              if (idx >= 0) {
                latest[idx].shipmozoOrderId = res.shipment.shipmozoOrderId;
                latest[idx].shipmozoStatus = res.shipment.shipmozoStatus;
                latest[idx].courierPartner = res.shipment.courierPartner || latest[idx].courierPartner;
                latest[idx].trackingNumber = res.shipment.awbNumber || res.shipment.shipmozoOrderId;
                if (res.shipment.awbNumber) latest[idx].shipmozoAwb = res.shipment.awbNumber;
                this.setItem(KEYS.B2B_ORDERS, latest);
                dataSyncBus.emit('b2b_orders', latest);
              }
            }
          })
          .catch(() => {});
      }
    }
    this.setItem(KEYS.B2B_ORDERS, orders);
    this.syncServer('b2b_orders', order)
      .then(() => {
        if (order.paymentStatus === 'paid') {
          this.fetchLiveStorefrontMetrics().catch(() => {});
        }
      })
      .catch(() => {});
    this.syncServerCollection('b2b_orders', orders).catch(() => {});
    dataSyncBus.emit('b2b_orders', orders);
    dataSyncBus.emit('orders_updated');
  }

  async updateB2BOrderStatus(id: string, status: B2BOrder['orderStatus'], note?: string): Promise<void> {
    const orders = this.getB2BOrders();
    const order = orders.find((o) => o.id === id);
    if (order) {
      const prevStatus = order.orderStatus;
      order.orderStatus = status;
      order.updatedAt = new Date().toISOString();
      if (status === 'delivered' && !order.deliveredAt) {
        order.deliveredAt = new Date().toISOString();
      }
      if (!Array.isArray(order.statusTimeline)) {
        order.statusTimeline = [];
      }
      order.statusTimeline.push({
        status: status.replace('_', ' ').toUpperCase(),
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        note: note || `Status updated to ${status.replace('_', ' ').toUpperCase()}`,
      });
      // If B2B order is cancelled/rejected, restore product stock (Req 72)
      if ((status === 'cancelled' || status === 'rejected') && prevStatus !== 'cancelled' && prevStatus !== 'rejected') {
        if (Array.isArray(order.items)) {
          await this.restoreProductInventory(order.items.map((it) => ({ productId: it.productId, quantity: it.quantity })));
        }
      }
      this.setItem(KEYS.B2B_ORDERS, orders);
      await this.syncServer('b2b_orders', order);
      await this.syncServerCollection('b2b_orders', orders);
      this.fetchLiveStorefrontMetrics().catch(() => {});
      if (typeof window !== 'undefined') {
        if (['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery'].includes(status)) {
          shipmozoService
            .pushOrder(order, { orderType: 'b2b', assignCourier: status === 'shipped' })
            .then((res) => {
              if (res.success && res.shipment?.shipmozoOrderId) {
                const curr = this.getB2BOrders();
                const idx = curr.findIndex((o) => o.id === order.id);
                if (idx >= 0) {
                  curr[idx].shipmozoOrderId = res.shipment.shipmozoOrderId;
                  curr[idx].shipmozoStatus = res.shipment.shipmozoStatus;
                  curr[idx].courierPartner = res.shipment.courierPartner || curr[idx].courierPartner;
                  curr[idx].trackingNumber = res.shipment.awbNumber || res.shipment.shipmozoOrderId;
                  if (res.shipment.awbNumber) curr[idx].shipmozoAwb = res.shipment.awbNumber;
                  this.setItem(KEYS.B2B_ORDERS, curr);
                  dataSyncBus.emit('b2b_orders', curr);
                }
              }
            })
            .catch(() => {});
        } else if (status === 'cancelled' || status === 'rejected') {
          shipmozoService.cancelOrder(order.shipmozoOrderId || order.orderNumber || order.id).catch(() => {});
        }
      }
      dataSyncBus.emit('b2b_orders', orders);
      dataSyncBus.emit('orders_updated');
    }
  }

  async confirmB2BOrder(id: string, adminName: string): Promise<B2BOrder | null> {
    const orders = this.getB2BOrders();
    const order = orders.find((o) => o.id === id);
    if (!order) return null;

    order.orderStatus = 'confirmed';
    order.confirmedAt = new Date().toISOString();
    order.confirmedBy = adminName;
    if (!Array.isArray(order.statusTimeline)) {
      order.statusTimeline = [];
    }
    order.statusTimeline.push({
      status: 'ORDER CONFIRMED',
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      note: `B2B purchase order verified and confirmed by ${adminName}. Proceeding to wholesale allocation.`,
    });
    this.setItem(KEYS.B2B_ORDERS, orders);
    await this.syncServer('b2b_orders', order);
    await this.syncServerCollection('b2b_orders', orders);
    if (typeof window !== 'undefined') {
      const smzRes = await shipmozoService.pushOrder(order, { orderType: 'b2b' }).catch(() => null);
      if (smzRes?.success && smzRes.shipment?.shipmozoOrderId) {
        order.shipmozoOrderId = smzRes.shipment.shipmozoOrderId;
        order.shipmozoStatus = smzRes.shipment.shipmozoStatus;
        order.courierPartner = smzRes.shipment.courierPartner || order.courierPartner;
        order.trackingNumber = smzRes.shipment.awbNumber || smzRes.shipment.shipmozoOrderId;
        this.setItem(KEYS.B2B_ORDERS, orders);
      }
    }
    dataSyncBus.emit('b2b_orders', orders);
    dataSyncBus.emit('orders_updated');
    return order;
  }

  async rejectB2BOrder(id: string, adminName: string, reason?: string): Promise<B2BOrder | null> {
    const orders = this.getB2BOrders();
    const order = orders.find((o) => o.id === id);
    if (!order) return null;

    const prevStatus = order.orderStatus;
    order.orderStatus = 'rejected';
    order.rejectionReason = reason || 'PO rejected by administration';
    order.rejectedAt = new Date().toISOString();
    order.rejectedBy = adminName;
    if (!Array.isArray(order.statusTimeline)) {
      order.statusTimeline = [];
    }
    order.statusTimeline.push({
      status: 'ORDER REJECTED',
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      note: `B2B Order rejected by ${adminName}. Reason: ${reason || 'Not specified'}`,
    });

    // Restore product stock upon rejection (Req 72)
    if (prevStatus !== 'rejected' && prevStatus !== 'cancelled' && Array.isArray(order.items)) {
      await this.restoreProductInventory(order.items.map((it) => ({ productId: it.productId, quantity: it.quantity })));
    }

    this.setItem(KEYS.B2B_ORDERS, orders);
    await this.syncServer('b2b_orders', order);
    await this.syncServerCollection('b2b_orders', orders);
    if (typeof window !== 'undefined') {
      shipmozoService.cancelOrder(order.shipmozoOrderId || order.orderNumber || order.id).catch(() => {});
    }
    dataSyncBus.emit('b2b_orders', orders);
    dataSyncBus.emit('orders_updated');
    return order;
  }

  deleteB2BOrder(id: string): boolean {
    const orders = this.getB2BOrders();
    const remaining = orders.filter((o) => o.id !== id);
    this.setItem(KEYS.B2B_ORDERS, remaining);
    this.syncServer('b2b_orders', null, 'DELETE', id).catch(() => {});
    this.syncServerCollection('b2b_orders', remaining).catch(() => {});
    dataSyncBus.emit('b2b_orders', remaining);
    dataSyncBus.emit('orders_updated');
    return orders.length !== remaining.length;
  }

  deleteMultipleB2BOrders(ids: string[]): number {
    if (!ids || ids.length === 0) return 0;
    const idSet = new Set(ids);
    const initial = this.getB2BOrders();
    const remaining = initial.filter((o) => !idSet.has(o.id));
    this.setItem(KEYS.B2B_ORDERS, remaining);
    this.syncServerCollection('b2b_orders', remaining).catch(() => {});
    if (isFirebaseConfigured() && db) {
      for (const id of ids) {
        try {
          remove(ref(db, `b2b_orders/${id}`)).catch(() => {});
        } catch {}
      }
    }
    dataSyncBus.emit('b2b_orders', remaining);
    dataSyncBus.emit('orders_updated');
    return initial.length - remaining.length;
  }

  // --- ONDC Network Orders (Beckn Protocol & B2B Network Orders) ---
  getOndcOrders(): any[] {
    return this.getItem<any[]>(KEYS.ONDC_ORDERS, []);
  }

  getOndcOrderById(id: string): any | undefined {
    return this.getOndcOrders().find((o) => o.id === id);
  }

  saveOndcOrder(order: any): void {
    const orders = this.getOndcOrders();
    const existingIndex = orders.findIndex((o) => o.id === order.id);
    if (existingIndex >= 0) {
      orders[existingIndex] = order;
    } else {
      orders.unshift(order);
    }
    this.setItem(KEYS.ONDC_ORDERS, orders);
    this.syncServer('ondc_orders', order).catch(() => {});
    this.syncServerCollection('ondc_orders', orders).catch(() => {});
    // Also sync to backend ondc-gateway
    fetch('/api/admin/ondc/orders/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order)
    }).catch(() => null);
    dataSyncBus.emit('ondc_orders', orders);
    dataSyncBus.emit('orders_updated');
  }

  async updateOndcOrderStatus(
    id: string,
    status: string,
    note?: string,
    tracking?: { trackingNumber?: string; courierPartner?: string }
  ): Promise<void> {
    const orders = this.getOndcOrders();
    const order = orders.find((o) => o.id === id);
    if (order) {
      order.orderStatus = status;
      if (tracking?.trackingNumber) order.trackingNumber = tracking.trackingNumber;
      if (tracking?.courierPartner) order.courierPartner = tracking.courierPartner;
      if (!Array.isArray(order.statusTimeline)) {
        order.statusTimeline = [];
      }
      order.statusTimeline.push({
        status: status.replace('_', ' ').toUpperCase(),
        timestamp: new Date().toISOString(),
        note: note || `Status updated to ${status.replace('_', ' ').toUpperCase()}`,
      });
      order.updatedAt = new Date().toISOString();
      this.setItem(KEYS.ONDC_ORDERS, orders);
      await this.syncServer('ondc_orders', order);
      await this.syncServerCollection('ondc_orders', orders);
      await fetch('/api/admin/ondc/orders/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(order)
      }).catch(() => null);
      dataSyncBus.emit('ondc_orders', orders);
      dataSyncBus.emit('orders_updated');
    }
  }

  deleteOndcOrder(id: string): boolean {
    const orders = this.getOndcOrders();
    const remaining = orders.filter((o) => o.id !== id);
    this.setItem(KEYS.ONDC_ORDERS, remaining);
    this.syncServer('ondc_orders', null, 'DELETE', id).catch(() => {});
    this.syncServerCollection('ondc_orders', remaining).catch(() => {});
    fetch(`/api/admin/ondc/orders/delete?id=${encodeURIComponent(id)}`, { method: 'POST' }).catch(() => null);
    dataSyncBus.emit('ondc_orders', remaining);
    dataSyncBus.emit('orders_updated');
    return orders.length !== remaining.length;
  }

  deleteMultipleOndcOrders(ids: string[]): number {
    if (!ids || ids.length === 0) return 0;
    const idSet = new Set(ids);
    const initial = this.getOndcOrders();
    const remaining = initial.filter((o) => !idSet.has(o.id));
    this.setItem(KEYS.ONDC_ORDERS, remaining);
    this.syncServerCollection('ondc_orders', remaining).catch(() => {});
    if (isFirebaseConfigured() && db) {
      for (const id of ids) {
        try {
          remove(ref(db, `ondc_orders/${id}`)).catch(() => {});
        } catch {}
      }
    }
    ids.forEach((id) => {
      this.syncServer('ondc_orders', null, 'DELETE', id).catch(() => {});
      fetch(`/api/admin/ondc/orders/delete?id=${encodeURIComponent(id)}`, { method: 'POST' }).catch(() => null);
    });
    dataSyncBus.emit('ondc_orders', remaining);
    dataSyncBus.emit('orders_updated');
    return initial.length - remaining.length;
  }

  // --- Cancellation Requests (Dual-tier B2B & B2C Order Cancellation Workflow) ---
  getCancellationRequests(): CancellationRequest[] {
    return this.getItem<CancellationRequest[]>(KEYS.CANCELLATION_REQUESTS, []);
  }

  getCancellationRequestById(id: string): CancellationRequest | undefined {
    return this.getCancellationRequests().find((r) => r.id === id);
  }

  getCancellationRequestByOrderId(orderId: string): CancellationRequest | undefined {
    return this.getCancellationRequests().find((r) => r.orderId === orderId);
  }

  saveCancellationRequest(req: CancellationRequest): void {
    const requests = this.getCancellationRequests();
    const idx = requests.findIndex((r) => r.id === req.id);
    if (idx >= 0) {
      requests[idx] = req;
    } else {
      requests.unshift(req);
    }
    this.setItem(KEYS.CANCELLATION_REQUESTS, requests);
    this.syncServer('cancellation_requests', req);
    dataSyncBus.emit('cancellation_requests', requests);
    dataSyncBus.emit('cancellation_requests_updated', requests);
  }

  submitCancellationRequest(params: {
    orderId: string;
    orderType: 'b2c' | 'b2b';
    reasonCode: string;
    reasonText: string;
    explanation?: string;
    customer: { id: string; name: string; email: string; phone?: string };
  }): { success: boolean; message: string; request?: CancellationRequest } {
    const { orderId, orderType, reasonCode, reasonText, explanation, customer } = params;

    // Validate reason
    if (!reasonCode || !reasonText || reasonText.trim().length === 0) {
      return { success: false, message: 'Please provide a cancellation reason before submitting your cancellation request.' };
    }
    if (reasonCode === 'other' && (!explanation || explanation.trim().length < 5)) {
      return { success: false, message: 'Please provide a written explanation for your cancellation reason.' };
    }

    // Lookup order
    const b2cOrder = orderType === 'b2c' ? this.getB2COrderById(orderId) : undefined;
    const b2bOrder = orderType === 'b2b' ? this.getB2BOrderById(orderId) : undefined;
    const order = b2cOrder || b2bOrder;

    if (!order) {
      return { success: false, message: 'Order not found.' };
    }

    // 6-hour window check
    const orderTime = new Date(order.createdAt).getTime();
    const now = Date.now();
    const elapsedHours = (now - orderTime) / (1000 * 60 * 60);
    if (elapsedHours > 6) {
      return {
        success: false,
        message: 'The 6-hour cancellation window has expired. Orders placed more than 6 hours ago cannot be cancelled through the self-service flow. Please contact customer support.',
      };
    }

    // Shipping status check
    const currentStatus = (order.orderStatus || '').toLowerCase();
    if (['shipped', 'delivered', 'out_for_delivery', 'dispatched'].includes(currentStatus)) {
      return {
        success: false,
        message: 'This order has already been shipped. In accordance with platform policy, shipped orders cannot be cancelled.',
      };
    }
    if (['cancelled', 'rejected'].includes(currentStatus)) {
      return { success: false, message: 'This order has already been cancelled or rejected.' };
    }

    // Existing request check
    const existing = this.getCancellationRequestByOrderId(order.id);
    if (existing && existing.status !== 'rejected') {
      return {
        success: false,
        message: `A cancellation request for this order is already ${existing.status.replace(/_/g, ' ')}.`,
      };
    }

    const orderNumber = order.orderNumber || order.id;
    const orderTotal = 'grandTotal' in order ? (order as any).grandTotal : ('total' in order ? (order as any).total : 0);

    const newRequest: CancellationRequest = {
      id: `canc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      orderId: order.id,
      orderNumber,
      orderType,
      customerId: customer.id,
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      orderCreatedAt: order.createdAt,
      orderTotal,
      orderStatus: order.orderStatus,
      cancellationReasonCode: reasonCode,
      cancellationReason: reasonText,
      additionalExplanation: explanation?.trim() || undefined,
      requestedAt: new Date().toISOString(),
      status: 'pending_admin_approval',
    };

    this.saveCancellationRequest(newRequest);

    // Update order status timeline
    if (!Array.isArray(order.statusTimeline)) {
      order.statusTimeline = [];
    }
    order.statusTimeline.push({
      status: 'CANCELLATION REQUESTED',
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      note: `Cancellation requested by customer. Reason: ${reasonText}${explanation ? ` (${explanation})` : ''}. Pending Admin and Super Admin approval.`,
    });

    if (orderType === 'b2c' && b2cOrder) {
      this.setItem(KEYS.B2C_ORDERS, this.getB2COrders().map(o => o.id === order.id ? b2cOrder : o));
      this.syncServer('b2c_orders', b2cOrder);
      dataSyncBus.emit('b2c_orders', this.getB2COrders());
    } else if (orderType === 'b2b' && b2bOrder) {
      this.setItem(KEYS.B2B_ORDERS, this.getB2BOrders().map(o => o.id === order.id ? b2bOrder : o));
      this.syncServer('b2b_orders', b2bOrder);
      dataSyncBus.emit('b2b_orders', this.getB2BOrders());
    }
    dataSyncBus.emit('orders_updated');

    return {
      success: true,
      message: 'Cancellation request submitted successfully. Pending Admin approval.',
      request: newRequest,
    };
  }

  async approveCancellationByAdmin(
    requestId: string,
    adminUser: { username: string; role?: string; name?: string }
  ): Promise<{ success: boolean; message: string }> {
    const request = this.getCancellationRequestById(requestId);
    if (!request) return { success: false, message: 'Cancellation request not found.' };

    if (request.status !== 'pending_admin_approval') {
      return { success: false, message: `Cannot approve request in status: ${request.status}` };
    }

    // Revalidate 6-hour limit and shipping status from the authoritative order
    const order = request.orderType === 'b2c'
      ? this.getB2COrderById(request.orderId)
      : this.getB2BOrderById(request.orderId);

    if (!order) return { success: false, message: 'Associated order not found.' };

    const orderTime = new Date(order.createdAt).getTime();
    const elapsedHours = (Date.now() - orderTime) / (1000 * 60 * 60);
    if (elapsedHours > 6) {
      request.status = 'ineligible';
      this.saveCancellationRequest(request);
      return { success: false, message: 'Cancellation ineligible: 6-hour window has expired.' };
    }

    const currentStatus = (order.orderStatus || '').toLowerCase();
    if (['shipped', 'delivered', 'out_for_delivery', 'dispatched'].includes(currentStatus)) {
      request.status = 'ineligible';
      this.saveCancellationRequest(request);
      return { success: false, message: 'Cancellation ineligible: Order has already been shipped.' };
    }

    request.adminApproval = {
      approvedBy: adminUser.name || adminUser.username,
      approvedAt: new Date().toISOString(),
      action: 'approved',
    };
    request.status = 'pending_super_admin_approval';
    this.saveCancellationRequest(request);

    // Update order status timeline
    if (!Array.isArray(order.statusTimeline)) {
      order.statusTimeline = [];
    }
    order.statusTimeline.push({
      status: 'CANCELLATION APPROVED BY ADMIN',
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      note: `Admin approval recorded by ${adminUser.name || adminUser.username}. Awaiting required Super Admin final approval.`,
    });

    if (request.orderType === 'b2c') {
      this.setItem(KEYS.B2C_ORDERS, this.getB2COrders().map(o => o.id === order.id ? (order as B2COrder) : o));
      await this.syncServer('b2c_orders', order);
      dataSyncBus.emit('b2c_orders', this.getB2COrders());
    } else {
      this.setItem(KEYS.B2B_ORDERS, this.getB2BOrders().map(o => o.id === order.id ? (order as B2BOrder) : o));
      await this.syncServer('b2b_orders', order);
      dataSyncBus.emit('b2b_orders', this.getB2BOrders());
    }
    dataSyncBus.emit('orders_updated');

    return { success: true, message: 'Admin approval recorded. Request is now pending Super Admin approval.' };
  }

  async approveCancellationBySuperAdmin(
    requestId: string,
    superAdminUser: { username: string; role?: string; name?: string }
  ): Promise<{ success: boolean; message: string }> {
    const request = this.getCancellationRequestById(requestId);
    if (!request) return { success: false, message: 'Cancellation request not found.' };

    if (request.status !== 'pending_super_admin_approval') {
      return {
        success: false,
        message: `Super Admin approval requires prior Admin approval. Current status: ${request.status}`,
      };
    }

    // Revalidate 6-hour limit and shipping status from authoritative order
    const order = request.orderType === 'b2c'
      ? this.getB2COrderById(request.orderId)
      : this.getB2BOrderById(request.orderId);

    if (!order) return { success: false, message: 'Associated order not found.' };

    const orderTime = new Date(order.createdAt).getTime();
    const elapsedHours = (Date.now() - orderTime) / (1000 * 60 * 60);
    if (elapsedHours > 6) {
      request.status = 'ineligible';
      this.saveCancellationRequest(request);
      return { success: false, message: 'Cancellation ineligible: 6-hour window has expired.' };
    }

    const currentStatus = (order.orderStatus || '').toLowerCase();
    if (['shipped', 'delivered', 'out_for_delivery', 'dispatched'].includes(currentStatus)) {
      request.status = 'ineligible';
      this.saveCancellationRequest(request);
      return { success: false, message: 'Cancellation ineligible: Order has already been shipped.' };
    }

    // Record Super Admin approval
    request.superAdminApproval = {
      approvedBy: superAdminUser.name || superAdminUser.username,
      approvedAt: new Date().toISOString(),
      action: 'approved',
    };
    request.status = 'approved';
    request.processedAt = new Date().toISOString();
    request.refundStatus = 'pending';
    this.saveCancellationRequest(request);

    // Execute actual order cancellation and inventory restoration
    const prevStatus = order.orderStatus;
    order.orderStatus = 'cancelled';
    if (!Array.isArray(order.statusTimeline)) {
      order.statusTimeline = [];
    }
    order.statusTimeline.push({
      status: 'CANCELLATION APPROVED & PROCESSED',
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      note: `Dual-tier cancellation approved by Admin (${request.adminApproval?.approvedBy}) and Super Admin (${superAdminUser.name || superAdminUser.username}). Stock restored.`,
    });

    if (prevStatus !== 'cancelled' && prevStatus !== 'rejected' && Array.isArray(order.items)) {
      await this.restoreProductInventory(order.items.map((it: any) => ({ productId: it.productId, quantity: it.quantity })));
    }

    if (request.orderType === 'b2c') {
      this.setItem(KEYS.B2C_ORDERS, this.getB2COrders().map(o => o.id === order.id ? (order as B2COrder) : o));
      await this.syncServer('b2c_orders', order);
      dataSyncBus.emit('b2c_orders', this.getB2COrders());
    } else {
      this.setItem(KEYS.B2B_ORDERS, this.getB2BOrders().map(o => o.id === order.id ? (order as B2BOrder) : o));
      await this.syncServer('b2b_orders', order);
      dataSyncBus.emit('b2b_orders', this.getB2BOrders());
    }
    dataSyncBus.emit('orders_updated');

    return {
      success: true,
      message: 'Cancellation dual-approval completed. Order cancelled and inventory restored.',
    };
  }

  async rejectCancellation(
    requestId: string,
    approver: { username: string; role?: string; name?: string },
    rejectionReason: string
  ): Promise<{ success: boolean; message: string }> {
    const request = this.getCancellationRequestById(requestId);
    if (!request) return { success: false, message: 'Cancellation request not found.' };

    if (!rejectionReason || rejectionReason.trim().length < 3) {
      return { success: false, message: 'Please provide a valid rejection reason.' };
    }

    const wasPendingAdmin = request.status === 'pending_admin_approval';
    request.status = 'rejected';
    request.rejectionReason = rejectionReason.trim();

    const approvalRecord = {
      approvedBy: approver.name || approver.username,
      approvedAt: new Date().toISOString(),
      action: 'rejected' as const,
      rejectionReason: rejectionReason.trim(),
    };

    if (wasPendingAdmin) {
      request.adminApproval = approvalRecord;
    } else {
      request.superAdminApproval = approvalRecord;
    }
    this.saveCancellationRequest(request);

    // Update order status timeline
    const order = request.orderType === 'b2c'
      ? this.getB2COrderById(request.orderId)
      : this.getB2BOrderById(request.orderId);

    if (order) {
      if (!Array.isArray(order.statusTimeline)) {
        order.statusTimeline = [];
      }
      order.statusTimeline.push({
        status: 'CANCELLATION REQUEST REJECTED',
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        note: `Cancellation rejected by ${approver.name || approver.username}. Reason: ${rejectionReason.trim()}`,
      });

      if (request.orderType === 'b2c') {
        this.setItem(KEYS.B2C_ORDERS, this.getB2COrders().map(o => o.id === order.id ? (order as B2COrder) : o));
        await this.syncServer('b2c_orders', order);
        dataSyncBus.emit('b2c_orders', this.getB2COrders());
      } else {
        this.setItem(KEYS.B2B_ORDERS, this.getB2BOrders().map(o => o.id === order.id ? (order as B2BOrder) : o));
        await this.syncServer('b2b_orders', order);
        dataSyncBus.emit('b2b_orders', this.getB2BOrders());
      }
      dataSyncBus.emit('orders_updated');
    }

    return { success: true, message: 'Cancellation request rejected.' };
  }

  recordB2BOfflinePayment(
    orderId: string,
    paymentData: {
      amount: number;
      paymentDate: string;
      paymentMode: 'razorpay' | 'bank_transfer' | 'neft' | 'rtgs' | 'imps' | 'cheque' | 'other' | string;
      transactionReference?: string;
      transactionRef?: string;
      chequeNumber?: string;
      bankName?: string;
      notes?: string;
      newPaymentStatus?: 'paid' | 'partially_paid' | 'payment_due' | 'failed' | 'refunded';
    },
    adminName: string
  ): B2BOrder | null {
    const orders = this.getB2BOrders();
    const order = orders.find((o) => o.id === orderId);
    if (!order) return null;

    const currentPaid = Number(order.amountPaid || (order.paymentStatus === 'paid' ? order.grandTotal : 0));
    const newAmountPaid = Math.min(order.grandTotal, currentPaid + Number(paymentData.amount));
    const newAmountDue = Math.max(0, order.grandTotal - newAmountPaid);

    let status = paymentData.newPaymentStatus;
    if (!status) {
      if (newAmountDue <= 0) {
        status = 'paid';
      } else if (newAmountPaid > 0) {
        status = 'partially_paid';
      } else {
        status = 'payment_due';
      }
    }

    const newRecord: B2BPaymentRecord = {
      id: `pay_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      amount: Number(paymentData.amount),
      paymentDate: paymentData.paymentDate || new Date().toISOString().slice(0, 10),
      paymentMode: paymentData.paymentMode,
      transactionReference: paymentData.transactionReference || paymentData.transactionRef,
      transactionRef: paymentData.transactionRef || paymentData.transactionReference,
      chequeNumber: paymentData.chequeNumber,
      bankName: paymentData.bankName,
      notes: paymentData.notes,
      recordedBy: adminName,
      recordedAt: new Date().toISOString(),
    };

    order.paymentStatus = status;
    order.paymentMode = paymentData.paymentMode;
    order.amountPaid = newAmountPaid;
    order.amountDue = newAmountDue;
    order.paymentRecords = [...(order.paymentRecords || []), newRecord];
    order.statusTimeline.push({
      status: `OFFLINE PAYMENT RECORDED (${paymentData.paymentMode.replace('_', ' ').toUpperCase()})`,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      note: `Recorded payment of ₹${Number(paymentData.amount).toLocaleString('en-IN')} via ${paymentData.paymentMode.replace('_', ' ').toUpperCase()}. Total Settled: ₹${newAmountPaid.toLocaleString('en-IN')}, Remaining Due: ₹${newAmountDue.toLocaleString('en-IN')}. Admin: ${adminName}.`,
    });

    this.setItem(KEYS.B2B_ORDERS, orders);
    return order;
  }

  createManualB2BOrder(
    orderData: {
      source: 'web' | 'phone' | 'whatsapp' | 'email' | 'sales_rep' | 'direct_offline' | 'other';
      businessId?: string;
      businessName: string;
      contactPerson: string;
      email: string;
      mobile: string;
      gstin?: string;
      billingAddress: B2CAddress;
      shippingAddress: B2CAddress;
      items: {
        productId?: string;
        productName: string;
        sku?: string;
        hsn?: string;
        image?: string;
        quantity: number;
        unitPrice: number;
        discountPercent?: number;
        gstRate?: number;
      }[];
      shippingFee?: number;
      paymentTerms?: string;
      paymentMode?: string;
      paymentStatus: 'paid' | 'partially_paid' | 'payment_due';
      upfrontAmountPaid?: number;
      transactionReference?: string;
      bankName?: string;
      internalRemarks?: string;
      orderStatus?: 'placed' | 'confirmed';
    },
    adminName: string
  ): B2BOrder {
    // 1. Check or auto-register B2BBusiness
    let business = orderData.businessId ? this.getB2BBusinessById(orderData.businessId) : undefined;
    if (!business) {
      business = this.getB2BBusinessByIdentifier(orderData.email) || this.getB2BBusinessByIdentifier(orderData.mobile);
    }
    if (!business) {
      const newBizId = `biz_man_${Date.now()}`;
      const defaultAddr: B2CAddress = {
        id: `addr_${Date.now()}`,
        fullName: orderData.contactPerson,
        phone: orderData.mobile,
        street: 'Commercial Facility',
        city: 'Noida',
        state: 'Uttar Pradesh',
        pincode: '201306',
        addressType: 'work',
      };
      const newBiz: B2BBusiness = {
        id: newBizId,
        companyName: orderData.businessName,
        legalName: orderData.businessName,
        contactPerson: orderData.contactPerson,
        businessEmail: orderData.email || `contact@${orderData.businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`,
        mobile: orderData.mobile,
        gstin: orderData.gstin || '',
        pan: orderData.gstin && orderData.gstin.length >= 12 ? orderData.gstin.slice(2, 12) : '',
        businessType: 'Corporate Office',
        status: 'approved',
        billingAddress: defaultAddr,
        shippingAddress: defaultAddr,
        documents: [],
        creditLimit: 500000,
        paymentTerms: orderData.paymentTerms === 'Net 15' ? 'Net 15' : orderData.paymentTerms === 'Net 30' ? 'Net 30' : 'Prepaid',
        accountManager: {
          name: 'Direct Sales Desk',
          email: 'sales@kognitiminds.com',
          phone: '+91 99316 48595',
          designation: 'Senior Account Officer',
        },
        registeredAt: new Date().toISOString(),
        approvedAt: new Date().toISOString(),
      };
      this.saveB2BBusiness(newBiz);
      business = newBiz;
    }

    const orderNumber = `KM-B2B-${Math.floor(100000 + Math.random() * 900000)}`;
    const poNumber = `PO-MAN-${orderData.source.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const items: B2BOrderItemSummary[] = orderData.items.map((it, idx) => {
      const discount = it.discountPercent || 0;
      const effUnitPrice = Math.round(it.unitPrice * (1 - discount / 100));
      const lineTaxable = effUnitPrice * it.quantity;
      return {
        productId: it.productId || `prod_man_${idx}`,
        productName: it.productName,
        sku: it.sku || `SKU-MAN-${idx + 1}`,
        image: it.image || 'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=600&q=80',
        quantity: it.quantity,
        wholesalePrice: it.unitPrice,
        tierDiscountPercent: discount,
        effectiveUnitPrice: effUnitPrice,
        hsn: it.hsn || '8471',
        gstRate: it.gstRate || 18,
        total: lineTaxable,
      };
    });

    const subtotal = items.reduce((s, i) => s + (i.wholesalePrice * i.quantity), 0);
    const taxableAmount = items.reduce((s, i) => s + i.total, 0);
    const bulkDiscountTotal = Math.max(0, subtotal - taxableAmount);
    const totalGst = Math.round(taxableAmount * 0.18 * 100) / 100;
    const cgst = Math.round((totalGst / 2) * 100) / 100;
    const sgst = Math.round((totalGst / 2) * 100) / 100;
    const shippingFee = Number(orderData.shippingFee) || 0;
    const grandTotal = taxableAmount + totalGst + shippingFee;

    const upfrontPaid = orderData.paymentStatus === 'paid'
      ? grandTotal
      : (orderData.paymentStatus === 'partially_paid' ? (Number(orderData.upfrontAmountPaid) || 0) : 0);
    const amountDue = Math.max(0, grandTotal - upfrontPaid);

    const paymentRecords: B2BPaymentRecord[] = [];
    if (upfrontPaid > 0) {
      paymentRecords.push({
        id: `pay_${Date.now()}_init`,
        amount: upfrontPaid,
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMode: orderData.paymentMode || 'bank_transfer',
        transactionReference: orderData.transactionReference || `INIT-${Date.now()}`,
        transactionRef: orderData.transactionReference || `INIT-${Date.now()}`,
        bankName: orderData.bankName || 'Direct / Bank',
        notes: `Upfront payment captured during manual order creation (${orderData.source.toUpperCase()}).`,
        recordedBy: adminName,
        recordedAt: new Date().toISOString(),
      });
    }

    const isConfirmed = orderData.orderStatus === 'confirmed';

    const newOrder: B2BOrder = {
      id: `b2b_ord_${Date.now()}`,
      orderNumber,
      poNumber,
      businessId: business.id,
      businessName: orderData.businessName,
      gstin: orderData.gstin || business.gstin || '',
      source: orderData.source,
      internalRemarks: orderData.internalRemarks,
      shippingAddress: orderData.shippingAddress,
      billingAddress: orderData.billingAddress,
      items,
      subtotal,
      bulkDiscountTotal,
      taxableAmount,
      cgst,
      sgst,
      igst: 0,
      totalGst,
      shippingFee,
      grandTotal,
      paymentTerms: orderData.paymentTerms || 'Prepaid',
      paymentStatus: orderData.paymentStatus,
      paymentMode: orderData.paymentMode || 'bank_transfer',
      amountPaid: upfrontPaid,
      amountDue,
      paymentRecords,
      orderStatus: isConfirmed ? 'confirmed' : 'placed',
      confirmedAt: isConfirmed ? new Date().toISOString() : undefined,
      confirmedBy: isConfirmed ? adminName : undefined,
      createdAt: new Date().toISOString(),
      statusTimeline: [
        {
          status: isConfirmed ? 'MANUAL ORDER CREATED & CONFIRMED' : 'MANUAL ORDER DRAFT CREATED',
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          note: `Order booked manually via ${orderData.source.replace('_', ' ').toUpperCase()} by ${adminName}. Total: ₹${grandTotal.toLocaleString('en-IN')}, Paid: ₹${upfrontPaid.toLocaleString('en-IN')}.`,
        },
      ],
    };

    this.saveB2BOrder(newOrder);
    return newOrder;
  }

  // --- B2B Quotations (RFQ) ---
  getB2BQuotations(): B2BQuotation[] {
    return this.getItem<B2BQuotation[]>(KEYS.B2B_QUOTATIONS, SEED_B2B_QUOTATIONS);
  }

  saveB2BQuotation(quotation: B2BQuotation): void {
    const quotations = this.getB2BQuotations();
    const idx = quotations.findIndex((q) => q.id === quotation.id);
    if (idx >= 0) {
      quotations[idx] = quotation;
    } else {
      quotations.unshift(quotation);
    }
    this.setItem(KEYS.B2B_QUOTATIONS, quotations);
    this.syncServer('b2b_quotations', quotation).catch(() => {});
    this.syncServerCollection('b2b_quotations', quotations).catch(() => {});
    dataSyncBus.emit('b2b_quotations', quotations);
  }

  deleteB2BQuotation(id: string): void {
    const quotations = this.getB2BQuotations().filter((q) => q.id !== id);
    this.setItem(KEYS.B2B_QUOTATIONS, quotations);
    this.syncServer('b2b_quotations', null, 'DELETE', id).catch(() => {});
    this.syncServerCollection('b2b_quotations', quotations).catch(() => {});
    dataSyncBus.emit('b2b_quotations', quotations);
  }

  deleteMultipleB2BQuotations(ids: string[]): number {
    if (!ids || ids.length === 0) return 0;
    const idSet = new Set(ids);
    const initial = this.getB2BQuotations();
    const remaining = initial.filter((q) => !idSet.has(q.id));
    this.setItem(KEYS.B2B_QUOTATIONS, remaining);
    this.syncServerCollection('b2b_quotations', remaining).catch(() => {});
    if (isFirebaseConfigured() && db) {
      for (const id of ids) {
        try {
          remove(ref(db, `b2b_quotations/${id}`)).catch(() => {});
        } catch {}
      }
    }
    dataSyncBus.emit('b2b_quotations', remaining);
    return initial.length - remaining.length;
  }

  reviseB2BQuotation(
    quotationId: string,
    revisionData: {
      items: B2BQuotationItem[];
      shippingCharges?: number;
      paymentTerms?: string;
      deliveryTerms?: string;
      validUntil?: string;
      adminNotes?: string;
    },
    adminName: string
  ): B2BQuotation | null {
    const quotations = this.getB2BQuotations();
    const q = quotations.find((item) => item.id === quotationId);
    if (!q) return null;

    // Snapshot original request if not already captured
    if (!q.originalRequest) {
      q.originalRequest = {
        requestedQty: q.requestedQty || (q.items?.reduce((s, i) => s + i.quantity, 0) || 1),
        targetUnitPrice: q.targetUnitPrice || (q.items?.[0]?.unitPrice || 0),
        deliveryPincode: q.deliveryPincode || q.shippingAddress?.pincode,
        specialRequirements: q.specialRequirements,
        items: q.items?.map((it) => ({
          productName: it.productName,
          quantity: it.quantity,
          targetUnitPrice: it.unitPrice,
        })),
      };
    }

    const previousGrandTotal = q.grandTotal || (q.adminQuotation?.grandTotal || 0);

    const totalTaxable = revisionData.items.reduce((s, it) => s + it.total, 0);
    const totalGst = Math.round(totalTaxable * 0.18 * 100) / 100;
    const shipping = Number(revisionData.shippingCharges) || 0;
    const newGrandTotal = totalTaxable + totalGst + shipping;

    q.items = revisionData.items;
    q.subtotal = totalTaxable;
    q.taxableAmount = totalTaxable;
    q.gstAmount = totalGst;
    q.shippingCharges = shipping;
    q.grandTotal = newGrandTotal;
    q.paymentTerms = revisionData.paymentTerms || q.paymentTerms || 'Prepaid';
    q.deliveryTerms = revisionData.deliveryTerms || q.deliveryTerms || 'Doorstep Delivery within 5-7 business days';
    q.notes = revisionData.adminNotes || q.notes;
    q.status = 'revised_quoted';

    q.adminQuotation = {
      quotedUnitPrice: revisionData.items[0]?.unitPrice || 0,
      totalTaxable,
      gstAmount: totalGst,
      shippingCharges: shipping,
      grandTotal: newGrandTotal,
      validUntil: revisionData.validUntil || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      adminNotes: revisionData.adminNotes || 'Revised proposal terms submitted by Sales & Quotations desk.',
      quotedAt: new Date().toISOString(),
    };

    const newRevision = {
      revisedAt: new Date().toISOString(),
      revisedBy: adminName,
      previousGrandTotal,
      newGrandTotal,
      remarks: revisionData.adminNotes || 'Revised quotation issued to client.',
    };
    q.revisions = [...(q.revisions || []), newRevision];

    this.saveB2BQuotation(q);
    return q;
  }

  convertQuotationToB2BOrder(quotationId: string, adminName: string): B2BOrder | null {
    const quotations = this.getB2BQuotations();
    const quote = quotations.find((q) => q.id === quotationId);
    if (!quote) return null;

    const orderNumber = `KM-B2B-${Math.floor(100000 + Math.random() * 900000)}`;
    const items: B2BOrderItemSummary[] = (quote.items && quote.items.length > 0)
      ? quote.items.map((it, idx) => ({
          productId: it.productId || `prod_quote_${idx}`,
          productName: it.productName,
          sku: it.sku || `SKU-${idx + 1}`,
          image: 'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=600&q=80',
          quantity: it.quantity,
          wholesalePrice: it.unitPrice,
          tierDiscountPercent: it.discount || 0,
          effectiveUnitPrice: Math.round(it.unitPrice * (1 - (it.discount || 0) / 100)),
          hsn: '4802',
          gstRate: it.gstRate || 18,
          total: it.total,
        }))
      : [
          {
            productId: quote.productId || 'km-agri-a4-75',
            productName: quote.productName || 'B2B Custom Procurement Batch',
            sku: quote.sku || 'KM-B2B-CUSTOM',
            image: 'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=600&q=80',
            quantity: quote.requestedQty || 10,
            wholesalePrice: quote.adminQuotation?.quotedUnitPrice || quote.targetUnitPrice || 200,
            tierDiscountPercent: 0,
            effectiveUnitPrice: quote.adminQuotation?.quotedUnitPrice || quote.targetUnitPrice || 200,
            hsn: '4802',
            gstRate: 18,
            total: (quote.adminQuotation?.totalTaxable) || ((quote.requestedQty || 10) * (quote.adminQuotation?.quotedUnitPrice || quote.targetUnitPrice || 200)),
          },
        ];

    const subtotal = quote.subtotal || quote.adminQuotation?.totalTaxable || items.reduce((s, i) => s + i.total, 0);
    const bulkDiscountTotal = quote.discount || 0;
    const taxableAmount = quote.taxableAmount || (subtotal - bulkDiscountTotal);
    const totalGst = quote.gstAmount || quote.adminQuotation?.gstAmount || Math.round(taxableAmount * 0.18 * 100) / 100;
    const cgst = Math.round((totalGst / 2) * 100) / 100;
    const sgst = Math.round((totalGst / 2) * 100) / 100;
    const shippingFee = quote.shippingCharges !== undefined ? quote.shippingCharges : (quote.adminQuotation?.shippingCharges || 0);
    const grandTotal = quote.grandTotal || quote.adminQuotation?.grandTotal || (taxableAmount + totalGst + shippingFee);

    const defaultAddress: B2CAddress = {
      id: `addr_${Date.now()}`,
      fullName: quote.contactPerson,
      phone: quote.phone,
      street: 'Commercial Delivery Address',
      city: 'Noida',
      state: 'Uttar Pradesh',
      pincode: quote.deliveryPincode || '201306',
      addressType: 'work',
    };

    const business = quote.businessId ? this.getB2BBusinessById(quote.businessId) : undefined;

    const newOrder: B2BOrder = {
      id: `b2b_ord_${Date.now()}`,
      orderNumber,
      poNumber: `PO-${quote.rfqNumber}`,
      businessId: quote.businessId || `biz_${Date.now()}`,
      businessName: quote.businessName,
      gstin: quote.gstin || business?.gstin || '',
      shippingAddress: quote.shippingAddress || defaultAddress,
      billingAddress: quote.billingAddress || defaultAddress,
      items,
      subtotal,
      bulkDiscountTotal,
      taxableAmount,
      cgst,
      sgst,
      igst: 0,
      totalGst,
      shippingFee,
      grandTotal,
      paymentTerms: quote.paymentTerms || 'Prepaid',
      paymentStatus: 'payment_due',
      paymentMode: 'bank_transfer',
      amountPaid: 0,
      amountDue: grandTotal,
      orderStatus: 'confirmed',
      confirmedAt: new Date().toISOString(),
      confirmedBy: adminName,
      createdAt: new Date().toISOString(),
      statusTimeline: [
        {
          status: 'ORDER CREATED FROM QUOTATION',
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          note: `Commercial order converted from proposal ${quote.rfqNumber} and confirmed by ${adminName}.`,
        },
      ],
    };

    this.saveB2BOrder(newOrder);

    // Update quotation status to 'ordered'
    quote.status = 'ordered';
    quote.convertedOrderId = newOrder.orderNumber;
    quote.convertedAt = new Date().toISOString();
    quote.convertedBy = adminName;
    this.saveB2BQuotation(quote);

    return newOrder;
  }

  // --- Cart System (Separate B2C & B2B) ---
  getB2CCart(): CartItem[] {
    return this.getItem<CartItem[]>(KEYS.B2C_CART, []);
  }

  setB2CCart(items: CartItem[]): void {
    this.setItem(KEYS.B2C_CART, items);
  }

  getB2BCart(): CartItem[] {
    return this.getItem<CartItem[]>(KEYS.B2B_CART, []);
  }

  setB2BCart(items: CartItem[]): void {
    this.setItem(KEYS.B2B_CART, items);
  }

  // --- Wishlist System ---
  getWishlist(): WishlistItem[] {
    return this.getItem<WishlistItem[]>(KEYS.B2C_WISHLIST, [
      { productId: 'km-desk-02', addedAt: '2026-09-01T10:00:00Z' },
    ]);
  }

  setWishlist(items: WishlistItem[]): void {
    this.setItem(KEYS.B2C_WISHLIST, items);
  }

  // --- Coupons ---
  getCoupons(): Coupon[] {
    const raw = this.getItem<Coupon[]>(KEYS.COUPONS, []);
    // Ensure no legacy demo coupons are lingering in local storage
    return raw.filter(
      (c) => c.code !== 'WELCOME10' && c.code !== 'KOGNITI15' && c.code !== 'FLAT200'
    );
  }

  async saveCoupon(coupon: Coupon): Promise<void> {
    const coupons = this.getCoupons();
    const cleanCode = coupon.code.trim().toUpperCase();
    const index = coupons.findIndex((c) => c.id === coupon.id || c.code.toUpperCase() === cleanCode);
    const newCoupon: Coupon = {
      ...coupon,
      id: coupon.id || `cpn_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
      code: cleanCode,
      isActive: coupon.isActive !== undefined ? coupon.isActive : true,
      usageCount: coupon.usageCount || 0,
      createdAt: coupon.createdAt || new Date().toISOString(),
    };
    if (index >= 0) {
      coupons[index] = newCoupon;
    } else {
      coupons.unshift(newCoupon);
    }
    this.setItem(KEYS.COUPONS, coupons);
    await this.syncServer('coupons', newCoupon);
    await this.syncServerCollection('coupons', coupons);
    dataSyncBus.emit('coupons', coupons);
  }

  async saveCoupons(coupons: Coupon[]): Promise<void> {
    this.setItem(KEYS.COUPONS, coupons);
    await this.syncServerCollection('coupons', coupons);
    dataSyncBus.emit('coupons', coupons);
  }

  async deleteCoupon(idOrCode: string): Promise<void> {
    const coupons = this.getCoupons().filter(
      (c) => c.id !== idOrCode && c.code.toUpperCase() !== idOrCode.toUpperCase()
    );
    this.setItem(KEYS.COUPONS, coupons);
    await this.syncServer('coupons', null, 'DELETE', idOrCode);
    await this.syncServerCollection('coupons', coupons);
    dataSyncBus.emit('coupons', coupons);
  }

  async deleteMultipleCoupons(idsOrCodes: string[]): Promise<number> {
    if (!idsOrCodes || idsOrCodes.length === 0) return 0;
    const targets = new Set(idsOrCodes.map((s) => s.toUpperCase()));
    const initial = this.getCoupons();
    const remaining = initial.filter(
      (c) => !targets.has(c.id.toUpperCase()) && !targets.has(c.code.toUpperCase())
    );
    this.setItem(KEYS.COUPONS, remaining);
    await this.syncServerCollection('coupons', remaining);
    if (isFirebaseConfigured() && db) {
      for (const id of idsOrCodes) {
        try {
          remove(ref(db, `coupons/${id}`)).catch(() => {});
        } catch {}
      }
    }
    dataSyncBus.emit('coupons', remaining);
    return initial.length - remaining.length;
  }

  async toggleCouponStatus(idOrCode: string): Promise<void> {
    const coupons = this.getCoupons();
    const c = coupons.find((item) => item.id === idOrCode || item.code.toUpperCase() === idOrCode.toUpperCase());
    if (c) {
      c.isActive = !c.isActive;
      this.setItem(KEYS.COUPONS, coupons);
      await this.syncServer('coupons', c);
      await this.syncServerCollection('coupons', coupons);
      dataSyncBus.emit('coupons', coupons);
    }
  }

  incrementCouponUsage(code: string): void {
    const coupons = this.getCoupons();
    const c = coupons.find((item) => item.code.toUpperCase() === code.trim().toUpperCase());
    if (c) {
      c.usageCount = (c.usageCount || 0) + 1;
      this.setItem(KEYS.COUPONS, coupons);
    }
  }

  // --- Admin Staff & Governance ---
  getAdminUsers(): AdminUser[] {
    const list = this.getItem<AdminUser[]>(KEYS.ADMIN_USERS, SEED_ADMIN_USERS);
    if (Array.isArray(list)) {
      const superAdminIndex = list.findIndex(
        (u) =>
          u.id === 'adm_super_01' ||
          u.userId.toLowerCase() === 'kogniti14' ||
          u.email.toLowerCase() === 'kogniti14@kognitiminds.com'
      );

      if (superAdminIndex >= 0) {
        if (
          list[superAdminIndex].name !== MASTER_SUPER_ADMIN.name ||
          list[superAdminIndex].department !== MASTER_SUPER_ADMIN.department
        ) {
          list[superAdminIndex] = {
            ...list[superAdminIndex],
            name: MASTER_SUPER_ADMIN.name,
            department: MASTER_SUPER_ADMIN.department,
          };
          this.setItem(KEYS.ADMIN_USERS, list);
        }
        return list;
      } else {
        const merged = [MASTER_SUPER_ADMIN, ...list];
        this.setItem(KEYS.ADMIN_USERS, merged);
        return merged;
      }
    }
    this.setItem(KEYS.ADMIN_USERS, [MASTER_SUPER_ADMIN]);
    return [MASTER_SUPER_ADMIN];
  }

  getAdminUserById(id: string): AdminUser | null {
    const users = this.getAdminUsers();
    return users.find((u) => u.id === id) || null;
  }

  getAdminUserByIdentifier(identifier: string): AdminUser | null {
    if (!identifier) return null;
    const clean = normalizeAdminIdentifier(identifier);
    if (!clean) return null;

    // Check directly for Super Admin identifier or aliases (kogniti14, superadmin, etc.)
    if (isSuperAdminIdentifier(clean)) {
      const users = this.getAdminUsers();
      const superAdmin = users.find(
        (u) =>
          u.userId.toLowerCase() === 'kogniti14' ||
          u.email.toLowerCase() === 'kogniti14@kognitiminds.com'
      );
      return superAdmin || MASTER_SUPER_ADMIN;
    }

    const users = this.getAdminUsers();
    return (
      users.find(
        (u) =>
          u.userId.toLowerCase() === clean ||
          u.email.toLowerCase() === clean ||
          (u.name && u.name.toLowerCase() === clean)
      ) || null
    );
  }

  isAnyAdminIdentifier(identifier: string): boolean {
    if (!identifier) return false;
    return Boolean(this.getAdminUserByIdentifier(identifier));
  }

  saveAdminUser(admin: AdminUser): void {
    const users = this.getAdminUsers();
    const index = users.findIndex((u) => u.id === admin.id || u.userId.toLowerCase() === admin.userId.toLowerCase());
    if (index >= 0) {
      users[index] = { ...users[index], ...admin };
    } else {
      users.push(admin);
    }
    this.setItem(KEYS.ADMIN_USERS, users);
  }

  updateAdminStatus(
    id: string,
    status: 'approved' | 'rejected',
    reason?: string,
    approvedBy?: string
  ): AdminUser | null {
    const users = this.getAdminUsers();
    const index = users.findIndex((u) => u.id === id);
    if (index >= 0) {
      users[index].status = status;
      if (status === 'approved') {
        users[index].approvedAt = new Date().toISOString();
        users[index].approvedBy = approvedBy || 'superadmin';
        users[index].rejectionReason = undefined;
      } else if (status === 'rejected') {
        users[index].rejectionReason = reason || 'Application declined by Super Admin';
      }
      this.setItem(KEYS.ADMIN_USERS, users);
      this.syncServer('admin_users', users[index]).catch(() => {});
      this.syncServerCollection('admin_users', users).catch(() => {});
      dataSyncBus.emit('admin_users', users);
      return users[index];
    }
    return null;
  }

  deleteAdminUser(id: string): { success: boolean; message: string } {
    const admin = this.getAdminUserById(id);
    if (!admin) return { success: false, message: 'Admin account not found.' };
    if (
      isSuperAdminIdentifier(admin.userId) ||
      isSuperAdminIdentifier(admin.email) ||
      admin.role === 'super_admin' ||
      admin.id === 'adm_super_01'
    ) {
      return { success: false, message: 'Protected account: The Master Super Admin cannot be deleted.' };
    }
    const remaining = this.getAdminUsers().filter((u) => u.id !== id);
    this.setItem(KEYS.ADMIN_USERS, remaining);
    this.syncServer('admin_users', null, 'DELETE', id).catch(() => {});
    this.syncServerCollection('admin_users', remaining).catch(() => {});
    dataSyncBus.emit('admin_users', remaining);
    return { success: true, message: `Staff account @${admin.userId} removed.` };
  }

  deleteMultipleAdminUsers(ids: string[]): { deletedCount: number; protectedSkipped: number } {
    if (!ids || ids.length === 0) return { deletedCount: 0, protectedSkipped: 0 };
    const all = this.getAdminUsers();
    let protectedSkipped = 0;
    const deletableIds = new Set<string>();

    for (const id of ids) {
      const u = all.find((a) => a.id === id);
      if (
        u &&
        (isSuperAdminIdentifier(u.userId) ||
          isSuperAdminIdentifier(u.email) ||
          u.role === 'super_admin' ||
          u.id === 'adm_super_01')
      ) {
        protectedSkipped++;
      } else if (u) {
        deletableIds.add(u.id);
      }
    }

    const remaining = all.filter((u) => !deletableIds.has(u.id));
    this.setItem(KEYS.ADMIN_USERS, remaining);
    this.syncServerCollection('admin_users', remaining).catch(() => {});
    if (isFirebaseConfigured() && db) {
      for (const id of deletableIds) {
        try {
          remove(ref(db, `admin_users/${id}`)).catch(() => {});
        } catch {}
      }
    }
    dataSyncBus.emit('admin_users', remaining);
    return { deletedCount: deletableIds.size, protectedSkipped };
  }

  // --- Category Management ---
  getCategories(): Category[] {
    const cats = this.getItem<Category[]>(KEYS.CATEGORIES, CATEGORIES);
    const hasDeprecated = cats.some(
      (c) =>
        c.id === 'ergonomic-furniture' ||
        c.id === 'smart-edtech-display' ||
        c.name === 'Ergonomic Furniture'
    );
    if (hasDeprecated) {
      this.setItem(KEYS.CATEGORIES, CATEGORIES);
      return CATEGORIES;
    }
    return cats;
  }

  getCategoryById(id: string): Category | null {
    const cats = this.getCategories();
    return cats.find((c) => c.id === id) || null;
  }

  async saveCategory(category: Category, oldName?: string): Promise<void> {
    const cats = this.getCategories();
    const index = cats.findIndex((c) => c.id === category.id);
    if (index >= 0) {
      cats[index] = { ...cats[index], ...category };
    } else {
      cats.unshift(category);
    }
    this.setItem(KEYS.CATEGORIES, cats);
    await this.syncServer('categories', category);
    await this.syncServerCollection('categories', cats);
    dataSyncBus.emit('categories', cats);

    // If category was renamed, synchronize existing products assigned to old category name
    if (oldName && oldName.trim() !== category.name.trim()) {
      const products = this.getProducts();
      let hasProductUpdates = false;
      for (const p of products) {
        if (p.category === oldName) {
          p.category = category.name;
          hasProductUpdates = true;
          await this.syncServer('products', p);
        }
      }
      if (hasProductUpdates) {
        this.setItem(KEYS.PRODUCTS, products);
        await this.syncServerCollection('products', products);
        dataSyncBus.emit('products', products);
      }
    }
  }

  async saveCategories(categories: Category[]): Promise<void> {
    this.setItem(KEYS.CATEGORIES, categories);
    await this.syncServerCollection('categories', categories);
    dataSyncBus.emit('categories', categories);
  }

  async deleteCategory(id: string): Promise<boolean> {
    const cats = this.getCategories();
    const target = cats.find((c) => c.id === id);
    if (!target) return false;

    const filtered = cats.filter((c) => c.id !== id);
    this.setItem(KEYS.CATEGORIES, filtered);
    await this.syncServer('categories', null, 'DELETE', id);
    await this.syncServerCollection('categories', filtered);
    dataSyncBus.emit('categories', filtered);
    return true;
  }

  async deleteMultipleCategories(ids: string[]): Promise<{ deletedCount: number; protectedSkipped: number }> {
    if (!ids || ids.length === 0) return { deletedCount: 0, protectedSkipped: 0 };
    const cats = this.getCategories();
    const idSet = new Set(ids);
    const remaining = cats.filter((c) => !idSet.has(c.id));
    this.setItem(KEYS.CATEGORIES, remaining);
    await this.syncServerCollection('categories', remaining);
    if (isFirebaseConfigured() && db) {
      for (const id of ids) {
        try {
          remove(ref(db, `categories/${id}`)).catch(() => {});
        } catch {}
      }
    }
    dataSyncBus.emit('categories', remaining);
    return { deletedCount: cats.length - remaining.length, protectedSkipped: 0 };
  }

  // --- OTP & Credential Security Services ---
  getResetOtps(): PasswordResetOtp[] {
    return this.getItem<PasswordResetOtp[]>(KEYS.RESET_OTPS, []);
  }

  async generatePasswordResetOtp(
    targetIdentifier: string,
    userType: 'admin' | 'b2c' | 'b2b'
  ): Promise<{ otp: string; expiresAt: string; targetIdentifier: string; message?: string }> {
    const cleanTarget = targetIdentifier.trim().toLowerCase();
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 mins
    const otps = this.getResetOtps().filter((o) => o.targetIdentifier !== cleanTarget);
    otps.push({ targetIdentifier: cleanTarget, otp, expiresAt, userType });
    this.setItem(KEYS.RESET_OTPS, otps);

    let message: string | undefined;
    if (cleanTarget.includes('@')) {
      const emailRes = await emailOtpService.sendOtp(cleanTarget, 'reset');
      message = emailRes.message;
    }

    return { otp, expiresAt, targetIdentifier: cleanTarget, message };
  }

  verifyPasswordResetOtp(targetIdentifier: string, inputOtp: string): boolean {
    const cleanTarget = targetIdentifier.trim().toLowerCase();
    const cleanInput = inputOtp.trim();
    if (!cleanInput || cleanInput.length !== 6 || !/^\d{6}$/.test(cleanInput)) return false;
    const otps = this.getResetOtps();
    const record = otps.find((o) => o.targetIdentifier === cleanTarget && o.otp === cleanInput);
    if (!record) return false;
    return new Date(record.expiresAt).getTime() > Date.now();
  }

  resetPasswordWithOtp(
    targetIdentifier: string,
    inputOtp: string,
    newPassword: string
  ): { success: boolean; message: string } {
    if (!this.verifyPasswordResetOtp(targetIdentifier, inputOtp)) {
      return {
        success: false,
        message: 'Invalid or expired OTP code. Please enter the code sent to your account or request a fresh OTP.',
      };
    }
    const clean = targetIdentifier.trim().toLowerCase();
    const cleanDigits = targetIdentifier.replace(/\D/g, '');

    // 1. Check Admin Users
    const admins = this.getAdminUsers();
    const admin = admins.find(
      (a) => a.userId.toLowerCase() === clean || a.email.toLowerCase() === clean
    );
    if (admin) {
      admin.password = newPassword;
      this.setItem(KEYS.ADMIN_USERS, admins);
      return { success: true, message: `Password for admin @${admin.userId} was successfully updated!` };
    }

    // 2. Check B2B Businesses
    const businesses = this.getB2BBusinesses();
    const biz = businesses.find(
      (b) =>
        b.businessEmail.toLowerCase() === clean ||
        (cleanDigits.length >= 10 && b.mobile.replace(/\D/g, '').includes(cleanDigits.slice(-10)))
    );
    if (biz) {
      biz.password = newPassword;
      this.setItem(KEYS.B2B_BUSINESSES, businesses);
      return { success: true, message: `Password for corporate account "${biz.companyName}" was successfully updated!` };
    }

    // 3. Check B2C Users
    const b2cUsers = this.getB2CUsers();
    const user = b2cUsers.find(
      (u) =>
        u.email.toLowerCase() === clean ||
        (cleanDigits.length >= 10 && u.phone.replace(/\D/g, '').includes(cleanDigits.slice(-10)))
    );
    if (user) {
      user.password = newPassword;
      this.setItem(KEYS.B2C_USERS, b2cUsers);
      return { success: true, message: `Password for customer "${user.name}" was successfully updated!` };
    }

    return {
      success: false,
      message: 'No registered user, business, or admin record matched the given identifier.',
    };
  }

  // --- Super Admin Direct Credential Updates ---
  updateAdminCredentials(
    id: string,
    newUserId: string,
    newEmail: string,
    newPassword?: string
  ): boolean {
    const admins = this.getAdminUsers();
    const target = admins.find((a) => a.id === id);
    if (!target) return false;
    target.userId = newUserId.trim();
    target.email = newEmail.trim();
    if (newPassword && newPassword.trim()) {
      target.password = newPassword.trim();
    }
    this.setItem(KEYS.ADMIN_USERS, admins);
    return true;
  }

  updateB2CCredentials(
    id: string,
    newEmail: string,
    newPhone: string,
    newPassword?: string,
    newName?: string
  ): boolean {
    const users = this.getB2CUsers();
    const target = users.find((u) => u.id === id);
    if (!target) return false;
    target.email = newEmail.trim();
    target.phone = newPhone.trim();
    if (newName && newName.trim()) target.name = newName.trim();
    if (newPassword && newPassword.trim()) {
      target.password = newPassword.trim();
    }
    this.setItem(KEYS.B2C_USERS, users);
    return true;
  }

  updateB2BCredentials(
    id: string,
    newEmail: string,
    newMobile: string,
    newPassword?: string,
    newCompanyName?: string
  ): boolean {
    const businesses = this.getB2BBusinesses();
    const target = businesses.find((b) => b.id === id);
    if (!target) return false;
    target.businessEmail = newEmail.trim();
    target.mobile = newMobile.trim();
    if (newCompanyName && newCompanyName.trim()) target.companyName = newCompanyName.trim();
    if (newPassword && newPassword.trim()) {
      target.password = newPassword.trim();
    }
    this.setItem(KEYS.B2B_BUSINESSES, businesses);
    return true;
  }

  changeSuperAdminPassword(
    currentPassword: string,
    newPassword: string
  ): { success: boolean; message: string } {
    const admins = this.getAdminUsers();
    const superAdmin = admins.find((a) => a.role === 'super_admin');
    if (!superAdmin) {
      return { success: false, message: 'Super Admin account not found.' };
    }
    if (superAdmin.password && superAdmin.password !== currentPassword) {
      return { success: false, message: 'Current password does not match.' };
    }
    superAdmin.password = newPassword;
    this.setItem(KEYS.ADMIN_USERS, admins);
    return { success: true, message: 'Super Admin password updated successfully!' };
  }

  // --- Website Maintenance Mode (Real-Time Global Lock) ---
  getMaintenanceMode(): {
    enabled: boolean;
    title: string;
    message: string;
    estimatedReturn?: string;
    updatedAt?: string;
    updatedBy?: string;
  } {
    const settings = this.getItem<any>('km_settings_v1', {}) || {};
    const m = settings.maintenance || {};
    return {
      enabled: Boolean(m.enabled),
      title: String(m.title || 'Website is Under Maintenance'),
      message: String(
        m.message ||
          'We are currently upgrading Kogniti Minds to serve you better. Normal customer and business services will resume shortly.'
      ),
      estimatedReturn: m.estimatedReturn ? String(m.estimatedReturn) : '',
      updatedAt: m.updatedAt,
      updatedBy: m.updatedBy,
    };
  }

  async saveMaintenanceMode(config: {
    enabled: boolean;
    title: string;
    message: string;
    estimatedReturn?: string;
    updatedBy?: string;
  }): Promise<{ success: boolean; maintenance: any }> {
    const current = this.getItem<any>('km_settings_v1', {}) || {};
    const nowIso = new Date().toISOString();
    const maintenance = {
      enabled: Boolean(config.enabled),
      title: config.title.trim() || 'Website is Under Maintenance',
      message:
        config.message.trim() ||
        'We are currently upgrading Kogniti Minds to serve you better. Normal services will resume shortly.',
      estimatedReturn: config.estimatedReturn?.trim() || '',
      updatedAt: nowIso,
      updatedBy: config.updatedBy || 'Admin',
    };
    const nextSettings = {
      ...current,
      maintenance,
      updatedAt: nowIso,
    };
    this.setItem('km_settings_v1', nextSettings);
    dataSyncBus.emit('settings', nextSettings);
    const serverRes = await this.syncServer('settings', nextSettings);
    return {
      success: Boolean(serverRes?.success !== false),
      maintenance,
    };
  }

  // --- Site Media & Banners ---
  getSiteMedia(): SiteMedia {
    const saved = this.getItem<SiteMedia>(KEYS.SITE_MEDIA, {
      heroBanner: '',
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
      heroShowcaseIntervalMs: 5000,
      assuranceBanner: '',
      logo: '',
      gemLogo: '',
      ondcLogo: '',
      promotionalBanner: '',
    });
    return {
      heroBanner: '',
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
      heroShowcaseIntervalMs: 5000,
      assuranceBanner: '',
      logo: '',
      gemLogo: '',
      ondcLogo: '',
      promotionalBanner: '',
      ...saved,
    };
  }

  /**
   * Maps a catalog Product into a HeroShowcaseItem for the 5s auto-rotating hero carousel.
   */
  productToHeroShowcaseItem(product: Product, index = 0): HeroShowcaseItem {
    const tag = product.isBestSeller
      ? 'Best Seller'
      : product.isNewArrival
      ? 'New Release'
      : product.isFeatured
      ? 'Featured Pick'
      : product.category.split('&')[0].trim().slice(0, 22);
    const gstRate = typeof product.gstRate === 'number' ? product.gstRate : 18;
    return {
      id: `showcase_${product.id || index}`,
      image:
        product.images?.[0] ||
        'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=1200&q=80',
      alt: product.name,
      tag,
      title: product.name,
      subtitle: product.tagline || product.shortDescription || product.category,
      price: `₹${product.b2cPrice.toLocaleString('en-IN')}*`,
      oldPrice:
        product.b2cMrp && product.b2cMrp > product.b2cPrice
          ? `₹${product.b2cMrp.toLocaleString('en-IN')}*`
          : '',
      disclaimer: product.b2bWholesalePrice
        ? `B2B: ₹${product.b2bWholesalePrice}/unit • *Terms Apply`
        : '*Terms Apply',
      badgeTitle: 'GST Compliant Invoicing',
      badgeSubtitle: `Automatic ${gstRate}% Input Tax Benefit`,
      productId: product.id,
    };
  }

  /**
   * Returns 5-10 resolved showcase slides for the Homepage Hero Showcase Carousel.
   * Uses Admin-curated slides when saved, or automatically showcases top catalog products
   * anchored with Slide 1 settings so every product rotates with rich details.
   */
  getHeroShowcaseItems(media?: SiteMedia, catalogProducts?: Product[]): HeroShowcaseItem[] {
    const currentMedia = media || this.getSiteMedia();
    const fallbackBanner =
      currentMedia.heroBanner ||
      'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=1200&q=80';

    if (Array.isArray(currentMedia.heroShowcaseItems) && currentMedia.heroShowcaseItems.length > 0) {
      const cleaned = currentMedia.heroShowcaseItems
        .filter((item) => item && (item.title?.trim() || item.image?.trim()))
        .slice(0, 10)
        .map((item, idx) => ({
          ...item,
          id: item.id || `showcase_slide_${idx + 1}`,
          image: item.image || fallbackBanner,
          alt: item.alt || item.title || 'Kogniti Minds Featured Product',
        }));
      if (cleaned.length >= 2) {
        return cleaned;
      }
    }

    const allProducts = catalogProducts && catalogProducts.length > 0 ? catalogProducts : this.getProducts();
    const firstSlideProduct =
      allProducts.find((p) => p.id === 'km-agri-a4-75') ||
      allProducts.find((p) => p.isBestSeller) ||
      allProducts[0];

    const firstSlide: HeroShowcaseItem = {
      id: 'showcase_primary_hero',
      image: fallbackBanner,
      alt: currentMedia.heroBannerAlt || 'Kogniti Minds Flagship Sustainable Agro-Waste Paper',
      tag: currentMedia.heroCardTag ?? 'Best Seller Ream',
      title: currentMedia.heroCardTitle ?? 'Kogniti AgroPrint 75 GSM Sustainable Paper',
      subtitle: currentMedia.heroCardSubtitle ?? '100% Tree-Free Indian Agricultural Residue Paper',
      price: currentMedia.heroCardPrice ?? '₹289*',
      oldPrice: currentMedia.heroCardOldPrice ?? '₹399*',
      disclaimer: currentMedia.heroCardDisclaimer ?? '*Terms Apply',
      badgeTitle: currentMedia.heroFloatingBadgeTitle ?? 'GST Compliant Invoicing',
      badgeSubtitle: currentMedia.heroFloatingBadgeSubtitle ?? 'Automatic 18% Input Tax Benefit',
      productId: firstSlideProduct?.id,
    };

    const prioritized = [...allProducts].sort((a, b) => {
      const score = (p: Product) => (p.isFeatured ? 4 : 0) + (p.isBestSeller ? 2 : 0) + (p.isNewArrival ? 1 : 0);
      return score(b) - score(a);
    });

    const additionalSlides: HeroShowcaseItem[] = [];
    for (let i = 0; i < prioritized.length && additionalSlides.length < 7; i++) {
      const p = prioritized[i];
      if (
        p.id === firstSlide.productId ||
        p.name.toLowerCase().includes((firstSlide.title || '').toLowerCase().slice(0, 22))
      ) {
        continue;
      }
      additionalSlides.push(this.productToHeroShowcaseItem(p, i + 1));
    }

    return [firstSlide, ...additionalSlides].slice(0, 10);
  }

  async saveSiteMedia(media: SiteMedia): Promise<void> {
    this.setItem(KEYS.SITE_MEDIA, media);
    await this.syncServer('site_media', media);
    dataSyncBus.emit('site_media', media);
  }

  /**
   * Final Super Admin Master Sync:
   * Securely publishes all saved/staged changes across all sections to both
   * Firebase Realtime Database and Hostinger LiteSpeed production API.
   * Returns a detailed manifest of entities published.
   */
  async publishAllToLiveProduction(): Promise<{
    success: boolean;
    timestamp: string;
    details: { label: string; count: number | string }[];
    error?: string;
  }> {
    const timestamp = new Date().toISOString();
    const details: { label: string; count: number | string }[] = [];

    try {
      // 1. Publish Products
      const products = this.getProducts();
      await this.syncServerCollection('products', products);
      dataSyncBus.emit('products', products);
      details.push({ label: 'Catalog Products', count: `${products.length} active products` });

      // 2. Publish Categories
      const categories = this.getCategories();
      await this.syncServerCollection('categories', categories);
      dataSyncBus.emit('categories', categories);
      details.push({ label: 'Product Categories', count: `${categories.length} categories` });

      // 3. Publish Coupons
      const coupons = this.getCoupons();
      await this.syncServerCollection('coupons', coupons);
      dataSyncBus.emit('coupons', coupons);
      details.push({ label: 'Promotional Coupons', count: `${coupons.length} coupons` });

      // 4. Publish Site Media & Banners
      const media = this.getSiteMedia();
      await this.syncServer('site_media', media);
      dataSyncBus.emit('site_media', media);
      details.push({ label: 'Site Media & Banners', count: 'Published' });

      // 5. Publish Settings
      const settings = this.getItem<any>('km_settings_v1', {});
      await this.syncServer('settings', { ...settings, updatedAt: timestamp });
      dataSyncBus.emit('settings', settings);

      // 6. Publish Company Master Settings
      const companyMaster = companyMasterService.getCompanyMaster();
      await this.syncServer('company_settings', { ...companyMaster, updatedAt: timestamp });
      dataSyncBus.emit('company_settings', companyMaster);
      details.push({ label: 'Global Store & Company Master Settings', count: 'Published' });

      // 7. Publish Retail Orders (B2C)
      const b2cOrders = this.getB2COrders();
      await this.syncServerCollection('b2c_orders', b2cOrders);
      dataSyncBus.emit('b2c_orders', b2cOrders);
      details.push({ label: 'Retail Orders (B2C)', count: `${b2cOrders.length} orders` });

      // 8. Publish Wholesale Orders (B2B)
      const b2bOrders = this.getB2BOrders();
      await this.syncServerCollection('b2b_orders', b2bOrders);
      dataSyncBus.emit('b2b_orders', b2bOrders);
      details.push({ label: 'Wholesale Orders (B2B)', count: `${b2bOrders.length} orders` });

      // 9. Publish ONDC Network Orders
      const ondcOrders = this.getOndcOrders();
      await this.syncServerCollection('ondc_orders', ondcOrders);
      dataSyncBus.emit('ondc_orders', ondcOrders);
      details.push({ label: 'ONDC Network Orders', count: `${ondcOrders.length} orders` });

      // 10. Publish B2B RFQ Quotations
      const quotations = this.getB2BQuotations();
      await this.syncServerCollection('b2b_quotations', quotations);
      dataSyncBus.emit('b2b_quotations', quotations);
      details.push({ label: 'B2B RFQ Quotations', count: `${quotations.length} quotes` });

      // 11. Publish Registered Customers (B2C)
      const b2cUsers = this.getB2CUsers();
      await this.syncServerCollection('b2c_users', b2cUsers);
      dataSyncBus.emit('b2c_users', b2cUsers);
      details.push({ label: 'Registered Customers (B2C)', count: `${b2cUsers.length} users` });

      // 12. Publish Corporate Accounts (B2B)
      const b2bBusinesses = this.getB2BBusinesses();
      await this.syncServerCollection('b2b_businesses', b2bBusinesses);
      dataSyncBus.emit('b2b_businesses', b2bBusinesses);
      details.push({ label: 'Corporate Accounts (B2B)', count: `${b2bBusinesses.length} accounts` });

      // 13. Publish Admin Registry
      const adminUsers = this.getAdminUsers();
      await this.syncServerCollection('admin_users', adminUsers);
      dataSyncBus.emit('admin_users', adminUsers);
      details.push({ label: 'Admin Registry', count: `${adminUsers.length} personnel` });

      // 14. Publish Cancellation Requests
      const cancellations = this.getCancellationRequests();
      await this.syncServerCollection('cancellation_requests', cancellations);
      dataSyncBus.emit('cancellation_requests', cancellations);
      details.push({ label: 'Cancellation Requests', count: `${cancellations.length} requests` });

      // 15. Publish Client Testimonials & Feedback
      const testimonials = testimonialService.getAllTestimonials();
      await this.syncServerCollection('testimonials', testimonials);
      dataSyncBus.emit('testimonials', testimonials);
      details.push({ label: 'Client Testimonials & Feedback', count: `${testimonials.length} reviews` });

      dataSyncBus.emit('orders_updated');

      return {
        success: true,
        timestamp,
        details,
      };
    } catch (err: any) {
      console.error('[StorageService] Publish to live error:', err);
      return {
        success: false,
        timestamp,
        details,
        error: err?.message || 'Failed to sync all sections to live production.',
      };
    }
  }

  public getCompanyMaster(): CompanyMasterSettings {
    return companyMasterService.getCompanyMaster();
  }

  public async saveCompanyMaster(settings: Partial<CompanyMasterSettings>): Promise<{ success: boolean; errors?: string[] }> {
    return companyMasterService.saveCompanyMaster(settings);
  }
}

export const storageService = new StorageService();
