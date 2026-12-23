import React, { useState, useEffect, useCallback } from 'react';
import {
  Store,
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Upload,
  FileText,
  ArrowRight,
  ShieldCheck,
  Users,
  Receipt,
  Package,
  BarChart3,
  RefreshCw,
  LogIn,
  LogOut,
  Edit3,
  Bell,
  KeyRound,
  UserPlus,
} from 'lucide-react';
import { erpService } from '../../services/erpService';
import { firebaseAuthService } from '../../services/firebaseAuthService';
import { INDIAN_STATES_GST } from '../../services/ebookService';
import { OfflineStore, SubscriptionPlan, ErpNotification, ErpAuthSession } from '../../types';

interface OfflineStorePortalPageProps {
  onOpenStoreDashboard: (storeId: string) => void;
}

interface PendingUploadFile {
  doc_type: 'gst_certificate' | 'msme_udyam' | 'business_registration' | 'store_logo' | 'additional_document';
  label: string;
  original_filename: string;
  mime_type: string;
  base64: string;
}

const STATUS_META: Record<string, { label: string; bg: string; color: string; border: string; icon: any }> = {
  pending: { label: 'Pending Admin Approval', bg: '#FFFBEB', color: '#B45309', border: '#FDE68A', icon: Clock },
  under_review: { label: 'Under Review', bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE', icon: RefreshCw },
  approved: { label: 'Approved — ERP Active', bg: '#ECFDF5', color: '#047857', border: '#A7F3D0', icon: CheckCircle2 },
  rejected: { label: 'Rejected — Needs Correction', bg: '#FFF1F2', color: '#BE123C', border: '#FECDD3', icon: XCircle },
  additional_info_required: { label: 'Additional Documents Required', bg: '#FEF3C7', color: '#92400E', border: '#FCD34D', icon: AlertTriangle },
  suspended: { label: 'Suspended by Admin', bg: '#F1F5F9', color: '#334155', border: '#CBD5E1', icon: XCircle },
};

const BUSINESS_CATEGORIES = [
  'Paper, Stationery & Books',
  'Retail Grocery & General Store',
  'Electronics & Hardware',
  'Apparel & Textiles',
  'Pharmacy & Healthcare',
  'Wholesale Distribution',
  'Manufacturing & Packaging',
  'Services & Consulting',
  'Other Commercial Business',
];

export const OfflineStorePortalPage: React.FC<OfflineStorePortalPageProps> = ({
  onOpenStoreDashboard,
}) => {
  // Completely isolated ERP Auth Session — separate from Website Customer (b2c/b2b) & Website Admin Panel
  const [erpSession, setErpSession] = useState<ErpAuthSession | null>(() => erpService.getErpAuthSession());
  const userEmail = erpSession?.email || '';
  const userId = erpSession?.userId || '';
  const userName = erpSession?.full_name || '';
  const isAuthenticated = Boolean(erpSession && userEmail);
  const isStaffSession = erpSession?.accountType === 'staff';

  const [authTab, setAuthTab] = useState<'owner_login' | 'owner_register' | 'staff_login'>('owner_login');
  const [staffActivateMode, setStaffActivateMode] = useState(false);
  const [ownerLoginForm, setOwnerLoginForm] = useState({ email: '', password: '' });
  const [ownerRegForm, setOwnerRegForm] = useState({ full_name: '', email: '', mobile: '', password: '' });
  const [staffForm, setStaffForm] = useState({ store_code: '', identifier: '', password: '', new_password: '' });
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  const [stores, setStores] = useState<(OfflineStore & { myRoleKey?: string; myRoleLabel?: string; documents?: any[] })[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [notifications, setNotifications] = useState<ErpNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [resubmitStoreId, setResubmitStoreId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    business_name: '',
    owner_name: userName,
    owner_email: userEmail,
    mobile: '',
    address: '',
    state: 'Uttar Pradesh',
    district: '',
    city: '',
    pincode: '',
    business_category: BUSINESS_CATEGORIES[0],
    business_type: 'Retail' as 'Retail' | 'Wholesale' | 'Distributor' | 'Manufacturer' | 'Other',
    gstin: '',
    pan: '',
    description: '',
    subscription_plan_id: 'free',
    resubmission_note: '',
  });
  const [uploads, setUploads] = useState<Record<string, PendingUploadFile>>({});

  useEffect(() => {
    const syncSession = () => setErpSession(erpService.getErpAuthSession());
    window.addEventListener('km:erp-auth-changed', syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener('km:erp-auth-changed', syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  useEffect(() => {
    if (isAuthenticated && erpSession) {
      erpService.setActor({ email: userEmail, userId, name: userName });
      setForm((f) => ({
        ...f,
        owner_name: f.owner_name || userName,
        owner_email: f.owner_email || userEmail,
        mobile: f.mobile || erpSession.mobile || '',
      }));
    } else {
      erpService.setActor(null);
    }
  }, [isAuthenticated, erpSession, userEmail, userId, userName]);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const meta = await erpService.getRolesAndPlans().catch(() => ({ plans: [] }));
      if (meta.plans) setPlans(meta.plans);
      if (isAuthenticated && userEmail) {
        erpService.setActor({ email: userEmail, userId, name: userName });
        const sess = await erpService.getSession();
        const loadedStores = sess.stores || [];
        setStores(loadedStores);
        setNotifications(sess.notifications || []);
        setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
        if (!isStaffSession && loadedStores.length === 0) setShowForm(true);
      } else {
        setStores([]);
      }
    } catch (err: any) {
      if (!silent) setErrorMsg(err?.message || 'Unable to load store details.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [isAuthenticated, isStaffSession, userEmail, userId, userName]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-time background status polling so Admin approval unlocks ERP immediately
  useEffect(() => {
    if (!isAuthenticated) return;
    const onFocus = () => loadData(true);
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadData(true);
    }, 4000);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [isAuthenticated, loadData]);

  const handleDirectGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setGoogleLoading(true);
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem('km_pending_google_portal', 'erp');
      const res = await firebaseAuthService.signInWithGoogle(false);
      if (!res.success || !res.user?.email) {
        if (typeof window !== 'undefined') window.localStorage.removeItem('km_pending_google_portal');
        setGoogleLoading(false);
        setErrorMsg(res.error || 'Google Sign-In failed. Please use Email & Password below.');
        return;
      }
      if (typeof window !== 'undefined') window.localStorage.removeItem('km_pending_google_portal');
      const authRes = await erpService.googleErpLogin({
        email: res.user.email,
        full_name: res.user.displayName || res.user.email.split('@')[0],
        firebaseUid: res.user.uid,
      });
      setErpSession(authRes.erpSession);
      setShowForm(true);
      setSuccessMsg('Signed in with Google/Gmail to Offline Store ERP (Separate from Website Login)! Complete your Store Profile & KYC below.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google Sign-In failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleOwnerLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setAuthSubmitting(true);
    try {
      const res = await erpService.ownerLogin(ownerLoginForm);
      setErpSession(res.erpSession);
      setSuccessMsg(`Signed in to Store Admin / Owner Portal as ${res.erpSession.full_name}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Store Owner login failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleOwnerRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setAuthSubmitting(true);
    try {
      const res = await erpService.ownerRegister(ownerRegForm);
      setErpSession(res.erpSession);
      setShowForm(true);
      setSuccessMsg(`Store Owner account created for ${res.erpSession.email}! Complete your Store Profile & KYC below.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Store Owner registration failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleStaffAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffForm.store_code.trim()) {
      setErrorMsg('Store Code is compulsory for Staff Login.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setAuthSubmitting(true);
    try {
      if (staffActivateMode) {
        const res = await erpService.staffActivatePassword({
          store_code: staffForm.store_code,
          identifier: staffForm.identifier,
          new_password: staffForm.new_password,
        });
        setErpSession(res.erpSession);
        setStaffActivateMode(false);
        setSuccessMsg(`Staff password set & signed in to ${res.erpSession.storeName} (${res.erpSession.roleLabel})!`);
        if (res.erpSession.storeId) onOpenStoreDashboard(res.erpSession.storeId);
      } else {
        const res = await erpService.staffLogin({
          store_code: staffForm.store_code,
          identifier: staffForm.identifier,
          password: staffForm.password,
        });
        setErpSession(res.erpSession);
        setSuccessMsg(`Signed in as Store Staff: ${res.erpSession.roleLabel} (${res.erpSession.storeName}).`);
        if (res.erpSession.storeId) onOpenStoreDashboard(res.erpSession.storeId);
      }
    } catch (err: any) {
      if (err?.message?.includes('First-Time Staff Password Setup')) {
        setStaffActivateMode(true);
      }
      setErrorMsg(err?.message || 'Staff login failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleErpSignOut = () => {
    erpService.clearErpAuthSession();
    setErpSession(null);
    setStores([]);
    setShowForm(false);
    setSuccessMsg('Signed out of Offline Store ERP session (Website & Admin Panel logins remain separate).');
  };

  const handleFilePick = (
    doc_type: PendingUploadFile['doc_type'],
    label: string,
    file: File | undefined
  ) => {
    if (!file) return;
    if (file.size > 7 * 1024 * 1024) {
      setErrorMsg(`${label} exceeds 7 MB limit. Please upload a compressed PDF or image.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setUploads((prev) => ({
        ...prev,
        [doc_type]: {
          doc_type,
          label,
          original_filename: file.name,
          mime_type: file.type || 'application/pdf',
          base64: String(reader.result || ''),
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleStartResubmit = (store: OfflineStore) => {
    setResubmitStoreId(store.store_id);
    setForm({
      business_name: store.business_name,
      owner_name: store.owner_name,
      owner_email: store.owner_email,
      mobile: store.mobile,
      address: store.address,
      state: store.state,
      district: store.district,
      city: store.city,
      pincode: store.pincode,
      business_category: store.business_category,
      business_type: store.business_type,
      gstin: store.gstin || '',
      pan: store.pan || '',
      description: store.description || '',
      subscription_plan_id: store.subscription_plan_id || 'free',
      resubmission_note: '',
    });
    setUploads({});
    setShowForm(true);
    setErrorMsg(null);
    window.scrollTo({ top: 340, behavior: 'smooth' });
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || isStaffSession) {
      setErrorMsg('Please sign in with a Store Owner / Admin account to submit a Store Registration.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const documents = Object.values(uploads);
      if (resubmitStoreId) {
        await erpService.resubmitStore({
          store_id: resubmitStoreId,
          ...form,
          documents,
        });
        setSuccessMsg('Updated application & documents resubmitted! Status is now Pending Admin Approval.');
      } else {
        const res = await erpService.applyStore({
          ...form,
          documents,
        });
        setSuccessMsg(
          `Offline Store Application submitted for "${res.store.business_name}" (${res.store.store_code}). Status: Pending Admin Approval.`
        );
      }
      setShowForm(false);
      setResubmitStoreId(null);
      setUploads({});
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to submit store application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ background: '#F8FAFC', minHeight: '90vh', paddingBottom: '4rem' }}>
      {/* Hero Header */}
      <section
        style={{
          background: 'linear-gradient(135deg, #0B2348 0%, #3E1B30 58%, #5B2C48 100%)',
          color: '#FFFFFF',
          padding: '3.25rem 0 4.5rem',
        }}
      >
        <div className="container">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div style={{ maxWidth: '680px' }}>
              <div
                className="inline-flex items-center gap-2"
                style={{
                  background: 'rgba(255, 255, 255, 0.14)',
                  border: '1px solid rgba(255, 255, 255, 0.28)',
                  padding: '0.35rem 0.85rem',
                  borderRadius: '999px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  marginBottom: '1rem',
                }}
              >
                <Store size={14} /> KOGNITI MINDS • MULTI-STORE BUSINESS ERP SAAS
              </div>
              <h1 style={{ color: '#FFFFFF', fontSize: 'clamp(1.8rem, 3.6vw, 2.7rem)', fontWeight: 800, lineHeight: 1.18, marginBottom: '0.85rem' }}>
                Manage Your Entire Offline Store Digitally
              </h1>
              <p style={{ color: '#E2E8F0', fontSize: '1rem', lineHeight: 1.6, marginBottom: '1.5rem' }}>
                Register your retail shop, wholesale depot, distributor hub, or manufacturing unit on Kogniti Minds. Once verified by Admin, unlock isolated multi-tenant GST invoicing, inventory control, quotations, delivery challans, expenses, GSTR reports, and up to 5 team users.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                {isAuthenticated && !isStaffSession ? (
                  <button
                    type="button"
                    onClick={() => {
                      setResubmitStoreId(null);
                      setShowForm(true);
                      setErrorMsg(null);
                    }}
                    className="btn btn-amber btn-lg"
                    style={{ borderRadius: '999px', fontWeight: 800 }}
                  >
                    <Store size={18} /> Create Your Offline Store
                  </button>
                ) : !isAuthenticated ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('owner_login');
                        document.getElementById('erp-isolated-auth-box')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="btn btn-amber btn-lg"
                      style={{ borderRadius: '999px', fontWeight: 800 }}
                    >
                      <LogIn size={18} /> Store Admin / Owner Login
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('staff_login');
                        document.getElementById('erp-isolated-auth-box')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="btn btn-lg"
                      style={{ borderRadius: '999px', fontWeight: 800, background: '#059669', color: '#FFFFFF' }}
                    >
                      <Users size={18} /> Store Staff Login
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('owner_register');
                        document.getElementById('erp-isolated-auth-box')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="btn btn-outline-darkbg btn-lg"
                      style={{ borderRadius: '999px', fontWeight: 700 }}
                    >
                      <UserPlus size={18} /> Register Store
                    </button>
                  </>
                ) : null}
                {stores.some((s) => s.status === 'approved') && (
                  <button
                    type="button"
                    onClick={() => {
                      const approved = stores.find((s) => s.status === 'approved');
                      if (approved) onOpenStoreDashboard(approved.store_id);
                    }}
                    className="btn btn-outline-darkbg btn-lg"
                    style={{ borderRadius: '999px', fontWeight: 700 }}
                  >
                    Open Store ERP Dashboard <ArrowRight size={17} />
                  </button>
                )}
              </div>
            </div>

            {/* Feature Pillars Summary Card */}
            <div
              style={{
                background: 'rgba(15, 23, 42, 0.72)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                borderRadius: '18px',
                padding: '1.35rem',
                maxWidth: '370px',
                width: '100%',
                backdropFilter: 'blur(10px)',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#FDE68A', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.85rem' }}>
                Included Enterprise ERP Suite
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', fontSize: '0.8rem', color: '#E2E8F0' }}>
                <div className="flex items-center gap-2"><Receipt size={15} color="#38BDF8" /> GST Tax Invoices</div>
                <div className="flex items-center gap-2"><Package size={15} color="#34D399" /> Live Inventory</div>
                <div className="flex items-center gap-2"><FileText size={15} color="#FBBF24" /> Quotes & Challans</div>
                <div className="flex items-center gap-2"><BarChart3 size={15} color="#C084FC" /> GSTR-1 / 3B Prep</div>
                <div className="flex items-center gap-2"><Users size={15} color="#FB7185" /> 1 Owner + 5 Staff</div>
                <div className="flex items-center gap-2"><ShieldCheck size={15} color="#34D399" /> Tenant Isolated</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container" style={{ marginTop: '-2.25rem', position: 'relative', zIndex: 4 }}>
        {errorMsg && (
          <div style={{ background: '#FFF1F2', border: '1px solid #FECDD3', color: '#BE123C', padding: '0.9rem 1.1rem', borderRadius: '12px', marginBottom: '1.25rem', fontWeight: 600 }}>
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', color: '#047857', padding: '0.9rem 1.1rem', borderRadius: '12px', marginBottom: '1.25rem', fontWeight: 700 }}>
            {successMsg}
          </div>
        )}

        {/* Isolated Active ERP Session Header Bar */}
        {isAuthenticated && erpSession && (
          <div
            className="card"
            style={{
              background: '#FFFFFF',
              borderRadius: '14px',
              padding: '0.95rem 1.25rem',
              marginBottom: '1.25rem',
              border: `1.5px solid ${isStaffSession ? '#6EE7B7' : '#E9D5E1'}`,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div className="flex flex-wrap items-center gap-3">
              <span
                style={{
                  background: isStaffSession ? '#047857' : '#5B2C48',
                  color: '#FFFFFF',
                  padding: '0.28rem 0.72rem',
                  borderRadius: '999px',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                }}
              >
                {isStaffSession ? `STAFF SESSION: ${erpSession.roleLabel || 'Store Team'}` : 'STORE ADMIN / OWNER SESSION'}
              </span>
              <div>
                <div style={{ fontWeight: 800, color: '#0B2348', fontSize: '0.95rem' }}>
                  {userName} <span style={{ fontWeight: 500, color: '#64748B' }}>({userEmail})</span>
                </div>
                <div style={{ fontSize: '0.74rem', color: '#475569' }}>
                  Dedicated Offline Store ERP Login — Separate from Website Consumer &amp; Website Super Admin Panel
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleErpSignOut}
              className="btn btn-outline btn-sm"
              style={{ borderColor: '#FECDD3', color: '#BE123C' }}
            >
              <LogOut size={14} /> Sign Out (Store ERP)
            </button>
          </div>
        )}

        {/* My Stores & Team Access Cards */}
        {isAuthenticated && stores.length > 0 && (
          <div className="card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '1.5rem', marginBottom: '1.75rem' }}>
            <div className="flex flex-wrap items-center justify-between gap-3" style={{ marginBottom: '1.1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>Your Offline Stores &amp; Team Access</h2>
                <p style={{ fontSize: '0.84rem', color: '#64748B', margin: '0.2rem 0 0' }}>
                  Only Admin-approved stores unlock full Store ERP &amp; Billing functionality.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {lastSyncedAt && (
                  <span style={{ fontSize: '0.72rem', color: '#059669', background: '#ECFDF5', padding: '0.25rem 0.6rem', borderRadius: '999px', fontWeight: 700 }}>
                    ● Live Sync ({lastSyncedAt})
                  </span>
                )}
                <button type="button" onClick={() => loadData(false)} className="btn btn-outline btn-sm" disabled={loading}>
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
                {!isStaffSession && (
                  <button
                    type="button"
                    onClick={() => {
                      setResubmitStoreId(null);
                      setShowForm(!showForm);
                    }}
                    className="btn btn-sm"
                    style={{ background: '#5B2C48', color: '#FFFFFF' }}
                  >
                    {showForm ? 'Hide Registration Form' : '+ Register Another Store'}
                  </button>
                )}
              </div>
            </div>

            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 330px), 1fr))', gap: '1.1rem' }}>
              {stores.map((st) => {
                const meta = STATUS_META[st.status] || STATUS_META.pending;
                const Icon = meta.icon;
                return (
                  <div
                    key={st.store_id}
                    style={{
                      border: `1.5px solid ${st.status === 'approved' ? '#A7F3D0' : '#E2E8F0'}`,
                      borderRadius: '14px',
                      padding: '1.2rem',
                      background: '#FFFFFF',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.75rem',
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#5B2C48', fontFamily: 'monospace' }}>
                          {st.store_code} • {st.myRoleLabel || 'Store Owner'}
                        </span>
                        <h3 style={{ fontSize: '1.08rem', fontWeight: 800, margin: '0.15rem 0', color: '#0B2348' }}>
                          {st.business_name}
                        </h3>
                        <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
                          {st.business_type} • {st.city}, {st.state}
                        </div>
                      </div>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.25rem 0.6rem',
                          borderRadius: '999px',
                          background: meta.bg,
                          color: meta.color,
                          border: `1px solid ${meta.border}`,
                        }}
                      >
                        <Icon size={12} /> {meta.label}
                      </span>
                    </div>

                    {st.rejection_reason && (
                      <div style={{ background: '#FFF1F2', border: '1px solid #FECDD3', padding: '0.6rem 0.75rem', borderRadius: '8px', fontSize: '0.8rem', color: '#9F1239' }}>
                        <strong>Admin Rejection Reason:</strong> {st.rejection_reason}
                      </div>
                    )}
                    {st.additional_info_note && (
                      <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', padding: '0.6rem 0.75rem', borderRadius: '8px', fontSize: '0.8rem', color: '#92400E' }}>
                        <strong>Admin Requested Info:</strong> {st.additional_info_note}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2" style={{ marginTop: 'auto', paddingTop: '0.5rem', borderTop: '1px solid #F1F5F9' }}>
                      {st.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => onOpenStoreDashboard(st.store_id)}
                          className="btn btn-primary btn-sm flex-1"
                        >
                          Open Business ERP Dashboard <ArrowRight size={14} />
                        </button>
                      )}
                      {['rejected', 'additional_info_required'].includes(st.status) && st.myRoleKey === 'owner' && (
                        <button
                          type="button"
                          onClick={() => handleStartResubmit(st)}
                          className="btn btn-amber btn-sm flex-1"
                        >
                          <Edit3 size={14} /> Correct &amp; Resubmit
                        </button>
                      )}
                      {st.status === 'pending' && (
                        <span style={{ fontSize: '0.78rem', color: '#B45309', fontWeight: 600 }}>
                          Awaiting Kogniti Minds Super Admin verification...
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Recent Store Notifications */}
        {isAuthenticated && notifications.length > 0 && (
          <div className="card" style={{ background: '#FFFFFF', borderRadius: '14px', padding: '1rem 1.25rem', marginBottom: '1.5rem' }}>
            <div className="flex items-center gap-2" style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0B2348', marginBottom: '0.5rem' }}>
              <Bell size={15} color="#5B2C48" /> Recent Store &amp; ERP Alerts
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {notifications.slice(0, 4).map((n) => (
                <div key={n.id} style={{ fontSize: '0.8rem', color: '#334155', display: 'flex', justifyContent: 'space-between', gap: '0.75rem', padding: '0.35rem 0', borderBottom: '1px solid #F1F5F9' }}>
                  <span><strong>{n.title}:</strong> {n.message}</span>
                  <span style={{ color: '#94A3B8', whiteSpace: 'nowrap', fontSize: '0.72rem' }}>
                    {new Date(n.created_at).toLocaleDateString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Dedicated Separate Store Admin / Owner & Staff Login Portal when Signed Out */}
        {!isAuthenticated && (
          <div id="erp-isolated-auth-box" className="card" style={{ background: '#FFFFFF', borderRadius: '18px', padding: '1.85rem', border: '1.5px solid #CBD5E1', marginBottom: '1.5rem' }}>
            <div style={{ maxWidth: '660px', margin: '0 auto' }}>
              <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: '#FDF4F9', border: '1px solid #E9D5E1', color: '#5B2C48', padding: '0.25rem 0.75rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 800, marginBottom: '0.65rem' }}>
                  <ShieldCheck size={14} /> SEPARATE OFFLINE STORE ERP PORTAL (INDEPENDENT FROM WEBSITE ADMIN)
                </div>
                <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0B2348', margin: '0 0 0.35rem' }}>
                  Store Admin / Owner &amp; Staff Login
                </h2>
                <p style={{ fontSize: '0.84rem', color: '#475569', margin: 0 }}>
                  Store Owners manage store registration &amp; team settings; Store Staff use their dedicated Store Code &amp; Staff credentials.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem', background: '#F1F5F9', padding: '0.38rem', borderRadius: '12px', marginBottom: '1.25rem' }}>
                <button
                  type="button"
                  onClick={() => { setAuthTab('owner_login'); setErrorMsg(null); }}
                  style={{
                    padding: '0.6rem 0.5rem',
                    borderRadius: '9px',
                    fontWeight: 800,
                    fontSize: '0.8rem',
                    background: authTab === 'owner_login' ? '#5B2C48' : 'transparent',
                    color: authTab === 'owner_login' ? '#FFFFFF' : '#334155',
                    cursor: 'pointer',
                  }}
                >
                  Store Admin Login
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthTab('staff_login'); setErrorMsg(null); }}
                  style={{
                    padding: '0.6rem 0.5rem',
                    borderRadius: '9px',
                    fontWeight: 800,
                    fontSize: '0.8rem',
                    background: authTab === 'staff_login' ? '#047857' : 'transparent',
                    color: authTab === 'staff_login' ? '#FFFFFF' : '#334155',
                    cursor: 'pointer',
                  }}
                >
                  Store Staff Login
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthTab('owner_register'); setErrorMsg(null); }}
                  style={{
                    padding: '0.6rem 0.5rem',
                    borderRadius: '9px',
                    fontWeight: 800,
                    fontSize: '0.8rem',
                    background: authTab === 'owner_register' ? '#0B2348' : 'transparent',
                    color: authTab === 'owner_register' ? '#FFFFFF' : '#334155',
                    cursor: 'pointer',
                  }}
                >
                  Register Store Owner
                </button>
              </div>

              {authTab === 'owner_login' && (
                <form onSubmit={handleOwnerLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  <div>
                    <label className="form-label">Store Owner Email *</label>
                    <input
                      type="email"
                      className="form-input"
                      required
                      value={ownerLoginForm.email}
                      onChange={(e) => setOwnerLoginForm({ ...ownerLoginForm, email: e.target.value })}
                      placeholder="owner@yourstore.com"
                    />
                  </div>
                  <div>
                    <label className="form-label">Store Owner Password *</label>
                    <input
                      type="password"
                      className="form-input"
                      required
                      value={ownerLoginForm.password}
                      onChange={(e) => setOwnerLoginForm({ ...ownerLoginForm, password: e.target.value })}
                      placeholder="Enter your Store ERP password"
                    />
                  </div>
                  <button type="submit" disabled={authSubmitting} className="btn btn-primary btn-lg" style={{ background: '#5B2C48' }}>
                    <LogIn size={17} /> {authSubmitting ? 'Signing In...' : 'Sign In to Store Admin / Owner Panel'}
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '0.35rem 0', color: '#94A3B8', fontSize: '0.75rem', fontWeight: 700 }}>
                    <span style={{ flex: 1, height: '1px', background: '#E2E8F0' }} />
                    <span>OR</span>
                    <span style={{ flex: 1, height: '1px', background: '#E2E8F0' }} />
                  </div>

                  <button
                    type="button"
                    onClick={handleDirectGoogleSignIn}
                    disabled={googleLoading}
                    className="btn btn-outline btn-lg"
                    style={{ background: '#FFFFFF', borderColor: '#CBD5E1', color: '#0F172A', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.55rem' }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    {googleLoading ? 'Connecting Google...' : 'Continue with Google / Gmail (Store ERP Only)'}
                  </button>
                </form>
              )}

              {authTab === 'staff_login' && (
                <form onSubmit={handleStaffAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: '10px', padding: '0.7rem 0.9rem', fontSize: '0.78rem', color: '#065F46' }}>
                    <strong>Store Team / Staff Login:</strong> For Store Managers, Accountants, Inventory Managers &amp; Sales Executives added under a Store&apos;s Team panel. Access is strictly limited to your assigned Store &amp; Role permissions.
                  </div>
                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.8rem' }}>
                    <div>
                      <label className="form-label">Store Code *</label>
                      <input
                        className="form-input"
                        required
                        style={{ textTransform: 'uppercase', fontFamily: 'monospace' }}
                        value={staffForm.store_code}
                        onChange={(e) => setStaffForm({ ...staffForm, store_code: e.target.value.toUpperCase() })}
                        placeholder="e.g. KM-STR-1001 (Compulsory)"
                      />
                    </div>
                    <div>
                      <label className="form-label">Staff Email or Mobile Number *</label>
                      <input
                        className="form-input"
                        required
                        value={staffForm.identifier}
                        onChange={(e) => setStaffForm({ ...staffForm, identifier: e.target.value })}
                        placeholder="staff@store.com or 10-digit mobile"
                      />
                    </div>
                  </div>
                  {staffActivateMode ? (
                    <div>
                      <label className="form-label">Set New Staff Password (Min 6 chars) *</label>
                      <input
                        type="password"
                        className="form-input"
                        required
                        minLength={6}
                        value={staffForm.new_password}
                        onChange={(e) => setStaffForm({ ...staffForm, new_password: e.target.value })}
                        placeholder="Create your Store Staff password"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="form-label">Staff Password *</label>
                      <input
                        type="password"
                        className="form-input"
                        required
                        value={staffForm.password}
                        onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                        placeholder="Enter password set by Store Owner"
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setStaffActivateMode(!staffActivateMode)}
                      style={{ background: 'none', border: 'none', padding: 0, color: '#047857', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      {staffActivateMode ? '← Back to Staff Sign In' : 'First-Time Staff Login? Set Your Staff Password'}
                    </button>
                    <button type="submit" disabled={authSubmitting} className="btn btn-primary btn-lg" style={{ background: '#047857', borderColor: '#047857' }}>
                      <KeyRound size={16} />
                      {authSubmitting
                        ? 'Verifying...'
                        : staffActivateMode
                          ? 'Set Password & Enter Store ERP'
                          : 'Sign In as Store Staff'}
                    </button>
                  </div>
                </form>
              )}

              {authTab === 'owner_register' && (
                <form onSubmit={handleOwnerRegisterSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.8rem' }}>
                    <div>
                      <label className="form-label">Owner Full Name *</label>
                      <input
                        className="form-input"
                        required
                        value={ownerRegForm.full_name}
                        onChange={(e) => setOwnerRegForm({ ...ownerRegForm, full_name: e.target.value })}
                        placeholder="Full legal name"
                      />
                    </div>
                    <div>
                      <label className="form-label">Business Email *</label>
                      <input
                        type="email"
                        className="form-input"
                        required
                        value={ownerRegForm.email}
                        onChange={(e) => setOwnerRegForm({ ...ownerRegForm, email: e.target.value })}
                        placeholder="owner@business.com"
                      />
                    </div>
                    <div>
                      <label className="form-label">Mobile Number</label>
                      <input
                        type="tel"
                        className="form-input"
                        value={ownerRegForm.mobile}
                        onChange={(e) => setOwnerRegForm({ ...ownerRegForm, mobile: e.target.value })}
                        placeholder="10-digit mobile number"
                      />
                    </div>
                    <div>
                      <label className="form-label">Create Store Password (Min 6 chars) *</label>
                      <input
                        type="password"
                        className="form-input"
                        required
                        minLength={6}
                        value={ownerRegForm.password}
                        onChange={(e) => setOwnerRegForm({ ...ownerRegForm, password: e.target.value })}
                        placeholder="Minimum 6 characters"
                      />
                    </div>
                  </div>
                  <button type="submit" disabled={authSubmitting} className="btn btn-primary btn-lg" style={{ background: '#0B2348' }}>
                    <UserPlus size={17} /> {authSubmitting ? 'Creating Store Account...' : 'Create Store Owner Account & Continue to KYC'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Onboarding Banner when Signed In as Store Owner but Profile Not Yet Submitted */}
        {isAuthenticated && !isStaffSession && stores.length === 0 && (
          <div style={{ background: '#EFF6FF', border: '1.5px solid #93C5FD', color: '#1E3A8A', padding: '1rem 1.25rem', borderRadius: '14px', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <AlertTriangle size={22} color="#2563EB" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                Action Required: Complete &amp; Submit Your Offline Store Profile ({userEmail})
              </div>
              <div style={{ fontSize: '0.82rem', marginTop: '0.2rem' }}>
                You are signed into your dedicated Store Owner account. Complete your store business details, GST/PAN, address, and KYC documents below. Full ERP dashboard access unlocks automatically as soon as Kogniti Minds Super Admin approves your application.
              </div>
            </div>
          </div>
        )}

        {isAuthenticated && isStaffSession && stores.length === 0 && (
          <div className="card" style={{ background: '#FFFBEB', border: '1.5px solid #FDE68A', padding: '1.5rem', borderRadius: '14px', marginBottom: '1.25rem' }}>
            <strong style={{ color: '#92400E' }}>No Active Approved Store Found for Staff ({userEmail})</strong>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.84rem', color: '#78350F' }}>
              Please verify with your Store Owner that your Staff account is active and the Store registration is approved.
            </p>
          </div>
        )}

        {/* Offline Store Registration Form (Owner Only) */}
        {isAuthenticated && !isStaffSession && showForm && (
          <div className="card" style={{ background: '#FFFFFF', borderRadius: '18px', padding: '1.75rem' }}>
            <div className="flex flex-wrap items-center justify-between gap-3" style={{ marginBottom: '1.25rem', borderBottom: '1px solid #E2E8F0', paddingBottom: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: '#0B2348' }}>
                  {resubmitStoreId ? 'Update & Resubmit Store Application' : 'Complete Your Offline Store Profile & KYC'}
                </h2>
                <p style={{ fontSize: '0.85rem', color: '#64748B', margin: '0.25rem 0 0' }}>
                  Submit accurate KYC &amp; business profile details for Kogniti Minds Admin review.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmitApplication} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '1rem' }}>
                <div>
                  <label className="form-label">Store / Business Name *</label>
                  <input className="form-input" required value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} placeholder="e.g. Bharat Stationery & Traders" />
                </div>
                <div>
                  <label className="form-label">Owner Name *</label>
                  <input className="form-input" required value={form.owner_name} onChange={(e) => setForm({ ...form, owner_name: e.target.value })} placeholder="Full legal name" />
                </div>
                <div>
                  <label className="form-label">Business Email *</label>
                  <input type="email" className="form-input" required value={form.owner_email} onChange={(e) => setForm({ ...form, owner_email: e.target.value })} placeholder="store@company.com" />
                </div>
                <div>
                  <label className="form-label">Mobile Number *</label>
                  <input type="tel" name="erp_store_mobile" autoComplete="off" className="form-input" required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} placeholder="Enter 10-digit mobile number" />
                </div>
              </div>

              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                <div>
                  <label className="form-label">Business Category *</label>
                  <select className="form-select" value={form.business_category} onChange={(e) => setForm({ ...form, business_category: e.target.value })}>
                    {BUSINESS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Business Type *</label>
                  <select className="form-select" value={form.business_type} onChange={(e) => setForm({ ...form, business_type: e.target.value as any })}>
                    {['Retail', 'Wholesale', 'Distributor', 'Manufacturer', 'Other'].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">GSTIN (Optional where exempt)</label>
                  <input className="form-input" maxLength={15} style={{ textTransform: 'uppercase', fontFamily: 'monospace' }} value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} placeholder="e.g. 09AALCK4750F1ZC" />
                </div>
                <div>
                  <label className="form-label">PAN Details</label>
                  <input className="form-input" maxLength={10} style={{ textTransform: 'uppercase', fontFamily: 'monospace' }} value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} placeholder="e.g. AALCK4750F" />
                </div>
              </div>

              <div>
                <label className="form-label">Store Full Street Address *</label>
                <input className="form-input" required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Shop/Plot No, Street, Market / Industrial Area" />
              </div>

              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                <div>
                  <label className="form-label">State *</label>
                  <select className="form-select" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })}>
                    {INDIAN_STATES_GST.map((s) => <option key={s.code} value={s.name}>{s.name} ({s.code})</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">District *</label>
                  <input className="form-input" required value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} placeholder="District" />
                </div>
                <div>
                  <label className="form-label">City / Town *</label>
                  <input className="form-input" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City" />
                </div>
                <div>
                  <label className="form-label">PIN Code *</label>
                  <input className="form-input" required maxLength={6} value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} placeholder="6-digit PIN" />
                </div>
              </div>

              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
                <div>
                  <label className="form-label">Subscription Plan</label>
                  <select className="form-select" value={form.subscription_plan_id} onChange={(e) => setForm({ ...form, subscription_plan_id: e.target.value })}>
                    {(plans.length > 0 ? plans : [{ id: 'free', name: 'Free Starter Plan', maxTeamMembersPerStore: 5 }]).map((p: any) => (
                      <option key={p.id} value={p.id}>{p.name} (Up to {p.maxTeamMembersPerStore} Team Members)</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Store Description</label>
                  <input className="form-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Brief overview of products/services offered" />
                </div>
              </div>

              {/* Document Uploads */}
              <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '1.1rem' }}>
                <div className="flex items-center gap-2" style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0B2348', marginBottom: '0.75rem' }}>
                  <Upload size={16} color="#5B2C48" /> KYC Documents & Store Branding (Stored Encrypted / Private on Server)
                </div>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
                  {[
                    { key: 'gst_certificate', label: 'GST Certificate (PDF/Img)' },
                    { key: 'msme_udyam', label: 'MSME / Udyam Certificate (Optional)' },
                    { key: 'business_registration', label: 'Business Registration (Optional)' },
                    { key: 'store_logo', label: 'Store Logo (PNG/JPG)' },
                  ].map((item) => (
                    <div key={item.key} style={{ background: '#FFFFFF', border: '1px dashed #CBD5E1', borderRadius: '8px', padding: '0.75rem' }}>
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>{item.label}</div>
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        onChange={(e) => handleFilePick(item.key as any, item.label, e.target.files?.[0])}
                        style={{ fontSize: '0.75rem', width: '100%' }}
                      />
                      {uploads[item.key] && (
                        <div style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 700, marginTop: '0.25rem' }}>
                          ✓ Ready: {uploads[item.key].original_filename}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {resubmitStoreId && (
                <div>
                  <label className="form-label">Resubmission Note for Admin</label>
                  <input className="form-input" value={form.resubmission_note} onChange={(e) => setForm({ ...form, resubmission_note: e.target.value })} placeholder="Explain what details or documents were updated" />
                </div>
              )}

              <div className="flex items-center justify-end gap-3">
                {stores.length > 0 && (
                  <button type="button" onClick={() => setShowForm(false)} className="btn btn-outline">
                    Cancel
                  </button>
                )}
                <button type="submit" disabled={submitting} className="btn btn-primary btn-lg" style={{ background: 'linear-gradient(135deg, #5B2C48 0%, #3E1B30 100%)' }}>
                  <Building2 size={18} />
                  {submitting
                    ? 'Submitting Application...'
                    : resubmitStoreId
                      ? 'Resubmit Store Application'
                      : 'Submit Store Application for Approval'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
