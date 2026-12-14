/**
 * KOGNITI MINDS - Official Razorpay Payment Integration Service
 *
 * Core Responsibility:
 * Orchestrates secure client-side and server-side payment processing:
 * 1. Dynamic Script Loader: Injects official Razorpay Standard Checkout SDK (checkout.js).
 * 2. Config & Ledger Hydration: Fetches authoritative public config & verified transactions from backend.
 * 3. Server-Side Order Creation: Requests server-side order generation with currency and amount in paise.
 * 4. Modal Invocation: Launches official Razorpay checkout modal with customer prefill and theme customization.
 * 5. Cryptographic HMAC Verification: Dispatches payment ID, order ID, and signature to backend
 *    (/api/payment.php?action=verify or /api/payment/verify) for SHA-256 HMAC & Razorpay API capture verification.
 *
 * Security Notice:
 * Key Secrets (RAZORPAY_KEY_SECRET) are NEVER exposed to this service; secrets reside
 * exclusively on the backend server.
 */

import { getProductionApiUrl, getAdminAuthHeaders, isLocalhost } from './apiConfig';

export interface RazorpayConfig {
  keyId: string;
  mode: 'test' | 'live';
  merchantName: string;
  themeColor: string;
  configured?: boolean;
  webhookConfigured?: boolean;
  keySource?: string;
  enabledMethods: {
    upi: boolean;
    card: boolean;
    netbanking: boolean;
    wallet: boolean;
  };
}

export interface RazorpayConnectionResult {
  success: boolean;
  verified?: boolean;
  configured?: boolean;
  webhookConfigured?: boolean;
  keySource?: string;
  keyId?: string;
  mode?: 'test' | 'live';
  message?: string;
  error?: string;
}

export interface RazorpayPaymentSuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
  method?: string;
  bank_rrn?: string;
  isVerified?: boolean;
}

export interface RazorpayCheckoutOptions {
  amount: number; // in INR rupees (will be converted to paise)
  orderNumber: string;
  description?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes?: Record<string, string>;
  isB2B?: boolean;
  onSuccess: (response: RazorpayPaymentSuccessResponse) => void;
  onDismiss?: () => void;
  onError?: (error: string) => void;
}

export interface RazorpayTransactionRecord {
  id: string;
  paymentId: string;
  orderNumber: string;
  orderType: 'b2c' | 'b2b';
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  amount: number;
  currency: string;
  method: string;
  status: 'captured' | 'failed' | 'refunded';
  bankRrn: string;
  gatewayMode: 'test' | 'live';
  createdAt: string;
}

const RAZORPAY_CONFIG_KEY = 'km_razorpay_config_v1';
const RAZORPAY_TRANSACTIONS_KEY = 'km_razorpay_transactions_v1';

