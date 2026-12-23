/**
 * KOGNITI MINDS — Multi-Store Management & Business ERP Schema Types
 * Strict multi-tenant SaaS ERP contracts shared across frontend and backend.
 */

export type StoreApplicationStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'additional_info_required'
  | 'suspended';

export type BusinessCategoryType = 'Retail' | 'Wholesale' | 'Distributor' | 'Manufacturer' | 'Other';

export type ErpRoleKey =
  | 'owner'
  | 'store_manager'
  | 'accountant'
  | 'inventory_manager'
  | 'sales_executive'
  | 'custom';

export type ErpModuleKey =
  | 'dashboard'
  | 'customers'
  | 'inventory'
  | 'quotes'
  | 'invoices'
  | 'recurring_invoices'
  | 'delivery_challans'
  | 'payments'
  | 'credit_notes'
  | 'expenses'
  | 'time_tracking'
  | 'gst_filing'
  | 'reports'
  | 'team'
  | 'settings';

export type ErpPermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'export';

export type ErpPermissionsMap = Partial<Record<ErpModuleKey, ErpPermissionAction[]>>;

export interface SubscriptionPlan {
  id: 'free' | 'basic' | 'professional' | 'enterprise' | string;
  name: string;
  description: string;
  maxStoresPerUser: number;
  maxTeamMembersPerStore: number; // Backend caps additional members at <= 5
  monthlyInvoiceLimit: number; // -1 for unlimited
  maxInventoryItems: number; // -1 for unlimited
  storageLimitMb: number;
  enabledModules: ErpModuleKey[];
  advancedReporting: boolean;
  priceMonthlyInr: number; // Configurable by Super Admin (not hardcoded to fixed pricing)
  priceYearlyInr: number;
  isActive: boolean;
  updatedAt?: string;
}

export interface OfflineStore {
  store_id: string;
  store_code: string;
  owner_user_id: string;
  owner_name: string;
  owner_email: string;
  mobile: string;
  business_name: string;
  business_category: string;
  business_type: BusinessCategoryType;
  address: string;
  state: string;
  state_code: string;
  district: string;
  city: string;
  pincode: string;
  gstin?: string;
  pan?: string;
  logo_doc_id?: string;
  logo_url?: string;
  description?: string;
  status: StoreApplicationStatus;
  subscription_plan_id: string;
  subscription_expires_at?: string;
  custom_max_team_members?: number;
  custom_monthly_invoice_limit?: number;
  custom_max_inventory_items?: number;
  enabled_modules?: ErpModuleKey[];
  rejection_reason?: string;
  additional_info_note?: string;
  approved_by?: string;
  approved_at?: string;
  created_at: string;
  updated_at: string;
}

export interface StoreDocument {
  id: string;
  store_id: string;
  application_id?: string;
  doc_type: 'gst_certificate' | 'msme_udyam' | 'business_registration' | 'store_logo' | 'additional_document';
  label: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string;
  verified_status: 'pending' | 'verified' | 'rejected';
  created_at: string;
}

export interface StoreApplication {
  id: string;
  store_id: string;
  applicant_user_id: string;
  applicant_email: string;
  status: StoreApplicationStatus;
  submitted_snapshot: Record<string, any>;
  document_ids: string[];
  reviewer_admin_id?: string;
  reviewer_notes?: string;
  rejection_reason?: string;
  additional_info_request?: string;
  resubmission_count: number;
  history: {
    status: StoreApplicationStatus;
    actor: string;
    note?: string;
    timestamp: string;
  }[];
  created_at: string;
  updated_at: string;
}

export interface StoreMembership {
  id: string;
  store_id: string;
  user_id: string;
  full_name: string;
  email: string;
  mobile: string;
  role_key: ErpRoleKey;
  role_label: string;
  permissions: ErpPermissionsMap;
  status: 'invited' | 'active' | 'deactivated';
  hasPassword?: boolean;
  needs_password_setup?: boolean;
  invited_by: string;
  invited_at: string;
  accepted_at?: string;
  last_active_at?: string;
  access_reset_at?: string;
}

export interface ErpAuthSession {
  userId: string;
  email: string;
  full_name: string;
  mobile?: string;
  accountType: 'owner' | 'staff';
  storeId?: string;
  storeCode?: string;
  storeName?: string;
  roleKey?: ErpRoleKey;
  roleLabel?: string;
  token: string;
  loggedInAt: string;
}

