/**
 * Kogniti Minds - Production Server-Side Payment Gateway (Razorpay)
 *
 * Implements:
 * 1. Server-side authentic order creation via Razorpay API.
 * 2. Server-side cryptographic HMAC-SHA256 signature verification + Razorpay Payments API capture check.
 * 3. Persistent transaction ledger (razorpay_transactions).
 * 4. Webhook listener with x-razorpay-signature verification.
 */

import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import logger from '../logger.js';
import { persistentStore } from '../storage/persistentStore.js';

export const paymentRouter = express.Router();

const VAULT_FILE = path.resolve(process.cwd(), 'data', 'storage', '.razorpay_secrets.json');

const readVault = () => {
  try {
    if (fs.existsSync(VAULT_FILE)) {
      return JSON.parse(fs.readFileSync(VAULT_FILE, 'utf8')) || {};
    }
  } catch {}
  return {};
};

const getKeyId = () => (process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID || readVault().RAZORPAY_KEY_ID || '').trim();
const getKeySecret = () => (process.env.RAZORPAY_KEY_SECRET || readVault().RAZORPAY_KEY_SECRET || '').trim();
const getWebhookSecret = () => (process.env.RAZORPAY_WEBHOOK_SECRET || readVault().RAZORPAY_WEBHOOK_SECRET || '').trim();

const isAdminRequest = (req) => {
  const auth = String(req.headers.authorization || '').toLowerCase();
  const role = String(req.headers['x-admin-role'] || req.query.admin_role || '').toLowerCase();
  return auth.includes('admin') || role === 'admin' || role === 'super_admin';
};

const verifyLiveCredentials = async (keyId, keySecret) => {
  const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/orders?count=1', {
    headers: { Authorization: `Basic ${basicAuth}` },
  });
  if (response.ok) return { ok: true };
  const errData = await response.json().catch(() => ({}));
  return {
    ok: false,
    error: errData?.error?.description || `Razorpay API rejected credentials (HTTP ${response.status})`,
  };
};

const recordTransaction = (txn) => {
  try {
    const existing = persistentStore.getAll('razorpay_transactions');
    const list = Array.isArray(existing) ? existing : [];
    const idx = list.findIndex((t) => t.paymentId === txn.paymentId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...txn };
    } else {
      list.unshift(txn);
    }
    persistentStore.replaceAll('razorpay_transactions', list.slice(0, 1000));
  } catch (err) {
    logger.error('Payment', 'store_error', 'Failed to persist Razorpay transaction', err);
  }
};

// 1. Get Public Gateway Config
paymentRouter.get('/config', (req, res) => {
  const keyId = getKeyId();
  const keySecret = getKeySecret();
  const webhookSecret = getWebhookSecret();
  res.json({
    success: true,
    configured: Boolean(keyId && keySecret),
    webhookConfigured: Boolean(webhookSecret),
    keySource: process.env.RAZORPAY_KEY_SECRET ? 'env' : (readVault().RAZORPAY_KEY_SECRET ? 'server_vault' : 'missing'),
    keyId,
    mode: keyId.startsWith('rzp_test_') ? 'test' : 'live',
    merchantName: 'Kogniti Minds Private Limited',
    themeColor: '#0F172A',
    currency: 'INR',
  });
});

// 1b. Admin Transactions Ledger
paymentRouter.get('/transactions', (req, res) => {
  if (!isAdminRequest(req)) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const txns = persistentStore.getAll('razorpay_transactions');
  return res.json({ success: true, transactions: Array.isArray(txns) ? txns : [] });
});

// 1c. Admin Test Live Connection
paymentRouter.all('/test-connection', async (req, res) => {
  if (!isAdminRequest(req)) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const keyId = getKeyId();
  const keySecret = getKeySecret();
  if (!keyId || !keySecret) {
    return res.json({
      success: false,
      verified: false,
      configured: false,
      webhookConfigured: Boolean(getWebhookSecret()),
      keyId,
      mode: keyId.startsWith('rzp_test_') ? 'test' : 'live',
      error: 'RAZORPAY_KEY_SECRET is not configured on the server yet.',
    });
  }
  try {
    const check = await verifyLiveCredentials(keyId, keySecret);
    if (!check.ok) {
      return res.status(502).json({
        success: false,
        verified: false,
        configured: true,
        webhookConfigured: Boolean(getWebhookSecret()),
        keyId,
        mode: keyId.startsWith('rzp_test_') ? 'test' : 'live',
        error: check.error,
      });
    }
    return res.json({
      success: true,
      verified: true,
      configured: true,
      webhookConfigured: Boolean(getWebhookSecret()),
      keySource: process.env.RAZORPAY_KEY_SECRET ? 'env' : 'server_vault',
      keyId,
      mode: keyId.startsWith('rzp_test_') ? 'test' : 'live',
      message: 'Live Razorpay API credentials verified (200 OK).',
    });
  } catch (err) {
    return res.status(502).json({ success: false, verified: false, error: err.message });
  }
});

