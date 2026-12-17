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

const readJsonArr = (name) => {
  try {
    const fp = path.join(STORAGE_DIR, `${name}.json`);
    if (!fs.existsSync(fp)) return [];
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object') return Object.values(parsed);
    return [];
  } catch {
    return [];
  }
};

export const computeStorefrontMetrics = (nowMs = Date.now()) => {
  const BASELINE = 200;
  const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
  let deliveredExtraUnits = 0;
  let pendingTwoDayUnits = 0;

  const evalOrder = (isDel, dateStr, qty) => {
    if (!isDel || qty <= 0 || !dateStr) return;
    const ms = new Date(dateStr).getTime();
    if (isNaN(ms)) return;
    if (nowMs - ms >= TWO_DAYS_MS) deliveredExtraUnits += qty;
    else pendingTwoDayUnits += qty;
  };

  for (const o of readJsonArr('b2c_orders')) {
    const isDel = o?.orderStatus === 'delivered' && o?.paymentStatus !== 'failed';
    const qty = Array.isArray(o?.items) && o.items.length
      ? o.items.reduce((s, it) => s + Math.max(1, Number(it.quantity || 1)), 0)
      : 1;
    evalOrder(isDel, o?.deliveredAt || o?.updatedAt || o?.confirmedAt || o?.createdAt, qty);
  }

  for (const o of readJsonArr('b2b_orders')) {
    const isDel = (o?.orderStatus === 'delivered' || o?.status === 'delivered') && o?.paymentStatus !== 'failed';
    const qty = Array.isArray(o?.items) && o.items.length
      ? o.items.reduce((s, it) => s + Math.max(1, Number(it.quantity || 1)), 0)
      : 1;
    evalOrder(isDel, o?.deliveredAt || o?.updatedAt || o?.confirmedAt || o?.createdAt, qty);
  }

  const ebookItems = readJsonArr('ebook_order_items');
  const ebookQtyMap = new Map();
  for (const it of ebookItems) {
    if (it?.orderId) ebookQtyMap.set(it.orderId, (ebookQtyMap.get(it.orderId) || 0) + Math.max(1, Number(it.quantity || 1)));
  }
  for (const o of readJsonArr('ebook_orders')) {
    const isPaid = o?.paymentStatus === 'paid' && !['refunded', 'cancelled'].includes(o?.orderStatus);
    const qty = ebookQtyMap.get(o?.id) || Math.max(1, Number(o?.itemCount || 1));
    evalOrder(isPaid, o?.deliveredAt || o?.paidAt || o?.updatedAt || o?.createdAt, qty);
  }

  for (const o of readJsonArr('ondc_orders')) {
    const st = String(o?.orderStatus || o?.status || '').toLowerCase();
    const isDel = st === 'delivered' || st === 'completed';
    const items = o?.payload?.items || [];
    const qty = Array.isArray(items) && items.length
      ? items.reduce((s, it) => s + Math.max(1, Number(it?.quantity?.count || 1)), 0)
      : 1;
    evalOrder(isDel, o?.deliveredAt || o?.updatedAt || o?.createdAt, qty);
  }

  const ratings = [];
  for (const col of ['reviews', 'ebook_reviews', 'testimonials']) {
    for (const r of readJsonArr(col)) {
      if (r?.status === 'rejected') continue;
      const val = Number(r?.rating || 0);
      if (val >= 1 && val <= 5) ratings.push(val);
    }
  }

  const rating = ratings.length === 0
    ? 4.8
    : Math.max(4.0, Math.min(5.0, Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1))));

  return {
    success: true,
    deliveredUnits: BASELINE + deliveredExtraUnits,
    baselineUnits: BASELINE,
    deliveredPostTwoDaysUnits: deliveredExtraUnits,
    pendingTwoDayUnits,
    rating,
    ratingFloor: 4.0,
    reviewCount: ratings.length,
    timestamp: new Date(nowMs).toISOString(),
  };
};

storefrontMetricsRouter.get('/', (req, res) => {
  const nowParam = req.query.nowMs ? Number(req.query.nowMs) : Date.now();
  return res.json(computeStorefrontMetrics(isNaN(nowParam) ? Date.now() : nowParam));
});