export interface ErpStoreSettings {
  store_id: string;
  business_name: string;
  owner_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  district: string;
  state: string;
  state_code: string;
  pincode: string;
  gstin: string;
  pan: string;
  logo_url: string;
  invoice_prefix: string;
  retail_invoice_prefix: string;
  wholesale_invoice_prefix: string;
  quote_prefix: string;
  challan_prefix: string;
  credit_note_prefix: string;
  receipt_prefix: string;
  counters: {
    invoice: number;
    retail_invoice: number;
    wholesale_invoice: number;
    quote: number;
    challan: number;
    credit_note: number;
    receipt: number;
  };
  currency: string;
  currency_symbol: string;
  financial_year: string;
  default_tax_rate: number;
  payment_terms: string;
  invoice_template: 'classic_gst' | 'modern_indigo' | 'compact_retail';
  terms_and_conditions: string;
  bank_details: {
    bank_name: string;
    account_number: string;
    ifsc: string;
    upi_id: string;
  };
  notifications: {
    low_stock_email: boolean;
    invoice_created_email: boolean;
    payment_received_email: boolean;
    recurring_invoice_alert: boolean;
  };
  security: {
    require_approval_for_credit_note: boolean;
    prevent_negative_stock: boolean;
    session_timeout_minutes: number;
  };
  updated_at: string;
}

export interface ErpCustomer {
  id: string;
  store_id: string;
  name: string;
  company_name?: string;
  mobile: string;
  email?: string;
  billing_address: string;
  shipping_address?: string;
  state: string;
  state_code: string;
  pincode?: string;
  gstin?: string;
  customer_type: 'retail' | 'wholesale' | 'corporate' | 'distributor';
  opening_balance: number;
  outstanding_balance: number;
  advance_credit: number;
  notes?: string;
  status: 'active' | 'archived';
  created_at: string;
  updated_at: string;
}

export interface ErpCategory {
  id: string;
  store_id: string;
  name: string;
  description?: string;
  created_at: string;
}

export interface ErpProductVariant {
  id: string;
  name: string;
  sku?: string;
  stock: number;
  selling_price: number;
}

