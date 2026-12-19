import React, { useState, useEffect, useMemo } from 'react';
import {
  MessageSquare,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  PauseCircle,
  AlertCircle,
  Mail,
  Phone,
  Calendar,
  Trash2,
  Send,
  Copy,
  Check,
  XCircle,
} from 'lucide-react';
import { SupportTicket, SupportTicketStatus } from '../../types';
import { supportTicketService } from '../../services/supportTicketService';
import { dataSyncBus } from '../../services/dataSyncBus';

interface SupportTicketManagementProps {
  currentAdminName: string;
}

const STATUS_META: Record<SupportTicketStatus, { label: string; bg: string; color: string; border: string }> = {
  open: { label: 'Open (Not Solved)', bg: '#FEF3C7', color: '#B45309', border: '#FCD34D' },
  in_progress: { label: 'In Progress', bg: '#E0F2FE', color: '#0369A1', border: '#7DD3FC' },
  on_hold: { label: 'On Hold', bg: '#FEE2E2', color: '#B91C1C', border: '#FCA5A5' },
  resolved: { label: 'Solved / Resolved', bg: '#DCFCE7', color: '#15803D', border: '#86EFAC' },
  closed: { label: 'Closed', bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' },
};

const addDaysToDateIso = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(0, days));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const SupportTicketManagement: React.FC<SupportTicketManagementProps> = ({
  currentAdminName,
}) => {
  const [tickets, setTickets] = useState<SupportTicket[]>(() => supportTicketService.getCachedTickets());
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedTicketNumber, setSelectedTicketNumber] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');

  // Editable panel state for selected ticket
  const [editStatus, setEditStatus] = useState<SupportTicketStatus>('open');
  const [editDays, setEditDays] = useState<string>('');
  const [editDate, setEditDate] = useState<string>('');
  const [editHoldReason, setEditHoldReason] = useState<string>('');
  const [editResolutionNote, setEditResolutionNote] = useState<string>('');
  const [editPriority, setEditPriority] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal');
  const [notifyCustomer, setNotifyCustomer] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadTickets = async () => {
    setLoading(true);
    const list = await supportTicketService.listTicketsForAdmin();
    setTickets(list);
    setLoading(false);
    if (!selectedTicketNumber && list.length > 0) {
      selectTicket(list[0]);
    }
  };

  useEffect(() => {
    loadTickets();
    const unsub = dataSyncBus.subscribe('support_tickets', (data: SupportTicket[]) => {
      if (Array.isArray(data)) setTickets(data);
    });
    const refreshTickets = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      supportTicketService.listTicketsForAdmin().then((list) => setTickets(list)).catch(() => {});
    };
    const timer = setInterval(refreshTickets, 6000);
    window.addEventListener('focus', refreshTickets);
    return () => {
      unsub();
      clearInterval(timer);
      window.removeEventListener('focus', refreshTickets);
    };
  }, []);

  const selectTicket = (t: SupportTicket) => {
    setSelectedTicketNumber(t.ticketNumber);
    setEditStatus(t.status || 'open');
    setEditDays(
      t.expectedResolutionDays !== null && t.expectedResolutionDays !== undefined
        ? String(t.expectedResolutionDays)
        : ''
    );
    setEditDate(t.expectedResolutionDate || '');
    setEditHoldReason(t.holdReason || '');
    setEditResolutionNote(t.resolutionNote || '');
    setEditPriority(t.priority || 'normal');
    setFeedback(null);
  };

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.ticketNumber === selectedTicketNumber) || null,
    [tickets, selectedTicketNumber]
  );

  const counts = useMemo(() => {
    return {
      total: tickets.length,
      open: tickets.filter((t) => t.status === 'open').length,
      in_progress: tickets.filter((t) => t.status === 'in_progress').length,
      on_hold: tickets.filter((t) => t.status === 'on_hold').length,
      resolved: tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length,
    };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hit =
          t.ticketNumber.toLowerCase().includes(q) ||
          t.customerName.toLowerCase().includes(q) ||
          t.customerEmail.toLowerCase().includes(q) ||
          (t.orderRef || '').toLowerCase().includes(q) ||
          t.message.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [tickets, statusFilter, searchQuery]);

  const handleApplyDaysPreset = (days: number) => {
    setEditDays(String(days));
    setEditDate(addDaysToDateIso(days));
  };

  const handleSaveUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setSaving(true);
    setFeedback(null);

    const parsedDays = editDays.trim() !== '' && !isNaN(Number(editDays)) ? Math.max(0, Number(editDays)) : null;

    const res = await supportTicketService.updateTicket({
      ticketNumber: selectedTicket.ticketNumber,
      status: editStatus,
      expectedResolutionDays: parsedDays,
      expectedResolutionDate: editDate.trim(),
      holdReason: editHoldReason.trim(),
      resolutionNote: editResolutionNote.trim(),
      priority: editPriority,
      adminUpdatedBy: currentAdminName || 'Admin Support Desk',
      notifyCustomer,
    });

    setSaving(false);

    if (!res.success || !res.ticket) {
      setFeedback({ type: 'error', message: res.error || 'Failed to update support ticket.' });
      return;
    }

    setTickets((prev) =>
      prev.map((t) => (t.ticketNumber === res.ticket!.ticketNumber ? res.ticket! : t))
    );
    const emailMsg = notifyCustomer
      ? res.customerUpdateEmailSent
        ? ` & customer email sent to ${res.ticket.customerEmail}`
        : ` (Email note: ${res.emailError || 'skipped'})`
      : '';
    setFeedback({
      type: 'success',
      message: `Ticket #${res.ticket.ticketNumber} updated to "${STATUS_META[res.ticket.status]?.label || res.ticket.status}"${emailMsg}.`,
    });
  };

  const handleDeleteTicket = async (t: SupportTicket) => {
    if (!window.confirm(`Delete support ticket #${t.ticketNumber}? This cannot be undone.`)) return;
    const ok = await supportTicketService.deleteTicket(t.ticketNumber);
    if (ok) {
      const remaining = tickets.filter((x) => x.ticketNumber !== t.ticketNumber);
      setTickets(remaining);
      if (selectedTicketNumber === t.ticketNumber) {
        if (remaining.length > 0) selectTicket(remaining[0]);
        else setSelectedTicketNumber('');
      }
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header Banner */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #0B2348 0%, #0369A1 100%)',
          color: '#FFFFFF',
          padding: '1.5rem',
          borderRadius: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <h2 style={{ color: '#FFFFFF', fontSize: '1.35rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <MessageSquare size={22} /> Customer Support Tickets & Complaint Desk
          </h2>
          <p style={{ color: '#BAE6FD', fontSize: '0.84rem', margin: '0.3rem 0 0' }}>
            Every customer complaint & online ticket automatically receives a unique Ticket Number, sends confirmation to customer email, and alerts <strong>support@kognitiminds.com</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={loadTickets}
          className="btn btn-sm"
          style={{ background: 'rgba(255,255,255,0.16)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.28)' }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh Live Tickets
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 155px), 1fr))', gap: '0.85rem' }}>
        <div className="card" style={{ padding: '1rem', background: '#FFFFFF' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>TOTAL TICKETS</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0B2348' }}>{counts.total}</div>
        </div>
        <div className="card" style={{ padding: '1rem', background: '#FFFBEB', borderColor: '#FDE68A' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#B45309' }}>OPEN / UNRESOLVED</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#D97706' }}>{counts.open}</div>
        </div>
        <div className="card" style={{ padding: '1rem', background: '#F0F9FF', borderColor: '#BAE6FD' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0369A1' }}>IN PROGRESS</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0284C7' }}>{counts.in_progress}</div>
        </div>
        <div className="card" style={{ padding: '1rem', background: '#FEF2F2', borderColor: '#FECACA' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#B91C1C' }}>ON HOLD</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#DC2626' }}>{counts.on_hold}</div>
        </div>
        <div className="card" style={{ padding: '1rem', background: '#F0FDF4', borderColor: '#BBF7D0' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#15803D' }}>SOLVED / RESOLVED</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#16A34A' }}>{counts.resolved}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '1rem', background: '#FFFFFF', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search Ticket #, customer name, email, order ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '36px' }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'All' },
            { id: 'open', label: 'Open (Not Solved)' },
            { id: 'in_progress', label: 'In Progress' },
            { id: 'on_hold', label: 'On Hold' },
            { id: 'resolved', label: 'Solved / Resolved' },
            { id: 'closed', label: 'Closed' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`btn btn-sm ${statusFilter === tab.id ? 'btn-primary' : 'btn-outline'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Split Layout: Ticket List + Resolution Editor */}
      {filteredTickets.length === 0 ? (
        <div className="card" style={{ padding: '3rem', textAlign: 'center', background: '#FFFFFF' }}>
          <MessageSquare size={38} color="#94A3B8" style={{ margin: '0 auto 0.75rem' }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0F172A' }}>
            {loading ? 'Loading Support Tickets...' : 'No Support Tickets Found'}
          </h3>
          <p style={{ fontSize: '0.85rem', color: '#64748B', marginTop: '0.25rem' }}>
            Any support ticket raised by customers on /support will appear here immediately with its unique Ticket Number.
          </p>
        </div>
      ) : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '1.25rem', alignItems: 'start' }}>
          {/* Left: Ticket Cards List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '720px', overflowY: 'auto' }}>
            {filteredTickets.map((t) => {
              const meta = STATUS_META[t.status] || STATUS_META.open;
              const isSelected = selectedTicket?.ticketNumber === t.ticketNumber;
              return (
                <div
                  key={t.ticketNumber}
                  onClick={() => selectTicket(t)}
                  className="card"
                  style={{
                    padding: '1rem',
                    cursor: 'pointer',
                    background: isSelected ? '#F0F9FF' : '#FFFFFF',
                    border: isSelected ? '2px solid #0284C7' : '1px solid #E2E8F0',
                  }}
                >
                  <div className="flex items-center justify-between gap-2" style={{ marginBottom: '0.4rem' }}>
                    <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.9rem', color: '#0B2348' }}>
                      #{t.ticketNumber}
                    </span>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        padding: '0.18rem 0.55rem',
                        borderRadius: '999px',
                        background: meta.bg,
                        color: meta.color,
                        border: `1px solid ${meta.border}`,
                      }}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0F172A' }}>{t.customerName}</div>
                  <div style={{ fontSize: '0.76rem', color: '#64748B', marginBottom: '0.45rem' }}>
                    {t.customerEmail} • {t.inquiryLabel}
                  </div>
                  <div
                    style={{
                      fontSize: '0.8rem',
                      color: '#334155',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {t.message}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2" style={{ marginTop: '0.6rem', fontSize: '0.72rem', color: '#64748B' }}>
                    <span>{new Date(t.createdAt).toLocaleString('en-IN')}</span>
                    {(t.expectedResolutionDays !== null && t.expectedResolutionDays !== undefined || t.expectedResolutionDate) && (
                      <span style={{ color: '#0369A1', fontWeight: 700 }}>
                        ETA: {t.expectedResolutionDays ? `${t.expectedResolutionDays}d` : ''} {t.expectedResolutionDate || ''}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Selected Ticket Details & Resolution Panel */}
          {selectedTicket && (
            <div className="card" style={{ padding: '1.35rem', background: '#FFFFFF', border: '1px solid #CBD5E1' }}>
              <div className="flex flex-wrap items-start justify-between gap-3" style={{ paddingBottom: '0.9rem', borderBottom: '1px solid #E2E8F0', marginBottom: '1rem' }}>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span style={{ fontFamily: 'monospace', fontSize: '1.1rem', fontWeight: 800, color: '#0B2348' }}>
                      #{selectedTicket.ticketNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(selectedTicket.ticketNumber);
                        setCopiedId(selectedTicket.ticketNumber);
                        setTimeout(() => setCopiedId(''), 1800);
                      }}
                      className="btn btn-outline btn-sm"
                      style={{ padding: '0.2rem 0.45rem', fontSize: '0.7rem' }}
                    >
                      {copiedId === selectedTicket.ticketNumber ? <Check size={12} color="#16A34A" /> : <Copy size={12} />}
                      {copiedId === selectedTicket.ticketNumber ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#64748B', marginTop: '0.25rem' }}>
                    Raised on {new Date(selectedTicket.createdAt).toLocaleString('en-IN')}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteTicket(selectedTicket)}
                  className="btn btn-sm"
                  style={{ color: '#DC2626', border: '1px solid #FECACA', background: '#FEF2F2' }}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>

              {/* Customer & Complaint Info */}
              <div style={{ background: '#F8FAFC', borderRadius: '10px', padding: '0.95rem', border: '1px solid #E2E8F0', marginBottom: '1rem', fontSize: '0.83rem' }}>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: '0.6rem', marginBottom: '0.75rem' }}>
                  <div>
                    <span style={{ color: '#64748B', fontSize: '0.72rem', display: 'block' }}>Customer Name</span>
                    <strong>{selectedTicket.customerName}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748B', fontSize: '0.72rem', display: 'block' }}>Email</span>
                    <a href={`mailto:${selectedTicket.customerEmail}`} style={{ color: '#0284C7', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Mail size={12} /> {selectedTicket.customerEmail}
                    </a>
                  </div>
                  <div>
                    <span style={{ color: '#64748B', fontSize: '0.72rem', display: 'block' }}>Phone Number</span>
                    <span style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Phone size={12} /> {selectedTicket.customerPhone || 'Not Provided'}
                    </span>
                  </div>
                  <div>
                    <span style={{ color: '#64748B', fontSize: '0.72rem', display: 'block' }}>Order Ref & Nature</span>
                    <strong>{selectedTicket.orderRef || 'N/A'}</strong> • {selectedTicket.inquiryLabel}
                  </div>
                </div>

                <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #CBD5E1', padding: '0.75rem', color: '#0F172A', lineHeight: 1.5 }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748B', marginBottom: '0.25rem', textTransform: 'uppercase' }}>
                    Customer Message / Complaint
                  </div>
                  {selectedTicket.message}
                </div>

                {selectedTicket.emailNotificationStatus && (
                  <div className="flex flex-wrap gap-2" style={{ marginTop: '0.65rem', fontSize: '0.72rem' }}>
                    <span className={`badge ${selectedTicket.emailNotificationStatus.customerSent ? 'badge-green' : 'badge-amber'}`}>
                      Customer Email: {selectedTicket.emailNotificationStatus.customerSent ? 'Sent ✓' : 'Pending/Retry'}
                    </span>
                    <span className={`badge ${selectedTicket.emailNotificationStatus.supportDeskSent ? 'badge-green' : 'badge-amber'}`}>
                      support@kognitiminds.com Alert: {selectedTicket.emailNotificationStatus.supportDeskSent ? 'Sent ✓' : 'Pending/Retry'}
                    </span>
                  </div>
                )}
              </div>

              {/* Resolution, Hold & ETA Form */}
              <form onSubmit={handleSaveUpdate} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                {feedback && (
                  <div
                    style={{
                      padding: '0.7rem 0.9rem',
                      borderRadius: '8px',
                      background: feedback.type === 'success' ? '#DCFCE7' : '#FEE2E2',
                      color: feedback.type === 'success' ? '#166534' : '#991B1B',
                      border: `1px solid ${feedback.type === 'success' ? '#86EFAC' : '#FCA5A5'}`,
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                    <span>{feedback.message}</span>
                  </div>
                )}

                <div>
                  <label className="form-label" style={{ fontWeight: 700, marginBottom: '0.4rem', display: 'block' }}>
                    1. Ticket Resolution Status (Solve Hua / Hold / Open)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'open' as SupportTicketStatus, label: 'Open (Not Solved)', icon: <AlertCircle size={13} /> },
                      { id: 'in_progress' as SupportTicketStatus, label: 'In Progress', icon: <Clock size={13} /> },
                      { id: 'on_hold' as SupportTicketStatus, label: 'On Hold', icon: <PauseCircle size={13} /> },
                      { id: 'resolved' as SupportTicketStatus, label: 'Solved / Resolved', icon: <CheckCircle2 size={13} /> },
                      { id: 'closed' as SupportTicketStatus, label: 'Closed', icon: <XCircle size={13} /> },
                    ].map((st) => {
                      const active = editStatus === st.id;
                      const meta = STATUS_META[st.id];
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setEditStatus(st.id)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.75rem',
                            borderRadius: '8px',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            background: active ? meta.bg : '#FFFFFF',
                            color: active ? meta.color : '#475569',
                            border: active ? `2px solid ${meta.color}` : '1px solid #CBD5E1',
                          }}
                        >
                          {st.icon} {st.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Expected Resolution Timeline (Days & Date) */}
                <div style={{ background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '10px', padding: '0.9rem' }}>
                  <label className="form-label" style={{ fontWeight: 700, color: '#0369A1', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Calendar size={14} /> 2. Expected Resolution Timeline (Kitne Din / Tarikh Tak Resolution Milega)
                  </label>

                  <div className="flex flex-wrap gap-1.5" style={{ marginBottom: '0.65rem' }}>
                    {[0, 1, 2, 3, 5, 7].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => handleApplyDaysPreset(d)}
                        style={{
                          padding: '0.28rem 0.6rem',
                          borderRadius: '6px',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          border: editDays === String(d) ? '1.5px solid #0284C7' : '1px solid #CBD5E1',
                          background: editDays === String(d) ? '#0284C7' : '#FFFFFF',
                          color: editDays === String(d) ? '#FFFFFF' : '#334155',
                          cursor: 'pointer',
                        }}
                      >
                        {d === 0 ? 'Today (0d)' : `${d} Day${d > 1 ? 's' : ''}`}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setEditDays('');
                        setEditDate('');
                      }}
                      style={{
                        padding: '0.28rem 0.6rem',
                        borderRadius: '6px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        border: '1px solid #CBD5E1',
                        background: '#FFFFFF',
                        color: '#64748B',
                        cursor: 'pointer',
                      }}
                    >
                      Clear ETA
                    </button>
                  </div>

                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                        Estimated Days (e.g. 2)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={365}
                        className="form-input"
                        placeholder="Number of days"
                        value={editDays}
                        onChange={(e) => {
                          setEditDays(e.target.value);
                          if (e.target.value !== '' && !isNaN(Number(e.target.value))) {
                            setEditDate(addDaysToDateIso(Number(e.target.value)));
                          }
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                        Target Resolution Date
                      </label>
                      <input
                        type="date"
                        className="form-input"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {editStatus === 'on_hold' && (
                  <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', padding: '0.85rem' }}>
                    <label className="form-label" style={{ color: '#B91C1C', fontWeight: 700 }}>
                      Reason for Putting Ticket On Hold
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Waiting for courier POD / warehouse verification / customer bank detail"
                      value={editHoldReason}
                      onChange={(e) => setEditHoldReason(e.target.value)}
                    />
                  </div>
                )}

                <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: '0.75rem' }}>
                  <div>
                    <label className="form-label" style={{ fontWeight: 700 }}>Priority</label>
                    <select
                      className="form-select"
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as any)}
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High (Complaint)</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: '0.45rem' }}>
                    <label className="flex items-center gap-2" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0F172A', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={notifyCustomer}
                        onChange={(e) => setNotifyCustomer(e.target.checked)}
                      />
                      Send Email Update to Customer
                    </label>
                  </div>
                </div>

                <div>
                  <label className="form-label" style={{ fontWeight: 700 }}>
                    3. Resolution Message / Public Update for Customer
                  </label>
                  <textarea
                    rows={3}
                    className="form-textarea"
                    placeholder="Enter resolution details, dispatch tracking note, or message visible to customer..."
                    value={editResolutionNote}
                    onChange={(e) => setEditResolutionNote(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-primary"
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  <Send size={15} />
                  {saving ? 'Updating Ticket & Sending Notification...' : 'Save Status, Timeline & Update Ticket'}
                </button>
              </form>

              {/* Status Timeline History */}
              {Array.isArray(selectedTicket.history) && selectedTicket.history.length > 0 && (
                <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', marginBottom: '0.6rem' }}>
                    Ticket Activity Timeline
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {selectedTicket.history.map((h, i) => (
                      <div key={i} style={{ fontSize: '0.78rem', padding: '0.5rem 0.7rem', background: '#F8FAFC', borderRadius: '6px', borderLeft: '3px solid #0284C7' }}>
                        <div className="flex justify-between gap-2 flex-wrap">
                          <strong style={{ color: '#0B2348' }}>{(STATUS_META[h.status]?.label || h.status)}</strong>
                          <span style={{ color: '#64748B', fontSize: '0.7rem' }}>{new Date(h.timestamp).toLocaleString('en-IN')}</span>
                        </div>
                        <div style={{ color: '#334155', marginTop: '0.15rem' }}>{h.note}</div>
                        {(h.expectedResolutionDays !== null && h.expectedResolutionDays !== undefined || h.expectedResolutionDate) && (
                          <div style={{ color: '#0369A1', fontSize: '0.72rem', fontWeight: 600, marginTop: '0.15rem' }}>
                            ETA: {h.expectedResolutionDays ? `${h.expectedResolutionDays} day(s)` : ''} {h.expectedResolutionDate || ''}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
