/**
 * KOGNITI MINDS PRIVATE LIMITED - Node.js Express Shipmozo Logistics Router
 * Mirrors public/api/shipmozo.php for local dev & automated E2E tests.
 */

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const STORAGE_DIR = path.join(ROOT_DIR, 'data', 'storage');
const SHIPMOZO_API_BASE = process.env.SHIPMOZO_API_BASE || 'https://shipping-api.com/app/api/v1';

export const shipmozoRouter = express.Router();

const ensureStorage = () => {
  if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
};

const readJsonFile = (name, isObj = false) => {
  try {
    const fp = path.join(STORAGE_DIR, `${name}.json`);
    if (!fs.existsSync(fp)) return isObj ? {} : [];
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    if (isObj) return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return isObj ? {} : [];
  }
};

const writeJsonFile = (name, data) => {
  ensureStorage();
  const fp = path.join(STORAGE_DIR, `${name}.json`);
  const tmp = `${fp}.tmp.${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, fp);
};

const maskKey = (k) => {
  const s = String(k || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '•'.repeat(s.length);
  return `${s.slice(0, 4)}${'•'.repeat(Math.max(4, s.length - 8))}${s.slice(-4)}`;
};

const resolveCreds = () => {
  let pub = process.env.SHIPMOZO_PUBLIC_KEY || '';
  let priv = process.env.SHIPMOZO_PRIVATE_KEY || '';
  if (!pub || !priv) {
    try {
      const vf = path.join(STORAGE_DIR, '.shipmozo_secrets.json');
      if (fs.existsSync(vf)) {
        const v = JSON.parse(fs.readFileSync(vf, 'utf8'));
        if (!pub && v.SHIPMOZO_PUBLIC_KEY) pub = String(v.SHIPMOZO_PUBLIC_KEY);
        if (!priv && v.SHIPMOZO_PRIVATE_KEY) priv = String(v.SHIPMOZO_PRIVATE_KEY);
      }
    } catch {}
  }
  return { publicKey: pub.trim(), privateKey: priv.trim() };
};

const getSettings = () => ({
  enabled: true,
  autoPushOnConfirm: true,
  autoAssignCourierOnShip: true,
  warehouseId: 80432,
  warehouseLabel: 'Kogniti Minds Private Limited (Greater Noida West - 201306)',
  pickupPincode: '201306',
  defaultWeightGrams: 1000,
  defaultLengthCm: 30,
  defaultWidthCm: 22,
  defaultHeightCm: 6,
  typeOfPackage: 'SPS',
  preferredCourierId: '',
  ...readJsonFile('shipmozo_settings', true),
});

const isAdminAuthorized = (req) => {
  const auth = String(req.headers.authorization || '').toLowerCase();
  const roleHdr = String(req.headers['x-admin-role'] || '').toLowerCase();
  const qRole = String(req.query.admin_role || req.query.role || '').toLowerCase();
  return (
    auth.includes('super_admin') ||
    auth.includes('admin') ||
    roleHdr === 'super_admin' ||
    roleHdr === 'admin' ||
    qRole === 'super_admin' ||
    qRole === 'admin'
  );
};

async function shipmozoApiRequest(method, endpointPath, payload = null, overrideCreds = null) {
  const creds = overrideCreds || resolveCreds();
  if (!creds.publicKey || !creds.privateKey) {
    return { ok: false, httpCode: 503, error: 'Shipmozo API keys are not configured on server.', data: null };
  }
  const url = `${SHIPMOZO_API_BASE.replace(/\/$/, '')}/${endpointPath.replace(/^\//, '')}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'public-key': creds.publicKey,
        'private-key': creds.privateKey,
      },
      body: method.toUpperCase() === 'POST' ? JSON.stringify(payload || {}) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let decoded = null;
    try { decoded = JSON.parse(text); } catch {}
    if (!decoded || typeof decoded !== 'object') {
      return { ok: false, httpCode: res.status || 502, error: 'Invalid JSON response from Shipmozo API.', data: null };
    }
    const ok = res.ok && String(decoded.result || '0') === '1';
    const err = decoded?.data?.error || (!ok ? decoded.message : '') || '';
    return { ok, httpCode: res.status, message: decoded.message || '', error: err, data: decoded.data ?? null };
  } catch (e) {
    return { ok: false, httpCode: 502, error: `Shipmozo network error: ${e.message}`, data: null };
  } finally {
    clearTimeout(timer);
  }
}

