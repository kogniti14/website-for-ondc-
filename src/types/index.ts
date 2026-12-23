export type StockStatus = 'in_stock' | 'limited_stock' | 'out_of_stock';
export type StockStatusMode = 'manual' | 'automatic';

export interface Product {
  id: string;
  name: string;
  tagline: string;
  sku: string;
  hsn: string;
  category: string;
  b2cMrp: number;
  b2cPrice: number;
  b2bWholesalePrice: number;
  wholesalePrice?: number;
  b2bMoq: number;
  b2bDiscountSlabs: {
    minQty: number;
    maxQty?: number;
    discountPercent: number;
    label: string;
  }[];
  gstRate: number; // e.g. 18
  stock: number; // Internal inventory quantity (visible only to Admin / Super Admin)
  stockQuantity?: number; // Alias for stock
  stockStatus?: StockStatus; // Customer-facing stock status ('in_stock' | 'limited_stock' | 'out_of_stock')
  stockStatusMode?: StockStatusMode; // 'manual' | 'automatic'
  lowStockThreshold?: number; // Threshold for automatic limited stock calculation (e.g. 50)
  rating: number;
  reviewCount: number;
  isFeatured?: boolean;
  isBestSeller?: boolean;
  isNewArrival?: boolean;
  images: string[];
  shortDescription: string;
  description: string;
  specifications: Record<string, string>;
  features: string[];
  dimensions: string;
  weight: string;
  warranty: string;
  leadTimeDays: number;
  slug?: string;
  updatedAt?: string;
  createdAt?: string;
}

export interface B2CAddress {
  id: string;
  fullName: string;
  phone: string;
  street: string;
  apartment?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
  addressType: 'home' | 'work' | 'other';
}

export interface B2CUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  password?: string;
  firebaseUid?: string;
  authProvider?: 'firebase_email' | 'firebase_google' | 'local' | 'email_otp';
  avatarUrl?: string;
  addresses: B2CAddress[];
  createdAt: string;
  policyAccepted?: boolean;
  policyAcceptedAt?: string;
  policyAcceptedVersion?: string;
}

export type B2BDocumentType =
  | 'gst_certificate'
  | 'msme_certificate'
  | 'msme_udyam'
  | 'moa'
  | 'aoa'
  | 'coi';

export interface B2BDocumentAttachment {
  id?: string;
  documentType: B2BDocumentType;
  name: string;
  originalFileName?: string;
  originalFilename?: string;
  storedFileName?: string;
  storedPath?: string;
  fileUrl?: string;
  documentUrl?: string;
  fileType?: string;
  mimeType?: string;
  fileSize: number;
  uploadedAt: string;
  updatedAt?: string;
  status?: 'pending' | 'under_review' | 'verified' | 'rejected' | 'requires_resubmission';
  verificationStatus?: 'pending' | 'under_review' | 'verified' | 'rejected' | 'requires_resubmission';
  verificationNotes?: string;
  rejectionReason?: string;
  resubmissionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  lastAction?: 'approve' | 'reject' | 'request_resubmission' | 'replace' | 'upload';
  lastActionAt?: string;
  version?: number;
}

export interface B2BBusiness {
  id: string;
  companyName: string;
  legalName?: string;
  tradeName?: string;
  contactPerson: string;
  designation?: string;
  businessEmail: string;
  mobile: string;
  password?: string;
  firebaseUid?: string;
  authProvider?: 'firebase_email' | 'firebase_google' | 'local' | 'email_otp';
  avatarUrl?: string;
  gstin: string;
  pan: string;
  udyamNumber?: string;
  cin?: string;
  cinNumber?: string;
  createdAt?: string;
  updatedAt?: string;
  policyAccepted?: boolean;
  policyAcceptedAt?: string;
  policyAcceptedVersion?: string;
  entityType?:
    | 'Private Limited Company'
    | 'Public Limited Company'
    | 'Limited Liability Partnership (LLP)'
    | 'Partnership Firm'
    | 'Sole Proprietorship'
    | 'Trust / NGO'
    | 'Government / PSU'
    | 'Other Corporate Entity';
  businessType:
    | 'Education / School'
    | 'Corporate Office'
    | 'Retailer / Reseller'
    | 'Healthcare / Hospital'
    | 'Co-Working & Real Estate'
    | 'Government / PSU'
    | 'Other';
  status: 'pending' | 'under_review' | 'approved' | 'rejected' | 'suspended';
  statusReason?: string;
  profileComplete?: boolean;
  verificationStatus?: 'pending' | 'under_review' | 'verified' | 'rejected' | 'requires_resubmission';
  registeredAt: string;
  approvedAt?: string;
  rejectedAt?: string;
  suspendedAt?: string;
  registeredAddress?: B2CAddress;
  billingAddress: B2CAddress;
  shippingAddress: B2CAddress;
  documents: {
    name: string;
    type: string;
    uploadedAt: string;
    updatedAt?: string;
    status: 'verified' | 'pending' | 'rejected' | 'under_review' | 'requires_resubmission';
    url?: string;
    fileUrl?: string;
    documentType?: string;
    originalFileName?: string;
    fileSize?: number;
    rejectionReason?: string;
    resubmissionReason?: string;
    reviewedBy?: string;
    reviewedAt?: string;
    version?: number;
  }[];
  kycDocuments?: {
    gstCertificate?: B2BDocumentAttachment;
    msmeCertificate?: B2BDocumentAttachment;
    moaDocument?: B2BDocumentAttachment;
    aoaDocument?: B2BDocumentAttachment;
    coiDocument?: B2BDocumentAttachment;
  } | B2BDocumentAttachment[] | any;
  creditLimit: number;
  paymentTerms: 'Prepaid' | 'Net 15' | 'Net 30';
  accountManager: {
    name: string;
    email: string;
    phone: string;
    designation: string;
  };
}

