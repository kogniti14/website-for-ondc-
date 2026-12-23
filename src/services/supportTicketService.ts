/**
 * KOGNITI MINDS PRIVATE LIMITED - Customer Support Ticket Service
 * Syncs support tickets with authoritative Hostinger PHP backend (/api/support-tickets.php),
 * triggers real-time transactional emails to both customer & support@kognitiminds.com,
 * and keeps the Admin Portal synchronized via dataSyncBus.
 */

import { SupportTicket, SupportTicketStatus } from '../types';
import { getAdminAuthHeaders, getProductionApiUrl } from './apiConfig';
import { dataSyncBus } from './dataSyncBus';

const LOCAL_CACHE_KEY = 'km_support_tickets_cache_v1';

class SupportTicketService {
  getCachedTickets(): SupportTicket[] {
    try {
      const raw = localStorage.getItem(LOCAL_CACHE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private setCachedTickets(tickets: SupportTicket[]): void {
    try {
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(tickets));
    } catch {}
    dataSyncBus.emit('support_tickets', tickets);
  }

  async createTicket(input: {
    customerId: string;
    customerName: string;
    customerEmail: string;
    customerPhone?: string;
    orderRef?: string;
    inquiryType: string;
    message: string;
  }): Promise<{
    success: boolean;
    ticket?: SupportTicket;
    emailNotificationStatus?: SupportTicket['emailNotificationStatus'];
    error?: string;
  }> {
    try {
      const url = getProductionApiUrl('/api/support-tickets.php');
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.ticket) {
        return { success: false, error: data?.error || 'Failed to submit support ticket.' };
      }

      const existing = this.getCachedTickets().filter(
        (t) => t.ticketNumber !== data.ticket.ticketNumber
      );
      this.setCachedTickets([data.ticket, ...existing]);

      return {
        success: true,
        ticket: data.ticket,
        emailNotificationStatus: data.emailNotificationStatus,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Network error while raising support ticket. Please try again.',
      };
    }
  }

  async trackTicket(ticketNumber: string): Promise<{
    success: boolean;
    ticket?: Partial<SupportTicket>;
    error?: string;
  }> {
    const clean = ticketNumber.trim().toUpperCase();
    if (!clean) {
      return { success: false, error: 'Please enter a valid Ticket Number.' };
    }
    try {
      const url = `${getProductionApiUrl('/api/support-tickets.php')}?action=track&ticketNumber=${encodeURIComponent(clean)}`;
      const res = await fetch(url, {
        headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.ticket) {
        return { success: false, error: data?.error || `Ticket ${clean} not found.` };
      }
      return { success: true, ticket: data.ticket };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unable to fetch ticket status.' };
    }
  }

  async listMyTickets(email: string, customerId: string): Promise<Partial<SupportTicket>[]> {
    const cleanEmail = email.trim();
    const cleanId = customerId.trim();
    if (!cleanEmail || !cleanId) return [];
    try {
      const url = `${getProductionApiUrl('/api/support-tickets.php')}?action=my_tickets&email=${encodeURIComponent(cleanEmail)}&customerId=${encodeURIComponent(cleanId)}&_t=${Date.now()}`;
      const res = await fetch(url, {
        headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      });
      const data = await res.json();
      if (res.ok && data?.success && Array.isArray(data.tickets)) {
        return data.tickets;
      }
    } catch {}
    return [];
  }

  async listTicketsForAdmin(): Promise<SupportTicket[]> {
    try {
      const url = `${getProductionApiUrl('/api/support-tickets.php')}?action=list&admin_role=super_admin&_t=${Date.now()}`;
      const res = await fetch(url, {
        headers: getAdminAuthHeaders(),
      });
      if (!res.ok) return this.getCachedTickets();
      const data = await res.json();
      if (data?.success && Array.isArray(data.tickets)) {
        this.setCachedTickets(data.tickets);
        return data.tickets;
      }
    } catch {}
    return this.getCachedTickets();
  }

  async updateTicket(payload: {
    ticketNumber: string;
    status: SupportTicketStatus;
    expectedResolutionDays?: number | null;
    expectedResolutionDate?: string;
    holdReason?: string;
    resolutionNote?: string;
    priority?: 'low' | 'normal' | 'high' | 'urgent' | 'critical';
    department?: string;
    assignedExecutiveId?: string;
    assignedExecutiveName?: string;
    assignedExecutiveEmail?: string;
    adminUpdatedBy?: string;
    notifyCustomer?: boolean;
  }): Promise<{
    success: boolean;
    ticket?: SupportTicket;
    customerUpdateEmailSent?: boolean;
    emailError?: string;
    error?: string;
  }> {
    try {
      const url = `${getProductionApiUrl('/api/support-tickets.php')}?action=update&admin_role=super_admin`;
      const res = await fetch(url, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ ...payload, action: 'update' }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.ticket) {
        return { success: false, error: data?.error || 'Failed to update support ticket.' };
      }

      const list = this.getCachedTickets();
      const idx = list.findIndex((t) => t.ticketNumber === data.ticket.ticketNumber || t.id === data.ticket.id);
      if (idx >= 0) {
        list[idx] = data.ticket;
      } else {
        list.unshift(data.ticket);
      }
      this.setCachedTickets([...list]);

      return {
        success: true,
        ticket: data.ticket,
        customerUpdateEmailSent: Boolean(data.customerUpdateEmailSent),
        emailError: data.emailError || '',
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error updating ticket.' };
    }
  }

  async replyToTicket(payload: {
    ticketNumber: string;
    message: string;
    senderName?: string;
    customerEmail?: string;
    customerId?: string;
    nextStatus?: SupportTicketStatus;
    notifyCustomer?: boolean;
    isAdmin?: boolean;
  }): Promise<{ success: boolean; ticket?: SupportTicket; error?: string }> {
    try {
      const isAdmin = Boolean(payload.isAdmin);
      const url = `${getProductionApiUrl('/api/support-tickets.php')}?action=reply${isAdmin ? '&admin_role=super_admin' : ''}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: isAdmin ? getAdminAuthHeaders() : { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, action: 'reply' }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.ticket) {
        return { success: false, error: data?.error || 'Failed to send reply.' };
      }
      if (isAdmin) {
        const list = this.getCachedTickets();
        const idx = list.findIndex((t) => t.ticketNumber === data.ticket.ticketNumber);
        if (idx >= 0) list[idx] = data.ticket;
        else list.unshift(data.ticket);
        this.setCachedTickets([...list]);
      }
      return { success: true, ticket: data.ticket };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error sending reply.' };
    }
  }

  async addInternalNote(payload: {
    ticketNumber: string;
    note: string;
    authorName?: string;
  }): Promise<{ success: boolean; ticket?: SupportTicket; error?: string }> {
    try {
      const url = `${getProductionApiUrl('/api/support-tickets.php')}?action=note&admin_role=super_admin`;
      const res = await fetch(url, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ ...payload, action: 'note' }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.ticket) {
        return { success: false, error: data?.error || 'Failed to add note.' };
      }
      const list = this.getCachedTickets();
      const idx = list.findIndex((t) => t.ticketNumber === data.ticket.ticketNumber);
      if (idx >= 0) {
        list[idx] = data.ticket;
        this.setCachedTickets([...list]);
      }
      return { success: true, ticket: data.ticket };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error adding note.' };
    }
  }

  async reopenTicket(payload: {
    ticketNumber: string;
    reason?: string;
    customerEmail?: string;
    customerId?: string;
    actorName?: string;
    isAdmin?: boolean;
  }): Promise<{ success: boolean; ticket?: SupportTicket; error?: string }> {
    try {
      const isAdmin = Boolean(payload.isAdmin);
      const url = `${getProductionApiUrl('/api/support-tickets.php')}?action=reopen${isAdmin ? '&admin_role=super_admin' : ''}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: isAdmin ? getAdminAuthHeaders() : { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, action: 'reopen' }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.ticket) {
        return { success: false, error: data?.error || 'Failed to reopen ticket.' };
      }
      return { success: true, ticket: data.ticket };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error reopening ticket.' };
    }
  }

  async deleteTicket(ticketNumberOrId: string): Promise<boolean> {
    try {
      const url = `${getProductionApiUrl('/api/support-tickets.php')}?action=delete&admin_role=super_admin`;
      const res = await fetch(url, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ action: 'delete', ticketNumber: ticketNumberOrId }),
      });
      const data = await res.json();
      if (data?.success) {
        const filtered = this.getCachedTickets().filter(
          (t) => t.ticketNumber !== ticketNumberOrId && t.id !== ticketNumberOrId
        );
        this.setCachedTickets(filtered);
        return true;
      }
    } catch {}
    return false;
  }
}

export const supportTicketService = new SupportTicketService();
