/**
 * KOGNITI MINDS PRIVATE LIMITED - Order Alerts Service (Email + Automated WhatsApp)
 * Dispatches real-time notifications on B2C, B2B, E-Book, and ONDC orders
 * via /api/order-alerts.php and manages Admin alert settings & delivery logs.
 */

import { OrderAlertLog, OrderAlertSettings } from '../types';
import { getAdminAuthHeaders, getProductionApiUrl } from './apiConfig';

export interface NotifyOrderPayload {
  orderId: string;
  orderNumber: string;
  orderType: 'b2c' | 'b2b' | 'ebook' | 'ondc';
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  totalAmount: number;
  itemsSummary: string;
  paymentId?: string;
  invoiceNumber?: string;
  shippingCity?: string;
}

class OrderAlertService {
  async notifyOrderPlaced(payload: NotifyOrderPayload): Promise<{ success: boolean; log?: OrderAlertLog }> {
    try {
      const url = `${getProductionApiUrl('/api/order-alerts.php')}?action=notify`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, action: 'notify' }),
      });
      const data = await res.json();
      return { success: Boolean(data?.success), log: data?.log };
    } catch {
      return { success: false };
    }
  }

  async fetchAdminSettingsAndLogs(): Promise<{
    settings: OrderAlertSettings;
    logs: OrderAlertLog[];
    resendConfigured: boolean;
  } | null> {
    try {
      const url = `${getProductionApiUrl('/api/order-alerts.php')}?action=settings&admin_role=super_admin&_t=${Date.now()}`;
      const res = await fetch(url, { headers: getAdminAuthHeaders() });
      const data = await res.json();
      if (res.ok && data?.success) {
        return {
          settings: data.settings,
          logs: Array.isArray(data.logs) ? data.logs : [],
          resendConfigured: Boolean(data.resendConfigured),
        };
      }
    } catch {}
    return null;
  }

  async saveSettings(settings: OrderAlertSettings): Promise<{ success: boolean; settings?: OrderAlertSettings; error?: string }> {
    try {
      const url = `${getProductionApiUrl('/api/order-alerts.php')}?action=save_settings&admin_role=super_admin`;
      const res = await fetch(url, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ action: 'save_settings', settings }),
      });
      const data = await res.json();
      if (res.ok && data?.success) return { success: true, settings: data.settings };
      return { success: false, error: data?.error || 'Failed to save alert settings' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  async sendTestAlert(): Promise<{ success: boolean; log?: OrderAlertLog; error?: string }> {
    try {
      const url = `${getProductionApiUrl('/api/order-alerts.php')}?action=test&admin_role=super_admin`;
      const res = await fetch(url, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ action: 'test' }),
      });
      const data = await res.json();
      return { success: Boolean(data?.success), log: data?.log, error: data?.error };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to send test alert' };
    }
  }
}

export const orderAlertService = new OrderAlertService();