const syncBackToOrders = (orderId, orderNumber, orderType, patch) => {
  const cols = orderType === 'b2b' ? ['b2b_orders', 'b2c_orders'] : ['b2c_orders', 'b2b_orders'];
  for (const col of cols) {
    const list = readJsonFile(col, false);
    let changed = false;
    for (let i = 0; i < list.length; i++) {
      const ord = list[i];
      if ((orderId && ord?.id === orderId) || (orderNumber && (ord?.orderNumber === orderNumber || ord?.id === orderNumber))) {
        list[i] = { ...ord, ...patch, updatedAt: new Date().toISOString() };
        changed = true;
        break;
      }
    }
    if (changed) writeJsonFile(col, list);
  }
};

export async function pushOrderToShipmozoNode(orderInput) {
  const settings = getSettings();
  if (!settings.enabled) return { success: false, skipped: true, message: 'Shipmozo disabled' };
  const orderType = String(orderInput?.orderType || 'b2c').toLowerCase();
  if (orderType === 'ebook' || orderInput?.isDigital) {
    return { success: false, skipped: true, message: 'Digital E-Books do not require physical shipping.' };
  }

  const orderId = String(orderInput?.id || orderInput?.orderId || '').trim();
  const orderNumber = String(orderInput?.orderNumber || orderId).trim();
  if (!orderNumber) return { success: false, error: 'Order ID or Order Number is required.' };

  const ledger = readJsonFile('shipmozo_orders', false);
  const existing = ledger.find((r) =>
    String(r?.shipmozoStatus || '').toLowerCase() !== 'cancelled' &&
    ((orderId && r?.orderId === orderId) || r?.orderNumber === orderNumber)
  );
  if (existing && existing.shipmozoOrderId) {
    if (orderInput?.assignCourier && !existing.awbNumber) {
      return assignCourierShipmozoNode(existing.shipmozoOrderId, orderInput?.courierId || settings.preferredCourierId);
    }
    return { success: true, alreadyPushed: true, shipment: existing };
  }

  const shipping = orderInput?.shippingAddress || {};
  const phoneDigits = String(shipping.phone || orderInput?.customerPhone || '').replace(/\D/g, '');
  const consigneePhone = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : '9999999999';
  const pinDigits = String(shipping.pincode || orderInput?.deliveryPincode || '201306').replace(/\D/g, '');
  const pincode = pinDigits.length === 6 ? pinDigits : '201306';
  const items = Array.isArray(orderInput?.items) ? orderInput.items : [];
  const productDetail = items.length
    ? items.map((it) => ({
        name: it.productName || it.name || 'Kogniti Minds Paper Product',
        sku_number: it.sku || it.sku_number || 'KM-SKU-01',
        quantity: Math.max(1, Number(it.quantity || it.units || 1)),
        unit_price: Math.max(1, Number(it.effectiveUnitPrice || it.unitPrice || it.price || it.wholesalePrice || 289)),
        product_category: 'Sustainable Paper & Stationery',
      }))
    : [{ name: 'Kogniti Minds Paper Order', sku_number: 'KM-GEN-01', quantity: 1, unit_price: Number(orderInput?.total || orderInput?.grandTotal || 289), product_category: 'Sustainable Paper & Stationery' }];

  const totalUnits = productDetail.reduce((s, p) => s + p.quantity, 0);
  const weightGrams = Math.max(500, totalUnits * Math.max(250, Number(settings.defaultWeightGrams || 1000)));
  const paymentMethod = String(orderInput?.paymentMethod || orderInput?.paymentMode || 'razorpay').toLowerCase();
  const paymentStatus = String(orderInput?.paymentStatus || 'paid').toLowerCase();
  const paymentType = (paymentMethod === 'cod' && paymentStatus !== 'paid') ? 'COD' : 'PREPAID';
  const warehouseId = Number(orderInput?.warehouseId || settings.warehouseId || 80432);

  const payload = {
    order_id: orderNumber,
    order_date: new Date().toISOString().slice(0, 10),
    order_type: 'NON_ESSENTIALS',
    consignee_name: String(shipping.fullName || orderInput?.customerName || orderInput?.businessName || 'Kogniti Customer').trim() || 'Kogniti Customer',
    consignee_phone: consigneePhone,
    consignee_email: String(shipping.email || orderInput?.customerEmail || 'support@kognitiminds.com').trim(),
    consignee_address_line_one: String(shipping.street || shipping.addressLine1 || orderInput?.address || 'Customer Address').trim(),
    consignee_address_line_two: String(shipping.landmark || shipping.addressLine2 || '').trim(),
    consignee_pin_code: pincode,
    consignee_city: String(shipping.city || 'New Delhi').trim(),
    consignee_state: String(shipping.state || 'Delhi').trim(),
    product_detail: productDetail,
    payment_type: paymentType,
    cod_amount: paymentType === 'COD' ? Number(orderInput?.total || orderInput?.grandTotal || 0) : 0,
    weight: weightGrams,
    length: Number(settings.defaultLengthCm || 30),
    width: Number(settings.defaultWidthCm || 22),
    height: Number(settings.defaultHeightCm || 6),
    warehouse_id: warehouseId,
    gstin_number: String(orderInput?.gstin || orderInput?.optionalGstin || ''),
    type_of_package: settings.typeOfPackage || 'SPS',
  };

  const apiRes = await shipmozoApiRequest('POST', 'push-order', payload);
  if (!apiRes.ok || !apiRes.data?.order_id) {
    return { success: false, error: apiRes.error || apiRes.message || 'Shipmozo push-order failed', details: apiRes };
  }

  const smzOrderId = String(apiRes.data.order_id);
  const shipmentRecord = {
    orderId: orderId || orderNumber,
    orderNumber,
    orderType,
    consigneeName: payload.consignee_name,
    deliveryPincode: pincode,
    city: payload.consignee_city,
    state: payload.consignee_state,
    paymentType,
    orderAmount: Number(orderInput?.total || orderInput?.grandTotal || 289),
    weightGrams,
    warehouseId,
    shipmozoOrderId: smzOrderId,
    awbNumber: '',
    courierPartner: 'Shipmozo Fulfillment',
    shipmozoStatus: 'NEW_ORDER',
    lastError: '',
    pushedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const nextLedger = [shipmentRecord, ...ledger.filter((r) => r?.orderNumber !== orderNumber)].slice(0, 1000);
  writeJsonFile('shipmozo_orders', nextLedger);
  syncBackToOrders(orderId, orderNumber, orderType, {
    shipmozoOrderId: smzOrderId,
    shipmozoStatus: 'NEW_ORDER',
    shipmozoWarehouseId: warehouseId,
    courierPartner: 'Shipmozo Fulfillment',
    trackingNumber: smzOrderId,
  });

  if (orderInput?.assignCourier) {
    return assignCourierShipmozoNode(smzOrderId, orderInput?.courierId || settings.preferredCourierId);
  }
  return { success: true, alreadyPushed: false, shipment: shipmentRecord };
}

export async function assignCourierShipmozoNode(orderRef, courierId = '') {
  const settings = getSettings();
  const ledger = readJsonFile('shipmozo_orders', false);
  const rec = ledger.find((r) => r?.shipmozoOrderId === orderRef || r?.orderId === orderRef || r?.orderNumber === orderRef);
  if (!rec || !rec.shipmozoOrderId) {
    return { success: false, error: 'Order not pushed to Shipmozo yet.' };
  }
  let selectedCourier = String(courierId || '').trim();
  let selectedName = '';
  if (!selectedCourier) {
    const rateRes = await shipmozoApiRequest('POST', 'rate-calculator', {
      pickup_pincode: Number(settings.pickupPincode || 201306),
      delivery_pincode: Number(rec.deliveryPincode || 110001),
      payment_type: rec.paymentType || 'PREPAID',
      shipment_type: 'FORWARD',
      order_amount: rec.orderAmount || 289,
      type_of_package: settings.typeOfPackage || 'SPS',
      rov_type: 'ROV_OWNER',
      weight: rec.weightGrams || 1000,
      dimensions: [{ no_of_box: '1', length: String(settings.defaultLengthCm || 30), width: String(settings.defaultWidthCm || 22), height: String(settings.defaultHeightCm || 6) }],
    });
    if (rateRes.ok && Array.isArray(rateRes.data) && rateRes.data.length) {
      const sorted = [...rateRes.data].sort((a, b) => Number(a.total_charges || 999999) - Number(b.total_charges || 999999));
      selectedCourier = String(sorted[0].id || '');
      selectedName = String(sorted[0].name || '');
    }
  }
  if (!selectedCourier) return { success: false, error: 'No serviceable Shipmozo courier available.' };

  const assignRes = await shipmozoApiRequest('POST', 'assign-courier', {
    order_id: rec.shipmozoOrderId,
    courier_id: selectedCourier,
  });
  if (!assignRes.ok) {
    return { success: false, error: assignRes.error || assignRes.message || 'Assign courier failed', details: assignRes };
  }
  const awb = String(assignRes.data?.awb_number || assignRes.data?.awb || rec.awbNumber || '');
  const courierPartner = String(assignRes.data?.courier_name || selectedName || `Shipmozo Courier #${selectedCourier}`);
  const updated = {
    ...rec,
    courierId: selectedCourier,
    courierPartner,
    awbNumber: awb,
    shipmozoStatus: awb ? 'COURIER_ASSIGNED' : 'COURIER_SELECTED',
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile('shipmozo_orders', ledger.map((r) => (r.shipmozoOrderId === rec.shipmozoOrderId ? updated : r)));
  syncBackToOrders(rec.orderId, rec.orderNumber, rec.orderType, {
    shipmozoOrderId: rec.shipmozoOrderId,
    shipmozoAwb: awb,
    shipmozoStatus: updated.shipmozoStatus,
    courierPartner,
    trackingNumber: awb || rec.shipmozoOrderId,
  });
  return { success: true, shipment: updated, assignResponse: assignRes.data };
}

export async function trackShipmozoNode(orderRef = '', awbParam = '') {
  const ledger = readJsonFile('shipmozo_orders', false);
  const matched = ledger.find((r) =>
    (orderRef && (r?.orderNumber === orderRef || r?.orderId === orderRef || r?.shipmozoOrderId === orderRef)) ||
    (awbParam && r?.awbNumber === awbParam)
  );
  const smzOrderId = String(matched?.shipmozoOrderId || '');
  let awbNumber = String(awbParam || matched?.awbNumber || '');
  let courierPartner = String(matched?.courierPartner || 'Shipmozo Fulfillment');
  let currentStatus = String(matched?.shipmozoStatus || '');
  let expectedDeliveryDate = '';
  const scans = [];

  if (smzOrderId) {
    const det = await shipmozoApiRequest('GET', `get-order-detail/${encodeURIComponent(smzOrderId)}`);
    if (det.ok && Array.isArray(det.data) && det.data[0]) {
      const d0 = det.data[0];
      currentStatus = d0.order_status || currentStatus;
      const sd = Array.isArray(d0.shipping_details) ? d0.shipping_details[0] : d0.shipping_details;
      if (sd?.awb_number) awbNumber = String(sd.awb_number);
      if (sd?.courier_company || sd?.courier_name) courierPartner = String(sd.courier_company || sd.courier_name);
    }
  }
  if (awbNumber && !awbNumber.startsWith('DEL-') && !awbNumber.startsWith('BLUEDART-')) {
    const tr = await shipmozoApiRequest('GET', `track-order?awb_number=${encodeURIComponent(awbNumber)}`);
    if (tr.ok && tr.data) {
      if (tr.data.current_status) currentStatus = String(tr.data.current_status);
      if (tr.data.courier) courierPartner = String(tr.data.courier);
      if (tr.data.expected_delivery_date) expectedDeliveryDate = String(tr.data.expected_delivery_date);
      const rawScans = tr.data.scan_detail || tr.data.scans || [];
      if (Array.isArray(rawScans)) {
        for (const sc of rawScans) {
          scans.push({
            date: String(sc.date || sc.time || ''),
            location: String(sc.location || ''),
            status: String(sc.status || ''),
            activity: String(sc.activity || sc.status || ''),
          });
        }
      }
    }
  }
  return {
    success: Boolean(smzOrderId || awbNumber || scans.length),
    orderId: orderRef,
    shipmozoOrderId: smzOrderId,
    awbNumber,
    courierPartner,
    currentStatus: currentStatus || 'PENDING_PICKUP',
    expectedDeliveryDate,
    scans,
    trackedAt: new Date().toISOString(),
  };
}

shipmozoRouter.get('/', async (req, res) => {
  const action = String(req.query.action || '').toLowerCase();
  const creds = resolveCreds();
  const configured = Boolean(creds.publicKey && creds.privateKey);
  const settings = getSettings();

  if (!action || action === 'config' || action === 'health') {
    return res.json({
      success: true,
      service: 'kogniti-shipmozo-logistics',
      configured,
      enabled: Boolean(settings.enabled),
      autoPushOnConfirm: Boolean(settings.autoPushOnConfirm),
      autoAssignCourierOnShip: Boolean(settings.autoAssignCourierOnShip),
      publicKeyMasked: maskKey(creds.publicKey),
      warehouseId: Number(settings.warehouseId || 80432),
      warehouseLabel: settings.warehouseLabel,
      timestamp: new Date().toISOString(),
    });
  }
  if (action === 'track') {
    const orderId = String(req.query.orderId || req.query.order_id || '').trim();
    const awb = String(req.query.awb || req.query.awb_number || '').trim();
    if (!orderId && !awb) return res.status(400).json({ success: false, error: 'orderId or awb required' });
    return res.json(await trackShipmozoNode(orderId, awb));
  }
  if (action === 'settings' || action === 'shipments') {
    if (!isAdminAuthorized(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const wh = configured ? await shipmozoApiRequest('GET', 'get-warehouses') : { ok: false, data: [] };
    return res.json({
      success: true,
      configured,
      publicKeyMasked: maskKey(creds.publicKey),
      privateKeyMasked: maskKey(creds.privateKey),
      settings,
      warehouses: wh.ok && Array.isArray(wh.data) ? wh.data : [],
      shipments: readJsonFile('shipmozo_orders', false),
    });
  }
  if (action === 'warehouses') {
    if (!isAdminAuthorized(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const wh = await shipmozoApiRequest('GET', 'get-warehouses');
    if (!wh.ok) return res.status(400).json({ success: false, error: wh.error || 'Failed to fetch warehouses' });
    return res.json({ success: true, warehouses: wh.data || [] });
  }
  return res.status(400).json({ success: false, error: `Unknown GET action: ${action}` });
});

shipmozoRouter.post('/', async (req, res) => {
  const action = String(req.query.action || req.body?.action || '').toLowerCase();
  if (action === 'save_settings') {
    if (!isAdminAuthorized(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const curr = resolveCreds();
    const newPub = String(req.body?.publicKey || curr.publicKey).trim();
    const newPriv = String(req.body?.privateKey || curr.privateKey).trim();
    if (!newPub || !newPriv) return res.status(400).json({ success: false, error: 'Both keys required.' });
    const check = await shipmozoApiRequest('GET', 'get-warehouses', null, { publicKey: newPub, privateKey: newPriv });
    if (!check.ok) return res.status(400).json({ success: false, error: check.error || 'Shipmozo rejected credentials' });
    ensureStorage();
    fs.writeFileSync(
      path.join(STORAGE_DIR, '.shipmozo_secrets.json'),
      JSON.stringify({ SHIPMOZO_PUBLIC_KEY: newPub, SHIPMOZO_PRIVATE_KEY: newPriv, UPDATED_AT: new Date().toISOString() }, null, 2),
      'utf8'
    );
    const updatedSettings = { ...getSettings(), ...(req.body?.settings || {}), updatedAt: new Date().toISOString() };
    writeJsonFile('shipmozo_settings', updatedSettings);
    return res.json({
      success: true,
      verified: true,
      configured: true,
      publicKeyMasked: maskKey(newPub),
      privateKeyMasked: maskKey(newPriv),
      warehouses: check.data || [],
      settings: updatedSettings,
    });
  }
  if (action === 'test') {
    if (!isAdminAuthorized(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const wh = await shipmozoApiRequest('GET', 'get-warehouses');
    if (!wh.ok) return res.status(400).json({ success: false, error: wh.error || 'Connection failed' });
    return res.json({ success: true, message: 'Connected cleanly to Shipmozo!', warehouses: wh.data || [] });
  }
  if (action === 'rates') {
    if (!isAdminAuthorized(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const s = getSettings();
    const r = await shipmozoApiRequest('POST', 'rate-calculator', {
      pickup_pincode: Number(req.body?.pickupPincode || s.pickupPincode || 201306),
      delivery_pincode: Number(req.body?.deliveryPincode || 110001),
      payment_type: String(req.body?.paymentType || 'PREPAID').toUpperCase(),
      shipment_type: 'FORWARD',
      order_amount: Number(req.body?.orderAmount || 289),
      type_of_package: s.typeOfPackage || 'SPS',
      rov_type: 'ROV_OWNER',
      weight: Number(req.body?.weightGrams || 1000),
      dimensions: [{ no_of_box: '1', length: String(s.defaultLengthCm || 30), width: String(s.defaultWidthCm || 22), height: String(s.defaultHeightCm || 6) }],
    });
    if (!r.ok) return res.status(400).json({ success: false, error: r.error || 'Rate calc failed' });
    return res.json({ success: true, rates: r.data });
  }
  if (action === 'push_order') {
    const out = await pushOrderToShipmozoNode(req.body?.order || req.body);
    return res.status(out.success || out.skipped ? 200 : 400).json(out);
  }
  if (action === 'assign_courier') {
    if (!isAdminAuthorized(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const ref = String(req.body?.shipmozoOrderId || req.body?.orderNumber || req.body?.orderId || '');
    const out = await assignCourierShipmozoNode(ref, String(req.body?.courierId || ''));
    return res.status(out.success ? 200 : 400).json(out);
  }
  if (action === 'cancel_order') {
    const ref = String(req.body?.shipmozoOrderId || req.body?.orderNumber || req.body?.orderId || '');
    const ledger = readJsonFile('shipmozo_orders', false);
    const rec = ledger.find((r) => r?.shipmozoOrderId === ref || r?.orderId === ref || r?.orderNumber === ref);
    if (!rec?.shipmozoOrderId) return res.json({ success: true, skipped: true });
    const cRes = await shipmozoApiRequest('POST', 'cancel-order', { order_id: rec.shipmozoOrderId });
    if (cRes.ok) {
      writeJsonFile('shipmozo_orders', ledger.map((r) => (r.shipmozoOrderId === rec.shipmozoOrderId ? { ...r, shipmozoStatus: 'CANCELLED', updatedAt: new Date().toISOString() } : r)));
    }
    return res.json({ success: cRes.ok, error: cRes.error || '', data: cRes.data });
  }
  if (action === 'track') {
    return res.json(await trackShipmozoNode(String(req.body?.orderId || ''), String(req.body?.awb || '')));
  }
  return res.status(400).json({ success: false, error: `Unsupported action: ${action}` });
});