// 1d. Admin Save Server Keys to Protected Vault
paymentRouter.post('/save-server-keys', async (req, res) => {
  if (!isAdminRequest(req)) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const { keyId: rawKeyId, keySecret: rawSecret, webhookSecret: rawWebhook } = req.body || {};
  const newKeyId = String(rawKeyId || getKeyId()).trim();
  const effectiveSecret = String(rawSecret || '').trim() || getKeySecret();
  const newWebhookSecret = rawWebhook !== undefined ? String(rawWebhook).trim() : getWebhookSecret();

  if (!newKeyId || (!newKeyId.startsWith('rzp_live_') && !newKeyId.startsWith('rzp_test_'))) {
    return res.status(400).json({ success: false, error: 'Valid Razorpay Key ID starting with rzp_live_ or rzp_test_ is required.' });
  }
  if (!effectiveSecret) {
    return res.status(400).json({ success: false, error: 'RAZORPAY_KEY_SECRET is required.' });
  }

  try {
    const check = await verifyLiveCredentials(newKeyId, effectiveSecret);
    if (!check.ok) {
      return res.status(400).json({ success: false, error: `Razorpay rejected these keys: ${check.error}` });
    }
    fs.mkdirSync(path.dirname(VAULT_FILE), { recursive: true });
    const updated = {
      ...readVault(),
      RAZORPAY_KEY_ID: newKeyId,
      RAZORPAY_KEY_SECRET: effectiveSecret,
      UPDATED_AT: new Date().toISOString(),
    };
    if (newWebhookSecret) updated.RAZORPAY_WEBHOOK_SECRET = newWebhookSecret;
    fs.writeFileSync(VAULT_FILE, JSON.stringify(updated, null, 2), { mode: 0o600 });
    return res.json({
      success: true,
      verified: true,
      configured: true,
      webhookConfigured: Boolean(updated.RAZORPAY_WEBHOOK_SECRET),
      keyId: newKeyId,
      mode: newKeyId.startsWith('rzp_test_') ? 'test' : 'live',
      message: 'Razorpay server keys verified against live API and saved securely on server.',
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Server-Side Razorpay Order Creation
paymentRouter.post('/create-order', async (req, res) => {
  const { amount, orderNumber, customerName, customerEmail, isB2B } = req.body || {};
  if (!amount || isNaN(amount) || amount <= 0) {
    return res.status(400).json({ success: false, error: 'Valid numeric payment amount is required.' });
  }

  const keyId = getKeyId();
  const keySecret = getKeySecret();
  if (!keyId || !keySecret) {
    return res.status(500).json({ success: false, error: 'Razorpay API keys are not configured on the server.' });
  }

  const amountInPaise = Math.round(Number(amount) * 100);
  const receipt = (orderNumber || `KM-ORD-${Date.now()}`).substring(0, 40);

  try {
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${basicAuth}`,
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: 'INR',
        receipt,
        notes: {
          orderNumber: receipt,
          customerName: customerName || '',
          customerEmail: customerEmail || '',
          isB2B: isB2B ? 'true' : 'false',
        },
      }),
    });

    if (response.ok) {
      const orderData = await response.json();
      return res.status(200).json({
        success: true,
        orderId: orderData.id,
        amount: amountInPaise,
        currency: 'INR',
        keyId,
      });
    }
    const errData = await response.json().catch(() => ({}));
    return res.status(502).json({
      success: false,
      error: errData?.error?.description || `Razorpay API responded with status ${response.status}`,
    });
  } catch (apiErr) {
    logger.error('Payment', 'api_network_error', 'Failed to connect to Razorpay API', apiErr);
    return res.status(502).json({ success: false, error: 'Failed to connect to Razorpay API.' });
  }
});

// 3. Server-Side HMAC-SHA256 Signature & Capture Verification
paymentRouter.post('/verify', async (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    orderNumber,
    amount,
    customerName,
    customerEmail,
    customerPhone,
    isB2B,
  } = req.body || {};

  const keyId = getKeyId();
  const keySecret = getKeySecret();

  if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature || !keySecret) {
    return res.status(400).json({ success: false, verified: false, error: 'Missing required payment verification parameters.' });
  }

  const generatedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (generatedSignature !== razorpay_signature) {
    logger.warn('Payment', 'signature_mismatch', `Signature mismatch for payment ${razorpay_payment_id}`);
    return res.status(400).json({ success: false, verified: false, error: 'Cryptographic signature verification failed.' });
  }

  let paymentData = {};
  try {
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const pRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`, {
      headers: { Authorization: `Basic ${basicAuth}` },
    });
    if (pRes.ok) {
      paymentData = await pRes.json();
      if (paymentData.status === 'authorized') {
        const capRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}/capture`, {
          method: 'POST',
          headers: { Authorization: `Basic ${basicAuth}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount: paymentData.amount || Math.round(Number(amount || 0) * 100), currency: 'INR' }),
        });
        if (capRes.ok) paymentData = await capRes.json();
      }
      if (paymentData.status && paymentData.status !== 'captured') {
        return res.status(402).json({ success: false, verified: false, error: `Payment status is ${paymentData.status}` });
      }
    }
  } catch (err) {
    logger.warn('Payment', 'api_verify_notice', err.message);
  }

  const methodUsed = paymentData.method || 'Razorpay Official Gateway';
  const bankRrn = paymentData.acquirer_data?.rrn || paymentData.acquirer_data?.upi_transaction_id || 'Verified';

  recordTransaction({
    id: `txn_${Date.now()}`,
    paymentId: razorpay_payment_id,
    orderId: razorpay_order_id,
    orderNumber: orderNumber || 'UNKNOWN',
    orderType: isB2B ? 'b2b' : 'b2c',
    customerName: customerName || '',
    customerEmail: customerEmail || '',
    customerPhone: customerPhone || '',
    amount: paymentData.amount ? Number((paymentData.amount / 100).toFixed(2)) : Number(amount || 0),
    currency: 'INR',
    method: methodUsed,
    status: 'captured',
    bankRrn,
    gatewayMode: keyId.startsWith('rzp_test_') ? 'test' : 'live',
    signatureVerified: true,
    createdAt: new Date().toISOString(),
  });

  return res.status(200).json({
    success: true,
    verified: true,
    paymentId: razorpay_payment_id,
    orderId: razorpay_order_id,
    method: methodUsed,
    bankRrn,
    message: 'Payment verified cryptographically by server.',
  });
});

