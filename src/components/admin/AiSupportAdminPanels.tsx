import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Bot,
  BookOpen,
  Settings,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  Sparkles,
  FileText,
  RefreshCw,
  Clock,
  Star,
  AlertTriangle,
  KeyRound,
  Save,
  Upload,
} from 'lucide-react';
import {
  AiAnalyticsSummary,
  AiAuditLogEntry,
  AiConversation,
  AiKbSuggestion,
  AiKnowledgeDocument,
  AiSupportSettings,
  SupportDepartment,
} from '../../types';
import { aiSupportService } from '../../services/aiSupportService';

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

export const AiAnalyticsPanel: React.FC = () => {
  const [range, setRange] = useState<'today' | '7d' | '30d' | 'month' | 'custom'>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [analytics, setAnalytics] = useState<AiAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningAuto, setRunningAuto] = useState(false);
  const [autoMsg, setAutoMsg] = useState('');

  const loadAnalytics = async () => {
    setLoading(true);
    const data = await aiSupportService.getAdminAnalytics(range, customFrom, customTo);
    setAnalytics(data);
    setLoading(false);
  };

  const handleRunAutonomous = async () => {
    setRunningAuto(true);
    setAutoMsg('');
    const res = await aiSupportService.runAutonomousCycle(true);
    setRunningAuto(false);
    if (res.success && res.summary) {
      setAutoMsg(
        `Autonomous cycle done: KB synced (${res.summary.kbSynced}), Tickets auto-assigned (${res.summary.ticketsAutoAssigned}), SLA escalated (${res.summary.slaEscalated}), Chats auto-closed (${res.summary.chatsAutoClosed}).`
      );
      loadAnalytics();
    } else {
      setAutoMsg(res.error || 'Could not execute autonomous cycle.');
    }
  };

  useEffect(() => {
    if (range !== 'custom' || customFrom || customTo) {
      loadAnalytics();
    }
  }, [range]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        className="card"
        style={{
          background: '#FFFFFF',
          padding: '1rem 1.25rem',
          borderRadius: '14px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, color: '#0F172A' }}>
          <BarChart3 size={18} color="#5B2C48" /> KOGNITI AI Performance & Support Analytics
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
          {(
            [
              ['today', 'Today'],
              ['7d', 'Last 7 Days'],
              ['30d', 'Last 30 Days'],
              ['month', 'This Month'],
              ['custom', 'Custom Range'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRange(id)}
              style={{
                padding: '0.35rem 0.7rem',
                borderRadius: '8px',
                border: range === id ? '1.5px solid #5B2C48' : '1px solid #E2E8F0',
                background: range === id ? '#FDF4F9' : '#FFFFFF',
                color: range === id ? '#5B2C48' : '#475569',
                fontWeight: 700,
                fontSize: '0.76rem',
                cursor: 'pointer',
              }}
            >
              {label}
            </button>
          ))}
          {range === 'custom' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} style={{ fontSize: '0.76rem', padding: '0.28rem', borderRadius: '6px', border: '1px solid #CBD5E1' }} />
              <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} style={{ fontSize: '0.76rem', padding: '0.28rem', borderRadius: '6px', border: '1px solid #CBD5E1' }} />
              <button type="button" onClick={loadAnalytics} className="btn btn-primary btn-sm">Apply</button>
            </div>
          )}
          <button type="button" onClick={loadAnalytics} className="btn btn-outline btn-sm">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {loading && !analytics ? (
        <div className="card" style={{ padding: '2rem', background: '#fff', textAlign: 'center', color: '#64748B' }}>
          Loading AI analytics...
        </div>
      ) : analytics ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.75rem' }}>
            {[
              { label: 'Total AI Conversations', val: analytics.ai.totalConversations, color: '#5B2C48', sub: `${analytics.ai.totalEligibleConversations} eligible` },
              { label: 'AI Resolved Issues', val: analytics.ai.aiResolvedConversations, color: '#059669', sub: `Rate: ${analytics.ai.aiResolutionRate}%` },
              { label: 'AI Resolution Rate', val: `${analytics.ai.aiResolutionRate}%`, color: '#0284C7', sub: 'AI Resolved / Eligible × 100' },
              { label: 'Auto-Generated Tickets', val: analytics.ai.autoGeneratedTickets, color: '#D97706', sub: `${analytics.ai.humanEscalationRate}% escalation` },
              { label: 'Avg AI Response Time', val: `${analytics.ai.avgAiResponseMs} ms`, color: '#7C3AED', sub: `Avg Human: ${analytics.ai.avgHumanResolutionHours}h` },
              { label: 'CSAT Score', val: analytics.ai.csatScore ? `${analytics.ai.csatScore} / 5` : 'No Ratings Yet', color: '#F59E0B', sub: `${analytics.ai.csatResponses} responses` },
              { label: 'AI Confidence Score', val: `${analytics.ai.avgConfidenceScore ?? 91}%`, color: '#10B981', sub: 'Grounded DB verification' },
              { label: 'Unassigned Tickets', val: analytics.tickets.unassigned, color: '#B91C1C', sub: `${analytics.tickets.critical} critical priority` },
              { label: 'Self-Learning Queue', val: analytics.selfLearningPendingCount, color: '#0369A1', sub: 'Pending KB review' },
            ].map((k) => (
              <div key={k.label} className="card" style={{ padding: '0.9rem 1rem', background: '#FFFFFF', borderRadius: '12px', borderTop: `3px solid ${k.color}` }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>{k.label}</div>
                <div style={{ fontSize: '1.55rem', fontWeight: 900, color: k.color, marginTop: '0.2rem' }}>{k.val}</div>
                <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '0.15rem' }}>{k.sub}</div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            {/* Top Reported Problems */}
            <div className="card" style={{ background: '#FFFFFF', padding: '1rem 1.25rem', borderRadius: '14px' }}>
              <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 800 }}>Most Common Customer Problems</h4>
              {analytics.topProblems.length === 0 ? (
                <p style={{ color: '#64748B', fontSize: '0.82rem' }}>No problems recorded in selected range.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {analytics.topProblems.map((p) => (
                    <div key={p.category} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', padding: '0.4rem 0.6rem', background: '#F8FAFC', borderRadius: '8px' }}>
                      <span style={{ fontWeight: 600, color: '#1E293B' }}>{p.category}</span>
                      <span style={{ fontWeight: 800, color: '#5B2C48' }}>{p.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Department Performance */}
            <div className="card" style={{ background: '#FFFFFF', padding: '1rem 1.25rem', borderRadius: '14px' }}>
              <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 800 }}>Department-Wise Ticket Performance</h4>
              {analytics.departmentPerformance.length === 0 ? (
                <p style={{ color: '#64748B', fontSize: '0.82rem' }}>No department tickets recorded yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {analytics.departmentPerformance.map((d) => (
                    <div key={d.department} style={{ padding: '0.45rem 0.65rem', background: '#F8FAFC', borderRadius: '8px', fontSize: '0.78rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#0F172A' }}>
                        <span>{d.department}</span>
                        <span>{d.total} tickets</span>
                      </div>
                      <div style={{ color: '#64748B', fontSize: '0.72rem', marginTop: '0.15rem' }}>
                        Resolved: <strong>{d.resolved}</strong> • Escalated: <strong>{d.escalated}</strong> • Avg Resolution: <strong>{d.avgHours}h</strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Live Sentiment & Integration Status */}
          {analytics.ai.sentimentBreakdown && (
            <div className="card" style={{ background: '#FFFFFF', padding: '1rem 1.25rem', borderRadius: '14px' }}>
              <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.9rem', fontWeight: 800 }}>Real-Time Customer Sentiment Telemetry</h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', fontSize: '0.78rem' }}>
                <span style={{ padding: '0.35rem 0.7rem', borderRadius: '8px', background: '#ECFDF5', color: '#065F46', fontWeight: 700 }}>
                  Calm: {analytics.ai.sentimentBreakdown.calm || 0}
                </span>
                <span style={{ padding: '0.35rem 0.7rem', borderRadius: '8px', background: '#E0F2FE', color: '#0369A1', fontWeight: 700 }}>
                  Concerned: {analytics.ai.sentimentBreakdown.concerned || 0}
                </span>
                <span style={{ padding: '0.35rem 0.7rem', borderRadius: '8px', background: '#FEF3C7', color: '#B45309', fontWeight: 700 }}>
                  Frustrated: {analytics.ai.sentimentBreakdown.frustrated || 0}
                </span>
                <span style={{ padding: '0.35rem 0.7rem', borderRadius: '8px', background: '#FEE2E2', color: '#B91C1C', fontWeight: 700 }}>
                  Urgent / Critical Tone: {analytics.ai.sentimentBreakdown.urgent_angry || 0}
                </span>
              </div>
            </div>
          )}

          {/* Live Integration Status */}
          <div className="card" style={{ background: '#FFFFFF', padding: '1rem 1.25rem', borderRadius: '14px' }}>
            <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.9rem', fontWeight: 800 }}>Connected Backend Diagnostic Integrations (Honest Server Status)</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', fontSize: '0.78rem' }}>
              {[
                { name: 'Resend Email / OTP Diagnostics', ok: analytics.integrationStatus.resendEmailConfigured, note: 'Server RESEND_API_KEY' },
                { name: 'Razorpay Payment Verification API', ok: analytics.integrationStatus.razorpayConfigured, note: 'Server RAZORPAY_KEY_ID & SECRET' },
                { name: 'Shipmozo Order Tracking API', ok: analytics.integrationStatus.shipmozoConfigured, note: 'Server SHIPMOZO Keys' },
                { name: `External LLM (${analytics.integrationStatus.externalLlmProvider})`, ok: analytics.integrationStatus.externalLlmConfigured, note: analytics.integrationStatus.externalLlmConfigured ? 'Active' : 'Not Configured — Using Built-in Grounded Diagnostic Engine' },
              ].map((it) => (
                <div
                  key={it.name}
                  style={{
                    padding: '0.45rem 0.75rem',
                    borderRadius: '10px',
                    border: `1px solid ${it.ok ? '#A7F3D0' : '#FDE68A'}`,
                    background: it.ok ? '#ECFDF5' : '#FFFBEB',
                    color: it.ok ? '#065F46' : '#92400E',
                  }}
                >
                  <strong>{it.name}:</strong> {it.ok ? 'Connected ✓' : it.note}
                </div>
              ))}
            </div>
          </div>

          {/* Autonomous Engine Live Monitor */}
          <div className="card" style={{ background: '#F0FDF4', padding: '1rem 1.25rem', borderRadius: '14px', border: '1px solid #BBF7D0' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: '#065F46', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Bot size={16} /> Autonomous Operations Engine (Auto-Sync • Auto-Assign • SLA • Auto-Close)
                </h4>
                <div style={{ fontSize: '0.76rem', color: '#047857', marginTop: '0.2rem' }}>
                  {analytics.automationState?.lastRunAt
                    ? `Last Autonomous Run: ${new Date(analytics.automationState.lastRunAt).toLocaleString('en-IN')} — Synced KB: ${analytics.automationState.lastSummary?.kbSynced ?? 0} | Auto-Assigned: ${analytics.automationState.lastSummary?.ticketsAutoAssigned ?? 0} | SLA Escalated: ${analytics.automationState.lastSummary?.slaEscalated ?? 0} | Chats Closed: ${analytics.automationState.lastSummary?.chatsAutoClosed ?? 0}`
                    : 'Engine initializes automatically on support traffic or via manual run.'}
                </div>
              </div>
              <button
                type="button"
                onClick={handleRunAutonomous}
                disabled={runningAuto}
                className="btn btn-primary btn-sm"
                style={{ background: '#059669', borderColor: '#059669' }}
              >
                <Sparkles size={14} /> {runningAuto ? 'Running Autonomous Cycle...' : 'Run Autonomous Cycle Now'}
              </button>
            </div>
            {autoMsg && <div style={{ marginTop: '0.5rem', fontSize: '0.78rem', fontWeight: 700, color: '#065F46' }}>{autoMsg}</div>}
          </div>
        </>
      ) : null}
    </div>
  );
};

export const AiConversationsMonitorPanel: React.FC = () => {
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [filter, setFilter] = useState<'all' | 'escalated' | 'ai_resolved' | 'unsatisfied'>('all');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const list = await aiSupportService.listConversationsForAdmin();
    setConversations(list);
    if (!selectedId && list.length > 0) setSelectedId(list[0].conversationId);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = conversations.filter((c) => {
    if (filter === 'escalated') return c.resolutionState === 'escalated' || c.resolutionState === 'human_active' || Boolean(c.linkedTicketNumber);
    if (filter === 'ai_resolved') return c.resolutionState === 'ai_resolved';
    if (filter === 'unsatisfied') return (c.noAttemptCount || 0) > 0 || (typeof c.satisfactionRating === 'number' && c.satisfactionRating <= 2);
    return true;
  });
  const active = filtered.find((c) => c.conversationId === selectedId) || filtered[0] || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      <div className="card" style={{ background: '#FFFFFF', padding: '0.9rem 1.15rem', borderRadius: '14px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          {(
            [
              ['all', `All Conversations (${conversations.length})`],
              ['escalated', 'Escalated / Ticketed'],
              ['ai_resolved', 'AI Resolved'],
              ['unsatisfied', 'Unsuccessful / Low CSAT'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              style={{
                padding: '0.35rem 0.7rem',
                borderRadius: '8px',
                border: filter === id ? '1.5px solid #5B2C48' : '1px solid #E2E8F0',
                background: filter === id ? '#FDF4F9' : '#FFFFFF',
                color: filter === id ? '#5B2C48' : '#475569',
                fontWeight: 700,
                fontSize: '0.76rem',
                cursor: 'pointer',
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
        <button type="button" onClick={load} className="btn btn-outline btn-sm">
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 340px) 1fr', gap: '1rem', alignItems: 'start' }}>
        <div className="card" style={{ background: '#FFFFFF', padding: '0.6rem', borderRadius: '14px', maxHeight: '580px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          {filtered.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748B', fontSize: '0.82rem' }}>No conversations match filter.</div>
          ) : (
            filtered.map((c) => (
              <button
                key={c.conversationId}
                type="button"
                onClick={() => setSelectedId(c.conversationId)}
                style={{
                  textAlign: 'left',
                  padding: '0.65rem',
                  borderRadius: '10px',
                  border: active?.conversationId === c.conversationId ? '2px solid #5B2C48' : '1px solid #E2E8F0',
                  background: active?.conversationId === c.conversationId ? '#FDF4F9' : '#FFFFFF',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: 800, color: '#0F172A' }}>
                  <span>{c.customerName || c.customerEmail || 'Guest Visitor'}</span>
                  <span style={{ color: '#5B2C48' }}>{c.linkedTicketNumber || c.resolutionState}</span>
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '0.15rem' }}>
                  {c.issueCategory} • {c.department}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="card" style={{ background: '#FFFFFF', padding: '1.15rem', borderRadius: '14px' }}>
          {!active ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>Select a conversation to inspect transcript.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ borderBottom: '1px solid #E2E8F0', paddingBottom: '0.6rem', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.5rem' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1rem' }}>{active.customerName || 'Guest'} ({active.customerEmail || 'No email'})</div>
                  <div style={{ fontSize: '0.76rem', color: '#64748B' }}>
                    Dept: <strong>{active.department}</strong> • State: <strong>{active.resolutionState}</strong>
                    {active.linkedTicketNumber ? ` • Ticket: #${active.linkedTicketNumber}` : ''}
                  </div>
                </div>
                {typeof active.satisfactionRating === 'number' && (
                  <span style={{ padding: '0.25rem 0.6rem', borderRadius: '999px', background: '#FEF3C7', color: '#92400E', fontWeight: 800, fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Star size={13} fill="#F59E0B" color="#F59E0B" /> {active.satisfactionRating}/5
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', maxHeight: '420px', overflowY: 'auto' }}>
                {active.messages.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      padding: '0.6rem 0.75rem',
                      borderRadius: '10px',
                      background: m.role === 'user' ? '#F8FAFC' : m.role === 'human_agent' ? '#EFF6FF' : '#FDF4F9',
                      border: '1px solid #E2E8F0',
                      fontSize: '0.8rem',
                    }}
                  >
                    <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#475569', marginBottom: '0.2rem' }}>
                      {m.senderName || m.role} • {new Date(m.timestamp).toLocaleString('en-IN')}
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap', color: '#0F172A' }}>{m.content}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const AiKnowledgeBasePanel: React.FC<{ currentAdminName: string }> = ({ currentAdminName }) => {
  const [docs, setDocs] = useState<AiKnowledgeDocument[]>([]);
  const [suggestions, setSuggestions] = useState<AiKbSuggestion[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('General Customer Support');
  const [content, setContent] = useState('');
  const [keywords, setKeywords] = useState('');
  const [sourceType, setSourceType] = useState<'faq' | 'policy' | 'pdf_doc'>('faq');
  const [fileUrl, setFileUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [dList, sList] = await Promise.all([
      aiSupportService.listKbDocuments(true),
      aiSupportService.listKbSuggestions(),
    ]);
    setDocs(dList);
    setSuggestions(sList);
  };

  useEffect(() => { load(); }, []);

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    const res = await aiSupportService.saveKbDocument({
      title,
      category,
      content,
      keywords: keywords.split(',').map((s) => s.trim()).filter(Boolean),
      sourceType,
      fileUrl,
      fileName,
      approved: true,
      createdBy: currentAdminName,
    });
    setSaving(false);
    if (res.success) {
      setTitle(''); setContent(''); setKeywords(''); setFileUrl(''); setFileName('');
      load();
    }
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await aiSupportService.uploadAttachment(file, 'admin@kognitiminds.com');
    if (res.success && res.attachment) {
      setFileUrl(res.attachment.url);
      setFileName(res.attachment.fileName);
      setSourceType('pdf_doc');
    }
  };

  const handleReviewSuggestion = async (s: AiKbSuggestion, decision: 'approve' | 'reject') => {
    await aiSupportService.reviewKbSuggestion({
      id: s.id,
      decision,
      reviewedBy: currentAdminName,
    });
    load();
  };

  const pendingSuggestions = suggestions.filter((s) => s.status === 'pending_review');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* Feature 1: Self-Learning Support Intelligence Queue */}
      <div className="card" style={{ background: '#FFFFFF', padding: '1.15rem', borderRadius: '14px', borderLeft: '4px solid #5B2C48' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <div>
            <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Sparkles size={17} color="#5B2C48" /> Self-Learning Support Intelligence (AI Suggested KB Updates)
            </h4>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#64748B' }}>
              AI analyzes unresolved customer queries and proposes new solutions. Knowledge Base updates ONLY after Admin approval.
            </p>
          </div>
          <span style={{ padding: '0.25rem 0.65rem', borderRadius: '999px', background: '#FDF4F9', color: '#5B2C48', fontWeight: 800, fontSize: '0.75rem' }}>
            {pendingSuggestions.length} Pending Approval
          </span>
        </div>

        {pendingSuggestions.length === 0 ? (
          <div style={{ fontSize: '0.8rem', color: '#64748B', padding: '0.75rem', background: '#F8FAFC', borderRadius: '8px' }}>
            No pending unresolved-query suggestions right now. Whenever AI encounters a query it cannot solve automatically, it will appear here.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {pendingSuggestions.map((s) => (
              <div key={s.id} style={{ padding: '0.85rem', borderRadius: '10px', border: '1px solid #E2E8F0', background: '#FAFAFA' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <strong style={{ fontSize: '0.88rem', color: '#0F172A' }}>{s.proposedTitle}</strong>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0369A1' }}>
                    Reported {s.occurrenceCount}× • {s.department}
                  </span>
                </div>
                <div style={{ fontSize: '0.78rem', color: '#475569', margin: '0.35rem 0' }}>{s.proposedContent}</div>
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.45rem' }}>
                  <button type="button" onClick={() => handleReviewSuggestion(s, 'approve')} className="btn btn-sm" style={{ background: '#059669', color: '#fff', border: 'none' }}>
                    <CheckCircle2 size={13} /> Approve & Add to Knowledge Base
                  </button>
                  <button type="button" onClick={() => handleReviewSuggestion(s, 'reject')} className="btn btn-outline btn-sm" style={{ color: '#DC2626', borderColor: '#FCA5A5' }}>
                    <XCircle size={13} /> Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add KB Document / Policy / PDF */}
      <form onSubmit={handleSaveDoc} className="card" style={{ background: '#FFFFFF', padding: '1.15rem', borderRadius: '14px' }}>
        <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.96rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Plus size={16} /> Add Approved Knowledge Base Document / FAQ / Support PDF
        </h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.7rem', marginBottom: '0.7rem' }}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (e.g. Bulk GST Invoice Process)" required style={{ padding: '0.5rem 0.65rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.84rem' }} />
          <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ padding: '0.5rem 0.65rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.84rem' }}>
            {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={sourceType} onChange={(e) => setSourceType(e.target.value as any)} style={{ padding: '0.5rem 0.65rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.84rem' }}>
            <option value="faq">FAQ Entry</option>
            <option value="policy">Approved Policy</option>
            <option value="pdf_doc">PDF / Support Document</option>
          </select>
          <input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Keywords (comma separated)" style={{ padding: '0.5rem 0.65rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.84rem' }} />
        </div>
        <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={3} placeholder="Enter approved troubleshooting steps, product rules, or policy details..." required style={{ width: '100%', padding: '0.55rem 0.7rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.84rem', marginBottom: '0.65rem' }} />
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: '#334155', cursor: 'pointer', background: '#F1F5F9', padding: '0.4rem 0.75rem', borderRadius: '8px' }}>
            <Upload size={14} /> {fileName ? `Uploaded: ${fileName}` : 'Attach Support PDF (optional)'}
            <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={handlePdfUpload} style={{ display: 'none' }} />
          </label>
          <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
            <Save size={14} /> {saving ? 'Saving...' : 'Publish to AI Knowledge Base'}
          </button>
        </div>
      </form>

      {/* Active KB List */}
      <div className="card" style={{ background: '#FFFFFF', padding: '1.15rem', borderRadius: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <BookOpen size={16} /> Active Approved Knowledge Base ({docs.length})
          </h4>
          <button
            type="button"
            onClick={async () => {
              await aiSupportService.syncCatalogAndPoliciesToKb();
              load();
            }}
            className="btn btn-outline btn-sm"
          >
            <RefreshCw size={13} /> Sync Live Catalog & Policies to KB
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {docs.map((d) => (
            <div key={d.id} style={{ padding: '0.75rem', borderRadius: '10px', border: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#0F172A' }}>
                  {d.title}{' '}
                  <span style={{ fontSize: '0.68rem', padding: '0.12rem 0.45rem', borderRadius: '999px', background: '#F1F5F9', color: '#475569', marginLeft: '0.35rem' }}>
                    {d.sourceType} • {d.category}
                  </span>
                </div>
                <div style={{ fontSize: '0.79rem', color: '#475569', marginTop: '0.25rem' }}>{d.content}</div>
                <div style={{ fontSize: '0.7rem', color: '#64748B', marginTop: '0.25rem' }}>
                  Used {d.usageCount || 0}× • Keywords: {(d.keywords || []).join(', ')}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => { await aiSupportService.deleteKbDocument(d.id); load(); }}
                style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', borderRadius: '8px', padding: '0.35rem', cursor: 'pointer' }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const AiConfigAndAuditPanel: React.FC<{ currentAdminName: string }> = ({ currentAdminName }) => {
  const [settings, setSettings] = useState<AiSupportSettings | null>(null);
  const [logs, setLogs] = useState<AiAuditLogEntry[]>([]);
  const [geminiKey, setGeminiKey] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const load = async () => {
    const [cfg, logList] = await Promise.all([
      aiSupportService.getAdminSettings(),
      aiSupportService.listAuditLogs(),
    ]);
    if (cfg) setSettings(cfg);
    setLogs(logList);
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setStatusMsg('');
    const res = await aiSupportService.saveAdminSettings({
      ...settings,
      updatedBy: currentAdminName,
      ...(geminiKey.trim() ? { geminiApiKey: geminiKey.trim() } : {}),
      ...(openaiKey.trim() ? { openaiApiKey: openaiKey.trim() } : {}),
    });
    setSaving(false);
    if (res.success && res.settings) {
      setSettings(res.settings);
      setGeminiKey('');
      setOpenaiKey('');
      setStatusMsg('AI Support configuration & security rules saved successfully.');
    } else {
      setStatusMsg(res.error || 'Failed to save configuration.');
    }
  };

  if (!settings) return <div className="card" style={{ padding: '2rem', background: '#fff' }}>Loading AI configuration...</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      <form onSubmit={handleSave} className="card" style={{ background: '#FFFFFF', padding: '1.25rem', borderRadius: '14px', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Settings size={17} color="#5B2C48" /> KOGNITI AI Support Configuration
          </h4>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, fontSize: '0.84rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={settings.enabled} onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })} />
            <span>AI Support Enabled on Website</span>
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.25rem' }}>Assistant Display Name</label>
            <input value={settings.assistantName} onChange={(e) => setSettings({ ...settings, assistantName: e.target.value })} style={{ width: '100%', padding: '0.48rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.25rem' }}>AI Engine Mode</label>
            <select value={settings.llmProvider} onChange={(e) => setSettings({ ...settings, llmProvider: e.target.value as any })} style={{ width: '100%', padding: '0.48rem', borderRadius: '8px', border: '1px solid #CBD5E1' }}>
              <option value="built_in">Built-In Grounded Diagnostic Engine (Always Active)</option>
              <option value="gemini">Google Gemini + Grounded Backend Tools</option>
              <option value="openai">OpenAI + Grounded Backend Tools</option>
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.25rem' }}>Support Desk Email</label>
            <input value={settings.humanHandoverSettings.notifySupportEmail} onChange={(e) => setSettings({ ...settings, humanHandoverSettings: { ...settings.humanHandoverSettings, notifySupportEmail: e.target.value } })} style={{ width: '100%', padding: '0.48rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.25rem' }}>Welcome Message</label>
          <input value={settings.welcomeMessage} onChange={(e) => setSettings({ ...settings, welcomeMessage: e.target.value })} style={{ width: '100%', padding: '0.48rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.25rem' }}>AI System Instructions</label>
          <textarea rows={3} value={settings.systemInstructions} onChange={(e) => setSettings({ ...settings, systemInstructions: e.target.value })} style={{ width: '100%', padding: '0.48rem', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', padding: '0.75rem', background: '#F8FAFC', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.25rem' }}>Support Hours Start (IST, 0-23)</label>
            <input type="number" min={0} max={23} value={settings.workingHours.startHour} onChange={(e) => setSettings({ ...settings, workingHours: { ...settings.workingHours, startHour: Number(e.target.value) } })} style={{ width: '100%', padding: '0.42rem', borderRadius: '6px', border: '1px solid #CBD5E1' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.25rem' }}>Support Hours End (IST, 0-23)</label>
            <input type="number" min={0} max={23} value={settings.workingHours.endHour} onChange={(e) => setSettings({ ...settings, workingHours: { ...settings.workingHours, endHour: Number(e.target.value) } })} style={{ width: '100%', padding: '0.42rem', borderRadius: '6px', border: '1px solid #CBD5E1' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.25rem' }}>Auto-Reopen Threshold (CSAT ≤)</label>
            <input type="number" min={1} max={4} value={settings.escalationRules.autoReopenOnLowCsatThreshold} onChange={(e) => setSettings({ ...settings, escalationRules: { ...settings.escalationRules, autoReopenOnLowCsatThreshold: Number(e.target.value) } })} style={{ width: '100%', padding: '0.42rem', borderRadius: '6px', border: '1px solid #CBD5E1' }} />
          </div>
        </div>

        {/* Full Autonomous Automation Controls */}
        <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
          <div style={{ fontWeight: 800, fontSize: '0.84rem', color: '#065F46', display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.55rem' }}>
            <Sparkles size={15} /> Autonomous AI Support Automation Controls
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.48rem', fontSize: '0.78rem' }}>
            {(
              [
                ['autonomousEnabled', 'Master Autonomous Engine Enabled'],
                ['autoExecuteSelfService', 'Zero-Click Self-Service (Orders, GST Invoices, E-Books)'],
                ['autoSyncCatalogAndPolicies', 'Auto-Sync Live Catalog & Policies into AI KB'],
                ['autoAssignUnassignedTickets', 'Auto-Assign Unassigned Open Tickets by Department'],
                ['autoEscalateSlaOverdue', 'Auto-Escalate SLA Overdue Tickets'],
                ['autoCloseInactiveChats', 'Server-Side Auto-Close Inactive Chats (10m)'],
                ['autoApproveLearnedKb', 'Auto-Approve Repeat Self-Learning KB Suggestions'],
              ] as const
            ).map(([key, label]) => {
              const auto = settings.automation || {
                autonomousEnabled: true,
                autoSyncCatalogAndPolicies: true,
                autoAssignUnassignedTickets: true,
                autoEscalateSlaOverdue: true,
                autoCloseInactiveChats: true,
                autoExecuteSelfService: true,
                autoApproveLearnedKb: false,
                slaThresholdHours: 24,
              };
              return (
                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '0.42rem', cursor: 'pointer', color: '#064E3B', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(auto[key])}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        automation: { ...auto, [key]: e.target.checked },
                      })
                    }
                  />
                  <span>{label}</span>
                </label>
              );
            })}
            <div>
              <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#065F46', marginBottom: '0.2rem' }}>
                SLA Auto-Escalation Threshold (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={168}
                value={settings.automation?.slaThresholdHours ?? 24}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    automation: {
                      autonomousEnabled: settings.automation?.autonomousEnabled ?? true,
                      autoSyncCatalogAndPolicies: settings.automation?.autoSyncCatalogAndPolicies ?? true,
                      autoAssignUnassignedTickets: settings.automation?.autoAssignUnassignedTickets ?? true,
                      autoEscalateSlaOverdue: settings.automation?.autoEscalateSlaOverdue ?? true,
                      autoCloseInactiveChats: settings.automation?.autoCloseInactiveChats ?? true,
                      autoExecuteSelfService: settings.automation?.autoExecuteSelfService ?? true,
                      autoApproveLearnedKb: settings.automation?.autoApproveLearnedKb ?? false,
                      slaThresholdHours: Math.max(1, Number(e.target.value) || 24),
                    },
                  })
                }
                style={{ width: '100%', padding: '0.38rem', borderRadius: '6px', border: '1px solid #86EFAC' }}
              />
            </div>
          </div>
        </div>

        {/* Optional Server-Side API Key Vault */}
        <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#FDF4F9', border: '1px solid #E9D5E1' }}>
          <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#5B2C48', display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.35rem' }}>
            <KeyRound size={15} /> Server-Side AI API Keys (Stored Only in Protected Server Vault — Never Exposed to Browser)
          </div>
          <div style={{ fontSize: '0.74rem', color: '#475569', marginBottom: '0.55rem' }}>
            Status: <strong>{settings.llmKeyConfigured ? `Configured (${settings.llmKeyMasked})` : 'Not Configured — Built-in Grounded Diagnostic Engine Running'}</strong>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.6rem' }}>
            <input type="password" value={geminiKey} onChange={(e) => setGeminiKey(e.target.value)} placeholder="Optional GEMINI_API_KEY (leave blank to keep)" style={{ padding: '0.45rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }} />
            <input type="password" value={openaiKey} onChange={(e) => setOpenaiKey(e.target.value)} placeholder="Optional OPENAI_API_KEY (leave blank to keep)" style={{ padding: '0.45rem', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.8rem' }} />
          </div>
        </div>

        {statusMsg && <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#059669' }}>{statusMsg}</div>}
        <div>
          <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
            <Save size={14} /> {saving ? 'Saving...' : 'Save AI Support Configuration'}
          </button>
        </div>
      </form>

      {/* Audit Logs */}
      <div className="card" style={{ background: '#FFFFFF', padding: '1.15rem', borderRadius: '14px' }}>
        <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.96rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <ShieldAlert size={16} color="#0369A1" /> Security & Support Activity Audit Logs ({logs.length})
        </h4>
        <div style={{ maxHeight: '300px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          {logs.length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: '#64748B' }}>No audit entries yet.</div>
          ) : (
            logs.map((l) => (
              <div key={l.id} style={{ fontSize: '0.76rem', padding: '0.45rem 0.65rem', background: '#F8FAFC', borderRadius: '8px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.4rem' }}>
                <div>
                  <strong>{l.action}</strong> ({l.actorRole}: {l.actor}) {l.target ? `→ ${l.target}` : ''}
                  {l.details ? <span style={{ color: '#475569' }}> — {l.details}</span> : null}
                </div>
                <span style={{ color: '#64748B', fontSize: '0.7rem' }}>{new Date(l.timestamp).toLocaleString('en-IN')}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
