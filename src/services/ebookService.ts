import {
  Ebook,
  EbookCategory,
  EbookSettings,
  EbookOrder,
  EbookInvoice,
  EbookLibraryItem,
  EbookCustomerOrderEntry,
  EbookAnalytics,
  EbookDownloadPermission,
  EbookDownloadLog,
  EbookBillingAddress,
} from '../types';
import { getProductionApiUrl, getAdminAuthHeaders, isLocalhost } from './apiConfig';

export const getEbookFallbackCoverDataUri = (title: string = 'Kogniti Minds Digital Publication', category: string = 'E-Book PDF'): string => {
  const safeTitle = (title || 'Kogniti Minds E-Book').replace(/[<>&"']/g, '').slice(0, 56);
  const safeCat = (category || 'DIGITAL PUBLICATION').replace(/[<>&"']/g, '').slice(0, 32).toUpperCase();
  const words = safeTitle.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > 18 && current) {
      lines.push(current.trim());
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  }
  if (current) lines.push(current.trim());
  const titleTspans = lines.slice(0, 4).map((ln, idx) => `<tspan x="36" dy="${idx === 0 ? 0 : 28}">${ln}</tspan>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 504" width="360" height="504"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#5B2C48"/><stop offset="60%" stop-color="#3B1A30"/><stop offset="100%" stop-color="#0B2348"/></linearGradient></defs><rect width="360" height="504" rx="16" fill="url(#g)"/><rect x="18" y="18" width="324" height="468" rx="12" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/><rect x="36" y="42" width="168" height="24" rx="12" fill="rgba(255,255,255,0.14)"/><text x="48" y="58" fill="#FDE68A" font-family="Arial,sans-serif" font-size="10" font-weight="bold">KOGNITI MINDS PRESS</text><text x="36" y="102" fill="#CBD5E1" font-family="Arial,sans-serif" font-size="11" font-weight="bold">${safeCat}</text><text x="36" y="156" fill="#FFFFFF" font-family="Arial,sans-serif" font-size="22" font-weight="bold">${titleTspans}</text><rect x="36" y="392" width="84" height="4" rx="2" fill="#F59E0B"/><text x="36" y="432" fill="#F8FAFC" font-family="Arial,sans-serif" font-size="13" font-weight="bold">Verified PDF Edition</text><text x="36" y="454" fill="#94A3B8" font-family="Arial,sans-serif" font-size="11">www.kognitiminds.com</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

export const resolveEbookCoverUrl = (coverUrl?: string, bookId?: string, title?: string, category?: string): string => {
  const clean = (coverUrl || '').trim();
  if (!clean) return getEbookFallbackCoverDataUri(title, category);
  if (clean.startsWith('data:') || clean.startsWith('http://') || clean.startsWith('https://')) return clean;
  if (clean.startsWith('/uploads/ebooks_covers/')) {
    const fileName = clean.split('/').pop()?.split('?')[0] || '';
    const apiPath = `/api/ebooks.php?action=cover&file=${encodeURIComponent(fileName)}${bookId ? `&bookId=${encodeURIComponent(bookId)}` : ''}`;
    return getProductionApiUrl(apiPath);
  }
  return getProductionApiUrl(clean.startsWith('/') ? clean : `/${clean}`);
};

export const INDIAN_STATES_GST: Array<{ name: string; code: string }> = [
  { name: 'Andhra Pradesh', code: '37' },
  { name: 'Arunachal Pradesh', code: '12' },
  { name: 'Assam', code: '18' },
  { name: 'Bihar', code: '10' },
  { name: 'Chandigarh', code: '04' },
  { name: 'Chhattisgarh', code: '22' },
  { name: 'Dadra and Nagar Haveli and Daman and Diu', code: '26' },
  { name: 'Delhi', code: '07' },
  { name: 'Goa', code: '30' },
  { name: 'Gujarat', code: '24' },
  { name: 'Haryana', code: '06' },
  { name: 'Himachal Pradesh', code: '02' },
  { name: 'Jammu and Kashmir', code: '01' },
  { name: 'Jharkhand', code: '20' },
  { name: 'Karnataka', code: '29' },
  { name: 'Kerala', code: '32' },
  { name: 'Ladakh', code: '38' },
  { name: 'Lakshadweep', code: '31' },
  { name: 'Madhya Pradesh', code: '23' },
  { name: 'Maharashtra', code: '27' },
  { name: 'Manipur', code: '14' },
  { name: 'Meghalaya', code: '17' },
  { name: 'Mizoram', code: '15' },
  { name: 'Nagaland', code: '13' },
  { name: 'Odisha', code: '21' },
  { name: 'Puducherry', code: '34' },
  { name: 'Punjab', code: '03' },
  { name: 'Rajasthan', code: '08' },
  { name: 'Sikkim', code: '11' },
  { name: 'Tamil Nadu', code: '33' },
  { name: 'Telangana', code: '36' },
  { name: 'Tripura', code: '16' },
  { name: 'Uttar Pradesh', code: '09' },
  { name: 'Uttarakhand', code: '05' },
  { name: 'West Bengal', code: '19' },
];

export const getGstStateCode = (stateName: string): string => {
  const found = INDIAN_STATES_GST.find((s) => s.name.toLowerCase() === stateName.trim().toLowerCase());
  return found ? found.code : '09';
};

export const calculateEbookTaxPreview = (
  book: Pick<Ebook, 'sellingPrice' | 'mrp' | 'gstRate' | 'priceIncludesGst'>,
  buyerState: string,
  settings?: Partial<EbookSettings>
) => {
  const sellingPrice = Number(book.sellingPrice || book.mrp || 0);
  const gstRate = Number(book.gstRate ?? settings?.defaultGstRate ?? 0);
  const priceIncludesGst = book.priceIncludesGst ?? settings?.priceIncludesGst ?? true;
  const buyerStateCode = getGstStateCode(buyerState || 'Uttar Pradesh');
  const isInterState = buyerStateCode !== '09'; // Seller Kogniti Minds is in Uttar Pradesh (09)

  let taxableAmount = sellingPrice;
  let gstAmount = 0;
  let grandTotal = sellingPrice;

  if (priceIncludesGst) {
    grandTotal = sellingPrice;
    taxableAmount = gstRate > 0 ? Math.round((sellingPrice / (1 + gstRate / 100)) * 100) / 100 : sellingPrice;
    gstAmount = Math.round((grandTotal - taxableAmount) * 100) / 100;
  } else {
    taxableAmount = sellingPrice;
    gstAmount = gstRate > 0 ? Math.round(taxableAmount * (gstRate / 100) * 100) / 100 : 0;
    grandTotal = Math.round((taxableAmount + gstAmount) * 100) / 100;
  }

  const cgst = isInterState ? 0 : Math.round((gstAmount / 2) * 100) / 100;
  const sgst = isInterState ? 0 : Math.round((gstAmount - cgst) * 100) / 100;
  const igst = isInterState ? gstAmount : 0;

  return {
    sellingPrice,
    gstRate,
    taxableAmount,
    gstAmount,
    cgst,
    sgst,
    igst,
    isInterState,
    buyerStateCode,
    grandTotal,
  };
};

class EbookService {
  private buildUrl(action: string, query: Record<string, string> = {}, useLocal = false): string {
    const params = new URLSearchParams({ action, ...query });
    const endpoint = `/api/ebooks.php?${params.toString()}`;
    if (useLocal && isLocalhost()) {
      return `/api/ebooks?${params.toString()}`;
    }
    return getProductionApiUrl(endpoint);
  }

  public resolveDownloadOrPdfUrl(relativeOrAbsoluteUrl: string): string {
    if (!relativeOrAbsoluteUrl) return '';
    if (relativeOrAbsoluteUrl.startsWith('http://') || relativeOrAbsoluteUrl.startsWith('https://')) {
      return relativeOrAbsoluteUrl;
    }
    return getProductionApiUrl(relativeOrAbsoluteUrl);
  }

  private async requestJson<T>(
    action: string,
    options: { method?: 'GET' | 'POST'; query?: Record<string, string>; body?: any; isAdmin?: boolean } = {}
  ): Promise<T> {
    const { method = 'GET', query = {}, body, isAdmin = false } = options;
    const headers: Record<string, string> = isAdmin
      ? getAdminAuthHeaders()
      : { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' };

    const fetchOpts: RequestInit = {
      method,
      headers,
      cache: 'no-store',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    };

    // Prefer local Express proxy on localhost if running dev server, else production Hostinger PHP
    const primaryUrl = isLocalhost() ? this.buildUrl(action, query, true) : this.buildUrl(action, query, false);
    const fallbackUrl = isLocalhost() ? this.buildUrl(action, query, false) : this.buildUrl(action, query, true);

    let res = await fetch(primaryUrl, fetchOpts).catch(() => null);
    if (!res || res.status === 404 || res.status >= 500) {
      const alt = await fetch(fallbackUrl, fetchOpts).catch(() => null);
      if (alt) res = alt;
    }

    if (!res) {
      throw new Error('Unable to reach E-Books server. Please check your connection.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.error || data.message || `Request failed (${res.status})`);
    }
    return data as T;
  }

  async getCatalog(): Promise<{
    books: Ebook[];
    categories: EbookCategory[];
    settings: Partial<EbookSettings>;
  }> {
    return this.requestJson('catalog');
  }

  async getBook(idOrSlug: string): Promise<{ book: Ebook }> {
    return this.requestJson('book', { query: { idOrSlug } });
  }

  async createOrder(payload: {
    ebookId: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    customerId?: string;
    billingAddress: EbookBillingAddress;
    customerGstin?: string;
  }): Promise<{
    order: EbookOrder;
    razorpayOrderId: string;
    amountPaise: number;
    currency: string;
    keyId: string;
  }> {
    return this.requestJson('create-order', { method: 'POST', body: payload });
  }

  async verifyPayment(payload: {
    orderId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }): Promise<{
    verified: boolean;
    order: EbookOrder;
    invoice: EbookInvoice;
    invoicePdfUrl: string;
    emailSent: boolean;
  }> {
    return this.requestJson('verify-payment', { method: 'POST', body: payload });
  }

  async getOrderStatus(orderId: string): Promise<{ order: EbookOrder; invoice: EbookInvoice | null }> {
    return this.requestJson('order-status', { query: { orderId } });
  }

  async getMyLibrary(email: string, userId?: string): Promise<{
    library: EbookLibraryItem[];
    orders: EbookCustomerOrderEntry[];
  }> {
    return this.requestJson('my-library', {
      query: {
        ...(email ? { email } : {}),
        ...(userId ? { userId } : {}),
      },
    });
  }

  // Admin methods
  async getAdminOverview(): Promise<{
    books: Ebook[];
    categories: EbookCategory[];
    orders: EbookOrder[];
    invoices: EbookInvoice[];
    permissions: EbookDownloadPermission[];
    downloadLogs: EbookDownloadLog[];
    settings: EbookSettings;
    analytics: EbookAnalytics;
  }> {
    return this.requestJson('admin-overview', { isAdmin: true });
  }

  async saveBook(book: Partial<Ebook>): Promise<{ book: Ebook }> {
    return this.requestJson('admin-save-book', { method: 'POST', body: book, isAdmin: true });
  }

  async deleteBook(id: string): Promise<{ success: boolean }> {
    return this.requestJson('admin-delete-book', { method: 'POST', body: { id }, isAdmin: true });
  }

  async uploadFile(payload: {
    uploadType: 'private_pdf' | 'cover';
    ebookId?: string;
    fileName: string;
    base64: string;
  }): Promise<{ url?: string; privateFileMeta?: any }> {
    return this.requestJson('admin-upload-file', { method: 'POST', body: payload, isAdmin: true });
  }

  async restoreBackup(ebookId: string): Promise<{ message: string }> {
    return this.requestJson('admin-restore-backup', { method: 'POST', body: { ebookId }, isAdmin: true });
  }

  async saveCategory(cat: Partial<EbookCategory>): Promise<{ category: EbookCategory }> {
    return this.requestJson('admin-save-category', { method: 'POST', body: cat, isAdmin: true });
  }

  async deleteCategory(id: string): Promise<{ success: boolean }> {
    return this.requestJson('admin-delete-category', { method: 'POST', body: { id }, isAdmin: true });
  }

  async saveSettings(settings: Partial<EbookSettings>): Promise<{ settings: EbookSettings }> {
    return this.requestJson('admin-save-settings', { method: 'POST', body: settings, isAdmin: true });
  }

  async refundOrder(orderId: string, reason: string, refundAmount?: number): Promise<{
    order: EbookOrder;
    invoice: EbookInvoice;
    creditNoteNumber: string;
  }> {
    return this.requestJson('admin-refund-order', {
      method: 'POST',
      body: { orderId, reason, ...(refundAmount ? { refundAmount } : {}) },
      isAdmin: true,
    });
  }
}

export const ebookService = new EbookService();
