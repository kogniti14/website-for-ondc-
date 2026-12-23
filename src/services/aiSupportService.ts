/**
 * KOGNITI MINDS PRIVATE LIMITED - KOGNITI AI Support Client Service
 * Communicates with /api/ai-support.php (or Node mirror /api/ai-support.php)
 */

import {
  AiAnalyticsSummary,
  AiAuditLogEntry,
  AiConversation,
  AiKbSuggestion,
  AiKnowledgeDocument,
  AiMessage,
  AiSupportSettings,
  SupportTicket,
  SupportTicketAttachment,
} from '../types';
import { getAdminAuthHeaders, getProductionApiUrl } from './apiConfig';
import { dataSyncBus } from './dataSyncBus';

const SESSION_STORAGE_KEY = 'km_ai_support_session_v1';

export interface AiCustomerContext {
  id?: string;
  name?: string;
  email?: string;
  phone?: string;
  role?: 'b2c' | 'b2b' | 'erp' | 'guest';
}

class AiSupportService {
  getSessionState(): { conversationId: string; sessionToken: string } {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p?.sessionToken) {
          return {
            conversationId: p.conversationId || '',
            sessionToken: p.sessionToken,
          };
        }
      }
    } catch {}
    const freshToken =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    const next = { conversationId: '', sessionToken: freshToken };
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    return next;
  }

  saveSessionState(conversationId: string, sessionToken: string): void {
    try {
      localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ conversationId, sessionToken })
      );
    } catch {}
  }

  clearActiveConversation(): { conversationId: string; sessionToken: string } {
    const curr = this.getSessionState();
    const next = { conversationId: '', sessionToken: curr.sessionToken };
    this.saveSessionState('', curr.sessionToken);
    return next;
  }

  async getPublicConfig(): Promise<{
    settings: Partial<AiSupportSettings>;
    humanOnline: boolean;
  } | null> {
    try {
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=config&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (res.ok && data?.success) {
        return { settings: data.settings, humanOnline: Boolean(data.humanOnline) };
      }
    } catch {}
    return null;
  }

  async fetchConversation(
    conversationId: string,
    customer?: AiCustomerContext
  ): Promise<AiConversation | null> {
    if (!conversationId) return null;
    try {
      const { sessionToken } = this.getSessionState();
      const params = new URLSearchParams({
        action: 'conversation',
        conversationId,
        sessionToken,
        _t: String(Date.now()),
      });
      if (customer?.email) params.set('email', customer.email);
      if (customer?.id) params.set('customerId', customer.id);
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?${params.toString()}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (res.ok && data?.success && data.conversation) {
        return data.conversation;
      }
    } catch {}
    return null;
  }

  async listMyConversations(customer?: AiCustomerContext): Promise<AiConversation[]> {
    try {
      const { sessionToken } = this.getSessionState();
      const params = new URLSearchParams({
        action: 'my_conversations',
        sessionToken,
        _t: String(Date.now()),
      });
      if (customer?.email) params.set('email', customer.email);
      if (customer?.id) params.set('customerId', customer.id);
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?${params.toString()}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (res.ok && data?.success && Array.isArray(data.conversations)) {
        return data.conversations;
      }
    } catch {}
    return [];
  }

  async uploadAttachment(
    file: File,
    customerEmail?: string
  ): Promise<{ success: boolean; attachment?: SupportTicketAttachment; error?: string }> {
    try {
      if (file.size > 5 * 1024 * 1024) {
        return { success: false, error: 'File size exceeds 5 MB limit.' };
      }
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=upload`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'upload',
            fileName: file.name,
            fileType: file.type,
            base64,
            customerEmail: customerEmail || '',
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.attachment) {
        return { success: false, error: data?.error || 'Failed to upload file.' };
      }
      return { success: true, attachment: data.attachment };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Attachment upload failed.' };
    }
  }

  async sendMessage(input: {
    message: string;
    attachments?: SupportTicketAttachment[];
    customer?: AiCustomerContext;
    conversationId?: string;
    preferredLanguage?: 'auto' | 'en' | 'hi' | 'hinglish';
  }): Promise<{
    success: boolean;
    conversation?: AiConversation;
    reply?: AiMessage;
    ticket?: SupportTicket | null;
    humanOnline?: boolean;
    error?: string;
  }> {
    try {
      const state = this.getSessionState();
      const convId = input.conversationId !== undefined ? input.conversationId : state.conversationId;
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=chat`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'chat',
            conversationId: convId,
            sessionToken: state.sessionToken,
            message: input.message,
            attachments: input.attachments || [],
            customer: {
              ...(input.customer || {}),
              currentPath: typeof window !== 'undefined' ? window.location.pathname : '',
            },
            preferredLanguage: input.preferredLanguage || 'auto',
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.conversation) {
        return { success: false, error: data?.error || 'AI Support could not respond right now.' };
      }
      this.saveSessionState(data.conversation.conversationId, data.conversation.sessionToken || state.sessionToken);
      if (data.ticket) {
        dataSyncBus.emit('support_tickets', [data.ticket]);
      }
      return {
        success: true,
        conversation: data.conversation,
        reply: data.reply,
        ticket: data.ticket || null,
        humanOnline: Boolean(data.humanOnline),
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error connecting to KOGNITI AI Support.' };
    }
  }

  async confirmResolution(input: {
    conversationId: string;
    choice: 'yes' | 'no' | 'escalate';
    followUpMessage?: string;
    rating?: number;
    feedback?: string;
    customer?: AiCustomerContext;
  }): Promise<{
    success: boolean;
    conversation?: AiConversation;
    reply?: AiMessage;
    ticket?: SupportTicket | null;
    error?: string;
  }> {
    try {
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=confirm_resolution`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'confirm_resolution', ...input }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        return { success: false, error: data?.error || 'Confirmation failed.' };
      }
      if (data.ticket) {
        dataSyncBus.emit('support_tickets', [data.ticket]);
      }
      return {
        success: true,
        conversation: data.conversation,
        reply: data.reply,
        ticket: data.ticket || null,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error.' };
    }
  }

  async closeInactiveConversation(conversationId: string): Promise<AiConversation | null> {
    if (!conversationId) return null;
    try {
      const { sessionToken } = this.getSessionState();
      const res = await fetch(`${getProductionApiUrl('/api/ai-support.php')}?action=close_inactive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close_inactive', conversationId, sessionToken }),
      });
      const data = await res.json();
      if (res.ok && data?.success && data.conversation) {
        return data.conversation;
      }
    } catch {}
    return null;
  }

  async submitFeedback(input: {
    conversationId?: string;
    ticketNumber?: string;
    rating: number;
    satisfied: boolean;
    feedback?: string;
  }): Promise<{ success: boolean; autoReopened?: boolean; ticket?: SupportTicket; error?: string }> {
    try {
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=submit_feedback`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'submit_feedback', ...input }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        return { success: false, error: data?.error || 'Could not submit feedback.' };
      }
      return {
        success: true,
        autoReopened: Boolean(data.autoReopened),
        ticket: data.ticket,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error.' };
    }
  }

  async executeSelfServiceAction(payload: {
    selfServiceAction: string;
    conversationId?: string;
    customer?: AiCustomerContext;
    orderId?: string;
  }): Promise<{ success: boolean; emailSent?: boolean; message?: string; error?: string }> {
    try {
      const res = await fetch(`${getProductionApiUrl('/api/ai-support.php')}?action=execute_action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'execute_action', ...payload }),
      });
      const data = await res.json();
      return res.ok && data?.success ? data : { success: false, error: data?.error || 'Action failed' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  async syncCatalogAndPoliciesToKb(): Promise<{ success: boolean; syncedCount?: number; error?: string }> {
    try {
      const res = await fetch(`${getProductionApiUrl('/api/ai-support.php')}?action=sync_kb&admin_role=super_admin`, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ action: 'sync_kb' }),
      });
      const data = await res.json();
      return res.ok && data?.success ? data : { success: false, error: data?.error || 'Sync failed' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  async runAutonomousCycle(force = true): Promise<{
    success: boolean;
    summary?: {
      kbSynced: number;
      ticketsAutoAssigned: number;
      slaEscalated: number;
      chatsAutoClosed: number;
      kbAutoApproved: number;
      ranAt: string;
    };
    error?: string;
  }> {
    try {
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=run_autonomous&admin_role=super_admin`,
        {
          method: 'POST',
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({ action: 'run_autonomous', force }),
        }
      );
      const data = await res.json();
      return res.ok && data?.success
        ? { success: true, summary: data.summary }
        : { success: false, error: data?.error || 'Autonomous cycle failed' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  // ---------------- Admin Methods ----------------

  async getAdminAnalytics(range = '30d', from = '', to = ''): Promise<AiAnalyticsSummary | null> {
    try {
      const params = new URLSearchParams({ action: 'analytics', admin_role: 'super_admin', range, _t: String(Date.now()) });
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const res = await fetch(`${getProductionApiUrl('/api/ai-support.php')}?${params.toString()}`, {
        headers: getAdminAuthHeaders(),
      });
      const data = await res.json();
      return res.ok && data?.success ? data.analytics : null;
    } catch {
      return null;
    }
  }

  async getAdminSettings(): Promise<AiSupportSettings | null> {
    try {
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=config&admin_role=super_admin&_t=${Date.now()}`,
        { headers: getAdminAuthHeaders() }
      );
      const data = await res.json();
      return res.ok && data?.success ? data.settings : null;
    } catch {
      return null;
    }
  }

  async saveAdminSettings(payload: Partial<AiSupportSettings> & { geminiApiKey?: string; openaiApiKey?: string }): Promise<{ success: boolean; settings?: AiSupportSettings; error?: string }> {
    try {
      const res = await fetch(`${getProductionApiUrl('/api/ai-support.php')}?action=save_settings&admin_role=super_admin`, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ ...payload, action: 'save_settings' }),
      });
      const data = await res.json();
      return res.ok && data?.success ? { success: true, settings: data.settings } : { success: false, error: data?.error || 'Failed to save settings' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  async listConversationsForAdmin(): Promise<AiConversation[]> {
    try {
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=conversations&admin_role=super_admin&_t=${Date.now()}`,
        { headers: getAdminAuthHeaders() }
      );
      const data = await res.json();
      return res.ok && data?.success ? data.conversations : [];
    } catch {
      return [];
    }
  }

  async listKbDocuments(admin = true): Promise<AiKnowledgeDocument[]> {
    try {
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=kb${admin ? '&admin_role=super_admin' : ''}&_t=${Date.now()}`,
        { headers: admin ? getAdminAuthHeaders() : {} }
      );
      const data = await res.json();
      return res.ok && data?.success ? data.documents : [];
    } catch {
      return [];
    }
  }

  async saveKbDocument(doc: Partial<AiKnowledgeDocument>): Promise<{ success: boolean; document?: AiKnowledgeDocument; error?: string }> {
    try {
      const res = await fetch(`${getProductionApiUrl('/api/ai-support.php')}?action=kb_save&admin_role=super_admin`, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ ...doc, action: 'kb_save' }),
      });
      const data = await res.json();
      return res.ok && data?.success ? { success: true, document: data.document } : { success: false, error: data?.error || 'Failed to save KB article' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  async deleteKbDocument(id: string): Promise<boolean> {
    try {
      const res = await fetch(`${getProductionApiUrl('/api/ai-support.php')}?action=kb_delete&admin_role=super_admin`, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ action: 'kb_delete', id }),
      });
      const data = await res.json();
      return Boolean(res.ok && data?.success);
    } catch {
      return false;
    }
  }

  async listKbSuggestions(): Promise<AiKbSuggestion[]> {
    try {
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=suggestions&admin_role=super_admin&_t=${Date.now()}`,
        { headers: getAdminAuthHeaders() }
      );
      const data = await res.json();
      return res.ok && data?.success ? data.suggestions : [];
    } catch {
      return [];
    }
  }

  async reviewKbSuggestion(payload: {
    id: string;
    decision: 'approve' | 'reject';
    title?: string;
    content?: string;
    reviewedBy?: string;
  }): Promise<{ success: boolean; suggestion?: AiKbSuggestion; document?: AiKnowledgeDocument; error?: string }> {
    try {
      const res = await fetch(`${getProductionApiUrl('/api/ai-support.php')}?action=suggestion_review&admin_role=super_admin`, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ ...payload, action: 'suggestion_review' }),
      });
      const data = await res.json();
      return res.ok && data?.success
        ? { success: true, suggestion: data.suggestion, document: data.document }
        : { success: false, error: data?.error || 'Review failed' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  async listExecutives(): Promise<Array<{ id: string; name: string; email: string; role: string; department: string }>> {
    try {
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=executives&admin_role=super_admin&_t=${Date.now()}`,
        { headers: getAdminAuthHeaders() }
      );
      const data = await res.json();
      return res.ok && data?.success ? data.executives : [];
    } catch {
      return [];
    }
  }

  async listAuditLogs(): Promise<AiAuditLogEntry[]> {
    try {
      const res = await fetch(
        `${getProductionApiUrl('/api/ai-support.php')}?action=audit_logs&admin_role=super_admin&_t=${Date.now()}`,
        { headers: getAdminAuthHeaders() }
      );
      const data = await res.json();
      return res.ok && data?.success ? data.logs : [];
    } catch {
      return [];
    }
  }

  getAttachmentUrl(rawUrl: string, opts?: { conversationId?: string; ticketNumber?: string; customer?: AiCustomerContext; isAdmin?: boolean }): string {
    const base = rawUrl.startsWith('http') ? rawUrl : getProductionApiUrl(rawUrl);
    const sep = base.includes('?') ? '&' : '?';
    const params = new URLSearchParams();
    if (opts?.conversationId) params.set('conversationId', opts.conversationId);
    if (opts?.ticketNumber) params.set('ticketNumber', opts.ticketNumber);
    const { sessionToken } = this.getSessionState();
    if (sessionToken) params.set('sessionToken', sessionToken);
    if (opts?.customer?.email) params.set('email', opts.customer.email);
    if (opts?.customer?.id) params.set('customerId', opts.customer.id);
    if (opts?.isAdmin) params.set('admin_role', 'super_admin');
    return `${base}${sep}${params.toString()}`;
  }
}

export const aiSupportService = new AiSupportService();