export interface CartItem {
  productId: string;
  quantity: number;
  isB2B: boolean;
  customNotes?: string;
}

export interface WishlistItem {
  productId: string;
  addedAt: string;
}

export interface OrderItemSummary {
  productId: string;
  productName: string;
  sku: string;
  image: string;
  quantity: number;
  unitPrice: number;
  mrp: number;
  hsn: string;
  gstRate: number;
  total: number;
}

export interface B2COrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: B2CAddress;
  billingAddress: B2CAddress;
  optionalGstin?: string;
  items: OrderItemSummary[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  gstAmount: number;
  shippingFee: number;
  total: number;
  paymentMethod: 'razorpay' | 'upi' | 'card' | 'netbanking' | 'wallet' | 'cod';
  paymentStatus: 'paid' | 'pending' | 'failed';
  paymentDetails: {
    transactionId?: string;
    upiId?: string;
    bankName?: string;
  };
  orderStatus:
    | 'placed'
    | 'confirmed'
    | 'processing'
    | 'packed'
    | 'shipped'
    | 'out_for_delivery'
    | 'delivered'
    | 'cancelled'
    | 'rejected';
  rejectionReason?: string;
  confirmedAt?: string;
  confirmedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  trackingNumber?: string;
  courierPartner?: 'Delhivery' | 'Blue Dart' | 'Shiprocket' | 'DTDC' | string;
  shipmozoOrderId?: string;
  shipmozoAwb?: string;
  shipmozoStatus?: string;
  shipmozoWarehouseId?: number;
  shipmozoLastTrackedAt?: string;
  deliveredAt?: string;
  updatedAt?: string;
  createdAt: string;
  ondcContext?: {
    transactionId: string;
    messageId: string;
    bapId?: string;
    bppId?: string;
    protocol?: string;
    channel?: string;
    timestamp?: string;
  };
  statusTimeline: {
    status: string;
    timestamp: string;
    note: string;
  }[];
}

export interface B2BOrderItemSummary {
  productId: string;
  productName: string;
  sku: string;
  image: string;
  quantity: number;
  wholesalePrice: number;
  tierDiscountPercent: number;
  effectiveUnitPrice: number;
  hsn: string;
  gstRate: number;
  total: number;
}

export interface B2BPaymentRecord {
  id: string;
  amount: number;
  paymentDate: string;
  paymentMode: 'razorpay' | 'bank_transfer' | 'neft' | 'rtgs' | 'imps' | 'cheque' | 'other' | string;
  transactionReference?: string;
  transactionRef?: string;
  chequeNumber?: string;
  bankName?: string;
  notes?: string;
  recordedBy: string;
  recordedAt: string;
}

