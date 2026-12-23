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
  Bot,
  BarChart3,
  BookOpen,
  Settings,
  UserCheck,
  ShieldAlert,
  RotateCcw,
  FileText,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import {
  SupportDepartment,
  SupportPriority,
  SupportTicket,
  SupportTicketStatus,
} from '../../types';
import { supportTicketService } from '../../services/supportTicketService';
import { aiSupportService } from '../../services/aiSupportService';
import { dataSyncBus } from '../../services/dataSyncBus';
import {
  AiAnalyticsPanel,
  AiConfigAndAuditPanel,
  AiConversationsMonitorPanel,
  AiKnowledgeBasePanel,
} from './AiSupportAdminPanels';

interface SupportTicketManagementProps {
  currentAdminName: string;
}

const STATUS_META: Record<SupportTicketStatus, { label: string; bg: string; color: string; border: string }> = {
  new: { label: 'New', bg: '#EDE9FE', color: '#6D28D9', border: '#C4B5FD' },
  open: { label: 'Open (Not Solved)', bg: '#FEF3C7', color: '#B45309', border: '#FCD34D' },
  assigned: { label: 'Assigned', bg: '#E0F2FE', color: '#0284C7', border: '#7DD3FC' },
  in_progress: { label: 'In Progress', bg: '#DBEAFE', color: '#0369A1', border: '#93C5FD' },
  waiting_for_customer: { label: 'Waiting for Customer', bg: '#FFEDD5', color: '#C2410C', border: '#FDBA74' },
  on_hold: { label: 'On Hold', bg: '#FEE2E2', color: '#B91C1C', border: '#FCA5A5' },
  escalated: { label: 'Escalated', bg: '#FEF2F2', color: '#DC2626', border: '#F87171' },
  resolved: { label: 'Solved / Resolved', bg: '#DCFCE7', color: '#15803D', border: '#86EFAC' },
  closed: { label: 'Closed', bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' },
};

const DEPARTMENTS: SupportDepartment[] = [
  'Technical Support',
  'Payment & Finance Support',
  'Order Management',
  'Shipping & Logistics',
  'B2B Customer Support',
  'B2C Customer Support',
  'Product Support',
  'Account & Registration Support',
  'General Customer Support',
];

const PRIORITY_COLORS: Record<SupportPriority, { bg: string; color: string }> = {
  low: { bg: '#F1F5F9', color: '#475569' },
  normal: { bg: '#E0F2FE', color: '#0369A1' },
  high: { bg: '#FEF3C7', color: '#B45309' },
  urgent: { bg: '#FFEDD5', color: '#C2410C' },
  critical: { bg: '#FEE2E2', color: '#B91C1C' },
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
  const [activeView, setActiveView] = useState<'tickets' | 'analytics' | 'conversations' | 'kb' | 'config'>('tickets');
  const [tickets, setTickets] = useState<SupportTicket[]>(() => supportTicketService.getCachedTickets());
  const [executives, setExecutives] = useState<Array<{ id: string; name: string; email: string; role: string; department: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedTicketNumber, setSelectedTicketNumber] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');

  // Editable panel state for selected ticket
  const [editStatus, setEditStatus] = useState<SupportTicketStatus>('open');
  const [editPriority, setEditPriority] = useState<SupportPriority>('normal');
  const [editDept, setEditDept] = useState<string>('General Customer Support');
  const [editExecName, setEditExecName] = useState<string>('');
  const [editExecEmail, setEditExecEmail] = useState<string>('');
  const [editExecId, setEditExecId] = useState<string>('');
  const [editDays, setEditDays] = useState<string>('');
  const [editDate, setEditDate] = useState<string>('');
  const [editHoldReason, setEditHoldReason] = useState<string>('');
  const [editResolutionNote, setEditResolutionNote] = useState<string>('');
  const [notifyCustomer, setNotifyCustomer] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Two-way Reply & Internal Notes
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [showAiTranscript, setShowAiTranscript] = useState(false);

  const loadTickets = async () => {
    setLoading(true);
    const [list, execList] = await Promise.all([
      supportTicketService.listTicketsForAdmin(),
      aiSupportService.listExecutives(),
    ]);
    setTickets(list);
    setExecutives(execList);
    setLoading(false);
    if (!selectedTicketNumber && list.length > 0) {
      selectTicket(list[0]);
    }
  };

  useEffect(() => {
    loadTickets();
    const unsub = dataSyncBus.subscribe('support_tickets', () => {
      supportTicketService.listTicketsForAdmin().then((list) => setTickets(list)).catch(() => { });
    });
    const refreshTickets = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      supportTicketService.listTicketsForAdmin().then((list) => setTickets(list)).catch(() => { });
    };
    const timer = setInterval(refreshTickets, 7000);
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
    setEditPriority((t.priority as SupportPriority) || 'normal');
    setEditDept(t.department || 'General Customer Support');
    setEditExecId(t.assignedExecutiveId || '');
    setEditExecName(t.assignedExecutiveName || '');
    setEditExecEmail(t.assignedExecutiveEmail || '');
    setEditDays(
      t.expectedResolutionDays !== null && t.expectedResolutionDays !== undefined
        ? String(t.expectedResolutionDays)
        : ''
    );
    setEditDate(t.expectedResolutionDate || '');
    setEditHoldReason(t.holdReason || '');
    setEditResolutionNote(t.resolutionNote || '');
    setFeedback(null);
    setShowAiTranscript(false);
  };

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.ticketNumber === selectedTicketNumber) || null,
    [tickets, selectedTicketNumber]
  );

  const uniqueCategories = useMemo(() => {
    const s = new Set<string>();
    tickets.forEach((t) => {
      if (t.issueCategory || t.inquiryLabel) s.add(t.issueCategory || t.inquiryLabel);
    });
    return Array.from(s);
  }, [tickets]);

  const counts = useMemo(() => {
    return {
      total: tickets.length,
      open: tickets.filter((t) => ['new', 'open', 'assigned', 'waiting_for_customer'].includes(t.status)).length,
      in_progress: tickets.filter((t) => t.status === 'in_progress').length,
      escalated: tickets.filter((t) => t.status === 'escalated' || t.priority === 'critical').length,
      on_hold: tickets.filter((t) => t.status === 'on_hold').length,
      resolved: tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length,
      unassigned: tickets.filter((t) => !t.assignedExecutiveName && !['resolved', 'closed'].includes(t.status)).length,
    };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (departmentFilter !== 'all' && (t.department || 'General Customer Support') !== departmentFilter) return false;
      if (priorityFilter !== 'all' && (t.priority || 'normal') !== priorityFilter) return false;
      if (categoryFilter !== 'all' && (t.issueCategory || t.inquiryLabel) !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hit =
          t.ticketNumber.toLowerCase().includes(q) ||
          t.customerName.toLowerCase().includes(q) ||
          t.customerEmail.toLowerCase().includes(q) ||
          (t.orderRef || '').toLowerCase().includes(q) ||
          (t.transactionId || '').toLowerCase().includes(q) ||
          t.message.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [tickets, statusFilter, departmentFilter, priorityFilter, categoryFilter, searchQuery]);

  const handleApplyDaysPreset = (days: number) => {
    setEditDays(String(days));
    setEditDate(addDaysToDateIso(days));
  };

  const handleSaveUpdate = async (e: React.FormEvent, overrideStatus?: SupportTicketStatus) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setSaving(true);
    setFeedback(null);

    const parsedDays = editDays.trim() !== '' && !isNaN(Number(editDays)) ? Math.max(0, Number(editDays)) : null;
    const statusToSave = overrideStatus || editStatus;

    const res = await supportTicketService.updateTicket({
      ticketNumber: selectedTicket.ticketNumber,
      status: statusToSave,
      expectedResolutionDays: parsedDays,
      expectedResolutionDate: editDate.trim(),
      holdReason: editHoldReason.trim(),
      resolutionNote: editResolutionNote.trim(),
      priority: editPriority,
      department: editDept,
      assignedExecutiveId: editExecId,
      assignedExecutiveName: editExecName,
      assignedExecutiveEmail: editExecEmail,
      adminUpdatedBy: currentAdminName || 'Admin Support Desk',
      notifyCustomer,
    });

    setSaving(false);

    if (!res.success || !res.ticket) {
      setFeedback({ type: 'error', message: res.error || 'Failed to update support ticket.' });
      return;
    }

    setEditStatus(res.ticket.status);
    setTickets((prev) => prev.map((t) => (t.ticketNumber === res.ticket!.ticketNumber ? res.ticket! : t)));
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

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    setSendingReply(true);
    const res = await supportTicketService.replyToTicket({
      ticketNumber: selectedTicket.ticketNumber,
      message: replyText.trim(),
      senderName: currentAdminName || 'Support Executive',
      notifyCustomer,
      isAdmin: true,
    });
    setSendingReply(false);
    if (res.success && res.ticket) {
      setReplyText('');
      setTickets((prev) => prev.map((t) => (t.ticketNumber === res.ticket!.ticketNumber ? res.ticket! : t)));
      setFeedback({
        type: 'success',
        message: 'Reply sent to customer email and synced to live KOGNITI AI chat.',
      });
    } else {
      setFeedback({ type: 'error', message: res.error || 'Could not send reply.' });
    }
  };

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !noteText.trim()) return;
    setSavingNote(true);
    const res = await supportTicketService.addInternalNote({
      ticketNumber: selectedTicket.ticketNumber,
      note: noteText.trim(),
      authorName: currentAdminName || 'Admin Support',
    });
    setSavingNote(false);
    if (res.success && res.ticket) {
      setNoteText('');
      setTickets((prev) => prev.map((t) => (t.ticketNumber === res.ticket!.ticketNumber ? res.ticket! : t)));
    }
  };

  const handleReopenTicket = async () => {
    if (!selectedTicket) return;
    setSaving(true);
    const res = await supportTicketService.reopenTicket({
      ticketNumber: selectedTicket.ticketNumber,
      reason: 'Reopened by Admin Support Executive',
      actorName: currentAdminName,
      isAdmin: true,
    });
    setSaving(false);
    if (res.success && res.ticket) {
      setTickets((prev) => prev.map((t) => (t.ticketNumber === res.ticket!.ticketNumber ? res.ticket! : t)));
      setEditStatus(res.ticket.status);
      setFeedback({ type: 'success', message: `Ticket #${res.ticket.ticketNumber} reopened.` });
    }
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Header Command Banner */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #5B2C48 0%, #0B2348 100%)',
          color: '#FFFFFF',
          padding: '1.35rem 1.5rem',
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
            <Bot size={22} color="#FDE68A" /> KOGNITI AI Support & Ticket Command Center
          </h2>
          <p style={{ color: '#E2E8F0', fontSize: '0.82rem', margin: '0.3rem 0 0' }}>
            Autonomous Level-1 AI Support, Department-Routed Tickets (<code>KM-SUP-...</code>), Human Handover, Self-Learning KB & CSAT Monitoring.
          </p>
        </div>
        <button
          type="button"
          onClick={loadTickets}
          className="btn btn-sm"
          style={{ background: 'rgba(255,255,255,0.16)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.28)' }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh Live Data
        </button>
      </div>

      {/* Sub-Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {(
          [
            { id: 'tickets', label: `Ticket Queue & Handover (${tickets.length})`, icon: <MessageSquare size={15} /> },
            { id: 'analytics', label: 'AI Analytics & Performance', icon: <BarChart3 size={15} /> },
            { id: 'conversations', label: 'AI Conversations Monitor', icon: <Sparkles size={15} /> },
            { id: 'kb', label: 'Knowledge Base & Self-Learning', icon: <BookOpen size={15} /> },
            { id: 'config', label: 'AI Settings & Audit Logs', icon: <Settings size={15} /> },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveView(tab.id)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.5rem 0.9rem',
              borderRadius: '10px',
              border: activeView === tab.id ? '2px solid #5B2C48' : '1px solid #CBD5E1',
              background: activeView === tab.id ? '#5B2C48' : '#FFFFFF',
              color: activeView === tab.id ? '#FFFFFF' : '#334155',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {activeView === 'analytics' && <AiAnalyticsPanel />}
      {activeView === 'conversations' && <AiConversationsMonitorPanel />}
      {activeView === 'kb' && <AiKnowledgeBasePanel currentAdminName={currentAdminName} />}
      {activeView === 'config' && <AiConfigAndAuditPanel currentAdminName={currentAdminName} />}

      {activeView === 'tickets' && (
        <>
          {/* KPI Summary Cards */}
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))', gap: '0.75rem' }}>
            <div className="card" style={{ padding: '0.9rem', background: '#FFFFFF' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B' }}>TOTAL TICKETS</div>
              <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#0B2348' }}>{counts.total}</div>
            </div>
            <div className="card" style={{ padding: '0.9rem', background: '#FFFBEB', borderColor: '#FDE68A' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#B45309' }}>OPEN / ASSIGNED</div>
              <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#D97706' }}>{counts.open}</div>
            </div>
            <div className="card" style={{ padding: '0.9rem', background: '#F0F9FF', borderColor: '#BAE6FD' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0369A1' }}>IN PROGRESS</div>
              <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#0284C7' }}>{counts.in_progress}</div>
            </div>
            <div className="card" style={{ padding: '0.9rem', background: '#FEF2F2', borderColor: '#FECACA' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#B91C1C' }}>ESCALATED / CRITICAL</div>
              <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#DC2626' }}>{counts.escalated}</div>
            </div>
            <div className="card" style={{ padding: '0.9rem', background: '#FAF5FF', borderColor: '#E9D5FF' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#7E22CE' }}>UNASSIGNED</div>
              <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#6B21A8' }}>{counts.unassigned}</div>
            </div>
            <div className="card" style={{ padding: '0.9rem', background: '#F0FDF4', borderColor: '#BBF7D0' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#15803D' }}>RESOLVED / CLOSED</div>
              <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#16A34A' }}>{counts.resolved}</div>
            </div>
          </div>

          {/* Filters */}
          <div className="card" style={{ padding: '0.9rem', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: '1 1 240px' }}>
                <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search Ticket #, customer name, email, order ID, transaction ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ paddingLeft: '36px' }}
                />
              </div>
              <select value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)} style={{ padding: '0.45rem 0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }}>
                <option value="all">All Departments</option>
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} style={{ padding: '0.45rem 0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }}>
                <option value="all">All Categories</option>
                {uniqueCategories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} style={{ padding: '0.45rem 0.6rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }}>
                <option value="all">All Priorities</option>
                <option value="critical">Critical</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'All'],
                  ['new', 'New'],
                  ['open', 'Open'],
                  ['assigned', 'Assigned'],
                  ['in_progress', 'In Progress'],
                  ['waiting_for_customer', 'Waiting Customer'],
                  ['on_hold', 'On Hold'],
                  ['escalated', 'Escalated'],
                  ['resolved', 'Resolved'],
                  ['closed', 'Closed'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setStatusFilter(id)}
                  className={`btn btn-sm ${statusFilter === id ? 'btn-primary' : 'btn-outline'}`}
                  style={{ fontSize: '0.74rem', padding: '0.28rem 0.65rem' }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Split Layout */}
          {filteredTickets.length === 0 ? (
            <div className="card" style={{ padding: '3rem', textAlign: 'center', background: '#FFFFFF' }}>
              <MessageSquare size={38} color="#94A3B8" style={{ margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0F172A' }}>
                {loading ? 'Loading Support Tickets...' : 'No Support Tickets Match Filter'}
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#64748B', marginTop: '0.25rem' }}>
                Tickets raised via KOGNITI AI Support or /support appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 350px), 1fr))', gap: '1.15rem', alignItems: 'start' }}>
              {/* Ticket Queue */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '780px', overflowY: 'auto' }}>
                {filteredTickets.map((t) => {
                  const meta = STATUS_META[t.status] || STATUS_META.open;
                  const prio = PRIORITY_COLORS[(t.priority as SupportPriority) || 'normal'] || PRIORITY_COLORS.normal;
                  const isSelected = selectedTicket?.ticketNumber === t.ticketNumber;
                  return (
                    <div
                      key={t.ticketNumber}
                      onClick={() => selectTicket(t)}
                      className="card"
                      style={{
                        padding: '0.95rem',
                        cursor: 'pointer',
                        background: isSelected ? '#FDF4F9' : '#FFFFFF',
                        border: isSelected ? '2px solid #5B2C48' : '1px solid #E2E8F0',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2" style={{ marginBottom: '0.35rem' }}>
                        <div className="flex items-center gap-1.5">
                          <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.88rem', color: '#0B2348' }}>
                            #{t.ticketNumber}
                          </span>
                          <span style={{ fontSize: '0.65rem', fontWeight: 800, padding: '0.1rem 0.4rem', borderRadius: '4px', background: prio.bg, color: prio.color, textTransform: 'uppercase' }}>
                            {t.priority || 'normal'}
                          </span>
                          {t.source === 'ai_support' && (
                            <span style={{ fontSize: '0.64rem', fontWeight: 800, padding: '0.1rem 0.4rem', borderRadius: '4px', background: '#EDE9FE', color: '#5B21B6' }}>
                              AI
                            </span>
                          )}
                          {(t.sentiment === 'urgent_angry' || t.sentiment === 'frustrated') && (
                            <span style={{ fontSize: '0.62rem', fontWeight: 800, padding: '0.1rem 0.4rem', borderRadius: '4px', background: '#FEE2E2', color: '#B91C1C' }}>
                              {t.sentiment === 'urgent_angry' ? 'URGENT TONE' : 'FRUSTRATED'}
                            </span>
                          )}
                          {t.slaDueAt && !['resolved', 'closed'].includes(t.status) && (
                            <span style={{ fontSize: '0.62rem', fontWeight: 700, padding: '0.1rem 0.4rem', borderRadius: '4px', background: new Date(t.slaDueAt).getTime() < Date.now() ? '#FEF2F2' : '#ECFDF5', color: new Date(t.slaDueAt).getTime() < Date.now() ? '#DC2626' : '#047857' }}>
                              SLA {new Date(t.slaDueAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                        </div>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '0.15rem 0.5rem',
                            borderRadius: '999px',
                            background: meta.bg,
                            color: meta.color,
                            border: `1px solid ${meta.border}`,
                          }}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0F172A' }}>{t.customerName}</div>
                      <div style={{ fontSize: '0.74rem', color: '#64748B', marginBottom: '0.35rem' }}>
                        {t.department || 'General'} • {t.assignedExecutiveName || 'Unassigned'}
                      </div>
                      <div
                        style={{
                          fontSize: '0.78rem',
                          color: '#334155',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {t.message}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Ticket Detail & Handover Inspector */}
              {selectedTicket && (
                <div className="card" style={{ padding: '1.25rem', background: '#FFFFFF', border: '1px solid #CBD5E1', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  <div className="flex flex-wrap items-start justify-between gap-2" style={{ paddingBottom: '0.75rem', borderBottom: '1px solid #E2E8F0' }}>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span style={{ fontFamily: 'monospace', fontSize: '1.08rem', fontWeight: 800, color: '#0B2348' }}>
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
                          style={{ padding: '0.18rem 0.45rem', fontSize: '0.7rem' }}
                        >
                          {copiedId === selectedTicket.ticketNumber ? <Check size={12} color="#16A34A" /> : <Copy size={12} />}
                          {copiedId === selectedTicket.ticketNumber ? 'Copied' : 'Copy'}
                        </button>
                        {selectedTicket.autoEscalatedCritical && (
                          <span style={{ fontSize: '0.7rem', fontWeight: 800, background: '#FEE2E2', color: '#B91C1C', padding: '0.18rem 0.5rem', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <ShieldAlert size={12} /> CRITICAL AUTO-ESCALATION
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#64748B', marginTop: '0.25rem' }}>
                        Created: {new Date(selectedTicket.createdAt).toLocaleString('en-IN')}
                        {(selectedTicket.reopenedCount || 0) > 0 ? ` • Reopened ${selectedTicket.reopenedCount}×` : ''}
                      </div>
                    </div>

                    <div className="flex gap-1.5">
                      {['resolved', 'closed'].includes(selectedTicket.status) && (
                        <button type="button" onClick={handleReopenTicket} className="btn btn-outline btn-sm" style={{ fontSize: '0.74rem' }}>
                          <RotateCcw size={13} /> Reopen
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteTicket(selectedTicket)}
                        className="btn btn-sm"
                        style={{ color: '#DC2626', border: '1px solid #FECACA', background: '#FEF2F2', fontSize: '0.74rem' }}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>

                  {/* Customer & Metadata */}
                  <div style={{ background: '#F8FAFC', borderRadius: '10px', padding: '0.85rem', border: '1px solid #E2E8F0', fontSize: '0.8rem' }}>
                    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.5rem', marginBottom: '0.6rem' }}>
                      <div>
                        <span style={{ color: '#64748B', fontSize: '0.7rem', display: 'block' }}>Customer</span>
                        <strong>{selectedTicket.customerName}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748B', fontSize: '0.7rem', display: 'block' }}>Email</span>
                        <a href={`mailto:${selectedTicket.customerEmail}`} style={{ color: '#0284C7', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Mail size={12} /> {selectedTicket.customerEmail || 'Not provided'}
                        </a>
                      </div>
                      <div>
                        <span style={{ color: '#64748B', fontSize: '0.7rem', display: 'block' }}>Phone / Order / TXN</span>
                        <strong>{selectedTicket.customerPhone || '—'}</strong>
                        {(selectedTicket.orderRef || selectedTicket.transactionId) && (
                          <div style={{ fontSize: '0.72rem', color: '#5B2C48', fontFamily: 'monospace' }}>
                            {selectedTicket.orderRef} {selectedTicket.transactionId}
                          </div>
                        )}
                      </div>
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap', color: '#1E293B', background: '#FFFFFF', padding: '0.6rem', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                      {selectedTicket.message}
                    </div>

                    {/* AI Troubleshooting Steps + Suggested Resolution */}
                    {(selectedTicket.aiTroubleshootingSteps?.length || selectedTicket.aiSuggestedResolution) && (
                      <div style={{ marginTop: '0.6rem', padding: '0.6rem', borderRadius: '8px', background: '#FDF4F9', border: '1px solid #E9D5E1', fontSize: '0.76rem' }}>
                        <div style={{ fontWeight: 800, color: '#5B2C48', marginBottom: '0.2rem' }}>KOGNITI AI Handover Summary:</div>
                        {selectedTicket.aiTroubleshootingSteps?.length ? (
                          <div><strong>Attempted:</strong> {selectedTicket.aiTroubleshootingSteps.join(' → ')}</div>
                        ) : null}
                        {selectedTicket.aiSuggestedResolution && (
                          <div style={{ marginTop: '0.2rem' }}><strong>AI Suggested Resolution:</strong> {selectedTicket.aiSuggestedResolution}</div>
                        )}
                        {selectedTicket.conversationHistory?.length ? (
                          <button
                            type="button"
                            onClick={() => setShowAiTranscript(!showAiTranscript)}
                            style={{ marginTop: '0.4rem', background: '#5B2C48', color: '#fff', border: 'none', borderRadius: '6px', padding: '0.22rem 0.55rem', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                          >
                            {showAiTranscript ? 'Hide Full AI Conversation' : `View Full AI Conversation (${selectedTicket.conversationHistory.length} msgs)`}
                          </button>
                        ) : null}
                        {showAiTranscript && selectedTicket.conversationHistory && (
                          <div style={{ marginTop: '0.5rem', maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                            {selectedTicket.conversationHistory.map((m) => (
                              <div key={m.id} style={{ background: '#fff', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                                <strong>{m.senderName || m.role}:</strong> {m.content}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Attachments */}
                    {selectedTicket.attachments?.length ? (
                      <div style={{ marginTop: '0.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                        {selectedTicket.attachments.map((att) => (
                          <a
                            key={att.id}
                            href={aiSupportService.getAttachmentUrl(att.url, { ticketNumber: selectedTicket.ticketNumber, isAdmin: true })}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.55rem', borderRadius: '6px', background: '#E2E8F0', color: '#0F172A', fontSize: '0.74rem', textDecoration: 'none', fontWeight: 600 }}
                          >
                            <FileText size={12} /> {att.fileName}
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  {/* Two-Way Customer Replies */}
                  <div style={{ border: '1px solid #E2E8F0', borderRadius: '10px', padding: '0.8rem', background: '#FFFFFF' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.82rem', marginBottom: '0.45rem' }}>
                      Conversation & Executive Replies ({selectedTicket.replies?.length || 0})
                    </div>
                    {selectedTicket.replies?.length ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '180px', overflowY: 'auto', marginBottom: '0.6rem' }}>
                        {selectedTicket.replies.map((r) => (
                          <div key={r.id} style={{ padding: '0.45rem 0.65rem', borderRadius: '8px', background: r.senderRole === 'customer' ? '#F8FAFC' : '#EFF6FF', fontSize: '0.78rem' }}>
                            <div style={{ fontWeight: 700, color: '#0F172A' }}>
                              {r.senderName} ({r.senderRole}) • <span style={{ fontWeight: 400, color: '#64748B' }}>{new Date(r.createdAt).toLocaleString('en-IN')}</span>
                            </div>
                            <div style={{ marginTop: '0.15rem', whiteSpace: 'pre-wrap' }}>{r.message}</div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.45rem' }}>
                      {[
                        ['Payment Reconciled', 'We have verified your payment with Razorpay and updated your order status cleanly. Please check My Account.'],
                        ['Shipment Dispatched', 'Your order has been dispatched via Shipmozo courier. Live AWB tracking is now active on /track-order.'],
                        ['B2B KYC Approved', 'Your B2B wholesale account KYC is verified and approved. Tiered wholesale pricing and 18% GST ITC invoices are unlocked.'],
                        ['E-Book Unlocked', 'Your E-Book purchase has been provisioned to My Account -> My Library for instant online reading and PDF download.'],
                      ].map(([label, text]) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setReplyText(text)}
                          style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.18rem 0.5rem', borderRadius: '999px', background: '#F8FAFC', border: '1px solid #CBD5E1', color: '#334155', cursor: 'pointer' }}
                        >
                          + {label}
                        </button>
                      ))}
                    </div>
                    <form onSubmit={handleSendReply} style={{ display: 'flex', gap: '0.45rem' }}>
                      <input
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write reply to customer (emails customer & syncs live to AI chat)..."
                        style={{ flex: 1, padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }}
                      />
                      <button type="submit" disabled={sendingReply || !replyText.trim()} className="btn btn-primary btn-sm">
                        <Send size={13} /> {sendingReply ? 'Sending...' : 'Reply'}
                      </button>
                    </form>
                  </div>

                  {/* Status, Department & Assignment Form */}
                  <form onSubmit={(e) => handleSaveUpdate(e)} style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.55rem' }}>
                      <div>
                        <label style={{ fontSize: '0.73rem', fontWeight: 700, display: 'block', marginBottom: '0.2rem' }}>Status</label>
                        <select value={editStatus} onChange={(e) => setEditStatus(e.target.value as SupportTicketStatus)} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }}>
                          {(Object.keys(STATUS_META) as SupportTicketStatus[]).map((st) => (
                            <option key={st} value={st}>{STATUS_META[st].label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.73rem', fontWeight: 700, display: 'block', marginBottom: '0.2rem' }}>Department</label>
                        <select value={editDept} onChange={(e) => setEditDept(e.target.value)} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }}>
                          {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.73rem', fontWeight: 700, display: 'block', marginBottom: '0.2rem' }}>Assign Executive</label>
                        <select
                          value={editExecName}
                          onChange={(e) => {
                            const picked = executives.find((x) => x.name === e.target.value);
                            setEditExecName(e.target.value);
                            setEditExecId(picked?.id || '');
                            setEditExecEmail(picked?.email || '');
                            if (e.target.value && ['new', 'open'].includes(editStatus)) setEditStatus('assigned');
                          }}
                          style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }}
                        >
                          <option value="">-- Unassigned --</option>
                          {executives.map((ex) => (
                            <option key={ex.id || ex.name} value={ex.name}>
                              {ex.name} ({ex.role})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.73rem', fontWeight: 700, display: 'block', marginBottom: '0.2rem' }}>Priority</label>
                        <select value={editPriority} onChange={(e) => setEditPriority(e.target.value as SupportPriority)} style={{ width: '100%', padding: '0.45rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }}>
                          <option value="low">Low</option>
                          <option value="normal">Normal</option>
                          <option value="high">High</option>
                          <option value="urgent">Urgent</option>
                          <option value="critical">Critical</option>
                        </select>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.55rem' }}>
                      <div>
                        <label style={{ fontSize: '0.73rem', fontWeight: 700, display: 'block', marginBottom: '0.2rem' }}>Resolution Days</label>
                        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                          <input type="number" min={0} max={90} value={editDays} onChange={(e) => setEditDays(e.target.value)} style={{ width: '75px', padding: '0.42rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }} />
                          {[1, 2, 3, 7].map((d) => (
                            <button key={d} type="button" onClick={() => handleApplyDaysPreset(d)} className="btn btn-outline btn-sm" style={{ padding: '0.22rem 0.45rem', fontSize: '0.7rem' }}>{d}d</button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.73rem', fontWeight: 700, display: 'block', marginBottom: '0.2rem' }}>Expected Resolution Date</label>
                        <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} style={{ width: '100%', padding: '0.42rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }} />
                      </div>
                    </div>

                    {editStatus === 'on_hold' && (
                      <input value={editHoldReason} onChange={(e) => setEditHoldReason(e.target.value)} placeholder="On-Hold reason..." style={{ width: '100%', padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #FCA5A5', fontSize: '0.8rem' }} />
                    )}

                    <textarea rows={2} value={editResolutionNote} onChange={(e) => setEditResolutionNote(e.target.value)} placeholder="Official status/resolution note for customer..." style={{ width: '100%', padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }} />

                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', cursor: 'pointer' }}>
                        <input type="checkbox" checked={notifyCustomer} onChange={(e) => setNotifyCustomer(e.target.checked)} />
                        <span>Email update to customer</span>
                      </label>
                      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <button type="button" disabled={saving} onClick={(e) => handleSaveUpdate(e, 'escalated')} className="btn btn-sm" style={{ background: '#FEF2F2', color: '#DC2626', border: '1px solid #FCA5A5' }}>
                          Escalate
                        </button>
                        <button type="button" disabled={saving} onClick={(e) => handleSaveUpdate(e, 'closed')} className="btn btn-outline btn-sm">
                          Close Ticket
                        </button>
                        <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
                          <CheckCircle2 size={14} /> {saving ? 'Saving...' : 'Save Ticket Update'}
                        </button>
                      </div>
                    </div>

                    {feedback && (
                      <div style={{ padding: '0.55rem 0.75rem', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 700, background: feedback.type === 'success' ? '#DCFCE7' : '#FEE2E2', color: feedback.type === 'success' ? '#15803D' : '#B91C1C' }}>
                        {feedback.message}
                      </div>
                    )}
                  </form>

                  {/* Internal Staff Notes */}
                  <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '10px', padding: '0.75rem' }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#92400E', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <StickyNote size={13} /> Internal Executive Notes (Hidden from Customer)
                    </div>
                    {selectedTicket.internalNotes?.map((n) => (
                      <div key={n.id} style={{ fontSize: '0.75rem', color: '#78350F', marginBottom: '0.25rem' }}>
                        <strong>{n.authorName}:</strong> {n.note} <span style={{ opacity: 0.7 }}>({new Date(n.createdAt).toLocaleString('en-IN')})</span>
                      </div>
                    ))}
                    <form onSubmit={handleAddInternalNote} style={{ display: 'flex', gap: '0.4rem', marginTop: '0.35rem' }}>
                      <input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Add internal note..." style={{ flex: 1, padding: '0.38rem 0.55rem', borderRadius: '6px', border: '1px solid #FCD34D', fontSize: '0.78rem' }} />
                      <button type="submit" disabled={savingNote || !noteText.trim()} className="btn btn-sm" style={{ background: '#D97706', color: '#fff', border: 'none' }}>Add Note</button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
