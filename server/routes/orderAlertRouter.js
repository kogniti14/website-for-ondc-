/**
 * KOGNITI MINDS PRIVATE LIMITED - Node.js Express Order Alerts Router
 * Mirrors public/api/order-alerts.php for local dev & automated E2E verification.
 */

import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const STORAGE_DIR = path.join(ROOT_DIR, 'data', 'storage');
if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });

export const orderAlertRouter = express.Router();

const SETTINGS_FILE = path.join(STORAGE_DIR, 'order_alert_settings.json');
const LOGS_FILE = path.join(STORAGE_DIR, 'order_alert_logs.json');

let lockChain = Promise.resolve();
const withLock = (fn) => {
  const next = lockChain.then(() => fn());
  lockChain = next.catch(() => {});
  return next;
};

export const getOrderAlertSettings = () => {
  const defaults = {
    emailEnabled: true,
    adminEmails: ['support@kognitiminds.com'],
    sendCustomerOrderEmail: true,
    whatsappEnabled: true,
    whatsappNumber: '919931648595',
    whatsappProvider: 'none',
    callmebotApiKey: '',
    metaPhoneNumberId: '',
    metaAccessToken: '',
    metaTemplateName: '',
    metaTemplateLang: 'en',
    twilioAccountSid: '',
    twilioAuthToken: '',
    twilioFromNumber: '',
    webhookUrl: '',
    webhookSecret: '',
    updatedAt: '',
    updatedBy: '',
  };
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
      Object.assign(defaults, parsed);
    }
  } catch {}
  return defaults;
};

const readLogs = () => {
  try {
    if (!fs.existsSync(LOGS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(LOGS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLogs = (logs) => {
  fs.writeFileSync(LOGS_FILE, JSON.stringify(logs.slice(0, 200), null, 2), 'utf8');
};

const isAdminReq = (req) => {
  const auth = String(req.headers.authorization || '').toLowerCase();
  const role = String(req.headers['x-admin-role'] || req.query.admin_role || '').toLowerCase();
  return auth.includes('super_admin') || auth.includes('admin') || role === 'super_admin' || role === 'admin';
};

export const dispatchOrderSaleAlertsNode = async (orderData, forceTest = false) => {
  return withLock(async () => {
    const orderType = ['b2c', 'b2b', 'ebook', 'ondc'].includes(String(orderData.orderType || '').toLowerCase())
      ? String(orderData.orderType).toLowerCase()
      : 'b2c';
    const orderId = String(orderData.orderId || '');
    const orderNumber = String(orderData.orderNumber || orderId || `KM-ORD-${Date.now()}`);
    const logs = readLogs();

    if (!forceTest) {
      const dup = logs.find((l) => l.orderNumber === orderNumber && (l.emailSent || l.whatsappSent));
      if (dup) return { success: true, alreadyNotified: true, log: dup };
    }

    const settings = getOrderAlertSettings();
    const customerName = String(orderData.customerName || 'Customer');
    const customerEmail = String(orderData.customerEmail || '');
    const customerPhone = String(orderData.customerPhone || '');
    const totalAmount = Number(orderData.totalAmount || 0);
    const itemsSummary = String(orderData.itemsSummary || 'Order Items');
    const paymentId = String(orderData.paymentId || '');
    const invoiceNumber = String(orderData.invoiceNumber || '');

    const waText = `NEW ${orderType.toUpperCase()} ORDER #${orderNumber}\nCustomer: ${customerName}\nPhone: ${customerPhone}\nItems: ${itemsSummary}\nTotal: Rs. ${totalAmount.toFixed(2)}`;

    let emailSent = false;
    let emailError = settings.emailEnabled ? 'RESEND_API_KEY not configured' : 'Email alerts disabled';
    if (settings.emailEnabled && process.env.RESEND_API_KEY) {
      try {
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || 'Kogniti Minds Orders <support@kognitiminds.com>',
            to: settings.adminEmails,
            subject: `[NEW ${orderType.toUpperCase()} ORDER] #${orderNumber} — Rs. ${totalAmount.toFixed(2)}`,
            html: `<p>Order <strong>#${orderNumber}</strong> placed by ${customerName} (${customerEmail}) — ${itemsSummary} — Rs. ${totalAmount.toFixed(2)}</p>`,
          }),
        });
        emailSent = r.ok;
        emailError = r.ok ? '' : `HTTP ${r.status}`;
      } catch (e) {
        emailError = e?.message || 'Resend dispatch error';
      }
    }

    let whatsappSent = false;
    let whatsappError = settings.whatsappEnabled
      ? settings.whatsappProvider === 'none'
        ? 'WhatsApp API provider not configured yet in Admin → Order Alerts'
        : ''
      : 'WhatsApp alerts disabled';

    if (settings.whatsappEnabled && settings.whatsappProvider === 'webhook' && settings.webhookUrl) {
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (settings.webhookSecret) headers.Authorization = `Bearer ${settings.webhookSecret}`;
        const wr = await fetch(settings.webhookUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            event: 'order_placed',
            orderType,
            orderNumber,
            customerName,
            customerEmail,
            customerPhone,
            totalAmount,
            itemsSummary,
            messageText: waText,
          }),
        });
        whatsappSent = wr.ok;
        whatsappError = wr.ok ? '' : `HTTP ${wr.status}`;
      } catch (e) {
        whatsappError = e?.message || 'Webhook dispatch error';
      }
    }

    const logEntry = {
      id: `alt_${crypto.randomBytes(5).toString('hex')}`,
      orderId: orderId || orderNumber,
      orderNumber,
      orderType,
      customerName,
      customerEmail,
      customerPhone,
      totalAmount,
      itemsSummary,
      paymentId,
      invoiceNumber,
      emailSent,
      emailError,
      whatsappSent,
      whatsappProvider: settings.whatsappProvider || 'none',
      whatsappError,
      whatsappPreviewText: waText,
      createdAt: new Date().toISOString(),
    };

    logs.unshift(logEntry);
    writeLogs(logs);
    return { success: true, alreadyNotified: false, log: logEntry };
  });
};

orderAlertRouter.get('/', (req, res) => {
  const action = String(req.query.action || '').toLowerCase();
  if (action === 'settings' || action === 'logs') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    return res.json({
      success: true,
      settings: getOrderAlertSettings(),
      logs: readLogs(),
      resendConfigured: Boolean(process.env.RESEND_API_KEY),
    });
  }
  return res.json({ status: 'ok', service: 'kogniti-order-alerts', timestamp: new Date().toISOString() });
});

orderAlertRouter.post('/', async (req, res) => {
  const body = req.body || {};
  const action = String(req.query.action || body.action || 'notify').toLowerCase();
  if (action === 'save_settings') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const next = { ...getOrderAlertSettings(), ...(body.settings || body), updatedAt: new Date().toISOString() };
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), 'utf8');
    return res.json({ success: true, settings: next });
  }
  if (action === 'test') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const result = await dispatchOrderSaleAlertsNode({
      orderId: `test_${Date.now()}`,
      orderNumber: `KM-TEST-${Date.now().toString().slice(-6)}`,
      orderType: 'b2c',
      customerName: 'Test Customer',
      customerEmail: 'support@kognitiminds.com',
      customerPhone: '+91 9931648595',
      totalAmount: 289,
      itemsSummary: '1x Kogniti AgroPrint Copier Paper',
    }, true);
    return res.json(result);
  }
  if (!body.orderNumber && !body.orderId) {
    return res.status(400).json({ success: false, error: 'orderNumber is required' });
  }
  const result = await dispatchOrderSaleAlertsNode(body, false);
  return res.json(result);
});