export interface B2BOrder {
  id: string;
  orderNumber: string;
  poNumber: string;
  businessId: string;
  businessName: string;
  gstin: string;
  source?: 'web' | 'phone' | 'whatsapp' | 'email' | 'sales_rep' | 'direct_offline' | 'other';
  internalRemarks?: string;
  shippingAddress: B2CAddress;
  billingAddress: B2CAddress;
  items: B2BOrderItemSummary[];
  subtotal: number;
  bulkDiscountTotal: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  shippingFee: number;
  grandTotal: number;
  paymentTerms: string;
  paymentStatus:
    | 'paid'
    | 'partially_paid'
    | 'payment_due'
    | 'pending_po_approval'
    | 'credit_approved'
    | 'failed'
    | 'refunded';
  paymentMode?: 'razorpay' | 'bank_transfer' | 'neft' | 'rtgs' | 'imps' | 'cheque' | 'other' | string;
  amountPaid?: number;
  amountDue?: number;
  paymentRecords?: B2BPaymentRecord[];
  paymentDetails?: {
    transactionId: string;
    bankName?: string;
    upiId?: string;
  };
  orderStatus:
    | 'placed'
    | 'confirmed'
    | 'processing'
    | 'packed'
    | 'shipped'
    | 'out_for_delivery'
    | 'delivered'
    | 'cancelled'
    | 'rejected';
  status?: string;
  rejectionReason?: string;
  confirmedAt?: string;
  confirmedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  trackingNumber?: string;
  courierPartner?: string;
  shipmozoOrderId?: string;
  shipmozoAwb?: string;
  shipmozoStatus?: string;
  shipmozoWarehouseId?: number;
  shipmozoLastTrackedAt?: string;
  deliveredAt?: string;
  updatedAt?: string;
  createdAt: string;
  ondcContext?: {
    transactionId: string;
    messageId: string;
    bapId?: string;
    bppId?: string;
    protocol?: string;
    channel?: string;
    timestamp?: string;
  };
  statusTimeline: {
    status: string;
    timestamp: string;
    note: string;
  }[];
}

export interface B2BQuotationItem {
  productId?: string;
  productName: string;
  sku?: string;
  hsn?: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  discountPercent?: number;
  gstRate: number;
  taxableAmount?: number;
  taxableValue?: number;
  gstAmount: number;
  total: number;
}

export interface B2BQuotation {
  id: string;
  rfqNumber: string;
  businessId?: string;
  businessName: string;
  contactPerson: string;
  email: string;
  phone: string;
  billingAddress?: B2CAddress;
  shippingAddress?: B2CAddress;
  gstin?: string;
  items?: B2BQuotationItem[];
  productId?: string;
  productName?: string;
  sku?: string;
  requestedQty?: number;
  targetUnitPrice?: number;
  deliveryPincode?: string;
  requiredByDate?: string;
  specialRequirements?: string;
  status:
    | 'draft'
    | 'quoted'
    | 'submitted'
    | 'under_review'
    | 'revision_requested'
    | 'revised_quoted'
    | 'accepted'
    | 'rejected'
    | 'expired'
    | 'converted_to_order'
    | 'ordered';
  subtotal?: number;
  discount?: number;
  taxableAmount?: number;
  gstAmount?: number;
  shippingCharges?: number;
  grandTotal?: number;
  paymentTerms?: string;
  deliveryTerms?: string;
  deliveryTimeline?: string;
  adminRemarks?: string;
  notes?: string;
  originalRequest?: {
    productName?: string;
    requestedQty: number;
    targetUnitPrice: number;
    deliveryPincode?: string;
    specialRequirements?: string;
    notes?: string;
    submittedAt?: string;
    items?: { productName: string; quantity: number; targetUnitPrice?: number }[];
  };
  revisions?: {
    revisedAt: string;
    revisedBy: string;
    previousGrandTotal?: number;
    newGrandTotal: number;
    remarks?: string;
  }[];
  convertedOrderId?: string;
  convertedAt?: string;
  convertedBy?: string;
  adminQuotation?: {
    quotedUnitPrice: number;
    totalTaxable: number;
    gstAmount: number;
    shippingCharges: number;
    grandTotal: number;
    validUntil: string;
    adminNotes: string;
    quotedAt: string;
  };
  submittedAt?: string;
  createdAt?: string;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percent' | 'flat';
  value: number;
  minOrderValue: number;
  maxDiscountAmount?: number;
  startDate?: string;
  expiryDate?: string;
  usageLimit?: number;
  usageCount?: number;
  perUserLimit?: number;
  isActive: boolean;
  description: string;
  createdAt: string;
  createdBy?: string;
}

export interface Category {
  id: string;
  name: string;
  slug?: string;
  icon?: string;
  count?: number;
  description?: string;
  image?: string;
  createdAt?: string;
}

export interface AdminPermissions {
  canManageCoupons?: boolean;
  canConfirmOrders?: boolean;
  canRejectOrders?: boolean;
  canManageProducts?: boolean;
  canManageUsers?: boolean;
  canManageStories?: boolean; // upload success stories, image, pdf
  canUploadCertifications?: boolean; // upload certificates (pdf, images)
  canEditCertifications?: boolean; // edit certificates & validity
  canDeleteCertifications?: boolean; // delete certificates
}

export type AdminRole = 'super_admin' | 'operations_admin' | 'catalog_manager' | 'finance_admin';

export interface AdminUser {
  id: string;
  userId: string;
  name: string;
  email: string;
  password?: string;
  firebaseUid?: string;
  authProvider?: 'firebase_email' | 'firebase_google' | 'local' | 'email_otp';
  avatarUrl?: string;
  role: AdminRole;
  department: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  registeredAt: string;
  approvedAt?: string;
  approvedBy?: string;
  permissions?: AdminPermissions;
}

