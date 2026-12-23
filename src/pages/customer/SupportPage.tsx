import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Phone,
  Mail,
  Clock,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  Send,
  HelpCircle,
  Package,
  Building2,
  ExternalLink,
  Search,
  Copy,
  Check,
  AlertCircle,
  Calendar,
  Lock,
  LogIn,
  RefreshCw,
  Bot,
  Star,
  RotateCcw,
  Mic,
} from 'lucide-react';
import { getTelUrl, getWhatsAppUrl, getWhatsAppDisplayNumber } from '../../config/whatsappConfig';
import { supportTicketService } from '../../services/supportTicketService';
import { aiSupportService } from '../../services/aiSupportService';
import { SupportTicket } from '../../types';
import { useAuth } from '../../context/AuthContext';

interface SupportPageProps {
  setActiveTab: (tab: string) => void;
  onOpenAuth?: (mode?: 'login' | 'register', notice?: string) => void;
}

export const SupportPage: React.FC<SupportPageProps> = ({ setActiveTab, onOpenAuth }) => {
  const { b2cUser, b2bBusiness } = useAuth();
  const isAuthenticated = Boolean(
    (b2cUser?.id && b2cUser?.email) || (b2bBusiness?.id && b2bBusiness?.businessEmail)
  );
  const accountId = b2cUser?.id || b2bBusiness?.id || '';
  const accountName = b2cUser?.name || b2bBusiness?.contactPerson || b2bBusiness?.companyName || '';
  const accountEmail = b2cUser?.email || b2bBusiness?.businessEmail || '';
  const accountPhone = b2cUser?.phone || b2bBusiness?.mobile || '';

  const getParams = () => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      return {
        method: p.get('method') || '',
        orderId: p.get('orderId') || '',
      };
    }
    return { method: '', orderId: '' };
  };

  const { method, orderId } = getParams();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [orderRef, setOrderRef] = useState(orderId);
  const [inquiryType, setInquiryType] = useState('order_support');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdTicket, setCreatedTicket] = useState<SupportTicket | null>(null);
  const [copiedTkt, setCopiedTkt] = useState(false);

  // Live Ticket Status Tracker & Authenticated My Tickets
  const [trackQuery, setTrackQuery] = useState('');
  const [isTracking, setIsTracking] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [trackedTicket, setTrackedTicket] = useState<Partial<SupportTicket> | null>(null);
  const [myTickets, setMyTickets] = useState<Partial<SupportTicket>[]>([]);
  const [loadingMyTickets, setLoadingMyTickets] = useState(false);
  const [custReplyText, setCustReplyText] = useState('');
  const [sendingCustReply, setSendingCustReply] = useState(false);
  const [csatRating, setCsatRating] = useState(5);
  const [csatFeedback, setCsatFeedback] = useState('');
  const [csatMessage, setCsatMessage] = useState('');

  // Compulsory Login Popup + Auto Redirect Countdown
  const [showLoginPopup, setShowLoginPopup] = useState(false);
  const [redirectSeconds, setRedirectSeconds] = useState(2);

  useEffect(() => {
    if (isAuthenticated) {
      if (!name && accountName) setName(accountName);
      if (accountEmail) setEmail(accountEmail);
      setShowLoginPopup(false);
    }
  }, [isAuthenticated, accountName, accountEmail]);

  const loadMyTickets = async () => {
    if (!isAuthenticated || !accountEmail || !accountId) {
      setMyTickets([]);
      return;
    }
    setLoadingMyTickets(true);
    const list = await supportTicketService.listMyTickets(accountEmail, accountId);
    setMyTickets(list);
    setLoadingMyTickets(false);
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadMyTickets();
    } else {
      setMyTickets([]);
    }
  }, [isAuthenticated, accountEmail, accountId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const p = new URLSearchParams(window.location.search);
    const tParam = p.get('trackTicket') || p.get('ticket');
    if (tParam) {
      setTrackQuery(tParam.toUpperCase());
      handleTrackTicket(undefined, tParam.toUpperCase());
    }
  }, []);

  const redirectToLoginPage = () => {
    setShowLoginPopup(false);
    if (onOpenAuth) {
      onOpenAuth(
        'login',
        'Account login is compulsory before raising a Support Ticket so you can track its status anytime.'
      );
    } else if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/login');
      setActiveTab('home');
    }
  };

  useEffect(() => {
    if (!showLoginPopup) return;
    setRedirectSeconds(2);
    const interval = setInterval(() => {
      setRedirectSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          redirectToLoginPage();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [showLoginPopup]);

  const officialEmail = 'support@kognitiminds.com';
  const officialPhoneDisplay = '+91 9931648595';
  const officialPhoneRaw = '9931648595';

  const defaultWhatsMessage = orderRef
    ? `Hello Kogniti Minds Support, I need assistance with Order #${orderRef}.`
    : 'Hello Kogniti Minds Support, I would like to inquire about your sustainable agro-paper products and services.';

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!isAuthenticated || !accountId) {
      setShowLoginPopup(true);
      return;
    }

    const cleanEmail = (accountEmail || email).trim();
    if (!name.trim() || !cleanEmail || !message.trim()) {
      setSubmitError('Please enter your Full Name, valid Email Address, and Detailed Message.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setSubmitError('Please enter a valid Email Address so we can send your Ticket Number.');
      return;
    }

    setIsSubmitting(true);
    const res = await supportTicketService.createTicket({
      customerId: accountId,
      customerName: name.trim(),
      customerEmail: cleanEmail,
      customerPhone: phone.trim(),
      orderRef: orderRef.trim(),
      inquiryType,
      message: message.trim(),
    });
    setIsSubmitting(false);

    if (!res.success || !res.ticket) {
      setSubmitError(res.error || 'Could not submit your support ticket. Please try again.');
      return;
    }

    setCreatedTicket(res.ticket);
    setSubmitted(true);
    setTrackQuery(res.ticket.ticketNumber);
    setTrackedTicket(res.ticket);
    setMyTickets((prev) => [res.ticket!, ...prev.filter((x) => x.ticketNumber !== res.ticket!.ticketNumber)]);
    setMessage('');
  };

  const handleTrackTicket = async (e?: React.FormEvent, explicitNumber?: string) => {
    if (e) e.preventDefault();
    const num = (explicitNumber ?? trackQuery).trim().toUpperCase();
    setTrackError('');
    if (!num) {
      setTrackError('Please enter your Ticket Number (e.g. KM-TKT-20261218-0001).');
      return;
    }
    setIsTracking(true);
    const res = await supportTicketService.trackTicket(num);
    setIsTracking(false);
    if (!res.success || !res.ticket) {
      setTrackedTicket(null);
      setTrackError(res.error || `No support ticket found for ${num}`);
      return;
    }
    setTrackedTicket(res.ticket);
  };

  const getTicketStatusBadge = (status?: string) => {
    const map: Record<string, { label: string; bg: string; color: string; border: string }> = {
      new: { label: 'New', bg: '#EDE9FE', color: '#6D28D9', border: '#C4B5FD' },
      open: { label: 'Open (Awaiting Resolution)', bg: '#FEF3C7', color: '#B45309', border: '#FCD34D' },
      assigned: { label: 'Assigned to Executive', bg: '#E0F2FE', color: '#0284C7', border: '#7DD3FC' },
      in_progress: { label: 'In Progress (Being Resolved)', bg: '#DBEAFE', color: '#0369A1', border: '#93C5FD' },
      waiting_for_customer: { label: 'Waiting for Customer', bg: '#FFEDD5', color: '#C2410C', border: '#FDBA74' },
      on_hold: { label: 'On Hold', bg: '#FEE2E2', color: '#B91C1C', border: '#FCA5A5' },
      escalated: { label: 'Escalated to Senior Support', bg: '#FEF2F2', color: '#DC2626', border: '#F87171' },
      resolved: { label: 'Solved / Resolved', bg: '#DCFCE7', color: '#15803D', border: '#86EFAC' },
      closed: { label: 'Closed', bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' },
    };
    return map[status || 'open'] || map.open;
  };

  const handleCustomerTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedTicket?.ticketNumber || !custReplyText.trim()) return;
    if (!isAuthenticated || !accountId) {
      setShowLoginPopup(true);
      return;
    }
    setSendingCustReply(true);
    const res = await supportTicketService.replyToTicket({
      ticketNumber: trackedTicket.ticketNumber,
      message: custReplyText.trim(),
      senderName: accountName || 'Customer',
      customerEmail: accountEmail,
      customerId: accountId,
      isAdmin: false,
    });
    setSendingCustReply(false);
    if (res.success && res.ticket) {
      setCustReplyText('');
      setTrackedTicket(res.ticket);
      loadMyTickets();
    }
  };

  const handleTicketSatisfaction = async (satisfied: boolean) => {
    if (!trackedTicket?.ticketNumber) return;
    const effectiveRating = satisfied ? Math.max(3, csatRating) : Math.min(2, csatRating);
    const res = await aiSupportService.submitFeedback({
      ticketNumber: trackedTicket.ticketNumber,
      rating: effectiveRating,
      satisfied,
      feedback: csatFeedback,
    });
    if (res.success && res.ticket) {
      setTrackedTicket(res.ticket);
      setCsatMessage(
        res.autoReopened
          ? 'Your ticket has been automatically reopened and escalated to a Senior Support Executive.'
          : 'Thank you for rating your resolution experience!'
      );
      loadMyTickets();
    }
  };

  return (
    <div style={{ background: '#F8FAFC', minHeight: '85vh', padding: '2rem 1.25rem 4rem' }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
        {/* Breadcrumb Navigation */}
        <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: '#64748B' }}>
          <button
            onClick={() => {
              window.history.pushState(null, '', '/');
              setActiveTab('home');
            }}
            style={{ background: 'none', border: 'none', padding: 0, color: '#0284C7', cursor: 'pointer', fontWeight: 600 }}
          >
            Home
          </button>
          <span>/</span>
          <span style={{ color: '#0F172A', fontWeight: 700 }}>Customer Support & Help Desk</span>
        </div>

        {/* Hero Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
            borderRadius: '20px',
            padding: '2.5rem 2rem',
            color: '#FFFFFF',
            marginBottom: '2rem',
            boxShadow: '0 4px 20px rgba(2, 132, 199, 0.25)',
          }}
        >
          <div style={{ maxWidth: '720px' }}>
            <span
              style={{
                background: 'rgba(255,255,255,0.2)',
                color: '#FFFFFF',
                padding: '0.25rem 0.75rem',
                borderRadius: '20px',
                fontSize: '0.8rem',
                fontWeight: 700,
                display: 'inline-block',
                marginBottom: '0.75rem',
              }}
            >
              KOGNITI MINDS CUSTOMER CARE
            </span>
            <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 0.5rem' }}>
              How Can We Help You Today?
            </h1>
            <p style={{ margin: 0, fontSize: '0.95rem', opacity: 0.9, lineHeight: 1.5 }}>
              Dedicated support for B2C retail orders, B2B institutional procurement, ONDC network transactions, and product inquiries.
            </p>
            <div style={{ marginTop: '1.15rem', display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('km:open-ai-support'))}
                style={{
                  background: '#FFFFFF',
                  color: '#5B2C48',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '0.65rem 1.1rem',
                  fontWeight: 800,
                  fontSize: '0.88rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  boxShadow: '0 6px 18px rgba(0,0,0,0.18)',
                }}
              >
                <Bot size={18} /> Launch KOGNITI AI Support (Instant Resolution)
              </button>
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('km:open-ai-support', { detail: { startVoice: true } })
                  )
                }
                style={{
                  background: 'rgba(16, 185, 129, 0.22)',
                  color: '#FFFFFF',
                  border: '1.5px solid rgba(167, 243, 208, 0.6)',
                  borderRadius: '10px',
                  padding: '0.65rem 1.1rem',
                  fontWeight: 800,
                  fontSize: '0.88rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
                }}
              >
                <Mic size={18} /> Speak Voice Command
              </button>
            </div>
          </div>
        </div>

        {/* 3 Primary Working Action Cards (WhatsApp, Phone, Email) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '1.5rem',
            marginBottom: '2.5rem',
          }}
        >
          {/* Card 1: WhatsApp Support */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '16px',
              padding: '1.75rem',
              border: method === 'whatsapp' ? '2px solid #25D366' : '1px solid #E2E8F0',
              boxShadow: method === 'whatsapp' ? '0 4px 16px rgba(37, 211, 102, 0.2)' : '0 2px 10px rgba(0,0,0,0.04)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '12px',
                  background: '#DCFCE7',
                  color: '#15803D',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <MessageSquare size={24} color="#15803D" />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0F172A', marginBottom: '0.35rem' }}>
                WhatsApp Support
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#64748B', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                Instant real-time chat with our customer support executive. Share order slips, photos, or institutional inquiries.
              </p>
            </div>
            <a
              href={getWhatsAppUrl(defaultWhatsMessage, officialPhoneRaw)}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                padding: '0.75rem 1.25rem',
                borderRadius: '10px',
                background: '#25D366',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.9rem',
                textDecoration: 'none',
                boxShadow: '0 2px 8px rgba(37, 211, 102, 0.3)',
              }}
            >
              <MessageSquare size={16} />
              <span>Chat on WhatsApp ({officialPhoneDisplay})</span>
            </a>
          </div>

          {/* Card 2: Phone Support */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '16px',
              padding: '1.75rem',
              border: method === 'phone' ? '2px solid #0284C7' : '1px solid #E2E8F0',
              boxShadow: method === 'phone' ? '0 4px 16px rgba(2, 132, 199, 0.2)' : '0 2px 10px rgba(0,0,0,0.04)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '12px',
                  background: '#E0F2FE',
                  color: '#0284C7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <Phone size={24} color="#0284C7" />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0F172A', marginBottom: '0.35rem' }}>
                Telephone Desk
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#64748B', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                Call our customer care center directly for order updates, dispatch queries, or wholesale bulk paper quotations.
              </p>
            </div>
            <a
              href={getTelUrl(officialPhoneRaw)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                padding: '0.75rem 1.25rem',
                borderRadius: '10px',
                background: '#0F172A',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.9rem',
                textDecoration: 'none',
              }}
            >
              <Phone size={16} />
              <span>Call {officialPhoneDisplay}</span>
            </a>
          </div>

          {/* Card 3: Email Support */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '16px',
              padding: '1.75rem',
              border: method === 'email' ? '2px solid #7C3AED' : '1px solid #E2E8F0',
              boxShadow: method === 'email' ? '0 4px 16px rgba(124, 58, 237, 0.2)' : '0 2px 10px rgba(0,0,0,0.04)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '12px',
                  background: '#EDE9FE',
                  color: '#7C3AED',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <Mail size={24} color="#7C3AED" />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0F172A', marginBottom: '0.35rem' }}>
                Official Email Desk
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#64748B', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                Send formal corporate POs, tender documentation, invoice requests, or order cancellation notices.
              </p>
            </div>
            <a
              href={`mailto:${officialEmail}?subject=${encodeURIComponent(
                orderRef ? `Support Request for Order #${orderRef}` : 'Support Request: Kogniti Minds'
              )}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                padding: '0.75rem 1.25rem',
                borderRadius: '10px',
                background: '#7C3AED',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.9rem',
                textDecoration: 'none',
                boxShadow: '0 2px 8px rgba(124, 58, 237, 0.25)',
              }}
            >
              <Mail size={16} />
              <span>Email: {officialEmail}</span>
            </a>
          </div>
        </div>

        {/* Support Request Form & Help Info */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
            gap: '2rem',
          }}
        >
          {/* Ticket Submission Form */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '20px',
              padding: '2rem',
              border: '1px solid #E2E8F0',
              boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
            }}
          >
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0F172A', marginBottom: '0.35rem' }}>
              Send an Online Support Ticket
            </h2>
            <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1rem' }}>
              Our support team will respond via email or phone within 2-4 business hours.
            </p>

            {!isAuthenticated ? (
              <div
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: '10px',
                  background: '#EFF6FF',
                  border: '1.5px solid #BFDBFE',
                  marginBottom: '1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.82rem', color: '#1E3A8A' }}>
                  <Lock size={16} color="#2563EB" style={{ flexShrink: 0 }} />
                  <span>
                    <strong>Login Compulsory:</strong> Sign in or create an account to raise a Support Ticket and track updates anytime.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLoginPopup(true)}
                  style={{
                    padding: '0.45rem 0.9rem',
                    borderRadius: '8px',
                    background: '#0284C7',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
                  <LogIn size={14} /> Sign In / Register
                </button>
              </div>
            ) : (
              <div
                style={{
                  padding: '0.65rem 0.9rem',
                  borderRadius: '8px',
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  marginBottom: '1.15rem',
                  fontSize: '0.8rem',
                  color: '#065F46',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <CheckCircle2 size={15} color="#059669" style={{ flexShrink: 0 }} />
                <span>
                  Signed in as <strong>{accountEmail}</strong> — your ticket will sync automatically to your account.
                </span>
              </div>
            )}

            {submitted && createdTicket ? (
              <div
                style={{
                  padding: '1.5rem',
                  borderRadius: '14px',
                  background: '#F0FDF4',
                  border: '1.5px solid #86EFAC',
                  textAlign: 'center',
                }}
              >
                <CheckCircle2 size={42} color="#15803D" style={{ margin: '0 auto 0.65rem' }} />
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#166534', marginBottom: '0.35rem' }}>
                  Support Ticket Registered Successfully
                </h3>
                <p style={{ fontSize: '0.84rem', color: '#15803D', marginBottom: '1rem' }}>
                  A confirmation message with your Ticket Number has been sent to <strong>{createdTicket.customerEmail}</strong> and alerted to <strong>support@kognitiminds.com</strong>.
                </p>

                <div
                  style={{
                    background: '#FFFFFF',
                    border: '1.5px dashed #0284C7',
                    borderRadius: '10px',
                    padding: '0.9rem 1rem',
                    marginBottom: '1rem',
                  }}
                >
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0369A1', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Your Ticket Number
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginTop: '0.25rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0B2348', fontFamily: 'monospace' }}>
                      {createdTicket.ticketNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(createdTicket.ticketNumber);
                        setCopiedTkt(true);
                        setTimeout(() => setCopiedTkt(false), 2000);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        padding: '0.25rem 0.6rem',
                        borderRadius: '6px',
                        border: '1px solid #CBD5E1',
                        background: '#F8FAFC',
                        color: '#0F172A',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {copiedTkt ? <Check size={13} color="#16A34A" /> : <Copy size={13} />}
                      {copiedTkt ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                {createdTicket.emailNotificationStatus && !createdTicket.emailNotificationStatus.customerSent && (
                  <div style={{ fontSize: '0.75rem', color: '#B45309', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '8px', padding: '0.5rem 0.75rem', marginBottom: '0.9rem' }}>
                    Note: Ticket saved in our Support Portal. Email relay note: {createdTicket.emailNotificationStatus.error || 'Queued'}.
                  </div>
                )}

                <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setCreatedTicket(null);
                    }}
                    style={{
                      padding: '0.55rem 1.1rem',
                      background: '#15803D',
                      color: '#fff',
                      borderRadius: '8px',
                      border: 'none',
                      fontWeight: 700,
                      fontSize: '0.84rem',
                      cursor: 'pointer',
                    }}
                  >
                    Submit Another Ticket
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitInquiry}>
                {submitError && (
                  <div
                    style={{
                      padding: '0.75rem 0.9rem',
                      borderRadius: '8px',
                      background: '#FFF1F2',
                      border: '1px solid #FECDD3',
                      color: '#BE123C',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      marginBottom: '1rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    <span>{submitError}</span>
                  </div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                      Your Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      readOnly={isAuthenticated && Boolean(accountEmail)}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. rahul@example.com"
                      style={{
                        width: '100%',
                        padding: '0.65rem 0.85rem',
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        fontSize: '0.9rem',
                        background: isAuthenticated && accountEmail ? '#F1F5F9' : '#FFFFFF',
                        color: isAuthenticated && accountEmail ? '#475569' : '#0F172A',
                      }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      name="support_contact_number"
                      autoComplete="off"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Enter 10-digit mobile number"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                      Order Reference (if applicable)
                    </label>
                    <input
                      type="text"
                      value={orderRef}
                      onChange={(e) => setOrderRef(e.target.value)}
                      placeholder="e.g. KM-2026-001"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem' }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    Inquiry Nature
                  </label>
                  <select
                    value={inquiryType}
                    onChange={(e) => setInquiryType(e.target.value)}
                    style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', background: '#FFFFFF' }}
                  >
                    <option value="order_support">Order Status & Delivery Tracking</option>
                    <option value="complaint">Product Quality / Complaint</option>
                    <option value="cancellation">Cancellation & Refund Assistance</option>
                    <option value="gst">GST Invoice / Tax Query</option>
                    <option value="b2b_wholesale">B2B Wholesale / Institutional Quotation</option>
                    <option value="ondc">ONDC Network Inquiry</option>
                    <option value="product_specs">Product Specifications & Custom GSM</option>
                    <option value="feedback">General Feedback & Suggestions</option>
                  </select>
                </div>

                <div style={{ marginBottom: '1.25rem' }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    Detailed Message *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Describe your question or issue in detail..."
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem' }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  style={{
                    width: '100%',
                    padding: '0.85rem',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '0.95rem',
                    border: 'none',
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)',
                  }}
                >
                  <Send size={16} />
                  <span>
                    {isSubmitting
                      ? 'Sending Request...'
                      : isAuthenticated
                      ? 'Submit Support Ticket'
                      : 'Sign In & Submit Support Ticket'}
                  </span>
                </button>
              </form>
            )}
          </div>

          {/* Company Statutory & Ticket Status Tracker */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Logged-In Customer: My Support Tickets */}
            {isAuthenticated && (
              <div
                style={{
                  background: '#FFFFFF',
                  borderRadius: '16px',
                  padding: '1.5rem',
                  border: '1.5px solid #93C5FD',
                  boxShadow: '0 4px 14px rgba(37, 99, 235, 0.08)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', gap: '0.5rem' }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#0B2348', margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <MessageSquare size={17} color="#2563EB" /> My Support Tickets ({myTickets.length})
                  </h3>
                  <button
                    type="button"
                    onClick={loadMyTickets}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#0284C7',
                      background: '#F0F9FF',
                      border: '1px solid #BAE6FD',
                      borderRadius: '6px',
                      padding: '0.28rem 0.55rem',
                      cursor: 'pointer',
                    }}
                  >
                    <RefreshCw size={12} className={loadingMyTickets ? 'animate-spin' : ''} /> Refresh
                  </button>
                </div>

                {loadingMyTickets ? (
                  <p style={{ fontSize: '0.82rem', color: '#64748B', margin: 0 }}>Loading your tickets...</p>
                ) : myTickets.length === 0 ? (
                  <p style={{ fontSize: '0.82rem', color: '#64748B', margin: 0 }}>
                    You have not raised any support tickets yet. Any ticket submitted from this account will appear here.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: '260px', overflowY: 'auto' }}>
                    {myTickets.map((t) => {
                      const meta = getTicketStatusBadge(t.status);
                      return (
                        <div
                          key={t.ticketNumber}
                          onClick={() => {
                            if (t.ticketNumber) {
                              setTrackQuery(t.ticketNumber);
                              setTrackedTicket(t);
                            }
                          }}
                          style={{
                            padding: '0.7rem 0.85rem',
                            borderRadius: '10px',
                            background: '#F8FAFC',
                            border: '1px solid #E2E8F0',
                            cursor: 'pointer',
                            fontSize: '0.8rem',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <strong style={{ fontFamily: 'monospace', color: '#0B2348' }}>#{t.ticketNumber}</strong>
                            <span style={{ padding: '0.15rem 0.5rem', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 800, background: meta.bg, color: meta.color, border: `1px solid ${meta.border}` }}>
                              {meta.label}
                            </span>
                          </div>
                          <div style={{ color: '#475569', marginTop: '0.2rem' }}>{t.inquiryLabel}</div>
                          {(t.expectedResolutionDays !== null && t.expectedResolutionDays !== undefined || t.expectedResolutionDate) && (
                            <div style={{ color: '#0369A1', fontSize: '0.74rem', fontWeight: 700, marginTop: '0.2rem' }}>
                              ETA: {t.expectedResolutionDays ? `Within ${t.expectedResolutionDays} day(s)` : ''} {t.expectedResolutionDate ? `(${t.expectedResolutionDate})` : ''}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            {/* Live Support Ticket Status Tracker */}
            <div
              style={{
                background: '#FFFFFF',
                borderRadius: '16px',
                padding: '1.5rem',
                border: '1.5px solid #BAE6FD',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.08)',
              }}
            >
              <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#0B2348', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Search size={18} color="#0284C7" />
                <span>Track Support Ticket Status</span>
              </h3>
              <p style={{ fontSize: '0.8rem', color: '#64748B', marginBottom: '0.85rem' }}>
                Enter your Ticket Number (e.g. <strong>KM-TKT-20261218-0001</strong>) to check live status, Hold notices, or expected resolution date.
              </p>

              <form onSubmit={(e) => handleTrackTicket(e)} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value.toUpperCase())}
                  placeholder="Enter Ticket Number (KM-TKT-...)"
                  style={{
                    flex: '1 1 180px',
                    padding: '0.6rem 0.8rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.85rem',
                    fontFamily: 'monospace',
                  }}
                />
                <button
                  type="submit"
                  disabled={isTracking}
                  style={{
                    padding: '0.6rem 1rem',
                    borderRadius: '8px',
                    background: '#0B2348',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  {isTracking ? 'Checking...' : 'Check Status'}
                </button>
              </form>

              {trackError && (
                <div style={{ marginTop: '0.75rem', fontSize: '0.8rem', color: '#BE123C', fontWeight: 600 }}>
                  {trackError}
                </div>
              )}

              {trackedTicket && (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '1rem',
                    borderRadius: '10px',
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    fontSize: '0.82rem',
                  }}
                >
                  {(() => {
                    const meta = getTicketStatusBadge(trackedTicket.status);
                    return (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                          <strong style={{ fontFamily: 'monospace', fontSize: '0.92rem', color: '#0B2348' }}>
                            #{trackedTicket.ticketNumber}
                          </strong>
                          <span
                            style={{
                              padding: '0.2rem 0.65rem',
                              borderRadius: '999px',
                              fontSize: '0.74rem',
                              fontWeight: 800,
                              background: meta.bg,
                              color: meta.color,
                              border: `1px solid ${meta.border}`,
                            }}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div style={{ color: '#475569', marginBottom: '0.35rem' }}>
                          <strong>Subject:</strong> {trackedTicket.inquiryLabel}
                          {trackedTicket.department ? ` • Dept: ${trackedTicket.department}` : ''}
                          {trackedTicket.assignedExecutiveName ? ` • Assigned: ${trackedTicket.assignedExecutiveName}` : ''}
                        </div>
                        {(trackedTicket.expectedResolutionDays !== null && trackedTicket.expectedResolutionDays !== undefined || trackedTicket.expectedResolutionDate) && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#0369A1', fontWeight: 700, background: '#E0F2FE', padding: '0.45rem 0.65rem', borderRadius: '6px', marginTop: '0.5rem' }}>
                            <Calendar size={14} />
                            <span>
                              Expected Resolution:{' '}
                              {trackedTicket.expectedResolutionDays ? `Within ${trackedTicket.expectedResolutionDays} day(s)` : ''}
                              {trackedTicket.expectedResolutionDays && trackedTicket.expectedResolutionDate ? ' • ' : ''}
                              {trackedTicket.expectedResolutionDate ? `By ${trackedTicket.expectedResolutionDate}` : ''}
                            </span>
                          </div>
                        )}
                        {trackedTicket.status === 'on_hold' && trackedTicket.holdReason && (
                          <div style={{ color: '#991B1B', background: '#FEE2E2', padding: '0.5rem 0.65rem', borderRadius: '6px', marginTop: '0.5rem' }}>
                            <strong>Hold Reason:</strong> {trackedTicket.holdReason}
                          </div>
                        )}
                        {trackedTicket.resolutionNote && (
                          <div style={{ color: '#1E293B', background: '#FFFFFF', border: '1px solid #CBD5E1', padding: '0.5rem 0.65rem', borderRadius: '6px', marginTop: '0.5rem' }}>
                            <strong>Support Update:</strong> {trackedTicket.resolutionNote}
                          </div>
                        )}

                        {trackedTicket.aiTroubleshootingSteps && trackedTicket.aiTroubleshootingSteps.length > 0 && (
                          <div style={{ marginTop: '0.5rem', background: '#FDF4F9', padding: '0.5rem 0.65rem', borderRadius: '6px', border: '1px solid #E9D5E1', fontSize: '0.76rem' }}>
                            <strong>AI Steps Performed:</strong> {trackedTicket.aiTroubleshootingSteps.join(' → ')}
                          </div>
                        )}

                        {trackedTicket.replies && trackedTicket.replies.length > 0 && (
                          <div style={{ marginTop: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                            <strong style={{ fontSize: '0.76rem', color: '#334155' }}>Conversation Updates:</strong>
                            {trackedTicket.replies.map((r) => (
                              <div key={r.id} style={{ padding: '0.45rem 0.6rem', borderRadius: '6px', background: r.senderRole === 'customer' ? '#FFFFFF' : '#EFF6FF', border: '1px solid #E2E8F0', fontSize: '0.78rem' }}>
                                <strong>{r.senderName}:</strong> {r.message}
                              </div>
                            ))}
                          </div>
                        )}

                        {isAuthenticated && (
                          <form onSubmit={handleCustomerTicketReply} style={{ marginTop: '0.6rem', display: 'flex', gap: '0.4rem' }}>
                            <input
                              value={custReplyText}
                              onChange={(e) => setCustReplyText(e.target.value)}
                              placeholder="Send follow-up reply to support team..."
                              style={{ flex: 1, padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }}
                            />
                            <button type="submit" disabled={sendingCustReply || !custReplyText.trim()} className="btn btn-primary btn-sm">
                              <Send size={13} /> Reply
                            </button>
                          </form>
                        )}

                        {['resolved', 'closed'].includes(trackedTicket.status || '') && (
                          <div style={{ marginTop: '0.75rem', padding: '0.65rem', borderRadius: '8px', background: '#ECFDF5', border: '1px solid #A7F3D0' }}>
                            <div style={{ fontWeight: 700, fontSize: '0.78rem', color: '#065F46', marginBottom: '0.35rem' }}>
                              Are you satisfied with this resolution?
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', marginBottom: '0.4rem' }}>
                              {[1, 2, 3, 4, 5].map((st) => (
                                <button key={st} type="button" onClick={() => setCsatRating(st)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                                  <Star size={18} fill={st <= csatRating ? '#F59E0B' : 'none'} color={st <= csatRating ? '#F59E0B' : '#94A3B8'} />
                                </button>
                              ))}
                            </div>
                            <input
                              value={csatFeedback}
                              onChange={(e) => setCsatFeedback(e.target.value)}
                              placeholder="Share feedback or explain what is still unresolved..."
                              style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.78rem', marginBottom: '0.4rem' }}
                            />
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                              <button type="button" onClick={() => handleTicketSatisfaction(true)} className="btn btn-sm" style={{ background: '#059669', color: '#fff', border: 'none', fontSize: '0.74rem' }}>
                                Satisfied (Confirm Resolved)
                              </button>
                              <button type="button" onClick={() => handleTicketSatisfaction(false)} className="btn btn-sm" style={{ background: '#DC2626', color: '#fff', border: 'none', fontSize: '0.74rem' }}>
                                <RotateCcw size={12} /> Not Satisfied (Auto-Reopen & Escalate)
                              </button>
                            </div>
                            {csatMessage && <div style={{ marginTop: '0.4rem', fontSize: '0.76rem', fontWeight: 700, color: '#065F46' }}>{csatMessage}</div>}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>

            <div
              style={{
                background: '#FFFFFF',
                borderRadius: '16px',
                padding: '1.5rem',
                border: '1px solid #E2E8F0',
                boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
              }}
            >
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0F172A', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Clock size={18} className="text-blue-600" />
                <span>Operating & Support Hours</span>
              </h3>
              <div style={{ fontSize: '0.88rem', color: '#475569', lineHeight: 1.6 }}>
                <div><strong>Monday to Saturday:</strong> 9:00 AM – 7:00 PM IST</div>
                <div><strong>Sunday:</strong> Automated monitoring & emergency dispatch</div>
                <div style={{ marginTop: '0.5rem', color: '#0284C7', fontWeight: 600 }}>
                  PAN-India logistics dispatched within 24 hours of order confirmation.
                </div>
              </div>
            </div>

            <div
              style={{
                background: '#FFFFFF',
                borderRadius: '16px',
                padding: '1.5rem',
                border: '1px solid #E2E8F0',
                boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
              }}
            >
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0F172A', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Building2 size={18} className="text-emerald-600" />
                <span>Corporate & Statutory Information</span>
              </h3>
              <div style={{ fontSize: '0.85rem', color: '#475569', lineHeight: 1.6, marginBottom: '1rem' }}>
                <strong style={{ color: '#0F172A', display: 'block' }}>KOGNITI MINDS PRIVATE LIMITED</strong>
                <div>CIN: U46496UP2024PTC213997</div>
                <div>GSTIN: 09AALCK4750F1ZC (State Code: 09, UP)</div>
                <div>PAN: AALCK4750F</div>
              </div>

              {/* Registered Office (Uttar Pradesh) */}
              <div style={{ padding: '0.85rem', background: '#F8FAFC', borderRadius: '10px', border: '1px solid #E2E8F0', marginBottom: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <MapPin size={16} className="text-amber-500" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong style={{ fontSize: '0.8rem', color: '#0F172A', display: 'block', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      Registered Office (Uttar Pradesh):
                    </strong>
                    <span style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.45, display: 'block', marginTop: '2px' }}>
                      Panchsheel Green 2, Greater Noida West, Sector 16B, Uttar Pradesh – 201306, India
                    </span>
                  </div>
                </div>
              </div>

              {/* Branch / Operational Office (Bihar) */}
              <div style={{ padding: '0.85rem', background: '#F8FAFC', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <MapPin size={16} className="text-emerald-600" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong style={{ fontSize: '0.8rem', color: '#0F172A', display: 'block', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      Branch / Operational Office (Bihar):
                    </strong>
                    <span style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.45, display: 'block', marginTop: '2px' }}>
                      4th Floor, VBSS New Building, Bihiya Chaurasta, Bhojpur (Bihar) - 802154
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div
              style={{
                background: '#F0FDF4',
                borderRadius: '16px',
                padding: '1.25rem',
                border: '1px solid #BBF7D0',
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
              }}
            >
              <ShieldCheck size={24} color="#15803D" />
              <div style={{ fontSize: '0.82rem', color: '#166534', lineHeight: 1.4 }}>
                <strong>Statutory Compliance Guarantee:</strong> All orders come with official Tax Invoices featuring verified HSN codes for GST input credit.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Compulsory Login Popup & Redirect Modal */}
      {showLoginPopup && (
        <div
          className="modal-overlay"
          onClick={() => setShowLoginPopup(false)}
          style={{ zIndex: 9995 }}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '460px',
              padding: '2rem 1.75rem',
              textAlign: 'center',
              borderRadius: '20px',
            }}
          >
            <div
              style={{
                width: '58px',
                height: '58px',
                borderRadius: '50%',
                background: '#EFF6FF',
                color: '#0284C7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 1rem',
                border: '1px solid #BAE6FD',
              }}
            >
              <Lock size={26} />
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0B2348', marginBottom: '0.5rem' }}>
              Account Login Compulsory
            </h3>
            <p style={{ fontSize: '0.88rem', color: '#475569', lineHeight: 1.55, marginBottom: '1rem' }}>
              Please sign in or create a Kogniti Minds account first to raise a Support Ticket so you can track ticket status, hold updates, and resolution timeline anytime.
            </p>
            <div
              style={{
                background: '#F0F9FF',
                border: '1px solid #BAE6FD',
                borderRadius: '10px',
                padding: '0.6rem 0.85rem',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: '#0369A1',
                marginBottom: '1.25rem',
              }}
            >
              Redirecting to Login page in {redirectSeconds} second{redirectSeconds === 1 ? '' : 's'}...
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={redirectToLoginPage}
                className="btn btn-primary"
                style={{ flex: '1 1 200px', justifyContent: 'center' }}
              >
                <LogIn size={16} /> Go to Login Page Now
              </button>
              <button
                type="button"
                onClick={() => setShowLoginPopup(false)}
                className="btn btn-outline"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