export interface ErpProduct {
  id: string;
  store_id: string;
  item_type: 'product' | 'service';
  name: string;
  sku: string;
  barcode?: string;
  image_url?: string;
  category_id?: string;
  category_name: string;
  brand?: string;
  hsn_sac: string;
  gst_rate: number;
  purchase_price: number;
  selling_price: number;
  wholesale_price: number;
  retail_price: number;
  opening_stock: number;
  current_stock: number;
  min_stock_alert: number;
  unit: string;
  variants?: ErpProductVariant[];
  description?: string;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

export interface ErpInventoryTransaction {
  id: string;
  store_id: string;
  product_id: string;
  product_name: string;
  sku?: string;
  txn_type:
    | 'opening'
    | 'stock_in'
    | 'stock_out'
    | 'adjustment'
    | 'invoice_sale'
    | 'invoice_cancel'
    | 'credit_note_return';
  qty_delta: number;
  stock_before: number;
  stock_after: number;
  unit_cost: number;
  reference_type?: string;
  reference_id?: string;
  reference_number?: string;
  notes?: string;
  created_by: string;
  created_at: string;
}

export interface ErpLineItem {
  product_id: string;
  name: string;
  sku?: string;
  hsn_sac: string;
  unit: string;
  item_type: 'product' | 'service';
  quantity: number;
  unit_price: number;
  discount_percent: number;
  discount_amount: number;
  taxable_amount: number;
  gst_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  line_total: number;
}

export interface ErpQuotation {
  id: string;
  store_id: string;
  quote_number: string;
  customer_id: string;
  customer_name: string;
  customer_company?: string;
  customer_email?: string;
  customer_mobile?: string;
  customer_gstin?: string;
  customer_state: string;
  customer_state_code: string;
  customer_address?: string;
  quote_date: string;
  valid_until: string;
  tax_mode: 'cgst_sgst' | 'igst';
  items: ErpLineItem[];
  subtotal: number;
  discount_total: number;
  taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  shipping_charge: number;
  grand_total: number;
  status: 'draft' | 'sent' | 'accepted' | 'declined' | 'expired' | 'converted';
  converted_invoice_id?: string;
  converted_invoice_number?: string;
  notes?: string;
  terms?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ErpInvoice {
  id: string;
  store_id: string;
  invoice_number: string;
  invoice_type: 'tax' | 'retail' | 'wholesale';
  customer_id: string;
  customer_name: string;
  customer_company?: string;
  customer_email?: string;
  customer_mobile?: string;
  customer_gstin?: string;
  customer_billing_address?: string;
  customer_shipping_address?: string;
  customer_state: string;
  customer_state_code: string;
  source_quote_id?: string;
  source_challan_id?: string;
  source_recurring_id?: string;
  invoice_date: string;
  due_date: string;
  tax_mode: 'cgst_sgst' | 'igst';
  items: ErpLineItem[];
  subtotal: number;
  discount_total: number;
  taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  total_gst: number;
  shipping_charge: number;
  grand_total: number;
  amount_paid: number;
  credited_amount: number;
  balance_due: number;
  payment_status: 'unpaid' | 'partial' | 'paid' | 'overdue' | 'cancelled' | 'credited';
  is_stock_deducted: boolean;
  notes?: string;
  terms?: string;
  cancelled_reason?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ErpRecurringInvoice {
  id: string;
  store_id: string;
  template_name: string;
  customer_id: string;
  customer_name: string;
  invoice_type: 'tax' | 'retail' | 'wholesale';
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  start_date: string;
  next_run_date: string;
  end_date?: string;
  payment_terms_days: number;
  items: ErpLineItem[];
  shipping_charge: number;
  notes?: string;
  status: 'active' | 'paused' | 'cancelled' | 'completed';
  generated_count: number;
  generated_invoice_ids: string[];
  last_generated_at?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ErpDeliveryChallan {
  id: string;
  store_id: string;
  challan_number: string;
  customer_id: string;
  customer_name: string;
  customer_mobile?: string;
  customer_gstin?: string;
  customer_state: string;
  customer_state_code: string;
  challan_date: string;
  delivery_address: string;
  transport_name?: string;
  vehicle_number?: string;
  lr_number?: string;
  items: {
    product_id: string;
    name: string;
    sku?: string;
    hsn_sac: string;
    unit: string;
    quantity: number;
    unit_price: number;
    gst_rate: number;
  }[];
  total_qty: number;
  estimated_value: number;
  status: 'draft' | 'dispatched' | 'delivered' | 'invoiced' | 'cancelled';
  converted_invoice_id?: string;
  converted_invoice_number?: string;
  notes?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ErpPaymentAllocation {
  invoice_id: string;
  invoice_number: string;
  allocated_amount: number;
}

export interface ErpPayment {
  id: string;
  store_id: string;
  receipt_number: string;
  customer_id: string;
  customer_name: string;
  payment_date: string;
  payment_mode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque' | 'Card';
  reference_number?: string;
  amount_received: number;
  allocated_total: number;
  advance_amount: number;
  allocations: ErpPaymentAllocation[];
  notes?: string;
  created_by: string;
  created_at: string;
}

export interface ErpCreditNote {
  id: string;
  store_id: string;
  credit_note_number: string;
  invoice_id: string;
  invoice_number: string;
  customer_id: string;
  customer_name: string;
  customer_gstin?: string;
  customer_state: string;
  customer_state_code: string;
  credit_date: string;
  reason_type: 'sales_return' | 'damaged_goods' | 'rate_difference' | 'invoice_cancellation';
  reason_notes?: string;
  restore_stock: boolean;
  tax_mode: 'cgst_sgst' | 'igst';
  items: ErpLineItem[];
  taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  total_gst: number;
  grand_total: number;
  refund_status: 'adjusted_in_balance' | 'refund_pending' | 'refunded';
  refund_mode?: string;
  refund_reference?: string;
  created_by: string;
  created_at: string;
}

export interface ErpExpense {
  id: string;
  store_id: string;
  category: string;
  vendor_name: string;
  vendor_gstin?: string;
  expense_date: string;
  payment_mode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque' | 'Card';
  reference_number?: string;
  taxable_amount: number;
  gst_rate: number;
  gst_amount: number;
  total_amount: number;
  itc_eligible: boolean;
  is_recurring: boolean;
  recurring_frequency?: 'weekly' | 'monthly' | 'yearly';
  bill_doc_id?: string;
  bill_filename?: string;
  status: 'paid' | 'payable';
  notes?: string;
  created_by: string;
  created_at: string;
}

export interface ErpProject {
  id: string;
  store_id: string;
  name: string;
  customer_id?: string;
  customer_name?: string;
  description?: string;
  hourly_rate: number;
  assigned_members: string[];
  status: 'active' | 'completed' | 'on_hold';
  created_by: string;
  created_at: string;
}

export interface ErpTimeEntry {
  id: string;
  store_id: string;
  project_id: string;
  project_name: string;
  task_title: string;
  member_id: string;
  member_name: string;
  member_email: string;
  entry_type: 'timer' | 'manual';
  start_time: string;
  end_time?: string;
  duration_seconds: number;
  is_running: boolean;
  billable: boolean;
  hourly_rate: number;
  notes?: string;
  created_at: string;
}

export interface ErpNotification {
  id: string;
  store_id?: string;
  recipient_email: string;
  recipient_scope: 'store' | 'admin' | 'user';
  event_type: string;
  title: string;
  message: string;
  is_read: boolean;
  email_sent?: boolean;
  created_at: string;
}

export interface ErpAuditLog {
  id: string;
  store_id?: string;
  actor_id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  summary: string;
  before_snapshot?: any;
  after_snapshot?: any;
  ip_address?: string;
  timestamp: string;
}