export type UserRole = 'guest' | 'b2c' | 'b2b' | 'admin';

export interface PasswordResetOtp {
  targetIdentifier: string;
  otp: string;
  expiresAt: string;
  userType: 'admin' | 'b2c' | 'b2b';
}

export interface HeroShowcaseItem {
  id: string;
  image: string;
  alt?: string;
  tag?: string;
  title: string;
  subtitle?: string;
  price?: string;
  oldPrice?: string;
  disclaimer?: string;
  badgeTitle?: string;
  badgeSubtitle?: string;
  productId?: string;
}

export interface SiteMedia {
  heroBanner?: string;
  heroBannerAlt?: string;
  heroFloatingBadgeVisible?: boolean;
  heroFloatingBadgeTitle?: string;
  heroFloatingBadgeSubtitle?: string;
  heroCardTag?: string;
  heroCardTitle?: string;
  heroCardSubtitle?: string;
  heroCardPrice?: string;
  heroCardOldPrice?: string;
  heroCardDisclaimer?: string;
  heroShowcaseItems?: HeroShowcaseItem[];
  heroShowcaseIntervalMs?: number;
  assuranceBanner?: string;
  logo?: string;
  gemLogo?: string;
  ondcLogo?: string;
  promotionalBanner?: string;
}

// --- Image Gallery & Success Stories CMS Types ---
export type GalleryVisibility = 'both' | 'b2b' | 'b2c';
export type GalleryStatus = 'published' | 'draft' | 'unpublished';

export interface GalleryStory {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  fullDescription: string;
  imageUrl: string;
  documentUrl?: string; // Optional PDF case study / brochure
  fileType?: 'image' | 'pdf'; // Primary media type
  storagePath?: string;
  imageAlt: string;
  category: string;
  visibility: GalleryVisibility;
  status: GalleryStatus;
  featured: boolean;
  displayOrder: number;
  metaTitle?: string;
  metaDescription?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  publishedAt?: string;
}

export interface GalleryCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  displayOrder: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

// --- Certification Management Module Types ---
export type CertificationVisibility = 'both' | 'b2b' | 'b2c';
export type CertificationStatus = 'published' | 'draft' | 'unpublished';
export type ValidityStatus = 'active' | 'expired' | 'upcoming';

export interface CompanyCertification {
  id: string;
  name: string;
  slug: string;
  shortDescription: string;
  fullDescription?: string;
  category: string;
  issuingAuthority: string;
  certificateNumber?: string;
  issueDate: string; // YYYY-MM-DD
  expiryDate?: string | null; // YYYY-MM-DD or null
  noExpiry: boolean;
  verificationUrl?: string;
  fileUrl: string;
  storagePath?: string;
  fileType: string; // 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp'
  thumbnailUrl?: string;
  visibility: CertificationVisibility;
  status: CertificationStatus;
  featured: boolean;
  allowDownload: boolean;
  displayOrder: number;
  metaTitle?: string;
  metaDescription?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  publishedAt?: string;
}

export interface CertificationCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  displayOrder: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PolicyUpdateRecord {
  id: string;
  policyId: 'terms' | 'privacy' | 'refund' | 'shipping';
  policyName: string;
  versionNumber: string;
  previousVersion: string;
  newVersion: string;
  updatedAt: string;
  changeSummary: string;
  notificationStatus: 'pending' | 'sent' | 'partially_sent' | 'failed' | 'not_required';
  recipientsCount: number;
  recipientsDelivered: string[];
  isPublished: boolean;
  error?: string;
}

// --- Client Trust Testimonial Types ---
export type TestimonialStatus = 'published' | 'draft' | 'archived';

export interface Testimonial {
  id: string;
  name: string;
  role?: string;
  designation?: string;
  company?: string;
  organization?: string;
  text: string;
  rating?: number; // 1 to 5
  avatarUrl?: string;
  imageUrl?: string;
  status: TestimonialStatus;
  isFeatured?: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt?: string;
}

// --- Verified Customer Product Review System Types ---
export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export interface ReviewMedia {
  id: string;
  mediaType: 'image' | 'video';
  url: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  thumbnailUrl?: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  productName: string;
  productImage?: string;
  productSku?: string;
  orderId: string;
  orderNumber: string;
  customerType: 'b2c' | 'b2b';
  customerId: string;
  customerName: string;
  companyName?: string;
  rating: number; // 1 to 5
  title?: string;
  text: string;
  media: ReviewMedia[];
  status: ReviewStatus;
  isVerifiedPurchase: boolean;
  createdAt: string;
  moderatedAt?: string;
  moderatedBy?: string;
  moderationNotes?: string;
}