// Public Key ID only - Secret is strictly stored on backend server in environment variables
const PUBLIC_KEY_ID = (import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_live_TarTjUQ1NhuUru').trim();

const DEFAULT_CONFIG: RazorpayConfig = {
  keyId: PUBLIC_KEY_ID,
  mode: PUBLIC_KEY_ID.startsWith('rzp_test_') ? 'test' : 'live',
  merchantName: 'Kogniti Minds Private Limited',
  themeColor: '#0F172A',
  configured: Boolean(PUBLIC_KEY_ID),
  enabledMethods: {
    upi: true,
    card: true,
    netbanking: true,
    wallet: true,
  },
};

type PaymentAction = 'config' | 'create-order' | 'verify' | 'transactions' | 'test-connection' | 'save-server-keys';

class RazorpayService {
  private scriptLoaded = false;
  private scriptLoadingPromise: Promise<boolean> | null = null;

  private getPaymentUrl(action: PaymentAction, useLocal = false): string {
    if (useLocal && isLocalhost()) {
      return `/api/payment/${action}`;
    }
    return getProductionApiUrl(`/api/payment.php?action=${action}`);
  }

  private async fetchWithFallback(
    action: PaymentAction,
    init: RequestInit
  ): Promise<Response> {
    const primary = isLocalhost() ? this.getPaymentUrl(action, true) : this.getPaymentUrl(action, false);
    const secondary = isLocalhost() ? this.getPaymentUrl(action, false) : this.getPaymentUrl(action, true);
    let res = await fetch(primary, init).catch(() => null);
    if (!res || res.status === 404 || res.status >= 500) {
      const alt = await fetch(secondary, init).catch(() => null);
      if (alt) res = alt;
    }
    if (!res) {
      throw new Error('Unable to reach payment verification server.');
    }
    return res;
  }

  async hydrateConfigFromServer(): Promise<RazorpayConfig> {
    try {
      const res = await this.fetchWithFallback('config', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const current = this.getConfig();
        const merged: RazorpayConfig = {
          ...current,
          ...(data.keyId ? { keyId: data.keyId } : {}),
          ...(data.mode ? { mode: data.mode } : {}),
          ...(data.merchantName ? { merchantName: data.merchantName } : {}),
          configured: Boolean(data.configured),
          webhookConfigured: Boolean(data.webhookConfigured),
          keySource: data.keySource || undefined,
        };
        this.saveConfig(merged);
        return merged;
      }
    } catch {
      // Keep local/env defaults if offline
    }
    return this.getConfig();
  }

  async testServerConnection(): Promise<RazorpayConnectionResult> {
    try {
      const res = await this.fetchWithFallback('test-connection', {
        method: 'GET',
        headers: getAdminAuthHeaders(),
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      return {
        success: Boolean(res.ok && data.success),
        verified: Boolean(data.verified),
        configured: Boolean(data.configured),
        webhookConfigured: Boolean(data.webhookConfigured),
        keySource: data.keySource,
        keyId: data.keyId,
        mode: data.mode,
        message: data.message,
        error: data.error,
      };
    } catch (err: any) {
      return {
        success: false,
        verified: false,
        error: err?.message || 'Unable to verify Razorpay connection on server.',
      };
    }
  }

  async saveServerKeys(params: {
    keyId: string;
    keySecret?: string;
    webhookSecret?: string;
  }): Promise<RazorpayConnectionResult> {
    try {
      const res = await this.fetchWithFallback('save-server-keys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify(params),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        const current = this.getConfig();
        this.saveConfig({
          ...current,
          keyId: data.keyId || params.keyId,
          mode: data.mode || (params.keyId.startsWith('rzp_test_') ? 'test' : 'live'),
          configured: true,
          webhookConfigured: Boolean(data.webhookConfigured),
        });
      }
      return {
        success: Boolean(res.ok && data.success),
        verified: Boolean(data.verified),
        configured: Boolean(data.configured),
        webhookConfigured: Boolean(data.webhookConfigured),
        keyId: data.keyId,
        mode: data.mode,
        message: data.message,
        error: data.error,
      };
    } catch (err: any) {
      return {
        success: false,
        verified: false,
        error: err?.message || 'Failed to save server Razorpay credentials.',
      };
    }
  }

  async hydrateTransactionsFromServer(): Promise<RazorpayTransactionRecord[]> {
    try {
      const res = await this.fetchWithFallback('transactions', {
        headers: getAdminAuthHeaders(),
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.transactions)) {
          try {
            localStorage.setItem(RAZORPAY_TRANSACTIONS_KEY, JSON.stringify(data.transactions));
          } catch {}
          return data.transactions;
        }
      }
    } catch {
      // Fallback to local cache
    }
    return this.getTransactions();
  }

  getConfig(): RazorpayConfig {
    try {
      const saved = localStorage.getItem(RAZORPAY_CONFIG_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        delete parsed.keySecret;
        if (!parsed.keyId) {
          parsed.keyId = DEFAULT_CONFIG.keyId;
          parsed.mode = DEFAULT_CONFIG.mode;
        }
        return { ...DEFAULT_CONFIG, ...parsed };
      }
    } catch (e) {
      console.error('Error reading Razorpay config:', e);
    }
    return DEFAULT_CONFIG;
  }

  saveConfig(config: RazorpayConfig): void {
    try {
      const safeConfig = { ...config };
      delete (safeConfig as any).keySecret;
      localStorage.setItem(RAZORPAY_CONFIG_KEY, JSON.stringify(safeConfig));
    } catch (e) {
      console.error('Error saving Razorpay config:', e);
    }
  }

  getTransactions(): RazorpayTransactionRecord[] {
    try {
      const saved = localStorage.getItem(RAZORPAY_TRANSACTIONS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error('Error reading Razorpay transactions:', e);
    }
    return [];
  }

  recordTransaction(record: Omit<RazorpayTransactionRecord, 'id' | 'createdAt'>): RazorpayTransactionRecord {
    const transactions = this.getTransactions();
    const newRecord: RazorpayTransactionRecord = {
      ...record,
      id: `txn_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      createdAt: new Date().toISOString(),
    };
    const filtered = transactions.filter((t) => t.paymentId !== newRecord.paymentId);
    filtered.unshift(newRecord);
    try {
      localStorage.setItem(RAZORPAY_TRANSACTIONS_KEY, JSON.stringify(filtered));
    } catch (e) {
      console.error('Error recording Razorpay transaction:', e);
    }
    return newRecord;
  }

  /**
   * Dynamically loads the official Razorpay script from CDN
   */
  loadScript(): Promise<boolean> {
    if (this.scriptLoaded && (window as any).Razorpay) {
      return Promise.resolve(true);
    }
    if (this.scriptLoadingPromise) {
      return this.scriptLoadingPromise;
    }

    this.scriptLoadingPromise = new Promise((resolve) => {
      if (document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]')) {
        if ((window as any).Razorpay) {
          this.scriptLoaded = true;
          resolve(true);
          return;
        }
      }

      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => {
        this.scriptLoaded = true;
        resolve(true);
      };
      script.onerror = () => {
        this.scriptLoadingPromise = null;
        console.warn('Could not load official Razorpay SDK from checkout.razorpay.com.');
        resolve(false);
      };
      document.body.appendChild(script);
    });

    return this.scriptLoadingPromise;
  }

  /**
   * Opens the official Razorpay Checkout SDK popup with mandatory server-side order generation
   * and cryptographic signature + capture verification.
   */
  async openOfficialCheckout(options: RazorpayCheckoutOptions): Promise<boolean> {
    const isLoaded = await this.loadScript();
    const RazorpayConstructor = (window as any).Razorpay;

    if (!isLoaded || !RazorpayConstructor) {
      if (options.onError) {
        options.onError('Unable to load Razorpay Checkout SDK. Please check your network or disable ad/script blockers.');
      }
      return false;
    }

    const config = await this.hydrateConfigFromServer();
    const amountInPaise = Math.round(options.amount * 100);

    // 1. Authoritative Server-Side Razorpay Order Creation
    let serverOrderId = '';
    let activeKeyId = config.keyId;
    try {
      const orderRes = await this.fetchWithFallback('create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: options.amount,
          orderNumber: options.orderNumber,
          customerName: options.customerName,
          customerEmail: options.customerEmail,
          customerPhone: options.customerPhone,
          isB2B: options.isB2B || false,
        }),
      });
      const orderData = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok || !orderData.orderId) {
        throw new Error(orderData.error || 'Failed to initialize Razorpay order on server.');
      }
      serverOrderId = orderData.orderId;
      if (orderData.keyId) activeKeyId = orderData.keyId;
    } catch (e: any) {
      const msg = e?.message || 'Unable to connect to Razorpay order server.';
      if (options.onError) options.onError(msg);
      return false;
    }

    const rzpOptions: any = {
      key: activeKeyId,
      amount: amountInPaise,
      currency: 'INR',
      order_id: serverOrderId,
      name: config.merchantName || 'Kogniti Minds Private Limited',
      description: options.description || `Payment for Order #${options.orderNumber}`,
      image: '/logo.png',
      prefill: {
        name: options.customerName,
        email: options.customerEmail,
        contact: options.customerPhone,
      },
      notes: {
        orderNumber: options.orderNumber,
        isB2B: options.isB2B ? 'true' : 'false',
        ...(options.notes || {}),
      },
      theme: {
        color: config.themeColor || '#0F172A',
      },
      modal: {
        ondismiss: () => {
          if (options.onDismiss) options.onDismiss();
        },
      },
      handler: async (response: any) => {
        try {
          // 2. Mandatory Server-Side Cryptographic HMAC Signature & Capture Verification
          const verifyRes = await this.fetchWithFallback('verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id || serverOrderId,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              orderNumber: options.orderNumber,
              amount: options.amount,
              customerName: options.customerName,
              customerEmail: options.customerEmail,
              customerPhone: options.customerPhone,
              isB2B: Boolean(options.isB2B),
            }),
          });

          const verifyData = await verifyRes.json().catch(() => ({}));
          if (!verifyRes.ok || !verifyData.verified) {
            throw new Error(verifyData.error || 'Server payment verification failed.');
          }

          this.recordTransaction({
            paymentId: response.razorpay_payment_id,
            orderNumber: options.orderNumber,
            orderType: options.isB2B ? 'b2b' : 'b2c',
            customerName: options.customerName,
            customerEmail: options.customerEmail,
            customerPhone: options.customerPhone,
            amount: options.amount,
            currency: 'INR',
            method: verifyData.method || 'Razorpay Official Gateway',
            status: 'captured',
            bankRrn: verifyData.bankRrn || 'Verified',
            gatewayMode: activeKeyId.startsWith('rzp_test_') ? 'test' : 'live',
          });

          options.onSuccess({
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id || serverOrderId,
            razorpay_signature: response.razorpay_signature,
            method: verifyData.method || 'Razorpay Official Gateway',
            bank_rrn: verifyData.bankRrn || 'Verified',
            isVerified: true,
          });
        } catch (err: any) {
          if (options.onError) {
            options.onError(err?.message || 'Payment verification failed on server.');
          }
        }
      },
    };

    try {
      const rzpInstance = new RazorpayConstructor(rzpOptions);
      rzpInstance.on('payment.failed', (failResp: any) => {
        if (options.onError) {
          options.onError(failResp?.error?.description || 'Payment failed at Razorpay gateway.');
        }
      });
      rzpInstance.open();
      return true;
    } catch (err: any) {
      console.error('Error invoking Razorpay instance:', err);
      if (options.onError) options.onError(err?.message || 'Failed to open Razorpay gateway');
      return false;
    }
  }
}

export const razorpayService = new RazorpayService();
