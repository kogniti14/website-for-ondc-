/**
 * KOGNITI MINDS PRIVATE LIMITED - Node.js Express Storefront Metrics Router
 * Mirrors public/api/storefront-metrics.php for local dev & automated E2E tests.
 */

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const STORAGE_DIR = path.join(ROOT_DIR, 'data', 'storage');

export const storefrontMetricsRouter = express.Router();

export const computeStorefrontMetrics = (nowMs = Date.now(), storageDirOverride = STORAGE_DIR) => {
  const BASELINE = 200;
  let paidExtraUnits = 0;
  let unpaidOrFailedUnits = 0;
  const orderPaymentById = new Map();
  const excludedStatuses = new Set(['cancelled', 'rejected', 'refunded', 'failed']);

  const readArr = (name) => {
    try {
      const fp = path.join(storageDirOverride, `${name}.json`);
      if (!fs.existsSync(fp)) return [];
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') return Object.values(parsed);
      return [];
    } catch {
      return [];
    }
  };

  const registerOrderPayment = (o, isPaid) => {
    for (const key of [o?.id, o?.orderNumber, o?.ondcOrderId]) {
      if (key) orderPaymentById.set(String(key), { isPaid });
    }
  };

  for (const o of readArr('b2c_orders')) {
    const paySt = String(o?.paymentStatus || '').trim().toLowerCase();
    const ordSt = String(o?.orderStatus || o?.status || '').trim().toLowerCase();
    const isPaid = paySt === 'paid' && !excludedStatuses.has(ordSt);
    const qty = Array.isArray(o?.items) && o.items.length
      ? o.items.reduce((s, it) => s + Math.max(1, Number(it.quantity || 1)), 0)
      : 1;
    registerOrderPayment(o, isPaid);
    if (isPaid) paidExtraUnits += qty;
    else unpaidOrFailedUnits += qty;
  }

  for (const o of readArr('b2b_orders')) {
    const paySt = String(o?.paymentStatus || '').trim().toLowerCase();
    const ordSt = String(o?.orderStatus || o?.status || '').trim().toLowerCase();
    const isPaid = paySt === 'paid' && !excludedStatuses.has(ordSt);
    const qty = Array.isArray(o?.items) && o.items.length
      ? o.items.reduce((s, it) => s + Math.max(1, Number(it.quantity || 1)), 0)
      : 1;
    registerOrderPayment(o, isPaid);
    if (isPaid) paidExtraUnits += qty;
    else unpaidOrFailedUnits += qty;
  }

  const ebookItems = readArr('ebook_order_items');
  const ebookQtyMap = new Map();
  for (const it of ebookItems) {
    if (it?.orderId) ebookQtyMap.set(it.orderId, (ebookQtyMap.get(it.orderId) || 0) + Math.max(1, Number(it.quantity || 1)));
  }
  for (const o of readArr('ebook_orders')) {
    const paySt = String(o?.paymentStatus || '').trim().toLowerCase();
    const ordSt = String(o?.orderStatus || '').trim().toLowerCase();
    const isPaid = paySt === 'paid' && !excludedStatuses.has(ordSt);
    const qty = ebookQtyMap.get(o?.id) || Math.max(1, Number(o?.itemCount || 1));
    registerOrderPayment(o, isPaid);
    if (isPaid) paidExtraUnits += qty;
    else unpaidOrFailedUnits += qty;
  }

  for (const o of readArr('ondc_orders')) {
    const ordSt = String(o?.orderStatus || o?.status || '').trim().toLowerCase();
    const paySt = String(o?.paymentStatus || o?.payload?.payment?.status || '').trim().toLowerCase();
    const isExcluded = excludedStatuses.has(ordSt) || ['failed', 'pending', 'not-paid', 'unpaid'].includes(paySt);
    const isPaid = (paySt === 'paid' && !excludedStatuses.has(ordSt))
      || (paySt === '' && (ordSt === 'delivered' || ordSt === 'completed') && !isExcluded);
    const items = o?.payload?.items || [];
    const qty = Array.isArray(items) && items.length
      ? items.reduce((s, it) => s + Math.max(1, Number(it?.quantity?.count || 1)), 0)
      : 1;
    registerOrderPayment(o, isPaid);
    if (isPaid) paidExtraUnits += qty;
    else unpaidOrFailedUnits += qty;
  }

  const ratings = [];
  for (const col of ['reviews', 'ebook_reviews', 'testimonials']) {
    for (const r of readArr(col)) {
      if (String(r?.status || '').trim().toLowerCase() === 'rejected') continue;
      const revPaySt = String(r?.paymentStatus || '').trim().toLowerCase();
      if (revPaySt !== '' && revPaySt !== 'paid') continue;
      const linkedOrderId = String(r?.orderId || r?.orderNumber || '');
      if (linkedOrderId && orderPaymentById.has(linkedOrderId)) {
        if (!orderPaymentById.get(linkedOrderId).isPaid) continue;
      }
      const val = Number(r?.rating || 0);
      if (val >= 1 && val <= 5) ratings.push(val);
    }
  }

  let rating = 4.8;
  if (ratings.length > 0) {
    const rawAvg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
    let rounded = Number(rawAvg.toFixed(1));
    const hasBadRating = ratings.some((v) => v < 4.0);
    if (hasBadRating && rawAvg < 5.0 && rounded >= 5.0) {
      rounded = 4.9;
    }
    rating = Math.max(4.0, Math.min(5.0, rounded));
  }

  return {
    success: true,
    deliveredUnits: BASELINE + paidExtraUnits,
    baselineUnits: BASELINE,
    paidExtraUnits,
    unpaidOrFailedUnits,
    rating,
    ratingFloor: 4.0,
    reviewCount: ratings.length,
    timestamp: new Date(nowMs).toISOString(),
  };
};

// Lightweight 5s in-memory micro-cache for 100+ concurrent Node requests
let _metricsCache = { payload: null, expiresAt: 0 };

export const invalidateStorefrontMetricsCache = () => {
  _metricsCache = { payload: null, expiresAt: 0 };
};

storefrontMetricsRouter.get('/', (req, res) => {
  if (req.query.nowMs) {
    const nowParam = Number(req.query.nowMs);
    return res.json(computeStorefrontMetrics(isNaN(nowParam) ? Date.now() : nowParam));
  }
  const now = Date.now();
  if (_metricsCache.payload && now < _metricsCache.expiresAt) {
    return res.json(_metricsCache.payload);
  }
  const payload = computeStorefrontMetrics(now);
  _metricsCache = { payload, expiresAt: now + 5000 };
  return res.json(payload);
});