export interface ReviewAuditLog {
  id: string;
  reviewId: string;
  adminId: string;
  adminName: string;
  action: 'approve' | 'reject' | 'delete' | 'edit';
  previousStatus?: ReviewStatus;
  newStatus?: ReviewStatus;
  reason?: string;
  timestamp: string;
}

export interface ReviewEligibilityResult {
  eligible: boolean;
  reason?: string;
  orderId?: string;
  orderNumber?: string;
  alreadyReviewed?: boolean;
}

export interface CreateReviewInput {
  productId: string;
  productName: string;
  productImage?: string;
  productSku?: string;
  orderId: string;
  orderNumber: string;
  customerType: 'b2c' | 'b2b';
  customerId: string;
  customerName: string;
  companyName?: string;
  rating: number;
  title?: string;
  text: string;
  media?: ReviewMedia[];
}

export type { CompanyMasterSettings } from '../config/companyMaster';

export type CancellationApprovalStatus =
  | 'pending_admin_approval'
  | 'pending_super_admin_approval'
  | 'approved'
  | 'rejected'
  | 'ineligible';

export interface CancellationRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  orderType: 'b2c' | 'b2b';
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  orderCreatedAt: string;
  orderTotal: number;
  orderStatus: string;
  cancellationReasonCode: string;
  cancellationReason: string;
  additionalExplanation?: string;
  requestedAt: string;
  status: CancellationApprovalStatus;
  adminApproval?: {
    approvedBy: string;
    approvedAt: string;
    action: 'approved' | 'rejected';
    rejectionReason?: string;
    notes?: string;
  };
  superAdminApproval?: {
    approvedBy: string;
    approvedAt: string;
    action: 'approved' | 'rejected';
    rejectionReason?: string;
    notes?: string;
  };
  processedAt?: string;
  refundStatus?: 'not_applicable' | 'pending' | 'processed' | 'failed';
  refundAmount?: number;
  rejectionReason?: string;
}

export const CANCELLATION_REASONS = [
  { code: '001', label: 'Ordered by mistake' },
  { code: '002', label: 'Wrong product selected' },
  { code: '003', label: 'Incorrect quantity' },
  { code: '004', label: 'Delivery address needs correction' },
  { code: '005', label: 'Delivery taking longer than expected' },
  { code: '006', label: 'Order no longer required' },
  { code: 'other', label: 'Other reason (written explanation required)' },
];

// ============================================================================
// DIGITAL E-BOOKS & PUBLICATIONS TYPES
// ============================================================================

export interface EbookCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  displayOrder: number;
  isActive: boolean;
}

