import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Lock,
  ShieldCheck,
  CheckCircle2,
  Download,
  FileText,
  AlertCircle,
  Loader2,
  Library,
  CreditCard,
  Building2,
  LogIn,
  UserPlus,
  BookOpen,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Ebook, EbookInvoice, EbookOrder, EbookSettings } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { ebookService, INDIAN_STATES_GST, calculateEbookTaxPreview, resolveEbookCoverUrl, getEbookFallbackCoverDataUri } from '../../services/ebookService';
import { razorpayService } from '../../services/razorpayService';
import { PolicyModal } from '../common/PolicyModal';
import { EbookReaderModal } from './EbookReaderModal';
import { EbookDownloadConfirmModal, triggerConfirmedPdfDownload } from './EbookDownloadConfirmModal';

interface EbookCheckoutModalProps {
  book: Ebook;
  settings?: Partial<EbookSettings>;
  onClose: () => void;
  onGoToLibrary: () => void;
  onOpenAuth?: (mode?: 'login' | 'register', notice?: string) => void;
}

export const EbookCheckoutModal: React.FC<EbookCheckoutModalProps> = ({
  book,
  settings,
  onClose,
  onGoToLibrary,
  onOpenAuth,
}) => {
  const { b2cUser, b2bBusiness } = useAuth();
  const activeUserId = b2cUser?.id || b2bBusiness?.id || '';
  const activeAccountEmail = (b2cUser?.email || b2bBusiness?.businessEmail || '').trim().toLowerCase();
  const isAuthenticated = Boolean(activeUserId && activeAccountEmail);

  const [customerName, setCustomerName] = useState(
    b2cUser?.name || b2bBusiness?.contactPerson || b2bBusiness?.companyName || ''
  );
  const [customerEmail, setCustomerEmail] = useState(activeAccountEmail);
  const [customerPhone, setCustomerPhone] = useState('');
  const [street, setStreet] = useState(
    b2cUser?.addresses?.[0]?.street || b2bBusiness?.billingAddress?.street || ''
  );
  const [city, setCity] = useState(
    b2cUser?.addresses?.[0]?.city || b2bBusiness?.billingAddress?.city || ''
  );
  const [stateName, setStateName] = useState(
    b2cUser?.addresses?.[0]?.state || b2bBusiness?.billingAddress?.state || 'Uttar Pradesh'
  );
  const [pincode, setPincode] = useState(
    b2cUser?.addresses?.[0]?.pincode || b2bBusiness?.billingAddress?.pincode || ''
  );
  const [customerGstin, setCustomerGstin] = useState(b2bBusiness?.gstin || '');

  const [step, setStep] = useState<'billing' | 'verifying' | 'success'>('billing');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<EbookOrder | null>(null);
  const [completedInvoice, setCompletedInvoice] = useState<EbookInvoice | null>(null);
  const [invoicePdfUrl, setInvoicePdfUrl] = useState<string>('');
  const [downloadUrl, setDownloadUrl] = useState<string>('');
  const [readUrl, setReadUrl] = useState<string>('');
  const [showReader, setShowReader] = useState<boolean>(false);
  const [confirmDownloadOpen, setConfirmDownloadOpen] = useState<boolean>(false);
  const [emailSent, setEmailSent] = useState<boolean>(false);
  const [acceptedDigitalTerms, setAcceptedDigitalTerms] = useState<boolean>(false);
  const [inlinePolicyModal, setInlinePolicyModal] = useState<'terms' | 'privacy' | 'refund' | 'shipping' | null>(null);

  useEffect(() => {
    if (b2cUser || b2bBusiness) {
      setCustomerName((prev) => prev || b2cUser?.name || b2bBusiness?.contactPerson || b2bBusiness?.companyName || '');
      if (activeAccountEmail) setCustomerEmail(activeAccountEmail);
      setStreet((prev) => prev || b2cUser?.addresses?.[0]?.street || b2bBusiness?.billingAddress?.street || '');
      setCity((prev) => prev || b2cUser?.addresses?.[0]?.city || b2bBusiness?.billingAddress?.city || '');
      setStateName((prev) => prev || b2cUser?.addresses?.[0]?.state || b2bBusiness?.billingAddress?.state || 'Uttar Pradesh');
      setPincode((prev) => prev || b2cUser?.addresses?.[0]?.pincode || b2bBusiness?.billingAddress?.pincode || '');
      setCustomerGstin((prev) => prev || b2bBusiness?.gstin || '');
      setErrorMsg(null);
    }
  }, [b2cUser, b2bBusiness, activeAccountEmail]);

  const taxPreview = useMemo(
    () => calculateEbookTaxPreview(book, stateName, settings),
    [book, stateName, settings]
  );

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isAuthenticated) {
      setErrorMsg('Login is compulsory before purchasing an E-Book. Please sign in or create a free account.');
      return;
    }

    const cleanName = customerName.trim();
    const cleanEmail = (activeAccountEmail || customerEmail).trim().toLowerCase();
    const cleanPhone = customerPhone.trim();
    const cleanGstin = customerGstin.trim().toUpperCase();

    if (!cleanName || !cleanEmail || !cleanPhone) {
      setErrorMsg('Please enter your full name, email address, and mobile number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address for order & invoice delivery.');
      return;
    }
    if (!street.trim() || !city.trim() || !pincode.trim()) {
      setErrorMsg('Please enter your billing street, city, and 6-digit PIN code for GST invoicing.');
      return;
    }
    if (cleanGstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(cleanGstin)) {
      setErrorMsg('Invalid GSTIN format. Must be a valid 15-character Indian GSTIN (or leave blank).');
      return;
    }
    if (!acceptedDigitalTerms) {
      setErrorMsg('Please review and acknowledge the pre-payment digital access, download, and return conditions before proceeding.');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Create pending order + authoritative Razorpay Order on Server
      const created = await ebookService.createOrder({
        ebookId: book.id,
        customerName: cleanName,
        customerEmail: cleanEmail,
        customerPhone: cleanPhone,
        customerId: b2cUser?.id || b2bBusiness?.id || '',
        billingAddress: {
          street: street.trim(),
          city: city.trim(),
          state: stateName,
          stateCode: taxPreview.buyerStateCode,
          pincode: pincode.trim(),
        },
        customerGstin: cleanGstin,
      });

      const sdkLoaded = await razorpayService.loadScript();
      const RazorpayCtor = (window as any).Razorpay;
      if (!sdkLoaded || !RazorpayCtor) {
        setIsSubmitting(false);
        setErrorMsg('Unable to load Razorpay Checkout SDK. Please disable any script blocker and retry.');
        return;
      }

      const rzp = new RazorpayCtor({
        key: created.keyId,
        amount: created.amountPaise,
        currency: created.currency || 'INR',
        order_id: created.razorpayOrderId,
        name: 'Kogniti Minds Private Limited',
        description: `E-Book: ${book.title}`,
        image: '/logo.png',
        prefill: {
          name: cleanName,
          email: cleanEmail,
          contact: cleanPhone,
        },
        notes: {
          orderId: created.order.id,
          orderNumber: created.order.orderNumber,
          ebookId: book.id,
        },
        theme: { color: '#5B2C48' },
        modal: {
          ondismiss: () => {
            setIsSubmitting(false);
            setErrorMsg('Payment was cancelled before completion. No order or download was unlocked.');
          },
        },
        handler: async (rzpResponse: any) => {
          setStep('verifying');
          try {
            // 2. STRICT SERVER-SIDE VERIFICATION (Signature + Razorpay API Capture Check + Idempotent Invoicing)
            const verified = await ebookService.verifyPayment({
              orderId: created.order.id,
              razorpay_order_id: rzpResponse.razorpay_order_id || created.razorpayOrderId,
              razorpay_payment_id: rzpResponse.razorpay_payment_id,
              razorpay_signature: rzpResponse.razorpay_signature,
            });

            if (!verified.verified || verified.order.paymentStatus !== 'paid') {
              throw new Error('Payment verification pending or failed on server.');
            }

            // Fetch fresh signed download & inline read URLs from My Library endpoint
            let dlUrl = '';
            let rdUrl = '';
            try {
              const lib = await ebookService.getMyLibrary(cleanEmail, b2cUser?.id || b2bBusiness?.id);
              const match = lib.library.find((item) => item.orderId === verified.order.id);
              if (match) {
                dlUrl = ebookService.resolveDownloadOrPdfUrl(match.downloadUrl);
                rdUrl = ebookService.resolveDownloadOrPdfUrl(
                  match.readUrl || (match.downloadUrl.includes('mode=read') ? match.downloadUrl : `${match.downloadUrl}&mode=read`)
                );
              }
            } catch {}

            setCompletedOrder(verified.order);
            setCompletedInvoice(verified.invoice);
            setInvoicePdfUrl(ebookService.resolveDownloadOrPdfUrl(verified.invoicePdfUrl));
            setDownloadUrl(dlUrl);
            setReadUrl(rdUrl);
            setEmailSent(Boolean(verified.emailSent));
            setStep('success');
            confetti({ particleCount: 70, spread: 60, origin: { y: 0.65 } });
          } catch (verifyErr: any) {
            setStep('billing');
            setErrorMsg(
              verifyErr?.message ||
                'Payment verification failed on server. If funds were debited, our webhook will reconcile shortly.'
            );
          } finally {
            setIsSubmitting(false);
          }
        },
      });

      rzp.on('payment.failed', (resp: any) => {
        setIsSubmitting(false);
        setStep('billing');
        setErrorMsg(resp?.error?.description || 'Payment failed at gateway. Please try again.');
      });

      rzp.open();
    } catch (err: any) {
      setIsSubmitting(false);
      setErrorMsg(err?.message || 'Unable to initiate checkout. Please try again.');
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.78)',
        backdropFilter: 'blur(6px)',
        zIndex: 10050,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        overflowY: 'auto',
      }}
    >
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '760px',
          background: '#FFFFFF',
          borderRadius: '18px',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.45)',
          maxHeight: '94vh',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #5B2C48 0%, #3E1C31 100%)',
            color: '#FFFFFF',
            padding: '1.25rem 1.6rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div className="flex items-center gap-3">
            <Lock size={20} color="#FDE68A" />
            <div>
              <div style={{ fontSize: '0.72rem', color: '#FDE68A', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Secure Digital Checkout • GST Invoice Included
              </div>
              <h3 style={{ margin: 0, color: '#FFFFFF', fontSize: '1.1rem', fontWeight: 800 }}>
                {book.title}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close checkout"
            style={{
              background: 'rgba(255,255,255,0.14)',
              border: 'none',
              color: '#FFFFFF',
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '1.5rem', overflowY: 'auto' }}>
          {step === 'verifying' && (
            <div style={{ padding: '3rem 1rem', textAlign: 'center' }}>
              <Loader2 size={44} color="#5B2C48" className="animate-spin" style={{ margin: '0 auto 1rem' }} />
              <h4 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0B2348', marginBottom: '0.5rem' }}>
                Verifying Payment Cryptographically with Server...
              </h4>
              <p style={{ fontSize: '0.88rem', color: '#64748B', maxWidth: '460px', margin: '0 auto' }}>
                Validating Razorpay signature & payment capture status, generating your sequential GST Tax Invoice, and unlocking your encrypted PDF download.
              </p>
            </div>
          )}

          {step === 'success' && completedOrder && completedInvoice && (
            <div>
              <div
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  borderRadius: '14px',
                  padding: '1.5rem',
                  textAlign: 'center',
                  marginBottom: '1.5rem',
                }}
              >
                <CheckCircle2 size={46} color="#059669" style={{ margin: '0 auto 0.75rem' }} />
                <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#065F46', marginBottom: '0.35rem' }}>
                  Payment Verified & E-Book Unlocked!
                </h3>
                <p style={{ fontSize: '0.88rem', color: '#047857', margin: 0 }}>
                  Order <strong>{completedOrder.orderNumber}</strong> • GST Invoice{' '}
                  <strong>{completedInvoice.invoiceNumber}</strong>
                  {emailSent ? ` • Sent to ${completedOrder.customerEmail}` : ''}
                </p>
              </div>

              <div
                style={{
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: '12px',
                  padding: '1.15rem',
                  marginBottom: '1.5rem',
                  fontSize: '0.85rem',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '0.75rem',
                }}
              >
                <div>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.74rem' }}>Payment ID</span>
                  <strong style={{ fontFamily: 'monospace' }}>{completedOrder.razorpayPaymentId}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.74rem' }}>Invoice Number</span>
                  <strong style={{ fontFamily: 'monospace', color: '#5B2C48' }}>{completedInvoice.invoiceNumber}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748B', display: 'block', fontSize: '0.74rem' }}>Total Paid (incl. GST)</span>
                  <strong>₹{completedOrder.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 justify-center">
                {readUrl && (
                  <button
                    type="button"
                    onClick={() => setShowReader(true)}
                    className="btn"
                    style={{
                      background: '#5B2C48',
                      color: '#FFFFFF',
                      border: 'none',
                      padding: '0.75rem 1.4rem',
                      borderRadius: '10px',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <BookOpen size={17} /> Open &amp; Read E-Book Now
                  </button>
                )}
                {downloadUrl && (
                  <button
                    type="button"
                    onClick={() => setConfirmDownloadOpen(true)}
                    className="btn btn-outline"
                    style={{
                      borderColor: '#5B2C48',
                      color: '#5B2C48',
                      background: '#FFFFFF',
                      padding: '0.75rem 1.4rem',
                      borderRadius: '10px',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <Download size={17} /> Download PDF
                  </button>
                )}
                {invoicePdfUrl && (
                  <a
                    href={invoicePdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn"
                    style={{
                      background: '#0B2348',
                      color: '#FFFFFF',
                      border: 'none',
                      padding: '0.75rem 1.4rem',
                      borderRadius: '10px',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <FileText size={17} /> Download GST Invoice (PDF)
                  </a>
                )}
                <button
                  onClick={() => {
                    onClose();
                    onGoToLibrary();
                  }}
                  className="btn btn-outline"
                  style={{
                    borderColor: '#5B2C48',
                    color: '#5B2C48',
                    padding: '0.75rem 1.3rem',
                    borderRadius: '10px',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <Library size={17} /> Go to My Library
                </button>
              </div>
            </div>
          )}

          {step === 'billing' && !isAuthenticated && (
            <div style={{ padding: '1.5rem 0.5rem', textAlign: 'center' }}>
              <div
                style={{
                  width: '60px',
                  height: '60px',
                  borderRadius: '16px',
                  background: 'rgba(91, 44, 72, 0.1)',
                  color: '#5B2C48',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem',
                }}
              >
                <Lock size={28} />
              </div>
              <h3 style={{ fontSize: '1.28rem', fontWeight: 800, color: '#0B2348', marginBottom: '0.5rem' }}>
                Account Login Required Before Purchase
              </h3>
              <p style={{ fontSize: '0.9rem', color: '#475569', maxWidth: '520px', margin: '0 auto 1.25rem', lineHeight: 1.6 }}>
                Signing in is compulsory before buying an E-Book so your purchased book, purchase date, GST tax invoice, and{' '}
                <strong>anytime re-downloads</strong> are permanently saved inside <strong>My Account → My Library</strong>. After payment verification, the E-Book PDF is also sent directly to your registered email.
              </p>

              <div
                style={{
                  background: '#FAF5F8',
                  border: '1px solid rgba(91, 44, 72, 0.18)',
                  borderRadius: '12px',
                  padding: '0.95rem 1.15rem',
                  maxWidth: '460px',
                  margin: '0 auto 1.4rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.85rem',
                  textAlign: 'left',
                }}
              >
                <img
                  src={resolveEbookCoverUrl(book.coverImageUrl, book.id, book.title, book.categoryName)}
                  alt={book.title}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fallbackApplied === '1') return;
                    img.dataset.fallbackApplied = '1';
                    img.src = getEbookFallbackCoverDataUri(book.title, book.categoryName);
                  }}
                  style={{ width: '48px', height: '66px', objectFit: 'cover', borderRadius: '6px', flexShrink: 0 }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#0B2348' }}>{book.title}</div>
                  <div style={{ fontSize: '0.76rem', color: '#64748B' }}>{book.author} • PDF E-Book</div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#5B2C48', marginTop: '0.15rem' }}>
                    ₹{taxPreview.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (incl. GST)
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => onOpenAuth?.('login')}
                  className="btn"
                  style={{
                    background: '#5B2C48',
                    color: '#FFFFFF',
                    border: 'none',
                    padding: '0.8rem 1.45rem',
                    borderRadius: '10px',
                    fontWeight: 800,
                    fontSize: '0.92rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <LogIn size={17} /> Sign In to My Account
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth?.('register')}
                  className="btn btn-outline"
                  style={{
                    borderColor: '#5B2C48',
                    color: '#5B2C48',
                    background: '#FFFFFF',
                    padding: '0.8rem 1.45rem',
                    borderRadius: '10px',
                    fontWeight: 800,
                    fontSize: '0.92rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <UserPlus size={17} /> No Account? Create ID (Register)
                </button>
              </div>
              <p style={{ fontSize: '0.76rem', color: '#64748B', marginTop: '1rem', marginBottom: 0 }}>
                Once you sign in or register, this checkout window will unlock automatically for this E-Book.
              </p>
            </div>
          )}

          {step === 'billing' && isAuthenticated && (
            <form onSubmit={handleCheckoutSubmit}>
              {errorMsg && (
                <div
                  style={{
                    background: '#FFF1F2',
                    border: '1px solid #FECDD3',
                    color: '#BE123C',
                    borderRadius: '10px',
                    padding: '0.85rem 1rem',
                    marginBottom: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                    fontSize: '0.84rem',
                  }}
                >
                  <AlertCircle size={18} style={{ flexShrink: 0 }} />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div
                className="grid"
                style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '1.25rem' }}
              >
                {/* Billing Inputs */}
                <div>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0B2348', marginBottom: '0.85rem' }}>
                    Customer & Billing Details (For GST Invoice)
                  </h4>

                  <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                    <label className="form-label">Full Name *</label>
                    <input
                      type="text"
                      className="form-input"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      required
                      placeholder="e.g. Aarav Sharma"
                    />
                  </div>

                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.65rem', marginBottom: '0.75rem' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Account Email (Locked to Library) *</label>
                      <input
                        type="email"
                        className="form-input"
                        value={customerEmail}
                        readOnly
                        required
                        title="Purchases are bound to your logged-in account email for lifetime My Library access & instant PDF delivery"
                        style={{ backgroundColor: '#F1F5F9', color: '#334155', cursor: 'not-allowed' }}
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Mobile Number *</label>
                      <input
                        type="tel"
                        name="ebook_customer_mobile"
                        autoComplete="off"
                        className="form-input"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        required
                        placeholder="Enter 10-digit mobile number"
                      />
                    </div>
                  </div>

                  <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                    <label className="form-label">Billing Address *</label>
                    <input
                      type="text"
                      className="form-input"
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      required
                      placeholder="House/Flat No, Building, Street"
                    />
                  </div>

                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.65rem', marginBottom: '0.75rem' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">City *</label>
                      <input
                        type="text"
                        className="form-input"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        required
                        placeholder="City"
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">PIN Code *</label>
                      <input
                        type="text"
                        className="form-input"
                        maxLength={6}
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                        required
                        placeholder="201306"
                      />
                    </div>
                  </div>

                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.65rem' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">State (Place of Supply) *</label>
                      <select
                        className="form-input"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                      >
                        {INDIAN_STATES_GST.map((st) => (
                          <option key={st.code} value={st.name}>
                            {st.name} ({st.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Customer GSTIN (Optional)</label>
                      <input
                        type="text"
                        className="form-input"
                        maxLength={15}
                        value={customerGstin}
                        onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                        placeholder="15-char GSTIN"
                      />
                    </div>
                  </div>
                </div>

                {/* Order & GST Summary */}
                <div
                  style={{
                    background: '#FAF5F8',
                    border: '1px solid rgba(91, 44, 72, 0.18)',
                    borderRadius: '14px',
                    padding: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div className="flex items-center gap-3" style={{ marginBottom: '1rem', paddingBottom: '0.85rem', borderBottom: '1px solid rgba(91, 44, 72, 0.14)' }}>
                      <img
                        src={resolveEbookCoverUrl(book.coverImageUrl, book.id, book.title, book.categoryName)}
                        alt={book.title}
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.fallbackApplied === '1') return;
                          img.dataset.fallbackApplied = '1';
                          img.src = getEbookFallbackCoverDataUri(book.title, book.categoryName);
                        }}
                        style={{ width: '54px', height: '74px', objectFit: 'cover', borderRadius: '6px', boxShadow: '0 4px 10px rgba(0,0,0,0.12)' }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#0B2348' }}>{book.title}</div>
                        <div style={{ fontSize: '0.78rem', color: '#5B2C48', fontWeight: 600 }}>{book.author}</div>
                        <div style={{ fontSize: '0.74rem', color: '#64748B', marginTop: '0.15rem' }}>
                          Format: PDF • {book.pages} Pages • HSN/SAC: {book.hsnSacCode || '4901'}
                        </div>
                      </div>
                    </div>

                    <div style={{ fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: '0.45rem', color: '#334155' }}>
                      <div className="flex justify-between">
                        <span>MRP</span>
                        <span style={{ textDecoration: 'line-through', color: '#94A3B8' }}>
                          ₹{book.mrp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Taxable Value</span>
                        <strong>₹{taxPreview.taxableAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                      </div>
                      {taxPreview.isInterState ? (
                        <div className="flex justify-between">
                          <span>IGST ({taxPreview.gstRate}%)</span>
                          <span>₹{taxPreview.igst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between">
                            <span>CGST ({taxPreview.gstRate / 2}%)</span>
                            <span>₹{taxPreview.cgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>SGST ({taxPreview.gstRate / 2}%)</span>
                            <span>₹{taxPreview.sgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                          </div>
                        </>
                      )}
                      <div
                        className="flex justify-between items-center"
                        style={{
                          marginTop: '0.5rem',
                          paddingTop: '0.65rem',
                          borderTop: '1.5px solid rgba(91, 44, 72, 0.2)',
                          fontSize: '1.05rem',
                          fontWeight: 800,
                          color: '#5B2C48',
                        }}
                      >
                        <span>Total Payable</span>
                        <span>₹{taxPreview.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ marginTop: '1.15rem' }}>
                    <div style={{ fontSize: '0.75rem', color: '#475569', marginBottom: '0.75rem', display: 'flex', gap: '0.45rem', alignItems: 'flex-start' }}>
                      <Building2 size={15} color="#5B2C48" style={{ flexShrink: 0, marginTop: '1px' }} />
                      <span>
                        Issued by <strong>KOGNITI MINDS PRIVATE LIMITED</strong> (GSTIN: 09AALCK4750F1ZC, Uttar Pradesh - 09).
                      </span>
                    </div>

                    {/* Digital Access & Policy Consent Checkbox */}
                    <div
                      style={{
                        background: '#FFFFFF',
                        border: '1px solid rgba(91, 44, 72, 0.25)',
                        borderRadius: '10px',
                        padding: '0.7rem 0.85rem',
                        marginBottom: '0.85rem',
                        fontSize: '0.74rem',
                        color: '#334155',
                        lineHeight: 1.5,
                      }}
                    >
                      <label className="flex items-start gap-2" style={{ cursor: 'pointer', fontWeight: 600, color: '#0B2348' }}>
                        <input
                          type="checkbox"
                          checked={acceptedDigitalTerms}
                          onChange={(e) => setAcceptedDigitalTerms(e.target.checked)}
                          style={{ marginTop: '2px', accentColor: '#5B2C48' }}
                        />
                        <span>
                          I accept the digital access &amp; download conditions,{' '}
                          <button type="button" onClick={() => setInlinePolicyModal('terms')} style={{ color: '#5B2C48', textDecoration: 'underline', fontWeight: 700, background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>Terms &amp; Conditions</button>,{' '}
                          <button type="button" onClick={() => setInlinePolicyModal('refund')} style={{ color: '#5B2C48', textDecoration: 'underline', fontWeight: 700, background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>Refund &amp; Return Policy</button>,{' '}
                          <button type="button" onClick={() => setInlinePolicyModal('shipping')} style={{ color: '#5B2C48', textDecoration: 'underline', fontWeight: 700, background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>Shipping Policy</button>, and{' '}
                          <button type="button" onClick={() => setInlinePolicyModal('privacy')} style={{ color: '#5B2C48', textDecoration: 'underline', fontWeight: 700, background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>Privacy Policy</button>.
                        </span>
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="btn"
                      style={{
                        width: '100%',
                        justifyContent: 'center',
                        background: '#5B2C48',
                        color: '#FFFFFF',
                        border: 'none',
                        padding: '0.85rem 1.25rem',
                        borderRadius: '10px',
                        fontWeight: 800,
                        fontSize: '0.94rem',
                        cursor: isSubmitting ? 'wait' : 'pointer',
                      }}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 size={17} className="animate-spin" /> Initializing Razorpay...
                        </>
                      ) : (
                        <>
                          <CreditCard size={17} /> Pay ₹{taxPreview.grandTotal.toLocaleString('en-IN')} Securely
                        </>
                      )}
                    </button>

                    <div className="flex items-center justify-center gap-1.5" style={{ marginTop: '0.6rem', fontSize: '0.73rem', color: '#64748B' }}>
                      <ShieldCheck size={14} color="#059669" />
                      <span>Server-Verified Payment • Instant PDF & GST Invoice</span>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      {inlinePolicyModal && (
        <PolicyModal
          type={inlinePolicyModal}
          onClose={() => setInlinePolicyModal(null)}
        />
      )}

      {showReader && readUrl && (
        <EbookReaderModal
          book={book}
          readUrl={readUrl}
          downloadUrl={downloadUrl}
          invoiceNumber={completedInvoice?.invoiceNumber}
          onClose={() => setShowReader(false)}
        />
      )}

      {confirmDownloadOpen && downloadUrl && (
        <EbookDownloadConfirmModal
          bookTitle={book.title}
          fileSizeHint={`${book.pages} pages • Verified PDF License${completedInvoice?.invoiceNumber ? ` • ${completedInvoice.invoiceNumber}` : ''}`}
          onReadOnline={
            readUrl
              ? () => {
                  setConfirmDownloadOpen(false);
                  setShowReader(true);
                }
              : undefined
          }
          onConfirmDownload={() => {
            setConfirmDownloadOpen(false);
            triggerConfirmedPdfDownload(downloadUrl, `${book.slug || book.id}.pdf`);
          }}
          onCancel={() => setConfirmDownloadOpen(false)}
        />
      )}
    </div>
  );
};
