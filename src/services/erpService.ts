/**
 * KOGNITI MINDS PRIVATE LIMITED — Multi-Store Management & Business ERP Frontend Service
 * Communicates with /api/erp.php (Hostinger production) and /api/erp (Express server).
 */

import {
  OfflineStore,
  StoreApplication,
  StoreMembership,
  SubscriptionPlan,
  ErpStoreSettings,
  ErpCustomer,
  ErpCategory,
  ErpProduct,
  ErpInventoryTransaction,
  ErpQuotation,
  ErpInvoice,
  ErpRecurringInvoice,
  ErpDeliveryChallan,
  ErpPayment,
  ErpCreditNote,
  ErpExpense,
  ErpProject,
  ErpTimeEntry,
  ErpNotification,
  ErpAuditLog,
  ErpModuleKey,
  ErpPermissionAction,
  ErpAuthSession,
} from '../types';
import { getAdminAuthHeaders, isLocalhost } from './apiConfig';

export const KM_ERP_AUTH_STORAGE_KEY = 'km_erp_auth_session';

export interface ErpActorIdentity {
  email: string;
  userId: string;
  name?: string;
}

class ErpService {
  private currentActor: ErpActorIdentity | null = null;
  private currentStoreId: string = '';

  constructor() {
    const saved = this.getErpAuthSession();
    if (saved) {
      this.currentActor = {
        email: saved.email,
        userId: saved.userId,
        name: saved.full_name,
      };
    }
  }