export interface Ebook {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  publisher: string;
  categoryId: string;
  categoryName: string;
  language: string;
  pages: number;
  fileFormat: 'PDF';
  publicationDate: string;
  edition: string;
  isbn?: string;
  mrp: number;
  sellingPrice: number;
  gstRate: number;
  hsnSacCode: string;
  priceIncludesGst: boolean;
  coverImageUrl: string;
  samplePreviewUrl?: string;
  samplePreviewPages?: number;
  shortDescription: string;
  description: string;
  tableOfContents: string[];
  keywords?: string[];
  isPublished: boolean;
  isFeatured?: boolean;
  isBestSeller?: boolean;
  isNewRelease?: boolean;
  rating: number;
  reviewCount: number;
  totalDownloads?: number;
  hasPrivateFile?: boolean;
  fileSizeBytes?: number;
  storageHealth?: {
    hasPrivatePdf: boolean;
    hasBackup: boolean;
    fileSize: number;
    sha256: string;
    originalName: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface EbookBillingAddress {
  street: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
}

export interface EbookOrderItem {
  id: string;
  orderId: string;
  orderNumber: string;
  ebookId: string;
  title: string;
  author: string;
  hsnSacCode: string;
  quantity: number;
  unitPrice: number;
  taxableValue: number;
  gstRate: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

export interface EbookOrder {
  id: string;
  orderNumber: string;
  customerId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  billingAddress: EbookBillingAddress;
  customerGstin?: string;
  paymentGateway: 'razorpay';
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  paymentMethod?: string;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  orderStatus: 'pending' | 'completed' | 'failed' | 'refunded' | 'cancelled';
  subtotal: number;
  taxableAmount: number;
  gstRate: number;
  gstAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  isInterState: boolean;
  grandTotal: number;
  invoiceId?: string;
  invoiceNumber?: string;
  creditNoteNumber?: string;
  refundAmount?: number;
  refundReason?: string;
  webhookVerified?: boolean;
  emailSent?: boolean;
  createdAt: string;
  paidAt?: string;
  refundedAt?: string;
  updatedAt?: string;
}

export interface EbookInvoice {
  id: string;
  invoiceNumber: string;
  creditNoteNumber?: string;
  invoiceDate: string;
  orderId: string;
  orderNumber: string;
  paymentId?: string;
  sellerDetails: {
    legal_name: string;
    cin: string;
    pan: string;
    gstin: string;
    gst_state: string;
    gst_state_code: string;
    address_line_1: string;
    address_line_2?: string;
    state: string;
    pincode: string;
    support_email: string;
    support_phone: string;
    website?: string;
  };
  customerDetails: {
    name: string;
    email: string;
    phone: string;
  };
  billingAddress: EbookBillingAddress;
  customerGstin?: string;
  items: EbookOrderItem[];
  subtotal: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  isInterState: boolean;
  grandTotal: number;
  refundAmount?: number;
  refundReason?: string;
  status: 'issued' | 'credited';
  createdAt: string;
  creditedAt?: string;
}

export interface EbookLibraryItem {
  permissionId: string;
  ebook: Ebook;
  orderId: string;
  orderNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  purchasedAt: string;
  downloadCount: number;
  lastDownloadedAt?: string | null;
  downloadUrl: string;
  readUrl?: string;
}

export interface EbookCustomerOrderEntry {
  order: EbookOrder;
  invoice: EbookInvoice | null;
  invoicePdfUrl: string | null;
  creditNotePdfUrl: string | null;
}

export interface EbookReview {
  id: string;
  ebookId: string;
  ebookTitle: string;
  userId?: string;
  customerName: string;
  customerEmail?: string;
  rating: number;
  title: string;
  comment: string;
  isVerifiedPurchase: boolean;
  status: 'approved' | 'pending' | 'rejected';
  createdAt: string;
}

export interface EbookSettings {
  id?: string;
  defaultGstRate: number;
  defaultHsnSacCode: string;
  priceIncludesGst: boolean;
  taxClassificationNote?: string;
  taxVerifiedByProfessional: boolean;
  taxVerifiedByName?: string;
  taxVerifiedDate?: string;
  invoicePrefix: string;
  creditNotePrefix: string;
  downloadLinkExpiryMinutes: number;
  emailLinkExpiryHours: number;
  maxDownloadsPerHour: number;
  autoApproveVerifiedReviews: boolean;
  sendOrderConfirmationEmail: boolean;
  sendInvoiceEmail: boolean;
  sendRefundEmail: boolean;
}

export interface EbookAnalytics {
  totalBooksSold: number;
  totalOrders: number;
  paidOrders: number;
  grossSales: number;
  gstCollected: number;
  refundedAmount: number;
  netRevenue: number;
  bestsellingBooks: Array<{
    ebookId: string;
    title: string;
    unitsSold: number;
    revenue: number;
  }>;
  monthlySales: Array<{
    month: string;
    orders: number;
    grossSales: number;
    gstCollected: number;
    netRevenue: number;
  }>;
}

export interface EbookDownloadPermission {
  id: string;
  userId?: string;
  customerEmail: string;
  orderId: string;
  orderNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  ebookId: string;
  ebookTitle: string;
  status: 'active' | 'revoked';
  downloadCount: number;
  lastDownloadedAt?: string;
  grantedAt: string;
  revokedAt?: string;
}

export interface EbookDownloadLog {
  id: string;
  ebookId: string;
  orderId: string;
  customerEmail: string;
  ipAddress: string;
  userAgent: string;
  action: 'download_success' | 'download_denied' | 'preview';
  reason: string;
  timestamp: string;
}

export interface MaintenanceSettings {
  enabled: boolean;
  title: string;
  message: string;
  estimatedReturn?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type SupportTicketStatus =
  | 'new'
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'waiting_for_customer'
  | 'on_hold'
  | 'escalated'
  | 'resolved'
  | 'closed';

export type SupportDepartment =
  | 'Technical Support'
  | 'Payment & Finance Support'
  | 'Order Management'
  | 'Shipping & Logistics'
  | 'B2B Customer Support'
  | 'B2C Customer Support'
  | 'Product Support'
  | 'Account & Registration Support'
  | 'General Customer Support';

export type SupportPriority = 'low' | 'normal' | 'high' | 'urgent' | 'critical';

export interface SupportTicketAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  url: string;
  uploadedAt: string;
}

export interface SupportTicketReply {
  id: string;
  senderRole: 'admin' | 'executive' | 'customer' | 'system';
  senderName: string;
  message: string;
  attachments?: SupportTicketAttachment[];
  createdAt: string;
}

export interface SupportTicketInternalNote {
  id: string;
  authorName: string;
  note: string;
  createdAt: string;
}

export interface SupportTicketHistoryEntry {
  timestamp: string;
  status: SupportTicketStatus;
  note: string;
  updatedBy: string;
  expectedResolutionDays?: number | null;
  expectedResolutionDate?: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  customerId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  orderRef?: string;
  orderId?: string;
  transactionId?: string;
  inquiryType: string;
  inquiryLabel: string;
  issueCategory?: string;
  issueSubcategory?: string;
  department?: SupportDepartment | string;
  assignedExecutiveId?: string;
  assignedExecutiveName?: string;
  assignedExecutiveEmail?: string;
  source?: 'ai_support' | 'web_form';
  linkedConversationId?: string;
  message: string;
  conversationHistory?: AiMessage[];
  attachments?: SupportTicketAttachment[];
  aiTroubleshootingSteps?: string[];
  aiSuggestedResolution?: string;
  internalNotes?: SupportTicketInternalNote[];
  replies?: SupportTicketReply[];
  status: SupportTicketStatus;
  priority?: SupportPriority;
  autoEscalatedCritical?: boolean;
  criticalReasons?: string[];
  expectedResolutionDays?: number | null;
  expectedResolutionDate?: string;
  holdReason?: string;
  resolutionNote?: string;
  adminUpdatedBy?: string;
  satisfactionRating?: number | null;
  satisfactionFeedback?: string;
  satisfactionStatus?: 'satisfied' | 'dissatisfied' | null;
  reopenedCount?: number;
  sentiment?: AiSentiment;
  slaDueAt?: string;
  emailNotificationStatus?: {
    customerSent: boolean;
    supportDeskSent: boolean;
    lastNotifiedAt?: string;
    error?: string;
  };
  history?: SupportTicketHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  firstResponseAt?: string;
  resolvedAt?: string;
}

export type AiSentiment = 'calm' | 'concerned' | 'frustrated' | 'urgent_angry';
export type AiLanguage = 'auto' | 'en' | 'hi' | 'hinglish';

export interface AiRichCard {
  type: 'order_status' | 'product_catalog' | 'bulk_quote' | 'ticket_sla' | 'erp_status' | 'ebook_library' | 'self_service';
  title: string;
  subtitle?: string;
  badge?: string;
  badgeColor?: 'emerald' | 'amber' | 'rose' | 'indigo' | 'slate';
  fields?: Array<{ label: string; value: string }>;
  actions?: Array<{
    label: string;
    kind: 'navigate' | 'execute_action' | 'send_prompt' | 'track_ticket';
    target?: string;
    payload?: Record<string, any>;
  }>;
}

export interface AiDiagnosticAction {
  tool: string;
  status: 'verified' | 'warning' | 'error' | 'info' | 'ticket_created';
  summary: string;
  details?: Record<string, any>;
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant' | 'human_agent' | 'system';
  senderName?: string;
  content: string;
  attachments?: SupportTicketAttachment[];
  detectedEntities?: {
    orderId?: string;
    transactionId?: string;
    ticketNumber?: string;
    email?: string;
    gstin?: string;
    quantity?: number;
  };
  actionsExecuted?: AiDiagnosticAction[];
  richCards?: AiRichCard[];
  suggestedQuickReplies?: string[];
  askSatisfactionPrompt?: boolean;
  linkedTicketNumber?: string;
  confidenceScore?: number;
  detectedLanguage?: AiLanguage;
  sentiment?: AiSentiment;
  responseTimeMs?: number;
  timestamp: string;
}

export type AiConversationState =
  | 'active'
  | 'awaiting_confirmation'
  | 'ai_resolved'
  | 'needs_followup'
  | 'escalated'
  | 'human_active'
  | 'resolved'
  | 'closed';

export interface AiConversation {
  conversationId: string;
  sessionToken?: string;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerRole?: 'b2c' | 'b2b' | 'erp' | 'guest';
  issueCategory: string;
  issueSubcategory: string;
  department: SupportDepartment | string;
  priority: SupportPriority;
  resolutionState: AiConversationState;
  noAttemptCount: number;
  troubleshootingSteps: string[];
  aiSuggestedResolution: string;
  detectedOrderId?: string;
  detectedTransactionId?: string;
  attachments?: SupportTicketAttachment[];
  linkedTicketNumber?: string;
  criticalFlags?: string[];
  satisfactionRating?: number | null;
  satisfactionFeedback?: string;
  assignedExecutiveName?: string;
  humanAgentRequired?: boolean;
  humanAgentsAvailable?: boolean;
  sentiment?: AiSentiment;
  detectedLanguage?: AiLanguage;
  avgConfidenceScore?: number;
  messages: AiMessage[];
  aiResponseTimesMs?: number[];
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export interface AiKnowledgeDocument {
  id: string;
  title: string;
  category: string;
  content: string;
  keywords: string[];
  sourceType: 'policy' | 'faq' | 'pdf_doc' | 'learned_solution' | 'catalog';
  fileUrl?: string;
  fileName?: string;
  approved: boolean;
  usageCount: number;
  helpfulCount: number;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiKbSuggestion {
  id: string;
  querySample: string;
  issueCategory: string;
  department: SupportDepartment | string;
  occurrenceCount: number;
  sampleConversationIds: string[];
  sampleTicketNumbers: string[];
  proposedTitle: string;
  proposedContent: string;
  proposedKeywords: string[];
  status: 'pending_review' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiSupportSettings {
  enabled: boolean;
  assistantName: string;
  welcomeMessage: string;
  systemInstructions: string;
  llmProvider: 'built_in' | 'gemini' | 'openai';
  llmModel: string;
  llmKeyConfigured?: boolean;
  llmKeyMasked?: string;
  escalationRules: {
    autoEscalatePaymentIssues: boolean;
    autoEscalateSecurityIssues: boolean;
    autoEscalateAfterNoCount: number;
    autoReopenOnLowCsatThreshold: number;
  };
  priorityRules: {
    paymentMismatchPriority: SupportPriority;
    duplicatePaymentPriority: SupportPriority;
    securityIssuePriority: SupportPriority;
    failedOrdersThreshold: number;
  };
  workingHours: {
    timezone: string;
    startHour: number;
    endHour: number;
    workDays: number[];
    offlineNotice: string;
  };
  humanHandoverSettings: {
    autoAssignDepartment: boolean;
    notifySupportEmail: string;
    preserveFullHistory: boolean;
  };
  automation?: {
    autonomousEnabled: boolean;
    autoSyncCatalogAndPolicies: boolean;
    autoAssignUnassignedTickets: boolean;
    autoEscalateSlaOverdue: boolean;
    autoCloseInactiveChats: boolean;
    autoExecuteSelfService: boolean;
    autoApproveLearnedKb: boolean;
    slaThresholdHours: number;
  };
  updatedAt?: string;
  updatedBy?: string;
}

export interface AiAutonomousRunSummary {
  kbSynced: number;
  ticketsAutoAssigned: number;
  slaEscalated: number;
  chatsAutoClosed: number;
  kbAutoApproved: number;
  ranAt: string;
}

export interface AiAnalyticsSummary {
  range: string;
  tickets: {
    total: number;
    new: number;
    open: number;
    assigned: number;
    in_progress: number;
    waiting_for_customer: number;
    on_hold: number;
    escalated: number;
    resolved: number;
    closed: number;
    unassigned: number;
    critical: number;
  };
  ai: {
    totalConversations: number;
    totalEligibleConversations: number;
    aiResolvedConversations: number;
    autoGeneratedTickets: number;
    humanEscalatedCount: number;
    aiResolutionRate: number;
    humanEscalationRate: number;
    avgAiResponseMs: number;
    avgHumanResolutionHours: number;
    csatScore: number;
    csatResponses: number;
    avgConfidenceScore?: number;
    sentimentBreakdown?: Record<AiSentiment, number>;
  };
  topProblems: Array<{ category: string; count: number }>;
  departmentPerformance: Array<{
    department: string;
    total: number;
    resolved: number;
    escalated: number;
    avgHours: number;
  }>;
  selfLearningPendingCount: number;
  integrationStatus: {
    resendEmailConfigured: boolean;
    razorpayConfigured: boolean;
    shipmozoConfigured: boolean;
    externalLlmConfigured: boolean;
    externalLlmProvider: string;
  };
  automationState?: {
    lastRunAt?: string;
    lastSummary?: AiAutonomousRunSummary;
  };
}

export interface AiAuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: string;
  action: string;
  target?: string;
  details: string;
  ip?: string;
}

export type WhatsAppProviderType = 'none' | 'callmebot' | 'meta_cloud' | 'twilio' | 'webhook';

export interface OrderAlertSettings {
  emailEnabled: boolean;
  adminEmails: string[];
  sendCustomerOrderEmail: boolean;
  whatsappEnabled: boolean;
  whatsappNumber: string;
  whatsappProvider: WhatsAppProviderType;
  callmebotApiKey?: string;
  metaPhoneNumberId?: string;
  metaAccessToken?: string;
  metaTemplateName?: string;
  metaTemplateLang?: string;
  twilioAccountSid?: string;
  twilioAuthToken?: string;
  twilioFromNumber?: string;
  webhookUrl?: string;
  webhookSecret?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface OrderAlertLog {
  id: string;
  orderId: string;
  orderNumber: string;
  orderType: 'b2c' | 'b2b' | 'ebook' | 'ondc';
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  totalAmount: number;
  itemsSummary: string;
  paymentId?: string;
  invoiceNumber?: string;
  emailSent: boolean;
  emailError?: string;
  whatsappSent: boolean;
  whatsappProvider?: WhatsAppProviderType;
  whatsappError?: string;
  whatsappPreviewText?: string;
  createdAt: string;
}

export * from './erp';