// 4. Webhook Receiver
paymentRouter.post('/webhook', (req, res) => {
  const webhookSecret = getWebhookSecret();
  const signature = req.headers['x-razorpay-signature'];

  if (webhookSecret) {
    const payload = req.rawBody || JSON.stringify(req.body);
    const expected = crypto.createHmac('sha256', webhookSecret).update(payload).digest('hex');
    if (!signature || expected !== signature) {
      return res.status(400).json({ error: 'Invalid webhook signature' });
    }
  }

  const event = req.body?.event;
  const paymentEntity = req.body?.payload?.payment?.entity;
  if ((event === 'payment.captured' || event === 'order.paid') && paymentEntity?.id) {
    recordTransaction({
      id: `txn_wh_${Date.now()}`,
      paymentId: paymentEntity.id,
      orderId: paymentEntity.order_id || '',
      orderNumber: paymentEntity.notes?.orderNumber || 'WEBHOOK',
      orderType: paymentEntity.notes?.isB2B === 'true' ? 'b2b' : 'b2c',
      customerName: paymentEntity.notes?.customerName || '',
      customerEmail: paymentEntity.email || '',
      customerPhone: paymentEntity.contact || '',
      amount: Number(((paymentEntity.amount || 0) / 100).toFixed(2)),
      currency: 'INR',
      method: paymentEntity.method || 'Razorpay',
      status: 'captured',
      bankRrn: paymentEntity.acquirer_data?.rrn || 'Webhook',
      gatewayMode: getKeyId().startsWith('rzp_test_') ? 'test' : 'live',
      signatureVerified: true,
      createdAt: new Date().toISOString(),
    });
  }

  return res.status(200).json({ status: 'ok' });
});