  getErpAuthSession(): ErpAuthSession | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(KM_ERP_AUTH_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ErpAuthSession;
      return parsed && parsed.email && parsed.userId ? parsed : null;
    } catch {
      return null;
    }
  }

  saveErpAuthSession(session: ErpAuthSession) {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(KM_ERP_AUTH_STORAGE_KEY, JSON.stringify(session));
      window.dispatchEvent(new CustomEvent('km:erp-auth-changed', { detail: session }));
    }
    this.setActor({
      email: session.email,
      userId: session.userId,
      name: session.full_name,
    });
    if (session.storeId) {
      this.setActiveStoreId(session.storeId);
    }
  }

  clearErpAuthSession() {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(KM_ERP_AUTH_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent('km:erp-auth-changed', { detail: null }));
    }
    this.currentActor = null;
    this.currentStoreId = '';
  }

  async ownerRegister(payload: { full_name: string; email: string; mobile?: string; password: string }) {
    const res = await this.requestJson<{ success: boolean; erpSession: ErpAuthSession }>('auth/owner-register', {
      method: 'POST',
      body: payload,
    });
    if (res.erpSession) this.saveErpAuthSession(res.erpSession);
    return res;
  }

  async ownerLogin(payload: { email: string; password: string }) {
    const res = await this.requestJson<{ success: boolean; erpSession: ErpAuthSession }>('auth/owner-login', {
      method: 'POST',
      body: payload,
    });
    if (res.erpSession) this.saveErpAuthSession(res.erpSession);
    return res;
  }

  async googleErpLogin(payload: { email: string; full_name?: string; firebaseUid?: string }) {
    const res = await this.requestJson<{ success: boolean; erpSession: ErpAuthSession }>('auth/google-login', {
      method: 'POST',
      body: payload,
    });
    if (res.erpSession) this.saveErpAuthSession(res.erpSession);
    return res;
  }

  async staffLogin(payload: { store_code?: string; identifier: string; password: string }) {
    const res = await this.requestJson<{ success: boolean; erpSession: ErpAuthSession }>('auth/staff-login', {
      method: 'POST',
      body: payload,
    });
    if (res.erpSession) this.saveErpAuthSession(res.erpSession);
    return res;
  }

  async staffActivatePassword(payload: { store_code: string; identifier: string; new_password: string }) {
    const res = await this.requestJson<{ success: boolean; erpSession: ErpAuthSession }>('auth/staff-activate', {
      method: 'POST',
      body: payload,
    });
    if (res.erpSession) this.saveErpAuthSession(res.erpSession);
    return res;
  }

  setActor(actor: ErpActorIdentity | null) {
    this.currentActor = actor;
  }

  setActiveStoreId(storeId: string) {
    this.currentStoreId = storeId || '';
  }

  private buildUrl(action: string, query: Record<string, string> = {}, useExpressPath = false): string {
    const cleanAction = action.replace(/^\//, '');
    const params = new URLSearchParams(query);
    if (useExpressPath) {
      const qs = params.toString();
      return `/api/erp/${cleanAction}${qs ? `?${qs}` : ''}`;
    }
    params.set('action', cleanAction);
    return `/api/erp.php?${params.toString()}`;
  }

  private async requestJson<T>(
    action: string,
    options: {
      method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
      query?: Record<string, string>;
      body?: any;
      storeId?: string;
      isAdmin?: boolean;
    } = {}
  ): Promise<T> {
    const { method = 'GET', query = {}, body, storeId, isAdmin = false } = options;
    const headers: Record<string, string> = {
      ...(isAdmin ? getAdminAuthHeaders() : { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' }),
    };

    if (this.currentActor?.email) headers['X-Erp-User-Email'] = this.currentActor.email;
    if (this.currentActor?.userId) headers['X-Erp-User-Id'] = this.currentActor.userId;
    const sid = storeId || this.currentStoreId;
    if (sid) headers['X-Store-Id'] = sid;

    const qWithAuth: Record<string, string> = { ...query };
    if (sid) qWithAuth.storeId = sid;
    if (this.currentActor?.email) qWithAuth.actorEmail = this.currentActor.email;
    if (this.currentActor?.userId) qWithAuth.actorUserId = this.currentActor.userId;

    const fetchOpts: RequestInit = {
      method,
      headers,
      cache: 'no-store',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    };

    const primary = isLocalhost() ? this.buildUrl(action, qWithAuth, true) : this.buildUrl(action, qWithAuth, false);
    const fallback = isLocalhost() ? this.buildUrl(action, qWithAuth, false) : this.buildUrl(action, qWithAuth, true);

    let res = await fetch(primary, fetchOpts).catch(() => null);
    if (!res || res.status === 404 || res.status >= 500) {
      const alt = await fetch(fallback, fetchOpts).catch(() => null);
      if (alt) res = alt;
    }
    if (!res) throw new Error('Unable to reach ERP server. Please check your connection.');
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.error || data.message || `ERP request failed (${res.status})`);
    }
    return data as T;
  }

  getDocumentUrl(docId: string, storeId: string, isAdmin = false): string {
    const q = new URLSearchParams({
      action: 'document',
      docId,
      storeId,
      ...(this.currentActor?.email ? { actorEmail: this.currentActor.email } : {}),
      ...(this.currentActor?.userId ? { actorUserId: this.currentActor.userId } : {}),
      ...(isAdmin ? { admin_role: 'super_admin' } : {}),
    });
    return isLocalhost() ? `/api/erp/document?${q.toString()}` : `/api/erp.php?${q.toString()}`;
  }

  getPdfDownloadUrl(type: 'invoice' | 'quote' | 'challan' | 'credit_note' | 'payment', id: string, storeId: string): string {
    const q = new URLSearchParams({
      action: 'pdf',
      type,
      id,
      storeId,
      ...(this.currentActor?.email ? { actorEmail: this.currentActor.email } : {}),
      ...(this.currentActor?.userId ? { actorUserId: this.currentActor.userId } : {}),
    });
    return isLocalhost() ? `/api/erp/pdf?${q.toString()}` : `/api/erp.php?${q.toString()}`;
  }

  getGstExportUrl(report: 'sales_register' | 'purchase_register' | 'hsn', format: 'csv' | 'xls', storeId: string, from = '', to = ''): string {
    const q = new URLSearchParams({
      action: 'gst-filing/export',
      report,
      format,
      storeId,
      from,
      to,
      ...(this.currentActor?.email ? { actorEmail: this.currentActor.email } : {}),
      ...(this.currentActor?.userId ? { actorUserId: this.currentActor.userId } : {}),
    });
    return isLocalhost() ? `/api/erp/gst-filing/export?${q.toString()}` : `/api/erp.php?${q.toString()}`;
  }

  getReportExportUrl(type: string, format: 'csv' | 'xls' | 'pdf', storeId: string): string {
    const q = new URLSearchParams({
      action: 'reports/export',
      type,
      format,
      storeId,
      ...(this.currentActor?.email ? { actorEmail: this.currentActor.email } : {}),
      ...(this.currentActor?.userId ? { actorUserId: this.currentActor.userId } : {}),
    });
    return isLocalhost() ? `/api/erp/reports/export?${q.toString()}` : `/api/erp.php?${q.toString()}`;
  }

  // Session & Metadata
  async getSession() {
    return this.requestJson<{
      success: boolean;
      authenticated: boolean;
      stores: (OfflineStore & {
        myRoleKey: string;
        myRoleLabel: string;
        myPermissions: Partial<Record<ErpModuleKey, ErpPermissionAction[]>>;
        application?: StoreApplication | null;
        documents?: any[];
      })[];
      notifications: ErpNotification[];
      plans: SubscriptionPlan[];
    }>('session');
  }

  async getRolesAndPlans() {
    const [r, p] = await Promise.all([
      this.requestJson<{ success: boolean; roles: Record<string, any>; modules: ErpModuleKey[] }>('roles'),
      this.requestJson<{ success: boolean; plans: SubscriptionPlan[] }>('plans'),
    ]);
    return { roles: r.roles, modules: r.modules, plans: p.plans };
  }

  // Store Registration & Resubmission
  async applyStore(payload: any) {
    return this.requestJson<{ success: boolean; store: OfflineStore; application: StoreApplication }>('stores/apply', {
      method: 'POST',
      body: payload,
    });
  }

  async resubmitStore(payload: any) {
    return this.requestJson<{ success: boolean; store: OfflineStore }>('stores/resubmit', {
      method: 'POST',
      body: payload,
    });
  }

  // Store Owner ERP Operations
  async getDashboard(storeId: string, period = 'month', from = '', to = '') {
    return this.requestJson<any>('dashboard', { storeId, query: { period, from, to } });
  }

  async getCustomers(storeId: string) {
    return this.requestJson<{ success: boolean; customers: ErpCustomer[] }>('customers', { storeId });
  }

  async getCustomerLedger(storeId: string, customerId: string) {
    return this.requestJson<{ success: boolean; ledger: any }>('customers', { storeId, query: { ledgerFor: customerId } });
  }

  async createCustomer(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; customer: ErpCustomer }>('customers', { method: 'POST', storeId, body: payload });
  }

  async updateCustomer(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; customer: ErpCustomer }>('customers', { method: 'PUT', storeId, body: payload });
  }

  async archiveOrDeleteCustomer(storeId: string, id: string, hard = false) {
    return this.requestJson<any>('customers', { method: 'DELETE', storeId, query: { id, hard: String(hard) } });
  }

  async getInventory(storeId: string) {
    return this.requestJson<{
      success: boolean;
      products: ErpProduct[];
      categories: ErpCategory[];
      transactions: ErpInventoryTransaction[];
      valuation: { totalUnits: number; purchaseValue: number; retailValue: number };
    }>('inventory', { storeId });
  }

  async createProduct(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; product: ErpProduct }>('inventory', { method: 'POST', storeId, body: payload });
  }

  async updateProduct(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; product: ErpProduct }>('inventory', { method: 'PUT', storeId, body: payload });
  }

  async deleteProduct(storeId: string, id: string) {
    return this.requestJson<any>('inventory', { method: 'DELETE', storeId, query: { id } });
  }

  async createCategory(storeId: string, name: string, description = '') {
    return this.requestJson<{ success: boolean; category: ErpCategory }>('inventory', {
      method: 'POST',
      storeId,
      body: { action: 'create_category', name, description },
    });
  }

  async adjustStock(storeId: string, payload: { product_id: string; txn_type: 'stock_in' | 'stock_out' | 'adjustment'; quantity: number; unit_cost?: number; notes?: string }) {
    return this.requestJson<{ success: boolean; product: ErpProduct; transaction: ErpInventoryTransaction }>('inventory', {
      method: 'POST',
      storeId,
      body: { action: 'adjust_stock', ...payload },
    });
  }

  async getQuotes(storeId: string) {
    return this.requestJson<{ success: boolean; quotes: ErpQuotation[] }>('quotes', { storeId });
  }

  async createQuote(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; quote: ErpQuotation }>('quotes', { method: 'POST', storeId, body: payload });
  }

  async updateQuoteStatus(storeId: string, id: string, status: string) {
    return this.requestJson<{ success: boolean; quote: ErpQuotation }>('quotes', { method: 'PUT', storeId, body: { id, status } });
  }

  async convertQuoteToInvoice(storeId: string, quote_id: string, invoice_type = 'tax') {
    return this.requestJson<{ success: boolean; invoice: ErpInvoice }>('quotes', {
      method: 'POST',
      storeId,
      body: { action: 'convert', quote_id, invoice_type },
    });
  }

  async getInvoices(storeId: string) {
    return this.requestJson<{ success: boolean; invoices: ErpInvoice[] }>('invoices', { storeId });
  }

  async createInvoice(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; invoice: ErpInvoice }>('invoices', { method: 'POST', storeId, body: payload });
  }

  async cancelInvoice(storeId: string, invoice_id: string, reason: string) {
    return this.requestJson<{ success: boolean; invoice: ErpInvoice }>('invoices', {
      method: 'POST',
      storeId,
      body: { action: 'cancel', invoice_id, reason },
    });
  }

  async getRecurringInvoices(storeId: string) {
    return this.requestJson<{ success: boolean; templates: ErpRecurringInvoice[] }>('recurring-invoices', { storeId });
  }

  async createRecurringInvoice(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; template: ErpRecurringInvoice }>('recurring-invoices', { method: 'POST', storeId, body: payload });
  }

  async updateRecurringInvoice(storeId: string, id: string, status: string) {
    return this.requestJson<{ success: boolean; template: ErpRecurringInvoice }>('recurring-invoices', { method: 'PUT', storeId, body: { id, status } });
  }

  async runDueRecurringInvoices(storeId: string) {
    return this.requestJson<{ success: boolean; generatedCount: number; templates: ErpRecurringInvoice[] }>('recurring-invoices', {
      method: 'POST',
      storeId,
      body: { action: 'run_due' },
    });
  }

  async getDeliveryChallans(storeId: string) {
    return this.requestJson<{ success: boolean; challans: ErpDeliveryChallan[] }>('delivery-challans', { storeId });
  }

  async createDeliveryChallan(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; challan: ErpDeliveryChallan }>('delivery-challans', { method: 'POST', storeId, body: payload });
  }

  async updateChallanStatus(storeId: string, id: string, status: string) {
    return this.requestJson<{ success: boolean; challan: ErpDeliveryChallan }>('delivery-challans', { method: 'PUT', storeId, body: { id, status } });
  }

  async convertChallanToInvoice(storeId: string, challan_id: string) {
    return this.requestJson<{ success: boolean; invoice: ErpInvoice; challan: ErpDeliveryChallan }>('delivery-challans', {
      method: 'POST',
      storeId,
      body: { action: 'convert', challan_id },
    });
  }

  async getPayments(storeId: string) {
    return this.requestJson<{ success: boolean; payments: ErpPayment[] }>('payments', { storeId });
  }

  async recordPayment(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; payment: ErpPayment }>('payments', { method: 'POST', storeId, body: payload });
  }

  async getCreditNotes(storeId: string) {
    return this.requestJson<{ success: boolean; creditNotes: ErpCreditNote[] }>('credit-notes', { storeId });
  }

  async createCreditNote(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; creditNote: ErpCreditNote }>('credit-notes', { method: 'POST', storeId, body: payload });
  }

  async getExpenses(storeId: string) {
    return this.requestJson<{ success: boolean; expenses: ErpExpense[] }>('expenses', { storeId });
  }

  async createExpense(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; expense: ErpExpense }>('expenses', { method: 'POST', storeId, body: payload });
  }

  async updateExpense(storeId: string, payload: { id: string; status?: 'paid' | 'payable'; payment_mode?: string; reference_number?: string; notes?: string }) {
    return this.requestJson<{ success: boolean; expense: ErpExpense }>('expenses', { method: 'PUT', storeId, body: payload });
  }

  async deleteExpense(storeId: string, id: string) {
    return this.requestJson<any>('expenses', { method: 'DELETE', storeId, query: { id } });
  }

  async getTimeTracking(storeId: string) {
    return this.requestJson<{ success: boolean; projects: ErpProject[]; entries: ErpTimeEntry[] }>('time-tracking', { storeId });
  }

  async createProject(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; project: ErpProject }>('time-tracking', {
      method: 'POST',
      storeId,
      body: { action: 'create_project', ...payload },
    });
  }

  async startTimer(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; entry: ErpTimeEntry }>('time-tracking', {
      method: 'POST',
      storeId,
      body: { action: 'start_timer', ...payload },
    });
  }

  async stopTimer(storeId: string, entry_id: string) {
    return this.requestJson<{ success: boolean; entry: ErpTimeEntry }>('time-tracking', {
      method: 'POST',
      storeId,
      body: { action: 'stop_timer', entry_id },
    });
  }

  async addManualTime(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; entry: ErpTimeEntry }>('time-tracking', {
      method: 'POST',
      storeId,
      body: payload,
    });
  }

  async getGstSummary(storeId: string, from = '', to = '') {
    return this.requestJson<any>('gst-filing', { storeId, query: { from, to } });
  }

  async getReports(storeId: string, from = '', to = '') {
    return this.requestJson<any>('reports', { storeId, query: { from, to } });
  }

  async getTeam(storeId: string) {
    return this.requestJson<{
      success: boolean;
      members: StoreMembership[];
      maxAdditionalMembers: number;
      additionalUsed: number;
      roles: Record<string, any>;
      activity: ErpAuditLog[];
    }>('team', { storeId });
  }

  async inviteTeamMember(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; member: StoreMembership }>('team', { method: 'POST', storeId, body: payload });
  }

  async updateTeamMember(storeId: string, payload: any) {
    return this.requestJson<{ success: boolean; member: StoreMembership }>('team', { method: 'PUT', storeId, body: payload });
  }

  async getSettings(storeId: string) {
    return this.requestJson<{ success: boolean; settings: ErpStoreSettings }>('settings', { storeId });
  }

  async saveSettings(storeId: string, payload: Partial<ErpStoreSettings>) {
    return this.requestJson<{ success: boolean; settings: ErpStoreSettings }>('settings', { method: 'PUT', storeId, body: payload });
  }

  async markNotificationRead(store_id: string, id?: string) {
    return this.requestJson<{ success: boolean }>('notifications/read', { method: 'POST', body: { store_id, id } });
  }

  async shareDocumentEmail(storeId: string, payload: { to: string; docType: string; docNumber: string; customerName?: string; amount?: number; message?: string }) {
    return this.requestJson<{ success: boolean; sent: boolean; message?: string }>('share-email', { method: 'POST', storeId, body: payload });
  }

  // Super Admin Control Panel
  async adminGetOverview() {
    return this.requestJson<{
      success: boolean;
      metrics: {
        totalStores: number;
        approvedStores: number;
        pendingApplications: number;
        suspendedStores: number;
        rejectedStores: number;
        totalStoreOwners: number;
        totalTeamMembers: number;
        totalInvoicesGenerated: number;
        totalProductsListed: number;
        totalTransactionsRecorded: number;
      };
      stores: (OfflineStore & { teamCount: number; documents: any[]; application?: StoreApplication | null })[];
      applications: StoreApplication[];
      plans: SubscriptionPlan[];
      auditLogs: ErpAuditLog[];
      notifications: ErpNotification[];
    }>('admin/overview', { isAdmin: true });
  }

  async adminDecideApplication(store_id: string, decision: string, reason = '', admin_email = '') {
    return this.requestJson<{ success: boolean; store: OfflineStore }>('admin/applications/decision', {
      method: 'POST',
      isAdmin: true,
      body: { store_id, decision, reason, admin_email },
    });
  }

  async adminConfigureStore(payload: {
    store_id: string;
    subscription_plan_id?: string;
    custom_max_team_members?: number;
    custom_monthly_invoice_limit?: number;
    custom_max_inventory_items?: number;
    enabled_modules?: ErpModuleKey[];
  }) {
    return this.requestJson<{ success: boolean; store: OfflineStore }>('admin/stores/configure', {
      method: 'POST',
      isAdmin: true,
      body: payload,
    });
  }

  async adminSavePlan(plan: SubscriptionPlan) {
    return this.requestJson<{ success: boolean; plans: SubscriptionPlan[] }>('admin/plans', {
      method: 'PUT',
      isAdmin: true,
      body: plan,
    });
  }

  async adminGetStoreAnalytics(storeId: string) {
    return this.requestJson<{ success: boolean; analytics: any }>('admin/store-analytics', {
      isAdmin: true,
      query: { storeId },
    });
  }
}

export const erpService = new ErpService();
export default erpService;
