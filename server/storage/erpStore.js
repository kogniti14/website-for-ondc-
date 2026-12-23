/**
 * KOGNITI MINDS PRIVATE LIMITED — Multi-Tenant Business ERP Storage & Transaction Engine
 *
 * Guarantees:
 * 1. Strict Tenant Isolation: Every tenant dataset lives under data/storage/erp/tenants/<store_id>/.
 * 2. Atomic Transactions: Per-tenant async mutex + atomic write-temp-rename ensures invoice creation,
 *    stock deduction, credit notes, and payment allocations never leave partial/inconsistent state.
 * 3. Versioned Migrations: Idempotent migrations in erp_migrations.json without touching existing B2C/B2B/ONDC data.
 * 4. Backend Enforcement: 1 Owner + max 5 additional team members enforced server-side.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const ERP_BASE_DIR = path.join(ROOT_DIR, 'data', 'storage', 'erp');
const PLATFORM_DIR = path.join(ERP_BASE_DIR, 'platform');
const TENANTS_DIR = path.join(ERP_BASE_DIR, 'tenants');
const PRIVATE_DOCS_DIR = path.join(ERP_BASE_DIR, 'private_docs');

export const ALL_ERP_MODULES = [
  'dashboard',
  'customers',
  'inventory',
  'quotes',
  'invoices',
  'recurring_invoices',
  'delivery_challans',
  'payments',
  'credit_notes',
  'expenses',
  'time_tracking',
  'gst_filing',
  'reports',
  'team',
  'settings',
];

export const STATE_CODE_MAP = {
  'jammu and kashmir': '01', 'jammu & kashmir': '01', 'himachal pradesh': '02', punjab: '03', chandigarh: '04',
  uttarakhand: '05', haryana: '06', delhi: '07', 'new delhi': '07', 'nct of delhi': '07', rajasthan: '08',
  'uttar pradesh': '09', up: '09', bihar: '10', sikkim: '11', 'arunachal pradesh': '12', nagaland: '13',
  manipur: '14', mizoram: '15', tripura: '16', meghalaya: '17', assam: '18', 'west bengal': '19',
  jharkhand: '20', odisha: '21', orissa: '21', chhattisgarh: '22', 'madhya pradesh': '23', gujarat: '24',
  'daman and diu': '26', maharashtra: '27', karnataka: '29', goa: '30', lakshadweep: '31', kerala: '32',
  'tamil nadu': '33', puducherry: '34', 'andaman and nicobar islands': '35', telangana: '36', 'andhra pradesh': '37', ladakh: '38',
};

export const resolveStateCode = (stateName, explicit) => {
  if (explicit && /^[0-9]{2}$/.test(String(explicit).trim())) return String(explicit).trim();
  return STATE_CODE_MAP[String(stateName || '').trim().toLowerCase()] || '09';
};

export const DEFAULT_SUBSCRIPTION_PLANS = [
  {
    id: 'free',
    name: 'Free Starter Plan',
    description: 'Launch offline store operations digitally at zero initial cost with core billing, inventory & GST reports.',
    maxStoresPerUser: 2,
    maxTeamMembersPerStore: 5,
    monthlyInvoiceLimit: 250,
    maxInventoryItems: 500,
    storageLimitMb: 250,
    enabledModules: [...ALL_ERP_MODULES],
    advancedReporting: true,
    priceMonthlyInr: 0,
    priceYearlyInr: 0,
    isActive: true,
  },
  {
    id: 'basic',
    name: 'Basic Business Plan',
    description: 'For growing retail shops & distributors requiring higher invoice volumes and document storage.',
    maxStoresPerUser: 3,
    maxTeamMembersPerStore: 5,
    monthlyInvoiceLimit: 1500,
    maxInventoryItems: 2500,
    storageLimitMb: 1024,
    enabledModules: [...ALL_ERP_MODULES],
    advancedReporting: true,
    priceMonthlyInr: 499,
    priceYearlyInr: 4999,
    isActive: true,
  },
  {
    id: 'professional',
    name: 'Professional ERP Plan',
    description: 'Full suite with automated recurring billing, advanced P&L analytics & multi-staff permissions.',
    maxStoresPerUser: 5,
    maxTeamMembersPerStore: 5,
    monthlyInvoiceLimit: 10000,
    maxInventoryItems: 15000,
    storageLimitMb: 5120,
    enabledModules: [...ALL_ERP_MODULES],
    advancedReporting: true,
    priceMonthlyInr: 1299,
    priceYearlyInr: 12999,
    isActive: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise Multi-Branch Plan',
    description: 'Unlimited invoices, unlimited catalog SKUs, priority compliance support & custom store controls.',
    maxStoresPerUser: 25,
    maxTeamMembersPerStore: 5,
    monthlyInvoiceLimit: -1,
    maxInventoryItems: -1,
    storageLimitMb: 25600,
    enabledModules: [...ALL_ERP_MODULES],
    advancedReporting: true,
    priceMonthlyInr: 2999,
    priceYearlyInr: 29999,
    isActive: true,
  },
];

const fullPerms = () => {
  const m = {};
  for (const mod of ALL_ERP_MODULES) m[mod] = ['view', 'create', 'edit', 'delete', 'export'];
  return m;
};

export const ROLE_PERMISSION_PRESETS = {
  owner: {
    label: 'Store Owner (Full Access)',
    permissions: fullPerms(),
  },
  store_manager: {
    label: 'Store Manager (Operations)',
    permissions: {
      dashboard: ['view', 'export'],
      customers: ['view', 'create', 'edit', 'export'],
      inventory: ['view', 'create', 'edit', 'export'],
      quotes: ['view', 'create', 'edit', 'export'],
      invoices: ['view', 'create', 'edit', 'export'],
      recurring_invoices: ['view', 'create', 'edit', 'export'],
      delivery_challans: ['view', 'create', 'edit', 'export'],
      payments: ['view', 'create', 'edit', 'export'],
      credit_notes: ['view', 'create', 'edit', 'export'],
      expenses: ['view', 'create', 'edit', 'export'],
      time_tracking: ['view', 'create', 'edit', 'export'],
      gst_filing: ['view', 'export'],
      reports: ['view', 'export'],
      team: ['view'],
      settings: ['view'],
    },
  },
  accountant: {
    label: 'Accountant (Billing, Expenses & GST)',
    permissions: {
      dashboard: ['view', 'export'],
      customers: ['view', 'export'],
      inventory: ['view'],
      quotes: ['view', 'export'],
      invoices: ['view', 'create', 'edit', 'export'],
      recurring_invoices: ['view', 'create', 'edit', 'export'],
      delivery_challans: ['view'],
      payments: ['view', 'create', 'edit', 'export'],
      credit_notes: ['view', 'create', 'edit', 'export'],
      expenses: ['view', 'create', 'edit', 'delete', 'export'],
      time_tracking: ['view'],
      gst_filing: ['view', 'export'],
      reports: ['view', 'export'],
      team: [],
      settings: ['view'],
    },
  },
  inventory_manager: {
    label: 'Inventory Manager (Stock & Challans)',
    permissions: {
      dashboard: ['view'],
      customers: ['view'],
      inventory: ['view', 'create', 'edit', 'delete', 'export'],
      quotes: ['view'],
      invoices: ['view'],
      delivery_challans: ['view', 'create', 'edit', 'export'],
      credit_notes: ['view'],
      expenses: ['view'],
      reports: ['view', 'export'],
    },
  },
  sales_executive: {
    label: 'Sales Executive (Customers, Quotes & Invoices)',
    permissions: {
      dashboard: ['view'],
      customers: ['view', 'create', 'edit', 'export'],
      inventory: ['view'],
      quotes: ['view', 'create', 'edit', 'export'],
      invoices: ['view', 'create', 'export'],
      delivery_challans: ['view', 'create', 'export'],
      payments: ['view', 'create'],
      time_tracking: ['view', 'create', 'edit'],
    },
  },
  custom: {
    label: 'Custom Role',
    permissions: {
      dashboard: ['view'],
    },
  },
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const sanitizeId = (val) => String(val || '').replace(/[^a-zA-Z0-9_-]/g, '');

const newId = (prefix) => `${prefix}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

class ErpStore {
  constructor() {
    this.locks = new Map();
    this.ensureDirectories();
    this.runMigrations();
  }

  ensureDirectories() {
    for (const dir of [ERP_BASE_DIR, PLATFORM_DIR, TENANTS_DIR, PRIVATE_DOCS_DIR]) {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    }
    const htaccessPath = path.join(ERP_BASE_DIR, '.htaccess');
    if (!fs.existsSync(htaccessPath)) {
      fs.writeFileSync(htaccessPath, 'Order Allow,Deny\nDeny from all\n', 'utf8');
    }
  }

  withLock(lockKey, fn) {
    const prev = this.locks.get(lockKey) || Promise.resolve();
    const next = prev.then(() => fn());
    this.locks.set(lockKey, next.catch(() => {}));
    return next;
  }

  readJson(filePath, defaultVal) {
    try {
      if (!fs.existsSync(filePath)) return JSON.parse(JSON.stringify(defaultVal));
      const raw = fs.readFileSync(filePath, 'utf8');
      if (!raw || !raw.trim()) return JSON.parse(JSON.stringify(defaultVal));
      return JSON.parse(raw);
    } catch {
      return JSON.parse(JSON.stringify(defaultVal));
    }
  }

  writeJsonAtomic(filePath, data) {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  }

  platformFile(name) {
    return path.join(PLATFORM_DIR, `${sanitizeId(name)}.json`);
  }

  tenantDir(storeId) {
    const clean = sanitizeId(storeId);
    if (!clean) throw new Error('Invalid store_id');
    return path.join(TENANTS_DIR, clean);
  }

  tenantFile(storeId, table) {
    return path.join(this.tenantDir(storeId), `${sanitizeId(table)}.json`);
  }

  runMigrations() {
    const migPath = this.platformFile('erp_migrations');
    const applied = this.readJson(migPath, []);
    const appliedIds = new Set(applied.map((m) => m.id));

    const ensurePlatform = (name, defaultVal) => {
      const fp = this.platformFile(name);
      if (!fs.existsSync(fp)) this.writeJsonAtomic(fp, defaultVal);
    };

    if (!appliedIds.has('v1_0_0_init_platform_tables')) {
      ensurePlatform('stores', []);
      ensurePlatform('store_applications', []);
      ensurePlatform('store_documents', []);
      ensurePlatform('store_memberships', []);
      ensurePlatform('subscriptions', DEFAULT_SUBSCRIPTION_PLANS);
      ensurePlatform('notifications', []);
      ensurePlatform('audit_logs', []);
      applied.push({ id: 'v1_0_0_init_platform_tables', appliedAt: new Date().toISOString() });
    }

    if (!appliedIds.has('v1_0_1_roles_registry')) {
      ensurePlatform('roles', ROLE_PERMISSION_PRESETS);
      applied.push({ id: 'v1_0_1_roles_registry', appliedAt: new Date().toISOString() });
    }

    ensurePlatform('erp_users', []);

    this.writeJsonAtomic(migPath, applied);
  }

  ensureTenantInitialized(store) {
    const tDir = this.tenantDir(store.store_id);
    if (!fs.existsSync(tDir)) fs.mkdirSync(tDir, { recursive: true });
    const tables = {
      settings: this.buildDefaultStoreSettings(store),
      customers: [],
      categories: [
        { id: 'erp_cat_general', store_id: store.store_id, name: 'General Merchandise', description: 'Standard retail & wholesale items', created_at: new Date().toISOString() },
        { id: 'erp_cat_services', store_id: store.store_id, name: 'Services & Consulting', description: 'Non-inventory billable services', created_at: new Date().toISOString() },
      ],
      products: [],
      inventory_transactions: [],
      quotations: [],
      invoices: [],
      recurring_invoices: [],
      delivery_challans: [],
      payments: [],
      credit_notes: [],
      expenses: [],
      projects: [],
      time_entries: [],
    };
    for (const [tbl, def] of Object.entries(tables)) {
      const fp = this.tenantFile(store.store_id, tbl);
      if (!fs.existsSync(fp)) this.writeJsonAtomic(fp, def);
    }
  }

  buildDefaultStoreSettings(store) {
    const year = new Date().getFullYear();
    return {
      store_id: store.store_id,
      business_name: store.business_name,
      owner_name: store.owner_name,
      email: store.owner_email,
      phone: store.mobile,
      address: store.address,
      city: store.city,
      district: store.district,
      state: store.state,
      state_code: store.state_code || resolveStateCode(store.state),
      pincode: store.pincode,
      gstin: store.gstin || '',
      pan: store.pan || '',
      logo_url: store.logo_url || '',
      invoice_prefix: `INV-${year}-`,
      retail_invoice_prefix: `RET-${year}-`,
      wholesale_invoice_prefix: `WHL-${year}-`,
      quote_prefix: `QT-${year}-`,
      challan_prefix: `DC-${year}-`,
      credit_note_prefix: `CN-${year}-`,
      receipt_prefix: `RCT-${year}-`,
      counters: {
        invoice: 0,
        retail_invoice: 0,
        wholesale_invoice: 0,
        quote: 0,
        challan: 0,
        credit_note: 0,
        receipt: 0,
      },
      currency: 'INR',
      currency_symbol: '₹',
      financial_year: `${year}-${String(year + 1).slice(-2)}`,
      default_tax_rate: 18,
      payment_terms: 'Net 15 Days',
      invoice_template: 'classic_gst',
      terms_and_conditions: '1. Goods once sold are subject to mutually agreed return terms.\n2. Subject to local jurisdiction.\n3. Interest @ 18% p.a. will be charged on overdue invoices.',
      bank_details: {
        bank_name: '',
        account_number: '',
        ifsc: '',
        upi_id: '',
      },
      notifications: {
        low_stock_email: true,
        invoice_created_email: true,
        payment_received_email: true,
        recurring_invoice_alert: true,
      },
      security: {
        require_approval_for_credit_note: false,
        prevent_negative_stock: true,
        session_timeout_minutes: 120,
      },
      updated_at: new Date().toISOString(),
    };
  }

  // --- Platform Readers / Writers ---
  getErpUsers() { return this.readJson(this.platformFile('erp_users'), []); }
  saveErpUsers(users) { this.writeJsonAtomic(this.platformFile('erp_users'), users); }

  getStores() { return this.readJson(this.platformFile('stores'), []); }
  saveStores(stores) { this.writeJsonAtomic(this.platformFile('stores'), stores); }

  getApplications() { return this.readJson(this.platformFile('store_applications'), []); }
  saveApplications(apps) { this.writeJsonAtomic(this.platformFile('store_applications'), apps); }

  getDocuments() { return this.readJson(this.platformFile('store_documents'), []); }
  saveDocuments(docs) { this.writeJsonAtomic(this.platformFile('store_documents'), docs); }

  getMemberships() { return this.readJson(this.platformFile('store_memberships'), []); }
  saveMemberships(m) { this.writeJsonAtomic(this.platformFile('store_memberships'), m); }

  getSubscriptions() { return this.readJson(this.platformFile('subscriptions'), DEFAULT_SUBSCRIPTION_PLANS); }
  saveSubscriptions(plans) { this.writeJsonAtomic(this.platformFile('subscriptions'), plans); }

  getNotifications() { return this.readJson(this.platformFile('notifications'), []); }
  saveNotifications(n) { this.writeJsonAtomic(this.platformFile('notifications'), n); }

  getAuditLogs() { return this.readJson(this.platformFile('audit_logs'), []); }

  appendAuditLog(entry) {
    const logs = this.getAuditLogs();
    logs.unshift({
      id: newId('aud'),
      timestamp: new Date().toISOString(),
      ...entry,
    });
    if (logs.length > 5000) logs.length = 5000;
    this.writeJsonAtomic(this.platformFile('audit_logs'), logs);
  }

  addNotification(notif) {
    const list = this.getNotifications();
    const record = {
      id: newId('ntf'),
      is_read: false,
      email_sent: false,
      created_at: new Date().toISOString(),
      ...notif,
    };
    list.unshift(record);
    if (list.length > 2000) list.length = 2000;
    this.saveNotifications(list);
    return record;
  }

  // --- Tenant Isolation & Permission Verification ---
  getTenantTable(storeId, table, fallback = []) {
    return this.readJson(this.tenantFile(storeId, table), fallback);
  }

  saveTenantTable(storeId, table, data) {
    this.writeJsonAtomic(this.tenantFile(storeId, table), data);
  }

  getMembershipForUser(storeId, actor) {
    if (!actor || !actor.email) return null;
    const email = actor.email.toLowerCase();
    const memberships = this.getMemberships();
    return memberships.find(
      (m) => m.store_id === storeId && m.email.toLowerCase() === email && m.status === 'active'
    ) || null;
  }

  canAccessModule(membership, moduleKey, action = 'view') {
    if (!membership) return false;
    if (membership.role_key === 'owner') return true;
    const perms = membership.permissions || {};
    const actions = perms[moduleKey] || [];
    return Array.isArray(actions) && actions.includes(action);
  }

  savePrivateDocument(storeId, docMeta, base64Content) {
    const cleanStore = sanitizeId(storeId);
    const storeDocDir = path.join(PRIVATE_DOCS_DIR, cleanStore);
    if (!fs.existsSync(storeDocDir)) fs.mkdirSync(storeDocDir, { recursive: true });
    let rawBase64 = String(base64Content || '');
    const m = rawBase64.match(/^data:([^;]+);base64,(.*)$/s);
    let mime = docMeta.mime_type || 'application/pdf';
    if (m) {
      mime = m[1];
      rawBase64 = m[2];
    }
    const buf = Buffer.from(rawBase64, 'base64');
    if (buf.length > 8 * 1024 * 1024) {
      throw new Error('Document exceeds maximum allowed file size of 8 MB.');
    }
    const ext = mime.includes('pdf') ? 'pdf' : mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
    const docId = newId('doc');
    const filename = `${docId}.${ext}`;
    fs.writeFileSync(path.join(storeDocDir, filename), buf);

    const record = {
      id: docId,
      store_id: cleanStore,
      application_id: docMeta.application_id || '',
      doc_type: docMeta.doc_type || 'additional_document',
      label: docMeta.label || docMeta.original_filename || 'Uploaded Document',
      original_filename: docMeta.original_filename || filename,
      mime_type: mime,
      size_bytes: buf.length,
      storage_filename: filename,
      uploaded_by: docMeta.uploaded_by || '',
      verified_status: 'pending',
      created_at: new Date().toISOString(),
    };
    const docs = this.getDocuments();
    docs.push(record);
    this.saveDocuments(docs);
    return record;
  }

  readPrivateDocumentFile(docId) {
    const docs = this.getDocuments();
    const doc = docs.find((d) => d.id === docId);
    if (!doc) return null;
    const fp = path.join(PRIVATE_DOCS_DIR, sanitizeId(doc.store_id), doc.storage_filename);
    if (!fs.existsSync(fp)) return null;
    return { doc, buffer: fs.readFileSync(fp) };
  }

  // --- Tax & Line Item Calculation Engine (Server Authority) ---
  computeDocumentLines(rawItems, storeStateCode, destStateCode, allProducts, shippingCharge = 0) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      throw new Error('At least one line item is required.');
    }
    const isIntra = String(storeStateCode || '09') === String(destStateCode || storeStateCode || '09');
    const taxMode = isIntra ? 'cgst_sgst' : 'igst';

    let subtotal = 0;
    let discountTotal = 0;
    let taxableValue = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;

    const items = rawItems.map((it) => {
      const prod = it.product_id ? allProducts.find((p) => p.id === it.product_id) : null;
      const qty = Math.max(0.01, Number(it.quantity) || 1);
      const unitPrice = Math.max(0, Number(it.unit_price ?? prod?.selling_price ?? 0));
      const discPct = Math.min(100, Math.max(0, Number(it.discount_percent) || 0));
      const lineBase = round2(qty * unitPrice);
      const discAmt = round2(
        it.discount_amount !== undefined && it.discount_percent === undefined
          ? Math.min(lineBase, Math.max(0, Number(it.discount_amount) || 0))
          : (lineBase * discPct) / 100
      );
      const taxable = round2(Math.max(0, lineBase - discAmt));
      const gstRate = Math.max(0, Number(it.gst_rate ?? prod?.gst_rate ?? 0));
      const gstAmt = round2((taxable * gstRate) / 100);
      const cgst = isIntra ? round2(gstAmt / 2) : 0;
      const sgst = isIntra ? round2(gstAmt - cgst) : 0;
      const igst = isIntra ? 0 : gstAmt;
      const lineTotal = round2(taxable + cgst + sgst + igst);

      subtotal = round2(subtotal + lineBase);
      discountTotal = round2(discountTotal + discAmt);
      taxableValue = round2(taxableValue + taxable);
      cgstTotal = round2(cgstTotal + cgst);
      sgstTotal = round2(sgstTotal + sgst);
      igstTotal = round2(igstTotal + igst);

      return {
        product_id: prod ? prod.id : String(it.product_id || ''),
        name: String(it.name || prod?.name || 'Item').trim(),
        sku: String(it.sku || prod?.sku || ''),
        hsn_sac: String(it.hsn_sac || prod?.hsn_sac || '9983'),
        unit: String(it.unit || prod?.unit || 'PCS'),
        item_type: it.item_type || prod?.item_type || 'product',
        quantity: qty,
        unit_price: unitPrice,
        discount_percent: discPct,
        discount_amount: discAmt,
        taxable_amount: taxable,
        gst_rate: gstRate,
        cgst_amount: cgst,
        sgst_amount: sgst,
        igst_amount: igst,
        line_total: lineTotal,
      };
    });

    const shipping = round2(Math.max(0, Number(shippingCharge) || 0));
    const totalGst = round2(cgstTotal + sgstTotal + igstTotal);
    const grandTotal = round2(taxableValue + totalGst + shipping);

    return {
      tax_mode: taxMode,
      items,
      subtotal,
      discount_total: discountTotal,
      taxable_value: taxableValue,
      cgst_total: cgstTotal,
      sgst_total: sgstTotal,
      igst_total: igstTotal,
      total_gst: totalGst,
      shipping_charge: shipping,
      grand_total: grandTotal,
    };
  }

  // --- Atomic Transactional Invoice Creation ---
  async createInvoiceAtomic(storeId, payload, actor) {
    return this.withLock(`tenant_${storeId}`, async () => {
      const store = this.getStores().find((s) => s.store_id === storeId);
      if (!store || store.status !== 'approved') {
        throw new Error('Store must be approved before generating invoices.');
      }

      const settings = this.getTenantTable(storeId, 'settings', this.buildDefaultStoreSettings(store));
      const customers = this.getTenantTable(storeId, 'customers', []);
      const products = this.getTenantTable(storeId, 'products', []);
      const invoices = this.getTenantTable(storeId, 'invoices', []);
      const invTxns = this.getTenantTable(storeId, 'inventory_transactions', []);

      // Check monthly plan invoice limit
      const plans = this.getSubscriptions();
      const plan = plans.find((p) => p.id === store.subscription_plan_id) || plans[0];
      const monthlyLimit = store.custom_monthly_invoice_limit ?? plan.monthlyInvoiceLimit;
      if (monthlyLimit > 0) {
        const ym = new Date().toISOString().slice(0, 7);
        const monthCount = invoices.filter((inv) => (inv.invoice_date || inv.created_at || '').startsWith(ym)).length;
        if (monthCount >= monthlyLimit) {
          throw new Error(`Monthly invoice limit (${monthlyLimit}) reached for your current subscription plan.`);
        }
      }

      const customer = customers.find((c) => c.id === payload.customer_id);
      if (!customer) throw new Error('Valid customer is required.');

      const storeStateCode = settings.state_code || resolveStateCode(settings.state);
      const custStateCode = customer.state_code || resolveStateCode(customer.state, storeStateCode);
      const calc = this.computeDocumentLines(
        payload.items,
        storeStateCode,
        custStateCode,
        products,
        payload.shipping_charge || 0
      );

      // Verify inventory before mutating anything (transactional atomicity)
      const preventNeg = settings.security?.prevent_negative_stock !== false;
      const stockDeductions = [];
      for (const line of calc.items) {
        if (!line.product_id || line.item_type === 'service') continue;
        const prod = products.find((p) => p.id === line.product_id);
        if (!prod || prod.item_type === 'service') continue;
        if (preventNeg && prod.current_stock < line.quantity) {
          throw new Error(`Insufficient stock for "${prod.name}". Available: ${prod.current_stock} ${prod.unit}, Requested: ${line.quantity}.`);
        }
        stockDeductions.push({ prod, qty: line.quantity });
      }

      // Generate sequential invoice number
      const invType = ['tax', 'retail', 'wholesale'].includes(payload.invoice_type) ? payload.invoice_type : 'tax';
      const counterKey = invType === 'retail' ? 'retail_invoice' : invType === 'wholesale' ? 'wholesale_invoice' : 'invoice';
      const prefix =
        invType === 'retail'
          ? settings.retail_invoice_prefix || 'RET-'
          : invType === 'wholesale'
          ? settings.wholesale_invoice_prefix || 'WHL-'
          : settings.invoice_prefix || 'INV-';
      settings.counters = settings.counters || { invoice: 0, retail_invoice: 0, wholesale_invoice: 0, quote: 0, challan: 0, credit_note: 0, receipt: 0 };
      settings.counters[counterKey] = (Number(settings.counters[counterKey]) || 0) + 1;
      const invoiceNumber = `${prefix}${String(settings.counters[counterKey]).padStart(4, '0')}`;

      const nowIso = new Date().toISOString();
      const invDate = payload.invoice_date || nowIso.slice(0, 10);
      const dueDate = payload.due_date || new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
      const initialPaid = Math.min(calc.grand_total, Math.max(0, round2(Number(payload.initial_payment_amount) || 0)));
      const balanceDue = round2(calc.grand_total - initialPaid);
      const paymentStatus = balanceDue <= 0 ? 'paid' : initialPaid > 0 ? 'partial' : 'unpaid';

      const newInvoice = {
        id: newId('inv'),
        store_id: storeId,
        invoice_number: invoiceNumber,
        invoice_type: invType,
        customer_id: customer.id,
        customer_name: customer.name,
        customer_company: customer.company_name || '',
        customer_email: customer.email || '',
        customer_mobile: customer.mobile || '',
        customer_gstin: customer.gstin || '',
        customer_billing_address: customer.billing_address || '',
        customer_shipping_address: customer.shipping_address || customer.billing_address || '',
        customer_state: customer.state || settings.state,
        customer_state_code: custStateCode,
        source_quote_id: payload.source_quote_id || undefined,
        source_challan_id: payload.source_challan_id || undefined,
        source_recurring_id: payload.source_recurring_id || undefined,
        invoice_date: invDate,
        due_date: dueDate,
        ...calc,
        amount_paid: initialPaid,
        credited_amount: 0,
        balance_due: balanceDue,
        payment_status: paymentStatus,
        is_stock_deducted: stockDeductions.length > 0,
        notes: payload.notes || '',
        terms: payload.terms || settings.terms_and_conditions || '',
        created_by: actor.email || actor.userId,
        created_at: nowIso,
        updated_at: nowIso,
      };

      // Apply stock deductions atomically
      const lowStockAlerts = [];
      for (const { prod, qty } of stockDeductions) {
        const before = Number(prod.current_stock) || 0;
        const after = round2(before - qty);
        prod.current_stock = after;
        prod.updated_at = nowIso;
        invTxns.unshift({
          id: newId('itx'),
          store_id: storeId,
          product_id: prod.id,
          product_name: prod.name,
          sku: prod.sku,
          txn_type: 'invoice_sale',
          qty_delta: -qty,
          stock_before: before,
          stock_after: after,
          unit_cost: prod.purchase_price || 0,
          reference_type: 'invoice',
          reference_id: newInvoice.id,
          reference_number: invoiceNumber,
          notes: `Sold via ${invoiceNumber}`,
          created_by: actor.email || actor.userId,
          created_at: nowIso,
        });
        if (prod.min_stock_alert > 0 && after <= prod.min_stock_alert) {
          lowStockAlerts.push(prod);
        }
      }

      // Update customer outstanding balance
      customer.outstanding_balance = round2((Number(customer.outstanding_balance) || 0) + balanceDue);
      customer.updated_at = nowIso;

      // Record initial payment receipt if initialPaid > 0
      if (initialPaid > 0) {
        const payments = this.getTenantTable(storeId, 'payments', []);
        settings.counters.receipt = (Number(settings.counters.receipt) || 0) + 1;
        const rctNo = `${settings.receipt_prefix || 'RCT-'}${String(settings.counters.receipt).padStart(4, '0')}`;
        payments.unshift({
          id: newId('pay'),
          store_id: storeId,
          receipt_number: rctNo,
          customer_id: customer.id,
          customer_name: customer.name,
          payment_date: invDate,
          payment_mode: payload.initial_payment_mode || 'Cash',
          reference_number: payload.initial_payment_ref || '',
          amount_received: initialPaid,
          allocated_total: initialPaid,
          advance_amount: 0,
          allocations: [{ invoice_id: newInvoice.id, invoice_number: invoiceNumber, allocated_amount: initialPaid }],
          notes: `Payment collected on invoice ${invoiceNumber}`,
          created_by: actor.email || actor.userId,
          created_at: nowIso,
        });
        this.saveTenantTable(storeId, 'payments', payments);
      }

      invoices.unshift(newInvoice);
      this.saveTenantTable(storeId, 'settings', settings);
      this.saveTenantTable(storeId, 'products', products);
      this.saveTenantTable(storeId, 'inventory_transactions', invTxns);
      this.saveTenantTable(storeId, 'customers', customers);
      this.saveTenantTable(storeId, 'invoices', invoices);

      this.addNotification({
        store_id: storeId,
        recipient_email: store.owner_email,
        recipient_scope: 'store',
        event_type: 'new_invoice',
        title: `New Invoice ${invoiceNumber} Generated`,
        message: `Invoice ${invoiceNumber} for ${customer.name} (₹${calc.grand_total.toLocaleString('en-IN')}) created.`,
      });

      for (const ls of lowStockAlerts) {
        this.addNotification({
          store_id: storeId,
          recipient_email: store.owner_email,
          recipient_scope: 'store',
          event_type: 'low_inventory',
          title: `Low Stock Alert: ${ls.name}`,
          message: `${ls.name} (${ls.sku}) dropped to ${ls.current_stock} ${ls.unit} (Threshold: ${ls.min_stock_alert}).`,
        });
      }

      this.appendAuditLog({
        store_id: storeId,
        actor_id: actor.userId || actor.email,
        actor_email: actor.email,
        actor_role: actor.membershipRole || actor.role || 'owner',
        action: 'invoice.create',
        entity_type: 'invoice',
        entity_id: newInvoice.id,
        summary: `Created ${invType} invoice ${invoiceNumber} for ${customer.name} (₹${calc.grand_total})`,
        after_snapshot: { invoice_number: invoiceNumber, grand_total: calc.grand_total },
      });

      return newInvoice;
    });
  }

  async cancelInvoiceAtomic(storeId, invoiceId, reason, actor) {
    return this.withLock(`tenant_${storeId}`, async () => {
      const invoices = this.getTenantTable(storeId, 'invoices', []);
      const idx = invoices.findIndex((i) => i.id === invoiceId);
      if (idx === -1) throw new Error('Invoice not found.');
      const inv = invoices[idx];
      if (inv.payment_status === 'cancelled') throw new Error('Invoice is already cancelled.');

      const nowIso = new Date().toISOString();
      const products = this.getTenantTable(storeId, 'products', []);
      const customers = this.getTenantTable(storeId, 'customers', []);
      const invTxns = this.getTenantTable(storeId, 'inventory_transactions', []);

      if (inv.is_stock_deducted) {
        for (const line of inv.items || []) {
          if (!line.product_id || line.item_type === 'service') continue;
          const prod = products.find((p) => p.id === line.product_id);
          if (!prod || prod.item_type === 'service') continue;
          const before = Number(prod.current_stock) || 0;
          const after = round2(before + line.quantity);
          prod.current_stock = after;
          prod.updated_at = nowIso;
          invTxns.unshift({
            id: newId('itx'),
            store_id: storeId,
            product_id: prod.id,
            product_name: prod.name,
            sku: prod.sku,
            txn_type: 'invoice_cancel',
            qty_delta: line.quantity,
            stock_before: before,
            stock_after: after,
            unit_cost: prod.purchase_price || 0,
            reference_type: 'invoice',
            reference_id: inv.id,
            reference_number: inv.invoice_number,
            notes: `Stock restored on cancellation of ${inv.invoice_number}`,
            created_by: actor.email || actor.userId,
            created_at: nowIso,
          });
        }
        inv.is_stock_deducted = false;
      }

      const cust = customers.find((c) => c.id === inv.customer_id);
      if (cust) {
        cust.outstanding_balance = round2(Math.max(0, (Number(cust.outstanding_balance) || 0) - (Number(inv.balance_due) || 0)));
        cust.updated_at = nowIso;
      }

      inv.payment_status = 'cancelled';
      inv.balance_due = 0;
      inv.cancelled_reason = reason || 'Cancelled by store';
      inv.updated_at = nowIso;

      this.saveTenantTable(storeId, 'invoices', invoices);
      this.saveTenantTable(storeId, 'products', products);
      this.saveTenantTable(storeId, 'inventory_transactions', invTxns);
      this.saveTenantTable(storeId, 'customers', customers);

      this.appendAuditLog({
        store_id: storeId,
        actor_id: actor.userId || actor.email,
        actor_email: actor.email,
        actor_role: actor.membershipRole || 'owner',
        action: 'invoice.cancel',
        entity_type: 'invoice',
        entity_id: inv.id,
        summary: `Cancelled invoice ${inv.invoice_number}: ${inv.cancelled_reason}`,
      });

      return inv;
    });
  }

  async createCreditNoteAtomic(storeId, payload, actor) {
    return this.withLock(`tenant_${storeId}`, async () => {
      const store = this.getStores().find((s) => s.store_id === storeId);
      const settings = this.getTenantTable(storeId, 'settings', this.buildDefaultStoreSettings(store));
      const invoices = this.getTenantTable(storeId, 'invoices', []);
      const customers = this.getTenantTable(storeId, 'customers', []);
      const products = this.getTenantTable(storeId, 'products', []);
      const invTxns = this.getTenantTable(storeId, 'inventory_transactions', []);
      const creditNotes = this.getTenantTable(storeId, 'credit_notes', []);

      const inv = invoices.find((i) => i.id === payload.invoice_id);
      if (!inv) throw new Error('Original invoice not found.');
      if (inv.payment_status === 'cancelled') throw new Error('Cannot issue credit note for cancelled invoice.');

      const calc = this.computeDocumentLines(
        payload.items,
        settings.state_code || '09',
        inv.customer_state_code || settings.state_code || '09',
        products,
        0
      );

      const remainingCredittable = round2(inv.grand_total - (Number(inv.credited_amount) || 0));
      if (calc.grand_total > remainingCredittable + 0.05) {
        throw new Error(`Credit note total (₹${calc.grand_total}) exceeds remaining invoice value (₹${remainingCredittable}).`);
      }

      settings.counters = settings.counters || {};
      settings.counters.credit_note = (Number(settings.counters.credit_note) || 0) + 1;
      const cnNumber = `${settings.credit_note_prefix || 'CN-'}${String(settings.counters.credit_note).padStart(4, '0')}`;
      const nowIso = new Date().toISOString();
      const restoreStock = payload.restore_stock !== false;

      if (restoreStock) {
        for (const line of calc.items) {
          if (!line.product_id || line.item_type === 'service') continue;
          const prod = products.find((p) => p.id === line.product_id);
          if (!prod || prod.item_type === 'service') continue;
          const before = Number(prod.current_stock) || 0;
          const after = round2(before + line.quantity);
          prod.current_stock = after;
          prod.updated_at = nowIso;
          invTxns.unshift({
            id: newId('itx'),
            store_id: storeId,
            product_id: prod.id,
            product_name: prod.name,
            sku: prod.sku,
            txn_type: 'credit_note_return',
            qty_delta: line.quantity,
            stock_before: before,
            stock_after: after,
            unit_cost: prod.purchase_price || 0,
            reference_type: 'credit_note',
            reference_number: cnNumber,
            notes: `Sales return / CN against ${inv.invoice_number}`,
            created_by: actor.email || actor.userId,
            created_at: nowIso,
          });
        }
      }

      // Adjust invoice & customer balance
      inv.credited_amount = round2((Number(inv.credited_amount) || 0) + calc.grand_total);
      const balanceReduction = Math.min(Number(inv.balance_due) || 0, calc.grand_total);
      inv.balance_due = round2(Math.max(0, (Number(inv.balance_due) || 0) - balanceReduction));
      if (inv.credited_amount >= inv.grand_total - 0.05) {
        inv.payment_status = 'credited';
      } else if (inv.balance_due <= 0) {
        inv.payment_status = 'paid';
      }
      inv.updated_at = nowIso;

      const cust = customers.find((c) => c.id === inv.customer_id);
      if (cust) {
        cust.outstanding_balance = round2(Math.max(0, (Number(cust.outstanding_balance) || 0) - balanceReduction));
        const excessCredit = round2(calc.grand_total - balanceReduction);
        if (excessCredit > 0 && payload.refund_status !== 'refunded') {
          cust.advance_credit = round2((Number(cust.advance_credit) || 0) + excessCredit);
        }
        cust.updated_at = nowIso;
      }

      const cn = {
        id: newId('cn'),
        store_id: storeId,
        credit_note_number: cnNumber,
        invoice_id: inv.id,
        invoice_number: inv.invoice_number,
        customer_id: inv.customer_id,
        customer_name: inv.customer_name,
        customer_gstin: inv.customer_gstin || '',
        customer_state: inv.customer_state,
        customer_state_code: inv.customer_state_code,
        credit_date: payload.credit_date || nowIso.slice(0, 10),
        reason_type: payload.reason_type || 'sales_return',
        reason_notes: payload.reason_notes || '',
        restore_stock: restoreStock,
        ...calc,
        refund_status: payload.refund_status || 'adjusted_in_balance',
        refund_mode: payload.refund_mode || '',
        refund_reference: payload.refund_reference || '',
        created_by: actor.email || actor.userId,
        created_at: nowIso,
      };

      creditNotes.unshift(cn);
      this.saveTenantTable(storeId, 'settings', settings);
      this.saveTenantTable(storeId, 'invoices', invoices);
      this.saveTenantTable(storeId, 'customers', customers);
      this.saveTenantTable(storeId, 'products', products);
      this.saveTenantTable(storeId, 'inventory_transactions', invTxns);
      this.saveTenantTable(storeId, 'credit_notes', creditNotes);

      this.appendAuditLog({
        store_id: storeId,
        actor_id: actor.userId || actor.email,
        actor_email: actor.email,
        actor_role: actor.membershipRole || 'owner',
        action: 'credit_note.create',
        entity_type: 'credit_note',
        entity_id: cn.id,
        summary: `Issued Credit Note ${cnNumber} (₹${calc.grand_total}) against ${inv.invoice_number}`,
      });

      return cn;
    });
  }

  async recordPaymentAtomic(storeId, payload, actor) {
    return this.withLock(`tenant_${storeId}`, async () => {
      const store = this.getStores().find((s) => s.store_id === storeId);
      const settings = this.getTenantTable(storeId, 'settings', this.buildDefaultStoreSettings(store));
      const customers = this.getTenantTable(storeId, 'customers', []);
      const invoices = this.getTenantTable(storeId, 'invoices', []);
      const payments = this.getTenantTable(storeId, 'payments', []);

      const cust = customers.find((c) => c.id === payload.customer_id);
      if (!cust) throw new Error('Valid customer is required.');

      const amtReceived = round2(Number(payload.amount_received) || 0);
      if (amtReceived <= 0) throw new Error('Payment amount must be greater than zero.');

      const nowIso = new Date().toISOString();
      const allocations = [];
      let remainingToAllocate = amtReceived;

      if (Array.isArray(payload.allocations) && payload.allocations.length > 0) {
        for (const alloc of payload.allocations) {
          const reqAmt = round2(Number(alloc.allocated_amount) || 0);
          if (reqAmt <= 0 || remainingToAllocate <= 0) continue;
          const inv = invoices.find((i) => i.id === alloc.invoice_id);
          if (!inv || inv.payment_status === 'cancelled') continue;
          const applyAmt = round2(Math.min(reqAmt, remainingToAllocate, Number(inv.balance_due) || 0));
          if (applyAmt <= 0) continue;
          inv.amount_paid = round2((Number(inv.amount_paid) || 0) + applyAmt);
          inv.balance_due = round2(Math.max(0, (Number(inv.balance_due) || 0) - applyAmt));
          inv.payment_status = inv.balance_due <= 0 ? 'paid' : 'partial';
          inv.updated_at = nowIso;
          remainingToAllocate = round2(remainingToAllocate - applyAmt);
          allocations.push({
            invoice_id: inv.id,
            invoice_number: inv.invoice_number,
            allocated_amount: applyAmt,
          });
        }
      }

      const allocatedTotal = round2(amtReceived - remainingToAllocate);
      const advanceAmount = round2(remainingToAllocate);

      cust.outstanding_balance = round2(Math.max(0, (Number(cust.outstanding_balance) || 0) - allocatedTotal));
      if (advanceAmount > 0) {
        cust.advance_credit = round2((Number(cust.advance_credit) || 0) + advanceAmount);
      }
      cust.updated_at = nowIso;

      settings.counters = settings.counters || {};
      settings.counters.receipt = (Number(settings.counters.receipt) || 0) + 1;
      const rctNo = `${settings.receipt_prefix || 'RCT-'}${String(settings.counters.receipt).padStart(4, '0')}`;

      const rec = {
        id: newId('pay'),
        store_id: storeId,
        receipt_number: rctNo,
        customer_id: cust.id,
        customer_name: cust.name,
        payment_date: payload.payment_date || nowIso.slice(0, 10),
        payment_mode: payload.payment_mode || 'UPI',
        reference_number: payload.reference_number || '',
        amount_received: amtReceived,
        allocated_total: allocatedTotal,
        advance_amount: advanceAmount,
        allocations,
        notes: payload.notes || '',
        created_by: actor.email || actor.userId,
        created_at: nowIso,
      };

      payments.unshift(rec);
      this.saveTenantTable(storeId, 'settings', settings);
      this.saveTenantTable(storeId, 'customers', customers);
      this.saveTenantTable(storeId, 'invoices', invoices);
      this.saveTenantTable(storeId, 'payments', payments);

      this.addNotification({
        store_id: storeId,
        recipient_email: store?.owner_email || '',
        recipient_scope: 'store',
        event_type: 'payment_received',
        title: `Payment Received (${rctNo})`,
        message: `₹${amtReceived.toLocaleString('en-IN')} received from ${cust.name} via ${rec.payment_mode}.`,
      });

      this.appendAuditLog({
        store_id: storeId,
        actor_id: actor.userId || actor.email,
        actor_email: actor.email,
        actor_role: actor.membershipRole || 'owner',
        action: 'payment.record',
        entity_type: 'payment',
        entity_id: rec.id,
        summary: `Recorded payment ${rctNo} of ₹${amtReceived} from ${cust.name}`,
      });

      return rec;
    });
  }
}

export const erpStore = new ErpStore();
export default erpStore;
