import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  Cpu,
  Globe,
  Radio,
  HelpCircle,
  Square,
  MessageSquare,
} from 'lucide-react';
import {
  AiConversation,
  AiLanguage,
  AiMessage,
  AiRichCard,
  AiSupportSettings,
  SupportTicketAttachment,
} from '../../types';
import { aiSupportService, AiCustomerContext } from '../../services/aiSupportService';
import { useAuth } from '../../context/AuthContext';
import { parseAiVoiceCommand, VOICE_COMMAND_EXAMPLES } from '../../utils/aiVoiceCommands';
import { navigateTo } from '../../utils/urlRouting';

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

const CARD_BADGE_COLORS: Record<string, { bg: string; color: string }> = {
  emerald: { bg: '#DCFCE7', color: '#15803D' },
  amber: { bg: '#FEF3C7', color: '#B45309' },
  rose: { bg: '#FEE2E2', color: '#B91C1C' },
  indigo: { bg: '#E0F2FE', color: '#0369A1' },
  slate: { bg: '#F1F5F9', color: '#475569' },
};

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
  const [preferredLanguage, setPreferredLanguage] = useState<AiLanguage>('auto');
  const [pendingAttachments, setPendingAttachments] = useState<SupportTicketAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionToast, setActionToast] = useState('');

  // 3-Mode Experience + Voice & Diagnostic Trace controls
  const [supportMode, setSupportMode] = useState<'text' | 'voice' | 'human'>('text');
  const [listening, setListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceSpeakEnabled, setVoiceSpeakEnabled] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [handsFreeMode, setHandsFreeMode] = useState(false);
  const [showVoiceGuide, setShowVoiceGuide] = useState(false);
  const [voiceCommandBanner, setVoiceCommandBanner] = useState('');
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});
  const recognitionRef = useRef<any>(null);
  const userMutedVoiceRef = useRef(false);
  const handsFreeRef = useRef(false);
  const voiceSpeakRef = useRef(false);
  const isOpenRef = useRef(false);
  const voiceActionsRef = useRef<{
    preferredLanguage: AiLanguage;
    handleSendMessage: (overrideText?: string) => void;
    startVoiceListening: (activateVoiceReply?: boolean) => void;
    handleVoiceTranscript: (transcript: string) => void;
  }>({
    preferredLanguage: 'auto',
    handleSendMessage: () => {},
    startVoiceListening: () => {},
    handleVoiceTranscript: () => {},
  });

  // Satisfaction & Follow-up states
  const [awaitingFollowupText, setAwaitingFollowupText] = useState(false);
  const [showRatingForm, setShowRatingForm] = useState(false);
  const [ratingVal, setRatingVal] = useState(5);
  const [feedbackNote, setFeedbackNote] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    handsFreeRef.current = handsFreeMode;
  }, [handsFreeMode]);

  useEffect(() => {
    voiceSpeakRef.current = voiceSpeakEnabled;
  }, [voiceSpeakEnabled]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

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

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail || {};
      setIsOpen(true);
      if (detail.initialMessage) {
        voiceActionsRef.current.handleSendMessage(String(detail.initialMessage));
      } else if (detail.startVoice) {
        setTimeout(() => {
          voiceActionsRef.current.startVoiceListening(true);
        }, 140);
      }
    };
    window.addEventListener('km:open-ai-support', handler);
    return () => window.removeEventListener('km:open-ai-support', handler);
  }, []);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort?.();
      } catch {}
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    };
  }, []);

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
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [isOpen, conversation?.messages.length, sending, showRatingForm]);

  // Auto-close conversation after 10 minutes of no client response
  useEffect(() => {
    const CLIENT_INACTIVITY_MS = 10 * 60 * 1000;
    if (!conversation?.conversationId) return;
    if (['closed', 'ai_resolved'].includes(conversation.resolutionState)) return;
    if (!conversation.messages || conversation.messages.length <= 1) return;

    const lastMsg = conversation.messages[conversation.messages.length - 1];
    const lastTs = new Date(lastMsg?.timestamp || conversation.updatedAt || Date.now()).getTime();
    const elapsed = Date.now() - lastTs;

    const triggerAutoClose = async () => {
      const closed = await aiSupportService.closeInactiveConversation(conversation.conversationId);
      if (closed) {
        setConversation(closed);
        aiSupportService.clearActiveConversation();
        setAwaitingFollowupText(false);
        setShowRatingForm(false);
      }
    };

    if (elapsed >= CLIENT_INACTIVITY_MS) {
      triggerAutoClose();
      return;
    }

    const timer = setTimeout(triggerAutoClose, CLIENT_INACTIVITY_MS - elapsed);
    return () => clearTimeout(timer);
  }, [conversation?.conversationId, conversation?.resolutionState, conversation?.messages?.length, conversation?.updatedAt]);

  const stopVoiceListening = useCallback(() => {
    try {
      recognitionRef.current?.stop?.();
    } catch {}
    recognitionRef.current = null;
    setListening(false);
    setInterimTranscript('');
  }, []);

  const stopVoiceSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setIsSpeaking(false);
  }, []);

  const speakText = useCallback(
    (
      txt: string,
      lang: AiLanguage = 'en',
      options?: { force?: boolean; onFinished?: () => void }
    ) => {
      const shouldSpeak = options?.force || voiceSpeakRef.current;
      if (!shouldSpeak || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        options?.onFinished?.();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const plain = String(txt || '')
          .replace(/\*\*|`/g, '')
          .replace(/https?:\/\/\S+/g, '')
          .slice(0, 480)
          .trim();
        if (!plain) {
          options?.onFinished?.();
          return;
        }
        const utter = new SpeechSynthesisUtterance(plain);
        utter.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
        utter.rate = 1.02;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => {
          setIsSpeaking(false);
          options?.onFinished?.();
        };
        utter.onerror = () => {
          setIsSpeaking(false);
          options?.onFinished?.();
        };
        setIsSpeaking(true);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
        options?.onFinished?.();
      }
    },
    []
  );

  const startVoiceListening = useCallback((activateVoiceReply = true) => {
    if (typeof window === 'undefined') return;
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('Voice commands are not supported in this browser. Please use Chrome, Edge, or Safari.');
      return;
    }

    stopVoiceSpeaking();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {}
      recognitionRef.current = null;
    }

    if (activateVoiceReply && !userMutedVoiceRef.current) {
      setVoiceSpeakEnabled(true);
      voiceSpeakRef.current = true;
    }

    setErrorMsg('');
    setVoiceCommandBanner('');
    setInterimTranscript('');

    const rec = new SpeechRec();
    rec.lang = voiceActionsRef.current.preferredLanguage === 'hi' ? 'hi-IN' : 'en-IN';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let handledFinal = false;

    rec.onresult = (ev: any) => {
      let interim = '';
      let finalText = '';
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
        const piece = ev.results[i]?.[0]?.transcript || '';
        if (ev.results[i]?.isFinal) {
          finalText += `${piece} `;
        } else {
          interim += piece;
        }
      }

      const trimmedInterim = interim.trim();
      if (trimmedInterim) {
        setInterimTranscript(trimmedInterim);
      }

      const cleanFinal = finalText.trim();
      if (cleanFinal && !handledFinal) {
        handledFinal = true;
        setListening(false);
        setInterimTranscript('');
        recognitionRef.current = null;
        voiceActionsRef.current.handleVoiceTranscript(cleanFinal);
      }
    };

    rec.onerror = (ev: any) => {
      setListening(false);
      setInterimTranscript('');
      recognitionRef.current = null;
      const errCode = ev?.error || '';
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        setHandsFreeMode(false);
        handsFreeRef.current = false;
        setErrorMsg('Microphone permission denied. Please allow microphone access to use voice commands.');
      } else if (errCode === 'no-speech') {
        if (handsFreeRef.current) {
          setHandsFreeMode(false);
          handsFreeRef.current = false;
          setVoiceCommandBanner('No speech heard — tap Mic to continue voice mode.');
        } else {
          setVoiceCommandBanner('No speech heard. Tap the Mic button and speak clearly.');
        }
      } else if (errCode && errCode !== 'aborted') {
        setErrorMsg(`Voice input stopped (${errCode}). Tap Mic to try again.`);
      }
    };

    rec.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      setErrorMsg('Could not start microphone. Please try again.');
    }
  }, [stopVoiceSpeaking]);

  const toggleVoiceInput = () => {
    if (listening) {
      setHandsFreeMode(false);
      handsFreeRef.current = false;
      stopVoiceListening();
      return;
    }
    startVoiceListening(true);
  };

  const handleLoadHistory = async (forceOpen?: boolean) => {
    const list = await aiSupportService.listMyConversations(customerCtx);
    setPastConversations(list);
    setShowHistory((prev) => (typeof forceOpen === 'boolean' ? forceOpen : !prev));
  };

  const handleCloseWidget = () => {
    setHandsFreeMode(false);
    handsFreeRef.current = false;
    stopVoiceListening();
    stopVoiceSpeaking();
    setIsOpen(false);
  };

  const handleStartNewChat = () => {
    aiSupportService.clearActiveConversation();
    setConversation(null);
    setAwaitingFollowupText(false);
    setShowRatingForm(false);
    setRatingSubmitted(false);
    setShowHistory(false);
    setErrorMsg('');
    setActionToast('');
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
    setActionToast('');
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
      conversationId: conversation?.resolutionState === 'closed' ? '' : (conversation?.conversationId || ''),
      preferredLanguage,
    });
    setSending(false);
    if (res.success && res.conversation) {
      setConversation(res.conversation);
      if (res.humanOnline !== undefined) setHumanOnline(res.humanOnline);
      if (res.reply?.content) {
        speakText(res.reply.content, res.reply.detectedLanguage || 'en', {
          onFinished: () => {
            if (handsFreeRef.current && isOpenRef.current) {
              setTimeout(() => {
                if (handsFreeRef.current && isOpenRef.current) {
                  startVoiceListening(true);
                }
              }, 420);
            }
          },
        });
      }
    } else {
      setErrorMsg(res.error || 'Could not send message. Please try again.');
    }
  };

  const handleCardAction = async (act: NonNullable<AiRichCard['actions']>[number]) => {
    if (act.kind === 'track_ticket' && act.target && onTrackTicket) {
      setIsOpen(false);
      onTrackTicket(act.target);
      return;
    }
    if (act.kind === 'navigate' && act.target) {
      setIsOpen(false);
      window.history.pushState(null, '', act.target);
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }
    if (act.kind === 'send_prompt' && act.target) {
      handleSendMessage(act.target);
      return;
    }
    if (act.kind === 'execute_action' && act.target) {
      setActionToast('Executing verified account action...');
      const res = await aiSupportService.executeSelfServiceAction({
        selfServiceAction: act.target,
        conversationId: conversation?.conversationId,
        customer: customerCtx,
        orderId: act.payload?.orderId,
      });
      setActionToast(res.success ? (res.message || 'Done!') : (res.error || 'Action failed.'));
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

  const isHumanConnected =
    Boolean(conversation?.linkedTicketNumber) &&
    ['escalated', 'human_active', 'assigned', 'in_progress', 'waiting_for_customer'].includes(
      conversation?.resolutionState || ''
    );

  const switchSupportMode = (mode: 'text' | 'voice' | 'human') => {
    setSupportMode(mode);
    if (mode === 'text') {
      setHandsFreeMode(false);
      handsFreeRef.current = false;
      stopVoiceListening();
    } else if (mode === 'voice') {
      userMutedVoiceRef.current = false;
      setVoiceSpeakEnabled(true);
      voiceSpeakRef.current = true;
      startVoiceListening(true);
    } else if (mode === 'human') {
      setHandsFreeMode(false);
      handsFreeRef.current = false;
      stopVoiceListening();
    }
  };

  const handleVoiceTranscript = (rawTranscript: string) => {
    const transcript = String(rawTranscript || '').trim();
    if (!transcript) return;

    const resumeHandsFree = () => {
      if (handsFreeRef.current && isOpenRef.current) {
        setTimeout(() => {
          if (handsFreeRef.current && isOpenRef.current) {
            startVoiceListening(true);
          }
        }, 420);
      }
    };

    const cmd = parseAiVoiceCommand(transcript, { hasConfirmationBar: showConfirmationBar });
    if (!cmd) {
      setVoiceCommandBanner(`Voice Query: "${transcript}"`);
      handleSendMessage(transcript);
      return;
    }

    setVoiceCommandBanner(`Voice Command: "${transcript}"`);
    switch (cmd.type) {
      case 'new_chat':
        handleStartNewChat();
        speakText(cmd.spokenFeedback, 'en', { onFinished: resumeHandsFree });
        break;
      case 'close_widget':
        handleCloseWidget();
        break;
      case 'open_history':
        handleLoadHistory(true);
        speakText(cmd.spokenFeedback, 'en', { onFinished: resumeHandsFree });
        break;
      case 'close_history':
        setShowHistory(false);
        speakText(cmd.spokenFeedback, 'en', { onFinished: resumeHandsFree });
        break;
      case 'voice_help':
        setShowVoiceGuide(true);
        speakText(cmd.spokenFeedback, 'en', {
          force: !userMutedVoiceRef.current,
          onFinished: resumeHandsFree,
        });
        break;
      case 'mute_voice':
        userMutedVoiceRef.current = true;
        setVoiceSpeakEnabled(false);
        voiceSpeakRef.current = false;
        stopVoiceSpeaking();
        setVoiceCommandBanner('Voice replies muted.');
        break;
      case 'unmute_voice':
        userMutedVoiceRef.current = false;
        setVoiceSpeakEnabled(true);
        voiceSpeakRef.current = true;
        speakText(cmd.spokenFeedback, 'en', { force: true, onFinished: resumeHandsFree });
        break;
      case 'repeat_reply': {
        userMutedVoiceRef.current = false;
        setVoiceSpeakEnabled(true);
        voiceSpeakRef.current = true;
        const lastAi = [...displayedMessages]
          .reverse()
          .find((m) => m.role === 'assistant' || m.role === 'human_agent');
        speakText(lastAi?.content || DEFAULT_WELCOME, lastAi?.detectedLanguage || 'en', {
          force: true,
          onFinished: resumeHandsFree,
        });
        break;
      }
      case 'hands_free_on':
        userMutedVoiceRef.current = false;
        setVoiceSpeakEnabled(true);
        voiceSpeakRef.current = true;
        setHandsFreeMode(true);
        handsFreeRef.current = true;
        speakText(cmd.spokenFeedback, 'en', {
          force: true,
          onFinished: () => {
            if (handsFreeRef.current && isOpenRef.current) {
              setTimeout(() => {
                if (handsFreeRef.current && isOpenRef.current) startVoiceListening(true);
              }, 350);
            }
          },
        });
        break;
      case 'hands_free_off':
        setHandsFreeMode(false);
        handsFreeRef.current = false;
        stopVoiceListening();
        speakText(cmd.spokenFeedback, 'en', { force: !userMutedVoiceRef.current });
        break;
      case 'set_language':
        setPreferredLanguage(cmd.language);
        speakText(cmd.spokenFeedback, cmd.language === 'auto' ? 'en' : cmd.language, {
          force: !userMutedVoiceRef.current,
          onFinished: resumeHandsFree,
        });
        break;
      case 'resolution_yes':
        if (conversation?.conversationId) {
          handleResolutionChoice('yes');
        }
        speakText(cmd.spokenFeedback, 'en', { onFinished: resumeHandsFree });
        break;
      case 'resolution_no':
        if (conversation?.conversationId) {
          handleResolutionChoice('no');
        }
        speakText(cmd.spokenFeedback, 'en', { onFinished: resumeHandsFree });
        break;
      case 'escalate_human':
        if (conversation?.conversationId) {
          handleResolutionChoice('escalate');
        } else {
          handleSendMessage('I would like to speak with a human support executive.');
        }
        speakText(cmd.spokenFeedback, 'en');
        break;
      case 'track_ticket':
        if (onTrackTicket) {
          speakText(cmd.spokenFeedback, 'en', { force: !userMutedVoiceRef.current });
          stopVoiceListening();
          setIsOpen(false);
          onTrackTicket(cmd.ticketNumber);
        } else {
          handleSendMessage(`Track ticket ${cmd.ticketNumber}`);
        }
        break;
      case 'navigate':
        speakText(cmd.spokenFeedback, 'en', { force: !userMutedVoiceRef.current });
        setHandsFreeMode(false);
        handsFreeRef.current = false;
        stopVoiceListening();
        setIsOpen(false);
        navigateTo(cmd.path);
        break;
    }
  };

  voiceActionsRef.current = {
    preferredLanguage,
    handleSendMessage,
    startVoiceListening,
    handleVoiceTranscript,
  };

  return (
    <>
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

      {isOpen && (
        <div
          role="dialog"
          aria-label="KOGNITI AI Support Assistant"
          style={{
            position: 'fixed',
            bottom: '16px',
            right: '16px',
            width: 'min(440px, calc(100vw - 24px))',
            height: 'min(680px, calc(100vh - 30px))',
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
              padding: '0.8rem 0.95rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '12px',
                  background: 'rgba(255,255,255,0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Sparkles size={18} color="#FDE68A" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span>{config?.assistantName || 'KOGNITI AI Support'}</span>
                  <span style={{ fontSize: '0.6rem', background: 'rgba(52, 211, 153, 0.22)', color: '#A7F3D0', padding: '0.1rem 0.38rem', borderRadius: '999px' }}>
                    AUTONOMOUS AI
                  </span>
                </div>
                <div style={{ fontSize: '0.68rem', color: '#E2E8F0', display: 'flex', alignItems: 'center', gap: '0.32rem' }}>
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
                      ? 'EN • हिंदी • Hinglish | Live DB Connected'
                      : 'AI 24×7 • Offline Ticket Queue Active'}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem' }}>
              <button
                type="button"
                title={handsFreeMode ? 'Disable Hands-Free Voice Loop' : 'Enable Hands-Free Voice Mode'}
                aria-label="Toggle Hands-Free Voice Mode"
                onClick={() => {
                  const next = !handsFreeMode;
                  setHandsFreeMode(next);
                  handsFreeRef.current = next;
                  if (next) {
                    userMutedVoiceRef.current = false;
                    setVoiceSpeakEnabled(true);
                    voiceSpeakRef.current = true;
                    startVoiceListening(true);
                  } else {
                    stopVoiceListening();
                  }
                }}
                style={{
                  background: handsFreeMode ? '#059669' : 'rgba(255,255,255,0.12)',
                  border: 'none',
                  color: '#fff',
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Radio size={14} />
              </button>
              <button
                type="button"
                title={voiceSpeakEnabled ? 'Mute Voice Playback' : 'Read Replies Aloud'}
                onClick={() => {
                  const next = !voiceSpeakEnabled;
                  userMutedVoiceRef.current = !next;
                  setVoiceSpeakEnabled(next);
                  voiceSpeakRef.current = next;
                  if (!next) {
                    stopVoiceSpeaking();
                  }
                }}
                style={{
                  background: voiceSpeakEnabled ? 'rgba(52,211,153,0.28)' : 'rgba(255,255,255,0.12)',
                  border: 'none',
                  color: '#fff',
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {voiceSpeakEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              </button>
              <button
                type="button"
                title="Voice Commands Guide"
                onClick={() => setShowVoiceGuide((prev) => !prev)}
                style={{
                  background: showVoiceGuide ? 'rgba(253,230,138,0.28)' : 'rgba(255,255,255,0.12)',
                  border: 'none',
                  color: '#fff',
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <HelpCircle size={14} />
              </button>
              <button
                type="button"
                title="Conversation History"
                onClick={() => handleLoadHistory()}
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  border: 'none',
                  color: '#fff',
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <History size={14} />
              </button>
              <button
                type="button"
                title="New Conversation"
                onClick={handleStartNewChat}
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  border: 'none',
                  color: '#fff',
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Plus size={14} />
              </button>
              <button
                type="button"
                aria-label="Close KOGNITI AI Support"
                onClick={handleCloseWidget}
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  border: 'none',
                  color: '#fff',
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* 3-Mode Switcher: Text Mode | Voice Mode | Human Support Mode */}
          <div
            role="tablist"
            aria-label="Support Interaction Mode"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '0.32rem',
              padding: '0.42rem 0.7rem',
              background: '#FFFFFF',
              borderBottom: '1px solid #E2E8F0',
            }}
          >
            {(
              [
                { id: 'text', label: 'Text Mode', Icon: MessageSquare },
                { id: 'voice', label: listening ? 'Voice (Live)' : 'Voice Mode', Icon: Mic },
                {
                  id: 'human',
                  label: isHumanConnected ? 'Human Active' : 'Human Support',
                  Icon: Headphones,
                },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = supportMode === id || (id === 'human' && isHumanConnected && supportMode === 'human');
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={supportMode === id}
                  onClick={() => switchSupportMode(id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.32rem',
                    padding: '0.38rem 0.42rem',
                    borderRadius: '8px',
                    border: active ? '1.5px solid #5B2C48' : '1px solid #E2E8F0',
                    background: active ? '#FDF4F9' : '#F8FAFC',
                    color: active ? '#5B2C48' : '#475569',
                    fontSize: '0.7rem',
                    fontWeight: active ? 800 : 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Icon size={13} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Human Support Mode Context Banner */}
          {supportMode === 'human' && (
            <div
              style={{
                background: isHumanConnected ? '#ECFDF5' : '#FFFBEB',
                borderBottom: `1px solid ${isHumanConnected ? '#A7F3D0' : '#FDE68A'}`,
                padding: '0.6rem 0.8rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.4rem',
              }}
            >
              {isHumanConnected && conversation?.linkedTicketNumber ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#065F46', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <UserCheck size={14} /> Human Handover Active • #{conversation.linkedTicketNumber}
                    </span>
                    {onTrackTicket && (
                      <button
                        type="button"
                        onClick={() => onTrackTicket(conversation.linkedTicketNumber!)}
                        style={{
                          background: '#059669',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '0.24rem 0.55rem',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Track Ticket
                      </button>
                    )}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#047857', lineHeight: 1.4 }}>
                    Complete chat transcript, diagnostics &amp; context have been shared with <strong>{conversation.department || 'Support Team'}</strong>. Replies from the executive appear right here.
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#92400E', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Headphones size={14} /> {humanOnline ? 'Human Support Executives Available' : '24×7 Priority Escalation Queue'}
                    </span>
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => {
                        if (conversation?.conversationId) handleResolutionChoice('escalate');
                        else handleSendMessage('I would like to speak with a human support executive.');
                      }}
                      style={{
                        background: '#5B2C48',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '7px',
                        padding: '0.32rem 0.65rem',
                        fontSize: '0.71rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Connect to Executive Now
                    </button>
                  </div>
                  <div style={{ fontSize: '0.69rem', color: '#78350F', lineHeight: 1.4 }}>
                    Your full conversation history and troubleshooting details will be transferred automatically — you will not need to repeat anything.
                  </div>
                </>
              )}
            </div>
          )}

          {/* Language Selector + Security + Voice Strip */}
          <div
            style={{
              background: '#FDF4F9',
              borderBottom: '1px solid #F3E8EE',
              padding: '0.35rem 0.75rem',
              fontSize: '0.67rem',
              color: '#5B2C48',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.4rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.28rem', fontWeight: 600 }}>
                <ShieldCheck size={12} /> Never share OTP/passwords/CVV
              </span>
              <button
                type="button"
                onClick={() => setShowVoiceGuide((prev) => !prev)}
                style={{
                  border: 'none',
                  borderRadius: '999px',
                  padding: '0.1rem 0.45rem',
                  fontSize: '0.63rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: handsFreeMode ? '#DCFCE7' : 'rgba(91,44,72,0.1)',
                  color: handsFreeMode ? '#15803D' : '#5B2C48',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.22rem',
                }}
              >
                <Mic size={10} /> {handsFreeMode ? 'Hands-Free Active' : 'Voice Commands'}
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <Globe size={11} />
              {(
                [
                  ['auto', 'Auto'],
                  ['en', 'EN'],
                  ['hinglish', 'Hinglish'],
                  ['hi', 'हिंदी'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPreferredLanguage(id)}
                  style={{
                    border: 'none',
                    borderRadius: '999px',
                    padding: '0.1rem 0.42rem',
                    fontSize: '0.64rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: preferredLanguage === id ? '#5B2C48' : 'rgba(91,44,72,0.1)',
                    color: preferredLanguage === id ? '#fff' : '#5B2C48',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Voice Commands Guide Drawer */}
          {showVoiceGuide && (
            <div
              style={{
                background: '#F0FDF4',
                borderBottom: '1px solid #BBF7D0',
                padding: '0.65rem 0.8rem',
                maxHeight: '210px',
                overflowY: 'auto',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#065F46', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Mic size={13} /> Active Voice Commands (Tap Mic &amp; Speak or Click)
                </span>
                <button
                  type="button"
                  onClick={() => setShowVoiceGuide(false)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#065F46', fontSize: '0.75rem', fontWeight: 700 }}
                >
                  Hide
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {VOICE_COMMAND_EXAMPLES.map((group) => (
                  <div key={group.category}>
                    <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#047857', marginBottom: '0.2rem' }}>
                      {group.category}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem' }}>
                      {group.examples.map((ex) => {
                        const cleanPhrase = ex.replace(/"/g, '').split('/')[0].trim();
                        return (
                          <button
                            key={ex}
                            type="button"
                            onClick={() => {
                              setShowVoiceGuide(false);
                              handleVoiceTranscript(cleanPhrase);
                            }}
                            style={{
                              background: '#FFFFFF',
                              border: '1px solid #A7F3D0',
                              borderRadius: '999px',
                              padding: '0.18rem 0.5rem',
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              color: '#064E3B',
                              cursor: 'pointer',
                            }}
                          >
                            {ex}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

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
              padding: '0.85rem',
              background: '#F8FAFC',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
            }}
          >
            {displayedMessages.map((msg) => {
              const isUser = msg.role === 'user';
              const isHuman = msg.role === 'human_agent';
              const traceOpen = Boolean(expandedTraces[msg.id]);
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
                      gap: '0.3rem',
                    }}
                  >
                    {isHuman && <Headphones size={11} />}
                    <span>{msg.senderName || (isUser ? 'You' : isHuman ? 'Support Executive' : 'KOGNITI AI')}</span>
                    {!isUser && typeof msg.confidenceScore === 'number' && (
                      <span style={{ color: '#059669', fontSize: '0.62rem' }}>• {msg.confidenceScore}% verified</span>
                    )}
                  </div>

                  <div
                    style={{
                      maxWidth: '90%',
                      padding: '0.68rem 0.85rem',
                      borderRadius: isUser ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                      background: isUser ? '#5B2C48' : isHuman ? '#EFF6FF' : '#FFFFFF',
                      color: isUser ? '#FFFFFF' : '#1E293B',
                      border: isUser ? 'none' : isHuman ? '1px solid #93C5FD' : '1px solid #E2E8F0',
                      fontSize: '0.82rem',
                      lineHeight: 1.5,
                      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.05)',
                    }}
                  >
                    {formatMessageText(msg.content)}

                    {/* Rich Interactive Backend Cards */}
                    {Array.isArray(msg.richCards) && msg.richCards.length > 0 && (
                      <div style={{ marginTop: '0.55rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                        {msg.richCards.map((card, cIdx) => {
                          const bc = CARD_BADGE_COLORS[card.badgeColor || 'indigo'] || CARD_BADGE_COLORS.indigo;
                          return (
                            <div
                              key={cIdx}
                              style={{
                                borderRadius: '10px',
                                border: '1px solid #CBD5E1',
                                background: '#F8FAFC',
                                padding: '0.65rem',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.4rem', marginBottom: '0.35rem' }}>
                                <div>
                                  <div style={{ fontWeight: 800, fontSize: '0.8rem', color: '#0F172A' }}>{card.title}</div>
                                  {card.subtitle && <div style={{ fontSize: '0.7rem', color: '#64748B' }}>{card.subtitle}</div>}
                                </div>
                                {card.badge && (
                                  <span style={{ fontSize: '0.64rem', fontWeight: 800, padding: '0.14rem 0.48rem', borderRadius: '999px', background: bc.bg, color: bc.color, whiteSpace: 'nowrap' }}>
                                    {card.badge}
                                  </span>
                                )}
                              </div>
                              {card.fields && card.fields.length > 0 && (
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.3rem 0.5rem', fontSize: '0.72rem', marginBottom: card.actions?.length ? '0.45rem' : 0 }}>
                                  {card.fields.map((f, fIdx) => (
                                    <div key={fIdx}>
                                      <div style={{ color: '#64748B', fontSize: '0.64rem' }}>{f.label}</div>
                                      <div style={{ fontWeight: 700, color: '#0F172A' }}>{f.value}</div>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {card.actions && card.actions.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                  {card.actions.map((act, aIdx) => (
                                    <button
                                      key={aIdx}
                                      type="button"
                                      onClick={() => handleCardAction(act)}
                                      style={{
                                        background: '#5B2C48',
                                        color: '#fff',
                                        border: 'none',
                                        borderRadius: '6px',
                                        padding: '0.26rem 0.55rem',
                                        fontSize: '0.7rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.25rem',
                                      }}
                                    >
                                      <span>{act.label}</span>
                                      <ExternalLink size={10} />
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Attachments */}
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

                    {/* Collapsible Live Backend Diagnostic Trace */}
                    {Array.isArray(msg.actionsExecuted) && msg.actionsExecuted.length > 0 && (
                      <div style={{ marginTop: '0.45rem' }}>
                        <button
                          type="button"
                          onClick={() => setExpandedTraces((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                          style={{
                            background: '#F1F5F9',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '0.18rem 0.48rem',
                            fontSize: '0.67rem',
                            fontWeight: 700,
                            color: '#475569',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                          }}
                        >
                          <Cpu size={11} />
                          <span>{msg.actionsExecuted.length} live backend tool(s) verified</span>
                          {traceOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                        </button>
                        {traceOpen && (
                          <div style={{ marginTop: '0.3rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            {msg.actionsExecuted.map((act, idx) => (
                              <div
                                key={idx}
                                style={{
                                  fontSize: '0.69rem',
                                  padding: '0.2rem 0.45rem',
                                  borderRadius: '6px',
                                  background: act.status === 'verified' ? '#ECFDF5' : act.status === 'ticket_created' ? '#FEF3C7' : '#F1F5F9',
                                  color: act.status === 'verified' ? '#065F46' : act.status === 'ticket_created' ? '#92400E' : '#475569',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.28rem',
                                }}
                              >
                                <CheckCircle2 size={10} />
                                <span>{act.summary}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Auto-Generated Ticket Card */}
                    {msg.linkedTicketNumber && (
                      <div
                        style={{
                          marginTop: '0.5rem',
                          padding: '0.5rem 0.65rem',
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
                          <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#5B2C48' }}>SUPPORT TICKET</div>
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
                              padding: '0.28rem 0.55rem',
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

            {sending && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#64748B', fontSize: '0.78rem' }}>
                <Loader2 size={14} className="animate-spin" />
                <span>KOGNITI AI Support is running live backend diagnostics...</span>
              </div>
            )}

            {actionToast && (
              <div style={{ fontSize: '0.75rem', padding: '0.45rem 0.65rem', borderRadius: '8px', background: '#ECFDF5', color: '#065F46', border: '1px solid #A7F3D0', fontWeight: 600 }}>
                {actionToast}
              </div>
            )}

            {/* Quick Actions */}
            {(!conversation || displayedMessages.length <= 1) && !sending && (
              <div style={{ marginTop: '0.2rem' }}>
                {customerCtx.email && (
                  <div style={{ marginBottom: '0.55rem' }}>
                    <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#047857', marginBottom: '0.32rem' }}>
                      INSTANT AUTONOMOUS ACTIONS
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
                      {[
                        'Send my latest order summary email',
                        'Resend my GST invoice email',
                        'Send my E-Book library & download link',
                      ].map((cmdText) => (
                        <button
                          key={cmdText}
                          type="button"
                          onClick={() => handleSendMessage(cmdText)}
                          style={{
                            background: '#ECFDF5',
                            border: '1px solid #A7F3D0',
                            borderRadius: '999px',
                            padding: '0.26rem 0.58rem',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            color: '#065F46',
                            cursor: 'pointer',
                          }}
                        >
                          ⚡ {cmdText}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', marginBottom: '0.4rem' }}>
                  QUICK SUPPORT TOPICS (ENGLISH • हिंदी • HINGLISH)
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
                        padding: '0.28rem 0.62rem',
                        fontSize: '0.71rem',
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

            {/* Interactive Resolution Confirmation */}
            {showConfirmationBar && (
              <div
                style={{
                  background: '#FFFFFF',
                  border: '1.5px solid #5B2C48',
                  borderRadius: '12px',
                  padding: '0.72rem',
                }}
              >
                <div style={{ fontWeight: 800, fontSize: '0.8rem', color: '#0F172A', marginBottom: '0.5rem' }}>
                  Was your issue resolved successfully?
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.38rem' }}>
                  <button
                    type="button"
                    onClick={() => handleResolutionChoice('yes')}
                    style={{
                      background: '#059669',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '0.4rem 0.68rem',
                      fontSize: '0.74rem',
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
                      padding: '0.4rem 0.68rem',
                      fontSize: '0.74rem',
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
                      padding: '0.4rem 0.68rem',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.28rem',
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
                        padding: '0.26rem 0.62rem',
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {qr}
                    </button>
                  ))}
                </div>
              )}

            {/* Post-Resolution Feedback & Rating */}
            {showRatingForm && !ratingSubmitted && (
              <form
                onSubmit={handleSubmitRating}
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  borderRadius: '12px',
                  padding: '0.72rem',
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

          {/* Auto-Closed / Ready for New Chat Banner */}
          {conversation?.resolutionState === 'closed' && (
            <div
              style={{
                padding: '0.6rem 0.85rem',
                background: '#FDF4F9',
                borderTop: '1px solid #E9D5E1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
              }}
            >
              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#5B2C48' }}>
                Chat closed due to inactivity. Ready for a new chat!
              </span>
              <button
                type="button"
                onClick={handleStartNewChat}
                style={{
                  background: '#5B2C48',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '0.35rem 0.72rem',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.28rem',
                  whiteSpace: 'nowrap',
                }}
              >
                <Plus size={13} /> New Chat
              </button>
            </div>
          )}

          {/* Active Voice Listening / Speaking / Command Feedback Bar */}
          {(listening || isSpeaking || voiceCommandBanner) && (
            <div
              style={{
                padding: '0.45rem 0.8rem',
                background: listening ? '#FEF2F2' : isSpeaking ? '#ECFDF5' : '#F8FAFC',
                borderTop: `1px solid ${listening ? '#FECACA' : isSpeaking ? '#A7F3D0' : '#E2E8F0'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                fontSize: '0.73rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0, flex: 1 }}>
                {listening ? (
                  <>
                    <span
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        background: '#DC2626',
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ fontWeight: 700, color: '#991B1B', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {interimTranscript
                        ? `Listening: "${interimTranscript}"`
                        : `Listening (${preferredLanguage === 'hi' ? 'हिंदी' : 'EN / Hinglish'})... Speak a query or command`}
                    </span>
                  </>
                ) : isSpeaking ? (
                  <>
                    <Volume2 size={14} color="#059669" />
                    <span style={{ fontWeight: 700, color: '#065F46' }}>
                      Speaking reply{handsFreeMode ? ' (Hands-Free auto-listen next)' : ''}...
                    </span>
                  </>
                ) : (
                  <span style={{ fontWeight: 600, color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {voiceCommandBanner}
                  </span>
                )}
              </div>
              {listening && (
                <button
                  type="button"
                  onClick={() => {
                    setHandsFreeMode(false);
                    handsFreeRef.current = false;
                    stopVoiceListening();
                  }}
                  style={{
                    background: '#DC2626',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '0.18rem 0.5rem',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  Stop
                </button>
              )}
              {!listening && isSpeaking && (
                <button
                  type="button"
                  onClick={stopVoiceSpeaking}
                  style={{
                    background: '#059669',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '0.18rem 0.5rem',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.2rem',
                    flexShrink: 0,
                  }}
                >
                  <Square size={9} fill="#fff" /> Stop Audio
                </button>
              )}
            </div>
          )}

          {/* Dedicated Voice Mode Control Strip (preserves chat history across mode switches) */}
          {supportMode === 'voice' && (
            <div
              style={{
                padding: '0.52rem 0.78rem',
                background: '#F0FDF4',
                borderTop: '1px solid #BBF7D0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.4rem',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    if (listening) {
                      setHandsFreeMode(false);
                      handsFreeRef.current = false;
                      stopVoiceListening();
                    } else {
                      startVoiceListening(true);
                    }
                  }}
                  style={{
                    background: listening ? '#DC2626' : '#059669',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '0.32rem 0.62rem',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.28rem',
                  }}
                >
                  {listening ? <MicOff size={13} /> : <Mic size={13} />}
                  {listening ? 'Stop Voice Conversation' : 'Start Voice Conversation'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !voiceSpeakEnabled;
                    userMutedVoiceRef.current = !next;
                    setVoiceSpeakEnabled(next);
                    voiceSpeakRef.current = next;
                    if (!next) stopVoiceSpeaking();
                  }}
                  style={{
                    background: '#FFFFFF',
                    color: '#065F46',
                    border: '1px solid #A7F3D0',
                    borderRadius: '8px',
                    padding: '0.32rem 0.52rem',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                >
                  {voiceSpeakEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                  {voiceSpeakEnabled ? 'Audio On' : 'Muted'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => switchSupportMode('text')}
                style={{
                  background: 'transparent',
                  color: '#475569',
                  border: '1px solid #CBD5E1',
                  borderRadius: '7px',
                  padding: '0.26rem 0.48rem',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Switch to Text
              </button>
            </div>
          )}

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

          {/* Composer with Voice Input & Attachments */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            style={{
              padding: '0.6rem 0.7rem',
              background: '#FFFFFF',
              borderTop: '1px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              gap: '0.38rem',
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
                width: '34px',
                height: '36px',
                borderRadius: '10px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {uploading ? <Loader2 size={15} className="animate-spin" /> : <Paperclip size={15} />}
            </button>
            <button
              type="button"
              title={listening ? 'Stop Voice Command' : 'Voice Command (Speak Query or Command)'}
              aria-label={listening ? 'Stop Voice Command' : 'Start Voice Command'}
              onClick={toggleVoiceInput}
              disabled={sending}
              style={{
                background: listening ? '#FEE2E2' : handsFreeMode ? '#DCFCE7' : '#F1F5F9',
                border: `1px solid ${listening ? '#FCA5A5' : handsFreeMode ? '#86EFAC' : '#E2E8F0'}`,
                color: listening ? '#DC2626' : handsFreeMode ? '#15803D' : '#334155',
                width: '34px',
                height: '36px',
                borderRadius: '10px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {listening ? <MicOff size={15} /> : <Mic size={15} />}
            </button>
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                listening
                  ? interimTranscript || 'Listening... speak query or voice command'
                  : awaitingFollowupText
                  ? 'Explain what is still wrong...'
                  : 'Ask or tap Mic for Voice Command...'
              }
              style={{
                flex: 1,
                border: '1px solid #CBD5E1',
                borderRadius: '10px',
                padding: '0.5rem 0.68rem',
                fontSize: '0.82rem',
                outline: 'none',
                minWidth: 0,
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
                width: '36px',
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
              <Send size={15} />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
