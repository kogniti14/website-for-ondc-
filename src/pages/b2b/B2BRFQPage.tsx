import React, { useState } from 'react';
import {
  FileText,
  Send,
  Building2,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Calendar,
  MapPin,
  Tag,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { Product, B2BQuotation } from '../../types';
import { useAuth, isB2BProfileComplete } from '../../context/AuthContext';
import { storageService } from '../../services/storageService';
import { NumericInput } from '../../components/common/NumericInput';

interface B2BRFQPageProps {
  products: Product[];
  selectedProduct?: Product | null;
  onSuccess: () => void;
  setB2bTab: (tab: string) => void;
  openB2BAuthModal?: () => void;
}

export const B2BRFQPage: React.FC<B2BRFQPageProps> = ({
  products,
  selectedProduct,
  onSuccess,
  setB2bTab,
  openB2BAuthModal,
}) => {
  const { role, b2bBusiness } = useAuth();
  const isB2BAuthenticated = role === 'b2b' && !!b2bBusiness;
  const isProfileComplete = isB2BProfileComplete(b2bBusiness);
  const isApprovedB2B = isB2BAuthenticated && isProfileComplete && b2bBusiness?.status === 'approved';
  const [showB2BAuthPopup, setShowB2BAuthPopup] = useState(false);

  const [productId, setProductId] = useState<string>(selectedProduct?.id || products[0]?.id || '');
  const [requestedQty, setRequestedQty] = useState<number>(selectedProduct?.b2bMoq || 20);
  const [unit, setUnit] = useState<string>('Reams');
  const [specification, setSpecification] = useState<string>('75 GSM Standard Eco Copier');
  const [targetUnitPrice, setTargetUnitPrice] = useState<number>(
    selectedProduct ? Math.round(selectedProduct.b2bWholesalePrice * 0.9) : 10000
  );
  const [companyName, setCompanyName] = useState(b2bBusiness?.companyName || '');
  const [contactPerson, setContactPerson] = useState(b2bBusiness?.contactPerson || '');
  const [email, setEmail] = useState(b2bBusiness?.businessEmail || '');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState(b2bBusiness?.gstin || '');
  const [deliveryLocation, setDeliveryLocation] = useState(
    b2bBusiness?.shippingAddress ? `${b2bBusiness.shippingAddress.city}, ${b2bBusiness.shippingAddress.state}` : ''
  );
  const [deliveryPincode, setDeliveryPincode] = useState(b2bBusiness?.shippingAddress?.pincode || '560100');
  const [requiredByDate, setRequiredByDate] = useState('2026-10-15');
  const [specialRequirements, setSpecialRequirements] = useState(
    'Required for campus / institutional supply. Please include dispatch schedule and GST breakdown in commercial quote.'
  );

  const [submittedRfq, setSubmittedRfq] = useState<B2BQuotation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currentProduct = products.find((p) => p.id === productId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isB2BAuthenticated && (!isProfileComplete || !isApprovedB2B)) {
      setError(
        !isProfileComplete
          ? 'Please complete your Business Profile, GSTIN & KYC documents in B2B Dashboard before submitting commercial RFQs.'
          : 'Your B2B entity application is still under Admin verification. Commercial RFQs unlock once approved.'
      );
      return;
    }

    if (!companyName.trim() || !contactPerson.trim() || !email.trim() || !phone.trim() || !requestedQty) {
      setError('Please fill in all mandatory quotation request fields (Company Name, Contact Person, Email, Phone, and Quantity).');
      return;
    }

    if (currentProduct && requestedQty < currentProduct.b2bMoq) {
      setError(`Minimum Order Quantity (MOQ) for ${currentProduct.name} is ${currentProduct.b2bMoq} ${unit}.`);
      return;
    }

    const rfqReference = `RFQ-KM-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    const newRfq: B2BQuotation = {
      id: `rfq_${Date.now()}`,
      rfqNumber: rfqReference,
      businessId: b2bBusiness?.id || `prospect_${Date.now()}`,
      businessName: companyName.trim(),
      contactPerson: contactPerson.trim(),
      email: email.trim(),
      phone: phone.trim(),
      gstin: gstin.trim() || undefined,
      productId,
      productName: currentProduct?.name || 'Selected Paper & Stationery Supplies',
      sku: currentProduct?.sku || 'SKU-KM',
      requestedQty,
      targetUnitPrice,
      deliveryPincode: deliveryPincode.trim(),
      requiredByDate,
      specialRequirements: `[Unit: ${unit}] [Spec: ${specification}] [Delivery: ${deliveryLocation.trim() || deliveryPincode}] ${specialRequirements.trim()}`,
      status: 'submitted',
      submittedAt: new Date().toISOString(),
    };

    storageService.saveB2BQuotation(newRfq);
    setSubmittedRfq(newRfq);
    if (onSuccess) onSuccess();
  };

  return (
    <div style={{ backgroundColor: '#0A0F1D', color: '#E2E8F0', minHeight: '100vh', padding: '3.5rem 0 6rem' }}>
      <div className="container" style={{ maxWidth: '850px' }}>
        {submittedRfq ? (
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1.5px solid rgba(16, 185, 129, 0.4)',
              borderRadius: 'var(--radius-xl)',
              padding: '3rem 2rem',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.2)',
                color: '#34D399',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 1.25rem',
              }}
            >
              <CheckCircle2 size={36} />
            </div>

            <h2 style={{ fontSize: '1.8rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.5rem' }}>
              Quotation Request Received!
            </h2>
            <div className="badge badge-green" style={{ fontSize: '0.82rem', marginBottom: '1.25rem' }}>
              RFQ Reference: {submittedRfq.rfqNumber}
            </div>

            <p style={{ color: '#CBD5E1', fontSize: '0.95rem', lineHeight: '1.6', maxWidth: '580px', margin: '0 auto 2rem' }}>
              Your bulk inquiry for <strong>{submittedRfq.requestedQty} units</strong> of <strong>{submittedRfq.productName}</strong> has been routed to our Institutional Pricing Desk. An official commercial quotation with tax and freight breakdown will be published to your B2B Dashboard within 4 business hours.
            </p>

            <div className="flex justify-center gap-4 flex-wrap">
              <button
                onClick={() => setB2bTab('dashboard')}
                className="btn btn-amber"
                style={{ borderRadius: 'var(--radius-full)', padding: '0.75rem 1.75rem' }}
              >
                View in Business Dashboard <ArrowRight size={16} />
              </button>
              <button
                onClick={() => setSubmittedRfq(null)}
                className="btn btn-outline-darkbg"
                style={{
                  borderRadius: 'var(--radius-full)',
                }}
              >
                Submit Another Inquiry
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
              <div className="flex items-center justify-center gap-2 flex-wrap" style={{ marginBottom: '0.75rem' }}>
                <div
                  className="inline-flex items-center gap-2"
                  style={{
                    background: 'rgba(245, 158, 11, 0.15)',
                    color: '#FBBF24',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                    padding: '0.35rem 0.85rem',
                    borderRadius: 'var(--radius-full)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                  }}
                >
                  <FileText size={14} /> Custom Commercial Proposals
                </div>
                <div
                  className="inline-flex items-center gap-1.5"
                  style={{
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#34D399',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    padding: '0.35rem 0.85rem',
                    borderRadius: 'var(--radius-full)',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    letterSpacing: '0.03em',
                  }}
                >
                  <Tag size={13} /> DIRECT MANUFACTURER PRICING
                </div>
              </div>
              <h1 style={{ fontSize: '2.3rem', fontWeight: 800, color: '#FFFFFF' }}>
                Request a Formal B2B Quotation (RFQ)
              </h1>
              <p style={{ color: '#94A3B8', fontSize: '0.95rem', marginTop: '0.35rem' }}>
                Direct factory proposals for tenders, institutional supplies, corporate bulk paper procurement, and custom stationery branding.
              </p>
            </div>

            {/* Business Sign In Compulsory Banner */}
            {!isB2BAuthenticated && (
              <div
                style={{
                  background: 'rgba(59, 130, 246, 0.1)',
                  border: '1.5px solid rgba(59, 130, 246, 0.35)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '1.25rem 1.5rem',
                  marginBottom: '2rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  flexWrap: 'wrap',
                }}
              >
                <div className="flex items-center gap-3">
                  <div
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '50%',
                      background: 'rgba(59, 130, 246, 0.2)',
                      color: '#60A5FA',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Building2 size={22} />
                  </div>
                  <div>
                    <div style={{ color: '#FFFFFF', fontWeight: 800, fontSize: '1rem' }}>
                      Institutional Procurement & Commercial Quotes
                    </div>
                    <div style={{ color: '#94A3B8', fontSize: '0.85rem', marginTop: '0.15rem' }}>
                      Submit your RFQ enquiry directly below to receive a formal quotation, or sign in to link with your verified business dashboard.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openB2BAuthModal?.()}
                  className="btn btn-amber"
                  style={{ borderRadius: 'var(--radius-full)', padding: '0.6rem 1.4rem' }}
                >
                  Sign In to B2B Portal →
                </button>
              </div>
            )}

            {isB2BAuthenticated && (!isProfileComplete || !isApprovedB2B) && (
              <div
                style={{
                  background: 'rgba(245, 158, 11, 0.14)',
                  border: '1.5px solid rgba(245, 158, 11, 0.45)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '1.25rem 1.5rem',
                  marginBottom: '2rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  flexWrap: 'wrap',
                }}
              >
                <div className="flex items-center gap-3">
                  <Lock size={22} className="text-amber-400" style={{ flexShrink: 0 }} />
                  <div>
                    <div style={{ color: '#FFFFFF', fontWeight: 800, fontSize: '1rem' }}>
                      {!isProfileComplete
                        ? 'Complete Your B2B Profile & KYC First'
                        : `Account Verification ${String(b2bBusiness?.status || 'pending').toUpperCase()}`}
                    </div>
                    <div style={{ color: '#CBD5E1', fontSize: '0.84rem', marginTop: '0.15rem' }}>
                      {!isProfileComplete
                        ? 'You signed in via Google Workspace. Complete your Business Profile, GSTIN/PAN & KYC documents before submitting RFQs.'
                        : 'Commercial RFQ submission unlocks once your submitted B2B business profile is approved by Admin.'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setB2bTab('dashboard')}
                  className="btn btn-amber btn-sm"
                  style={{ borderRadius: 'var(--radius-full)' }}
                >
                  {!isProfileComplete ? 'Complete Business Profile →' : 'View Approval Status →'}
                </button>
              </div>
            )}

            {error && (
              <div
                className="flex items-center gap-2"
                style={{
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: '#F87171',
                  padding: '0.75rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.85rem',
                  marginBottom: '1.5rem',
                }}
              >
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              style={{
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: 'var(--radius-xl)',
                padding: '2.5rem',
                backdropFilter: 'blur(16px)',
              }}
            >
              {/* Product Selection */}
              <div style={{ marginBottom: '1.5rem' }}>
                <label className="form-label" style={{ color: '#CBD5E1' }}>Select Physical Product *</label>
                <select
                  value={productId}
                  onChange={(e) => {
                    setProductId(e.target.value);
                    const sel = products.find((p) => p.id === e.target.value);
                    if (sel) {
                      setRequestedQty(sel.b2bMoq);
                      setTargetUnitPrice(Math.round(sel.b2bWholesalePrice * 0.9));
                    }
                  }}
                  className="form-select"
                  style={{
                    background: '#1E293B',
                    borderColor: 'rgba(255, 255, 255, 0.2)',
                    color: '#FFFFFF',
                    padding: '0.75rem',
                  }}
                  required
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (MOQ: {p.b2bMoq} | Illustrative Wholesale Base: ₹{p.b2bWholesalePrice.toLocaleString('en-IN')}*)
                    </option>
                  ))}
                </select>
              </div>

              {/* Product Specification & Unit Selection */}
              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#CBD5E1' }}>Paper Specification / GSM *</label>
                  <select
                    value={specification}
                    onChange={(e) => setSpecification(e.target.value)}
                    className="form-select"
                    style={{ background: '#1E293B', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF', padding: '0.65rem' }}
                  >
                    <option value="75 GSM Standard Eco Copier">75 GSM Standard Eco Copier (High Speed Printing)</option>
                    <option value="70 GSM Economy Daily Printing">70 GSM Economy Agro-Residue Daily Paper</option>
                    <option value="80 GSM Premium Bright White">80 GSM Premium Multi-Purpose Bright White</option>
                    <option value="85 GSM Executive Bond">85 GSM Executive Agro-Paper Bond</option>
                    <option value="Custom Paper Specs">Custom Specification / Institutional Paper</option>
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#CBD5E1' }}>Quantity Unit *</label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="form-select"
                    style={{ background: '#1E293B', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF', padding: '0.65rem' }}
                  >
                    <option value="Reams">Reams (500 Sheets per Ream)</option>
                    <option value="Cartons">Cartons (5 to 10 Reams/Box)</option>
                    <option value="Packs">Packs (Notebooks / Registers)</option>
                    <option value="Pallets">Pallets (Bulk Industrial Consignment)</option>
                    <option value="Metric Tons">Metric Tons (Commercial Agro-Pulp Paper)</option>
                  </select>
                </div>
              </div>

              {/* Quantity & Target Price */}
              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <div className="flex justify-between">
                    <label className="form-label" style={{ color: '#CBD5E1' }}>Required Quantity ({unit}) *</label>
                    {currentProduct && (
                      <span style={{ fontSize: '0.75rem', color: '#FBBF24' }}>
                        MOQ: {currentProduct.b2bMoq} {unit}
                      </span>
                    )}
                  </div>
                  <NumericInput
                    min={currentProduct?.b2bMoq || 1}
                    allowDecimal={false}
                    value={requestedQty}
                    onValueChange={setRequestedQty}
                    className="form-input"
                    style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF' }}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#CBD5E1' }}>Target Unit Price Budget (₹ Excl. GST)</label>
                  <NumericInput
                    min={0}
                    emptyWhenZero
                    value={targetUnitPrice}
                    onValueChange={setTargetUnitPrice}
                    className="form-input"
                    style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF' }}
                  />
                </div>
              </div>

              {/* Organization & Contact Details */}
              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#CBD5E1' }}>Business / Entity Name *</label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Acme Enterprise / Oxford Public School"
                    className="form-input"
                    style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF' }}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#CBD5E1' }}>Contact Person *</label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="e.g. Rajesh Khurana"
                    className="form-input"
                    style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF' }}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#CBD5E1' }}>Business Email *</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="procurement@company.com"
                    className="form-input"
                    style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF' }}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#CBD5E1' }}>Phone Number *</label>
                  <input
                    type="tel"
                    name="rfq_contact_mobile"
                    autoComplete="off"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Enter 10-digit mobile number"
                    className="form-input"
                    style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF' }}
                    required
                  />
                </div>
              </div>

              {/* GSTIN Field */}
              <div style={{ marginBottom: '1.5rem' }}>
                <label className="form-label" style={{ color: '#CBD5E1' }}>
                  GSTIN (Where Applicable - For 18% Input Tax Credit)
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  placeholder="e.g. 09AALCK4750F1ZC (Optional if unregistered)"
                  className="form-input"
                  style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF' }}
                />
              </div>

              {/* Delivery Timeline & Location */}
              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#CBD5E1' }}>Delivery Location (City / State) *</label>
                  <input
                    type="text"
                    value={deliveryLocation}
                    onChange={(e) => setDeliveryLocation(e.target.value)}
                    placeholder="e.g. Noida, Uttar Pradesh"
                    className="form-input"
                    style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF' }}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#CBD5E1' }}>Destination PIN Code *</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={deliveryPincode}
                    onChange={(e) => setDeliveryPincode(e.target.value)}
                    placeholder="201306"
                    className="form-input"
                    style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF' }}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#CBD5E1' }}>Required Delivery Date *</label>
                  <input
                    type="date"
                    value={requiredByDate}
                    onChange={(e) => setRequiredByDate(e.target.value)}
                    className="form-input"
                    style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF' }}
                    required
                  />
                </div>
              </div>

              {/* Additional Requirements */}
              <div className="form-group" style={{ marginBottom: '2rem' }}>
                <label className="form-label" style={{ color: '#CBD5E1' }}>Additional Requirements</label>
                <textarea
                  rows={3}
                  value={specialRequirements}
                  onChange={(e) => setSpecialRequirements(e.target.value)}
                  placeholder="Specify packaging requirements, palletization, custom watermarking, payment credit terms, or scheduled monthly dispatches..."
                  className="form-textarea"
                  style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.2)', color: '#FFF' }}
                />
              </div>

              {/* Real-Time Estimated Quotation Breakdown */}
              {(() => {
                const qty = Math.max(0, Number(requestedQty) || 0);
                const unitPrice = Math.max(0, Number(targetUnitPrice) || 0);
                const taxable = Math.round(qty * unitPrice * 100) / 100;
                const gstRate = currentProduct?.gstRate ?? 18;
                const gstAmt = Math.round(((taxable * gstRate) / 100) * 100) / 100;
                const grandTotal = Math.round((taxable + gstAmt) * 100) / 100;
                return (
                  <div
                    style={{
                      marginBottom: '1.25rem',
                      padding: '1rem 1.2rem',
                      borderRadius: '10px',
                      background: 'rgba(16, 185, 129, 0.08)',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '1rem',
                    }}
                  >
                    <div style={{ fontSize: '0.82rem', color: '#CBD5E1' }}>
                      <strong style={{ color: '#34D399' }}>● Live Quotation Estimate</strong> ({qty} {unit} × ₹{unitPrice.toLocaleString('en-IN')})
                    </div>
                    <div className="flex flex-wrap gap-4" style={{ fontSize: '0.84rem' }}>
                      <span>Taxable: <strong>₹{taxable.toLocaleString('en-IN')}</strong></span>
                      <span>GST ({gstRate}%): <strong>₹{gstAmt.toLocaleString('en-IN')}</strong></span>
                      <span style={{ color: '#34D399', fontSize: '0.95rem' }}>Est. Total: <strong>₹{grandTotal.toLocaleString('en-IN')}</strong></span>
                    </div>
                  </div>
                );
              })()}

              {/* Illustrative Notice & Terms */}
              <div
                style={{
                  marginBottom: '1.25rem',
                  padding: '0.85rem 1rem',
                  borderRadius: '8px',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  fontSize: '0.74rem',
                  color: '#94A3B8',
                  lineHeight: 1.45,
                }}
              >
                <div>
                  <strong style={{ color: '#FCD34D' }}>* Illustrative RFQ Notice:</strong> All amounts, rates, discounts, and budgets entered or displayed are illustrative examples only and are not final prices. Actual pricing will depend on the final quotation, order quantity, applicable taxes, and approved offers from Kogniti Minds commercial desk.
                </div>
                <div style={{ marginTop: '4px', fontWeight: 600, color: '#38BDF8' }}>
                  *Terms and Conditions Apply
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-amber btn-lg"
                style={{ width: '100%', borderRadius: 'var(--radius-md)', fontWeight: 800, padding: '0.85rem' }}
              >
                <Send size={18} /> Submit Request for Quote (RFQ) to Kogniti Commercial Desk
              </button>
            </form>
          </div>
        )}

        {/* Business Sign In Compulsory Popup Modal */}
        {showB2BAuthPopup && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.75)',
              backdropFilter: 'blur(6px)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
            }}
          >
            <div
              className="card"
              style={{
                maxWidth: '440px',
                width: '100%',
                padding: '2.25rem 2rem',
                textAlign: 'center',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.6)',
                border: '1.5px solid rgba(239, 68, 68, 0.4)',
                borderRadius: 'var(--radius-xl)',
                background: '#0F172A',
                color: '#FFFFFF',
              }}
            >
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'rgba(239, 68, 68, 0.2)',
                  color: '#EF4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1.25rem',
                }}
              >
                <Lock size={28} />
              </div>
              <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.5rem' }}>
                Business Sign In Compulsory
              </h3>
              <p style={{ fontSize: '0.92rem', color: '#94A3B8', lineHeight: '1.6', marginBottom: '1.75rem' }}>
                Before submitting a quotation request or placing an order, signing in to your verified business account is compulsory. Please sign in or register your business details.
              </p>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowB2BAuthPopup(false);
                    if (openB2BAuthModal) openB2BAuthModal();
                  }}
                  className="btn btn-amber"
                  style={{ width: '100%', padding: '0.8rem', borderRadius: 'var(--radius-full)', fontWeight: 700 }}
                >
                  Sign In to B2B Portal →
                </button>
                <button
                  type="button"
                  onClick={() => setShowB2BAuthPopup(false)}
                  className="btn btn-outline-darkbg"
                  style={{ width: '100%' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
