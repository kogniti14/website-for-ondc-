import { getProductionApiUrl } from './apiConfig';
import { B2BOrder, B2COrder } from '../types';

export interface ShipmozoWarehouse {
  id: number;
  default?: string;
  address_title?: string;
  name: string;
  email?: string;
  phone?: string;
  address_line_one?: string;
  pincode: string;
  city: string;
  state: string;
  status?: string;
}

export interface ShipmozoSettings {
  enabled: boolean;
  autoPushOnConfirm: boolean;
  autoAssignCourierOnShip: boolean;
  warehouseId: number;
  warehouseLabel: string;
  pickupPincode: string;
  defaultWeightGrams: number;
  defaultLengthCm: number;
  defaultWidthCm: number;
  defaultHeightCm: number;
  typeOfPackage: 'SPS' | 'MPS';
  preferredCourierId: string;
  updatedAt?: string;
}

export interface ShipmozoShipmentRecord {
  orderId: string;
  orderNumber: string;
  orderType: string;
  consigneeName: string;
  deliveryPincode: string;
  city?: string;
  state?: string;
  paymentType?: string;
  orderAmount?: number;
  weightGrams?: number;
  warehouseId?: number;
  shipmozoOrderId: string;
  awbNumber: string;
  courierPartner: string;
  shipmozoStatus: string;
  lastError?: string;
  pushedAt?: string;
  updatedAt?: string;
}

export interface ShipmozoScanEvent {
  date: string;
  location: string;
  status: string;
  activity: string;
}

export interface ShipmozoTrackResult {
  success: boolean;
  orderId?: string;
  shipmozoOrderId?: string;
  awbNumber?: string;
  courierPartner?: string;
  currentStatus?: string;
  expectedDeliveryDate?: string;
  scans?: ShipmozoScanEvent[];
  trackedAt?: string;
  error?: string;
}

export interface ShipmozoRateQuote {
  id: number;
  name: string;
  image?: string;
  estimated_delivery?: string;
  shipping_charges?: number;
  gst?: number;
  total_charges: number;
  minimum_chargeable_weight?: string;
}

class ShipmozoService {
  private baseUrl() {
    return getProductionApiUrl('/api/shipmozo.php');
  }

  async getPublicConfig(): Promise<{
    configured: boolean;
    enabled: boolean;
    autoPushOnConfirm: boolean;
    publicKeyMasked: string;
    warehouseId: number;
    warehouseLabel: string;
  } | null> {
    try {
      const res = await fetch(`${this.baseUrl()}?action=config&_t=${Date.now()}`);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async getAdminSettings(): Promise<{
    success: boolean;
    configured: boolean;
    publicKeyMasked: string;
    privateKeyMasked: string;
    settings: ShipmozoSettings;
    warehouses: ShipmozoWarehouse[];
    shipments: ShipmozoShipmentRecord[];
  } | null> {
    try {
      const res = await fetch(`${this.baseUrl()}?action=settings&admin_role=super_admin&_t=${Date.now()}`, {
        headers: { 'X-Admin-Role': 'super_admin' },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async saveAdminSettings(payload: {
    publicKey?: string;
    privateKey?: string;
    settings: Partial<ShipmozoSettings>;
  }): Promise<{
    success: boolean;
    verified?: boolean;
    message?: string;
    error?: string;
    publicKeyMasked?: string;
    privateKeyMasked?: string;
    warehouses?: ShipmozoWarehouse[];
    settings?: ShipmozoSettings;
  }> {
    try {
      const res = await fetch(`${this.baseUrl()}?action=save_settings&admin_role=super_admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Role': 'super_admin' },
        body: JSON.stringify(payload),
      });
      return await res.json();
    } catch (e: any) {
      return { success: false, error: e?.message || 'Network error' };
    }
  }

  async testConnection(): Promise<{ success: boolean; message?: string; error?: string; warehouses?: ShipmozoWarehouse[] }> {
    try {
      const res = await fetch(`${this.baseUrl()}?action=test&admin_role=super_admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Role': 'super_admin' },
        body: JSON.stringify({}),
      });
      return await res.json();
    } catch (e: any) {
      return { success: false, error: e?.message || 'Connection test failed' };
    }
  }

  async calculateRates(params: {
    pickupPincode?: string;
    deliveryPincode: string;
    paymentType?: 'PREPAID' | 'COD';
    weightGrams?: number;
    orderAmount?: number;
  }): Promise<{ success: boolean; rates?: ShipmozoRateQuote[]; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl()}?action=rates&admin_role=super_admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Role': 'super_admin' },
        body: JSON.stringify(params),
      });
      return await res.json();
    } catch (e: any) {
      return { success: false, error: e?.message || 'Rate calculation failed' };
    }
  }

  async pushOrder(
    order: Partial<B2COrder> | Partial<B2BOrder> | Record<string, any>,
    options?: { orderType?: 'b2c' | 'b2b' | 'ondc'; assignCourier?: boolean; courierId?: string }
  ): Promise<{ success: boolean; alreadyPushed?: boolean; skipped?: boolean; shipment?: ShipmozoShipmentRecord; error?: string }> {
    try {
      const payload = {
        ...order,
        orderType: options?.orderType || (order as any)?.orderType || ((order as any)?.businessId ? 'b2b' : 'b2c'),
        assignCourier: Boolean(options?.assignCourier),
        courierId: options?.courierId || '',
      };
      const res = await fetch(`${this.baseUrl()}?action=push_order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return await res.json();
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to push order to Shipmozo' };
    }
  }

  async assignCourier(params: {
    shipmozoOrderId?: string;
    orderNumber?: string;
    orderId?: string;
    courierId?: string;
    order?: any;
  }): Promise<{ success: boolean; shipment?: ShipmozoShipmentRecord; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl()}?action=assign_courier&admin_role=super_admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Role': 'super_admin' },
        body: JSON.stringify(params),
      });
      return await res.json();
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to assign courier via Shipmozo' };
    }
  }

  async trackOrder(orderIdOrNumber: string, awb?: string): Promise<ShipmozoTrackResult> {
    try {
      const qs = new URLSearchParams({ action: 'track', _t: String(Date.now()) });
      if (orderIdOrNumber) qs.set('orderId', orderIdOrNumber);
      if (awb) qs.set('awb', awb);
      const res = await fetch(`${this.baseUrl()}?${qs.toString()}`);
      return await res.json();
    } catch (e: any) {
      return { success: false, error: e?.message || 'Unable to query Shipmozo tracking right now' };
    }
  }

  async cancelOrder(orderIdOrShipmozoId: string): Promise<{ success: boolean; skipped?: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl()}?action=cancel_order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: orderIdOrShipmozoId }),
      });
      return await res.json();
    } catch (e: any) {
      return { success: false, error: e?.message || 'Cancellation sync failed' };
    }
  }
}

export const shipmozoService = new ShipmozoService();
