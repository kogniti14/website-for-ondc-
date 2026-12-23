import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  X,
  Send,
  Paperclip,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  UserCheck,
  History,
  Plus,
  Star,
  ShieldCheck,
  FileText,
  ExternalLink,
  Headphones,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react';
import {
  AiConversation,
  AiMessage,
  AiSupportSettings,
  SupportTicketAttachment,
} from '../../types';
import { aiSupportService, AiCustomerContext } from '../../services/aiSupportService';
import { useAuth } from '../../context/AuthContext';

interface KognitiAiSupportWidgetProps {
  onTrackTicket?: (ticketNumber: string) => void;
}

const QUICK_ACTIONS = [
  'Account & Login Issues',
  'Registration & OTP Problems',
  'Order Status',
  'Payment Issues',
  'Refund & Return Requests',
  'Product Information',
  'B2B Account Support',
  'B2C Customer Support',
  'Website Technical Issues',
  'Delivery & Shipping Issues',
  'Invoice & GST Queries',
  'Other Issues',
];

const DEFAULT_WELCOME =
  'Hello! Welcome to KOGNITI MINDS. I am your AI Support Assistant. How can I help you today?';

const formatMessageText = (text: string): React.ReactNode => {
  const lines = String(text || '').split('\n');
  return lines.map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((seg, idx) => {
      if (seg.startsWith('**') && seg.endsWith('**')) {
        return <strong key={idx}>{seg.slice(2, -2)}</strong>;
      }
      if (seg.startsWith('`') && seg.endsWith('`')) {
        return (
          <code
            key={idx}
            style={{
              background: 'rgba(91, 44, 72, 0.1)',
              padding: '0.08rem 0.32rem',
              borderRadius: '4px',
              fontSize: '0.82em',
              fontFamily: 'monospace',
            }}
          >
            {seg.slice(1, -1)}
          </code>
        );
      }
      return seg;
    });
    return (
      <React.Fragment key={i}>
        {parts}
        {i < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
};

export const KognitiAiSupportWidget: React.FC<KognitiAiSupportWidgetProps> = ({
  onTrackTicket,
}) => {
  const { role, b2cUser, b2bBusiness } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [config, setConfig] = useState<Partial<AiSupportSettings> | null>(null);
  const [humanOnline, setHumanOnline] = useState(true);

  const [conversation, setConversation] = useState<AiConversation | null>(null);
  const [pastConversations, setPastConversations] = useState<AiConversation[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const [inputText, setInputText] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<SupportTicketAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Satisfaction & Follow-up states
  const [awaitingFollowupText, setAwaitingFollowupText] = useState(false);
  const [showRatingForm, setShowRatingForm] = useState(false);
  const [ratingVal, setRatingVal] = useState(5);
  const [feedbackNote, setFeedbackNote] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const customerCtx: AiCustomerContext = {
    id: b2cUser?.id || b2bBusiness?.id || '',
    name: b2cUser?.name || b2bBusiness?.contactPerson || b2bBusiness?.companyName || '',
    email: b2cUser?.email || b2bBusiness?.businessEmail || '',
    phone: b2cUser?.phone || b2bBusiness?.mobile || '',
    role: role === 'b2b' ? 'b2b' : role === 'b2c' ? 'b2c' : 'guest',
  };

  useEffect(() => {
    aiSupportService.getPublicConfig().then((res) => {
      if (res) {
        setConfig(res.settings);
        setHumanOnline(res.humanOnline);
      }
    });
    const { conversationId } = aiSupportService.getSessionState();
    if (conversationId) {
      aiSupportService.fetchConversation(conversationId, customerCtx).then((c) => {
        if (c) setConversation(c);
      });
    }
  }, [b2cUser?.id, b2bBusiness?.id]);

  // Listen for custom open events from SupportPage or Help links
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail || {};
      setIsOpen(true);
      if (detail.initialMessage) {
        handleSendMessage(String(detail.initialMessage));
      }
    };
    window.addEventListener('km:open-ai-support', handler);
    return () => window.removeEventListener('km:open-ai-support', handler);
  });

  // Live poll active escalated/human_active conversations so executive replies appear in real time
  useEffect(() => {
    if (!isOpen || !conversation?.conversationId) return;
    if (!['escalated', 'human_active', 'assigned'].includes(conversation.resolutionState)) return;
    const timer = setInterval(() => {
      aiSupportService.fetchConversation(conversation.conversationId, customerCtx).then((c) => {
        if (c && c.messages.length !== conversation.messages.length) {
          setConversation(c);
        }
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [isOpen, conversation?.conversationId, conversation?.resolutionState, conversation?.messages.length]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, conversation?.messages.length, sending, showRatingForm]);

  const handleLoadHistory = async () => {
    const list = await aiSupportService.listMyConversations(customerCtx);
    setPastConversations(list);
    setShowHistory(!showHistory);
  };

  const handleStartNewChat = () => {
    aiSupportService.clearActiveConversation();
    setConversation(null);
    setAwaitingFollowupText(false);
    setShowRatingForm(false);
    setRatingSubmitted(false);
    setShowHistory(false);
    setErrorMsg('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploading(true);
    setErrorMsg('');
    const res = await aiSupportService.uploadAttachment(file, customerCtx.email);
    setUploading(false);
    if (res.success && res.attachment) {
      setPendingAttachments((prev) => [...prev, res.attachment!]);
    } else {
      setErrorMsg(res.error || 'Could not upload file.');
    }
  };

  const handleSendMessage = async (overrideText?: string) => {
    const msgToSend = (overrideText ?? inputText).trim();
    if ((!msgToSend && pendingAttachments.length === 0) || sending) return;
    if (config && config.enabled === false) {
      setErrorMsg('KOGNITI AI Support is temporarily paused by Admin. Please use Support Tickets or email support@kognitiminds.com.');
      return;
    }

    setErrorMsg('');
    setSending(true);
    if (!overrideText) setInputText('');
    const attachCopy = [...pendingAttachments];
    setPendingAttachments([]);

    if (awaitingFollowupText && conversation?.conversationId) {
      setAwaitingFollowupText(false);
      const res = await aiSupportService.confirmResolution({
        conversationId: conversation.conversationId,
        choice: 'no',
        followUpMessage: msgToSend,
        customer: customerCtx,
      });
      setSending(false);
      if (res.success && res.conversation) {
        setConversation(res.conversation);
      } else {
        setErrorMsg(res.error || 'Failed to process follow-up.');
      }
      return;
    }

    const res = await aiSupportService.sendMessage({
      message: msgToSend,
      attachments: attachCopy,
      customer: customerCtx,
      conversationId: conversation?.conversationId || '',
    });
    setSending(false);
    if (res.success && res.conversation) {
      setConversation(res.conversation);
      if (res.humanOnline !== undefined) setHumanOnline(res.humanOnline);
    } else {
      setErrorMsg(res.error || 'Could not send message. Please try again.');
    }
  };

  const handleResolutionChoice = async (choice: 'yes' | 'no' | 'escalate') => {
    if (!conversation?.conversationId || sending) return;
    setSending(true);
    setErrorMsg('');
    const res = await aiSupportService.confirmResolution({
      conversationId: conversation.conversationId,
      choice,
      customer: customerCtx,
    });
    setSending(false);
    if (res.success && res.conversation) {
      setConversation(res.conversation);
      if (choice === 'yes') {
        setShowRatingForm(true);
        setAwaitingFollowupText(false);
      } else if (choice === 'no' && res.conversation.resolutionState === 'needs_followup') {
        setAwaitingFollowupText(true);
      } else {
        setAwaitingFollowupText(false);
      }
    } else {
      setErrorMsg(res.error || 'Action failed.');
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!conversation?.conversationId) return;
    setSending(true);
    const res = await aiSupportService.submitFeedback({
      conversationId: conversation.conversationId,
      ticketNumber: conversation.linkedTicketNumber || undefined,
      rating: ratingVal,
      satisfied: ratingVal >= 3,
      feedback: feedbackNote,
    });
    setSending(false);
    if (res.success) {
      setRatingSubmitted(true);
      setShowRatingForm(false);
      setFeedbackNote('');
    }
  };

  const displayedMessages: AiMessage[] = conversation?.messages?.length
    ? conversation.messages
    : [
        {
          id: 'welcome_local',
          role: 'assistant',
          senderName: config?.assistantName || 'KOGNITI AI Support',
          content: config?.welcomeMessage || DEFAULT_WELCOME,
          timestamp: new Date().toISOString(),
        },
      ];

  const lastMsg = displayedMessages[displayedMessages.length - 1];
  const showConfirmationBar =
    Boolean(lastMsg?.askSatisfactionPrompt) &&
    conversation?.resolutionState === 'awaiting_confirmation' &&
    !conversation?.linkedTicketNumber &&
    !sending;

  const isDisabledByAdmin = config?.enabled === false;

  return (
    <>
      {/* Bottom-Right Floating Launcher */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open KOGNITI AI Support"
          className="km-ai-launcher"
          style={{
            position: 'fixed',
            bottom: '22px',
            right: '24px',
            zIndex: 9995,
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: 'linear-gradient(135deg, #5B2C48 0%, #3E1A30 100%)',
            color: '#FFFFFF',
            border: '1.5px solid rgba(255,255,255,0.22)',
            padding: '12px 18px',
            borderRadius: '999px',
            boxShadow: '0 10px 28px rgba(91, 44, 72, 0.45), 0 4px 12px rgba(0, 0, 0, 0.25)',
            cursor: 'pointer',
            fontWeight: 800,
            fontSize: '0.88rem',
            letterSpacing: '0.01em',
          }}
        >
          <span
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Bot size={17} color="#FFFFFF" />
          </span>
          <span>KOGNITI AI Support</span>
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: isDisabledByAdmin ? '#94A3B8' : '#34D399',
              boxShadow: isDisabledByAdmin ? 'none' : '0 0 0 3px rgba(52, 211, 153, 0.25)',
            }}
          />
        </button>
      )}

      {/* Responsive Chat Drawer */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="KOGNITI AI Support Assistant"
          style={{
            position: 'fixed',
            bottom: '16px',
            right: '16px',
            width: 'min(420px, calc(100vw - 24px))',
            height: 'min(650px, calc(100vh - 32px))',
            zIndex: 10010,
            backgroundColor: '#FFFFFF',
            borderRadius: '18px',
            boxShadow: '0 22px 60px rgba(15, 23, 42, 0.34), 0 0 0 1px rgba(15, 23, 42, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Header */}
          <div
            style={{
              background: 'linear-gradient(135deg, #5B2C48 0%, #331729 100%)',
              color: '#FFFFFF',
              padding: '0.85rem 1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  background: 'rgba(255,255,255,0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Sparkles size={19} color="#FDE68A" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span>{config?.assistantName || 'KOGNITI AI Support'}</span>
                </div>
                <div style={{ fontSize: '0.7rem', color: '#E2E8F0', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      background: isDisabledByAdmin ? '#94A3B8' : humanOnline ? '#34D399' : '#FBBF24',
                    }}
                  />
                  <span>
                    {isDisabledByAdmin
                      ? 'AI Temporarily Paused'
                      : humanOnline
                      ? 'AI Online • Human Desk Available'
                      : 'AI Online 24×7 • Offline Ticket Queue Active'}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <button
                type="button"
                title="Conversation History"
                onClick={handleLoadHistory}
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  border: 'none',
                  color: '#fff',
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <History size={15} />
              </button>
              <button
                type="button"
                title="New Conversation"
                onClick={handleStartNewChat}
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  border: 'none',
                  color: '#fff',
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Plus size={15} />
              </button>
              <button
                type="button"
                aria-label="Close KOGNITI AI Support"
                onClick={() => setIsOpen(false)}
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  border: 'none',
                  color: '#fff',
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Security Strip */}
          <div
            style={{
              background: '#FDF4F9',
              borderBottom: '1px solid #F3E8EE',
              padding: '0.38rem 0.85rem',
              fontSize: '0.68rem',
              color: '#5B2C48',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.4rem',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontWeight: 600 }}>
              <ShieldCheck size={12} /> Never share passwords, OTPs, PINs, or CVV in chat.
            </span>
            {conversation?.linkedTicketNumber && (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  if (onTrackTicket) onTrackTicket(conversation.linkedTicketNumber!);
                }}
                style={{
                  background: '#5B2C48',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '999px',
                  padding: '0.12rem 0.5rem',
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontFamily: 'monospace',
                }}
              >
                #{conversation.linkedTicketNumber}
              </button>
            )}
          </div>

          {/* History Drawer */}
          {showHistory && (
            <div
              style={{
                background: '#F8FAFC',
                borderBottom: '1px solid #E2E8F0',
                padding: '0.75rem',
                maxHeight: '210px',
                overflowY: 'auto',
              }}
            >
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.45rem' }}>
                Recent Conversations
              </div>
              {pastConversations.length === 0 ? (
                <div style={{ fontSize: '0.76rem', color: '#64748B' }}>No previous conversations found.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {pastConversations.map((c) => (
                    <button
                      key={c.conversationId}
                      type="button"
                      onClick={() => {
                        setConversation(c);
                        aiSupportService.saveSessionState(c.conversationId, c.sessionToken || '');
                        setShowHistory(false);
                      }}
                      style={{
                        textAlign: 'left',
                        background: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        padding: '0.45rem 0.65rem',
                        cursor: 'pointer',
                        fontSize: '0.75rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#0F172A' }}>
                        <span>{c.issueCategory}</span>
                        <span style={{ color: '#5B2C48', fontSize: '0.68rem' }}>
                          {c.linkedTicketNumber || c.resolutionState}
                        </span>
                      </div>
                      <div style={{ color: '#64748B', fontSize: '0.7rem', marginTop: '0.15rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {c.messages.find((m) => m.role === 'user')?.content || 'Conversation'}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Messages Stream */}
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '0.9rem',
              background: '#F8FAFC',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
            }}
          >
            {displayedMessages.map((msg) => {
              const isUser = msg.role === 'user';
              const isHuman = msg.role === 'human_agent';
              return (
                <div
                  key={msg.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: isUser ? 'flex-end' : 'flex-start',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      color: isHuman ? '#0369A1' : '#64748B',
                      marginBottom: '0.2rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                    }}
                  >
                    {isHuman && <Headphones size={11} />}
                    <span>{msg.senderName || (isUser ? 'You' : isHuman ? 'Support Executive' : 'KOGNITI AI')}</span>
                  </div>

                  <div
                    style={{
                      maxWidth: '88%',
                      padding: '0.68rem 0.85rem',
                      borderRadius: isUser ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                      background: isUser
                        ? '#5B2C48'
                        : isHuman
                        ? '#EFF6FF'
                        : '#FFFFFF',
                      color: isUser ? '#FFFFFF' : '#1E293B',
                      border: isUser
                        ? 'none'
                        : isHuman
                        ? '1px solid #93C5FD'
                        : '1px solid #E2E8F0',
                      fontSize: '0.83rem',
                      lineHeight: 1.5,
                      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.05)',
                    }}
                  >
                    {formatMessageText(msg.content)}

                    {/* Uploaded Attachments */}
                    {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                      <div style={{ marginTop: '0.45rem', display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                        {msg.attachments.map((att) => (
                          <a
                            key={att.id}
                            href={aiSupportService.getAttachmentUrl(att.url, {
                              conversationId: conversation?.conversationId,
                              customer: customerCtx,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              padding: '0.22rem 0.5rem',
                              borderRadius: '6px',
                              background: isUser ? 'rgba(255,255,255,0.18)' : '#F1F5F9',
                              color: isUser ? '#fff' : '#0F172A',
                              fontSize: '0.72rem',
                              textDecoration: 'none',
                            }}
                          >
                            {att.mimeType?.startsWith('image/') ? <ImageIcon size={12} /> : <FileText size={12} />}
                            <span>{att.fileName}</span>
                          </a>
                        ))}
                      </div>
                    )}

                    {/* Diagnostic Verification Pills */}
                    {Array.isArray(msg.actionsExecuted) && msg.actionsExecuted.length > 0 && (
                      <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        {msg.actionsExecuted.map((act, idx) => (
                          <div
                            key={idx}
                            style={{
                              fontSize: '0.7rem',
                              padding: '0.22rem 0.45rem',
                              borderRadius: '6px',
                              background:
                                act.status === 'verified'
                                  ? '#ECFDF5'
                                  : act.status === 'ticket_created'
                                  ? '#FEF3C7'
                                  : '#F1F5F9',
                              color:
                                act.status === 'verified'
                                  ? '#065F46'
                                  : act.status === 'ticket_created'
                                  ? '#92400E'
                                  : '#475569',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                            }}
                          >
                            <CheckCircle2 size={11} />
                            <span>{act.summary}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Auto-Generated Ticket Card */}
                    {msg.linkedTicketNumber && (
                      <div
                        style={{
                          marginTop: '0.55rem',
                          padding: '0.55rem 0.65rem',
                          borderRadius: '8px',
                          background: '#FDF4F9',
                          border: '1px solid #E9D5E1',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.5rem',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#5B2C48' }}>SUPPORT TICKET</div>
                          <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.84rem', color: '#0F172A' }}>
                            {msg.linkedTicketNumber}
                          </div>
                        </div>
                        {onTrackTicket && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsOpen(false);
                              onTrackTicket(msg.linkedTicketNumber!);
                            }}
                            style={{
                              background: '#5B2C48',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '6px',
                              padding: '0.3rem 0.55rem',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                            }}
                          >
                            <span>Track</span>
                            <ExternalLink size={11} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Typing Indicator */}
            {sending && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#64748B', fontSize: '0.78rem' }}>
                <Loader2 size={14} className="animate-spin" />
                <span>KOGNITI AI Support is verifying backend records...</span>
              </div>
            )}

            {/* Quick Action Suggestion Chips (initial state) */}
            {(!conversation || displayedMessages.length <= 1) && !sending && (
              <div style={{ marginTop: '0.25rem' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', marginBottom: '0.4rem' }}>
                  QUICK SUPPORT TOPICS
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {QUICK_ACTIONS.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => handleSendMessage(topic)}
                      style={{
                        background: '#FFFFFF',
                        border: '1px solid #CBD5E1',
                        borderRadius: '999px',
                        padding: '0.3rem 0.65rem',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        color: '#1E293B',
                        cursor: 'pointer',
                      }}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Interactive Resolution Confirmation Prompt */}
            {showConfirmationBar && (
              <div
                style={{
                  background: '#FFFFFF',
                  border: '1.5px solid #5B2C48',
                  borderRadius: '12px',
                  padding: '0.75rem',
                }}
              >
                <div style={{ fontWeight: 800, fontSize: '0.8rem', color: '#0F172A', marginBottom: '0.5rem' }}>
                  Was your issue resolved successfully?
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <button
                    type="button"
                    onClick={() => handleResolutionChoice('yes')}
                    style={{
                      background: '#059669',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '0.42rem 0.7rem',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Yes, My Issue Is Resolved.
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolutionChoice('no')}
                    style={{
                      background: '#DC2626',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '0.42rem 0.7rem',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    No, I Still Need Help.
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolutionChoice('escalate')}
                    style={{
                      background: '#F1F5F9',
                      color: '#0F172A',
                      border: '1px solid #CBD5E1',
                      borderRadius: '8px',
                      padding: '0.42rem 0.7rem',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                    }}
                  >
                    <UserCheck size={13} /> Speak with Human Support Executive
                  </button>
                </div>
              </div>
            )}

            {/* Dynamic Follow-up Quick Replies */}
            {!showConfirmationBar &&
              Array.isArray(lastMsg?.suggestedQuickReplies) &&
              lastMsg.suggestedQuickReplies.length > 0 &&
              !sending && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {lastMsg.suggestedQuickReplies.map((qr) => (
                    <button
                      key={qr}
                      type="button"
                      onClick={() => {
                        if (qr.toLowerCase().includes('human')) handleResolutionChoice('escalate');
                        else handleSendMessage(qr);
                      }}
                      style={{
                        background: '#FFFFFF',
                        border: '1px solid #5B2C48',
                        color: '#5B2C48',
                        borderRadius: '999px',
                        padding: '0.28rem 0.65rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {qr}
                    </button>
                  ))}
                </div>
              )}

            {/* Post-Resolution Feedback & Rating Card */}
            {showRatingForm && !ratingSubmitted && (
              <form
                onSubmit={handleSubmitRating}
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  borderRadius: '12px',
                  padding: '0.75rem',
                }}
              >
                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#065F46', marginBottom: '0.35rem' }}>
                  Rate Your Support Experience (Optional)
                </div>
                <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '0.45rem' }}>
                  {[1, 2, 3, 4, 5].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setRatingVal(st)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.1rem' }}
                    >
                      <Star
                        size={20}
                        fill={st <= ratingVal ? '#F59E0B' : 'none'}
                        color={st <= ratingVal ? '#F59E0B' : '#94A3B8'}
                      />
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={feedbackNote}
                  onChange={(e) => setFeedbackNote(e.target.value)}
                  placeholder="Optional feedback..."
                  style={{
                    width: '100%',
                    padding: '0.4rem 0.6rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.76rem',
                    marginBottom: '0.45rem',
                  }}
                />
                <button
                  type="submit"
                  style={{
                    background: '#059669',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '0.35rem 0.75rem',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Submit Rating
                </button>
              </form>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Pending Attachments + Error */}
          {(pendingAttachments.length > 0 || errorMsg) && (
            <div style={{ padding: '0.45rem 0.8rem', background: '#FFFFFF', borderTop: '1px solid #E2E8F0' }}>
              {errorMsg && (
                <div style={{ fontSize: '0.73rem', color: '#B91C1C', display: 'flex', alignItems: 'center', gap: '0.3rem', marginBottom: pendingAttachments.length ? '0.3rem' : 0 }}>
                  <AlertCircle size={13} />
                  <span>{errorMsg}</span>
                </div>
              )}
              {pendingAttachments.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {pendingAttachments.map((a) => (
                    <span
                      key={a.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        background: '#F1F5F9',
                        padding: '0.18rem 0.45rem',
                        borderRadius: '6px',
                        fontSize: '0.7rem',
                      }}
                    >
                      <span>{a.fileName}</span>
                      <button
                        type="button"
                        onClick={() => setPendingAttachments((prev) => prev.filter((x) => x.id !== a.id))}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#64748B' }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            style={{
              padding: '0.65rem 0.75rem',
              background: '#FFFFFF',
              borderTop: '1px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />
            <button
              type="button"
              title="Attach screenshot or PDF (max 5MB)"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || sending}
              style={{
                background: '#F1F5F9',
                border: '1px solid #E2E8F0',
                color: '#334155',
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {uploading ? <Loader2 size={16} className="animate-spin" /> : <Paperclip size={16} />}
            </button>
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                awaitingFollowupText
                  ? 'Explain what is still wrong...'
                  : 'Ask about orders, payments, OTP, GST, products...'
              }
              style={{
                flex: 1,
                border: '1px solid #CBD5E1',
                borderRadius: '10px',
                padding: '0.52rem 0.72rem',
                fontSize: '0.84rem',
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={sending || (!inputText.trim() && pendingAttachments.length === 0)}
              aria-label="Send message"
              style={{
                background: '#5B2C48',
                color: '#FFFFFF',
                border: 'none',
                width: '38px',
                height: '36px',
                borderRadius: '10px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                opacity: sending || (!inputText.trim() && pendingAttachments.length === 0) ? 0.55 : 1,
              }}
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
